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

export const SPIRAL_STEPS = 180; // 160-220 steps, identical across all shapes for index-matched morphing
export const RIM_STEPS = 48; // closed outer rim loop
export const TURNS_MIN = 2.5;
export const TURNS_MAX = 6.5;

export interface CoilPolylines {
  spiral: Vec2[]; // length SPIRAL_STEPS + 1
  rim: Vec2[]; // length RIM_STEPS
  hasRim: boolean;
}

/**
 * Hold-to-roll curve: tracks windElapsed (capped at 2.2s), applies
 * eased = 1 - (1 - t)^1.35, and maps to both radius (rMin..rMax) and spiral turns (2.5..6.5).
 */
export function rollDurationToCurve(elapsedMs: number): {
  t: number;
  eased: number;
  radius: number;
  turns: number;
} {
  const t = Math.max(0, Math.min(1, elapsedMs / ROLL_DURATION_MS));
  const eased = 1 - Math.pow(1 - t, 1.35);
  const radius = COIL_R_MIN + (COIL_R_MAX - COIL_R_MIN) * eased;
  const turns = TURNS_MIN + (TURNS_MAX - TURNS_MIN) * eased;
  return { t, eased, radius, turns };
}

export function rollDurationToRadius(elapsedMs: number): number {
  return rollDurationToCurve(elapsedMs).radius;
}

export function radiusToTurns(radius: number): number {
  const frac = Math.max(0, Math.min(1, (radius - COIL_R_MIN) / (COIL_R_MAX - COIL_R_MIN)));
  return TURNS_MIN + (TURNS_MAX - TURNS_MIN) * frac;
}

export function defaultTightnessForShape(shape: ShapeType): number {
  return shape === "tight_coil" ? 0.95 : 0.15;
}

/**
 * Overshoot back-out easing for ~200ms shape pinch morphing.
 */
export function easeOutBack(t: number, overshoot = 1.35): number {
  const clamped = Math.max(0, Math.min(1, t));
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(clamped - 1, 3) + overshoot * Math.pow(clamped - 1, 2);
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

  const nearby = unfilledSlots
    .map((slot) => ({ slot, dist: cardDistance(coil.x, coil.y, slot.x, slot.y) }))
    .filter((item) => item.dist <= POS_TOLERANCE * 1.45)
    .sort((a, b) => a.dist - b.dist);

  if (nearby.length === 0) {
    return { locked: false };
  }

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
      const signedRadiusRatio = (coil.radius - slot.radius) / slot.radius;
      const sizeAccuracy = Math.max(0, 1 - radiusDelta / tol.radiusRatio);
      const angleAccuracy =
        meta.symmetryFold === 0 ? 1 : Math.max(0, 1 - angleDiff / tol.angleDeg);
      const posAccuracy = Math.max(0, 1 - dist / POS_TOLERANCE);
      const accuracyScore = Math.max(
        50,
        Math.min(100, Math.round((sizeAccuracy * 0.45 + angleAccuracy * 0.35 + posAccuracy * 0.2) * 100)),
      );

      const notes: string[] = [];
      if (signedRadiusRatio > 0.14) {
        notes.push("Too big");
      } else if (signedRadiusRatio > 0.05) {
        notes.push("Slightly too big");
      } else if (signedRadiusRatio < -0.14) {
        notes.push("Too small");
      } else if (signedRadiusRatio < -0.05) {
        notes.push("Slightly too small");
      }
      if (meta.symmetryFold > 0 && angleDiff > 6) {
        notes.push("Slightly rotated");
      }
      if (dist > POS_TOLERANCE * 0.42) {
        notes.push("Slightly off-center");
      }

      const accuracyFeedback =
        accuracyScore >= 96 || notes.length === 0
          ? "Perfect fit!"
          : notes.slice(0, 2).join(" · ");

      return {
        locked: true,
        slot,
        sizeAccuracy,
        angleAccuracy,
        accuracyScore,
        accuracyFeedback,
      };
    }
  }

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
 * Radial-weighted pinch envelope: multiplies pinch deformation by normR^1.4
 * so outer wraps form sharp creases while the inner core stays circular.
 */
export function applyRadialPinch(
  theta: number,
  r: number,
  rOuter: number,
  shape: ShapeType,
): Vec2 {
  const normR = rOuter > 0 ? Math.max(0, Math.min(1, r / rOuter)) : 0;
  const w = Math.pow(normR, 1.4);
  const c = Math.cos(theta);
  const s = Math.sin(theta);

  if (shape === "loose_coil" || shape === "tight_coil") {
    return { x: r * c, y: r * s };
  }

  if (shape === "teardrop") {
    const stretch = 1 + 0.58 * Math.pow(Math.max(0, c), 3) * w;
    const x = r * c * stretch - 0.14 * rOuter * w;
    const y = r * s * (1 - 0.16 * w);
    return { x, y };
  }

  if (shape === "marquise") {
    const stretch = 1 + 0.58 * Math.pow(Math.abs(c), 3) * w;
    const x = r * c * stretch;
    const y = r * s * (1 - 0.16 * w);
    return { x, y };
  }

  if (shape === "curved_teardrop_left" || shape === "curved_teardrop_right") {
    const flipSign = shape === "curved_teardrop_left" ? -1 : 1;
    const stretch = 1 + 0.58 * Math.pow(Math.max(0, c), 3) * w;
    const x = r * c * stretch - 0.14 * rOuter * w;
    let y = r * s * (1 - 0.16 * w);
    y += flipSign * 0.35 * rOuter * Math.pow(Math.max(0, x / rOuter), 2);
    return { x, y };
  }

  if (shape === "diamond" || shape === "square") {
    const phase = shape === "square" ? theta - Math.PI / 4 : theta;
    const corner = Math.pow(Math.abs(Math.cos(2 * phase)), 3);
    const stretch = 1 + 0.3 * corner * w;
    return {
      x: r * c * stretch * 0.94,
      y: r * s * stretch * 0.94,
    };
  }

  if (shape === "heart") {
    // Parametric heart mapped from angle theta, blended smoothly from inner circle via normR^1.4
    const t = theta + Math.PI / 2;
    const hx = ((16 * Math.pow(Math.sin(t), 3)) / 15.5) * r;
    const hy =
      (-(
        13 * Math.cos(t) -
        5 * Math.cos(2 * t) -
        2 * Math.cos(3 * t) -
        Math.cos(4 * t)
      ) /
        15.5) *
      r;
    const cx = r * c;
    const cy = r * s;
    return {
      x: cx * (1 - w) + hx * w,
      y: cy * (1 - w) + (hy - 0.08 * rOuter * w) * w,
    };
  }

  // Fallback circular
  return { x: r * c, y: r * s };
}

/**
 * Sample an Open S-Scroll into exactly SPIRAL_STEPS + 1 points (two opposing half-size
 * spirals joined by a smooth S-curve) plus RIM_STEPS points for index-matched morphing.
 */
function generateSScrollPolylines(rOuter: number, turns: number): CoilPolylines {
  const spiral: Vec2[] = [];
  const halfSteps = 72; // left curl: 73 pts, right curl: 73 pts, bridge: 35 pts -> 181 total
  const bridgeSteps = SPIRAL_STEPS - halfSteps * 2;
  const subR = rOuter * 0.52;
  const subTurns = Math.max(1.3, turns * 0.42);
  const cxOffset = rOuter * 0.6;
  const cyOffset = rOuter * 0.16;

  // Left half-spiral (center -> outer join)
  for (let i = 0; i <= halfSteps; i++) {
    const u = i / halfSteps;
    const theta = u * subTurns * Math.PI * 2;
    const r = subR * (0.14 + 0.86 * Math.pow(u, 0.85));
    spiral.push({
      x: -cxOffset - Math.cos(theta) * r,
      y: -cyOffset - Math.sin(theta) * r,
    });
  }

  // Smooth cubic S-curve joining left curl outer end to right curl outer end
  const p0 = spiral[spiral.length - 1];
  const endTheta = subTurns * Math.PI * 2;
  const p3 = {
    x: cxOffset + Math.cos(endTheta) * subR,
    y: cyOffset + Math.sin(endTheta) * subR,
  };
  const p1 = { x: p0.x + rOuter * 0.45, y: p0.y - rOuter * 0.55 };
  const p2 = { x: p3.x - rOuter * 0.45, y: p3.y + rOuter * 0.55 };

  for (let i = 1; i < bridgeSteps; i++) {
    const t = i / bridgeSteps;
    const mt = 1 - t;
    const x =
      mt * mt * mt * p0.x +
      3 * mt * mt * t * p1.x +
      3 * mt * t * t * p2.x +
      t * t * t * p3.x;
    const y =
      mt * mt * mt * p0.y +
      3 * mt * mt * t * p1.y +
      3 * mt * t * t * p2.y +
      t * t * t * p3.y;
    spiral.push({ x, y });
  }

  // Right half-spiral (outer join -> center)
  for (let i = halfSteps; i >= 0; i--) {
    const u = i / halfSteps;
    const theta = u * subTurns * Math.PI * 2;
    const r = subR * (0.14 + 0.86 * Math.pow(u, 0.85));
    spiral.push({
      x: cxOffset + Math.cos(theta) * r,
      y: cyOffset + Math.sin(theta) * r,
    });
  }

  // Rim silhouette (used for blueprint underprinting & morph interpolation)
  const rim: Vec2[] = [];
  for (let i = 0; i < RIM_STEPS; i++) {
    const a = (i / RIM_STEPS) * Math.PI * 2;
    rim.push({
      x: rOuter * 1.18 * Math.cos(a),
      y: rOuter * 0.65 * Math.sin(a) + rOuter * 0.14 * Math.sin(2 * a),
    });
  }

  return { spiral, rim, hasRim: false };
}

/**
 * Generate one base Archimedean spiral polyline (SPIRAL_STEPS = 180) plus a closed
 * outer rim loop (RIM_STEPS = 48) in local coordinates scaled to rOuter.
 */
export function generateCoilPolylines(
  shape: ShapeType,
  rOuter: number,
  turns: number,
  tightness: number,
): CoilPolylines {
  if (shape === "s_scroll") {
    return generateSScrollPolylines(rOuter, turns);
  }

  const clampedTight = Math.max(0.05, Math.min(1, tightness));
  const rInner = rOuter * (0.14 + (1 - clampedTight) * 0.08);
  const spacingPower = 0.65 + clampedTight * 0.55;

  const spiral: Vec2[] = new Array(SPIRAL_STEPS + 1);
  for (let i = 0; i <= SPIRAL_STEPS; i++) {
    const u = i / SPIRAL_STEPS;
    const theta = u * turns * Math.PI * 2;
    const r = rInner + (rOuter - rInner) * Math.pow(u, spacingPower);
    spiral[i] = applyRadialPinch(theta, r, rOuter, shape);
  }

  const rim: Vec2[] = new Array(RIM_STEPS);
  for (let i = 0; i < RIM_STEPS; i++) {
    const theta = (i / RIM_STEPS) * Math.PI * 2;
    rim[i] = applyRadialPinch(theta, rOuter, rOuter, shape);
  }

  return { spiral, rim, hasRim: true };
}

/**
 * Linearly interpolate (x, y) per index between fromShape and toShape polylines.
 */
export function interpolateCoilPolylines(
  from: CoilPolylines,
  to: CoilPolylines,
  t: number,
): CoilPolylines {
  const spiral: Vec2[] = new Array(to.spiral.length);
  for (let i = 0; i < to.spiral.length; i++) {
    const a = from.spiral[i] ?? to.spiral[i];
    const b = to.spiral[i];
    spiral[i] = {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
    };
  }

  const rim: Vec2[] = new Array(to.rim.length);
  for (let i = 0; i < to.rim.length; i++) {
    const a = from.rim[i] ?? to.rim[i];
    const b = to.rim[i];
    rim[i] = {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
    };
  }

  return {
    spiral,
    rim,
    hasRim: t < 0.5 ? from.hasRim : to.hasRim,
  };
}

/**
 * Rotate local polyline points into world-space (cx, cy, angleDeg) BEFORE applying
 * directional world-space shadow/sidewall/rim offsets.
 */
export function transformPolylineToWorld(
  pts: Vec2[],
  cx: number,
  cy: number,
  angleDeg: number,
): Vec2[] {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const out: Vec2[] = new Array(pts.length);
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    out[i] = {
      x: cx + p.x * cos - p.y * sin,
      y: cy + p.x * sin + p.y * cos,
    };
  }
  return out;
}

/**
 * Unit-space outer contour (radius = 1) for blueprint underprinting slots.
 */
export function sampleShapeContour(shape: ShapeType, segments = RIM_STEPS): Vec2[] {
  if (shape === "s_scroll") {
    const pts: Vec2[] = [];
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      pts.push({
        x: 1.18 * Math.cos(a),
        y: 0.65 * Math.sin(a) + 0.14 * Math.sin(2 * a),
      });
    }
    return pts;
  }

  const pts: Vec2[] = new Array(segments);
  for (let i = 0; i < segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    pts[i] = applyRadialPinch(theta, 1, 1, shape);
  }
  return pts;
}
