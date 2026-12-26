import type {
  CardPackMeta,
  CardstockId,
  CardstockSpec,
  PaperColor,
  ShapeMeta,
  ShapeType,
  StripFinishSpec,
  ToleranceMode,
} from "./types";

export const PAPER_COLORS: PaperColor[] = [
  { id: "crimson", name: "Crimson Rose", hex: "#C83E4D", edgeHex: "#9A2835", highlightHex: "#EA7A86", shadowHex: "#7A1E28" },
  { id: "coral", name: "Warm Coral", hex: "#E86A58", edgeHex: "#BD4B3B", highlightHex: "#F79B8E", shadowHex: "#943628" },
  { id: "blush", name: "Petal Blush", hex: "#F0A6B8", edgeHex: "#C97D90", highlightHex: "#FAD0DA", shadowHex: "#A45B6D" },
  { id: "terracotta", name: "Terracotta", hex: "#C96541", edgeHex: "#9A4729", highlightHex: "#E39578", shadowHex: "#7A341C" },
  { id: "marigold", name: "Marigold", hex: "#E99B2D", edgeHex: "#BC7614", highlightHex: "#F8C36E", shadowHex: "#8F570B" },
  { id: "sunflower", name: "Sunflower", hex: "#F2C641", edgeHex: "#C69D1F", highlightHex: "#FAE088", shadowHex: "#9B7811" },
  { id: "butter", name: "Buttercream", hex: "#F5E2A3", edgeHex: "#CBB570", highlightHex: "#FCF1CD", shadowHex: "#A38E4C" },
  { id: "ivory", name: "Cotton Ivory", hex: "#F7F2E7", edgeHex: "#CEC5B3", highlightHex: "#FFFFFF", shadowHex: "#A89E8B" },
  { id: "sage", name: "Sage Leaf", hex: "#7FA47B", edgeHex: "#5B7E57", highlightHex: "#A9C8A6", shadowHex: "#436140" },
  { id: "forest", name: "Forest Pine", hex: "#3B6E52", edgeHex: "#254E38", highlightHex: "#659A7C", shadowHex: "#183726" },
  { id: "moss", name: "Olive Moss", hex: "#8B9949", edgeHex: "#66722D", highlightHex: "#B5C277", shadowHex: "#4C561E" },
  { id: "mint", name: "Eucalyptus", hex: "#8DC8B8", edgeHex: "#63A090", highlightHex: "#B8E4D8", shadowHex: "#497D70" },
  { id: "teal", name: "Peacock Teal", hex: "#2A7F8A", edgeHex: "#1A5B63", highlightHex: "#57AAB5", shadowHex: "#104046" },
  { id: "sky", name: "Cerulean Sky", hex: "#64A6D8", edgeHex: "#417EAE", highlightHex: "#98C8EC", shadowHex: "#2D5F87" },
  { id: "cobalt", name: "Artisan Cobalt", hex: "#355C9C", edgeHex: "#213E70", highlightHex: "#6489C4", shadowHex: "#152B50" },
  { id: "indigo", name: "Midnight Indigo", hex: "#2D3561", edgeHex: "#1B2142", highlightHex: "#566094", shadowHex: "#10142D" },
  { id: "lavender", name: "Lavender", hex: "#9B86C4", edgeHex: "#735E9C", highlightHex: "#C2B2E2", shadowHex: "#56437A" },
  { id: "plum", name: "Mulberry Plum", hex: "#763C6B", edgeHex: "#53254A", highlightHex: "#A36798", shadowHex: "#391632" },
  { id: "amber", name: "Honey Amber", hex: "#B67332", edgeHex: "#89511D", highlightHex: "#D89D63", shadowHex: "#663A11" },
  { id: "cocoa", name: "Espresso Cocoa", hex: "#6B4736", edgeHex: "#4A2E21", highlightHex: "#967160", shadowHex: "#331E14" },
  { id: "slate", name: "Warm Slate", hex: "#6C7582", edgeHex: "#4B535E", highlightHex: "#98A0AC", shadowHex: "#343A42" },
  { id: "charcoal", name: "Ink Charcoal", hex: "#31353D", edgeHex: "#1B1E24", highlightHex: "#5A606B", shadowHex: "#0F1115" },
  { id: "gold", name: "Antique Gold", hex: "#D4A843", edgeHex: "#A67F24", highlightHex: "#EED07E", shadowHex: "#7D5E14" },
  { id: "berry", name: "Wild Berry", hex: "#B03B73", edgeHex: "#832451", highlightHex: "#D66CA0", shadowHex: "#5F1639" },
];

export const COLOR_BY_ID: Record<string, PaperColor> = Object.fromEntries(
  PAPER_COLORS.map((c) => [c.id, c]),
);

export function getPaperColor(colorId: string): PaperColor {
  return COLOR_BY_ID[colorId] ?? PAPER_COLORS[0];
}

export const SHAPE_LIST: ShapeMeta[] = [
  { type: "loose_coil", label: "Loose Coil", shortLabel: "Loose", symmetryFold: 0, tightness: 0.48 },
  { type: "tight_coil", label: "Tight Coil", shortLabel: "Tight", symmetryFold: 0, tightness: 0.92 },
  { type: "marquise", label: "Marquise", shortLabel: "Eye", symmetryFold: 2, tightness: 0.55 },
  { type: "teardrop", label: "Teardrop", shortLabel: "Drop", symmetryFold: 1, tightness: 0.55 },
  { type: "curved_teardrop_left", label: "Curved Left", shortLabel: "Curve L", symmetryFold: 1, mirrored: "left", tightness: 0.55 },
  { type: "curved_teardrop_right", label: "Curved Right", shortLabel: "Curve R", symmetryFold: 1, mirrored: "right", tightness: 0.55 },
  { type: "heart", label: "Heart", shortLabel: "Heart", symmetryFold: 1, tightness: 0.5 },
  { type: "square", label: "Square", shortLabel: "Square", symmetryFold: 4, tightness: 0.58 },
  { type: "s_scroll", label: "S-Scroll", shortLabel: "S-Scroll", symmetryFold: 2, tightness: 0.42 },
];

const SQUARE_META = SHAPE_LIST.find((s) => s.type === "square")!;

export const SHAPE_BY_TYPE: Record<ShapeType, ShapeMeta> = {
  ...(Object.fromEntries(SHAPE_LIST.map((s) => [s.type, s])) as Record<ShapeType, ShapeMeta>),
  // Legacy alias: diamond shares the unified square base shape rotated by 45°
  diamond: SQUARE_META,
};

export const CARD_PACKS: CardPackMeta[] = [
  {
    id: "botanical_blooms",
    name: "Botanical Blooms",
    tagline: "Sunlit petals, stems & pressed florals",
    accentHex: "#C85A4B",
    badgeBg: "#FDECE9",
  },
  {
    id: "woodland_wings",
    name: "Woodland & Wings",
    tagline: "Butterflies, owls, koi & forest friends",
    accentHex: "#3B6E52",
    badgeBg: "#E8F4ED",
  },
  {
    id: "celebrations_greetings",
    name: "Celebrations & Greetings",
    tagline: "Wreaths, balloons, bows & keepsakes",
    accentHex: "#B03B73",
    badgeBg: "#FCEBF3",
  },
  {
    id: "seasons_skies",
    name: "Seasons & Skies",
    tagline: "Snowflakes, moons, rainbows & harvests",
    accentHex: "#355C9C",
    badgeBg: "#EAF0FA",
  },
  {
    id: "artisan_mandalas",
    name: "Artisan Mandalas",
    tagline: "Master-tier medallions & filigree",
    accentHex: "#A67F24",
    badgeBg: "#FAF3DE",
  },
];

export const CARDSTOCKS: CardstockSpec[] = [
  {
    id: "cream_cotton",
    name: "Cream Cotton",
    baseHex: "#F6F1E7",
    grainLight: "#FCF9F2",
    grainDark: "#E6DDD0",
    borderHex: "#DDD0B8",
    isDark: false,
    unlockRequirement: { type: "default", label: "Starter paper" },
  },
  {
    id: "kraft_brown",
    name: "Kraft Brown",
    baseHex: "#D5B895",
    grainLight: "#E5CCA9",
    grainDark: "#B4936D",
    borderHex: "#A5835E",
    isDark: false,
    unlockRequirement: { type: "cards_completed", count: 3, label: "Complete 3 cards" },
  },
  {
    id: "soft_blush",
    name: "Soft Blush",
    baseHex: "#F6E4E4",
    grainLight: "#FFF4F4",
    grainDark: "#E2C6C6",
    borderHex: "#D9B8B8",
    isDark: false,
    unlockRequirement: { type: "dailies_completed", count: 1, label: "Complete 1 Daily Challenge" },
  },
  {
    id: "midnight_navy",
    name: "Midnight Navy",
    baseHex: "#1E263D",
    grainLight: "#2C3654",
    grainDark: "#141A2B",
    borderHex: "#323E5E",
    isDark: true,
    unlockRequirement: { type: "cards_completed", count: 8, label: "Complete 8 cards" },
  },
];

export const CARDSTOCK_BY_ID: Record<CardstockId, CardstockSpec> = Object.fromEntries(
  CARDSTOCKS.map((c) => [c.id, c]),
) as Record<CardstockId, CardstockSpec>;

export const STRIP_FINISHES: StripFinishSpec[] = [
  {
    id: "matte",
    name: "Matte Cotton",
    description: "Classic 120gsm acid-free quilling paper",
    unlockRequirement: { type: "default", label: "Starter finish" },
  },
  {
    id: "gold_edge",
    name: "Metallic Gold Edge",
    description: "Luminous gilded paper rim highlights",
    unlockRequirement: { type: "cards_completed", count: 5, label: "Complete 5 cards" },
  },
  {
    id: "pearlescent",
    name: "Pearlescent Shimmer",
    description: "Soft iridescent satin sheen",
    unlockRequirement: { type: "dailies_completed", count: 3, label: "Complete 3 Daily Challenges" },
  },
  {
    id: "two_tone",
    name: "Two-Tone Gradient",
    description: "Dyed inner core fading into bright edges",
    unlockRequirement: { type: "cards_completed", count: 12, label: "Complete 12 cards" },
  },
];

export const TOLERANCE_PRESETS: Record<
  ToleranceMode,
  { label: string; description: string; radiusRatio: number; angleDeg: number }
> = {
  cozy: {
    label: "Cozy",
    description: "±20% size, ±20° angle — relaxed flow",
    radiusRatio: 0.2,
    angleDeg: 20,
  },
  standard: {
    label: "Classic",
    description: "±18% size, ±18° angle — balanced craft",
    radiusRatio: 0.18,
    angleDeg: 18,
  },
  artisan: {
    label: "Artisan",
    description: "±12% size, ±12° angle — master precision",
    radiusRatio: 0.12,
    angleDeg: 12,
  },
};
