"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Minus, Plus, RotateCcw, RotateCw, Trash2, Sparkles } from "lucide-react";
import { quillAudio } from "@/lib/quill/audio";
import { getPaperColor, PAPER_COLORS, SHAPE_LIST } from "@/lib/quill/colors";
import {
  defaultTightnessForShape,
  easeOutBack,
  evaluatePlacement,
  generateCoilPolylines,
  interpolateCoilPolylines,
  radiusToTurns,
  rollDurationToCurve,
  snapToNeighborFreeform,
  TURNS_MIN,
} from "@/lib/quill/geometry";
import { drawQuilledCoil, drawTangentPaperStrip } from "@/lib/quill/renderer";
import {
  COIL_R_MAX,
  COIL_R_MIN,
  COIL_SIZE_PRESETS,
  formatCoilSizeMm,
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

/** Damped spring curve (0 -> 1 with lively overshoot & gentle settle) for shape morphing */
function springMorphEase(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  return 1 - Math.exp(-6.8 * u) * Math.cos(u * Math.PI * 2.4);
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
  const toleranceMode = useQuillStore((s) => s.toleranceMode);
  const coilPadSide = useQuillStore((s) => s.coilPadSide);

  const getActiveCard = useQuillStore((s) => s.getActiveCard);
  const setActiveColor = useQuillStore((s) => s.setActiveColor);
  const setActiveShape = useQuillStore((s) => s.setActiveShape);
  const setWorkbenchRadius = useQuillStore((s) => s.setWorkbenchRadius);
  const clearWorkbench = useQuillStore((s) => s.clearWorkbench);
  const placeNewCoil = useQuillStore((s) => s.placeNewCoil);
  const updateCoil = useQuillStore((s) => s.updateCoil);
  const lockCoilToSlot = useQuillStore((s) => s.lockCoilToSlot);
  const setMismatchPill = useQuillStore((s) => s.setMismatchPill);
  const nudgeSelectedAngle = useQuillStore((s) => s.nudgeSelectedAngle);
  const removeCoil = useQuillStore((s) => s.removeCoil);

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

  // Dragging rolled coil directly from workbench onto card canvas or trash icon
  const [dragGhost, setDragGhost] = useState<{
    x: number;
    y: number;
    pointerId: number;
    isTouch: boolean;
    overCard: boolean;
    overTrash: boolean;
  } | null>(null);
  const isDraggingRef = useRef(false);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ghostCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const trashBtnRef = useRef<HTMLButtonElement | null>(null);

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
      sim.morphDurationMs = reduced ? 1 : 360;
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

          // Subtle concentric background guide circles for Small and Medium coil sizes
          const smallR = (COIL_R_MIN + (COIL_R_MAX - COIL_R_MIN) * 0.3) * refCardW;
          const medR = (COIL_R_MIN + (COIL_R_MAX - COIL_R_MIN) * 0.62) * refCardW;
          ctx.save();
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.font = "600 13px system-ui, -apple-system, sans-serif";
          for (const [gr, label] of [
            [smallR, "S"],
            [medR, "M"],
          ] as const) {
            ctx.strokeStyle = "rgba(120, 90, 60, 0.22)";
            ctx.lineWidth = 1.6;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.arc(cx, cy, gr, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = "rgba(120, 90, 60, 0.45)";
            ctx.fillText(label, cx, cy - gr - 8);
          }
          ctx.restore();

          // Faint ghost target-radius ring if player tapped a blueprint slot
          if (currentHint && !freeform) {
            const targetPx = currentHint.radius * refCardW;
            const targetColor = getPaperColor(currentHint.colorId);
            ctx.save();
            ctx.strokeStyle = targetColor.hex;
            ctx.globalAlpha = 0.5;
            ctx.lineWidth = 2.6;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.arc(cx, cy, Math.min(W * 0.46, targetPx), 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
          }

          if (sim.phase === "idle") {
            // Stationary paper strip loaded from the right side into the slotted pin
            drawTangentPaperStrip(
              ctx,
              { x: cx + 6, y: cy + 3 },
              0,
              W * 0.48,
              colorId,
              1.1,
            );
          } else if (isDraggingRef.current) {
            // Coil is currently lifted in the player's hand — show faint lifted footprint
            ctx.save();
            ctx.strokeStyle = "rgba(180, 83, 9, 0.3)";
            ctx.lineWidth = 2.2;
            ctx.setLineDash([5, 5]);
            ctx.beginPath();
            ctx.arc(cx, cy, Math.min(W * 0.44, sim.targetRadius * refCardW), 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
          } else {
            const morphU =
              sim.morphDurationMs > 0
                ? Math.min(1, sim.morphElapsedMs / sim.morphDurationMs)
                : 1;
            const morphBounce =
              sim.phase !== "winding" && morphU < 1 && sim.fromShape !== sim.toShape
                ? 1 + 0.075 * Math.exp(-4.5 * morphU) * Math.sin(morphU * Math.PI * 2)
                : 1;
            const rPx = sim.targetRadius * refCardW * sim.scaleFactor * morphBounce;

            // Compute live or spring-morphed polylines
            let overridePolys;
            if (sim.phase === "winding") {
              overridePolys = generateCoilPolylines("loose_coil", rPx, sim.turns, 1.0);
              // Stationary paper strip feeding straight in from the right side tangent to the growing coil (does NOT rotate)
              drawTangentPaperStrip(
                ctx,
                { x: cx, y: cy + rPx * 0.94 },
                0,
                W * 0.52,
                colorId,
                1.15,
              );
            } else {
              if (morphU < 1 && sim.fromShape !== sim.toShape) {
                const fromP = generateCoilPolylines(sim.fromShape, rPx, sim.turns, sim.tightness);
                const toP = generateCoilPolylines(sim.toShape, rPx, sim.turns, sim.tightness);
                overridePolys = interpolateCoilPolylines(fromP, toP, springMorphEase(morphU));
              } else {
                overridePolys = generateCoilPolylines(sim.toShape, rPx, sim.turns, sim.tightness);
              }
            }

            // Pass W, H so coil.x = 0.5, coil.y = 0.5 centers exactly at (cx, cy)!
            drawQuilledCoil(
              ctx,
              {
                x: 0.5,
                y: 0.5,
                radius: (sim.targetRadius * refCardW) / W,
                angle: sim.phase === "winding" ? (sim.toolAngle * 180) / Math.PI : 0,
                shape: sim.phase === "winding" ? "loose_coil" : sim.toShape,
                colorId,
                finish,
                turns: sim.turns,
                tightness: sim.tightness,
              },
              W,
              H,
              {
                scale: sim.scaleFactor * morphBounce,
                overridePolylines: overridePolys,
                pxScale: 1.2,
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

  // Render floating drag ghost coil (exact 1:1 scale with card canvas, 2x sharp)
  const isGhostActive = dragGhost !== null;
  useEffect(() => {
    isDraggingRef.current = isGhostActive;
    if (!isGhostActive) return;
    const canvas = ghostCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const cardRect = cardCanvasRef.current?.getBoundingClientRect();
    const cardW = cardRect ? cardRect.width : 300;
    const W = canvas.width; // 240px backing for 120px CSS (2x Retina)
    const H = canvas.height;
    const dprScale = W / 120;
    ctx.clearRect(0, 0, W, H);
    drawQuilledCoil(
      ctx,
      {
        x: 0.5,
        y: 0.5,
        radius: (workbench.radius * cardW * dprScale) / W,
        angle: 0,
        shape: workbench.shape,
        colorId: workbench.colorId,
        finish: activeFinish,
        turns: workbench.turns,
        tightness: workbench.tightness,
      },
      W,
      H,
      { lifted: true, scale: 1.04, pxScale: Math.max(0.7, cardW / 360) * dprScale },
    );
  }, [
    isGhostActive,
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
        });
        if (useQuillStore.getState().completionModal?.open) {
          quillAudio.playCompletionArpeggio();
        } else {
          quillAudio.playLockChime(1);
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

  const isPointOverCard = (clientX: number, clientY: number) => {
    const cardRect = cardCanvasRef.current?.getBoundingClientRect();
    if (!cardRect) return false;
    return (
      clientX >= cardRect.left - 24 &&
      clientX <= cardRect.right + 24 &&
      clientY >= cardRect.top - 24 &&
      clientY <= cardRect.bottom + 24
    );
  };

  const isPointOverTrash = (clientX: number, clientY: number) => {
    const rect = trashBtnRef.current?.getBoundingClientRect();
    if (!rect) return false;
    const pad = 20;
    return (
      clientX >= rect.left - pad &&
      clientX <= rect.right + pad &&
      clientY >= rect.top - pad &&
      clientY <= rect.bottom + pad
    );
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
    const isTouch = e.pointerType === "touch";
    if (padPointerModeRef.current === "maybe_drag") {
      const dist = Math.hypot(
        e.clientX - padDownPosRef.current.x,
        e.clientY - padDownPosRef.current.y,
      );
      if (dist > 4) {
        padPointerModeRef.current = "drag";
        isDraggingRef.current = true;
        const overTrash = isPointOverTrash(e.clientX, e.clientY);
        setDragGhost({
          x: e.clientX,
          y: e.clientY,
          pointerId: e.pointerId,
          isTouch,
          overCard: !overTrash && isPointOverCard(e.clientX, e.clientY),
          overTrash,
        });
      }
    } else if (padPointerModeRef.current === "drag") {
      const overTrash = isPointOverTrash(e.clientX, e.clientY);
      setDragGhost({
        x: e.clientX,
        y: e.clientY,
        pointerId: e.pointerId,
        isTouch,
        overCard: !overTrash && isPointOverCard(e.clientX, e.clientY),
        overTrash,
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
      isDraggingRef.current = false;
      setDragGhost(null);

      // Drag-and-drop onto trash icon discards the coil!
      if (isPointOverTrash(e.clientX, e.clientY)) {
        clearWorkbench(true);
        simRef.current.phase = "idle";
        setPhaseUi("idle");
        quillAudio.playMismatchTap();
        return;
      }

      const cardRect = cardCanvasRef.current?.getBoundingClientRect();
      if (cardRect) {
        if (
          e.clientX >= cardRect.left - 24 &&
          e.clientX <= cardRect.right + 24 &&
          e.clientY >= cardRect.top - 24 &&
          e.clientY <= cardRect.bottom + 24
        ) {
          const nx = (e.clientX - cardRect.left) / cardRect.width;
          const ny = (e.clientY - cardRect.top) / cardRect.height;
          dropCoilAtNormalized(nx, ny);
        }
      }
      return;
    }
  };

  const handlePadPointerCancel = () => {
    padPointerModeRef.current = null;
    isDraggingRef.current = false;
    setDragGhost(null);
  };

  const activeColor = getPaperColor(workbench.colorId);
  const selectedUnpinned = (isFreeform ? freeformCoils : placedCoils).find(
    (c) => c.id === selectedCoilId && !c.locked,
  );
  const activeRadius = selectedUnpinned ? selectedUnpinned.radius : workbench.radius;
  const isWinding = phaseUi === "winding";
  const isReadyOrSettling = phaseUi === "ready" || phaseUi === "settling" || workbench.ready;
  const showHoldPrompt = !isWinding && !isReadyOrSettling && !dragGhost;
  const ringProgress = isWinding || isReadyOrSettling ? Math.max(0.05, rollPctUi / 100) : 0;
  const ringRadius = 48;
  const ringCircumference = 2 * Math.PI * ringRadius;

  const applyQuillRadius = (nextRadius: number, playTick = false) => {
    const clamped = Math.max(COIL_R_MIN, Math.min(COIL_R_MAX, nextRadius));
    const nextTurns = radiusToTurns(clamped);
    if (selectedUnpinned) {
      updateCoil(selectedUnpinned.id, {
        radius: clamped,
        turns: nextTurns,
      });
    } else {
      const targetTight = defaultTightnessForShape(workbench.shape);
      const sim = simRef.current;
      sim.phase = "ready";
      sim.targetRadius = clamped;
      sim.turns = nextTurns;
      sim.scaleFactor = 1;
      sim.tightness = targetTight;
      sim.targetTightness = targetTight;
      setPhaseUi("ready");
      setRollPctUi(
        Math.round(((clamped - COIL_R_MIN) / (COIL_R_MAX - COIL_R_MIN)) * 100),
      );
      setWorkbenchRadius(clamped, true, nextTurns, targetTight);
    }
    if (playTick) {
      quillAudio.playPinchSnap();
    }
  };

  return (
    <div className="pointer-events-auto absolute inset-x-0 bottom-0 z-20 flex flex-col gap-1.5 border-t border-amber-900/10 bg-[#FBF7F0]/35 px-2.5 py-2 shadow-[0_-6px_24px_rgba(62,40,22,0.08)] backdrop-blur-sm">
      {/* Contextual Selected Coil Nudge Controls */}
      {selectedUnpinned && (
        <div className="animate-notice-in flex items-center justify-between gap-1.5 rounded-xl bg-amber-100/80 px-2.5 py-1 ring-1 ring-amber-900/10 backdrop-blur-md">
          <span className="text-[11px] font-semibold text-amber-950">Rotate piece</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                nudgeSelectedAngle(-45);
                quillAudio.playPinchSnap();
              }}
              className="flex h-8 min-w-[38px] items-center justify-center rounded-lg bg-white/90 px-2 text-xs font-semibold text-stone-800 shadow-xs active:scale-95"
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
              className="flex h-8 min-w-[36px] items-center justify-center rounded-lg bg-white/90 px-1.5 text-xs font-semibold text-stone-800 shadow-xs active:scale-95"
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
              className="flex h-8 min-w-[36px] items-center justify-center rounded-lg bg-white/90 px-1.5 text-xs font-semibold text-stone-800 shadow-xs active:scale-95"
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
              className="flex h-8 min-w-[38px] items-center justify-center rounded-lg bg-white/90 px-2 text-xs font-semibold text-stone-800 shadow-xs active:scale-95"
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
              className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg bg-rose-100/90 text-rose-700 active:scale-95"
              aria-label="Discard piece"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Compact Side-by-Side Workbench: Coil Pad on Right by default (switchable to Left in Settings) */}
      <div
        className={`flex items-center gap-2.5 ${
          coilPadSide === "right" ? "flex-row-reverse" : "flex-row"
        }`}
      >
        {/* Left: Circular Coil Pad with Outer Progress Ring & Overlaid "Hold to wind" Text */}
        <div
          role="button"
          tabIndex={0}
          aria-label={
            workbench.ready
              ? "Grab and drag rolled coil onto the card"
              : "Press and hold to wind paper coil to size"
          }
          style={{ touchAction: "none" }}
          onPointerDown={handlePadPointerDown}
          onPointerMove={handlePadPointerMove}
          onPointerUp={handlePadPointerUp}
          onPointerCancel={handlePadPointerCancel}
          className={`relative flex h-[102px] w-[102px] shrink-0 items-center justify-center rounded-full transition-transform select-none ${
            isWinding
              ? "cursor-wait scale-[0.98]"
              : dragGhost
                ? "cursor-grabbing"
                : workbench.ready
                  ? "cursor-grab hover:scale-[1.03] active:cursor-grabbing"
                  : "cursor-pointer hover:scale-[1.02]"
          }`}
        >
          {/* Circular Progress Bar around the outside of the coil circle */}
          <svg
            viewBox="0 0 102 102"
            className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="51"
              cy="51"
              r={ringRadius}
              fill="none"
              stroke="rgba(180, 140, 95, 0.28)"
              strokeWidth="4"
            />
            <circle
              cx="51"
              cy="51"
              r={ringRadius}
              fill="none"
              stroke={activeColor.hex}
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringCircumference * (1 - ringProgress)}
              className="transition-[stroke-dashoffset] duration-75"
            />
          </svg>

          <div
            className={`relative flex h-[90px] w-[90px] items-center justify-center overflow-hidden rounded-full bg-[#F6F1E7]/90 shadow-sm ring-1 transition-all duration-150 ${
              workbench.ready && !dragGhost
                ? "ring-emerald-600/50 shadow-md"
                : "ring-amber-900/20"
            }`}
          >
            <canvas ref={previewCanvasRef} width={180} height={180} className="h-[90px] w-[90px]" />

            {/* Overlaid "Hold to wind" prompt — hidden as soon as the user coils or coil is ready */}
            {showHoldPrompt && (
              <span className="pointer-events-none absolute inset-x-1 rounded-full bg-[#FBF7F0]/80 px-1.5 py-0.5 text-center text-[10px] leading-tight font-bold text-stone-700 shadow-2xs backdrop-blur-[2px]">
                Hold to wind
              </span>
            )}
          </div>
        </div>

        {/* Right: Colors on top row (+ quick actions), Shapes on bottom row */}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {/* Top Row: Color Strip Swatches + Compact Action Buttons */}
          <div className="flex items-center gap-1.5">
            <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto px-1.5 py-1.5 no-scrollbar">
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
                    className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90 ${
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
                      <span className="h-2 w-2 rounded-full bg-white/90 shadow-xs" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Compact Quick Actions: Place when ready + Always-Available Trash Drop Zone */}
            <div className="flex shrink-0 items-center gap-1">
              {workbench.ready && (
                <button
                  type="button"
                  onClick={() => {
                    const tx = hintSlot && !isFreeform ? hintSlot.x : 0.5;
                    const ty = hintSlot && !isFreeform ? hintSlot.y : 0.5;
                    dropCoilAtNormalized(tx, ty);
                  }}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-700 text-white shadow-xs transition active:scale-95"
                  aria-label="Place coil on card"
                  title="Place on card"
                >
                  <Sparkles className="h-4 w-4" />
                </button>
              )}
              <button
                ref={trashBtnRef}
                type="button"
                data-quill-trash-zone="true"
                onClick={() => {
                  if (workbench.ready) {
                    clearWorkbench(true);
                    simRef.current.phase = "idle";
                    setPhaseUi("idle");
                    quillAudio.playMismatchTap();
                  } else if (selectedUnpinned) {
                    removeCoil(selectedUnpinned.id, !isFreeform);
                    quillAudio.playMismatchTap();
                  }
                }}
                className={`flex h-9 w-9 items-center justify-center rounded-xl ring-1 transition-all active:scale-95 data-[trash-hover=true]:scale-115 data-[trash-hover=true]:bg-rose-600 data-[trash-hover=true]:text-white data-[trash-hover=true]:ring-rose-300 data-[trash-hover=true]:shadow-md ${
                  dragGhost?.overTrash
                    ? "scale-115 bg-rose-600 text-white ring-rose-300 shadow-md"
                    : workbench.ready || selectedUnpinned
                      ? "bg-white/80 text-rose-700 ring-rose-900/15 hover:bg-rose-50"
                      : "bg-white/55 text-stone-500 ring-amber-900/10"
                }`}
                aria-label="Trash coil (tap or drag a coil here to discard)"
                title="Drop a coil here to throw it away"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Bottom Row: Shape Pinch Preset Bar */}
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
                  className={`relative flex h-11 min-w-[50px] shrink-0 flex-col items-center justify-center rounded-xl px-1.5 transition-all active:scale-95 ${
                    active
                      ? "bg-amber-800 text-amber-50 shadow-xs"
                      : "bg-white/65 text-stone-700 ring-1 ring-amber-900/10 hover:bg-amber-100/80"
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
        </div>
      </div>

      {/* Quill Size Controls: Presets (XS / S / M / L) + Precision Slider & Steppers */}
      <div className="flex items-center gap-1.5 rounded-xl bg-white/65 px-2 py-1 ring-1 ring-amber-900/10 backdrop-blur-xs">
        <div className="flex shrink-0 items-center gap-1" role="group" aria-label="Quill size presets">
          {COIL_SIZE_PRESETS.map((preset) => {
            const isActive =
              (Boolean(selectedUnpinned) || workbench.ready) &&
              Math.abs(activeRadius - preset.radius) <= 0.0045;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyQuillRadius(preset.radius, true)}
                title={`${preset.name} (${formatCoilSizeMm(preset.radius)})`}
                className={`flex h-6 min-w-[26px] items-center justify-center rounded-md px-1.5 text-[10px] font-bold transition-all active:scale-95 ${
                  isActive
                    ? "bg-teal-700 text-white shadow-2xs"
                    : "bg-[#F3ECE0]/90 text-stone-700 hover:bg-amber-100"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => applyQuillRadius(activeRadius - 0.003, true)}
          aria-label="Decrease quill size"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#F3ECE0]/90 text-stone-700 transition hover:bg-amber-100 active:scale-90"
        >
          <Minus className="h-3 w-3" />
        </button>

        <input
          type="range"
          min={COIL_R_MIN}
          max={COIL_R_MAX}
          step={0.001}
          value={activeRadius}
          onChange={(e) => applyQuillRadius(parseFloat(e.target.value), false)}
          aria-label={selectedUnpinned ? "Selected coil size" : "Workbench coil size"}
          className="h-1.5 min-w-0 flex-1 cursor-pointer appearance-none rounded-full bg-amber-900/15 accent-teal-700"
        />

        <button
          type="button"
          onClick={() => applyQuillRadius(activeRadius + 0.003, true)}
          aria-label="Increase quill size"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#F3ECE0]/90 text-stone-700 transition hover:bg-amber-100 active:scale-90"
        >
          <Plus className="h-3 w-3" />
        </button>

        <span
          className="w-[46px] shrink-0 text-right font-mono text-[10px] font-bold text-stone-700 tabular-nums"
          title={selectedUnpinned ? "Selected piece size" : "Quill size"}
        >
          {formatCoilSizeMm(activeRadius)}
        </span>
      </div>

      {/* Floating Drag Ghost Preview rendered via Portal directly on document.body so backdrop-blur never offsets fixed positioning */}
      {dragGhost &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="pointer-events-none fixed top-0 left-0 z-50 will-change-transform"
            style={{
              transform: `translate3d(${dragGhost.x - 60}px, ${dragGhost.y - 60}px, 0)`,
            }}
          >
            <div
              className={`flex h-[120px] w-[120px] items-center justify-center rounded-full transition-all duration-150 ${
                dragGhost.overTrash
                  ? "scale-75 opacity-75 ring-2 ring-rose-500/70"
                  : dragGhost.overCard
                    ? "ring-2 ring-amber-500/45"
                    : ""
              }`}
            >
              <canvas ref={ghostCanvasRef} width={240} height={240} className="h-[120px] w-[120px]" />
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
