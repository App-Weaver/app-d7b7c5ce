import { COLOR_BY_ID } from "./colors";
import { canonicalizeShapePose, cardDistance, normalizeAngle } from "./geometry";
import {
  CARD_ASPECT,
  COIL_R_MAX,
  COIL_R_MIN,
  type BlueprintSlot,
  type CardDefinition,
  type CardstockId,
  type Difficulty,
  type PackId,
  type ShapeType,
} from "./types";

export interface SlotDraft {
  x: number;
  y: number;
  radius: number;
  angle: number;
  shape: ShapeType;
  colorId: string;
  layer?: number;
}

/**
 * Clamp radius into legal hold-to-roll range
 */
function clampRadius(r: number): number {
  return Math.max(COIL_R_MIN + 0.002, Math.min(COIL_R_MAX - 0.002, Number(r.toFixed(4))));
}

function round4(n: number): number {
  return Number(n.toFixed(4));
}

export function single(
  x: number,
  y: number,
  radius: number,
  shape: ShapeType,
  colorId: string,
  angle = 0,
  layer = 1,
): SlotDraft {
  const canonical = canonicalizeShapePose(shape, angle);
  return {
    x: round4(x),
    y: round4(y),
    radius: clampRadius(radius),
    angle: Math.round(canonical.angle),
    shape: canonical.shape,
    colorId,
    layer,
  };
}

/**
 * Radial ring of coils around (cx, cy) at normalized ringRadius (in card-width units).
 * Automatically accounts for 3:4 card aspect ratio so rings look circular!
 */
export function radialRing(opts: {
  cx: number;
  cy: number;
  count: number;
  ringRadius: number;
  coilRadius: number;
  shape: ShapeType;
  colorId: string | string[];
  startAngleDeg?: number;
  angleOffsetDeg?: number;
  layer?: number;
}): SlotDraft[] {
  const {
    cx,
    cy,
    count,
    ringRadius,
    coilRadius,
    shape,
    colorId,
    startAngleDeg = -90,
    angleOffsetDeg = 0,
    layer = 1,
  } = opts;

  const out: SlotDraft[] = [];
  for (let i = 0; i < count; i++) {
    const deg = startAngleDeg + (360 / count) * i;
    const rad = (deg * Math.PI) / 180;
    const x = cx + Math.cos(rad) * ringRadius;
    const y = cy + Math.sin(rad) * ringRadius * CARD_ASPECT;
    const cid = Array.isArray(colorId) ? colorId[i % colorId.length] : colorId;
    out.push(single(x, y, coilRadius, shape, cid, deg + angleOffsetDeg, layer));
  }
  return out;
}

/**
 * Horizontally mirrored pair across axisX (defaults to 0.5).
 * Automatically swaps curved_teardrop_left <-> curved_teardrop_right and mirrors angle!
 */
export function mirroredPair(opts: {
  axisX?: number;
  dx: number;
  y: number;
  radius: number;
  shape: ShapeType;
  colorId: string;
  angleDeg: number;
  layer?: number;
}): SlotDraft[] {
  const { axisX = 0.5, dx, y, radius, shape, colorId, angleDeg, layer = 1 } = opts;
  const mirroredShape: ShapeType =
    shape === "curved_teardrop_left"
      ? "curved_teardrop_right"
      : shape === "curved_teardrop_right"
        ? "curved_teardrop_left"
        : shape;
  const leftAngle = normalizeAngle(180 - angleDeg);
  return [
    single(axisX + dx, y, radius, shape, colorId, angleDeg, layer),
    single(axisX - dx, y, radius, mirroredShape, colorId, leftAngle, layer),
  ];
}

/**
 * Place coils evenly along a quadratic Bezier stem from p0 through p1 to p2.
 */
export function bezierStem(opts: {
  p0: [number, number];
  p1: [number, number];
  p2: [number, number];
  count: number;
  radius: number | [number, number];
  shape: ShapeType;
  colorId: string | string[];
  tangentOffsetDeg?: number;
  layer?: number;
}): SlotDraft[] {
  const { p0, p1, p2, count, radius, shape, colorId, tangentOffsetDeg = 0, layer = 1 } = opts;
  const out: SlotDraft[] = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const mt = 1 - t;
    const x = mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0];
    const y = mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1];
    // Derivative for tangent angle
    const dx = 2 * mt * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]);
    const dy = (2 * mt * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1])) / CARD_ASPECT;
    const deg = (Math.atan2(dy, dx) * 180) / Math.PI + tangentOffsetDeg;
    const r = Array.isArray(radius) ? radius[0] + (radius[1] - radius[0]) * t : radius;
    const cid = Array.isArray(colorId) ? colorId[i % colorId.length] : colorId;
    out.push(single(x, y, r, shape, cid, deg, layer));
  }
  return out;
}

/**
 * Hexagonal / rectangular grid cluster centered at (cx, cy).
 */
export function gridCluster(opts: {
  cx: number;
  cy: number;
  rows: number[]; // number of columns per row
  spacingX: number;
  spacingY: number;
  radius: number;
  shape: ShapeType;
  colorId: string | string[];
  angleDeg?: number;
  layer?: number;
}): SlotDraft[] {
  const { cx, cy, rows, spacingX, spacingY, radius, shape, colorId, angleDeg = 0, layer = 1 } = opts;
  const out: SlotDraft[] = [];
  const totalRows = rows.length;
  let idx = 0;
  for (let r = 0; r < totalRows; r++) {
    const cols = rows[r];
    const y = cy + (r - (totalRows - 1) / 2) * spacingY;
    for (let c = 0; c < cols; c++) {
      const x = cx + (c - (cols - 1) / 2) * spacingX;
      const cid = Array.isArray(colorId) ? colorId[idx % colorId.length] : colorId;
      out.push(single(x, y, radius, shape, cid, angleDeg, layer));
      idx++;
    }
  }
  return out;
}

/**
 * Open arc of coils from startDeg to endDeg.
 */
export function arcChain(opts: {
  cx: number;
  cy: number;
  count: number;
  ringRadius: number;
  coilRadius: number;
  startDeg: number;
  endDeg: number;
  shape: ShapeType;
  colorId: string | string[];
  angleOffsetDeg?: number;
  layer?: number;
}): SlotDraft[] {
  const {
    cx,
    cy,
    count,
    ringRadius,
    coilRadius,
    startDeg,
    endDeg,
    shape,
    colorId,
    angleOffsetDeg = 0,
    layer = 1,
  } = opts;
  const out: SlotDraft[] = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const deg = startDeg + (endDeg - startDeg) * t;
    const rad = (deg * Math.PI) / 180;
    const x = cx + Math.cos(rad) * ringRadius;
    const y = cy + Math.sin(rad) * ringRadius * CARD_ASPECT;
    const cid = Array.isArray(colorId) ? colorId[i % colorId.length] : colorId;
    out.push(single(x, y, coilRadius, shape, cid, deg + angleOffsetDeg, layer));
  }
  return out;
}

export function buildCard(opts: {
  id: string;
  title: string;
  packId: PackId;
  packIndex: number;
  defaultCardstock?: CardstockId;
  slots: SlotDraft[];
}): CardDefinition {
  const numberedSlots: BlueprintSlot[] = opts.slots.map((s, idx) => ({
    ...s,
    id: `${opts.id}_s${idx + 1}`,
  }));

  const count = numberedSlots.length;
  const difficulty: Difficulty = count <= 14 ? "easy" : count <= 26 ? "medium" : "intricate";

  const paletteSet = new Set<string>();
  for (const s of numberedSlots) paletteSet.add(s.colorId);

  return {
    id: opts.id,
    title: opts.title,
    packId: opts.packId,
    packIndex: opts.packIndex,
    difficulty,
    defaultCardstock: opts.defaultCardstock ?? "cream_cotton",
    palette: Array.from(paletteSet),
    slots: numberedSlots,
  };
}

export interface ValidationIssue {
  cardId: string;
  slotId?: string;
  message: string;
}

/**
 * Build-time / runtime validator checking bounds, valid colors, legal radii, and unintended overlaps.
 */
export function validateCardDefinitions(cards: CardDefinition[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const seenIds = new Set<string>();

  for (const card of cards) {
    if (seenIds.has(card.id)) {
      issues.push({ cardId: card.id, message: `Duplicate card id ${card.id}` });
    }
    seenIds.add(card.id);

    if (card.slots.length < 8 || card.slots.length > 48) {
      issues.push({
        cardId: card.id,
        message: `Slot count ${card.slots.length} out of recommended 8..48 range`,
      });
    }

    for (let i = 0; i < card.slots.length; i++) {
      const s = card.slots[i];
      if (!COLOR_BY_ID[s.colorId]) {
        issues.push({ cardId: card.id, slotId: s.id, message: `Unknown colorId ${s.colorId}` });
      }
      if (s.radius < COIL_R_MIN || s.radius > COIL_R_MAX) {
        issues.push({ cardId: card.id, slotId: s.id, message: `Radius ${s.radius} out of bounds` });
      }
      if (s.x < 0.06 || s.x > 0.94 || s.y < 0.06 || s.y > 0.94) {
        issues.push({
          cardId: card.id,
          slotId: s.id,
          message: `Position (${s.x}, ${s.y}) too close to card edge`,
        });
      }
      for (let j = i + 1; j < card.slots.length; j++) {
        const other = card.slots[j];
        const d = cardDistance(s.x, s.y, other.x, other.y);
        const minAllowed = (s.radius + other.radius) * 0.42;
        if (d < minAllowed) {
          issues.push({
            cardId: card.id,
            slotId: `${s.id}/${other.id}`,
            message: `Severe overlap (${d.toFixed(3)} < ${minAllowed.toFixed(3)})`,
          });
        }
      }
    }
  }

  return issues;
}
