import { CARDSTOCK_BY_ID, getPaperColor, SHAPE_BY_TYPE } from "./colors";
import {
  defaultTightnessForShape,
  generateCoilPolylines,
  radiusToTurns,
  sampleShapeContour,
  sampleSScrollBlueprintCurve,
  transformPolylineToWorld,
  type CoilPolylines,
  type Vec2,
} from "./geometry";
import type {
  BlueprintSlot,
  CardDefinition,
  CardstockId,
  PlacedCoil,
  ShapeType,
  StripFinishId,
} from "./types";

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

const contourCache = new Map<ShapeType, Vec2[]>();

function getUnitContour(shape: ShapeType): Vec2[] {
  let c = contourCache.get(shape);
  if (!c) {
    c = sampleShapeContour(shape, 48);
    contourCache.set(shape, c);
  }
  return c;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace("#", "");
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Darken a hex color by ~30% for 2.5D vertical paper sidewall shading.
 */
function darkenHex(hex: string, factor = 0.3): string {
  const { r, g, b } = hexToRgb(hex);
  const scale = 1 - factor;
  return `rgb(${Math.round(r * scale)}, ${Math.round(g * scale)}, ${Math.round(b * scale)})`;
}

/**
 * Pass 1: Procedural cardstock grain (cached offscreen).
 * Warm base (#F6F1E7 for Cream Cotton), subtle monochrome noise, and ~300 faint
 * short cotton fibers (3-6% alpha) baked once onto an offscreen canvas.
 */
export function createCardstockCanvas(
  width: number,
  height: number,
  cardstockId: CardstockId,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const spec = CARDSTOCK_BY_ID[cardstockId] ?? CARDSTOCK_BY_ID.cream_cotton;

  // Base warm cardstock fill with gentle top-left (~315°) to bottom-right vignette
  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, spec.grainLight);
  grad.addColorStop(0.5, spec.baseHex);
  grad.addColorStop(1, spec.grainDark);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle monochrome paper tooth noise
  let seed = 1337 + cardstockId.length * 97;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  try {
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;
    // Fast deterministic LCG for subtle monochrome paper grain (+/- 4 luma)
    let nSeed = 424242 + cardstockId.length * 13;
    for (let i = 0; i < data.length; i += 4) {
      nSeed = (nSeed * 1664525 + 1013904223) >>> 0;
      const delta = ((nSeed >>> 24) / 255 - 0.5) * 8;
      data[i] = Math.max(0, Math.min(255, data[i] + delta));
      data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + delta));
      data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + delta));
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    // Ignore getImageData errors in restricted contexts
  }

  // ~300 faint short cotton fibers (3-6% alpha)
  const fiberCount = 300;
  for (let i = 0; i < fiberCount; i++) {
    const x = rand() * canvas.width;
    const y = rand() * canvas.height;
    const len = 3 + rand() * 8;
    const ang = rand() * Math.PI * 2;
    const alpha = 0.03 + rand() * 0.03; // 3-6% alpha
    const isLight = rand() > 0.5;
    ctx.strokeStyle = isLight
      ? `rgba(255, 255, 255, ${alpha.toFixed(3)})`
      : `rgba(42, 33, 27, ${alpha.toFixed(3)})`;
    ctx.lineWidth = Math.max(0.7, canvas.width * 0.0014);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Subtle embossed inner greeting-card frame line
  const pad = Math.round(Math.min(canvas.width, canvas.height) * 0.032);
  ctx.strokeStyle = hexToRgba(spec.borderHex, spec.isDark ? 0.45 : 0.65);
  ctx.lineWidth = Math.max(1, canvas.width * 0.0022);
  ctx.strokeRect(pad, pad, canvas.width - pad * 2, canvas.height - pad * 2);

  return canvas;
}

function traceContour(ctx: CanvasRenderingContext2D, pts: Vec2[], rPx: number) {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x * rPx, pts[0].y * rPx);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x * rPx, pts[i].y * rPx);
  }
  ctx.closePath();
}

function strokeWorldPolyline(
  ctx: CanvasRenderingContext2D,
  pts: Vec2[],
  dx: number,
  dy: number,
  closed = false,
) {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x + dx, pts[0].y + dy);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x + dx, pts[i].y + dy);
  }
  if (closed) ctx.closePath();
  ctx.stroke();
}

/**
 * Draw a color-coded blueprint underprinting slot on the cardstock.
 */
let cachedSScrollBlueprintCurve: Vec2[] | null = null;

function getUnitSScrollCurve(): Vec2[] {
  if (!cachedSScrollBlueprintCurve) {
    cachedSScrollBlueprintCurve = sampleSScrollBlueprintCurve();
  }
  return cachedSScrollBlueprintCurve;
}

export function drawBlueprintSlot(
  ctx: CanvasRenderingContext2D,
  slot: BlueprintSlot,
  cardW: number,
  cardH: number,
  opts: {
    highlighted?: boolean;
    cardstockIsDark?: boolean;
    pulsePhase?: number;
  } = {},
) {
  const color = getPaperColor(slot.colorId);
  const cx = slot.x * cardW;
  const cy = slot.y * cardH;
  const rPx = slot.radius * cardW;
  const rad = (slot.angle * Math.PI) / 180;
  const pts = getUnitContour(slot.shape);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rad);

  if (slot.shape === "s_scroll") {
    // Render the actual S-Scroll double-curl curve on the card blueprint so it is unmistakably an S-shape
    const curve = getUnitSScrollCurve();
    const fillAlpha = opts.highlighted ? 0.22 : opts.cardstockIsDark ? 0.18 : 0.13;
    traceContour(ctx, pts, rPx);
    ctx.fillStyle = hexToRgba(color.hex, fillAlpha);
    ctx.fill();

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = hexToRgba(
      opts.cardstockIsDark ? color.highlightHex : color.edgeHex,
      opts.highlighted ? 0.95 : 0.72,
    );
    ctx.lineWidth = opts.highlighted ? Math.max(2.1, rPx * 0.1) : Math.max(1.5, rPx * 0.075);
    ctx.beginPath();
    for (let i = 0; i < curve.length; i++) {
      const px = curve[i].x * rPx;
      const py = curve[i].y * rPx;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    if (opts.highlighted) {
      const pulse = opts.pulsePhase ?? 0.5;
      ctx.strokeStyle = hexToRgba(color.hex, 0.35 + 0.3 * Math.sin(pulse * Math.PI * 2));
      ctx.lineWidth = Math.max(2, rPx * 0.09);
      traceContour(ctx, pts, rPx * (1.1 + 0.06 * Math.sin(pulse * Math.PI * 2)));
      ctx.stroke();
    }

    ctx.restore();
    return;
  }

  traceContour(ctx, pts, rPx);

  const fillAlpha = opts.highlighted ? 0.34 : opts.cardstockIsDark ? 0.3 : 0.23;
  ctx.fillStyle = hexToRgba(color.hex, fillAlpha);
  ctx.fill();

  ctx.setLineDash([Math.max(3, rPx * 0.16), Math.max(2.5, rPx * 0.11)]);
  ctx.lineWidth = opts.highlighted ? Math.max(2, rPx * 0.085) : Math.max(1.3, rPx * 0.055);
  ctx.strokeStyle = hexToRgba(
    opts.cardstockIsDark ? color.highlightHex : color.edgeHex,
    opts.highlighted ? 0.92 : 0.65,
  );
  ctx.stroke();
  ctx.setLineDash([]);

  // Orientation micro-indicator for asymmetric shapes (fold = 1)
  const meta = SHAPE_BY_TYPE[slot.shape];
  if (meta.symmetryFold === 1) {
    ctx.fillStyle = hexToRgba(
      opts.cardstockIsDark ? color.highlightHex : color.edgeHex,
      opts.highlighted ? 0.85 : 0.5,
    );
    ctx.beginPath();
    if (slot.shape === "heart") {
      ctx.arc(0, rPx * 0.72, Math.max(1.8, rPx * 0.08), 0, Math.PI * 2);
    } else {
      ctx.arc(rPx * 0.82, 0, Math.max(1.8, rPx * 0.08), 0, Math.PI * 2);
    }
    ctx.fill();
  }

  if (opts.highlighted) {
    const pulse = opts.pulsePhase ?? 0.5;
    ctx.strokeStyle = hexToRgba(color.hex, 0.35 + 0.3 * Math.sin(pulse * Math.PI * 2));
    ctx.lineWidth = Math.max(2, rPx * 0.09);
    traceContour(ctx, pts, rPx * (1.1 + 0.06 * Math.sin(pulse * Math.PI * 2)));
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Shared metrics for the extended rotation handle on selected unpinned coils.
 * Keeps the rotate knob well away from the coil body so dragging never rotates accidentally.
 */
export function getRotateHandleMetrics(rPx: number, pxScale = 1) {
  const innerRingR = Math.max(rPx * 1.24, 16 * pxScale);
  const handleDist = Math.max(rPx * 1.95 + 26 * pxScale, 56 * pxScale);
  const knobR = Math.max(9.5, 11 * pxScale);
  return { innerRingR, handleDist, knobR };
}

/**
 * 5-Pass World-Space 2.5D Paper-Quilled Coil Renderer (lit from top-left ~315°):
 * - Rotates all spiral & rim points into world space BEFORE applying (dx, dy) offsets
 *   so shadows and sidewalls never spin with the piece!
 * - Pass 2 (Cast Shadow): Full spiral + rim at (+3.2, +4.2)px placed or (+9, +12)px lifted,
 *   rgba(38,28,18,0.18) (0.12 lifted), shadowBlur 4px (14px lifted).
 * - Pass 3 (Paper Sidewall): 2 micro-steps at (+1.5, +1.9)px and (+0.8, +1.0)px darkened ~30%.
 * - Pass 4 (Top Edge): (0, 0) in true strip color (~2px scaled, round cap/join; diagonal CanvasGradient for metallic finishes).
 * - Pass 5 (Rim Highlight): (-0.4, -0.5)px with lineWidth * 0.42 in rgba(255,255,255,0.34).
 */
export function drawQuilledCoil(
  ctx: CanvasRenderingContext2D,
  coil: {
    x: number;
    y: number;
    radius: number;
    angle: number;
    shape: ShapeType;
    colorId: string;
    finish?: StripFinishId;
    turns?: number;
    tightness?: number;
  },
  cardW: number,
  cardH: number,
  opts: {
    lifted?: boolean;
    selected?: boolean;
    alignGlow?: number; // 0..1
    flashAlpha?: number; // 0..1 lock-in flash
    scale?: number;
    cardstockBaseHex?: string;
    overridePolylines?: CoilPolylines;
    pxScale?: number; // pixel scale relative to 360px reference card width
  } = {},
) {
  const color = getPaperColor(coil.colorId);
  const meta = SHAPE_BY_TYPE[coil.shape];
  const cx = coil.x * cardW;
  const cy = coil.y * cardH;
  const scale = opts.scale ?? 1;
  const rPx = coil.radius * cardW * scale;
  const finish: StripFinishId = coil.finish ?? "matte";
  const turns = coil.turns ?? radiusToTurns(coil.radius);
  const tightness = coil.tightness ?? defaultTightnessForShape(coil.shape);

  // Reference scale so 1px offsets stay crisp across 360px mobile, 2x DPR, and 1200px PNG export
  const pxScale = opts.pxScale ?? Math.max(0.65, cardW / 360);
  const lineWidth = Math.max(1.35, 2.0 * pxScale);

  // Generate or use live-morphed local polylines, then transform into WORLD SPACE first!
  const localPolys =
    opts.overridePolylines ?? generateCoilPolylines(coil.shape, rPx, turns, tightness);

  const worldSpiral = transformPolylineToWorld(localPolys.spiral, cx, cy, coil.angle);
  const worldRim = localPolys.hasRim
    ? transformPolylineToWorld(localPolys.rim, cx, cy, coil.angle)
    : null;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Subtle glowing alignment cue when approaching a matching slot's pose
  if (opts.alignGlow && opts.alignGlow > 0.15) {
    ctx.save();
    ctx.shadowColor = "#F59E0B";
    ctx.shadowBlur = rPx * 0.45 * opts.alignGlow;
    ctx.strokeStyle = hexToRgba("#F59E0B", 0.55 * opts.alignGlow);
    ctx.lineWidth = Math.max(2, lineWidth * 1.6);
    if (worldRim) {
      strokeWorldPolyline(ctx, worldRim, 0, 0, true);
    } else {
      strokeWorldPolyline(ctx, worldSpiral, 0, 0, false);
    }
    ctx.restore();
  }

  // PASS 2: Full-Spiral Cast Shadow in World Space (2× taller vertical paper strips)
  const shDx = (opts.lifted ? 12.5 : 6.4) * pxScale;
  const shDy = (opts.lifted ? 16.5 : 8.4) * pxScale;
  const shAlpha = opts.lifted ? 0.13 : 0.2;
  const shBlur = (opts.lifted ? 16 : 6.5) * pxScale;

  ctx.save();
  ctx.strokeStyle = `rgba(38, 28, 18, ${shAlpha})`;
  ctx.lineWidth = lineWidth * 1.15;
  ctx.shadowColor = `rgba(38, 28, 18, ${shAlpha})`;
  ctx.shadowBlur = shBlur;
  strokeWorldPolyline(ctx, worldSpiral, shDx, shDy, false);
  if (worldRim) {
    ctx.lineWidth = lineWidth * 1.25;
    strokeWorldPolyline(ctx, worldRim, shDx, shDy, true);
  }
  ctx.restore();

  // PASS 3: Tall Paper Sidewall — 4 world-space micro-steps (2× vertical height) shaded deeper at base
  const sidewallDeep = darkenHex(color.hex, 0.36);
  const sidewallMid = darkenHex(color.hex, 0.28);
  ctx.save();
  const sidewallSteps = [
    [3.0 * pxScale, 3.8 * pxScale, sidewallDeep],
    [2.25 * pxScale, 2.85 * pxScale, sidewallDeep],
    [1.5 * pxScale, 1.9 * pxScale, sidewallMid],
    [0.75 * pxScale, 0.95 * pxScale, sidewallMid],
  ] as const;
  for (const [sdx, sdy, stepColor] of sidewallSteps) {
    ctx.strokeStyle = stepColor;
    ctx.lineWidth = lineWidth * 1.08;
    strokeWorldPolyline(ctx, worldSpiral, sdx, sdy, false);
    if (worldRim) {
      ctx.lineWidth = lineWidth * 1.18;
      strokeWorldPolyline(ctx, worldRim, sdx, sdy, true);
    }
  }
  ctx.restore();

  // PASS 4: Top Edge at (0, 0) in true strip color (diagonal CanvasGradient for specialty finishes)
  ctx.save();
  let topStroke: string | CanvasGradient = color.hex;
  if (finish === "gold_edge") {
    const grad = ctx.createLinearGradient(cx - rPx, cy - rPx, cx + rPx, cy + rPx);
    grad.addColorStop(0, "#FCE7A2");
    grad.addColorStop(0.35, color.hex);
    grad.addColorStop(0.65, "#E6B84C");
    grad.addColorStop(1, color.edgeHex);
    topStroke = grad;
  } else if (finish === "pearlescent") {
    const grad = ctx.createLinearGradient(cx - rPx, cy - rPx, cx + rPx, cy + rPx);
    grad.addColorStop(0, "#FFFDF9");
    grad.addColorStop(0.35, color.highlightHex);
    grad.addColorStop(0.7, color.hex);
    grad.addColorStop(1, color.highlightHex);
    topStroke = grad;
  } else if (finish === "two_tone") {
    const grad = ctx.createLinearGradient(cx - rPx, cy - rPx, cx + rPx, cy + rPx);
    grad.addColorStop(0, color.highlightHex);
    grad.addColorStop(0.55, color.hex);
    grad.addColorStop(1, color.edgeHex);
    topStroke = grad;
  }

  ctx.strokeStyle = topStroke;
  ctx.lineWidth = lineWidth;
  strokeWorldPolyline(ctx, worldSpiral, 0, 0, false);
  if (worldRim) {
    ctx.lineWidth = lineWidth * 1.12;
    strokeWorldPolyline(ctx, worldRim, 0, 0, true);
  }
  ctx.restore();

  // PASS 5: Top-Left Rim Highlight in World Space at (-0.4, -0.5)px with lineWidth * 0.42
  ctx.save();
  ctx.strokeStyle =
    finish === "gold_edge"
      ? "rgba(255, 240, 178, 0.58)"
      : "rgba(255, 255, 255, 0.34)";
  ctx.lineWidth = Math.max(0.65, lineWidth * 0.42);
  const rimDx = -0.4 * pxScale;
  const rimDy = -0.5 * pxScale;
  strokeWorldPolyline(ctx, worldSpiral, rimDx, rimDy, false);
  if (worldRim) {
    strokeWorldPolyline(ctx, worldRim, rimDx, rimDy, true);
  }
  ctx.restore();

  // Lock-in flash highlight
  if (opts.flashAlpha && opts.flashAlpha > 0.01) {
    ctx.save();
    ctx.strokeStyle = hexToRgba("#FFF7D6", opts.flashAlpha * 0.92);
    ctx.lineWidth = Math.max(2.2, lineWidth * 1.5);
    if (worldRim) {
      strokeWorldPolyline(ctx, worldRim, 0, 0, true);
    } else {
      strokeWorldPolyline(ctx, worldSpiral, 0, 0, false);
    }
    ctx.restore();
  }

  // Selection halo + extended rotation handle stem (extends away from coil so dragging never rotates accidentally)
  if (opts.selected) {
    const { innerRingR, handleDist, knobR } = getRotateHandleMetrics(rPx, pxScale);
    const rad = (coil.angle * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);
    const sx = cosA * innerRingR;
    const sy = sinA * innerRingR;
    const kx = cosA * handleDist;
    const ky = sinA * handleDist;

    ctx.save();
    ctx.translate(cx, cy);

    // Subtle selection halo around the coil
    ctx.strokeStyle = "rgba(180, 83, 9, 0.45)";
    ctx.lineWidth = Math.max(1.4, 1.7 * pxScale);
    ctx.setLineDash([4 * pxScale, 4 * pxScale]);
    ctx.beginPath();
    ctx.arc(0, 0, innerRingR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Connecting stem extending away from the coil to the rotate knob
    ctx.strokeStyle = "rgba(180, 83, 9, 0.85)";
    ctx.lineWidth = Math.max(2, 2.2 * pxScale);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(kx, ky);
    ctx.stroke();

    // Extended circular rotate handle knob with subtle shadow & rotate arc icon
    ctx.save();
    ctx.shadowColor = "rgba(42, 33, 27, 0.25)";
    ctx.shadowBlur = 6 * pxScale;
    ctx.shadowOffsetY = 2 * pxScale;
    ctx.fillStyle = "#B45309";
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = Math.max(2, 2.2 * pxScale);
    ctx.beginPath();
    ctx.arc(kx, ky, knobR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Crisp clockwise rotate icon (240° arc + filled triangular arrowhead aligned along tangent)
    const iconR = knobR * 0.52;
    const startAng = -Math.PI * 0.85;
    const endAng = Math.PI * 0.45;
    ctx.strokeStyle = "#FFFBEB";
    ctx.lineWidth = Math.max(1.5, 1.75 * pxScale);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(kx, ky, iconR, startAng, endAng);
    ctx.stroke();

    // Filled triangular arrowhead at endAng pointing cleanly along clockwise tangent (-sin, cos)
    const tipDist = 2.6 * pxScale;
    const baseBack = 1.6 * pxScale;
    const wing = 2.6 * pxScale;
    const ax = kx + Math.cos(endAng) * iconR;
    const ay = ky + Math.sin(endAng) * iconR;
    const tx = -Math.sin(endAng);
    const ty = Math.cos(endAng);
    const nx = Math.cos(endAng);
    const ny = Math.sin(endAng);
    ctx.fillStyle = "#FFFBEB";
    ctx.beginPath();
    ctx.moveTo(ax + tx * tipDist, ay + ty * tipDist);
    ctx.lineTo(ax - tx * baseBack + nx * wing, ay - ty * baseBack + ny * wing);
    ctx.lineTo(ax - tx * baseBack - nx * wing, ay - ty * baseBack - ny * wing);
    ctx.closePath();
    ctx.fill();

    if (meta.symmetryFold === 2) {
      ctx.fillStyle = "rgba(180, 83, 9, 0.4)";
      ctx.beginPath();
      ctx.arc(-cosA * innerRingR, -sinA * innerRingR, 3.5 * pxScale, 0, Math.PI * 2);
      ctx.fill();
    }

    // Visual Resize Handle on the opposite side (angle + 180°) with double-headed radial arrow
    const rsx = -cosA * innerRingR;
    const rsy = -sinA * innerRingR;
    const rkx = -cosA * handleDist;
    const rky = -sinA * handleDist;

    ctx.strokeStyle = "rgba(15, 118, 110, 0.85)";
    ctx.lineWidth = Math.max(2, 2.2 * pxScale);
    ctx.beginPath();
    ctx.moveTo(rsx, rsy);
    ctx.lineTo(rkx, rky);
    ctx.stroke();

    ctx.save();
    ctx.shadowColor = "rgba(42, 33, 27, 0.25)";
    ctx.shadowBlur = 6 * pxScale;
    ctx.shadowOffsetY = 2 * pxScale;
    ctx.fillStyle = "#0F766E";
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = Math.max(2, 2.2 * pxScale);
    ctx.beginPath();
    ctx.arc(rkx, rky, knobR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Crisp radial double-arrow icon (↔) inside the resize knob
    ctx.save();
    ctx.translate(rkx, rky);
    ctx.rotate(rad);
    const halfSpan = knobR * 0.48;
    const arrowW = 2.6 * pxScale;
    const arrowL = 3.0 * pxScale;
    ctx.strokeStyle = "#F0FDFA";
    ctx.fillStyle = "#F0FDFA";
    ctx.lineWidth = Math.max(1.5, 1.75 * pxScale);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-halfSpan + arrowL * 0.5, 0);
    ctx.lineTo(halfSpan - arrowL * 0.5, 0);
    ctx.stroke();

    // Left arrowhead
    ctx.beginPath();
    ctx.moveTo(-halfSpan - 0.6 * pxScale, 0);
    ctx.lineTo(-halfSpan + arrowL, -arrowW);
    ctx.lineTo(-halfSpan + arrowL, arrowW);
    ctx.closePath();
    ctx.fill();

    // Right arrowhead
    ctx.beginPath();
    ctx.moveTo(halfSpan + 0.6 * pxScale, 0);
    ctx.lineTo(halfSpan - arrowL, -arrowW);
    ctx.lineTo(halfSpan - arrowL, arrowW);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  ctx.restore();
}

/**
 * Draw a tangent paper strip feeding into the outer coil point while winding.
 */
export function drawTangentPaperStrip(
  ctx: CanvasRenderingContext2D,
  outerPt: Vec2,
  tangentAngleRad: number,
  stripLenPx: number,
  colorId: string,
  pxScale = 1,
) {
  const color = getPaperColor(colorId);
  const endX = outerPt.x + Math.cos(tangentAngleRad) * stripLenPx;
  const endY = outerPt.y + Math.sin(tangentAngleRad) * stripLenPx;
  const lw = Math.max(1.8, 2.2 * pxScale);

  ctx.save();
  ctx.lineCap = "round";

  // Cast shadow
  ctx.strokeStyle = "rgba(38, 28, 18, 0.16)";
  ctx.lineWidth = lw * 1.2;
  ctx.beginPath();
  ctx.moveTo(outerPt.x + 2.5 * pxScale, outerPt.y + 3.2 * pxScale);
  ctx.lineTo(endX + 2.5 * pxScale, endY + 3.2 * pxScale);
  ctx.stroke();

  // Sidewall
  ctx.strokeStyle = darkenHex(color.hex, 0.3);
  ctx.lineWidth = lw * 1.05;
  ctx.beginPath();
  ctx.moveTo(outerPt.x + 1.0 * pxScale, outerPt.y + 1.2 * pxScale);
  ctx.lineTo(endX + 1.0 * pxScale, endY + 1.2 * pxScale);
  ctx.stroke();

  // Top edge
  ctx.strokeStyle = color.hex;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(outerPt.x, outerPt.y);
  ctx.lineTo(endX, endY);
  ctx.stroke();

  // Rim highlight
  ctx.strokeStyle = "rgba(255, 255, 255, 0.34)";
  ctx.lineWidth = lw * 0.42;
  ctx.beginPath();
  ctx.moveTo(outerPt.x - 0.4 * pxScale, outerPt.y - 0.5 * pxScale);
  ctx.lineTo(endX - 0.4 * pxScale, endY - 0.5 * pxScale);
  ctx.stroke();

  ctx.restore();
}

/**
 * Clean 1200x1600 PNG Export: composites cardstock texture and locked/freeform coils
 * with zero UI chrome or blueprint underprinting.
 */
export function exportCardToPngDataUrl(opts: {
  coils: PlacedCoil[];
  cardstockId: CardstockId;
  finish: StripFinishId;
  title?: string;
}): string {
  const W = 1200;
  const H = 1600;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const bg = createCardstockCanvas(W, H, opts.cardstockId);
  ctx.drawImage(bg, 0, 0);

  const spec = CARDSTOCK_BY_ID[opts.cardstockId] ?? CARDSTOCK_BY_ID.cream_cotton;
  const sorted = [...opts.coils].sort((a, b) => (a.lockedAt ?? 0) - (b.lockedAt ?? 0));
  for (const coil of sorted) {
    drawQuilledCoil(
      ctx,
      { ...coil, finish: coil.finish ?? opts.finish },
      W,
      H,
      { cardstockBaseHex: spec.baseHex },
    );
  }

  return canvas.toDataURL("image/png");
}

/**
 * Render a miniature preview canvas for the Card Library / Gallery thumbnails.
 */
export function renderCardThumbnail(
  canvas: HTMLCanvasElement,
  card: CardDefinition,
  opts: {
    completed?: boolean;
    placedCoils?: PlacedCoil[];
    cardstockId?: CardstockId;
    finish?: StripFinishId;
  } = {},
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  const stockId = opts.cardstockId ?? card.defaultCardstock;
  const spec = CARDSTOCK_BY_ID[stockId] ?? CARDSTOCK_BY_ID.cream_cotton;

  const bg = createCardstockCanvas(W, H, stockId);
  ctx.drawImage(bg, 0, 0);

  if (opts.completed || (opts.placedCoils && opts.placedCoils.length > 0)) {
    const coils: PlacedCoil[] =
      opts.placedCoils && opts.placedCoils.length > 0
        ? opts.placedCoils
        : card.slots.map((s) => ({
            id: s.id,
            slotId: s.id,
            x: s.x,
            y: s.y,
            radius: s.radius,
            angle: s.angle,
            shape: s.shape,
            colorId: s.colorId,
            finish: opts.finish ?? "matte",
            locked: true,
          }));
    const filledSet = new Set(coils.filter((c) => c.slotId).map((c) => c.slotId));
    for (const slot of card.slots) {
      if (!filledSet.has(slot.id)) {
        drawBlueprintSlot(ctx, slot, W, H, { cardstockIsDark: spec.isDark });
      }
    }
    for (const coil of coils) {
      drawQuilledCoil(
        ctx,
        { ...coil, finish: coil.finish ?? opts.finish ?? "matte" },
        W,
        H,
        { cardstockBaseHex: spec.baseHex },
      );
    }
  } else {
    for (const slot of card.slots) {
      drawBlueprintSlot(ctx, slot, W, H, { cardstockIsDark: spec.isDark });
    }
  }
}

export function spawnBurstParticles(
  xPx: number,
  yPx: number,
  colorHex: string,
  count = 14,
): Particle[] {
  const out: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
    const speed = 1.6 + Math.random() * 3.4;
    out.push({
      x: xPx,
      y: yPx,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.8,
      size: 2.5 + Math.random() * 3.5,
      color: i % 3 === 0 ? "#FDE68A" : colorHex,
      alpha: 1,
      life: 0,
      maxLife: 24 + Math.random() * 14,
    });
  }
  return out;
}
