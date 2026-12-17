"use client";

import { useState } from "react";
import { CheckCircle2, Play, RotateCcw, Star } from "lucide-react";
import { getCardsByPack } from "@/lib/quill/cards";
import { CARD_PACKS } from "@/lib/quill/colors";
import type { PackId } from "@/lib/quill/types";
import { useQuillStore } from "@/store/use-quill-store";
import { CardThumbnail } from "./card-thumbnail";

const DIFF_BADGE = {
  easy: "bg-emerald-100 text-emerald-800",
  medium: "bg-amber-100 text-amber-800",
  intricate: "bg-rose-100 text-rose-800",
};

export function LibrarySheet() {
  const [selectedPack, setSelectedPack] = useState<PackId>("botanical_blooms");
  const progress = useQuillStore((s) => s.progress);
  const loadCard = useQuillStore((s) => s.loadCard);

  const cards = getCardsByPack(selectedPack);
  const packMeta = CARD_PACKS.find((p) => p.id === selectedPack) ?? CARD_PACKS[0];

  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-[#F4EDE1]">
      {/* Pack Selector Strip */}
      <div className="flex gap-2 overflow-x-auto border-b border-amber-900/10 bg-[#FBF7F0] px-3 py-2.5 no-scrollbar">
        {CARD_PACKS.map((pack) => {
          const packCards = getCardsByPack(pack.id);
          const doneCount = packCards.filter((c) => progress[c.id]?.status === "completed").length;
          const active = pack.id === selectedPack;
          return (
            <button
              key={pack.id}
              type="button"
              onClick={() => setSelectedPack(pack.id)}
              className={`flex shrink-0 flex-col items-start rounded-2xl px-3.5 py-2 text-left transition-all active:scale-95 ${
                active
                  ? "bg-amber-800 text-amber-50 shadow-sm"
                  : "bg-[#F3ECE0] text-stone-700 hover:bg-amber-100/70"
              }`}
            >
              <span className="text-xs font-bold">{pack.name}</span>
              <span className={`text-[10px] font-medium ${active ? "text-amber-200" : "text-stone-500"}`}>
                {doneCount}/{packCards.length} crafted
              </span>
            </button>
          );
        })}
      </div>

      {/* Pack Header */}
      <div className="flex items-center justify-between px-4 pt-3 pb-1">
        <div>
          <h2 className="text-base font-bold text-stone-900">{packMeta.name}</h2>
          <p className="text-xs text-stone-500">{packMeta.tagline}</p>
        </div>
        <span className="rounded-full bg-amber-900/10 px-2.5 py-1 text-[11px] font-semibold text-amber-900">
          {cards.length} cards
        </span>
      </div>

      {/* 8-Card Pack Grid */}
      <div className="grid flex-1 grid-cols-2 gap-3 overflow-y-auto px-3 pt-2 pb-6 sm:grid-cols-3 md:grid-cols-4">
        {cards.map((card) => {
          const rec = progress[card.id];
          const isCompleted = rec?.status === "completed";
          const isInProgress = rec?.status === "in_progress" && (rec.placedPieces?.length ?? 0) > 0;
          const lockedCount = rec?.placedPieces?.filter((p) => p.locked).length ?? 0;

          return (
            <div
              key={card.id}
              className="flex flex-col items-center rounded-2xl bg-[#FBF7F0] p-2.5 shadow-xs ring-1 ring-amber-950/10 transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <button
                type="button"
                onClick={() => loadCard(card.id, isCompleted)}
                className="relative mb-2 flex w-full justify-center"
              >
                <CardThumbnail
                  card={card}
                  completed={isCompleted}
                  placedCoils={rec?.placedPieces}
                  cardstockId={rec?.cardstock}
                  finish={rec?.finish}
                  className="h-32 w-24 rounded-xl"
                />
                {isCompleted && (
                  <span className="absolute top-1.5 right-3 rounded-full bg-emerald-600 p-0.5 text-white shadow-xs">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </span>
                )}
              </button>

              <h3 className="w-full truncate text-center text-xs font-bold text-stone-900">
                {card.title}
              </h3>

              <div className="mt-1 flex items-center gap-1.5">
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${DIFF_BADGE[card.difficulty]}`}>
                  {card.difficulty}
                </span>
                <span className="text-[10px] font-medium text-stone-500">
                  {card.slots.length} coils
                </span>
              </div>

              {/* Stars or progress */}
              <div className="mt-1.5 flex h-4 items-center gap-0.5">
                {isCompleted ? (
                  [1, 2, 3].map((n) => (
                    <Star
                      key={n}
                      className={`h-3.5 w-3.5 ${
                        n <= (rec?.bestStars ?? 0)
                          ? "fill-amber-500 text-amber-500"
                          : "text-stone-300"
                      }`}
                    />
                  ))
                ) : isInProgress ? (
                  <span className="text-[10px] font-semibold text-amber-700">
                    {lockedCount}/{card.slots.length} placed
                  </span>
                ) : (
                  <span className="text-[10px] text-stone-400">Ready to craft</span>
                )}
              </div>

              <button
                type="button"
                onClick={() => loadCard(card.id, isCompleted)}
                className="mt-2 flex h-8 w-full items-center justify-center gap-1 rounded-xl bg-amber-800 text-xs font-semibold text-amber-50 transition active:scale-95"
              >
                {isCompleted ? (
                  <>
                    <RotateCcw className="h-3 w-3" /> Replay
                  </>
                ) : isInProgress ? (
                  <>
                    <Play className="h-3 w-3" /> Resume
                  </>
                ) : (
                  <>
                    <Play className="h-3 w-3" /> Craft
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
