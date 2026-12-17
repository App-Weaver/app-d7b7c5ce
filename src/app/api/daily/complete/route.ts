import { NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "@/lib/auth/server";
import { getSql } from "@/lib/db";
import { ensureQuillSchema, upsertQuillUser } from "@/lib/schema";
import { getTodayUtcDateString } from "@/lib/quill/daily";

function previousUtcDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export async function POST(request: NextRequest) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ ok: true, persisted: false, guest: true });
  }

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ ok: true, persisted: false });
  }

  const body = (await request.json().catch(() => null)) as {
    challengeDate?: string;
    accuracyScore?: number;
    stars?: number;
    durationMs?: number;
    discardedCount?: number;
    isArchivePlay?: boolean;
  } | null;

  if (!body?.challengeDate || !/^\d{4}-\d{2}-\d{2}$/.test(body.challengeDate)) {
    return NextResponse.json({ error: "Invalid challengeDate" }, { status: 400 });
  }

  const today = getTodayUtcDateString();
  const challengeDate = body.challengeDate;
  const accuracyScore = Math.max(0, Math.min(100, Math.round(Number(body.accuracyScore) || 0)));
  const stars = Math.max(1, Math.min(3, Math.round(Number(body.stars) || 1)));
  const durationMs = Math.max(0, Math.round(Number(body.durationMs) || 0));
  const discardedCount = Math.max(0, Math.round(Number(body.discardedCount) || 0));
  const isArchivePlay = Boolean(body.isArchivePlay) || challengeDate !== today;

  await ensureQuillSchema();
  await upsertQuillUser(session.user);

  const rowId = `${session.user.id}:${challengeDate}`;
  const existing = await sql`
    SELECT id FROM quill_daily_completions
    WHERE user_id = ${session.user.id} AND challenge_date = ${challengeDate}
    LIMIT 1
  `;
  const isFirstCompletionForDate = existing.length === 0;

  await sql`
    INSERT INTO quill_daily_completions (
      id, user_id, challenge_date, accuracy_score, stars, duration_ms, discarded_count, is_archive_play
    )
    VALUES (
      ${rowId}, ${session.user.id}, ${challengeDate}, ${accuracyScore}, ${stars}, ${durationMs}, ${discardedCount}, ${isArchivePlay}
    )
    ON CONFLICT (user_id, challenge_date) DO UPDATE SET
      accuracy_score = GREATEST(quill_daily_completions.accuracy_score, EXCLUDED.accuracy_score),
      stars = GREATEST(quill_daily_completions.stars, EXCLUDED.stars),
      duration_ms = CASE
        WHEN quill_daily_completions.duration_ms = 0 THEN EXCLUDED.duration_ms
        ELSE LEAST(quill_daily_completions.duration_ms, EXCLUDED.duration_ms)
      END
  `;

  // Update stats atomically — archive plays increment total dailies without overwriting live streak
  const statRows = await sql`
    SELECT current_streak, longest_streak, last_daily_date, total_dailies_completed
    FROM quill_user_stats
    WHERE user_id = ${session.user.id}
    LIMIT 1
  `;

  const prev = statRows[0];
  let currentStreak = Number(prev?.current_streak ?? 0);
  let longestStreak = Number(prev?.longest_streak ?? 0);
  let lastDailyDate: string | null = prev?.last_daily_date ? String(prev.last_daily_date) : null;
  let totalDailies = Number(prev?.total_dailies_completed ?? 0);

  if (isFirstCompletionForDate) {
    totalDailies += 1;
  }

  if (!isArchivePlay && challengeDate === today && lastDailyDate !== today) {
    const yesterday = previousUtcDate(today);
    currentStreak = lastDailyDate === yesterday ? currentStreak + 1 : 1;
    longestStreak = Math.max(longestStreak, currentStreak);
    lastDailyDate = today;
  }

  await sql`
    UPDATE quill_user_stats
    SET
      current_streak = ${currentStreak},
      longest_streak = ${longestStreak},
      last_daily_date = ${lastDailyDate},
      total_dailies_completed = ${totalDailies},
      updated_at = NOW()
    WHERE user_id = ${session.user.id}
  `;

  return NextResponse.json({
    ok: true,
    persisted: true,
    stats: {
      currentStreak,
      longestStreak,
      lastDailyDate,
      totalDailiesCompleted: totalDailies,
    },
  });
}
