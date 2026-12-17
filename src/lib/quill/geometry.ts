import { SHAPE_BY_TYPE, TOLERANCE_PRESETS } from "./colors";
import {
  CARD_ASPECT,
  COIL_R_MAX,
  COIL_R_MIN,
  POS_TOLERANCE,
  ROLL_DURATION_MS,
  type BlueprintSlot,
  type PlacedCoil,
  type PlacementEvaluation,
  type ShapeType,
  type SymmetryFold,
  type ToleranceMode,
} from "./types";

export interface Vec2 {
  x: number;
  y: number;
}

/**
 * Hold-to-roll radius curve: grows smoothly from COIL_R_MIN to COIL_R_MAX
 * over ROLL_DURATION_MS with a slight ease-out curve for fine control on small coils.
 */
export function rollDurationToRadius(elapsedMs: number): number {
  const t = Math.max(0, Math.min(1, elapsedMs / ROLL_DURATION_MS));
  // Slight ease-out (pow 0.88 gives finer control early while remaining responsive)
  const eased = 1 - Math.pow(1 - t, 1.35);
  return COIL_R_MIN + (COIL_R_MAX - COIL_R_MIN) * eased;
}

/**
 * Normalize angle into [0, 360)
 */
export function normalizeAngle(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

/**
 * Minimum angular difference in degrees accounting for rotational symmetry fold.
 * fold = 0 -> circular (always 0° difference)
 * fold = 1 -> 360° period
 * fold = 2 -> 180° period
 * fold = 4 -> 90° period
 */
export function angularDiffForSymmetry(
  angleA: number,
  angleB: number,
  fold: SymmetryFold,
): number {
  if (fold === 0) return 0;
  const period = 360 / fold;
  const raw = Math.abs(normalizeAngle(angleA) - normalizeAngle(angleB)) % period;
  return Math.min(raw, period - raw);
}

/**
 * Normalized Euclidean distance in card-width units (accounts for 3:4 card aspect ratio).
 */
export function cardDistance(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = (ay - by) / CARD_ASPECT;
  return Math.hypot(dx, dy);
}

/**
 * Strict 5-point Lock-In Evaluator.
 * Priority mismatch feedback: Wrong color -> Wrong shape -> Too small / Too large -> Rotate to align.
 */
export function evaluatePlacement(
  coil: Pick<PlacedCoil, "x" | "y" | "radius" | "angle" | "shape" | "colorId">,
  unfilledSlots: BlueprintSlot[],
  toleranceMode: ToleranceMode = "standard",
): PlacementEvaluation {
  if (unfilledSlots.length === 0) return { locked: false };

  const tol = TOLERANCE_PRESETS[toleranceMode];

  // Find candidate slots within position tolerance, sorted by distance
  const nearby = unfilledSlots
    .map((slot) => ({ slot, dist: cardDistance(coil.x, coil.y, slot.x, slot.y) }))
    .filter((item) => item.dist <= POS_TOLERANCE * 1.45)
    .sort((a, b) => a.dist - b.dist);

  if (nearby.length === 0) {
    return { locked: false };
  }

  // First check if ANY slot within strict posTolerance satisfies all 5 criteria
  for (const { slot, dist } of nearby) {
    if (dist > POS_TOLERANCE) continue;
    const meta = SHAPE_BY_TYPE[slot.shape];
    const colorOk = coil.colorId === slot.colorId;
    const shapeOk = coil.shape === slot.shape;
    const radiusDelta = Math.abs(coil.radius - slot.radius) / slot.radius;
    const sizeOk = radiusDelta <= tol.radiusRatio;
    const angleDiff = angularDiffForSymmetry(coil.angle, slot.angle, meta.symmetryFold);
    const angleOk = angleDiff <= tol.angleDeg;

    if (colorOk && shapeOk && sizeOk && angleOk) {
      const sizeAccuracy = Math.max(0, 1 - radiusDelta / tol.radiusRatio);
      const angleAccuracy =
        meta.symmetryFold === 0 ? 1 : Math.max(0, 1 - angleDiff / tol.angleDeg);
      return {
        locked: true,
        slot,
        sizeAccuracy,
        angleAccuracy,
      };
    }
  }

  // Otherwise give priority mismatch feedback for the closest slot within posTolerance
  const closest = nearby[0];
  if (closest.dist > POS_TOLERANCE * 1.25) {
    return { locked: false };
  }

  const slot = closest.slot;
  if (coil.colorId !== slot.colorId) {
    return { locked: false, slot, reason: "wrong_color" };
  }
  if (coil.shape !== slot.shape) {
    return { locked: false, slot, reason: "wrong_shape" };
  }
  const minR = slot.radius * (1 - tol.radiusRatio);
  const maxR = slot.radius * (1 + tol.radiusRatio);
  if (coil.radius < minR) {
    return { locked: false, slot, reason: "too_small" };
  }
  if (coil.radius > maxR) {
    return { locked: false, slot, reason: "too_large" };
  }
  return { locked: false, slot, reason: "rotate" };
}

/**
 * Alignment proximity 0..1 for subtle glowing alignment cue while rotating/positioning an unpinned coil.
 */
export function getAlignmentProximity(
  coil: Pick<PlacedCoil, "x" | "y" | "radius" | "angle" | "shape" | "colorId">,
  unfilledSlots: BlueprintSlot[],
  toleranceMode: ToleranceMode = "standard",
): { slot: BlueprintSlot | null; proximity: number; isAligned: boolean } {
  const tol = TOLERANCE_PRESETS[toleranceMode];
  let bestSlot: BlueprintSlot | null = null;
  let bestDist = Infinity;

  for (const slot of unfilledSlots) {
    const dist = cardDistance(coil.x, coil.y, slot.x, slot.y);
    if (dist < bestDist && dist <= POS_TOLERANCE * 1.8) {
      bestDist = dist;
      bestSlot = slot;
    }
  }

  if (!bestSlot) return { slot: null, proximity: 0, isAligned: false };
  if (bestSlot.colorId !== coil.colorId || bestSlot.shape !== coil.shape) {
    return { slot: bestSlot, proximity: 0, isAligned: false };
  }

  const meta = SHAPE_BY_TYPE[bestSlot.shape];
  const angleDiff = angularDiffForSymmetry(coil.angle, bestSlot.angle, meta.symmetryFold);
  const radiusDelta = Math.abs(coil.radius - bestSlot.radius) / bestSlot.radius;
  const angleScore = meta.symmetryFold === 0 ? 1 : Math.max(0, 1 - angleDiff / (tol.angleDeg * 2.2));
  const sizeScore = Math.max(0, 1 - radiusDelta / (tol.radiusRatio * 1.6));
  const proximity = angleScore * 0.65 + sizeScore * 0.35;
  const isAligned =
    bestDist <= POS_TOLERANCE &&
    radiusDelta <= tol.radiusRatio &&
    angleDiff <= tol.angleDeg;

  return { slot: bestSlot, proximity, isAligned };
}

/**
 * Compute card completion accuracy (0..100%) and 1..3 stars.
 * 50% size closeness, 35% rotation accuracy before snap, minus up to 15% for discarded/mismatched coils.
 */
export function computeCardScore(
  lockedCoils: PlacedCoil[],
  discardedOrMismatched: number,
): { accuracy: number; stars: number } {
  if (lockedCoils.length === 0) return { accuracy: 0, stars: 1 };
  const avgSize =
    lockedCoils.reduce((sum, c) => sum + (c.sizeAccuracy ?? 0.85), 0) / lockedCoils.length;
  const avgAngle =
    lockedCoils.reduce((sum, c) => sum + (c.angleAccuracy ?? 0.9), 0) / lockedCoils.length;

  // Base 15% completion + 50% size + 35% angle - up to 15% penalty
  const raw = 15 + avgSize * 50 + avgAngle * 35;
  const penalty = Math.min(15, discardedOrMismatched * 2.5);
  const accuracy = Math.max(0, Math.min(100, Math.round(raw - penalty)));

  const stars = accuracy >= 88 ? 3 : accuracy >= 72 ? 2 : 1;
  return { accuracy, stars };
}

/**
 * Magnetic neighbor snapping for Freeform Studio.
 */
export function snapToNeighborFreeform(
  x: number,
  y: number,
  radius: number,
  others: PlacedCoil[],
): { x: number; y: number; snapped: boolean } {
  let bestX = x;
  let bestY = y;
  let snapped = false;
  let bestDelta = 0.022;

  for (const other of others) {
    const dx = x - other.x;
    const dy = (y - other.y) / CARD_ASPECT;
    const dist = Math.hypot(dx, dy);
    const touchDist = radius + other.radius;
    const delta = Math.abs(dist - touchDist);
    if (dist > 0.001 && delta < bestDelta) {
      bestDelta = delta;
      const ux = dx / dist;
      const uy = dy / dist;
      bestX = other.x + ux * touchDist;
      bestY = other.y + uy * touchDist * CARD_ASPECT;
      snapped = true;
    }
  }

  return {
    x: Math.max(0.06, Math.min(0.94, bestX)),
    y: Math.max(0.06, Math.min(0.94, bestY)),
    snapped,
  };
}

/**
 * Parametric outer contour point for each quilling primitive in local unit space (radius = 1).
 * t in [0, 2*PI). Angle 0 points right (+X), -PI/2 points up (-Y).
 */
export function sampleShapeContour(shape: ShapeType, segments = 48): Vec2[] {
  const pts: Vec2[] = [];

  if (shape === "loose_coil" || shape === "tight_coil") {
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      pts.push({ x: Math.cos(a), y: Math.sin(a) });
    }
    return pts;
  }

  if (shape === "marquise") {
    // Pointed eye shape along X axis (left/right tips at ±1.35, width ±0.72)
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const x = 1.32 * c;
      const y = 0.72 * s * Math.pow(Math.abs(s), 0.25);
      pts.push({ x, y });
    }
    return pts;
  }

  if (shape === "teardrop") {
    // Tip points to +X (angle 0 = pointing right; rotates with slot.angle)
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      // Smooth rounded back on -X, pinched tip on +X
      const pinch = Math.pow(Math.max(0, (1 - c) * 0.5), 0.55);
      const x = c * 1.15 + 0.18 * (c > 0 ? Math.pow(c, 2) : 0);
      const y = s * (0.22 + 0.78 * pinch) * 0.92;
      pts.push({ x: x - 0.12, y });
    }
    return pts;
  }

  if (shape === "curved_teardrop_left" || shape === "curved_teardrop_right") {
    const dir = shape === "curved_teardrop_left" ? -1 : 1;
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const pinch = Math.pow(Math.max(0, (1 - c) * 0.5), 0.55);
      const baseX = c * 1.15 + 0.18 * (c > 0 ? Math.pow(c, 2) : 0) - 0.12;
      const baseY = s * (0.22 + 0.78 * pinch) * 0.88;
      // Bend tip along +dir Y
      const bend = dir * 0.42 * Math.pow(Math.max(0, (baseX + 0.7) / 1.8), 2);
      pts.push({ x: baseX, y: baseY + bend });
    }
    return pts;
  }

  if (shape === "heart") {
    // Classic parametric heart oriented so cleft is at -Y and tip is at +Y (angle 0 = upright)
    for (let i = 0; i < segments; i++) {
      const t = (i / segments) * Math.PI * 2;
      const x = (16 * Math.pow(Math.sin(t), 3)) / 15.5;
      const y =
        -(
          13 * Math.cos(t) -
          5 * Math.cos(2 * t) -
          2 * Math.cos(3 * t) -
          Math.cos(4 * t)
        ) / 15.5;
      pts.push({ x: x * 1.05, y: y * 1.05 - 0.08 });
    }
    return pts;
  }

  if (shape === "square" || shape === "diamond") {
    // Superellipse with slight pinched corners; diamond is rotated 45°
    const rot = shape === "diamond" ? Math.PI / 4 : 0;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);
    const n = 3.6;
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const lx = Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * 0.96;
      const ly = Math.sign(s) * Math.pow(Math.abs(s), 2 / n) * 0.96;
      pts.push({
        x: lx * cosR - ly * sinR,
        y: lx * sinR + ly * cosR,
      });
    }
    return pts;
  }

  // s_scroll: outer capsule bounding silhouette for blueprint & hit test
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const x = 1.25 * Math.cos(a);
    const y = 0.68 * Math.sin(a) + 0.16 * Math.sin(2 * a);
    pts.push({ x, y });
  }
  return pts;
}

/**
 * Sample an Archimedean spiral constrained smoothly inside a shape's contour.
 * Used by the 2.5D paper-quilling renderer for authentic rolled paper turns.
 */
export function sampleInnerSpiral(
  shape: ShapeType,
  turns: number,
  stepsPerTurn = 26,
): Vec2[] {
  if (shape === "s_scroll") {
    // Open S-scroll: two opposing mini-spirals connected by an S-curve
    const pts: Vec2[] = [];
    const subSteps = 32;
    // Left curl
    for (let i = subSteps; i >= 0; i--) {
      const frac = i / subSteps;
      const theta = frac * Math.PI * 3.1;
      const r = 0.08 + frac * 0.44;
      pts.push({
        x: -0.62 - Math.cos(theta) * r,
        y: -0.14 - Math.sin(theta) * r,
      });
    }
    // Connecting S spine
    for (let i = 1; i < 10; i++) {
      const t = i / 10;
      const x = -0.58 + t * 1.16;
      const y = -0.56 * Math.cos(t * Math.PI);
      pts.push({ x, y });
    }
    // Right curl
    for (let i = 0; i <= subSteps; i++) {
      const frac = i / subSteps;
      const theta = frac * Math.PI * 3.1;
      const r = 0.44 * (1 - frac) + 0.08;
      pts.push({
        x: 0.62 + Math.cos(theta) * r,
        y: 0.14 + Math.sin(theta) * r,
      });
    }
    return pts;
  }

  const contour = sampleShapeContour(shape, 72);
  const totalSteps = Math.max(24, Math.round(turns * stepsPerTurn));
  const pts: Vec2[] = [];

  for (let i = 0; i <= totalSteps; i++) {
    const frac = i / totalSteps; // 0 (center) -> 1 (outer wall)
    const theta = frac * turns * Math.PI * 2;
    // Find corresponding point on outer contour at angle theta
    const normA = ((theta % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const idxF = (normA / (Math.PI * 2)) * contour.length;
    const i0 = Math.floor(idxF) % contour.length;
    const i1 = (i0 + 1) % contour.length;
    const blend = idxF - Math.floor(idxF);
    const cx = contour[i0].x * (1 - blend) + contour[i1].x * blend;
    const cy = contour[i0].y * (1 - blend) + contour[i1].y * blend;

    // Inner turns stay rounder like real rolled paper, outer turns conform to pinched wall
    const morph = Math.pow(frac, 1.35);
    const circleX = Math.cos(theta) * 0.92;
    const circleY = Math.sin(theta) * 0.92;
    const scale = 0.12 + frac * 0.86;
    pts.push({
      x: (circleX * (1 - morph) + cx * morph) * scale,
      y: (circleY * (1 - morph) + cy * morph) * scale,
    });
  }

  return pts;
}
