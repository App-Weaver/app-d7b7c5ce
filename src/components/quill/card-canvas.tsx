"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { quillAudio } from "@/lib/quill/audio";
import { CARDSTOCK_BY_ID, getPaperColor } from "@/lib/quill/colors";
import {
  cardDistance,
  defaultTightnessForShape,
  easeOutBack,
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
  mode: "move" | "rotate";
  coilId: string;
  pointerId: number;
  isTouch: boolean;
  startX: number;
  startY: number;
  origCoilX: number;
  origCoilY: number;
  origAngle: number;
  startPointerAngle: number;
}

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
  const pinchTwistStartAngleRef = useRef<number | null>(null);
  const pinchTwistOrigCoilAngleRef = useRef<number>(0);
  // Active shape pinch morph tweens for unpinned coils on canvas (200ms overshoot)
  const coilMorphsRef = useRef<
    Map<string, { fromShape: PlacedCoil["shape"]; toShape: PlacedCoil["shape"]; startMs: number }>
  >(new Map());
  const prevShapesRef = useRef<Map<string, PlacedCoil["shape"]>>(new Map());

  const [canvasSize, setCanvasSize] = useState({ w: 300, h: 400 });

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
  const comboStreak = useQuillStore((s) => s.comboStreak);

  const getActiveCard = useQuillStore((s) => s.getActiveCard);
  const selectHintSlot = useQuillStore((s) => s.selectHintSlot);
  const selectCoil = useQuillStore((s) => s.selectCoil);
  const updateCoil = useQuillStore((s) => s.updateCoil);
  const lockCoilToSlot = useQuillStore((s) => s.lockCoilToSlot);
  const setMismatchPill = useQuillStore((s) => s.setMismatchPill);

  const isFreeform = activeView === "freeform";
  const card = getActiveCard();
  const coils = isFreeform ? freeformCoils : placedCoils;

  // Clear mismatch pill after 2.2s
  useEffect(() => {
    if (!mismatchPill) return;
    const t = window.setTimeout(() => setMismatchPill(null), 2200);
    return () => window.clearTimeout(t);
  }, [mismatchPill, setMismatchPill]);

  // Measure container to fit 3:4 aspect card perfectly without scrolling
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const maxW = Math.max(200, rect.width - 12);
      const maxH = Math.max(240, rect.height - 10);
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

          // Recent lock-in edge highlight flashes
          for (const c of coils) {
            if (c.locked && c.lockedAt) {
              const age = now - c.lockedAt;
              if (age < 420) {
                const flashAlpha = Math.max(0, 1 - age / 420);
                drawQuilledCoil(
                  ctx,
                  { ...c, finish: c.finish ?? activeFinish },
                  wPx,
                  hPx,
                  { flashAlpha, cardstockBaseHex: stockSpec.baseHex },
                );
              }
            }
          }

          // Track shape changes on unpinned coils to trigger 200ms overshoot pinch morphing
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
            const morph = coilMorphsRef.current.get(c.id);
            if (morph) {
              const u = Math.min(1, (now - morph.startMs) / 200);
              if (u >= 1) {
                coilMorphsRef.current.delete(c.id);
              } else {
                const rPx = c.radius * wPx * (isDragging ? 1.05 : 1);
                const turns = c.turns ?? radiusToTurns(c.radius);
                const tight = c.tightness ?? defaultTightnessForShape(c.shape);
                const fromP = generateCoilPolylines(morph.fromShape, rPx, turns, tight);
                const toP = generateCoilPolylines(morph.toShape, rPx, turns, tight);
                overridePolys = interpolateCoilPolylines(fromP, toP, easeOutBack(u, 1.25));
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
                scale: isDragging ? 1.05 : 1,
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
    if (!rect) return { x: 0.5, y: 0.5, px: 0, py: 0 };
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    return {
      x: px / rect.width,
      y: py / rect.height,
      px,
      py,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toNormalized(e.clientX, e.clientY);
    activePointersRef.current.set(e.pointerId, { x: pt.px, y: pt.py });

    // Two-finger twist detection for selected unpinned coil
    if (activePointersRef.current.size === 2 && selectedCoilId) {
      const target = coils.find((c) => c.id === selectedCoilId && !c.locked);
      if (target) {
        const pts = Array.from(activePointersRef.current.values());
        pinchTwistStartAngleRef.current =
          (Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) * 180) / Math.PI;
        pinchTwistOrigCoilAngleRef.current = target.angle;
        dragRef.current = null;
        return;
      }
    }

    // 1. Check if hitting the rotation handle of the currently selected unpinned coil
    if (selectedCoilId) {
      const sel = coils.find((c) => c.id === selectedCoilId && !c.locked);
      if (sel) {
        const cx = sel.x * canvasSize.w;
        const cy = sel.y * canvasSize.h;
        const ringR = Math.max(sel.radius * canvasSize.w * 1.48, 30);
        const rad = (sel.angle * Math.PI) / 180;
        const kx = cx + Math.cos(rad) * ringR;
        const ky = cy + Math.sin(rad) * ringR;
        const distToKnob = Math.hypot(pt.px - kx, pt.py - ky);
        const distToRing = Math.abs(Math.hypot(pt.px - cx, pt.py - cy) - ringR);
        if (distToKnob <= 24 || (distToRing <= 14 && Math.hypot(pt.px - cx, pt.py - cy) > sel.radius * canvasSize.w)) {
          dragRef.current = {
            mode: "rotate",
            coilId: sel.id,
            pointerId: e.pointerId,
            isTouch: e.pointerType === "touch",
            startX: pt.px,
            startY: pt.py,
            origCoilX: sel.x,
            origCoilY: sel.y,
            origAngle: sel.angle,
            startPointerAngle: (Math.atan2(pt.py - cy, pt.px - cx) * 180) / Math.PI,
          };
          return;
        }
      }
    }

    // 2. Check if hitting an unpinned coil (top-most first)
    const unpinned = coils.filter((c) => !c.locked).reverse();
    for (const c of unpinned) {
      const dist = cardDistance(pt.x, pt.y, c.x, c.y);
      if (dist <= Math.max(c.radius * 1.25, 0.065)) {
        selectCoil(c.id);
        dragRef.current = {
          mode: "move",
          coilId: c.id,
          pointerId: e.pointerId,
          isTouch: e.pointerType === "touch",
          startX: pt.px,
          startY: pt.py,
          origCoilX: c.x,
          origCoilY: c.y,
          origAngle: c.angle,
          startPointerAngle: 0,
        };
        return;
      }
    }

    // 3. Check if tapping an unfilled blueprint slot (sets color tray highlight + ghost target ring)
    selectCoil(null);
    if (!isFreeform && card) {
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
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toNormalized(e.clientX, e.clientY);
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: pt.px, y: pt.py });
    }

    // Handle two-finger twist rotation
    if (
      activePointersRef.current.size === 2 &&
      pinchTwistStartAngleRef.current !== null &&
      selectedCoilId
    ) {
      const pts = Array.from(activePointersRef.current.values());
      const curAngle = (Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) * 180) / Math.PI;
      const delta = curAngle - pinchTwistStartAngleRef.current;
      updateCoil(selectedCoilId, {
        angle: normalizeAngle(pinchTwistOrigCoilAngleRef.current + delta),
      });
      return;
    }

    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    if (drag.mode === "move") {
      // Upward mobile touch offset so finger never obscures the coil
      const touchLiftY = drag.isTouch ? -38 / canvasSize.h : 0;
      const dx = (pt.px - drag.startX) / canvasSize.w;
      const dy = (pt.py - drag.startY) / canvasSize.h;
      const nextX = Math.max(0.05, Math.min(0.95, drag.origCoilX + dx));
      const nextY = Math.max(0.05, Math.min(0.95, drag.origCoilY + dy + touchLiftY));
      updateCoil(drag.coilId, { x: nextX, y: nextY });
    } else if (drag.mode === "rotate") {
      const cx = drag.origCoilX * canvasSize.w;
      const cy = drag.origCoilY * canvasSize.h;
      const curAngle = (Math.atan2(pt.py - cy, pt.px - cx) * 180) / Math.PI;
      const delta = curAngle - drag.startPointerAngle;
      updateCoil(drag.coilId, { angle: normalizeAngle(drag.origAngle + delta) });
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchTwistStartAngleRef.current = null;
    }

    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;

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

  return (
    <div
      ref={containerRef}
      className="relative flex flex-1 items-center justify-center overflow-hidden px-2 py-1"
    >
      <div
        className="relative rounded-2xl shadow-[0_12px_32px_rgba(62,40,22,0.18)] ring-1 ring-amber-950/15 transition-transform duration-200"
        style={{ width: canvasSize.w, height: canvasSize.h }}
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
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
        />

        {/* Priority Mismatch Feedback Pill */}
        {mismatchPill && (
          <div
            role="status"
            className="animate-notice-in pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-stone-900/90 px-3.5 py-1.5 text-xs font-medium whitespace-nowrap text-amber-100 shadow-lg backdrop-blur-sm"
          >
            {MISMATCH_LABELS[mismatchPill.reason]}
          </div>
        )}

        {/* Combo Streak Badge */}
        {comboStreak >= 2 && !isFreeform && (
          <div className="pointer-events-none absolute top-3 right-3 rounded-full bg-amber-600/90 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-white shadow-sm">
            {comboStreak}× Flow
          </div>
        )}
      </div>
    </div>
  );
}
