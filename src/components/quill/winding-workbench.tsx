"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw, RotateCw, Trash2, Undo2, Sparkles } from "lucide-react";
import { quillAudio } from "@/lib/quill/audio";
import { getPaperColor, PAPER_COLORS, SHAPE_LIST } from "@/lib/quill/colors";
import {
  evaluatePlacement,
  rollDurationToRadius,
  snapToNeighborFreeform,
} from "@/lib/quill/geometry";
import { drawQuilledCoil } from "@/lib/quill/renderer";
import { COIL_R_MAX, COIL_R_MIN, type PlacedCoil } from "@/lib/quill/types";
import { useQuillStore } from "@/store/use-quill-store";
import { ShapeIcon } from "./shape-icon";

function makeCoilId(): string {
  return `coil_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function nowMs(): number {
  return performance.now();
}

export function WindingWorkbench({
  cardCanvasRef,
}: {
  cardCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
}) {
  const activeView = useQuillStore((s) => s.activeView);
  const activeFinish = useQuillStore((s) => s.activeFinish);
  const workbench = useQuillStore((s) => s.workbench);
  const hintSlotId = useQuillStore((s) => s.hintSlotId);
  const selectedCoilId = useQuillStore((s) => s.selectedCoilId);
  const placedCoils = useQuillStore((s) => s.placedCoils);
  const freeformCoils = useQuillStore((s) => s.freeformCoils);
  const undoStack = useQuillStore((s) => s.undoStack);
  const toleranceMode = useQuillStore((s) => s.toleranceMode);
  const comboStreak = useQuillStore((s) => s.comboStreak);

  const getActiveCard = useQuillStore((s) => s.getActiveCard);
  const setActiveColor = useQuillStore((s) => s.setActiveColor);
  const setActiveShape = useQuillStore((s) => s.setActiveShape);
  const setWorkbenchRadius = useQuillStore((s) => s.setWorkbenchRadius);
  const clearWorkbench = useQuillStore((s) => s.clearWorkbench);
  const placeNewCoil = useQuillStore((s) => s.placeNewCoil);
  const lockCoilToSlot = useQuillStore((s) => s.lockCoilToSlot);
  const setMismatchPill = useQuillStore((s) => s.setMismatchPill);
  const nudgeSelectedAngle = useQuillStore((s) => s.nudgeSelectedAngle);
  const removeCoil = useQuillStore((s) => s.removeCoil);
  const undo = useQuillStore((s) => s.undo);

  const isFreeform = activeView === "freeform";
  const card = getActiveCard();
  const hintSlot = !isFreeform && card && hintSlotId
    ? card.slots.find((sl) => sl.id === hintSlotId) ?? null
    : null;

  const paletteIds = isFreeform
    ? PAPER_COLORS.map((c) => c.id)
    : card?.palette ?? PAPER_COLORS.slice(0, 6).map((c) => c.id);

  // Winding state
  const [isRolling, setIsRolling] = useState(false);
  const [liveRadius, setLiveRadius] = useState(workbench.radius);
  const [toolSpinDeg, setToolSpinDeg] = useState(0);
  const [settlePop, setSettlePop] = useState(false);

  // Dragging rolled coil directly from workbench onto card canvas
  const [dragGhost, setDragGhost] = useState<{
    x: number;
    y: number;
    pointerId: number;
    isTouch: boolean;
  } | null>(null);

  const rollStartRef = useRef<number>(0);
  const lastTickStepRef = useRef<number>(-1);
  const rafRef = useRef<number>(0);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ghostCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const displayedRadius = isRolling ? liveRadius : workbench.radius;

  // Animate hold-to-roll growth + ascending Web Audio paper-click ticks
  useEffect(() => {
    if (!isRolling) return;
    rollStartRef.current = performance.now();
    lastTickStepRef.current = -1;

    const step = (now: number) => {
      const elapsed = now - rollStartRef.current;
      const r = rollDurationToRadius(elapsed);
      setLiveRadius(r);
      setToolSpinDeg((prev) => (prev + 11) % 360);

      const progress = (r - COIL_R_MIN) / (COIL_R_MAX - COIL_R_MIN);
      const tickStep = Math.floor(progress * 14);
      if (tickStep > lastTickStepRef.current) {
        lastTickStepRef.current = tickStep;
        quillAudio.playWindTick(progress);
      }

      rafRef.current = window.requestAnimationFrame(step);
    };

    rafRef.current = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafRef.current);
  }, [isRolling]);

  // Render live 2.5D coil preview inside the winding pad canvas
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // Reference scale: card width ~ 300px -> coil radius 0.085 maps to ~44% of pad radius
    const refCardW = W * 4.4;

    // Faint ghost target-radius ring if user recently tapped a blueprint slot
    if (hintSlot && !isFreeform) {
      const targetPx = hintSlot.radius * refCardW;
      const targetColor = getPaperColor(hintSlot.colorId);
      ctx.save();
      ctx.strokeStyle = targetColor.hex;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, Math.min(W * 0.45, targetPx), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    if (isRolling || workbench.ready) {
      drawQuilledCoil(
        ctx,
        {
          x: 0.5,
          y: 0.5,
          radius: displayedRadius,
          angle: 0,
          shape: isRolling ? "loose_coil" : workbench.shape,
          colorId: workbench.colorId,
          finish: activeFinish,
        },
        refCardW,
        H,
        { cardstockBaseHex: "#FBF7F0" },
      );
    }
  }, [
    displayedRadius,
    isRolling,
    workbench.ready,
    workbench.shape,
    workbench.colorId,
    activeFinish,
    hintSlot,
    isFreeform,
  ]);

  // Render floating drag ghost coil when dragging from workbench to card
  useEffect(() => {
    if (!dragGhost) return;
    const canvas = ghostCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const cardRect = cardCanvasRef.current?.getBoundingClientRect();
    const cardW = cardRect ? cardRect.width : 300;
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    drawQuilledCoil(
      ctx,
      {
        x: 0.5,
        y: 0.5,
        radius: (workbench.radius * cardW) / W,
        angle: 0,
        shape: workbench.shape,
        colorId: workbench.colorId,
        finish: activeFinish,
      },
      W,
      H,
      { lifted: true, cardstockBaseHex: "#FBF7F0" },
    );
  }, [dragGhost, workbench.radius, workbench.shape, workbench.colorId, activeFinish, cardCanvasRef]);

  const dropCoilAtNormalized = (nx: number, ny: number) => {
    const newId = makeCoilId();
    let finalX = Math.max(0.06, Math.min(0.94, nx));
    let finalY = Math.max(0.06, Math.min(0.94, ny));

    if (isFreeform) {
      const snapped = snapToNeighborFreeform(finalX, finalY, workbench.radius, freeformCoils);
      finalX = snapped.x;
      finalY = snapped.y;
    }

    const coil: PlacedCoil = {
      id: newId,
      x: finalX,
      y: finalY,
      radius: workbench.radius,
      angle: hintSlot && !isFreeform ? 0 : 0,
      shape: workbench.shape,
      colorId: workbench.colorId,
      finish: activeFinish,
      locked: false,
    };

    placeNewCoil(coil);

    // Immediately test 5-point lock-in on drop!
    if (!isFreeform && card) {
      const lockedSet = new Set(
        useQuillStore
          .getState()
          .placedCoils.filter((c) => c.locked && c.slotId)
          .map((c) => c.slotId),
      );
      const unfilled = card.slots.filter((sl) => !lockedSet.has(sl.id));
      const evalRes = evaluatePlacement(coil, unfilled, toleranceMode);
      if (evalRes.locked && evalRes.slot) {
        lockCoilToSlot(coil.id, evalRes.slot.id, {
          x: evalRes.slot.x,
          y: evalRes.slot.y,
          radius: evalRes.slot.radius,
          angle: evalRes.slot.angle,
          sizeAccuracy: evalRes.sizeAccuracy ?? 0.9,
          angleAccuracy: evalRes.angleAccuracy ?? 0.95,
        });
        if (useQuillStore.getState().completionModal?.open) {
          quillAudio.playCompletionArpeggio();
        } else {
          quillAudio.playLockChime(comboStreak + 1);
        }
      } else if (evalRes.reason) {
        setMismatchPill(evalRes.reason);
        quillAudio.playMismatchTap();
      } else {
        quillAudio.playReleaseSettle();
      }
    } else {
      quillAudio.playPinchSnap();
    }
  };

  // Pad pointer handlers:
  // - If coil not ready -> press & hold to wind; release sets radius & springs open
  // - If coil IS ready -> dragging upward onto card places it directly; quick tap & hold starts a fresh re-roll
  const padDownTimeRef = useRef<number>(0);
  const padDownPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const padPointerModeRef = useRef<"roll" | "maybe_drag" | "drag" | null>(null);

  const handlePadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    padDownTimeRef.current = performance.now();
    padDownPosRef.current = { x: e.clientX, y: e.clientY };

    if (workbench.ready) {
      padPointerModeRef.current = "maybe_drag";
    } else {
      padPointerModeRef.current = "roll";
      setLiveRadius(COIL_R_MIN);
      setIsRolling(true);
    }
  };

  const handlePadPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (padPointerModeRef.current === "maybe_drag") {
      const dist = Math.hypot(
        e.clientX - padDownPosRef.current.x,
        e.clientY - padDownPosRef.current.y,
      );
      if (dist > 8) {
        padPointerModeRef.current = "drag";
        setDragGhost({
          x: e.clientX,
          y: e.clientY,
          pointerId: e.pointerId,
          isTouch: e.pointerType === "touch",
        });
      }
    } else if (padPointerModeRef.current === "drag") {
      setDragGhost({
        x: e.clientX,
        y: e.clientY,
        pointerId: e.pointerId,
        isTouch: e.pointerType === "touch",
      });
    }
  };

  const handlePadPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const mode = padPointerModeRef.current;
    padPointerModeRef.current = null;

    if (mode === "roll") {
      setIsRolling(false);
      const elapsed = nowMs() - rollStartRef.current;
      const finalR = rollDurationToRadius(Math.max(120, elapsed));
      setLiveRadius(finalR);
      setWorkbenchRadius(finalR, true);
      quillAudio.playReleaseSettle();
      setSettlePop(true);
      window.setTimeout(() => setSettlePop(false), 260);
      return;
    }

    if (mode === "drag") {
      setDragGhost(null);
      const cardRect = cardCanvasRef.current?.getBoundingClientRect();
      if (cardRect) {
        const touchLift = e.pointerType === "touch" ? -42 : 0;
        const dropY = e.clientY + touchLift;
        if (
          e.clientX >= cardRect.left - 24 &&
          e.clientX <= cardRect.right + 24 &&
          dropY >= cardRect.top - 24 &&
          dropY <= cardRect.bottom + 24
        ) {
          const nx = (e.clientX - cardRect.left) / cardRect.width;
          const ny = (dropY - cardRect.top) / cardRect.height;
          dropCoilAtNormalized(nx, ny);
        }
      }
      return;
    }

    if (mode === "maybe_drag") {
      // Quick tap on ready coil -> start fresh re-roll cleanly
      clearWorkbench(false);
    }
  };

  const activeColor = getPaperColor(workbench.colorId);
  const selectedUnpinned = (isFreeform ? freeformCoils : placedCoils).find(
    (c) => c.id === selectedCoilId && !c.locked,
  );
  const rollPercent = Math.round(
    ((displayedRadius - COIL_R_MIN) / (COIL_R_MAX - COIL_R_MIN)) * 100,
  );

  return (
    <div className="relative z-20 flex flex-col gap-1.5 border-t border-amber-900/10 bg-[#FBF7F0]/95 px-2.5 pt-2 pb-1.5 shadow-[0_-6px_24px_rgba(62,40,22,0.08)] backdrop-blur-md">
      {/* Contextual Selected Coil Nudge Controls */}
      {selectedUnpinned && (
        <div className="animate-notice-in flex items-center justify-between gap-1.5 rounded-xl bg-amber-100/80 px-2.5 py-1 ring-1 ring-amber-900/10">
          <span className="text-[11px] font-semibold text-amber-950">Rotate piece</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                nudgeSelectedAngle(-45);
                quillAudio.playPinchSnap();
              }}
              className="flex h-8 min-w-[38px] items-center justify-center rounded-lg bg-white px-2 text-xs font-semibold text-stone-800 shadow-xs active:scale-95"
              aria-label="Rotate left 45 degrees"
            >
              -45°
            </button>
            <button
              type="button"
              onClick={() => {
                nudgeSelectedAngle(-15);
                quillAudio.playPinchSnap();
              }}
              className="flex h-8 min-w-[36px] items-center justify-center rounded-lg bg-white px-1.5 text-xs font-semibold text-stone-800 shadow-xs active:scale-95"
              aria-label="Rotate left 15 degrees"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                nudgeSelectedAngle(15);
                quillAudio.playPinchSnap();
              }}
              className="flex h-8 min-w-[36px] items-center justify-center rounded-lg bg-white px-1.5 text-xs font-semibold text-stone-800 shadow-xs active:scale-95"
              aria-label="Rotate right 15 degrees"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                nudgeSelectedAngle(45);
                quillAudio.playPinchSnap();
              }}
              className="flex h-8 min-w-[38px] items-center justify-center rounded-lg bg-white px-2 text-xs font-semibold text-stone-800 shadow-xs active:scale-95"
              aria-label="Rotate right 45 degrees"
            >
              +45°
            </button>
            <button
              type="button"
              onClick={() => {
                removeCoil(selectedUnpinned.id, !isFreeform);
                quillAudio.playMismatchTap();
              }}
              className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg bg-rose-100 text-rose-700 active:scale-95"
              aria-label="Discard piece"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Row 1: Color Strip Swatch Tray */}
      <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 no-scrollbar">
        {paletteIds.map((cid) => {
          const color = getPaperColor(cid);
          const isSelected = workbench.colorId === cid;
          const isHinted = hintSlot?.colorId === cid && !isFreeform;
          return (
            <button
              key={cid}
              type="button"
              onClick={() => {
                setActiveColor(cid);
                quillAudio.playPinchSnap();
              }}
              aria-label={`Paper strip ${color.name}`}
              title={color.name}
              className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90 ${
                isSelected
                  ? "scale-105 ring-2 ring-amber-700 ring-offset-2 ring-offset-[#FBF7F0]"
                  : "ring-1 ring-black/15"
              }`}
              style={{ backgroundColor: color.hex }}
            >
              {isHinted && !isSelected && (
                <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-white" />
              )}
              {isSelected && (
                <span className="h-2.5 w-2.5 rounded-full bg-white/90 shadow-xs" />
              )}
            </button>
          );
        })}
      </div>

      {/* Row 2: Hold-to-Roll Slotted Quilling Pad + Quick Actions */}
      <div className="flex items-center gap-2.5">
        {/* Hold-to-Roll Pad */}
        <div
          role="button"
          tabIndex={0}
          aria-label={
            workbench.ready
              ? "Drag rolled coil onto card, or tap to unroll"
              : "Press and hold to wind paper coil to size"
          }
          style={{ touchAction: "none" }}
          onPointerDown={handlePadPointerDown}
          onPointerMove={handlePadPointerMove}
          onPointerUp={handlePadPointerUp}
          onPointerCancel={handlePadPointerUp}
          className={`relative flex h-[78px] flex-1 cursor-pointer items-center gap-3 rounded-2xl border-2 px-3 transition-all select-none ${
            isRolling
              ? "border-amber-600 bg-amber-50/90 shadow-inner"
              : workbench.ready
                ? "border-emerald-600/60 bg-white shadow-sm"
                : "border-dashed border-amber-800/30 bg-[#F5EFE4] hover:border-amber-700/50"
          }`}
        >
          {/* Live coil + spinning slotted tool */}
          <div
            className={`relative flex h-[64px] w-[64px] shrink-0 items-center justify-center rounded-full bg-[#FBF7F0] ring-1 ring-amber-900/15 transition-transform ${
              settlePop ? "scale-110" : "scale-100"
            }`}
          >
            <canvas ref={previewCanvasRef} width={128} height={128} className="h-16 w-16" />
            {!workbench.ready && (
              <div
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
                style={{ transform: `rotate(${toolSpinDeg}deg)` }}
              >
                <div className="h-5 w-1.5 rounded-full bg-amber-800/80 shadow-xs ring-1 ring-amber-200/70" />
              </div>
            )}
          </div>

          {/* Diegetic status & strip feed */}
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/15"
                style={{ backgroundColor: activeColor.hex }}
              />
              <span className="truncate text-xs font-bold text-stone-800">
                {isRolling
                  ? `Winding… ${rollPercent}%`
                  : workbench.ready
                    ? "Drag onto card"
                    : "Hold to wind coil"}
              </span>
            </div>

            {/* Live strip feed meter */}
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-stone-200/90">
              <div
                className="h-full rounded-full transition-[width] duration-75"
                style={{
                  width: `${isRolling || workbench.ready ? Math.max(8, rollPercent) : 0}%`,
                  backgroundColor: activeColor.hex,
                }}
              />
            </div>

            <span className="mt-1 text-[10px] font-medium text-stone-500">
              {isRolling
                ? "Release at target ring"
                : workbench.ready
                  ? "Pinch a shape below or drag up"
                  : hintSlot && !isFreeform
                    ? "Match dashed guide ring"
                    : "Hold longer for larger coils"}
            </span>
          </div>
        </div>

        {/* Right Quick Action Stack (44px+ touch targets) */}
        <div className="flex flex-col gap-1.5">
          {workbench.ready ? (
            <>
              <button
                type="button"
                onClick={() => {
                  const tx = hintSlot && !isFreeform ? hintSlot.x : 0.5;
                  const ty = hintSlot && !isFreeform ? hintSlot.y : 0.5;
                  dropCoilAtNormalized(tx, ty);
                }}
                className="flex h-9 items-center justify-center gap-1 rounded-xl bg-amber-700 px-3 text-xs font-semibold text-white shadow-xs transition active:scale-95"
                title="Place on card"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Place
              </button>
              <button
                type="button"
                onClick={() => {
                  clearWorkbench(true);
                  quillAudio.playMismatchTap();
                }}
                className="flex h-9 items-center justify-center gap-1 rounded-xl bg-stone-200/90 px-3 text-xs font-semibold text-stone-700 transition active:scale-95"
                title="Unroll and start over"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Unroll
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={() => {
                undo();
                quillAudio.playPinchSnap();
              }}
              className="flex h-[78px] w-12 flex-col items-center justify-center gap-1 rounded-2xl bg-stone-200/75 text-[10px] font-semibold text-stone-700 transition active:scale-95 disabled:opacity-35"
              aria-label="Undo last action"
            >
              <Undo2 className="h-4 w-4" />
              Undo
            </button>
          )}
        </div>
      </div>

      {/* Row 3: Shape Pinch Preset Bar */}
      <div className="flex items-center gap-1 overflow-x-auto pb-0.5 no-scrollbar">
        {SHAPE_LIST.map((shape) => {
          const active = workbench.shape === shape.type;
          const isHinted = hintSlot?.shape === shape.type && !isFreeform;
          return (
            <button
              key={shape.type}
              type="button"
              onClick={() => {
                setActiveShape(shape.type);
                quillAudio.playPinchSnap();
              }}
              className={`relative flex h-11 min-w-[54px] shrink-0 flex-col items-center justify-center rounded-xl px-1.5 transition-all active:scale-95 ${
                active
                  ? "bg-amber-800 text-amber-50 shadow-xs"
                  : "bg-[#F3ECE0] text-stone-700 hover:bg-amber-100/70"
              }`}
            >
              <ShapeIcon shape={shape.type} className="h-4 w-4" />
              <span className="mt-0.5 text-[9px] leading-none font-semibold">
                {shape.shortLabel}
              </span>
              {isHinted && !active && (
                <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-amber-600" />
              )}
            </button>
          );
        })}
      </div>

      {/* Floating Drag Ghost Preview */}
      {dragGhost && (
        <div
          className="pointer-events-none fixed z-50"
          style={{
            left: dragGhost.x - 56,
            top: dragGhost.y + (dragGhost.isTouch ? -42 : 0) - 56,
          }}
        >
          <canvas ref={ghostCanvasRef} width={112} height={112} className="h-28 w-28" />
        </div>
      )}
    </div>
  );
}
