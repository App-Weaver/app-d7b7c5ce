import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/server";
import { getSql } from "@/lib/db";
import { ensureQuillSchema, upsertQuillUser } from "@/lib/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({
      signedIn: false,
      user: null,
      progress: {},
      dailyCompletions: {},
      stats: null,
    });
  }

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({
      signedIn: true,
      user: {
        id: session.user.id,
        email: session.user.email,
        name: session.user.name,
      },
      progress: {},
      dailyCompletions: {},
      stats: null,
    });
  }

  await ensureQuillSchema();
  await upsertQuillUser(session.user);

  const [progressRows, dailyRows, statRows] = await Promise.all([
    sql`
      SELECT card_id, status, placed_pieces_json, best_accuracy, best_stars, best_time_ms, cardstock, finish, completed_at, updated_at
      FROM quill_card_progress
      WHERE user_id = ${session.user.id}
    `,
    sql`
      SELECT challenge_date, accuracy_score, stars, duration_ms, discarded_count, is_archive_play, completed_at
      FROM quill_daily_completions
      WHERE user_id = ${session.user.id}
    `,
    sql`
      SELECT current_streak, longest_streak, last_daily_date, total_dailies_completed, total_cards_completed, unlocked_cosmetics_json
      FROM quill_user_stats
      WHERE user_id = ${session.user.id}
      LIMIT 1
    `,
  ]);

  const progress: Record<string, unknown> = {};
  for (const r of progressRows) {
    progress[String(r.card_id)] = {
      cardId: String(r.card_id),
      status: String(r.status),
      placedPieces: Array.isArray(r.placed_pieces_json) ? r.placed_pieces_json : [],
      bestAccuracy: Number(r.best_accuracy),
      bestStars: Number(r.best_stars),
      bestTimeMs: Number(r.best_time_ms),
      cardstock: String(r.cardstock || "cream_cotton"),
      finish: String(r.finish || "matte"),
      completedAt: r.completed_at ? String(r.completed_at) : undefined,
      updatedAt: String(r.updated_at),
    };
  }

  const dailyCompletions: Record<string, unknown> = {};
  for (const d of dailyRows) {
    dailyCompletions[String(d.challenge_date)] = {
      challengeDate: String(d.challenge_date),
      accuracyScore: Number(d.accuracy_score),
      stars: Number(d.stars),
      durationMs: Number(d.duration_ms),
      discardedCount: Number(d.discarded_count),
      isArchivePlay: Boolean(d.is_archive_play),
      completedAt: String(d.completed_at),
    };
  }

  const s = statRows[0];
  const cosmetics = (s?.unlocked_cosmetics_json as { cardstocks?: string[]; finishes?: string[] } | null) ?? {};

  return NextResponse.json({
    signedIn: true,
    user: {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
    },
    progress,
    dailyCompletions,
    stats: s
      ? {
          currentStreak: Number(s.current_streak),
          longestStreak: Number(s.longest_streak),
          lastDailyDate: s.last_daily_date ? String(s.last_daily_date) : null,
          totalDailiesCompleted: Number(s.total_dailies_completed),
          totalCardsCompleted: Number(s.total_cards_completed),
          unlockedCardstocks: Array.isArray(cosmetics.cardstocks) ? cosmetics.cardstocks : ["cream_cotton"],
          unlockedFinishes: Array.isArray(cosmetics.finishes) ? cosmetics.finishes : ["matte"],
        }
      : null,
  });
}
