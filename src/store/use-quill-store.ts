"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { CARD_BY_ID, CARD_LIBRARY } from "@/lib/quill/cards";
import { CARDSTOCKS, STRIP_FINISHES } from "@/lib/quill/colors";
import { getDailyChallengeCard, getTodayUtcDateString } from "@/lib/quill/daily";
import {
  computeCardScore,
  defaultTightnessForShape,
  normalizeAngle,
  radiusToTurns,
} from "@/lib/quill/geometry";
import type {
  CardDefinition,
  CardProgressRecord,
  CardstockId,
  DailyCompletionRecord,
  MismatchReason,
  PlacedCoil,
  ShapeType,
  StripFinishId,
  ToleranceMode,
  UserStatsState,
} from "@/lib/quill/types";

export type AppView = "play" | "library" | "daily" | "freeform" | "gallery";

export interface WorkbenchCoil {
  radius: number;
  turns: number;
  tightness: number;
  shape: ShapeType;
  colorId: string;
  angle: number;
  ready: boolean;
}

export interface SignedInUser {
  id: string;
  email: string;
  name: string;
}

export interface UnlockMilestone {
  kind: "cardstock" | "finish";
  id: string;
  name: string;
  current: number;
  target: number;
  label: string;
  justUnlocked?: boolean;
}

function computeUnlockedCosmetics(
  totalCardsCompleted: number,
  totalDailiesCompleted: number,
): { cardstocks: CardstockId[]; finishes: StripFinishId[] } {
  const cardstocks: CardstockId[] = [];
  for (const cs of CARDSTOCKS) {
    const req = cs.unlockRequirement;
    if (
      req.type === "default" ||
      (req.type === "cards_completed" && totalCardsCompleted >= (req.count ?? 0)) ||
      (req.type === "dailies_completed" && totalDailiesCompleted >= (req.count ?? 0))
    ) {
      cardstocks.push(cs.id);
    }
  }

  const finishes: StripFinishId[] = [];
  for (const fin of STRIP_FINISHES) {
    const req = fin.unlockRequirement;
    if (
      req.type === "default" ||
      (req.type === "cards_completed" && totalCardsCompleted >= (req.count ?? 0)) ||
      (req.type === "dailies_completed" && totalDailiesCompleted >= (req.count ?? 0))
    ) {
      finishes.push(fin.id);
    }
  }

  return { cardstocks, finishes };
}

export function getClosestUpcomingUnlock(
  totalCardsCompleted: number,
  totalDailiesCompleted: number,
): UnlockMilestone | null {
  const candidates: UnlockMilestone[] = [];
  for (const cs of CARDSTOCKS) {
    const req = cs.unlockRequirement;
    if (req.type === "cards_completed" && totalCardsCompleted < (req.count ?? 0)) {
      candidates.push({
        kind: "cardstock",
        id: cs.id,
        name: `${cs.name} Paper`,
        current: totalCardsCompleted,
        target: req.count ?? 1,
        label: req.label,
      });
    } else if (req.type === "dailies_completed" && totalDailiesCompleted < (req.count ?? 0)) {
      candidates.push({
        kind: "cardstock",
        id: cs.id,
        name: `${cs.name} Paper`,
        current: totalDailiesCompleted,
        target: req.count ?? 1,
        label: req.label,
      });
    }
  }
  for (const fin of STRIP_FINISHES) {
    const req = fin.unlockRequirement;
    if (req.type === "cards_completed" && totalCardsCompleted < (req.count ?? 0)) {
      candidates.push({
        kind: "finish",
        id: fin.id,
        name: fin.name,
        current: totalCardsCompleted,
        target: req.count ?? 1,
        label: req.label,
      });
    } else if (req.type === "dailies_completed" && totalDailiesCompleted < (req.count ?? 0)) {
      candidates.push({
        kind: "finish",
        id: fin.id,
        name: fin.name,
        current: totalDailiesCompleted,
        target: req.count ?? 1,
        label: req.label,
      });
    }
  }
  if (candidates.length === 0) return null;
  // Sort by highest completion ratio (closest to unlocking!)
  candidates.sort((a, b) => b.current / b.target - a.current / a.target);
  return candidates[0];
}

function previousUtcDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

interface QuillStoreState {
  // Navigation & mode
  activeView: AppView;
  activeCardId: string;
  activeDailyDate: string | null; // non-null when playing a daily card
  activeCardstock: CardstockId;
  activeFinish: StripFinishId;

  // Play session state
  placedCoils: PlacedCoil[];
  freeformCoils: PlacedCoil[];
  undoStack: PlacedCoil[][];
  selectedCoilId: string | null;
  hintSlotId: string | null;
  workbench: WorkbenchCoil;
  discardedCount: number;
  comboStreak: number;
  cardStartedAt: number;
  mismatchPill: { reason: MismatchReason; ts: number } | null;
  placementToast: { score: number; feedback: string; ts: number } | null;
  completionModal: {
    open: boolean;
    cardId: string;
    cardTitle: string;
    accuracy: number;
    stars: number;
    durationMs: number;
    isDaily: boolean;
    dailyDate?: string;
    slotAccuracies: number[];
    newlyUnlocked?: string | null;
  } | null;

  // Preferences
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  toleranceMode: ToleranceMode;
  coilPadSide: "left" | "right";
  showPlacementScore: boolean;

  // Persistent Meta Loop
  progress: Record<string, CardProgressRecord>;
  dailyCompletions: Record<string, DailyCompletionRecord>;
  stats: UserStatsState;

  // Auth / Cloud sync
  user: SignedInUser | null;
  cloudSynced: boolean;

  // Actions
  setView: (view: AppView) => void;
  getActiveCard: () => CardDefinition | null;
  loadCard: (cardId: string, reset?: boolean) => void;
  loadDailyCard: (dateStr?: string) => void;
  setActiveColor: (colorId: string) => void;
  setActiveShape: (shape: ShapeType) => void;
  setWorkbenchRadius: (radius: number, ready?: boolean, turns?: number, tightness?: number) => void;
  clearWorkbench: (countAsDiscard?: boolean) => void;
  selectHintSlot: (slotId: string | null) => void;
  selectCoil: (coilId: string | null) => void;
  placeNewCoil: (coil: PlacedCoil) => void;
  updateCoil: (coilId: string, patch: Partial<PlacedCoil>) => void;
  lockCoilToSlot: (
    coilId: string,
    slotId: string,
    snapPose: {
      x: number;
      y: number;
      radius: number;
      angle: number;
      sizeAccuracy: number;
      angleAccuracy: number;
      accuracyScore: number;
      accuracyFeedback: string;
    },
  ) => void;
  removeCoil: (coilId: string, countAsDiscard?: boolean) => void;
  removeLockedCoil: (coilId: string) => void;
  nudgeSelectedAngle: (deltaDeg: number) => void;
  undo: () => void;
  clearFreeform: () => void;
  setMismatchPill: (reason: MismatchReason | null) => void;
  setPlacementToast: (toast: { score: number; feedback: string } | null) => void;
  closeCompletionModal: () => void;
  setCardstock: (id: CardstockId) => void;
  setFinish: (id: StripFinishId) => void;
  setSoundEnabled: (v: boolean) => void;
  setHapticsEnabled: (v: boolean) => void;
  setToleranceMode: (mode: ToleranceMode) => void;
  setCoilPadSide: (side: "left" | "right") => void;
  setShowPlacementScore: (v: boolean) => void;
  hydrateFromServer: (payload: {
    user: SignedInUser | null;
    progress?: Record<string, CardProgressRecord>;
    dailyCompletions?: Record<string, DailyCompletionRecord>;
    stats?: UserStatsState | null;
  }) => void;
}

const DEFAULT_CARD = CARD_LIBRARY[0]; // Sunny Daisy — immediate 1-tap play!

export const useQuillStore = create<QuillStoreState>()(
  persist(
    (set, get) => ({
      activeView: "play",
      activeCardId: DEFAULT_CARD.id,
      activeDailyDate: null,
      activeCardstock: DEFAULT_CARD.defaultCardstock,
      activeFinish: "matte",

      placedCoils: [],
      freeformCoils: [],
      undoStack: [],
      selectedCoilId: null,
      hintSlotId: DEFAULT_CARD.slots[0]?.id ?? null,
      workbench: {
        radius: 0.05,
        turns: radiusToTurns(0.05),
        tightness: defaultTightnessForShape(DEFAULT_CARD.slots[0]?.shape ?? "tight_coil"),
        shape: DEFAULT_CARD.slots[0]?.shape ?? "tight_coil",
        colorId: DEFAULT_CARD.slots[0]?.colorId ?? "sunflower",
        angle: 0,
        ready: false,
      },
      discardedCount: 0,
      comboStreak: 0,
      cardStartedAt: Date.now(),
      mismatchPill: null,
      placementToast: null,
      completionModal: null,

      soundEnabled: true,
      hapticsEnabled: true,
      toleranceMode: "standard",
      coilPadSide: "right",
      showPlacementScore: false,

      progress: {},
      dailyCompletions: {},
      stats: {
        currentStreak: 0,
        longestStreak: 0,
        lastDailyDate: null,
        totalDailiesCompleted: 0,
        totalCardsCompleted: 0,
        unlockedCardstocks: ["cream_cotton"],
        unlockedFinishes: ["matte"],
      },

      user: null,
      cloudSynced: false,

      setView: (view) => set({ activeView: view, selectedCoilId: null }),

      getActiveCard: () => {
        const s = get();
        if (s.activeView === "freeform") return null;
        if (s.activeDailyDate) return getDailyChallengeCard(s.activeDailyDate);
        return CARD_BY_ID[s.activeCardId] ?? DEFAULT_CARD;
      },

      loadCard: (cardId, reset = false) => {
        const card = CARD_BY_ID[cardId] ?? DEFAULT_CARD;
        const existing = get().progress[card.id];
        const savedCoils =
          !reset && existing && existing.status === "in_progress"
            ? existing.placedPieces
            : [];
        const filledIds = new Set(savedCoils.filter((c) => c.locked && c.slotId).map((c) => c.slotId));
        const firstUnfilled = card.slots.find((sl) => !filledIds.has(sl.id)) ?? card.slots[0];

        const unlockedStocks = get().stats.unlockedCardstocks;
        const chosenStock = unlockedStocks.includes(card.defaultCardstock)
          ? card.defaultCardstock
          : "cream_cotton";

        set({
          activeView: "play",
          activeCardId: card.id,
          activeDailyDate: null,
          activeCardstock: chosenStock,
          placedCoils: savedCoils,
          undoStack: [],
          selectedCoilId: null,
          hintSlotId: firstUnfilled?.id ?? null,
          workbench: {
            radius: firstUnfilled?.radius ?? 0.048,
            turns: radiusToTurns(firstUnfilled?.radius ?? 0.048),
            tightness: defaultTightnessForShape(firstUnfilled?.shape ?? "loose_coil"),
            shape: firstUnfilled?.shape ?? "loose_coil",
            colorId: firstUnfilled?.colorId ?? card.palette[0],
            angle: 0,
            ready: false,
          },
          discardedCount: 0,
          comboStreak: 0,
          cardStartedAt: Date.now(),
          mismatchPill: null,
          completionModal: null,
        });
      },

      loadDailyCard: (dateStr) => {
        const targetDate = dateStr ?? getTodayUtcDateString();
        const card = getDailyChallengeCard(targetDate);
        const existing = get().progress[card.id];
        const savedCoils =
          existing && existing.status === "in_progress" ? existing.placedPieces : [];
        const filledIds = new Set(savedCoils.filter((c) => c.locked && c.slotId).map((c) => c.slotId));
        const firstUnfilled = card.slots.find((sl) => !filledIds.has(sl.id)) ?? card.slots[0];

        set({
          activeView: "play",
          activeCardId: card.id,
          activeDailyDate: targetDate,
          activeCardstock: card.defaultCardstock,
          placedCoils: savedCoils,
          undoStack: [],
          selectedCoilId: null,
          hintSlotId: firstUnfilled?.id ?? null,
          workbench: {
            radius: firstUnfilled?.radius ?? 0.048,
            turns: radiusToTurns(firstUnfilled?.radius ?? 0.048),
            tightness: defaultTightnessForShape(firstUnfilled?.shape ?? "loose_coil"),
            shape: firstUnfilled?.shape ?? "loose_coil",
            colorId: firstUnfilled?.colorId ?? card.palette[0],
            angle: 0,
            ready: false,
          },
          discardedCount: 0,
          comboStreak: 0,
          cardStartedAt: Date.now(),
          mismatchPill: null,
          completionModal: null,
        });
      },

      setActiveColor: (colorId) =>
        set((s) => ({
          workbench: { ...s.workbench, colorId },
        })),

      setActiveShape: (shape) =>
        set((s) => {
          const nextTightness = defaultTightnessForShape(shape);
          const isFreeform = s.activeView === "freeform";
          if (s.selectedCoilId) {
            const list = isFreeform ? s.freeformCoils : s.placedCoils;
            const target = list.find((c) => c.id === s.selectedCoilId && !c.locked);
            if (target) {
              const updated = list.map((c) =>
                c.id === target.id ? { ...c, shape, tightness: nextTightness } : c,
              );
              return {
                workbench: { ...s.workbench, shape, tightness: nextTightness },
                ...(isFreeform ? { freeformCoils: updated } : { placedCoils: updated }),
              };
            }
          }
          return { workbench: { ...s.workbench, shape, tightness: nextTightness } };
        }),

      setWorkbenchRadius: (radius, ready = true, turns, tightness) =>
        set((s) => ({
          workbench: {
            ...s.workbench,
            radius,
            turns: turns ?? radiusToTurns(radius),
            tightness: tightness ?? defaultTightnessForShape(s.workbench.shape),
            ready,
          },
        })),

      clearWorkbench: (countAsDiscard = false) =>
        set((s) => ({
          workbench: { ...s.workbench, ready: false },
          discardedCount: countAsDiscard ? s.discardedCount + 1 : s.discardedCount,
        })),

      selectHintSlot: (slotId) => {
        const card = get().getActiveCard();
        if (!card || !slotId) {
          set({ hintSlotId: null });
          return;
        }
        const slot = card.slots.find((sl) => sl.id === slotId);
        if (!slot) return;
        // Highlight hint slot without auto-changing the player's selected color or shape
        set({ hintSlotId: slot.id });
      },

      selectCoil: (coilId) => set({ selectedCoilId: coilId }),

      placeNewCoil: (coil) =>
        set((s) => {
          if (s.activeView === "freeform") {
            return {
              undoStack: [...s.undoStack.slice(-19), s.freeformCoils],
              freeformCoils: [...s.freeformCoils, coil],
              selectedCoilId: coil.id,
              workbench: { ...s.workbench, ready: false },
            };
          }
          return {
            undoStack: [...s.undoStack.slice(-19), s.placedCoils],
            placedCoils: [...s.placedCoils, coil],
            selectedCoilId: coil.locked ? null : coil.id,
            workbench: { ...s.workbench, ready: false },
          };
        }),

      updateCoil: (coilId, patch) =>
        set((s) => {
          if (s.activeView === "freeform") {
            return {
              freeformCoils: s.freeformCoils.map((c) =>
                c.id === coilId ? { ...c, ...patch } : c,
              ),
            };
          }
          return {
            placedCoils: s.placedCoils.map((c) => (c.id === coilId ? { ...c, ...patch } : c)),
          };
        }),

      lockCoilToSlot: (coilId, slotId, snapPose) => {
        const s = get();
        const card = s.getActiveCard();
        if (!card) return;

        const nextCoils = s.placedCoils.map((c) =>
          c.id === coilId
            ? {
                ...c,
                slotId,
                x: snapPose.x,
                y: snapPose.y,
                radius: snapPose.radius,
                angle: snapPose.angle,
                sizeAccuracy: snapPose.sizeAccuracy,
                angleAccuracy: snapPose.angleAccuracy,
                accuracyScore: snapPose.accuracyScore,
                accuracyFeedback: snapPose.accuracyFeedback,
                locked: true,
                lockedAt: Date.now(),
              }
            : c,
        );

        const lockedCoils = nextCoils.filter((c) => c.locked);
        const filledSet = new Set(lockedCoils.map((c) => c.slotId));
        const nextHint = card.slots.find((sl) => !filledSet.has(sl.id)) ?? null;
        const isComplete = lockedCoils.length >= card.slots.length;

        const nowIso = new Date().toISOString();
        const prevRecord = s.progress[card.id];
        const durationMs = Math.max(1000, Date.now() - s.cardStartedAt);

        if (!isComplete) {
          const updatedRecord: CardProgressRecord = {
            cardId: card.id,
            status: prevRecord?.status === "completed" ? "completed" : "in_progress",
            placedPieces: nextCoils,
            bestAccuracy: prevRecord?.bestAccuracy ?? 0,
            bestStars: prevRecord?.bestStars ?? 0,
            bestTimeMs: prevRecord?.bestTimeMs ?? 0,
            completedAt: prevRecord?.completedAt,
            updatedAt: nowIso,
            cardstock: s.activeCardstock,
            finish: s.activeFinish,
          };

          set({
            placedCoils: nextCoils,
            selectedCoilId: null,
            comboStreak: s.comboStreak + 1,
            mismatchPill: null,
            placementToast: s.showPlacementScore
              ? {
                  score: snapPose.accuracyScore,
                  feedback: snapPose.accuracyFeedback,
                  ts: Date.now(),
                }
              : null,
            hintSlotId: nextHint?.id ?? null,
            progress: { ...s.progress, [card.id]: updatedRecord },
          });

          // Fire-and-forget cloud save if signed in
          if (s.user) {
            void fetch(`/api/progress/${encodeURIComponent(card.id)}`, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(updatedRecord),
            }).catch(() => {});
          }
          return;
        }

        // Card completed!
        const { accuracy, stars } = computeCardScore(lockedCoils, s.discardedCount);
        const slotAccuracies = card.slots.map((sl) => {
          const match = lockedCoils.find((c) => c.slotId === sl.id);
          return match ? ((match.sizeAccuracy ?? 0.85) + (match.angleAccuracy ?? 0.9)) / 2 : 0.85;
        });

        const completedRecord: CardProgressRecord = {
          cardId: card.id,
          status: "completed",
          placedPieces: nextCoils,
          bestAccuracy: Math.max(prevRecord?.bestAccuracy ?? 0, accuracy),
          bestStars: Math.max(prevRecord?.bestStars ?? 0, stars),
          bestTimeMs:
            prevRecord?.bestTimeMs && prevRecord.bestTimeMs > 0
              ? Math.min(prevRecord.bestTimeMs, durationMs)
              : durationMs,
          completedAt: prevRecord?.completedAt ?? nowIso,
          updatedAt: nowIso,
          cardstock: s.activeCardstock,
          finish: s.activeFinish,
        };

        const nextProgress = { ...s.progress, [card.id]: completedRecord };
        const totalCardsCompleted = Object.values(nextProgress).filter(
          (p) => p.status === "completed" && !p.cardId.startsWith("daily_"),
        ).length;

        const nextDailyCompletions = { ...s.dailyCompletions };
        let currentStreak = s.stats.currentStreak;
        let longestStreak = s.stats.longestStreak;
        let lastDailyDate = s.stats.lastDailyDate;
        let totalDailiesCompleted = s.stats.totalDailiesCompleted;

        const todayUtc = getTodayUtcDateString();
        const isDaily = Boolean(s.activeDailyDate);
        const isArchivePlay = isDaily && s.activeDailyDate !== todayUtc;

        if (isDaily && s.activeDailyDate) {
          const prevDaily = nextDailyCompletions[s.activeDailyDate];
          if (!prevDaily) {
            totalDailiesCompleted += 1;
          }
          nextDailyCompletions[s.activeDailyDate] = {
            challengeDate: s.activeDailyDate,
            accuracyScore: Math.max(prevDaily?.accuracyScore ?? 0, accuracy),
            stars: Math.max(prevDaily?.stars ?? 0, stars),
            durationMs:
              prevDaily?.durationMs && prevDaily.durationMs > 0
                ? Math.min(prevDaily.durationMs, durationMs)
                : durationMs,
            discardedCount: s.discardedCount,
            isArchivePlay,
            completedAt: prevDaily?.completedAt ?? nowIso,
          };

          if (!isArchivePlay && lastDailyDate !== todayUtc) {
            const yesterday = previousUtcDate(todayUtc);
            currentStreak = lastDailyDate === yesterday ? currentStreak + 1 : 1;
            longestStreak = Math.max(longestStreak, currentStreak);
            lastDailyDate = todayUtc;
          }
        }

        const prevUnlockedCount =
          s.stats.unlockedCardstocks.length + s.stats.unlockedFinishes.length;
        const { cardstocks, finishes } = computeUnlockedCosmetics(
          totalCardsCompleted,
          totalDailiesCompleted,
        );
        let newlyUnlocked: string | null = null;
        if (cardstocks.length + finishes.length > prevUnlockedCount) {
          const newStock = cardstocks.find((id) => !s.stats.unlockedCardstocks.includes(id));
          const newFin = finishes.find((id) => !s.stats.unlockedFinishes.includes(id));
          if (newStock) {
            newlyUnlocked = `${CARDSTOCKS.find((c) => c.id === newStock)?.name ?? newStock} Cardstock`;
          } else if (newFin) {
            newlyUnlocked = `${STRIP_FINISHES.find((f) => f.id === newFin)?.name ?? newFin} Finish`;
          }
        }

        set({
          placedCoils: nextCoils,
          selectedCoilId: null,
          comboStreak: s.comboStreak + 1,
          mismatchPill: null,
          hintSlotId: null,
          progress: nextProgress,
          dailyCompletions: nextDailyCompletions,
          stats: {
            currentStreak,
            longestStreak,
            lastDailyDate,
            totalDailiesCompleted,
            totalCardsCompleted,
            unlockedCardstocks: cardstocks,
            unlockedFinishes: finishes,
          },
          completionModal: {
            open: true,
            cardId: card.id,
            cardTitle: card.title,
            accuracy,
            stars,
            durationMs,
            isDaily,
            dailyDate: s.activeDailyDate ?? undefined,
            slotAccuracies,
            newlyUnlocked,
          },
        });

        // Cloud persistence
        if (s.user) {
          void fetch(`/api/progress/${encodeURIComponent(card.id)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(completedRecord),
          }).catch(() => {});

          if (isDaily && s.activeDailyDate) {
            void fetch("/api/daily/complete", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                challengeDate: s.activeDailyDate,
                accuracyScore: accuracy,
                stars,
                durationMs,
                discardedCount: s.discardedCount,
                isArchivePlay,
              }),
            }).catch(() => {});
          }
        }
      },

      removeCoil: (coilId, countAsDiscard = true) =>
        set((s) => {
          if (s.activeView === "freeform") {
            return {
              undoStack: [...s.undoStack.slice(-19), s.freeformCoils],
              freeformCoils: s.freeformCoils.filter((c) => c.id !== coilId),
              selectedCoilId: s.selectedCoilId === coilId ? null : s.selectedCoilId,
            };
          }
          const target = s.placedCoils.find((c) => c.id === coilId);
          if (!target || target.locked) return s;
          return {
            undoStack: [...s.undoStack.slice(-19), s.placedCoils],
            placedCoils: s.placedCoils.filter((c) => c.id !== coilId),
            selectedCoilId: s.selectedCoilId === coilId ? null : s.selectedCoilId,
            discardedCount: countAsDiscard ? s.discardedCount + 1 : s.discardedCount,
          };
        }),

      removeLockedCoil: (coilId) => {
        const s = get();
        const card = s.getActiveCard();
        if (!card) return;
        const target = s.placedCoils.find((c) => c.id === coilId && c.locked);
        if (!target) return;
        const nextCoils = s.placedCoils.filter((c) => c.id !== coilId);
        const nowIso = new Date().toISOString();
        const prevRecord = s.progress[card.id];
        const lockedCount = nextCoils.filter((c) => c.locked).length;
        const updatedRecord: CardProgressRecord = {
          cardId: card.id,
          status:
            prevRecord?.status === "completed" && lockedCount >= card.slots.length
              ? "completed"
              : "in_progress",
          placedPieces: nextCoils,
          bestAccuracy: prevRecord?.bestAccuracy ?? 0,
          bestStars: prevRecord?.bestStars ?? 0,
          bestTimeMs: prevRecord?.bestTimeMs ?? 0,
          completedAt: prevRecord?.completedAt,
          updatedAt: nowIso,
          cardstock: s.activeCardstock,
          finish: s.activeFinish,
        };
        set({
          placedCoils: nextCoils,
          hintSlotId: target.slotId ?? s.hintSlotId,
          discardedCount: s.discardedCount + 1,
          comboStreak: 0,
          progress: { ...s.progress, [card.id]: updatedRecord },
        });
        if (s.user) {
          void fetch(`/api/progress/${encodeURIComponent(card.id)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(updatedRecord),
          }).catch(() => {});
        }
      },

      setPlacementToast: (toast) =>
        set({
          placementToast: toast ? { ...toast, ts: Date.now() } : null,
        }),

      nudgeSelectedAngle: (deltaDeg) =>
        set((s) => {
          if (!s.selectedCoilId) return s;
          const isFreeform = s.activeView === "freeform";
          const list = isFreeform ? s.freeformCoils : s.placedCoils;
          const updated = list.map((c) =>
            c.id === s.selectedCoilId && !c.locked
              ? { ...c, angle: normalizeAngle(c.angle + deltaDeg) }
              : c,
          );
          return isFreeform ? { freeformCoils: updated } : { placedCoils: updated };
        }),

      undo: () =>
        set((s) => {
          if (s.undoStack.length === 0) return s;
          const prev = s.undoStack[s.undoStack.length - 1];
          const nextStack = s.undoStack.slice(0, -1);
          if (s.activeView === "freeform") {
            return { freeformCoils: prev, undoStack: nextStack, selectedCoilId: null };
          }
          return { placedCoils: prev, undoStack: nextStack, selectedCoilId: null };
        }),

      clearFreeform: () =>
        set((s) => ({
          undoStack: [...s.undoStack.slice(-19), s.freeformCoils],
          freeformCoils: [],
          selectedCoilId: null,
        })),

      setMismatchPill: (reason) =>
        set((s) => ({
          mismatchPill: reason ? { reason, ts: Date.now() } : null,
          comboStreak: reason ? 0 : s.comboStreak,
        })),

      closeCompletionModal: () => set({ completionModal: null }),

      setCardstock: (id) => set({ activeCardstock: id }),
      setFinish: (id) => set({ activeFinish: id }),
      setSoundEnabled: (v) => set({ soundEnabled: v }),
      setHapticsEnabled: (v) => set({ hapticsEnabled: v }),
      setToleranceMode: (mode) => set({ toleranceMode: mode }),
      setCoilPadSide: (side) => set({ coilPadSide: side }),
      setShowPlacementScore: (v) =>
        set((s) => ({
          showPlacementScore: v,
          placementToast: v ? s.placementToast : null,
        })),

      hydrateFromServer: ({ user, progress, dailyCompletions, stats }) =>
        set((s) => {
          const mergedProgress = { ...s.progress, ...(progress ?? {}) };
          const mergedDailies = { ...s.dailyCompletions, ...(dailyCompletions ?? {}) };
          const totalCardsCompleted = Object.values(mergedProgress).filter(
            (p) => p.status === "completed" && !p.cardId.startsWith("daily_"),
          ).length;
          const totalDailiesCompleted = Object.keys(mergedDailies).length;
          const { cardstocks, finishes } = computeUnlockedCosmetics(
            totalCardsCompleted,
            totalDailiesCompleted,
          );

          const activeRecord = mergedProgress[s.activeCardId];
          const serverPieces = activeRecord?.placedPieces ?? [];
          const nextPlacedCoils =
            s.placedCoils.length === 0 && serverPieces.length > 0
              ? serverPieces
              : s.placedCoils;

          return {
            user,
            cloudSynced: true,
            placedCoils: nextPlacedCoils,
            progress: mergedProgress,
            dailyCompletions: mergedDailies,
            stats: {
              currentStreak: Math.max(s.stats.currentStreak, stats?.currentStreak ?? 0),
              longestStreak: Math.max(s.stats.longestStreak, stats?.longestStreak ?? 0),
              lastDailyDate: stats?.lastDailyDate ?? s.stats.lastDailyDate,
              totalDailiesCompleted,
              totalCardsCompleted,
              unlockedCardstocks: cardstocks,
              unlockedFinishes: finishes,
            },
          };
        }),
    }),
    {
      name: "quillcraft-store-v1",
      partialize: (s) => ({
        activeCardId: s.activeCardId,
        activeDailyDate: s.activeDailyDate,
        activeCardstock: s.activeCardstock,
        activeFinish: s.activeFinish,
        placedCoils: s.placedCoils,
        freeformCoils: s.freeformCoils,
        soundEnabled: s.soundEnabled,
        hapticsEnabled: s.hapticsEnabled,
        toleranceMode: s.toleranceMode,
        coilPadSide: s.coilPadSide,
        showPlacementScore: s.showPlacementScore,
        progress: s.progress,
        dailyCompletions: s.dailyCompletions,
        stats: s.stats,
      }),
      merge: (persistedState, currentState) => {
        const persisted = (persistedState as Partial<QuillStoreState> | undefined) ?? {};
        const merged: QuillStoreState = { ...currentState, ...persisted };
        const savedPieces = merged.progress[merged.activeCardId]?.placedPieces;
        if (merged.placedCoils.length === 0 && savedPieces && savedPieces.length > 0) {
          merged.placedCoils = savedPieces;
        }
        const activeCard = merged.activeDailyDate
          ? getDailyChallengeCard(merged.activeDailyDate)
          : CARD_BY_ID[merged.activeCardId] ?? DEFAULT_CARD;
        if (activeCard) {
          const filledSet = new Set(
            merged.placedCoils.filter((c) => c.locked && c.slotId).map((c) => c.slotId),
          );
          const nextUnfilled = activeCard.slots.find((sl) => !filledSet.has(sl.id)) ?? null;
          merged.hintSlotId = nextUnfilled?.id ?? null;
        }
        return merged;
      },
    },
  ),
);
