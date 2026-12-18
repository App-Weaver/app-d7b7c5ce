"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RotateCcw, Trash2, X } from "lucide-react";
import { quillAudio } from "@/lib/quill/audio";
import { CARDSTOCK_BY_ID, getPaperColor, SHAPE_BY_TYPE } from "@/lib/quill/colors";
import {
  cardDistance,
  defaultTightnessForShape,
  evaluatePlacement,
  generateCoilPolylines,
  getAlignmentProximity,
  interpolateCoilPolylines,
  normalizeAngle,
  radiusToTurns,
  snapToNeighborFreeform,
} from "@/lib/quill/geometry";
import {
  createCardstockCanvas,
  drawBlueprintSlot,
  drawQuilledCoil,
  getRotateHandleMetrics,
  spawnBurstParticles,
  type Particle,
} from "@/lib/quill/renderer";
import { CARD_ASPECT, type BlueprintSlot, type MismatchReason, type PlacedCoil } from "@/lib/quill/types";
import { useQuillStore } from "@/store/use-quill-store";

const MISMATCH_LABELS: Record<MismatchReason, string> = {
  wrong_color: "Wrong strip color",
  wrong_shape: "Wrong shape — pinch to match",
  too_small: "Coil too small — wind longer",
  too_large: "Coil too large — wind shorter",
  rotate: "Rotate to align",
};

interface DragState {
  mode: "move" | "rotate" | "pan";
  coilId?: string;
  pointerId: number;
  isTouch: boolean;
  startClientX: number;
  startClientY: number;
  origCoilX: number;
  origCoilY: number;
  origAngle: number;
  startPointerAngle: number;
  origPanX: number;
  origPanY: number;
  moved: boolean;
}

interface PinchZoomState {
  startDist: number;
  startMidX: number;
  startMidY: number;
  origZoom: number;
  origPanX: number;
  origPanY: number;
  origTiltX: number;
  origTiltY: number;
}

const MAX_TILT_DEG = 45;

function clampTilt(deg: number): number {
  return Math.max(-MAX_TILT_DEG, Math.min(MAX_TILT_DEG, deg));
}

function getTrashZoneElement(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  return document.querySelector<HTMLElement>('[data-quill-trash-zone="true"]');
}

function isClientPointOverTrash(clientX: number, clientY: number): boolean {
  const el = getTrashZoneElement();
  if (!el) return false;
  const r = el.getBoundingClientRect();
  const pad = 20;
  return (
    clientX >= r.left - pad &&
    clientX <= r.right + pad &&
    clientY >= r.top - pad &&
    clientY <= r.bottom + pad
  );
}

function setTrashHoverState(active: boolean) {
  const el = getTrashZoneElement();
  if (!el) return;
  if (active) {
    el.setAttribute("data-trash-hover", "true");
  } else {
    el.removeAttribute("data-trash-hover");
  }
}

function springMorphEase(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  return 1 - Math.exp(-6.8 * u) * Math.cos(u * Math.PI * 2.4);
}

const DEFAULT_PAN_Y = -56;

export function CardCanvas({
  externalCanvasRef,
}: {
  externalCanvasRef?: React.RefObject<HTMLCanvasElement | null>;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticCacheRef = useRef<HTMLCanvasElement | null>(null);
  const cardstockCacheRef = useRef<{ id: string; w: number; h: number; canvas: HTMLCanvasElement } | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const shakeRef = useRef<{ x: number; y: number; mag: number }>({ x: 0, y: 0, mag: 0 });
  const hitStopUntilRef = useRef<number>(0);
  const dragRef = useRef<DragState | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchZoomRef = useRef<PinchZoomState | null>(null);
  // Active shape pinch morph tweens for unpinned coils on canvas (360ms springy morph)
  const coilMorphsRef = useRef<
    Map<string, { fromShape: PlacedCoil["shape"]; toShape: PlacedCoil["shape"]; startMs: number }>
  >(new Map());
  const prevShapesRef = useRef<Map<string, PlacedCoil["shape"]>>(new Map());

  const [canvasSize, setCanvasSize] = useState({ w: 360, h: 480 });
  const [view, setView] = useState({ panX: 0, panY: DEFAULT_PAN_Y, zoom: 1, tiltX: 0, tiltY: 0 });
  const [isSnappingFlat, setIsSnappingFlat] = useState(false);
  const [inspectedCoilId, setInspectedCoilId] = useState<string | null>(null);
  const snapTimerRef = useRef<number | null>(null);
  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  const activeView = useQuillStore((s) => s.activeView);
  const activeCardId = useQuillStore((s) => s.activeCardId);
  const activeDailyDate = useQuillStore((s) => s.activeDailyDate);
  const activeCardstock = useQuillStore((s) => s.activeCardstock);
  const activeFinish = useQuillStore((s) => s.activeFinish);
  const placedCoils = useQuillStore((s) => s.placedCoils);
  const freeformCoils = useQuillStore((s) => s.freeformCoils);
  const selectedCoilId = useQuillStore((s) => s.selectedCoilId);
  const hintSlotId = useQuillStore((s) => s.hintSlotId);
  const toleranceMode = useQuillStore((s) => s.toleranceMode);
  const mismatchPill = useQuillStore((s) => s.mismatchPill);
  const placementToast = useQuillStore((s) => s.placementToast);
  const showPlacementScore = useQuillStore((s) => s.showPlacementScore);
  const comboStreak = useQuillStore((s) => s.comboStreak);

  const getActiveCard = useQuillStore((s) => s.getActiveCard);
  const selectHintSlot = useQuillStore((s) => s.selectHintSlot);
  const selectCoil = useQuillStore((s) => s.selectCoil);
  const updateCoil = useQuillStore((s) => s.updateCoil);
  const removeCoil = useQuillStore((s) => s.removeCoil);
  const removeLockedCoil = useQuillStore((s) => s.removeLockedCoil);
  const lockCoilToSlot = useQuillStore((s) => s.lockCoilToSlot);
  const setMismatchPill = useQuillStore((s) => s.setMismatchPill);
  const setPlacementToast = useQuillStore((s) => s.setPlacementToast);

  const isFreeform = activeView === "freeform";
  const card = getActiveCard();
  const coils = isFreeform ? freeformCoils : placedCoils;
  const inspectedCoil = !isFreeform
    ? coils.find((c) => c.id === inspectedCoilId && c.locked) ?? null
    : null;

  // Clear mismatch pill after 2.2s
  useEffect(() => {
    if (!mismatchPill) return;
    const t = window.setTimeout(() => setMismatchPill(null), 2200);
    return () => window.clearTimeout(t);
  }, [mismatchPill, setMismatchPill]);

  // Clear placement accuracy toast after 2.8s
  useEffect(() => {
    if (!placementToast) return;
    const t = window.setTimeout(() => setPlacementToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [placementToast, setPlacementToast]);

  // Measure full-screen container so paper fills the viewport generously
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const maxW = Math.max(280, rect.width - 14);
      const maxH = Math.max(360, rect.height - 16);
      let w = maxW;
      let h = w / CARD_ASPECT;
      if (h > maxH) {
        h = maxH;
        w = h * CARD_ASPECT;
      }
      setCanvasSize({ w: Math.floor(w), h: Math.floor(h) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const clampView = useCallback(
    (panX: number, panY: number, zoom: number, tiltX = 0, tiltY = 0) => {
      const z = Math.max(0.65, Math.min(2.6, zoom));
      const maxX = canvasSize.w * z * 0.65 + 80;
      const minY = -(canvasSize.h * z * 0.78 + 200);
      const maxY = canvasSize.h * z * 0.58 + 100;
      return {
        panX: Math.max(-maxX, Math.min(maxX, panX)),
        panY: Math.max(minY, Math.min(maxY, panY)),
        zoom: z,
        tiltX: clampTilt(tiltX),
        tiltY: clampTilt(tiltY),
      };
    },
    [canvasSize.w, canvasSize.h],
  );

  // Wheel / trackpad pinch-to-zoom support on desktop
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - (rect.left + rect.width / 2);
      const cursorY = e.clientY - (rect.top + rect.height / 2);
      const cur = viewRef.current;
      const factor = Math.exp(-e.deltaY * 0.0022);
      const nextZoom = Math.max(0.65, Math.min(2.6, cur.zoom * factor));
      const ratio = nextZoom / cur.zoom;
      const nextPanX = cursorX - (cursorX - cur.panX) * ratio;
      const nextPanY = cursorY - (cursorY - cur.panY) * ratio;
      setView(clampView(nextPanX, nextPanY, nextZoom, cur.tiltX, cur.tiltY));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [clampView]);

  // Rebuild offscreen static cache (cardstock grain + blueprint slots + locked coils)
  useEffect(() => {
    const dpr = typeof window !== "undefined" ? Math.min(2, window.devicePixelRatio || 1) : 1;
    const wPx = Math.max(1, Math.round(canvasSize.w * dpr));
    const hPx = Math.max(1, Math.round(canvasSize.h * dpr));

    if (
      !cardstockCacheRef.current ||
      cardstockCacheRef.current.id !== activeCardstock ||
      cardstockCacheRef.current.w !== wPx ||
      cardstockCacheRef.current.h !== hPx
    ) {
      cardstockCacheRef.current = {
        id: activeCardstock,
        w: wPx,
        h: hPx,
        canvas: createCardstockCanvas(wPx, hPx, activeCardstock),
      };
    }

    const cache = document.createElement("canvas");
    cache.width = wPx;
    cache.height = hPx;
    const ctx = cache.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(cardstockCacheRef.current.canvas, 0, 0);

    const stockSpec = CARDSTOCK_BY_ID[activeCardstock] ?? CARDSTOCK_BY_ID.cream_cotton;
    const lockedSet = new Set(coils.filter((c) => c.locked && c.slotId).map((c) => c.slotId));

    // Blueprint underprinting for unfilled slots
    if (!isFreeform && card) {
      for (const slot of card.slots) {
        if (!lockedSet.has(slot.id)) {
          drawBlueprintSlot(ctx, slot, wPx, hPx, {
            highlighted: slot.id === hintSlotId,
            cardstockIsDark: stockSpec.isDark,
          });
        }
      }
    }

    // Locked coils baked onto static cache for 60fps dragging
    const lockedCoils = coils.filter((c) => c.locked);
    for (const c of lockedCoils) {
      drawQuilledCoil(
        ctx,
        { ...c, finish: c.finish ?? activeFinish },
        wPx,
        hPx,
        { cardstockBaseHex: stockSpec.baseHex },
      );
    }

    staticCacheRef.current = cache;
  }, [
    canvasSize.w,
    canvasSize.h,
    activeCardstock,
    activeFinish,
    activeCardId,
    activeDailyDate,
    isFreeform,
    card,
    coils,
    hintSlotId,
  ]);

  // 60fps foreground animation loop (unpinned coils, selection ring, particles, lock flashes, shake)
  useEffect(() => {
    let rafId = 0;

    const render = (now: number) => {
      const canvas = canvasRef.current;
      const staticCache = staticCacheRef.current;
      if (canvas && staticCache) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const wPx = Math.round(canvasSize.w * dpr);
        const hPx = Math.round(canvasSize.h * dpr);
        if (canvas.width !== wPx || canvas.height !== hPx) {
          canvas.width = wPx;
          canvas.height = hPx;
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.save();
          ctx.clearRect(0, 0, wPx, hPx);

          // Brief hit-stop & clamped micro screen-shake on lock-in
          if (shakeRef.current.mag > 0.2 && now >= hitStopUntilRef.current) {
            const sx = (Math.random() - 0.5) * shakeRef.current.mag * dpr;
            const sy = (Math.random() - 0.5) * shakeRef.current.mag * dpr;
            ctx.translate(sx, sy);
            shakeRef.current.mag *= 0.82;
          }

          // Blit cached cardstock + blueprints + locked coils
          ctx.drawImage(staticCache, 0, 0);

          const stockSpec = CARDSTOCK_BY_ID[activeCardstock] ?? CARDSTOCK_BY_ID.cream_cotton;
          const lockedSet = new Set(coils.filter((c) => c.locked && c.slotId).map((c) => c.slotId));
          const unfilledSlots: BlueprintSlot[] =
            !isFreeform && card ? card.slots.filter((sl) => !lockedSet.has(sl.id)) : [];

          // Subtle pulse on hinted slot
          if (!isFreeform && hintSlotId && card) {
            const hinted = unfilledSlots.find((sl) => sl.id === hintSlotId);
            if (hinted) {
              drawBlueprintSlot(ctx, hinted, wPx, hPx, {
                highlighted: true,
                cardstockIsDark: stockSpec.isDark,
                pulsePhase: (now % 1800) / 1800,
              });
            }
          }

          // Subtle ring around an inspected placed coil
          if (inspectedCoil) {
            ctx.save();
            ctx.strokeStyle = "rgba(180, 83, 9, 0.78)";
            ctx.lineWidth = Math.max(2, 2.2 * dpr);
            ctx.setLineDash([5 * dpr, 4 * dpr]);
            ctx.beginPath();
            ctx.arc(
              inspectedCoil.x * wPx,
              inspectedCoil.y * hPx,
              Math.max(inspectedCoil.radius * wPx * 1.24, 18 * dpr),
              0,
              Math.PI * 2,
            );
            ctx.stroke();
            ctx.restore();
          }

          // Track shape changes on unpinned coils to trigger springy pinch morphing
          const reducedMotion =
            typeof window !== "undefined" &&
            window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
          const unpinned = coils.filter((c) => !c.locked);
          for (const c of unpinned) {
            const prev = prevShapesRef.current.get(c.id);
            if (prev && prev !== c.shape && !reducedMotion) {
              coilMorphsRef.current.set(c.id, {
                fromShape: prev,
                toShape: c.shape,
                startMs: now,
              });
            }
            prevShapesRef.current.set(c.id, c.shape);
          }

          // Unpinned / active coils (drawn on top with lifted shadow, alignment cue & live morph)
          for (const c of unpinned) {
            const isSelected = c.id === selectedCoilId;
            const isDragging = dragRef.current?.coilId === c.id;
            const align = !isFreeform
              ? getAlignmentProximity(c, unfilledSlots, toleranceMode)
              : { proximity: 0, isAligned: false };

            let overridePolys;
            let morphBounce = 1;
            const morph = coilMorphsRef.current.get(c.id);
            if (morph) {
              const u = Math.min(1, (now - morph.startMs) / 360);
              if (u >= 1) {
                coilMorphsRef.current.delete(c.id);
              } else {
                morphBounce = 1 + 0.075 * Math.exp(-4.5 * u) * Math.sin(u * Math.PI * 2);
                const rPx = c.radius * wPx * (isDragging ? 1.05 : 1) * morphBounce;
                const turns = c.turns ?? radiusToTurns(c.radius);
                const tight = c.tightness ?? defaultTightnessForShape(c.shape);
                const fromP = generateCoilPolylines(morph.fromShape, rPx, turns, tight);
                const toP = generateCoilPolylines(morph.toShape, rPx, turns, tight);
                overridePolys = interpolateCoilPolylines(fromP, toP, springMorphEase(u));
              }
            }

            drawQuilledCoil(
              ctx,
              { ...c, finish: c.finish ?? activeFinish },
              wPx,
              hPx,
              {
                lifted: isDragging,
                selected: isSelected && !isDragging,
                alignGlow: align.proximity,
                scale: (isDragging ? 1.05 : 1) * morphBounce,
                cardstockBaseHex: stockSpec.baseHex,
                overridePolylines: overridePolys,
              },
            );
          }

          // Update & draw directional particle bursts
          const nextParticles: Particle[] = [];
          for (const p of particlesRef.current) {
            p.life += 1;
            if (p.life < p.maxLife) {
              p.x += p.vx * dpr;
              p.y += p.vy * dpr;
              p.vy += 0.08 * dpr;
              p.alpha = 1 - p.life / p.maxLife;
              ctx.save();
              ctx.globalAlpha = p.alpha;
              ctx.fillStyle = p.color;
              ctx.beginPath();
              ctx.arc(p.x, p.y, p.size * dpr * (0.5 + 0.5 * p.alpha), 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
              nextParticles.push(p);
            }
          }
          particlesRef.current = nextParticles;

          ctx.restore();
        }
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    canvasSize.w,
    canvasSize.h,
    activeCardstock,
    activeFinish,
    coils,
    selectedCoilId,
    inspectedCoil,
    hintSlotId,
    isFreeform,
    card,
    toleranceMode,
  ]);

  // Helper: try 5-point lock-in for an unpinned coil
  const tryLockIn = useCallback(
    (coil: PlacedCoil) => {
      if (isFreeform || !card || coil.locked) return false;
      const lockedSet = new Set(
        useQuillStore
          .getState()
          .placedCoils.filter((c) => c.locked && c.slotId)
          .map((c) => c.slotId),
      );
      const unfilled = card.slots.filter((sl) => !lockedSet.has(sl.id));
      const evalRes = evaluatePlacement(coil, unfilled, toleranceMode);

      if (evalRes.locked && evalRes.slot) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const slotPxX = evalRes.slot.x * canvasSize.w * dpr;
        const slotPxY = evalRes.slot.y * canvasSize.h * dpr;
        const color = getPaperColor(evalRes.slot.colorId);
        particlesRef.current.push(...spawnBurstParticles(slotPxX, slotPxY, color.hex, 16));
        hitStopUntilRef.current = performance.now() + 36;
        shakeRef.current.mag = 3.2;

        const nextStreak = comboStreak + 1;
        lockCoilToSlot(coil.id, evalRes.slot.id, {
          x: evalRes.slot.x,
          y: evalRes.slot.y,
          radius: evalRes.slot.radius,
          angle: evalRes.slot.angle,
          sizeAccuracy: evalRes.sizeAccuracy ?? 0.9,
          angleAccuracy: evalRes.angleAccuracy ?? 0.95,
          accuracyScore: evalRes.accuracyScore ?? 92,
          accuracyFeedback: evalRes.accuracyFeedback ?? "Perfect fit!",
        });

        const updatedState = useQuillStore.getState();
        if (updatedState.completionModal?.open) {
          quillAudio.playCompletionArpeggio();
        } else {
          quillAudio.playLockChime(nextStreak);
        }
        return true;
      }

      if (evalRes.reason) {
        setMismatchPill(evalRes.reason);
        quillAudio.playMismatchTap();
      }
      return false;
    },
    [
      isFreeform,
      card,
      toleranceMode,
      canvasSize.w,
      canvasSize.h,
      comboStreak,
      lockCoilToSlot,
      setMismatchPill,
    ],
  );

  // Also check lock-in whenever selected coil's angle or shape is changed via buttons
  const prevCoilSigRef = useRef<string>("");
  useEffect(() => {
    if (isFreeform || !selectedCoilId || dragRef.current) return;
    const target = coils.find((c) => c.id === selectedCoilId && !c.locked);
    if (!target) return;
    const sig = `${target.id}:${target.angle.toFixed(1)}:${target.shape}`;
    if (prevCoilSigRef.current && prevCoilSigRef.current !== sig) {
      tryLockIn(target);
    }
    prevCoilSigRef.current = sig;
  }, [coils, selectedCoilId, isFreeform, tryLockIn]);

  const toNormalized = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) {
      return { x: 0.5, y: 0.5, px: 0, py: 0, rectW: canvasSize.w, rectH: canvasSize.h, inside: false };
    }
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    return {
      x: px / rect.width,
      y: py / rect.height,
      px,
      py,
      rectW: rect.width,
      rectH: rect.height,
      inside: px >= 0 && px <= rect.width && py >= 0 && py <= rect.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    if (snapTimerRef.current) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }
    setIsSnappingFlat(false);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Two-finger pinch-to-zoom & 3D tilt (clamped to ±15°) on the paper
    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const startDist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const startMidX = (pts[0].x + pts[1].x) / 2;
      const startMidY = (pts[0].y + pts[1].y) / 2;
      pinchZoomRef.current = {
        startDist,
        startMidX,
        startMidY,
        origZoom: viewRef.current.zoom,
        origPanX: viewRef.current.panX,
        origPanY: viewRef.current.panY,
        origTiltX: viewRef.current.tiltX,
        origTiltY: viewRef.current.tiltY,
      };
      dragRef.current = null;
      return;
    }

    const pt = toNormalized(e.clientX, e.clientY);

    // 1. Check ONLY the extended rotation handle knob of the selected unpinned coil
    //    (kept far away from the coil body so dragging never accidentally rotates!)
    if (selectedCoilId) {
      const sel = coils.find((c) => c.id === selectedCoilId && !c.locked);
      if (sel) {
        const cx = sel.x * pt.rectW;
        const cy = sel.y * pt.rectH;
        const pxScale = Math.max(0.65, pt.rectW / 360);
        const { handleDist, knobR } = getRotateHandleMetrics(sel.radius * pt.rectW, pxScale);
        const rad = (sel.angle * Math.PI) / 180;
        const kx = cx + Math.cos(rad) * handleDist;
        const ky = cy + Math.sin(rad) * handleDist;
        const distToKnob = Math.hypot(pt.px - kx, pt.py - ky);
        if (distToKnob <= Math.max(24, knobR + 14)) {
          dragRef.current = {
            mode: "rotate",
            coilId: sel.id,
            pointerId: e.pointerId,
            isTouch: e.pointerType === "touch",
            startClientX: e.clientX,
            startClientY: e.clientY,
            origCoilX: sel.x,
            origCoilY: sel.y,
            origAngle: sel.angle,
            startPointerAngle: (Math.atan2(pt.py - cy, pt.px - cx) * 180) / Math.PI,
            origPanX: viewRef.current.panX,
            origPanY: viewRef.current.panY,
            moved: false,
          };
          return;
        }
      }
    }

    // 2. Check if hitting an unpinned coil body (top-most first) -> drag to move
    if (pt.inside) {
      const unpinned = coils.filter((c) => !c.locked).reverse();
      for (const c of unpinned) {
        const dist = cardDistance(pt.x, pt.y, c.x, c.y);
        if (dist <= Math.max(c.radius * 1.28, 0.065)) {
          selectCoil(c.id);
          dragRef.current = {
            mode: "move",
            coilId: c.id,
            pointerId: e.pointerId,
            isTouch: e.pointerType === "touch",
            startClientX: e.clientX,
            startClientY: e.clientY,
            origCoilX: c.x,
            origCoilY: c.y,
            origAngle: c.angle,
            startPointerAngle: 0,
            origPanX: viewRef.current.panX,
            origPanY: viewRef.current.panY,
            moved: false,
          };
          return;
        }
      }
    }

    // 3. Otherwise drag to pan the paper around (or tap to highlight a blueprint slot on pointerUp)
    dragRef.current = {
      mode: "pan",
      pointerId: e.pointerId,
      isTouch: e.pointerType === "touch",
      startClientX: e.clientX,
      startClientY: e.clientY,
      origCoilX: 0,
      origCoilY: 0,
      origAngle: 0,
      startPointerAngle: 0,
      origPanX: viewRef.current.panX,
      origPanY: viewRef.current.panY,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Handle two-finger pinch-to-zoom & 3D perspective tilt (strictly clamped to ±15°)
    if (activePointersRef.current.size === 2 && pinchZoomRef.current && containerRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const curDist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const curMidX = (pts[0].x + pts[1].x) / 2;
      const curMidY = (pts[0].y + pts[1].y) / 2;
      const pz = pinchZoomRef.current;

      const rect = containerRef.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const startRelX = pz.startMidX - centerX;
      const startRelY = pz.startMidY - centerY;

      const nextZoom = Math.max(0.65, Math.min(2.6, pz.origZoom * (curDist / pz.startDist)));
      const ratio = nextZoom / pz.origZoom;
      const nextPanX = startRelX - (startRelX - pz.origPanX) * ratio;
      const nextPanY = startRelY - (startRelY - pz.origPanY) * ratio;

      const tiltSensitivity = 0.22;
      const nextTiltY = clampTilt(pz.origTiltY + (curMidX - pz.startMidX) * tiltSensitivity);
      const nextTiltX = clampTilt(pz.origTiltX - (curMidY - pz.startMidY) * tiltSensitivity);
      setView(clampView(nextPanX, nextPanY, nextZoom, nextTiltX, nextTiltY));
      return;
    }

    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const moveDist = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);
    if (moveDist > 5) {
      drag.moved = true;
    }

    if (drag.mode === "pan") {
      if (!drag.moved) return;
      const nextPanX = drag.origPanX + (e.clientX - drag.startClientX);
      const nextPanY = drag.origPanY + (e.clientY - drag.startClientY);
      setView(
        clampView(
          nextPanX,
          nextPanY,
          viewRef.current.zoom,
          viewRef.current.tiltX,
          viewRef.current.tiltY,
        ),
      );
      return;
    }

    const pt = toNormalized(e.clientX, e.clientY);

    if (drag.mode === "move" && drag.coilId) {
      const overTrash = isClientPointOverTrash(e.clientX, e.clientY);
      setTrashHoverState(overTrash);
      const touchLiftY = drag.isTouch ? -38 / pt.rectH : 0;
      const dx = (e.clientX - drag.startClientX) / pt.rectW;
      const dy = (e.clientY - drag.startClientY) / pt.rectH;
      const nextX = Math.max(0.05, Math.min(0.95, drag.origCoilX + dx));
      const nextY = Math.max(0.05, Math.min(0.95, drag.origCoilY + dy + touchLiftY));
      updateCoil(drag.coilId, { x: nextX, y: nextY });
    } else if (drag.mode === "rotate" && drag.coilId) {
      const cx = drag.origCoilX * pt.rectW;
      const cy = drag.origCoilY * pt.rectH;
      const curAngle = (Math.atan2(pt.py - cy, pt.px - cx) * 180) / Math.PI;
      const delta = curAngle - drag.startPointerAngle;
      updateCoil(drag.coilId, { angle: normalizeAngle(drag.origAngle + delta) });
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2 && pinchZoomRef.current) {
      pinchZoomRef.current = null;
      // Snap 3D tilt smoothly back to flat when fingers lift
      if (Math.abs(viewRef.current.tiltX) > 0.1 || Math.abs(viewRef.current.tiltY) > 0.1) {
        setIsSnappingFlat(true);
        setView((prev) => ({ ...prev, tiltX: 0, tiltY: 0 }));
        if (snapTimerRef.current) window.clearTimeout(snapTimerRef.current);
        snapTimerRef.current = window.setTimeout(() => {
          setIsSnappingFlat(false);
          snapTimerRef.current = null;
        }, 320);
      }
    }

    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;

    if (drag.mode === "pan") {
      // Quick tap on paper -> inspect a placed coil, or highlight an unfilled blueprint slot
      if (!drag.moved) {
        selectCoil(null);
        const pt = toNormalized(e.clientX, e.clientY);
        if (pt.inside && !isFreeform && card) {
          // Check if user tapped a placed (locked) coil to inspect its accuracy or remove it
          const locked = coils.filter((c) => c.locked).reverse();
          let hitLocked: PlacedCoil | null = null;
          let hitLockedDist = Infinity;
          for (const c of locked) {
            const d = cardDistance(pt.x, pt.y, c.x, c.y);
            if (d <= Math.max(c.radius * 1.28, 0.055) && d < hitLockedDist) {
              hitLockedDist = d;
              hitLocked = c;
            }
          }
          if (hitLocked) {
            setInspectedCoilId((prev) => (prev === hitLocked.id ? null : hitLocked.id));
            quillAudio.playPinchSnap();
            return;
          }

          setInspectedCoilId(null);

          const lockedSet = new Set(coils.filter((c) => c.locked && c.slotId).map((c) => c.slotId));
          const unfilled = card.slots.filter((sl) => !lockedSet.has(sl.id));
          let best: BlueprintSlot | null = null;
          let bestDist = Infinity;
          for (const sl of unfilled) {
            const d = cardDistance(pt.x, pt.y, sl.x, sl.y);
            if (d <= Math.max(sl.radius * 1.35, 0.065) && d < bestDist) {
              bestDist = d;
              best = sl;
            }
          }
          if (best) {
            selectHintSlot(best.id);
            quillAudio.playPinchSnap();
          }
        } else {
          setInspectedCoilId(null);
        }
      }
      return;
    }

    if (!drag.coilId) return;
    setTrashHoverState(false);

    // Dropped onto the trash icon -> throw coil away!
    if (drag.mode === "move" && isClientPointOverTrash(e.clientX, e.clientY)) {
      removeCoil(drag.coilId, !isFreeform);
      quillAudio.playMismatchTap();
      return;
    }

    const latestCoils = isFreeform
      ? useQuillStore.getState().freeformCoils
      : useQuillStore.getState().placedCoils;
    const coil = latestCoils.find((c) => c.id === drag.coilId);
    if (!coil) return;

    if (isFreeform) {
      const others = latestCoils.filter((c) => c.id !== coil.id);
      const snapped = snapToNeighborFreeform(coil.x, coil.y, coil.radius, others);
      if (snapped.snapped) {
        updateCoil(coil.id, { x: snapped.x, y: snapped.y });
        quillAudio.playPinchSnap();
      }
    } else {
      tryLockIn(coil);
    }
  };

  const isViewModified =
    Math.abs(view.zoom - 1) > 0.04 ||
    Math.abs(view.panX) > 16 ||
    Math.abs(view.panY - DEFAULT_PAN_Y) > 20 ||
    Math.abs(view.tiltX) > 0.5 ||
    Math.abs(view.tiltY) > 0.5;

  return (
    <div
      ref={containerRef}
      style={{ touchAction: "none", perspective: "1100px" }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      className="absolute inset-0 flex cursor-grab items-center justify-center overflow-hidden bg-[#EDE4D4] active:cursor-grabbing"
    >
      <div
        className="relative rounded-2xl shadow-[0_16px_42px_rgba(62,40,22,0.22)] ring-1 ring-amber-950/15 will-change-transform motion-reduce:!transition-none"
        style={{
          width: canvasSize.w,
          height: canvasSize.h,
          transformStyle: "preserve-3d",
          transition: isSnappingFlat ? "transform 300ms cubic-bezier(0.22, 1, 0.36, 1)" : "none",
          transform: `translate3d(${view.panX}px, ${view.panY}px, 0) scale(${view.zoom}) rotateX(${view.tiltX}deg) rotateY(${view.tiltY}deg)`,
        }}
      >
        <canvas
          ref={(node) => {
            canvasRef.current = node;
            if (externalCanvasRef) {
              externalCanvasRef.current = node;
            }
          }}
          style={{ width: canvasSize.w, height: canvasSize.h, touchAction: "none" }}
          className="block rounded-2xl select-none"
        />
      </div>

      {/* Priority Mismatch Feedback Pill (fixed to top of viewport so always visible while zoomed/panned) */}
      {mismatchPill && !inspectedCoil && (
        <div
          role="status"
          className="animate-notice-in pointer-events-none absolute top-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-stone-900/90 px-3.5 py-1.5 text-xs font-medium whitespace-nowrap text-amber-100 shadow-lg backdrop-blur-sm"
        >
          {MISMATCH_LABELS[mismatchPill.reason]}
        </div>
      )}

      {/* Placement Accuracy Score Toast (only when enabled in Settings) */}
      {showPlacementScore && placementToast && !mismatchPill && !inspectedCoil && (
        <div
          role="status"
          className="animate-notice-in pointer-events-none absolute top-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#FBF7F0]/95 px-3.5 py-1.5 text-xs font-bold whitespace-nowrap text-stone-800 shadow-lg ring-1 ring-amber-900/15 backdrop-blur-md"
        >
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold text-white ${
              placementToast.score >= 92
                ? "bg-emerald-600"
                : placementToast.score >= 78
                  ? "bg-amber-600"
                  : "bg-orange-600"
            }`}
          >
            {placementToast.score}%
          </span>
          <span>{placementToast.feedback}</span>
        </div>
      )}

      {/* Inspected Placed Coil Popover (tap any placed coil to see accuracy & remove) */}
      {inspectedCoil && (() => {
        const score =
          inspectedCoil.accuracyScore ??
          Math.round(
            (((inspectedCoil.sizeAccuracy ?? 0.9) + (inspectedCoil.angleAccuracy ?? 0.95)) / 2) *
              100,
          );
        const feedback =
          inspectedCoil.accuracyFeedback ?? (score >= 95 ? "Perfect fit!" : "Nice placement");
        const colorSpec = getPaperColor(inspectedCoil.colorId);
        const shapeSpec = SHAPE_BY_TYPE[inspectedCoil.shape];
        return (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="animate-notice-in absolute top-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2.5 rounded-2xl bg-[#FBF7F0]/96 px-3 py-2 text-stone-800 shadow-xl ring-1 ring-amber-900/20 backdrop-blur-md"
          >
            <span
              className="h-5 w-5 shrink-0 rounded-full ring-1 ring-black/15"
              style={{ backgroundColor: colorSpec.hex }}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-extrabold text-stone-900">{shapeSpec.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold text-white ${
                    score >= 92
                      ? "bg-emerald-600"
                      : score >= 78
                        ? "bg-amber-600"
                        : "bg-orange-600"
                  }`}
                >
                  {score}%
                </span>
              </div>
              <p className="text-[11px] font-medium text-stone-600">{feedback}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                removeLockedCoil(inspectedCoil.id);
                setInspectedCoilId(null);
                quillAudio.playMismatchTap();
              }}
              className="ml-1 flex h-8 items-center gap-1 rounded-xl bg-rose-600 px-2.5 text-[11px] font-bold text-white shadow-xs transition hover:bg-rose-700 active:scale-95"
              aria-label="Remove placed coil"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove
            </button>
            <button
              type="button"
              onClick={() => setInspectedCoilId(null)}
              className="flex h-7 w-7 items-center justify-center rounded-full text-stone-500 transition hover:bg-stone-200/70"
              aria-label="Close coil inspector"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })()}

      {/* Combo Streak Badge */}
      {comboStreak >= 2 && !isFreeform && (
        <div className="pointer-events-none absolute top-3 right-3 z-10 rounded-full bg-amber-600/90 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-white shadow-sm">
          {comboStreak}× Flow
        </div>
      )}

      {/* Reset Pan/Zoom Pill */}
      {isViewModified && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setView({ panX: 0, panY: DEFAULT_PAN_Y, zoom: 1, tiltX: 0, tiltY: 0 })}
          className="animate-notice-in absolute top-3 left-3 z-10 flex h-8 items-center gap-1.5 rounded-full bg-[#FBF7F0]/88 px-3 text-[11px] font-bold text-stone-700 shadow-sm ring-1 ring-amber-900/15 backdrop-blur-md transition hover:bg-white active:scale-95"
          aria-label="Reset paper zoom and position"
        >
          <RotateCcw className="h-3.5 w-3.5 text-amber-800" />
          {Math.round(view.zoom * 100)}%
        </button>
      )}
    </div>
  );
}
