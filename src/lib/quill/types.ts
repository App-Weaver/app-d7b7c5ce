export type ShapeType =
  | "loose_coil"
  | "tight_coil"
  | "marquise"
  | "teardrop"
  | "curved_teardrop_left"
  | "curved_teardrop_right"
  | "heart"
  | "square"
  | "diamond"
  | "s_scroll";

export type SymmetryFold = 0 | 1 | 2 | 4;

export interface ShapeMeta {
  type: ShapeType;
  label: string;
  shortLabel: string;
  symmetryFold: SymmetryFold;
  mirrored?: "left" | "right";
  tightness: number; // 0..1 affects spiral winding density
}

export type PackId =
  | "botanical_blooms"
  | "woodland_wings"
  | "celebrations_greetings"
  | "seasons_skies"
  | "artisan_mandalas";

export type Difficulty = "easy" | "medium" | "intricate";

export type CardstockId =
  | "cream_cotton"
  | "kraft_brown"
  | "soft_blush"
  | "midnight_navy";

export type StripFinishId =
  | "matte"
  | "gold_edge"
  | "pearlescent"
  | "two_tone";

export type ToleranceMode = "cozy" | "standard" | "artisan";

export interface PaperColor {
  id: string;
  name: string;
  hex: string;
  edgeHex: string;
  highlightHex: string;
  shadowHex: string;
}

export interface CardstockSpec {
  id: CardstockId;
  name: string;
  baseHex: string;
  grainLight: string;
  grainDark: string;
  borderHex: string;
  isDark: boolean;
  unlockRequirement: {
    type: "default" | "cards_completed" | "dailies_completed" | "pack_completed";
    count?: number;
    packId?: PackId;
    label: string;
  };
}

export interface StripFinishSpec {
  id: StripFinishId;
  name: string;
  description: string;
  unlockRequirement: {
    type: "default" | "cards_completed" | "dailies_completed" | "pack_completed";
    count?: number;
    packId?: PackId;
    label: string;
  };
}

export interface BlueprintSlot {
  id: string;
  x: number; // normalized 0..1 of card width
  y: number; // normalized 0..1 of card height (card aspect 3:4)
  radius: number; // normalized 0.022..0.085 of card width
  angle: number; // degrees 0..360
  shape: ShapeType;
  colorId: string;
  layer?: number;
}

export interface PlacedCoil {
  id: string;
  slotId?: string; // present when locked to a blueprint slot
  x: number; // normalized 0..1 of card width
  y: number; // normalized 0..1 of card height
  radius: number; // normalized of card width
  angle: number; // degrees 0..360
  shape: ShapeType;
  colorId: string;
  finish?: StripFinishId;
  turns?: number; // 2.5..6.5 spiral turns from hold-to-roll
  tightness?: number; // 0.15 (loose) .. 0.95 (tight)
  locked: boolean;
  sizeAccuracy?: number; // 0..1
  angleAccuracy?: number; // 0..1
  accuracyScore?: number; // 0..100 overall placement accuracy
  accuracyFeedback?: string; // human-readable note (e.g. "Perfect fit!", "Slightly too big")
  lockedAt?: number; // timestamp for lock-in highlight flash
}

export interface CardDefinition {
  id: string;
  title: string;
  packId: PackId;
  packIndex: number; // 1..8
  difficulty: Difficulty;
  defaultCardstock: CardstockId;
  palette: string[]; // colorIds used in this card
  slots: BlueprintSlot[];
  isDaily?: boolean;
  challengeDate?: string; // YYYY-MM-DD
}

export interface CardPackMeta {
  id: PackId;
  name: string;
  tagline: string;
  accentHex: string;
  badgeBg: string;
}

export type MismatchReason =
  | "wrong_color"
  | "wrong_shape"
  | "too_small"
  | "too_large"
  | "rotate";

export interface PlacementEvaluation {
  locked: boolean;
  slot?: BlueprintSlot;
  reason?: MismatchReason;
  sizeAccuracy?: number;
  angleAccuracy?: number;
  accuracyScore?: number;
  accuracyFeedback?: string;
}

export interface CardProgressRecord {
  cardId: string;
  status: "in_progress" | "completed";
  placedPieces: PlacedCoil[];
  bestAccuracy: number;
  bestStars: number;
  bestTimeMs: number;
  completedAt?: string;
  updatedAt: string;
  cardstock?: CardstockId;
  finish?: StripFinishId;
}

export interface DailyCompletionRecord {
  challengeDate: string; // YYYY-MM-DD
  accuracyScore: number;
  stars: number;
  durationMs: number;
  discardedCount: number;
  isArchivePlay: boolean;
  completedAt: string;
}

export interface UserStatsState {
  currentStreak: number;
  longestStreak: number;
  lastDailyDate: string | null;
  totalDailiesCompleted: number;
  totalCardsCompleted: number;
  unlockedCardstocks: CardstockId[];
  unlockedFinishes: StripFinishId[];
}

export const COIL_R_MIN = 0.022;
export const COIL_R_MAX = 0.085;
export const ROLL_DURATION_MS = 2200;
export const POS_TOLERANCE = 0.035;
export const CARD_ASPECT = 3 / 4; // width / height = 0.75
