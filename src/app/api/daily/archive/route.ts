import { NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "@/lib/auth/server";
import { getSql } from "@/lib/db";
import { ensureQuillSchema } from "@/lib/schema";
import {
  getDailyChallengeCard,
  getMonthDates,
  getTodayUtcDateString,
} from "@/lib/quill/daily";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const today = getTodayUtcDateString();
  const defaultMonth = today.slice(0, 7);
  const rawMonth = request.nextUrl.searchParams.get("month") ?? defaultMonth;
  const month = /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : defaultMonth;

  const { year, month: monthNum, firstWeekday, days } = getMonthDates(month);
  const completionsByDate: Record<
    string,
    { accuracyScore: number; stars: number; durationMs: number; isArchivePlay: boolean }
  > = {};

  try {
    const sql = getSql();
    const session = await getServerSession();
    if (sql && session?.user) {
      await ensureQuillSchema();
      const rows = await sql`
        SELECT challenge_date, accuracy_score, stars, duration_ms, is_archive_play
        FROM quill_daily_completions
        WHERE user_id = ${session.user.id}
          AND challenge_date LIKE ${`${month}-%`}
      `;
      for (const r of rows) {
        completionsByDate[String(r.challenge_date)] = {
          accuracyScore: Number(r.accuracy_score),
          stars: Number(r.stars),
          durationMs: Number(r.duration_ms),
          isArchivePlay: Boolean(r.is_archive_play),
        };
      }
    }
  } catch {
    // Fall back gracefully without DB
  }

  const entries = days.map((dateStr) => {
    const isFuture = dateStr > today;
    const isToday = dateStr === today;
    const card = isFuture ? null : getDailyChallengeCard(dateStr);
    return {
      date: dateStr,
      isFuture,
      isToday,
      title: card?.title ?? null,
      difficulty: card?.difficulty ?? null,
      slotCount: card?.slots.length ?? null,
      completion: completionsByDate[dateStr] ?? null,
    };
  });

  return NextResponse.json({
    month,
    year,
    monthNum,
    firstWeekday,
    today,
    entries,
  });
}
