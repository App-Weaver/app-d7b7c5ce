import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/server";
import { getSql } from "@/lib/db";
import { ensureQuillSchema } from "@/lib/schema";
import {
  getDailyChallengeCard,
  getMsUntilNextUtcMidnight,
  getTodayUtcDateString,
} from "@/lib/quill/daily";

export const dynamic = "force-dynamic";

export async function GET() {
  const today = getTodayUtcDateString();
  const card = getDailyChallengeCard(today);
  const msUntilNext = getMsUntilNextUtcMidnight();

  let completion = null;
  let stats = null;

  try {
    const sql = getSql();
    const session = await getServerSession();
    if (sql) {
      await ensureQuillSchema();
      await sql`
        INSERT INTO quill_daily_challenges (challenge_date, title, difficulty, card_definition_json)
        VALUES (${today}, ${card.title}, ${card.difficulty}, ${JSON.stringify(card)}::jsonb)
        ON CONFLICT (challenge_date) DO NOTHING
      `;

      if (session?.user) {
        const compRows = await sql`
          SELECT challenge_date, accuracy_score, stars, duration_ms, discarded_count, is_archive_play, completed_at
          FROM quill_daily_completions
          WHERE user_id = ${session.user.id} AND challenge_date = ${today}
          LIMIT 1
        `;
        if (compRows.length > 0) {
          const r = compRows[0];
          completion = {
            challengeDate: String(r.challenge_date),
            accuracyScore: Number(r.accuracy_score),
            stars: Number(r.stars),
            durationMs: Number(r.duration_ms),
            discardedCount: Number(r.discarded_count),
            isArchivePlay: Boolean(r.is_archive_play),
            completedAt: String(r.completed_at),
          };
        }

        const statRows = await sql`
          SELECT current_streak, longest_streak, last_daily_date, total_dailies_completed, total_cards_completed
          FROM quill_user_stats
          WHERE user_id = ${session.user.id}
          LIMIT 1
        `;
        if (statRows.length > 0) {
          const s = statRows[0];
          stats = {
            currentStreak: Number(s.current_streak),
            longestStreak: Number(s.longest_streak),
            lastDailyDate: s.last_daily_date ? String(s.last_daily_date) : null,
            totalDailiesCompleted: Number(s.total_dailies_completed),
            totalCardsCompleted: Number(s.total_cards_completed),
          };
        }
      }
    }
  } catch {
    // Gracefully fall back to deterministic daily card if DB is unconfigured
  }

  return NextResponse.json({
    date: today,
    msUntilNext,
    card,
    completion,
    stats,
  });
}
