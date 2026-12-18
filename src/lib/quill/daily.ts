import { CARD_LIBRARY } from "./cards";
import type { CardDefinition, CardstockId } from "./types";

/**
 * Curated seasonal & artisanal colorway themes deterministically paired with
 * a curated card template for each UTC calendar date.
 */
const DAILY_COLORWAYS: {
  name: string;
  cardstock: CardstockId;
  map: string[];
}[] = [
  { name: "Terracotta Sunrise", cardstock: "cream_cotton", map: ["terracotta", "marigold", "sunflower", "blush", "sage", "cocoa"] },
  { name: "Botanical Mist", cardstock: "cream_cotton", map: ["forest", "sage", "mint", "ivory", "gold", "teal"] },
  { name: "Velvet Berry", cardstock: "soft_blush", map: ["berry", "crimson", "blush", "plum", "gold", "ivory"] },
  { name: "Starlit Indigo", cardstock: "midnight_navy", map: ["gold", "butter", "sky", "lavender", "ivory", "mint"] },
  { name: "Honeycomb Kraft", cardstock: "kraft_brown", map: ["amber", "sunflower", "ivory", "crimson", "forest", "cocoa"] },
  { name: "Coastal Porcelain", cardstock: "cream_cotton", map: ["cobalt", "sky", "teal", "ivory", "coral", "gold"] },
  { name: "Autumn Cider", cardstock: "kraft_brown", map: ["crimson", "terracotta", "marigold", "moss", "amber", "cocoa"] },
  { name: "Wisteria Garden", cardstock: "soft_blush", map: ["lavender", "plum", "blush", "sage", "mint", "ivory"] },
];

function hashDateString(dateStr: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateStr.length; i++) {
    h ^= dateStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getTodayUtcDateString(now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getTodayLocalDateString(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function previousDateString(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d - 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

export function formatLocalDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function getMsUntilNextUtcMidnight(now = new Date()): number {
  const next = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0,
    0,
  );
  return Math.max(0, next - now.getTime());
}

export function getMsUntilNextLocalMidnight(now = new Date()): number {
  const next = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0,
  );
  return Math.max(0, next.getTime() - now.getTime());
}

export function formatCountdown(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/**
 * Deterministic daily card for any YYYY-MM-DD (UTC).
 * Every player worldwide gets the exact same template + colorway for a given date.
 */
export function getDailyChallengeCard(dateStr: string): CardDefinition {
  const hash = hashDateString(dateStr);
  // Prefer Easy & Medium cards (<= 24 coils) so Daily Challenges fit cozy 3-6 min sessions
  const eligible = CARD_LIBRARY.filter((c) => c.slots.length <= 26);
  const baseCard = eligible[hash % eligible.length];
  const colorway = DAILY_COLORWAYS[(Math.floor(hash / 31)) % DAILY_COLORWAYS.length];

  // Deterministically remap base card's palette to the daily colorway
  const colorRemap = new Map<string, string>();
  baseCard.palette.forEach((origColor, idx) => {
    colorRemap.set(origColor, colorway.map[idx % colorway.map.length]);
  });

  const remappedSlots = baseCard.slots.map((slot) => ({
    ...slot,
    id: `daily_${dateStr}_${slot.id}`,
    colorId: colorRemap.get(slot.colorId) ?? slot.colorId,
  }));

  const paletteSet = new Set<string>();
  for (const s of remappedSlots) paletteSet.add(s.colorId);

  return {
    ...baseCard,
    id: `daily_${dateStr}`,
    title: `${baseCard.title} · ${colorway.name}`,
    defaultCardstock: colorway.cardstock,
    palette: Array.from(paletteSet),
    slots: remappedSlots,
    isDaily: true,
    challengeDate: dateStr,
  };
}

/**
 * Build a spoiler-free emoji precision share summary for the Daily Challenge.
 */
export function buildDailyShareText(opts: {
  dateStr: string;
  title: string;
  accuracy: number;
  stars: number;
  durationMs: number;
  slotAccuracies: number[];
}): string {
  const starStr = "★".repeat(opts.stars) + "☆".repeat(3 - opts.stars);
  const secs = Math.max(1, Math.round(opts.durationMs / 1000));
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  const timeStr = `${mins}:${String(rem).padStart(2, "0")}`;

  // Group coil accuracies into rows of 5 spoiler-free craft tiles
  const tiles = opts.slotAccuracies.map((acc) => {
    if (acc >= 0.85) return "🟨";
    if (acc >= 0.65) return "🟧";
    return "⬜";
  });
  const rows: string[] = [];
  for (let i = 0; i < tiles.length; i += 5) {
    rows.push(tiles.slice(i, i + 5).join(""));
  }

  return [
    `QuillCraft Daily · ${opts.dateStr}`,
    `${starStr} ${opts.accuracy}% · ${timeStr}`,
    rows.join("\n"),
  ].join("\n");
}

/**
 * Return all dates (YYYY-MM-DD) in a given YYYY-MM month up to todayUtc (or full month if past).
 */
export function getMonthDates(yearMonth: string): {
  year: number;
  month: number; // 1..12
  firstWeekday: number; // 0..6 (Sun..Sat)
  days: string[];
} {
  const [yStr, mStr] = yearMonth.split("-");
  const year = Number(yStr) || new Date().getUTCFullYear();
  const month = Number(mStr) || new Date().getUTCMonth() + 1;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const days: string[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    days.push(`${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  }
  return { year, month, firstWeekday, days };
}
