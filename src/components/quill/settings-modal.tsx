"use client";

import Link from "next/link";
import { Volume2, VolumeX, Smartphone, X, LogIn, CloudCheck, Target } from "lucide-react";
import { SignOutButton } from "@/components/sign-out-button";
import { TOLERANCE_PRESETS } from "@/lib/quill/colors";
import type { ToleranceMode } from "@/lib/quill/types";
import { useQuillStore } from "@/store/use-quill-store";

export function SettingsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const soundEnabled = useQuillStore((s) => s.soundEnabled);
  const hapticsEnabled = useQuillStore((s) => s.hapticsEnabled);
  const toleranceMode = useQuillStore((s) => s.toleranceMode);
  const coilPadSide = useQuillStore((s) => s.coilPadSide);
  const showPlacementScore = useQuillStore((s) => s.showPlacementScore);
  const user = useQuillStore((s) => s.user);
  const setSoundEnabled = useQuillStore((s) => s.setSoundEnabled);
  const setHapticsEnabled = useQuillStore((s) => s.setHapticsEnabled);
  const setToleranceMode = useQuillStore((s) => s.setToleranceMode);
  const setCoilPadSide = useQuillStore((s) => s.setCoilPadSide);
  const setShowPlacementScore = useQuillStore((s) => s.setShowPlacementScore);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Workshop Settings"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/50 p-3 backdrop-blur-xs sm:items-center"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-notice-in w-full max-w-sm rounded-3xl bg-[#FBF7F0] p-5 shadow-2xl ring-1 ring-amber-900/15"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-stone-900">Workshop Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-stone-200/70 text-stone-700 active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Audio & Haptics */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`flex h-12 items-center justify-center gap-2 rounded-2xl text-xs font-bold transition active:scale-95 ${
              soundEnabled
                ? "bg-amber-800 text-amber-50"
                : "bg-stone-200/80 text-stone-600"
            }`}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            Sound {soundEnabled ? "On" : "Muted"}
          </button>
          <button
            type="button"
            onClick={() => setHapticsEnabled(!hapticsEnabled)}
            className={`flex h-12 items-center justify-center gap-2 rounded-2xl text-xs font-bold transition active:scale-95 ${
              hapticsEnabled
                ? "bg-amber-800 text-amber-50"
                : "bg-stone-200/80 text-stone-600"
            }`}
          >
            <Smartphone className="h-4 w-4" />
            Haptics {hapticsEnabled ? "On" : "Off"}
          </button>
        </div>

        {/* Show Placement Score Toggle (off by default) */}
        <div className="mt-3">
          <button
            type="button"
            role="switch"
            aria-checked={showPlacementScore}
            onClick={() => setShowPlacementScore(!showPlacementScore)}
            className={`flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-left transition active:scale-[0.99] ${
              showPlacementScore
                ? "bg-amber-100 ring-2 ring-amber-700"
                : "bg-[#F3ECE0] hover:bg-amber-50"
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Target
                className={`h-4 w-4 shrink-0 ${
                  showPlacementScore ? "text-amber-800" : "text-stone-500"
                }`}
              />
              <div>
                <span className="text-xs font-bold text-stone-900">Show Score on Placement</span>
                <p className="text-[11px] text-stone-600">
                  Show accuracy score &amp; size feedback when placing a coil
                </p>
              </div>
            </div>
            <span
              className={`ml-2 flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                showPlacementScore ? "bg-amber-700" : "bg-stone-300"
              }`}
            >
              <span
                className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                  showPlacementScore ? "translate-x-4" : "translate-x-0"
                }`}
              />
            </span>
          </button>
        </div>

        {/* Coil Pad Side (Right-handed default, switchable to Left) */}
        <div className="mt-4">
          <p className="mb-1.5 text-xs font-bold text-stone-700">Coil Pad Position</p>
          <div className="grid grid-cols-2 gap-2">
            {(["left", "right"] as const).map((side) => {
              const active = coilPadSide === side;
              return (
                <button
                  key={side}
                  type="button"
                  onClick={() => setCoilPadSide(side)}
                  className={`flex h-10 items-center justify-center rounded-2xl text-xs font-bold capitalize transition active:scale-95 ${
                    active
                      ? "bg-amber-800 text-amber-50 shadow-xs"
                      : "bg-[#F3ECE0] text-stone-700 hover:bg-amber-50"
                  }`}
                >
                  {side} Side
                </button>
              );
            })}
          </div>
        </div>

        {/* Lock-In Precision Tolerance Feel */}
        <div className="mt-4">
          <p className="mb-1.5 text-xs font-bold text-stone-700">Lock-In Precision Feel</p>
          <div className="flex flex-col gap-1.5">
            {(["cozy", "standard", "artisan"] as ToleranceMode[]).map((mode) => {
              const preset = TOLERANCE_PRESETS[mode];
              const active = toleranceMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setToleranceMode(mode)}
                  className={`flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-left transition active:scale-[0.99] ${
                    active
                      ? "bg-amber-100 ring-2 ring-amber-700"
                      : "bg-[#F3ECE0] hover:bg-amber-50"
                  }`}
                >
                  <div>
                    <span className="text-xs font-bold text-stone-900">{preset.label}</span>
                    <p className="text-[11px] text-stone-600">{preset.description}</p>
                  </div>
                  <span
                    className={`h-4 w-4 rounded-full border-2 ${
                      active ? "border-amber-700 bg-amber-700" : "border-stone-400"
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Account & Cloud Sync */}
        <div className="mt-4 rounded-2xl bg-[#F3ECE0] p-3.5 ring-1 ring-amber-900/10">
          {user ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                  <CloudCheck className="h-4 w-4" /> Cloud Sync Active
                </div>
                <p className="truncate text-[11px] text-stone-600">
                  {user.name || user.email}
                </p>
              </div>
              <SignOutButton className="rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-stone-700 shadow-xs ring-1 ring-stone-200 active:scale-95" />
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-stone-900">Save Across Devices</p>
                <p className="text-[11px] text-stone-600">
                  Sign in to sync your cards, streaks &amp; finishes.
                </p>
              </div>
              <Link
                href="/auth"
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-amber-800 px-3 text-xs font-bold text-white shadow-xs active:scale-95"
              >
                <LogIn className="h-3.5 w-3.5" /> Sign in
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
