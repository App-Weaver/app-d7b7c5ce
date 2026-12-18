"use client";

import { useEffect, useState } from "react";
import { Calendar, Check, Flame, Play, Share2, Star, Trophy } from "lucide-react";
import {
  buildDailyShareText,
  formatCountdown,
  formatLocalDate,
  getDailyChallengeCard,
  getMonthDates,
  getMsUntilNextLocalMidnight,
  getTodayLocalDateString,
} from "@/lib/quill/daily";
import { useQuillStore } from "@/store/use-quill-store";
import { CardThumbnail } from "./card-thumbnail";

export function DailySheet() {
  const todayLocal = getTodayLocalDateString();
  const todayCard = getDailyChallengeCard(todayLocal);
  const dailyCompletions = useQuillStore((s) => s.dailyCompletions);
  const stats = useQuillStore((s) => s.stats);
  const loadDailyCard = useQuillStore((s) => s.loadDailyCard);

  const [countdown, setCountdown] = useState(() =>
    formatCountdown(getMsUntilNextLocalMidnight()),
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown(formatCountdown(getMsUntilNextLocalMidnight()));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const currentMonth = todayLocal.slice(0, 7);
  const { year, month, firstWeekday, days } = getMonthDates(currentMonth);
  const monthLabel = new Date(year, month - 1, 1).toLocaleString(undefined, {
    month: "long",
    year: "numeric",
  });

  const todayCompletion = dailyCompletions[todayLocal];

  const handleShareToday = async () => {
    if (!todayCompletion) return;
    const text = buildDailyShareText({
      dateStr: todayLocal,
      title: todayCard.title,
      accuracy: todayCompletion.accuracyScore,
      stars: todayCompletion.stars,
      durationMs: todayCompletion.durationMs,
      slotAccuracies: Array.from({ length: todayCard.slots.length }, () =>
        todayCompletion.accuracyScore / 100,
      ),
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-3 overflow-y-auto bg-[#F4EDE1] px-3.5 py-3 pb-8">
      {/* Today's Featured Daily Card */}
      <div className="flex items-center gap-3.5 rounded-3xl bg-[#FBF7F0] p-3.5 shadow-sm ring-1 ring-amber-950/10">
        <CardThumbnail
          card={todayCard}
          completed={Boolean(todayCompletion)}
          className="h-32 w-24 rounded-xl"
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800">
            <Calendar className="h-3.5 w-3.5" />
            <span>{formatLocalDate(todayLocal)}</span>
          </div>
          <h2 className="mt-0.5 truncate text-base font-bold text-stone-900">
            {todayCard.title}
          </h2>
          <p className="text-xs text-stone-500">
            {todayCard.slots.length} coils · Next card in{" "}
            <span className="font-mono font-semibold text-stone-700">{countdown}</span>
          </p>

          {todayCompletion ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                <Check className="h-3.5 w-3.5" /> {todayCompletion.accuracyScore}%
              </span>
              <button
                type="button"
                onClick={() => void handleShareToday()}
                className="inline-flex h-8 items-center gap-1 rounded-xl bg-amber-800 px-3 text-xs font-semibold text-white active:scale-95"
              >
                <Share2 className="h-3.5 w-3.5" /> {copied ? "Copied!" : "Share"}
              </button>
              <button
                type="button"
                onClick={() => loadDailyCard(todayLocal)}
                className="inline-flex h-8 items-center gap-1 rounded-xl bg-stone-200 px-3 text-xs font-semibold text-stone-700 active:scale-95"
              >
                Replay
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => loadDailyCard(todayLocal)}
              className="mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-amber-700 text-sm font-bold text-white shadow-xs transition active:scale-95"
            >
              <Play className="h-4 w-4" /> Craft Today&apos;s Card
            </button>
          )}
        </div>
      </div>

      {/* Cumulative & Streak Stats (Zero punishing resets) */}
      <div className="grid grid-cols-3 gap-2">
        <div className="flex flex-col items-center rounded-2xl bg-[#FBF7F0] p-2.5 ring-1 ring-amber-950/10">
          <Flame className="h-4 w-4 text-amber-600" />
          <span className="mt-0.5 text-lg font-extrabold text-stone-900">{stats.currentStreak}</span>
          <span className="text-[10px] font-medium text-stone-500">Current Streak</span>
        </div>
        <div className="flex flex-col items-center rounded-2xl bg-[#FBF7F0] p-2.5 ring-1 ring-amber-950/10">
          <Trophy className="h-4 w-4 text-amber-700" />
          <span className="mt-0.5 text-lg font-extrabold text-stone-900">{stats.longestStreak}</span>
          <span className="text-[10px] font-medium text-stone-500">Best Streak</span>
        </div>
        <div className="flex flex-col items-center rounded-2xl bg-[#FBF7F0] p-2.5 ring-1 ring-amber-950/10">
          <Star className="h-4 w-4 text-emerald-600" />
          <span className="mt-0.5 text-lg font-extrabold text-stone-900">
            {stats.totalDailiesCompleted}
          </span>
          <span className="text-[10px] font-medium text-stone-500">Total Dailies</span>
        </div>
      </div>

      {/* Monthly Calendar Archive */}
      <div className="rounded-3xl bg-[#FBF7F0] p-3.5 shadow-xs ring-1 ring-amber-950/10">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-bold text-stone-900">{monthLabel} Archive</h3>
          <span className="text-[11px] text-stone-500">Tap any past day to play</span>
        </div>

        <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-bold text-stone-400">
          {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
            <span key={i}>{d}</span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: firstWeekday }).map((_, i) => (
            <div key={`pad-${i}`} />
          ))}
          {days.map((dateStr) => {
            const dayNum = Number(dateStr.slice(8, 10));
            const isFuture = dateStr > todayLocal;
            const isToday = dateStr === todayLocal;
            const comp = dailyCompletions[dateStr];

            return (
              <button
                key={dateStr}
                type="button"
                disabled={isFuture}
                onClick={() => loadDailyCard(dateStr)}
                className={`relative flex h-10 flex-col items-center justify-center rounded-xl text-xs font-bold transition active:scale-95 ${
                  comp
                    ? "bg-emerald-600 text-white shadow-xs"
                    : isToday
                      ? "bg-amber-700 text-white ring-2 ring-amber-300"
                      : isFuture
                        ? "bg-stone-100 text-stone-300"
                        : "bg-[#F3ECE0] text-stone-700 hover:bg-amber-100"
                }`}
              >
                <span>{dayNum}</span>
                {comp && (
                  <span className="text-[8px] leading-none text-emerald-100">
                    {"★".repeat(comp.stars)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
