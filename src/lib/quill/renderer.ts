import { CARDSTOCK_BY_ID, getPaperColor, SHAPE_BY_TYPE } from "./colors";
import { sampleInnerSpiral, sampleShapeContour, type Vec2 } from "./geometry";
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

// Cache sampled contours & spirals in unit space for 60fps performance
const contourCache = new Map<ShapeType, Vec2[]>();
const spiralCache = new Map<string, Vec2[]>();

function getUnitContour(shape: ShapeType): Vec2[] {
  let c = contourCache.get(shape);
  if (!c) {
    c = sampleShapeContour(shape, 52);
    contourCache.set(shape, c);
  }
  return c;
}

function getUnitSpiral(shape: ShapeType, turns: number): Vec2[] {
  const key = `${shape}_${turns.toFixed(1)}`;
  let s = spiralCache.get(key);
  if (!s) {
    s = sampleInnerSpiral(shape, turns, 24);
    spiralCache.set(key, s);
  }
  return s;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Procedural 300gsm cotton cardstock grain texture rendered onto an offscreen canvas.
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

  // Base warm cardstock fill with gentle top-left to bottom-right paper vignette
  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, spec.grainLight);
  grad.addColorStop(0.5, spec.baseHex);
  grad.addColorStop(1, spec.grainDark);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Deterministic pseudo-random cotton fiber flecks & deckled grain
  let seed = 1337 + cardstockId.length * 97;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const fiberCount = Math.min(4500, Math.round((canvas.width * canvas.height) / 140));
  for (let i = 0; i < fiberCount; i++) {
    const x = rand() * canvas.width;
    const y = rand() * canvas.height;
    const len = 1.5 + rand() * 5.5;
    const ang = rand() * Math.PI * 2;
    const isLight = rand() > 0.5;
    ctx.strokeStyle = isLight
      ? hexToRgba(spec.grainLight, 0.22)
      : hexToRgba(spec.grainDark, 0.22);
    ctx.lineWidth = 0.7;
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

/**
 * Draw a color-coded blueprint underprinting slot on the cardstock.
 */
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

  traceContour(ctx, pts, rPx);

  // Soft tinted underprinting (~24-30% alpha fill)
  const fillAlpha = opts.highlighted ? 0.36 : opts.cardstockIsDark ? 0.32 : 0.24;
  ctx.fillStyle = hexToRgba(color.hex, fillAlpha);
  ctx.fill();

  // ~60% alpha colored dashed outline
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

  // Highlight pulse ring when player tapped this slot or on first-run onboarding cue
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
 * Multi-pass 2.5D paper-quilled coil renderer:
 * 1. Directional down-right cast-shadow pass
 * 2. Translucent inner paper cavity backdrop (so locked coils naturally cover blueprint guides)
 * 3. Vertical extruded paper sidewall pass
 * 4. Parametric Archimedean spiral paper strip strokes
 * 5. Outer glued paper wall + top-left specular rim highlight & finish effects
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
  } = {},
) {
  const color = getPaperColor(coil.colorId);
  const meta = SHAPE_BY_TYPE[coil.shape];
  const cx = coil.x * cardW;
  const cy = coil.y * cardH;
  const scale = opts.scale ?? 1;
  const rPx = coil.radius * cardW * scale;
  const rad = (coil.angle * Math.PI) / 180;
  const finish: StripFinishId = coil.finish ?? "matte";

  const pts = getUnitContour(coil.shape);
  const turns = coil.shape === "tight_coil" ? 6.2 : coil.shape === "s_scroll" ? 3 : 4.2;
  const spiralPts = getUnitSpiral(coil.shape, turns);

  const shadowOffsetX = (opts.lifted ? 0.17 : 0.095) * rPx;
  const shadowOffsetY = (opts.lifted ? 0.21 : 0.115) * rPx;
  const wallDepth = Math.max(1.8, rPx * 0.09);
  const stripWidth = Math.max(1.25, rPx * (coil.shape === "tight_coil" ? 0.088 : 0.072));

  ctx.save();
  ctx.translate(cx, cy);

  // Subtle glowing alignment cue when approaching a matching slot's pose
  if (opts.alignGlow && opts.alignGlow > 0.15) {
    ctx.save();
    ctx.rotate(rad);
    ctx.shadowColor = "#F59E0B";
    ctx.shadowBlur = rPx * 0.45 * opts.alignGlow;
    ctx.strokeStyle = hexToRgba("#F59E0B", 0.55 * opts.alignGlow);
    ctx.lineWidth = Math.max(2, rPx * 0.1);
    traceContour(ctx, pts, rPx * 1.06);
    ctx.stroke();
    ctx.restore();
  }

  // PASS 1: Directional down-right cast shadow
  ctx.save();
  ctx.translate(shadowOffsetX, shadowOffsetY);
  ctx.rotate(rad);
  if (coil.shape === "s_scroll") {
    ctx.strokeStyle = "rgba(28, 22, 18, 0.24)";
    ctx.lineWidth = stripWidth * 1.7;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(spiralPts[0].x * rPx, spiralPts[0].y * rPx);
    for (let i = 1; i < spiralPts.length; i++) {
      ctx.lineTo(spiralPts[i].x * rPx, spiralPts[i].y * rPx);
    }
    ctx.stroke();
  } else {
    traceContour(ctx, pts, rPx * 1.01);
    ctx.fillStyle = opts.lifted ? "rgba(26, 20, 16, 0.24)" : "rgba(26, 20, 16, 0.2)";
    ctx.fill();
  }
  ctx.restore();

  // PASS 2: Opaque interior paper pocket backing (masks blueprint underprinting naturally)
  if (coil.shape !== "s_scroll") {
    ctx.save();
    ctx.rotate(rad);
    traceContour(ctx, pts, rPx);
    const cavityGrad = ctx.createRadialGradient(-rPx * 0.25, -rPx * 0.25, rPx * 0.08, 0, 0, rPx * 1.2);
    if (coil.shape === "tight_coil") {
      cavityGrad.addColorStop(0, color.highlightHex);
      cavityGrad.addColorStop(1, color.hex);
    } else if (finish === "two_tone") {
      cavityGrad.addColorStop(0, hexToRgba(color.highlightHex, 0.92));
      cavityGrad.addColorStop(0.55, hexToRgba(color.hex, 0.45));
      cavityGrad.addColorStop(1, opts.cardstockBaseHex ?? "#F8F3E8");
    } else {
      cavityGrad.addColorStop(0, opts.cardstockBaseHex ?? "#F8F3E8");
      cavityGrad.addColorStop(0.8, hexToRgba(color.hex, 0.22));
      cavityGrad.addColorStop(1, hexToRgba(color.shadowHex, 0.35));
    }
    ctx.fillStyle = cavityGrad;
    ctx.fill();
    ctx.restore();
  }

  // PASS 3: Vertical extruded paper sidewall (down-right offset in darker edge shade)
  ctx.save();
  ctx.translate(wallDepth * 0.55, wallDepth * 0.72);
  ctx.rotate(rad);
  ctx.strokeStyle = color.shadowHex;
  ctx.lineWidth = stripWidth * 1.15;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(spiralPts[0].x * rPx, spiralPts[0].y * rPx);
  for (let i = 1; i < spiralPts.length; i++) {
    ctx.lineTo(spiralPts[i].x * rPx, spiralPts[i].y * rPx);
  }
  ctx.stroke();

  if (coil.shape !== "s_scroll") {
    traceContour(ctx, pts, rPx);
    ctx.lineWidth = stripWidth * 1.3;
    ctx.stroke();
  }
  ctx.restore();

  // PASS 4: Top paper strip edge (Archimedean spiral strokes)
  ctx.save();
  ctx.rotate(rad);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (finish === "two_tone") {
    const grad = ctx.createRadialGradient(0, 0, rPx * 0.1, 0, 0, rPx);
    grad.addColorStop(0, color.highlightHex);
    grad.addColorStop(0.6, color.hex);
    grad.addColorStop(1, color.edgeHex);
    ctx.strokeStyle = grad;
  } else {
    ctx.strokeStyle = color.hex;
  }
  ctx.lineWidth = stripWidth;
  ctx.beginPath();
  ctx.moveTo(spiralPts[0].x * rPx, spiralPts[0].y * rPx);
  for (let i = 1; i < spiralPts.length; i++) {
    ctx.lineTo(spiralPts[i].x * rPx, spiralPts[i].y * rPx);
  }
  ctx.stroke();

  // Outer pinched paper wall
  if (coil.shape !== "s_scroll") {
    traceContour(ctx, pts, rPx);
    ctx.strokeStyle = color.edgeHex;
    ctx.lineWidth = stripWidth * 1.18;
    ctx.stroke();
  }

  // PASS 5: Top-left rim highlight on paper edges + specialty finishes
  ctx.save();
  ctx.translate(-wallDepth * 0.25, -wallDepth * 0.25);
  ctx.strokeStyle =
    finish === "gold_edge"
      ? "rgba(246, 214, 118, 0.9)"
      : finish === "pearlescent"
        ? "rgba(255, 250, 245, 0.78)"
        : hexToRgba(color.highlightHex, 0.58);
  ctx.lineWidth = Math.max(0.8, stripWidth * (finish === "gold_edge" ? 0.55 : 0.4));
  if (coil.shape !== "s_scroll") {
    traceContour(ctx, pts, rPx);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(spiralPts[0].x * rPx, spiralPts[0].y * rPx);
    for (let i = 1; i < spiralPts.length; i++) {
      ctx.lineTo(spiralPts[i].x * rPx, spiralPts[i].y * rPx);
    }
    ctx.stroke();
  }

  // Pearlescent sheen band
  if (finish === "pearlescent" && coil.shape !== "s_scroll") {
    traceContour(ctx, pts, rPx * 0.96);
    const pearl = ctx.createLinearGradient(-rPx, -rPx, rPx, rPx);
    pearl.addColorStop(0, "rgba(255, 255, 255, 0.26)");
    pearl.addColorStop(0.5, "rgba(230, 244, 255, 0.08)");
    pearl.addColorStop(1, "rgba(255, 232, 248, 0.2)");
    ctx.fillStyle = pearl;
    ctx.fill();
  }
  ctx.restore();

  // Lock-in flash highlight
  if (opts.flashAlpha && opts.flashAlpha > 0.01) {
    ctx.strokeStyle = hexToRgba("#FFF7D6", opts.flashAlpha * 0.95);
    ctx.lineWidth = Math.max(2.5, rPx * 0.14);
    traceContour(ctx, pts, rPx * (1 + (1 - opts.flashAlpha) * 0.16));
    ctx.stroke();
  }

  ctx.restore();

  // Selection circular rotation ring & handle (drawn in screen space around unpinned coil)
  if (opts.selected) {
    const ringR = Math.max(rPx * 1.48, 30);
    ctx.save();
    ctx.strokeStyle = "rgba(180, 83, 9, 0.72)";
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Rotation knob at current angle
    const kx = Math.cos(rad) * ringR;
    const ky = Math.sin(rad) * ringR;
    ctx.fillStyle = "#B45309";
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(kx, ky, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Small symmetry hint dot on opposite side if fold === 2
    if (meta.symmetryFold === 2) {
      ctx.fillStyle = "rgba(180, 83, 9, 0.45)";
      ctx.beginPath();
      ctx.arc(-kx, -ky, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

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
