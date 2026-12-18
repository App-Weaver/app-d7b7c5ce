"use client";

import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Calendar,
  Download,
  Image as ImageIcon,
  Palette,
  Settings,
  Sparkles,
  Trash2,
} from "lucide-react";
import { quillAudio } from "@/lib/quill/audio";
import { formatLocalDate } from "@/lib/quill/daily";
import { exportCardToPngDataUrl } from "@/lib/quill/renderer";
import { type AppView, useQuillStore } from "@/store/use-quill-store";
import { CardCanvas } from "./card-canvas";
import { CompletionModal } from "./completion-modal";
import { DailySheet } from "./daily-sheet";
import { GallerySheet } from "./gallery-sheet";
import { LibrarySheet } from "./library-sheet";
import { SettingsModal } from "./settings-modal";
import { WindingWorkbench } from "./winding-workbench";

const NAV_ITEMS: { id: AppView; label: string; icon: typeof Sparkles }[] = [
  { id: "play", label: "Craft", icon: Sparkles },
  { id: "daily", label: "Daily", icon: Calendar },
  { id: "library", label: "Library", icon: BookOpen },
  { id: "freeform", label: "Studio", icon: Palette },
  { id: "gallery", label: "Gallery", icon: ImageIcon },
];

export function QuillCraftApp() {
  const cardCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const activeView = useQuillStore((s) => s.activeView);
  const activeDailyDate = useQuillStore((s) => s.activeDailyDate);
  const activeCardstock = useQuillStore((s) => s.activeCardstock);
  const activeFinish = useQuillStore((s) => s.activeFinish);
  const placedCoils = useQuillStore((s) => s.placedCoils);
  const freeformCoils = useQuillStore((s) => s.freeformCoils);
  const soundEnabled = useQuillStore((s) => s.soundEnabled);
  const hapticsEnabled = useQuillStore((s) => s.hapticsEnabled);
  const stats = useQuillStore((s) => s.stats);

  const setView = useQuillStore((s) => s.setView);
  const getActiveCard = useQuillStore((s) => s.getActiveCard);
  const clearFreeform = useQuillStore((s) => s.clearFreeform);
  const hydrateFromServer = useQuillStore((s) => s.hydrateFromServer);

  const card = getActiveCard();
  const lockedCount = placedCoils.filter((c) => c.locked).length;
  const totalSlots = card?.slots.length ?? 0;

  // Keep Web Audio & haptics engine in sync with store preferences
  useEffect(() => {
    quillAudio.setPreferences(soundEnabled, hapticsEnabled);
  }, [soundEnabled, hapticsEnabled]);

  // Hydrate cloud session & migrate guest progress seamlessly on sign-in
  useEffect(() => {
    let active = true;
    async function syncAccount() {
      try {
        const res = await fetch("/api/progress", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          signedIn?: boolean;
          user?: { id: string; email: string; name: string } | null;
          progress?: Record<string, never>;
          dailyCompletions?: Record<string, never>;
          stats?: never;
        };
        if (!active) return;

        if (data.signedIn && data.user) {
          const local = useQuillStore.getState();
          // Push any guest local progress up to the user's account
          if (
            Object.keys(local.progress).length > 0 ||
            Object.keys(local.dailyCompletions).length > 0
          ) {
            await fetch("/api/progress/sync", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                progress: local.progress,
                dailyCompletions: local.dailyCompletions,
              }),
            }).catch(() => {});
          }
          hydrateFromServer({
            user: data.user,
            progress: data.progress,
            dailyCompletions: data.dailyCompletions,
            stats: data.stats,
          });
        }
      } catch {
        // Guest mode works offline / without DB
      }
    }
    void syncAccount();
    return () => {
      active = false;
    };
  }, [hydrateFromServer]);

  const handleExportFreeform = () => {
    const dataUrl = exportCardToPngDataUrl({
      coils: freeformCoils,
      cardstockId: activeCardstock,
      finish: activeFinish,
      title: "freeform-card",
    });
    if (!dataUrl) return;
    const link = document.createElement("a");
    link.download = `quillcraft-studio-${Date.now()}.png`;
    link.href = dataUrl;
    link.click();
  };

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#F4EDE1] text-stone-900 select-none">
      {/* Compact Top Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-amber-900/10 bg-[#FBF7F0]/95 px-3 backdrop-blur-sm">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-700 text-xs font-black text-amber-50 shadow-xs">
            Q
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm leading-tight font-extrabold text-stone-900">
              {activeView === "play"
                ? card?.title ?? "QuillCraft"
                : activeView === "freeform"
                  ? "Freeform Studio"
                  : activeView === "daily"
                    ? "Daily Challenge"
                    : activeView === "library"
                      ? "Card Library · 40"
                      : "Gallery & Paper"}
            </h1>
            {activeView === "play" && card && (
              <p className="text-[10px] leading-tight font-semibold text-amber-800">
                {activeDailyDate
                  ? `Daily · ${formatLocalDate(activeDailyDate)}`
                  : `${lockedCount}/${totalSlots} coils placed`}
              </p>
            )}
            {activeView === "freeform" && (
              <p className="text-[10px] leading-tight font-semibold text-stone-500">
                {freeformCoils.length} pieces · Magnetic snap on
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {activeView === "play" && card && (
            <div className="flex items-center gap-1.5 rounded-full bg-amber-100/90 px-2.5 py-1 text-[11px] font-bold text-amber-900">
              <span>
                {lockedCount}/{totalSlots}
              </span>
            </div>
          )}

          {activeView === "freeform" && (
            <>
              <button
                type="button"
                disabled={freeformCoils.length === 0}
                onClick={handleExportFreeform}
                className="flex h-8 items-center gap-1 rounded-xl bg-amber-700 px-2.5 text-xs font-bold text-white active:scale-95 disabled:opacity-40"
                title="Export 1200x1600 PNG"
              >
                <Download className="h-3.5 w-3.5" /> PNG
              </button>
              <button
                type="button"
                disabled={freeformCoils.length === 0}
                onClick={clearFreeform}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-stone-200/80 text-stone-700 active:scale-95 disabled:opacity-40"
                aria-label="Clear Freeform canvas"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Workshop Settings"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F3ECE0] text-stone-700 transition hover:bg-amber-100 active:scale-95"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area (relative so CardCanvas fills screen behind translucent Workbench) */}
      <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {(activeView === "play" || activeView === "freeform") && (
          <>
            <CardCanvas externalCanvasRef={cardCanvasRef} />
            <WindingWorkbench cardCanvasRef={cardCanvasRef} />
          </>
        )}
        {activeView === "library" && <LibrarySheet />}
        {activeView === "daily" && <DailySheet />}
        {activeView === "gallery" && <GallerySheet />}
      </main>

      {/* Mobile-First Bottom Navigation Bar (44px+ touch targets + safe-area inset) */}
      <nav
        aria-label="Primary navigation"
        className="flex shrink-0 items-center justify-around border-t border-amber-900/10 bg-[#FBF7F0] px-1 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom))]"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              className={`relative flex h-11 min-w-[58px] flex-col items-center justify-center rounded-xl px-2 transition active:scale-95 ${
                active ? "text-amber-800" : "text-stone-500 hover:text-stone-800"
              }`}
            >
              <Icon className={`h-4.5 w-4.5 ${active ? "stroke-[2.5]" : "stroke-[1.9]"}`} />
              <span className={`mt-0.5 text-[10px] font-bold ${active ? "text-amber-900" : ""}`}>
                {item.label}
              </span>
              {item.id === "daily" && stats.currentStreak > 0 && (
                <span className="absolute top-1 right-2 h-2 w-2 rounded-full bg-amber-600" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <CompletionModal />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
