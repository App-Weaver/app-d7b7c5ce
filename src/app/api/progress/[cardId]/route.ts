import { NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "@/lib/auth/server";
import { getSql } from "@/lib/db";
import { ensureQuillSchema, upsertQuillUser } from "@/lib/schema";

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ cardId: string }> },
) {
  const { cardId } = await context.params;
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ ok: true, persisted: false, guest: true });
  }

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ ok: true, persisted: false });
  }

  if (!cardId || cardId.length > 80) {
    return NextResponse.json({ error: "Invalid cardId" }, { status: 400 });
  }

  const body = (await request.json().catch(() => null)) as {
    status?: "in_progress" | "completed";
    placedPieces?: unknown[];
    bestAccuracy?: number;
    bestStars?: number;
    bestTimeMs?: number;
    cardstock?: string;
    finish?: string;
  } | null;

  if (!body) {
    return NextResponse.json({ error: "Missing body" }, { status: 400 });
  }

  await ensureQuillSchema();
  await upsertQuillUser(session.user);

  const status = body.status === "completed" ? "completed" : "in_progress";
  const placedPieces = Array.isArray(body.placedPieces) ? body.placedPieces.slice(0, 120) : [];
  const bestAccuracy = Math.max(0, Math.min(100, Math.round(Number(body.bestAccuracy) || 0)));
  const bestStars = Math.max(0, Math.min(3, Math.round(Number(body.bestStars) || 0)));
  const bestTimeMs = Math.max(0, Math.round(Number(body.bestTimeMs) || 0));
  const cardstock = typeof body.cardstock === "string" ? body.cardstock.slice(0, 40) : "cream_cotton";
  const finish = typeof body.finish === "string" ? body.finish.slice(0, 40) : "matte";
  const rowId = `${session.user.id}:${cardId}`;

  await sql`
    INSERT INTO quill_card_progress (
      id, user_id, card_id, status, placed_pieces_json, best_accuracy, best_stars, best_time_ms, cardstock, finish, completed_at, updated_at
    )
    VALUES (
      ${rowId},
      ${session.user.id},
      ${cardId},
      ${status},
      ${JSON.stringify(placedPieces)}::jsonb,
      ${bestAccuracy},
      ${bestStars},
      ${bestTimeMs},
      ${cardstock},
      ${finish},
      ${status === "completed" ? new Date().toISOString() : null},
      NOW()
    )
    ON CONFLICT (user_id, card_id) DO UPDATE SET
      status = CASE
        WHEN quill_card_progress.status = 'completed' OR EXCLUDED.status = 'completed' THEN 'completed'
        ELSE 'in_progress'
      END,
      placed_pieces_json = EXCLUDED.placed_pieces_json,
      best_accuracy = GREATEST(quill_card_progress.best_accuracy, EXCLUDED.best_accuracy),
      best_stars = GREATEST(quill_card_progress.best_stars, EXCLUDED.best_stars),
      best_time_ms = CASE
        WHEN EXCLUDED.best_time_ms = 0 THEN quill_card_progress.best_time_ms
        WHEN quill_card_progress.best_time_ms = 0 THEN EXCLUDED.best_time_ms
        ELSE LEAST(quill_card_progress.best_time_ms, EXCLUDED.best_time_ms)
      END,
      cardstock = EXCLUDED.cardstock,
      finish = EXCLUDED.finish,
      completed_at = COALESCE(quill_card_progress.completed_at, EXCLUDED.completed_at),
      updated_at = NOW()
  `;

  // Recompute total completed library cards
  const countRows = await sql`
    SELECT COUNT(*)::int AS cnt
    FROM quill_card_progress
    WHERE user_id = ${session.user.id}
      AND status = 'completed'
      AND card_id NOT LIKE 'daily_%'
  `;
  const totalCompleted = Number(countRows[0]?.cnt ?? 0);

  await sql`
    UPDATE quill_user_stats
    SET total_cards_completed = ${totalCompleted}, updated_at = NOW()
    WHERE user_id = ${session.user.id}
  `;

  return NextResponse.json({ ok: true, persisted: true, totalCardsCompleted: totalCompleted });
}
