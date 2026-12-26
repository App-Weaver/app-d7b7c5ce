import { NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "@/lib/auth/server";
import { getSql } from "@/lib/db";
import { ensureQuillSchema, upsertQuillUser } from "@/lib/schema";

/**
 * Migrates guest localStorage card progress and daily completions into the signed-in user's account.
 */
export async function POST(request: NextRequest) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ ok: true, synced: 0 });
  }

  const body = (await request.json().catch(() => null)) as {
    progress?: Record<
      string,
      {
        cardId: string;
        status: "in_progress" | "completed";
        placedPieces?: unknown[];
        bestTimeMs?: number;
        cardstock?: string;
        finish?: string;
      }
    >;
    dailyCompletions?: Record<
      string,
      {
        challengeDate: string;
        durationMs: number;
        discardedCount?: number;
        isArchivePlay?: boolean;
      }
    >;
  } | null;

  await ensureQuillSchema();
  await upsertQuillUser(session.user);

  let synced = 0;
  if (body?.progress) {
    for (const [cardId, item] of Object.entries(body.progress)) {
      if (!cardId || cardId.length > 80) continue;
      const rowId = `${session.user.id}:${cardId}`;
      const status = item.status === "completed" ? "completed" : "in_progress";
      const pieces = Array.isArray(item.placedPieces) ? item.placedPieces.slice(0, 120) : [];
      await sql`
        INSERT INTO quill_card_progress (
          id, user_id, card_id, status, placed_pieces_json, best_stars, best_time_ms, cardstock, finish, completed_at
        )
        VALUES (
          ${rowId},
          ${session.user.id},
          ${cardId},
          ${status},
          ${JSON.stringify(pieces)}::jsonb,
          ${status === "completed" ? 3 : 0},
          ${Math.round(Number(item.bestTimeMs) || 0)},
          ${typeof item.cardstock === "string" ? item.cardstock.slice(0, 40) : "cream_cotton"},
          ${typeof item.finish === "string" ? item.finish.slice(0, 40) : "matte"},
          ${status === "completed" ? new Date().toISOString() : null}
        )
        ON CONFLICT (user_id, card_id) DO UPDATE SET
          status = CASE
            WHEN quill_card_progress.status = 'completed' OR EXCLUDED.status = 'completed' THEN 'completed'
            ELSE 'in_progress'
          END,
          best_stars = CASE
            WHEN quill_card_progress.status = 'completed' OR EXCLUDED.status = 'completed' THEN 3
            ELSE 0
          END,
          updated_at = NOW()
      `;
      synced++;
    }
  }

  if (body?.dailyCompletions) {
    for (const [dateStr, comp] of Object.entries(body.dailyCompletions)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;
      const rowId = `${session.user.id}:${dateStr}`;
      await sql`
        INSERT INTO quill_daily_completions (
          id, user_id, challenge_date, stars, duration_ms, discarded_count, is_archive_play
        )
        VALUES (
          ${rowId},
          ${session.user.id},
          ${dateStr},
          ${3},
          ${Math.round(Number(comp.durationMs) || 0)},
          ${Math.round(Number(comp.discardedCount) || 0)},
          ${Boolean(comp.isArchivePlay)}
        )
        ON CONFLICT (user_id, challenge_date) DO UPDATE SET
          stars = 3,
          duration_ms = CASE
            WHEN quill_daily_completions.duration_ms = 0 THEN EXCLUDED.duration_ms
            ELSE LEAST(quill_daily_completions.duration_ms, EXCLUDED.duration_ms)
          END
      `;
      synced++;
    }
  }

  // Recompute counts
  const [cardCnt, dailyCnt] = await Promise.all([
    sql`
      SELECT COUNT(*)::int AS cnt FROM quill_card_progress
      WHERE user_id = ${session.user.id} AND status = 'completed' AND card_id NOT LIKE 'daily_%'
    `,
    sql`
      SELECT COUNT(*)::int AS cnt FROM quill_daily_completions
      WHERE user_id = ${session.user.id}
    `,
  ]);

  await sql`
    UPDATE quill_user_stats
    SET
      total_cards_completed = ${Number(cardCnt[0]?.cnt ?? 0)},
      total_dailies_completed = ${Number(dailyCnt[0]?.cnt ?? 0)},
      updated_at = NOW()
    WHERE user_id = ${session.user.id}
  `;

  return NextResponse.json({ ok: true, synced });
}
