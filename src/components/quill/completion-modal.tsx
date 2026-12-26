"use client";

import { useState } from "react";
import { ArrowRight, Download, RotateCcw, Share2, Sparkles, Star } from "lucide-react";
import { CARD_LIBRARY } from "@/lib/quill/cards";
import { buildDailyShareText, getTodayLocalDateString } from "@/lib/quill/daily";
import { exportCardToPngDataUrl } from "@/lib/quill/renderer";
import { getClosestUpcomingUnlock, useQuillStore } from "@/store/use-quill-store";

export function CompletionModal() {
  const modal = useQuillStore((s) => s.completionModal);
  const placedCoils = useQuillStore((s) => s.placedCoils);
  const activeCardstock = useQuillStore((s) => s.activeCardstock);
  const activeFinish = useQuillStore((s) => s.activeFinish);
  const stats = useQuillStore((s) => s.stats);
  const closeCompletionModal = useQuillStore((s) => s.closeCompletionModal);
  const loadCard = useQuillStore((s) => s.loadCard);
  const loadDailyCard = useQuillStore((s) => s.loadDailyCard);

  const [copied, setCopied] = useState(false);

  if (!modal?.open) return null;

  const secs = Math.max(1, Math.round(modal.durationMs / 1000));
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  const timeStr = `${mins}:${String(rem).padStart(2, "0")}`;

  const nextUnlock = getClosestUpcomingUnlock(
    stats.totalCardsCompleted,
    stats.totalDailiesCompleted,
  );

  // Pick next uncompleted card in library
  const curIdx = CARD_LIBRARY.findIndex((c) => c.id === modal.cardId);
  const nextCard = CARD_LIBRARY[(curIdx + 1) % CARD_LIBRARY.length];

  const handleDownloadPng = () => {
    const dataUrl = exportCardToPngDataUrl({
      coils: placedCoils,
      cardstockId: activeCardstock,
      finish: activeFinish,
      title: modal.cardTitle,
    });
    if (!dataUrl) return;
    const link = document.createElement("a");
    link.download = `quillcraft-${modal.cardTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
    link.href = dataUrl;
    link.click();
  };

  const handleShare = async () => {
    const text = buildDailyShareText({
      dateStr: modal.dailyDate ?? getTodayLocalDateString(),
      title: modal.cardTitle,
      stars: modal.stars,
      durationMs: modal.durationMs,
      coilCount: modal.coilCount,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Card Completed"
      onClick={closeCompletionModal}
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/55 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-notice-in w-full max-w-sm rounded-3xl bg-[#FBF7F0] p-5 shadow-2xl ring-1 ring-amber-900/15"
      >
        {/* Stars — always 3-star rating */}
        <div className="flex justify-center gap-2" aria-label={`${modal.stars} out of 3 stars`}>
          {[1, 2, 3].map((n) => (
            <Star
              key={n}
              className={`h-8 w-8 transition-transform ${
                n <= modal.stars
                  ? "scale-105 fill-amber-500 text-amber-500 drop-shadow-xs"
                  : "text-stone-300"
              }`}
            />
          ))}
        </div>

        <h2 className="mt-2 text-center text-lg font-extrabold text-stone-900">
          {modal.cardTitle}
        </h2>
        <p className="text-center text-xs font-medium text-stone-500">
          Card Crafted · {modal.coilCount} Coils · {timeStr}
        </p>

        {/* Unfinished Momentum: Single Closest Upcoming Unlock OR Newly Unlocked Reward */}
        {modal.newlyUnlocked ? (
          <div className="mt-3.5 flex items-center gap-2.5 rounded-2xl bg-emerald-50 p-3 ring-1 ring-emerald-200">
            <Sparkles className="h-5 w-5 shrink-0 text-emerald-600" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-emerald-900">New Finish Unlocked!</p>
              <p className="text-[11px] text-emerald-700">{modal.newlyUnlocked} is ready in Gallery.</p>
            </div>
          </div>
        ) : nextUnlock ? (
          <div className="mt-3.5 rounded-2xl bg-[#F3ECE0] p-3 ring-1 ring-amber-900/10">
            <div className="flex items-center justify-between text-xs font-bold text-stone-800">
              <span>Next Unlock: {nextUnlock.name}</span>
              <span className="text-amber-800">
                {nextUnlock.current}/{nextUnlock.target}
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-stone-200">
              <div
                className="h-full rounded-full bg-amber-600 transition-all"
                style={{ width: `${Math.min(100, Math.round((nextUnlock.current / nextUnlock.target) * 100))}%` }}
              />
            </div>
            <p className="mt-1 text-[10px] text-stone-500">{nextUnlock.label}</p>
          </div>
        ) : null}

        {/* Export & Share */}
        <div className="mt-3.5 flex gap-2">
          <button
            type="button"
            onClick={handleDownloadPng}
            className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-stone-200/80 text-xs font-bold text-stone-800 transition active:scale-95"
          >
            <Download className="h-4 w-4" /> Save 2× PNG
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-100 text-xs font-bold text-amber-900 transition active:scale-95"
          >
            <Share2 className="h-4 w-4" /> {copied ? "Copied!" : "Share"}
          </button>
        </div>

        {/* 1-Tap Play Again / Next Card */}
        <div className="mt-2.5 flex gap-2">
          <button
            type="button"
            onClick={() => {
              if (modal.isDaily && modal.dailyDate) {
                loadDailyCard(modal.dailyDate);
              } else {
                loadCard(modal.cardId, true);
              }
            }}
            className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-900/15 bg-white text-xs font-bold text-stone-800 transition active:scale-95"
          >
            <RotateCcw className="h-4 w-4" /> Play Again
          </button>
          <button
            type="button"
            onClick={() => loadCard(nextCard.id, false)}
            className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-700 text-xs font-bold text-white shadow-xs transition active:scale-95"
          >
            Next Card <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
