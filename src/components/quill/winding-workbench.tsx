"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw, RotateCw, Trash2, Undo2, Sparkles } from "lucide-react";
import { quillAudio } from "@/lib/quill/audio";
import { getPaperColor, PAPER_COLORS, SHAPE_LIST } from "@/lib/quill/colors";
import {
  defaultTightnessForShape,
  easeOutBack,
  evaluatePlacement,
  generateCoilPolylines,
  interpolateCoilPolylines,
  rollDurationToCurve,
  snapToNeighborFreeform,
  TURNS_MIN,
} from "@/lib/quill/geometry";
import { drawQuilledCoil, drawTangentPaperStrip } from "@/lib/quill/renderer";
import {
  COIL_R_MAX,
  COIL_R_MIN,
  ROLL_DURATION_MS,
  type PlacedCoil,
  type ShapeType,
} from "@/lib/quill/types";
import { useQuillStore } from "@/store/use-quill-store";
import { ShapeIcon } from "./shape-icon";

type RollPhase = "idle" | "winding" | "settling" | "ready";

function makeCoilId(): string {
  return `coil_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

export function WindingWorkbench({
  cardCanvasRef,
}: {
  cardCanvasRef: React.RefObject<HTMLCanvasElement | null>;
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
  const hintSlot =
    !isFreeform && card && hintSlotId
      ? card.slots.find((sl) => sl.id === hintSlotId) ?? null
      : null;

  const paletteIds = isFreeform
    ? PAPER_COLORS.map((c) => c.id)
    : card?.palette ?? PAPER_COLORS.slice(0, 6).map((c) => c.id);

  // React UI display state for labels & meter (synchronized from the 4-state rAF loop)
  const [phaseUi, setPhaseUi] = useState<RollPhase>(workbench.ready ? "ready" : "idle");
  const [rollPctUi, setRollPctUi] = useState(() =>
    Math.round(((workbench.radius - COIL_R_MIN) / (COIL_R_MAX - COIL_R_MIN)) * 100),
  );

  // Dragging rolled coil directly from workbench onto card canvas
  const [dragGhost, setDragGhost] = useState<{
    x: number;
    y: number;
    pointerId: number;
    isTouch: boolean;
  } | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ghostCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // 4-state rAF simulation state (idle -> winding -> settling -> ready)
  const simRef = useRef<{
    phase: RollPhase;
    windElapsedMs: number;
    lastTickMs: number;
    toolAngle: number; // radians
    targetRadius: number;
    turns: number;
    scaleFactor: number;
    tightness: number;
    targetTightness: number;
    settleElapsedMs: number;
    // Shape pinch morphing (200ms with overshoot)
    fromShape: ShapeType;
    toShape: ShapeType;
    morphElapsedMs: number;
    morphDurationMs: number;
    // Smooth tightness spring when toggling Tight Coil in ready state
    tightnessSpringFrom: number;
    tightnessSpringTo: number;
    tightnessSpringElapsedMs: number;
    tightnessSpringDurationMs: number;
  }>({
    phase: workbench.ready ? "ready" : "idle",
    windElapsedMs: 0,
    lastTickMs: 0,
    toolAngle: 0,
    targetRadius: workbench.radius,
    turns: workbench.turns,
    scaleFactor: 1.0,
    tightness: workbench.tightness,
    targetTightness: workbench.tightness,
    settleElapsedMs: 0,
    fromShape: workbench.shape,
    toShape: workbench.shape,
    morphElapsedMs: 200,
    morphDurationMs: 200,
    tightnessSpringFrom: workbench.tightness,
    tightnessSpringTo: workbench.tightness,
    tightnessSpringElapsedMs: 260,
    tightnessSpringDurationMs: 260,
  });

  // Sync external store clears (e.g., after placing coil or switching cards) into simRef
  useEffect(() => {
    const sim = simRef.current;
    if (!workbench.ready && (sim.phase === "ready" || sim.phase === "settling")) {
      sim.phase = "idle";
      sim.scaleFactor = 1.0;
      sim.windElapsedMs = 0;
    }
  }, [workbench.ready]);

  // Trigger 200ms overshoot shape morph + tightness spring whenever shape changes
  useEffect(() => {
    const sim = simRef.current;
    if (sim.toShape !== workbench.shape) {
      const reduced = prefersReducedMotion();
      sim.fromShape = sim.toShape;
      sim.toShape = workbench.shape;
      sim.morphDurationMs = reduced ? 1 : 200;
      sim.morphElapsedMs = 0;

      const nextTight = defaultTightnessForShape(workbench.shape);
      sim.targetTightness = nextTight;
      if (sim.phase === "ready") {
        sim.tightnessSpringFrom = sim.tightness;
        sim.tightnessSpringTo = nextTight;
        sim.tightnessSpringDurationMs = reduced ? 1 : 260;
        sim.tightnessSpringElapsedMs = 0;
      }
    }
  }, [workbench.shape]);

  // Latest props ref so the continuous 60fps rAF loop never stales
  const latestRef = useRef({
    colorId: workbench.colorId,
    finish: activeFinish,
    hintSlot,
    isFreeform,
  });
  useEffect(() => {
    latestRef.current = {
      colorId: workbench.colorId,
      finish: activeFinish,
      hintSlot,
      isFreeform,
    };
  }, [workbench.colorId, activeFinish, hintSlot, isFreeform]);

  // Main 4-state requestAnimationFrame loop (idle -> winding -> settling -> ready)
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastUiSync = 0;

    const frame = (now: number) => {
      const dtMs = Math.min(48, Math.max(0, now - lastTime));
      const dt = dtMs / 1000;
      lastTime = now;

      const sim = simRef.current;
      const { colorId, finish, hintSlot: currentHint, isFreeform: freeform } = latestRef.current;

      // --- STATE UPDATE ---
      if (sim.phase === "winding") {
        sim.windElapsedMs = Math.min(ROLL_DURATION_MS, sim.windElapsedMs + dtMs);
        const curve = rollDurationToCurve(sim.windElapsedMs);
        sim.targetRadius = curve.radius;
        sim.turns = curve.turns;
        sim.scaleFactor = 0.78;
        sim.tightness = 1.0;
        sim.toolAngle = (sim.toolAngle + 14 * dt) % (Math.PI * 2);

        // Fire Web Audio paper-rustle tick every ~60ms while winding
        if (now - sim.lastTickMs >= 60 && sim.windElapsedMs < ROLL_DURATION_MS) {
          sim.lastTickMs = now;
          quillAudio.playWindTick(curve.t);
        }

        if (now - lastUiSync > 50) {
          lastUiSync = now;
          setRollPctUi(
            Math.round(((sim.targetRadius - COIL_R_MIN) / (COIL_R_MAX - COIL_R_MIN)) * 100),
          );
        }
      } else if (sim.phase === "settling") {
        const reduced = prefersReducedMotion();
        const duration = reduced ? 1 : 280;
        sim.settleElapsedMs = Math.min(duration, sim.settleElapsedMs + dtMs);
        const u = sim.settleElapsedMs / duration;

        // Damped spring from 0.78 -> 1.0 with brief ~1.04 overshoot
        const damping = Math.exp(-5.4 * u);
        const osc = Math.cos(u * Math.PI * 2.15);
        sim.scaleFactor = 1.0 - 0.22 * damping * osc;

        // Smoothly uncoil tightness from 1.0 -> targetTightness (0.15 loose or 0.95 tight)
        const easeOut = 1 - Math.pow(1 - u, 2.4);
        sim.tightness = 1.0 + (sim.targetTightness - 1.0) * easeOut;

        if (u >= 1) {
          sim.scaleFactor = 1.0;
          sim.tightness = sim.targetTightness;
          sim.phase = "ready";
          setPhaseUi("ready");
        }
      } else if (sim.phase === "ready") {
        // Spring tightness when toggling Tight Coil <-> Loose/Pinched shapes
        if (sim.tightnessSpringElapsedMs < sim.tightnessSpringDurationMs) {
          sim.tightnessSpringElapsedMs = Math.min(
            sim.tightnessSpringDurationMs,
            sim.tightnessSpringElapsedMs + dtMs,
          );
          const u = sim.tightnessSpringElapsedMs / sim.tightnessSpringDurationMs;
          const eased = easeOutBack(u, 0.9);
          sim.tightness = Math.max(
            0.08,
            Math.min(
              1.0,
              sim.tightnessSpringFrom +
                (sim.tightnessSpringTo - sim.tightnessSpringFrom) * eased,
            ),
          );
        }
      }

      // Advance shape pinch morph tween (0 -> 1 over ~200ms with overshoot)
      if (sim.morphElapsedMs < sim.morphDurationMs) {
        sim.morphElapsedMs = Math.min(sim.morphDurationMs, sim.morphElapsedMs + dtMs);
      }

      // --- RENDER PAD CANVAS ---
      const canvas = previewCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const W = canvas.width;
          const H = canvas.height;
          ctx.clearRect(0, 0, W, H);

          const refCardW = W * 4.4;
          const cx = W / 2;
          const cy = H / 2;

          // Faint ghost target-radius ring if player tapped a blueprint slot
          if (currentHint && !freeform) {
            const targetPx = currentHint.radius * refCardW;
            const targetColor = getPaperColor(currentHint.colorId);
            ctx.save();
            ctx.strokeStyle = targetColor.hex;
            ctx.globalAlpha = 0.42;
            ctx.lineWidth = 2.2;
            ctx.setLineDash([5, 4]);
            ctx.beginPath();
            ctx.arc(cx, cy, Math.min(W * 0.45, targetPx), 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
          }

          if (sim.phase !== "idle") {
            const rPx = sim.targetRadius * refCardW * sim.scaleFactor;

            // Compute live or morphed polylines
            let overridePolys;
            if (sim.phase === "winding") {
              overridePolys = generateCoilPolylines("loose_coil", rPx, sim.turns, 1.0);
              // Draw tangent paper strip feeding into the outer coil point!
              const outerLocal = overridePolys.spiral[overridePolys.spiral.length - 1];
              const prevLocal = overridePolys.spiral[overridePolys.spiral.length - 2];
              const rot = sim.toolAngle;
              const cos = Math.cos(rot);
              const sin = Math.sin(rot);
              const outerWorld = {
                x: cx + outerLocal.x * cos - outerLocal.y * sin,
                y: cy + outerLocal.x * sin + outerLocal.y * cos,
              };
              const prevWorld = {
                x: cx + prevLocal.x * cos - prevLocal.y * sin,
                y: cy + prevLocal.x * sin + prevLocal.y * cos,
              };
              const tangentAngle = Math.atan2(
                outerWorld.y - prevWorld.y,
                outerWorld.x - prevWorld.x,
              );
              drawTangentPaperStrip(ctx, outerWorld, tangentAngle, W * 0.42, colorId, 1.0);
            } else {
              const morphU =
                sim.morphDurationMs > 0
                  ? Math.min(1, sim.morphElapsedMs / sim.morphDurationMs)
                  : 1;
              if (morphU < 1 && sim.fromShape !== sim.toShape) {
                const fromP = generateCoilPolylines(sim.fromShape, rPx, sim.turns, sim.tightness);
                const toP = generateCoilPolylines(sim.toShape, rPx, sim.turns, sim.tightness);
                overridePolys = interpolateCoilPolylines(fromP, toP, easeOutBack(morphU, 1.25));
              } else {
                overridePolys = generateCoilPolylines(sim.toShape, rPx, sim.turns, sim.tightness);
              }
            }

            drawQuilledCoil(
              ctx,
              {
                x: 0.5,
                y: 0.5,
                radius: sim.targetRadius,
                angle: sim.phase === "winding" ? (sim.toolAngle * 180) / Math.PI : 0,
                shape: sim.phase === "winding" ? "loose_coil" : sim.toShape,
                colorId,
                finish,
                turns: sim.turns,
                tightness: sim.tightness,
              },
              refCardW,
              H,
              {
                scale: sim.scaleFactor,
                overridePolylines: overridePolys,
                pxScale: 0.95,
              },
            );
          }

          // Slotted quilling pin (spins at 14 rad/s during winding, visible in idle/winding)
          if (sim.phase === "idle" || sim.phase === "winding") {
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(sim.toolAngle);
            // Metallic brass pin shaft with paper slot
            ctx.fillStyle = "#8C6239";
            ctx.beginPath();
            ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#FDE68A";
            ctx.lineWidth = 1.6;
            ctx.stroke();
            // Slotted groove
            ctx.strokeStyle = "#2A211B";
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(-5.5, 0);
            ctx.lineTo(5.5, 0);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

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
        turns: workbench.turns,
        tightness: workbench.tightness,
      },
      W,
      H,
      { lifted: true, pxScale: 0.9 },
    );
  }, [
    dragGhost,
    workbench.radius,
    workbench.shape,
    workbench.colorId,
    workbench.turns,
    workbench.tightness,
    activeFinish,
    cardCanvasRef,
  ]);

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
      angle: 0,
      shape: workbench.shape,
      colorId: workbench.colorId,
      finish: activeFinish,
      turns: workbench.turns,
      tightness: workbench.tightness,
      locked: false,
    };

    placeNewCoil(coil);
    simRef.current.phase = "idle";
    setPhaseUi("idle");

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

  // Pad pointer handlers driving idle -> winding -> settling -> ready & drag-to-card
  const padDownPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const padPointerModeRef = useRef<"roll" | "maybe_drag" | "drag" | null>(null);

  const handlePadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    padDownPosRef.current = { x: e.clientX, y: e.clientY };

    if (workbench.ready) {
      padPointerModeRef.current = "maybe_drag";
    } else {
      padPointerModeRef.current = "roll";
      const sim = simRef.current;
      sim.phase = "winding";
      sim.windElapsedMs = 0;
      sim.lastTickMs = 0;
      sim.targetRadius = COIL_R_MIN;
      sim.turns = TURNS_MIN;
      sim.scaleFactor = 0.78;
      sim.tightness = 1.0;
      sim.toShape = workbench.shape;
      sim.fromShape = workbench.shape;
      setPhaseUi("winding");
      setRollPctUi(0);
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
      const sim = simRef.current;
      const curve = rollDurationToCurve(Math.max(120, sim.windElapsedMs));
      const targetTight = defaultTightnessForShape(workbench.shape);
      sim.targetRadius = curve.radius;
      sim.turns = curve.turns;
      sim.targetTightness = targetTight;
      sim.settleElapsedMs = 0;
      sim.phase = "settling";

      setPhaseUi("settling");
      setRollPctUi(
        Math.round(((curve.radius - COIL_R_MIN) / (COIL_R_MAX - COIL_R_MIN)) * 100),
      );
      setWorkbenchRadius(curve.radius, true, curve.turns, targetTight);
      quillAudio.playReleaseSettle();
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
      // Quick tap on ready coil -> unroll cleanly to re-roll
      clearWorkbench(false);
      simRef.current.phase = "idle";
      setPhaseUi("idle");
    }
  };

  const activeColor = getPaperColor(workbench.colorId);
  const selectedUnpinned = (isFreeform ? freeformCoils : placedCoils).find(
    (c) => c.id === selectedCoilId && !c.locked,
  );
  const isWinding = phaseUi === "winding";
  const isReadyOrSettling = phaseUi === "ready" || phaseUi === "settling" || workbench.ready;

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
            isWinding
              ? "border-amber-600 bg-amber-50/90 shadow-inner"
              : workbench.ready
                ? "border-emerald-600/60 bg-white shadow-sm"
                : "border-dashed border-amber-800/30 bg-[#F5EFE4] hover:border-amber-700/50"
          }`}
        >
          {/* Live 5-pass 2.5D coil + spinning slotted pin + tangent strip feed */}
          <div className="relative flex h-[66px] w-[66px] shrink-0 items-center justify-center overflow-visible rounded-full bg-[#F6F1E7] ring-1 ring-amber-900/15">
            <canvas ref={previewCanvasRef} width={132} height={132} className="h-[66px] w-[66px]" />
          </div>

          {/* Diegetic status & strip feed */}
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/15"
                style={{ backgroundColor: activeColor.hex }}
              />
              <span className="truncate text-xs font-bold text-stone-800">
                {isWinding
                  ? `Winding… ${rollPctUi}%`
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
                  width: `${isWinding || isReadyOrSettling ? Math.max(8, rollPctUi) : 0}%`,
                  backgroundColor: activeColor.hex,
                }}
              />
            </div>

            <span className="mt-1 text-[10px] font-medium text-stone-500">
              {isWinding
                ? "Release to spring open"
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
                  simRef.current.phase = "idle";
                  setPhaseUi("idle");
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
