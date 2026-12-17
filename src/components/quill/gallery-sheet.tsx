"use client";

import { useState } from "react";
import { Download, Lock, Sparkles, Check, Wand2 } from "lucide-react";
import { CARD_BY_ID } from "@/lib/quill/cards";
import { CARDSTOCKS, STRIP_FINISHES } from "@/lib/quill/colors";
import { getDailyChallengeCard } from "@/lib/quill/daily";
import { exportCardToPngDataUrl } from "@/lib/quill/renderer";
import { useQuillStore } from "@/store/use-quill-store";
import { CardThumbnail } from "./card-thumbnail";

export function GallerySheet() {
  const progress = useQuillStore((s) => s.progress);
  const stats = useQuillStore((s) => s.stats);
  const activeCardstock = useQuillStore((s) => s.activeCardstock);
  const activeFinish = useQuillStore((s) => s.activeFinish);
  const freeformCoils = useQuillStore((s) => s.freeformCoils);
  const setCardstock = useQuillStore((s) => s.setCardstock);
  const setFinish = useQuillStore((s) => s.setFinish);

  const [aiCardTitle, setAiCardTitle] = useState<string | null>(null);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const completedCards = Object.values(progress)
    .filter((p) => p.status === "completed")
    .sort((a, b) => (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt));

  const downloadPng = (
    title: string,
    coils: typeof freeformCoils,
    cardstock = activeCardstock,
    finish = activeFinish,
  ) => {
    const dataUrl = exportCardToPngDataUrl({
      coils,
      cardstockId: cardstock,
      finish,
      title,
    });
    if (!dataUrl) return;
    const link = document.createElement("a");
    link.download = `quillcraft-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
    link.href = dataUrl;
    link.click();
  };

  const generateAiGreeting = async (title: string) => {
    setAiCardTitle(title);
    setAiNote(null);
    setAiError(null);
    setAiLoading(true);
    try {
      const res = await fetch("/api/ai/greeting", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardTitle: title, occasion: "Warm Greeting", tone: "poetic and cozy" }),
      });
      const data = (await res.json()) as { ok?: boolean; note?: string; message?: string };
      if (!res.ok || !data.ok) {
        setAiError(data.message ?? "Sign in to generate a personalized greeting note.");
      } else {
        setAiNote(data.note ?? "");
      }
    } catch {
      setAiError("Could not reach the greeting note service right now.");
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-4 overflow-y-auto bg-[#F4EDE1] px-3.5 py-3 pb-8">
      {/* Paper & Finish Wardrobe */}
      <section className="rounded-3xl bg-[#FBF7F0] p-3.5 shadow-xs ring-1 ring-amber-950/10">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-bold text-stone-900">Cardstock &amp; Paper Finishes</h2>
          <span className="text-[11px] font-medium text-stone-500">
            {stats.totalCardsCompleted} cards · {stats.totalDailiesCompleted} dailies
          </span>
        </div>

        <p className="mb-1.5 text-[11px] font-semibold text-stone-500">Cardstock Texture</p>
        <div className="grid grid-cols-2 gap-2">
          {CARDSTOCKS.map((cs) => {
            const unlocked = stats.unlockedCardstocks.includes(cs.id);
            const selected = activeCardstock === cs.id;
            return (
              <button
                key={cs.id}
                type="button"
                disabled={!unlocked}
                onClick={() => setCardstock(cs.id)}
                className={`flex items-center gap-2.5 rounded-2xl p-2 text-left transition active:scale-95 ${
                  selected
                    ? "bg-amber-800 text-amber-50 shadow-xs"
                    : unlocked
                      ? "bg-[#F3ECE0] text-stone-800 hover:bg-amber-100/70"
                      : "bg-stone-100 text-stone-400 opacity-80"
                }`}
              >
                <span
                  className="h-8 w-8 shrink-0 rounded-xl ring-1 ring-black/15"
                  style={{ backgroundColor: cs.baseHex }}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1 text-xs font-bold">
                    <span className="truncate">{cs.name}</span>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                    {!unlocked && <Lock className="h-3 w-3 shrink-0" />}
                  </div>
                  <p className={`truncate text-[10px] ${selected ? "text-amber-200" : "text-stone-500"}`}>
                    {unlocked ? "Unlocked" : cs.unlockRequirement.label}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <p className="mt-3 mb-1.5 text-[11px] font-semibold text-stone-500">Paper Strip Finish</p>
        <div className="grid grid-cols-2 gap-2">
          {STRIP_FINISHES.map((fin) => {
            const unlocked = stats.unlockedFinishes.includes(fin.id);
            const selected = activeFinish === fin.id;
            return (
              <button
                key={fin.id}
                type="button"
                disabled={!unlocked}
                onClick={() => setFinish(fin.id)}
                className={`flex flex-col rounded-2xl p-2.5 text-left transition active:scale-95 ${
                  selected
                    ? "bg-amber-800 text-amber-50 shadow-xs"
                    : unlocked
                      ? "bg-[#F3ECE0] text-stone-800 hover:bg-amber-100/70"
                      : "bg-stone-100 text-stone-400 opacity-80"
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-xs font-bold">
                  <span className="truncate">{fin.name}</span>
                  {selected ? (
                    <Check className="h-3.5 w-3.5 shrink-0" />
                  ) : !unlocked ? (
                    <Lock className="h-3 w-3 shrink-0" />
                  ) : (
                    <Sparkles className="h-3 w-3 shrink-0 text-amber-600" />
                  )}
                </div>
                <span className={`mt-0.5 text-[10px] ${selected ? "text-amber-200" : "text-stone-500"}`}>
                  {unlocked ? fin.description : fin.unlockRequirement.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* AI Greeting Note Output Card */}
      {(aiLoading || aiNote || aiError) && (
        <div className="rounded-2xl bg-[#FBF7F0] p-3.5 shadow-xs ring-1 ring-amber-900/15">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-900">
              Card Note · {aiCardTitle}
            </span>
            <button
              type="button"
              onClick={() => {
                setAiNote(null);
                setAiError(null);
              }}
              className="text-xs text-stone-500 hover:underline"
            >
              Dismiss
            </button>
          </div>
          {aiLoading && <p className="mt-1.5 text-xs text-stone-500">Composing a handwritten-style note…</p>}
          {aiNote && <p className="mt-1.5 text-sm italic text-stone-800">{aiNote}</p>}
          {aiError && <p className="mt-1.5 text-xs text-amber-800">{aiError}</p>}
        </div>
      )}

      {/* Completed Card Portfolio */}
      <section>
        <div className="mb-2 flex items-center justify-between px-1">
          <h2 className="text-sm font-bold text-stone-900">Finished Cards Portfolio</h2>
          {freeformCoils.length > 0 && (
            <button
              type="button"
              onClick={() => downloadPng("freeform-studio", freeformCoils)}
              className="inline-flex items-center gap-1 rounded-full bg-amber-800 px-3 py-1 text-[11px] font-semibold text-white active:scale-95"
            >
              <Download className="h-3 w-3" /> Export Freeform PNG
            </button>
          )}
        </div>

        {completedCards.length === 0 ? (
          <div className="rounded-3xl bg-[#FBF7F0] p-6 text-center ring-1 ring-amber-950/10">
            <p className="text-sm font-semibold text-stone-700">Your gallery is waiting!</p>
            <p className="mt-1 text-xs text-stone-500">
              Finish any card to save it here and export clean 1200×1600 PNG keepsakes.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {completedCards.map((rec) => {
              const card = rec.cardId.startsWith("daily_")
                ? getDailyChallengeCard(rec.cardId.replace("daily_", ""))
                : CARD_BY_ID[rec.cardId];
              if (!card) return null;

              return (
                <div
                  key={rec.cardId}
                  className="flex flex-col items-center rounded-2xl bg-[#FBF7F0] p-2.5 shadow-xs ring-1 ring-amber-950/10"
                >
                  <CardThumbnail
                    card={card}
                    completed
                    placedCoils={rec.placedPieces}
                    cardstockId={rec.cardstock ?? card.defaultCardstock}
                    finish={rec.finish ?? "matte"}
                    className="h-32 w-24 rounded-xl"
                  />
                  <h3 className="mt-2 w-full truncate text-center text-xs font-bold text-stone-900">
                    {card.title}
                  </h3>
                  <span className="text-[10px] font-medium text-amber-700">
                    {"★".repeat(rec.bestStars)} · {rec.bestAccuracy}%
                  </span>
                  <div className="mt-2 flex w-full gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        downloadPng(
                          card.title,
                          rec.placedPieces,
                          rec.cardstock ?? card.defaultCardstock,
                          rec.finish ?? "matte",
                        )
                      }
                      className="flex h-8 flex-1 items-center justify-center gap-1 rounded-xl bg-amber-800 text-[11px] font-semibold text-white active:scale-95"
                    >
                      <Download className="h-3 w-3" /> PNG
                    </button>
                    <button
                      type="button"
                      onClick={() => void generateAiGreeting(card.title)}
                      className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-900 active:scale-95"
                      title="Write AI greeting note"
                      aria-label="Write AI greeting note"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
