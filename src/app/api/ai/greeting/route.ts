import { NextResponse, type NextRequest } from "next/server";
import { runAppAi } from "@/lib/app-ai";

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as {
    cardTitle?: string;
    occasion?: string;
    tone?: string;
  } | null;

  const cardTitle = String(body?.cardTitle ?? "Paper-Quilled Card").trim().slice(0, 80);
  const occasion = String(body?.occasion ?? "Thinking of You").trim().slice(0, 60);
  const tone = String(body?.tone ?? "warm and heartfelt").trim().slice(0, 60);

  const result = await runAppAi({
    operation: "rewrite",
    input: `Greeting card artwork: ${cardTitle}. Occasion: ${occasion}. Draft: Wishing you a joyful day filled with warmth and handmade care.`,
    instructions: `Write a short 1-2 sentence greeting card note in a ${tone} tone inspired by the artwork and occasion. Plain text only, no quotes or hashtags.`,
    maxOutputTokens: 96,
  });

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, code: result.code, message: result.message },
      { status: result.status },
    );
  }

  return NextResponse.json({
    ok: true,
    note: result.output.trim(),
  });
}
