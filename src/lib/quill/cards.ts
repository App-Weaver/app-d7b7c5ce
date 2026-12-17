import {
  arcChain,
  bezierStem,
  buildCard,
  gridCluster,
  mirroredPair,
  radialRing,
  single,
} from "./parametric";
import type { CardDefinition, PackId } from "./types";

export const CARD_LIBRARY: CardDefinition[] = [
  // =========================================================================
  // PACK 1: BOTANICAL BLOOMS (8 cards)
  // =========================================================================
  buildCard({
    id: "sunny_daisy",
    title: "Sunny Daisy",
    packId: "botanical_blooms",
    packIndex: 1,
    defaultCardstock: "cream_cotton",
    slots: [
      single(0.5, 0.39, 0.062, "tight_coil", "sunflower", 0, 2),
      ...radialRing({
        cx: 0.5,
        cy: 0.39,
        count: 8,
        ringRadius: 0.165,
        coilRadius: 0.056,
        shape: "teardrop",
        colorId: "ivory",
        angleOffsetDeg: 180,
      }),
      ...bezierStem({
        p0: [0.5, 0.58],
        p1: [0.51, 0.7],
        p2: [0.49, 0.82],
        count: 3,
        radius: 0.032,
        shape: "marquise",
        colorId: "forest",
      }),
      ...mirroredPair({
        dx: 0.11,
        y: 0.72,
        radius: 0.052,
        shape: "marquise",
        colorId: "sage",
        angleDeg: -28,
      }),
    ],
  }),

  buildCard({
    id: "lavender_sprig",
    title: "Lavender Sprig",
    packId: "botanical_blooms",
    packIndex: 2,
    defaultCardstock: "cream_cotton",
    slots: [
      single(0.5, 0.17, 0.042, "teardrop", "lavender", -90),
      ...mirroredPair({ dx: 0.075, y: 0.24, radius: 0.042, shape: "teardrop", colorId: "lavender", angleDeg: -50 }),
      ...mirroredPair({ dx: 0.088, y: 0.33, radius: 0.046, shape: "teardrop", colorId: "plum", angleDeg: -42 }),
      ...mirroredPair({ dx: 0.095, y: 0.42, radius: 0.048, shape: "teardrop", colorId: "lavender", angleDeg: -38 }),
      ...mirroredPair({ dx: 0.088, y: 0.51, radius: 0.046, shape: "teardrop", colorId: "plum", angleDeg: -35 }),
      ...bezierStem({
        p0: [0.5, 0.56],
        p1: [0.5, 0.69],
        p2: [0.5, 0.83],
        count: 3,
        radius: 0.03,
        shape: "marquise",
        colorId: "sage",
      }),
      ...mirroredPair({ dx: 0.11, y: 0.74, radius: 0.052, shape: "curved_teardrop_left", colorId: "forest", angleDeg: -35 }),
    ],
  }),

  buildCard({
    id: "tulip_duo",
    title: "Tulip Duo",
    packId: "botanical_blooms",
    packIndex: 3,
    defaultCardstock: "soft_blush",
    slots: [
      // Left crimson tulip
      single(0.36, 0.33, 0.06, "teardrop", "crimson", -90),
      single(0.28, 0.37, 0.055, "curved_teardrop_left", "coral", -110),
      single(0.44, 0.37, 0.055, "curved_teardrop_right", "coral", -70),
      // Right blush tulip
      single(0.65, 0.27, 0.058, "teardrop", "berry", -90),
      single(0.57, 0.31, 0.052, "curved_teardrop_left", "blush", -110),
      single(0.73, 0.31, 0.052, "curved_teardrop_right", "blush", -70),
      // Stems
      ...bezierStem({ p0: [0.36, 0.49], p1: [0.42, 0.64], p2: [0.47, 0.8], count: 3, radius: 0.03, shape: "marquise", colorId: "forest" }),
      ...bezierStem({ p0: [0.65, 0.43], p1: [0.59, 0.6], p2: [0.54, 0.8], count: 3, radius: 0.03, shape: "marquise", colorId: "forest" }),
      // Sweeping leaves
      ...mirroredPair({ dx: 0.17, y: 0.69, radius: 0.062, shape: "marquise", colorId: "sage", angleDeg: -48 }),
    ],
  }),

  buildCard({
    id: "golden_sunflower",
    title: "Golden Sunflower",
    packId: "botanical_blooms",
    packIndex: 4,
    defaultCardstock: "kraft_brown",
    slots: [
      single(0.5, 0.4, 0.054, "tight_coil", "cocoa", 0, 3),
      ...radialRing({
        cx: 0.5,
        cy: 0.4,
        count: 6,
        ringRadius: 0.095,
        coilRadius: 0.034,
        shape: "tight_coil",
        colorId: "amber",
        layer: 2,
      }),
      ...radialRing({
        cx: 0.5,
        cy: 0.4,
        count: 10,
        ringRadius: 0.21,
        coilRadius: 0.054,
        shape: "marquise",
        colorId: ["sunflower", "marigold"],
      }),
      ...bezierStem({ p0: [0.5, 0.63], p1: [0.5, 0.74], p2: [0.5, 0.85], count: 3, radius: 0.03, shape: "marquise", colorId: "forest" }),
      ...mirroredPair({ dx: 0.13, y: 0.75, radius: 0.056, shape: "teardrop", colorId: "moss", angleDeg: -22 }),
    ],
  }),

  buildCard({
    id: "cherry_blossom_branch",
    title: "Cherry Blossom Branch",
    packId: "botanical_blooms",
    packIndex: 5,
    defaultCardstock: "cream_cotton",
    slots: [
      // Diagonal branch
      ...bezierStem({ p0: [0.14, 0.78], p1: [0.46, 0.52], p2: [0.84, 0.24], count: 6, radius: 0.028, shape: "s_scroll", colorId: "cocoa" }),
      // Upper blossom
      single(0.68, 0.26, 0.032, "tight_coil", "sunflower", 0, 2),
      ...radialRing({ cx: 0.68, cy: 0.26, count: 5, ringRadius: 0.095, coilRadius: 0.042, shape: "teardrop", colorId: "blush", angleOffsetDeg: 180 }),
      // Mid blossom
      single(0.42, 0.47, 0.034, "tight_coil", "sunflower", 0, 2),
      ...radialRing({ cx: 0.42, cy: 0.47, count: 5, ringRadius: 0.105, coilRadius: 0.044, shape: "teardrop", colorId: "ivory", angleOffsetDeg: 180 }),
      // Small buds
      single(0.24, 0.62, 0.038, "teardrop", "coral", -130),
      single(0.79, 0.42, 0.038, "teardrop", "blush", 30),
      single(0.56, 0.62, 0.044, "marquise", "sage", 35),
    ],
  }),

  buildCard({
    id: "monstera_leaf",
    title: "Monstera Leaf",
    packId: "botanical_blooms",
    packIndex: 6,
    defaultCardstock: "cream_cotton",
    slots: [
      // Spine
      ...bezierStem({ p0: [0.5, 0.22], p1: [0.5, 0.48], p2: [0.5, 0.84], count: 6, radius: 0.028, shape: "marquise", colorId: "forest" }),
      // Leaf lobes mirrored
      ...mirroredPair({ dx: 0.12, y: 0.26, radius: 0.056, shape: "teardrop", colorId: "forest", angleDeg: -18 }),
      ...mirroredPair({ dx: 0.18, y: 0.37, radius: 0.064, shape: "marquise", colorId: "sage", angleDeg: -12 }),
      ...mirroredPair({ dx: 0.21, y: 0.49, radius: 0.068, shape: "marquise", colorId: "forest", angleDeg: -6 }),
      ...mirroredPair({ dx: 0.17, y: 0.61, radius: 0.06, shape: "curved_teardrop_left", colorId: "sage", angleDeg: 8 }),
      ...mirroredPair({ dx: 0.1, y: 0.7, radius: 0.046, shape: "teardrop", colorId: "mint", angleDeg: 25 }),
      single(0.5, 0.15, 0.042, "teardrop", "forest", -90),
    ],
  }),

  buildCard({
    id: "autumn_maple",
    title: "Autumn Maple",
    packId: "botanical_blooms",
    packIndex: 7,
    defaultCardstock: "kraft_brown",
    slots: [
      single(0.5, 0.5, 0.05, "tight_coil", "terracotta", 0, 2),
      // Top main lobe
      single(0.5, 0.33, 0.058, "marquise", "crimson", -90),
      single(0.5, 0.18, 0.046, "teardrop", "marigold", -90),
      ...mirroredPair({ dx: 0.1, y: 0.29, radius: 0.044, shape: "teardrop", colorId: "coral", angleDeg: -60 }),
      // Side lobes
      ...mirroredPair({ dx: 0.18, y: 0.44, radius: 0.058, shape: "marquise", colorId: "terracotta", angleDeg: -20 }),
      ...mirroredPair({ dx: 0.3, y: 0.4, radius: 0.046, shape: "teardrop", colorId: "marigold", angleDeg: -15 }),
      ...mirroredPair({ dx: 0.23, y: 0.56, radius: 0.048, shape: "teardrop", colorId: "crimson", angleDeg: 18 }),
      ...mirroredPair({ dx: 0.14, y: 0.64, radius: 0.046, shape: "teardrop", colorId: "amber", angleDeg: 40 }),
      // Stem
      ...bezierStem({ p0: [0.5, 0.65], p1: [0.49, 0.75], p2: [0.53, 0.85], count: 3, radius: 0.028, shape: "s_scroll", colorId: "cocoa" }),
    ],
  }),

  buildCard({
    id: "classic_rosebud",
    title: "Classic Rosebud",
    packId: "botanical_blooms",
    packIndex: 8,
    defaultCardstock: "soft_blush",
    slots: [
      single(0.5, 0.36, 0.054, "tight_coil", "crimson", 0, 3),
      ...radialRing({ cx: 0.5, cy: 0.36, count: 6, ringRadius: 0.115, coilRadius: 0.044, shape: "curved_teardrop_left", colorId: "crimson", angleOffsetDeg: 75, layer: 2 }),
      ...radialRing({ cx: 0.5, cy: 0.36, count: 8, ringRadius: 0.215, coilRadius: 0.052, shape: "curved_teardrop_right", colorId: ["coral", "blush"], angleOffsetDeg: 105 }),
      ...bezierStem({ p0: [0.5, 0.6], p1: [0.5, 0.73], p2: [0.5, 0.86], count: 3, radius: 0.028, shape: "marquise", colorId: "forest" }),
      ...mirroredPair({ dx: 0.14, y: 0.69, radius: 0.052, shape: "marquise", colorId: "forest", angleDeg: -30 }),
      ...mirroredPair({ dx: 0.12, y: 0.8, radius: 0.044, shape: "teardrop", colorId: "sage", angleDeg: -18 }),
    ],
  }),

  // =========================================================================
  // PACK 2: WOODLAND & WINGS (8 cards)
  // =========================================================================
  buildCard({
    id: "monarch_butterfly",
    title: "Monarch Butterfly",
    packId: "woodland_wings",
    packIndex: 1,
    defaultCardstock: "cream_cotton",
    slots: [
      // Body
      single(0.5, 0.34, 0.032, "tight_coil", "charcoal", 0, 2),
      single(0.5, 0.45, 0.036, "marquise", "charcoal", 90, 2),
      single(0.5, 0.57, 0.032, "teardrop", "charcoal", 90, 2),
      // Upper wings
      ...mirroredPair({ dx: 0.19, y: 0.34, radius: 0.072, shape: "teardrop", colorId: "marigold", angleDeg: -25 }),
      ...mirroredPair({ dx: 0.29, y: 0.24, radius: 0.048, shape: "loose_coil", colorId: "terracotta", angleDeg: 0 }),
      // Lower wings
      ...mirroredPair({ dx: 0.16, y: 0.53, radius: 0.06, shape: "teardrop", colorId: "sunflower", angleDeg: 35 }),
      ...mirroredPair({ dx: 0.24, y: 0.64, radius: 0.036, shape: "tight_coil", colorId: "charcoal", angleDeg: 0 }),
      // Antennae
      ...mirroredPair({ dx: 0.08, y: 0.22, radius: 0.034, shape: "s_scroll", colorId: "charcoal", angleDeg: -60 }),
    ],
  }),

  buildCard({
    id: "hummingbird",
    title: "Hummingbird",
    packId: "woodland_wings",
    packIndex: 2,
    defaultCardstock: "cream_cotton",
    slots: [
      // Head & beak
      single(0.32, 0.34, 0.048, "tight_coil", "teal", 0, 2),
      single(0.18, 0.31, 0.034, "marquise", "charcoal", 10),
      // Torso
      single(0.46, 0.44, 0.064, "teardrop", "mint", 35),
      single(0.58, 0.54, 0.052, "marquise", "teal", 42),
      // Wings
      single(0.56, 0.28, 0.062, "curved_teardrop_left", "cobalt", -45),
      single(0.68, 0.21, 0.052, "marquise", "sky", -35),
      single(0.71, 0.34, 0.048, "marquise", "teal", -20),
      // Tail
      single(0.72, 0.64, 0.05, "marquise", "indigo", 45),
      single(0.64, 0.7, 0.046, "marquise", "cobalt", 65),
      // Flower nectar bloom
      single(0.18, 0.58, 0.042, "teardrop", "crimson", -70),
      single(0.28, 0.65, 0.042, "teardrop", "coral", -30),
      single(0.18, 0.73, 0.034, "tight_coil", "sunflower", 0),
    ],
  }),

  buildCard({
    id: "dragonfly",
    title: "Dragonfly",
    packId: "woodland_wings",
    packIndex: 3,
    defaultCardstock: "midnight_navy",
    slots: [
      single(0.5, 0.26, 0.04, "tight_coil", "teal", 0, 2),
      ...bezierStem({ p0: [0.5, 0.37], p1: [0.5, 0.58], p2: [0.5, 0.82], count: 5, radius: [0.036, 0.026], shape: "tight_coil", colorId: ["teal", "sky"] }),
      // Upper wings
      ...mirroredPair({ dx: 0.16, y: 0.34, radius: 0.054, shape: "marquise", colorId: "sky", angleDeg: -14 }),
      ...mirroredPair({ dx: 0.31, y: 0.31, radius: 0.048, shape: "teardrop", colorId: "mint", angleDeg: -10 }),
      // Lower wings
      ...mirroredPair({ dx: 0.15, y: 0.45, radius: 0.05, shape: "marquise", colorId: "lavender", angleDeg: 14 }),
      ...mirroredPair({ dx: 0.29, y: 0.48, radius: 0.042, shape: "teardrop", colorId: "sky", angleDeg: 16 }),
    ],
  }),

  buildCard({
    id: "cozy_owl",
    title: "Cozy Owl",
    packId: "woodland_wings",
    packIndex: 4,
    defaultCardstock: "kraft_brown",
    slots: [
      // Eyes
      ...mirroredPair({ dx: 0.11, y: 0.33, radius: 0.06, shape: "tight_coil", colorId: "butter", angleDeg: 0, layer: 2 }),
      // Beak
      single(0.5, 0.42, 0.034, "diamond", "marigold", 0, 2),
      // Ear tufts
      ...mirroredPair({ dx: 0.18, y: 0.21, radius: 0.042, shape: "teardrop", colorId: "cocoa", angleDeg: -50 }),
      // Belly feathers
      ...gridCluster({ cx: 0.5, cy: 0.57, rows: [3, 2], spacingX: 0.12, spacingY: 0.095, radius: 0.044, shape: "loose_coil", colorId: ["ivory", "amber"] }),
      // Wings
      ...mirroredPair({ dx: 0.25, y: 0.54, radius: 0.068, shape: "curved_teardrop_left", colorId: "cocoa", angleDeg: 75 }),
      // Branch
      ...bezierStem({ p0: [0.16, 0.78], p1: [0.5, 0.76], p2: [0.84, 0.78], count: 4, radius: 0.03, shape: "s_scroll", colorId: "forest" }),
    ],
  }),

  buildCard({
    id: "honeybee_comb",
    title: "Honeybee & Comb",
    packId: "woodland_wings",
    packIndex: 5,
    defaultCardstock: "cream_cotton",
    slots: [
      // Honeycomb cluster
      ...gridCluster({ cx: 0.5, cy: 0.65, rows: [3, 4, 3], spacingX: 0.135, spacingY: 0.095, radius: 0.048, shape: "square", colorId: ["sunflower", "marigold", "gold"] }),
      // Bee body
      single(0.36, 0.33, 0.04, "tight_coil", "charcoal", 0),
      single(0.47, 0.33, 0.046, "tight_coil", "sunflower", 0),
      single(0.58, 0.33, 0.042, "tight_coil", "charcoal", 0),
      single(0.68, 0.33, 0.034, "teardrop", "sunflower", 0),
      // Wings
      single(0.45, 0.21, 0.052, "teardrop", "ivory", -115),
      single(0.57, 0.21, 0.05, "teardrop", "sky", -65),
    ],
  }),

  buildCard({
    id: "sleeping_fox",
    title: "Sleeping Fox",
    packId: "woodland_wings",
    packIndex: 6,
    defaultCardstock: "cream_cotton",
    slots: [
      // Curled body
      ...arcChain({ cx: 0.5, cy: 0.52, count: 6, ringRadius: 0.22, coilRadius: 0.064, startDeg: -150, endDeg: 100, shape: "loose_coil", colorId: ["terracotta", "marigold"] }),
      // Head
      single(0.43, 0.44, 0.064, "teardrop", "terracotta", 15, 2),
      single(0.54, 0.47, 0.034, "tight_coil", "charcoal", 0, 2),
      // Ears
      single(0.34, 0.31, 0.042, "teardrop", "terracotta", -115),
      single(0.48, 0.31, 0.042, "teardrop", "terracotta", -65),
      // Fluffy tail tip
      single(0.63, 0.64, 0.062, "teardrop", "ivory", 160),
      // Forest accent leaves
      ...mirroredPair({ dx: 0.32, y: 0.8, radius: 0.046, shape: "marquise", colorId: "forest", angleDeg: -20 }),
      single(0.5, 0.82, 0.04, "marquise", "sage", 0),
    ],
  }),

  buildCard({
    id: "twin_koi",
    title: "Twin Koi",
    packId: "woodland_wings",
    packIndex: 7,
    defaultCardstock: "midnight_navy",
    slots: [
      // Coral koi swimming up-left
      ...arcChain({ cx: 0.5, cy: 0.5, count: 5, ringRadius: 0.21, coilRadius: 0.05, startDeg: -150, endDeg: -30, shape: "curved_teardrop_left", colorId: ["coral", "ivory", "coral", "marigold", "coral"], angleOffsetDeg: 90 }),
      // Sky koi swimming down-right
      ...arcChain({ cx: 0.5, cy: 0.5, count: 5, ringRadius: 0.21, coilRadius: 0.05, startDeg: 30, endDeg: 150, shape: "curved_teardrop_left", colorId: ["ivory", "sky", "ivory", "teal", "sky"], angleOffsetDeg: 90 }),
      // Water ripples
      single(0.5, 0.5, 0.058, "loose_coil", "sky", 0),
      ...radialRing({ cx: 0.5, cy: 0.5, count: 6, ringRadius: 0.34, coilRadius: 0.032, shape: "s_scroll", colorId: "teal", startAngleDeg: 0 }),
    ],
  }),

  buildCard({
    id: "luna_moth",
    title: "Luna Moth",
    packId: "woodland_wings",
    packIndex: 8,
    defaultCardstock: "midnight_navy",
    slots: [
      // Body
      single(0.5, 0.33, 0.036, "tight_coil", "ivory", 0, 2),
      single(0.5, 0.44, 0.04, "marquise", "butter", 90, 2),
      single(0.5, 0.55, 0.034, "teardrop", "ivory", 90, 2),
      // Upper wings
      ...mirroredPair({ dx: 0.18, y: 0.33, radius: 0.068, shape: "teardrop", colorId: "mint", angleDeg: -22 }),
      ...mirroredPair({ dx: 0.32, y: 0.28, radius: 0.054, shape: "marquise", colorId: "sage", angleDeg: -15 }),
      ...mirroredPair({ dx: 0.21, y: 0.22, radius: 0.036, shape: "tight_coil", colorId: "gold", angleDeg: 0 }),
      // Lower wings + tails
      ...mirroredPair({ dx: 0.15, y: 0.52, radius: 0.058, shape: "teardrop", colorId: "mint", angleDeg: 45 }),
      ...mirroredPair({ dx: 0.19, y: 0.68, radius: 0.048, shape: "curved_teardrop_left", colorId: "sage", angleDeg: 80 }),
      ...mirroredPair({ dx: 0.16, y: 0.81, radius: 0.034, shape: "teardrop", colorId: "butter", angleDeg: 95 }),
      // Antennae
      ...mirroredPair({ dx: 0.08, y: 0.21, radius: 0.034, shape: "s_scroll", colorId: "gold", angleDeg: -55 }),
    ],
  }),

  // =========================================================================
  // PACK 3: CELEBRATIONS & GREETINGS (8 cards)
  // =========================================================================
  buildCard({
    id: "heart_wreath",
    title: "Heart Wreath",
    packId: "celebrations_greetings",
    packIndex: 1,
    defaultCardstock: "soft_blush",
    slots: [
      ...radialRing({
        cx: 0.5,
        cy: 0.48,
        count: 8,
        ringRadius: 0.24,
        coilRadius: 0.058,
        shape: "heart",
        colorId: ["crimson", "blush", "coral", "berry"],
        angleOffsetDeg: 90,
      }),
      ...radialRing({
        cx: 0.5,
        cy: 0.48,
        count: 4,
        ringRadius: 0.11,
        coilRadius: 0.036,
        shape: "tight_coil",
        colorId: "gold",
        startAngleDeg: -45,
      }),
    ],
  }),

  buildCard({
    id: "birthday_cake",
    title: "Birthday Cake",
    packId: "celebrations_greetings",
    packIndex: 2,
    defaultCardstock: "cream_cotton",
    slots: [
      // Bottom tier
      ...gridCluster({ cx: 0.5, cy: 0.72, rows: [5], spacingX: 0.12, spacingY: 0.08, radius: 0.048, shape: "square", colorId: ["blush", "ivory"] }),
      // Top tier
      ...gridCluster({ cx: 0.5, cy: 0.55, rows: [3], spacingX: 0.13, spacingY: 0.08, radius: 0.048, shape: "square", colorId: ["sky", "butter"] }),
      // Candles
      single(0.37, 0.39, 0.032, "marquise", "coral", 90),
      single(0.5, 0.37, 0.032, "marquise", "mint", 90),
      single(0.63, 0.39, 0.032, "marquise", "lavender", 90),
      // Flames
      single(0.37, 0.28, 0.032, "teardrop", "sunflower", -90),
      single(0.5, 0.25, 0.034, "teardrop", "marigold", -90),
      single(0.63, 0.28, 0.032, "teardrop", "sunflower", -90),
    ],
  }),

  buildCard({
    id: "festive_balloons",
    title: "Festive Balloons",
    packId: "celebrations_greetings",
    packIndex: 3,
    defaultCardstock: "cream_cotton",
    slots: [
      single(0.31, 0.3, 0.072, "teardrop", "coral", 90),
      single(0.5, 0.22, 0.078, "teardrop", "sky", 90),
      single(0.69, 0.31, 0.072, "teardrop", "sunflower", 90),
      single(0.41, 0.43, 0.064, "teardrop", "lavender", 90),
      single(0.59, 0.43, 0.064, "teardrop", "mint", 90),
      // Strings
      ...bezierStem({ p0: [0.35, 0.56], p1: [0.43, 0.68], p2: [0.5, 0.81], count: 3, radius: 0.028, shape: "s_scroll", colorId: "gold" }),
      ...bezierStem({ p0: [0.65, 0.56], p1: [0.57, 0.68], p2: [0.5, 0.81], count: 2, radius: 0.028, shape: "s_scroll", colorId: "gold" }),
      // Bow
      ...mirroredPair({ dx: 0.08, y: 0.82, radius: 0.04, shape: "teardrop", colorId: "crimson", angleDeg: 180 }),
    ],
  }),

  buildCard({
    id: "interlocking_rings",
    title: "Interlocking Rings",
    packId: "celebrations_greetings",
    packIndex: 4,
    defaultCardstock: "cream_cotton",
    slots: [
      ...radialRing({ cx: 0.39, cy: 0.48, count: 8, ringRadius: 0.17, coilRadius: 0.036, shape: "tight_coil", colorId: "gold" }),
      ...radialRing({ cx: 0.61, cy: 0.48, count: 8, ringRadius: 0.17, coilRadius: 0.036, shape: "tight_coil", colorId: "ivory" }),
      single(0.5, 0.25, 0.052, "diamond", "sky", 0, 2),
      single(0.5, 0.71, 0.048, "heart", "blush", 0, 2),
    ],
  }),

  buildCard({
    id: "starburst_congrats",
    title: "Starburst Congrats",
    packId: "celebrations_greetings",
    packIndex: 5,
    defaultCardstock: "midnight_navy",
    slots: [
      single(0.5, 0.48, 0.058, "tight_coil", "gold", 0, 3),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 8, ringRadius: 0.16, coilRadius: 0.046, shape: "diamond", colorId: ["sunflower", "coral"], layer: 2 }),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 8, ringRadius: 0.31, coilRadius: 0.048, shape: "marquise", colorId: ["ivory", "sky"], startAngleDeg: -67.5 }),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 4, ringRadius: 0.39, coilRadius: 0.03, shape: "tight_coil", colorId: "gold", startAngleDeg: -45 }),
    ],
  }),

  buildCard({
    id: "thank_you_bow",
    title: "Thank-You Bow",
    packId: "celebrations_greetings",
    packIndex: 6,
    defaultCardstock: "soft_blush",
    slots: [
      single(0.5, 0.44, 0.056, "tight_coil", "berry", 0, 3),
      // Upper bow loops
      ...mirroredPair({ dx: 0.16, y: 0.38, radius: 0.068, shape: "teardrop", colorId: "berry", angleDeg: 170 }),
      ...mirroredPair({ dx: 0.28, y: 0.34, radius: 0.054, shape: "loose_coil", colorId: "blush", angleDeg: 0 }),
      // Lower bow loops
      ...mirroredPair({ dx: 0.17, y: 0.5, radius: 0.064, shape: "teardrop", colorId: "crimson", angleDeg: 190 }),
      // Ribbon tails
      ...mirroredPair({ dx: 0.11, y: 0.65, radius: 0.052, shape: "curved_teardrop_left", colorId: "berry", angleDeg: 70 }),
      ...mirroredPair({ dx: 0.16, y: 0.78, radius: 0.044, shape: "marquise", colorId: "blush", angleDeg: 65 }),
      // Accent gems
      ...mirroredPair({ dx: 0.26, y: 0.63, radius: 0.032, shape: "tight_coil", colorId: "gold", angleDeg: 0 }),
    ],
  }),

  buildCard({
    id: "paper_boat",
    title: "Paper Boat",
    packId: "celebrations_greetings",
    packIndex: 7,
    defaultCardstock: "cream_cotton",
    slots: [
      // Sail
      single(0.5, 0.27, 0.056, "teardrop", "ivory", -90),
      ...mirroredPair({ dx: 0.1, y: 0.39, radius: 0.058, shape: "teardrop", colorId: "sky", angleDeg: -105 }),
      single(0.5, 0.43, 0.054, "diamond", "coral", 0),
      // Hull
      ...gridCluster({ cx: 0.5, cy: 0.58, rows: [5], spacingX: 0.125, spacingY: 0.08, radius: 0.048, shape: "square", colorId: ["cobalt", "indigo"] }),
      // Waves
      ...bezierStem({ p0: [0.15, 0.74], p1: [0.5, 0.7], p2: [0.85, 0.74], count: 5, radius: 0.038, shape: "s_scroll", colorId: ["sky", "teal"] }),
      ...bezierStem({ p0: [0.22, 0.84], p1: [0.5, 0.81], p2: [0.78, 0.84], count: 4, radius: 0.034, shape: "s_scroll", colorId: "mint" }),
    ],
  }),

  buildCard({
    id: "clinking_flutes",
    title: "Clinking Flutes",
    packId: "celebrations_greetings",
    packIndex: 8,
    defaultCardstock: "midnight_navy",
    slots: [
      // Left & right flute bowls
      ...mirroredPair({ dx: 0.13, y: 0.38, radius: 0.058, shape: "marquise", colorId: "butter", angleDeg: -72 }),
      ...mirroredPair({ dx: 0.18, y: 0.49, radius: 0.052, shape: "teardrop", colorId: "gold", angleDeg: 108 }),
      // Stems
      ...mirroredPair({ dx: 0.22, y: 0.63, radius: 0.032, shape: "marquise", colorId: "ivory", angleDeg: -72 }),
      ...mirroredPair({ dx: 0.25, y: 0.75, radius: 0.032, shape: "marquise", colorId: "ivory", angleDeg: -72 }),
      // Bases
      ...mirroredPair({ dx: 0.27, y: 0.83, radius: 0.044, shape: "marquise", colorId: "gold", angleDeg: 18 }),
      // Bubbles rising
      single(0.5, 0.26, 0.036, "loose_coil", "gold", 0),
      ...mirroredPair({ dx: 0.09, y: 0.18, radius: 0.03, shape: "tight_coil", colorId: "butter", angleDeg: 0 }),
      single(0.5, 0.13, 0.028, "tight_coil", "ivory", 0),
      ...mirroredPair({ dx: 0.22, y: 0.23, radius: 0.028, shape: "tight_coil", colorId: "blush", angleDeg: 0 }),
    ],
  }),

  // =========================================================================
  // PACK 4: SEASONS & SKIES (8 cards)
  // =========================================================================
  buildCard({
    id: "winter_snowflake",
    title: "Winter Snowflake",
    packId: "seasons_skies",
    packIndex: 1,
    defaultCardstock: "midnight_navy",
    slots: [
      single(0.5, 0.48, 0.048, "tight_coil", "ivory", 0, 2),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 6, ringRadius: 0.145, coilRadius: 0.044, shape: "diamond", colorId: "sky" }),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 6, ringRadius: 0.285, coilRadius: 0.052, shape: "marquise", colorId: "ivory" }),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 6, ringRadius: 0.23, coilRadius: 0.032, shape: "teardrop", colorId: "mint", startAngleDeg: -60 }),
    ],
  }),

  buildCard({
    id: "evergreen_tree",
    title: "Evergreen Tree",
    packId: "seasons_skies",
    packIndex: 2,
    defaultCardstock: "cream_cotton",
    slots: [
      // Star
      single(0.5, 0.15, 0.044, "diamond", "gold", 0, 2),
      // Tree tiers
      ...gridCluster({ cx: 0.5, cy: 0.47, rows: [1, 2, 3, 4, 5], spacingX: 0.12, spacingY: 0.095, radius: 0.046, shape: "teardrop", colorId: ["forest", "sage", "forest", "crimson", "forest", "gold"], angleDeg: -90 }),
      // Trunk
      single(0.5, 0.78, 0.046, "square", "cocoa", 0),
    ],
  }),

  buildCard({
    id: "harvest_pumpkin",
    title: "Harvest Pumpkin",
    packId: "seasons_skies",
    packIndex: 3,
    defaultCardstock: "kraft_brown",
    slots: [
      // Stem & tendril
      single(0.5, 0.26, 0.044, "curved_teardrop_right", "cocoa", -90),
      single(0.62, 0.29, 0.038, "s_scroll", "moss", -20),
      // Pumpkin ribs
      single(0.5, 0.55, 0.072, "marquise", "marigold", 90, 2),
      ...mirroredPair({ dx: 0.13, y: 0.55, radius: 0.072, shape: "marquise", colorId: "terracotta", angleDeg: 85 }),
      ...mirroredPair({ dx: 0.25, y: 0.56, radius: 0.062, shape: "loose_coil", colorId: "marigold", angleDeg: 0 }),
      // Autumn leaves at base
      ...mirroredPair({ dx: 0.2, y: 0.76, radius: 0.048, shape: "teardrop", colorId: "crimson", angleDeg: 15 }),
      single(0.5, 0.77, 0.044, "marquise", "moss", 0),
    ],
  }),

  buildCard({
    id: "crescent_moon_stars",
    title: "Crescent Moon & Stars",
    packId: "seasons_skies",
    packIndex: 4,
    defaultCardstock: "midnight_navy",
    slots: [
      ...arcChain({ cx: 0.52, cy: 0.48, count: 7, ringRadius: 0.24, coilRadius: 0.052, startDeg: 115, endDeg: 255, shape: "loose_coil", colorId: ["butter", "sunflower", "gold"] }),
      // Hanging stars
      single(0.66, 0.34, 0.046, "diamond", "gold", 0),
      single(0.75, 0.5, 0.038, "diamond", "ivory", 0),
      single(0.62, 0.58, 0.034, "diamond", "sunflower", 0),
      single(0.78, 0.27, 0.03, "tight_coil", "sky", 0),
      single(0.72, 0.68, 0.03, "tight_coil", "lavender", 0),
    ],
  }),

  buildCard({
    id: "pastel_rainbow",
    title: "Pastel Rainbow",
    packId: "seasons_skies",
    packIndex: 5,
    defaultCardstock: "cream_cotton",
    slots: [
      ...arcChain({ cx: 0.5, cy: 0.64, count: 7, ringRadius: 0.34, coilRadius: 0.044, startDeg: -175, endDeg: -5, shape: "tight_coil", colorId: "blush" }),
      ...arcChain({ cx: 0.5, cy: 0.64, count: 6, ringRadius: 0.24, coilRadius: 0.042, startDeg: -170, endDeg: -10, shape: "tight_coil", colorId: "butter" }),
      ...arcChain({ cx: 0.5, cy: 0.64, count: 5, ringRadius: 0.14, coilRadius: 0.038, startDeg: -165, endDeg: -15, shape: "tight_coil", colorId: "mint" }),
      // Fluffy clouds
      ...mirroredPair({ dx: 0.26, y: 0.72, radius: 0.058, shape: "loose_coil", colorId: "ivory", angleDeg: 0 }),
      ...mirroredPair({ dx: 0.15, y: 0.74, radius: 0.046, shape: "loose_coil", colorId: "ivory", angleDeg: 0 }),
    ],
  }),

  buildCard({
    id: "rainy_umbrella",
    title: "Rainy Umbrella",
    packId: "seasons_skies",
    packIndex: 6,
    defaultCardstock: "cream_cotton",
    slots: [
      // Canopy
      ...arcChain({ cx: 0.5, cy: 0.49, count: 7, ringRadius: 0.24, coilRadius: 0.052, startDeg: -170, endDeg: -10, shape: "teardrop", colorId: ["crimson", "coral", "sunflower", "mint", "sky", "cobalt", "lavender"], angleOffsetDeg: 180 }),
      // Handle
      ...bezierStem({ p0: [0.5, 0.5], p1: [0.5, 0.68], p2: [0.58, 0.8], count: 4, radius: 0.03, shape: "s_scroll", colorId: "cocoa" }),
      // Raindrops
      single(0.2, 0.22, 0.032, "teardrop", "sky", -90),
      single(0.36, 0.15, 0.032, "teardrop", "cobalt", -90),
      single(0.64, 0.16, 0.032, "teardrop", "sky", -90),
      single(0.8, 0.24, 0.032, "teardrop", "teal", -90),
      single(0.23, 0.68, 0.03, "teardrop", "sky", -90),
      single(0.77, 0.68, 0.03, "teardrop", "cobalt", -90),
    ],
  }),

  buildCard({
    id: "tropical_hibiscus",
    title: "Tropical Hibiscus",
    packId: "seasons_skies",
    packIndex: 7,
    defaultCardstock: "soft_blush",
    slots: [
      single(0.5, 0.46, 0.044, "tight_coil", "sunflower", 0, 3),
      ...radialRing({ cx: 0.5, cy: 0.46, count: 5, ringRadius: 0.16, coilRadius: 0.068, shape: "teardrop", colorId: "coral", angleOffsetDeg: 180, layer: 2 }),
      ...radialRing({ cx: 0.5, cy: 0.46, count: 5, ringRadius: 0.26, coilRadius: 0.048, shape: "curved_teardrop_left", colorId: "crimson", startAngleDeg: -54, angleOffsetDeg: 160 }),
      // Tropical leaves
      single(0.24, 0.72, 0.058, "marquise", "forest", -40),
      single(0.76, 0.72, 0.058, "marquise", "forest", 40),
      single(0.5, 0.78, 0.052, "marquise", "sage", 90),
    ],
  }),

  buildCard({
    id: "gingerbread_heart",
    title: "Gingerbread Heart",
    packId: "seasons_skies",
    packIndex: 8,
    defaultCardstock: "kraft_brown",
    slots: [
      single(0.5, 0.46, 0.066, "heart", "crimson", 0, 2),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 8, ringRadius: 0.21, coilRadius: 0.046, shape: "loose_coil", colorId: ["cocoa", "amber"] }),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 8, ringRadius: 0.32, coilRadius: 0.036, shape: "tight_coil", colorId: ["ivory", "mint"], startAngleDeg: -67.5 }),
      ...mirroredPair({ dx: 0.14, y: 0.79, radius: 0.042, shape: "s_scroll", colorId: "ivory", angleDeg: 15 }),
    ],
  }),

  // =========================================================================
  // PACK 5: ARTISAN MANDALAS (8 Master Tier cards — 27 to 44 coils)
  // =========================================================================
  buildCard({
    id: "geometric_lotus",
    title: "Geometric Lotus",
    packId: "artisan_mandalas",
    packIndex: 1,
    defaultCardstock: "cream_cotton",
    slots: [
      single(0.5, 0.5, 0.046, "tight_coil", "gold", 0, 3),
      ...radialRing({ cx: 0.5, cy: 0.5, count: 8, ringRadius: 0.125, coilRadius: 0.038, shape: "teardrop", colorId: "blush", angleOffsetDeg: 0, layer: 2 }),
      ...radialRing({ cx: 0.5, cy: 0.5, count: 8, ringRadius: 0.23, coilRadius: 0.046, shape: "marquise", colorId: "berry", startAngleDeg: -67.5 }),
      ...radialRing({ cx: 0.5, cy: 0.5, count: 8, ringRadius: 0.34, coilRadius: 0.048, shape: "teardrop", colorId: ["plum", "lavender"], angleOffsetDeg: 0 }),
      ...radialRing({ cx: 0.5, cy: 0.5, count: 4, ringRadius: 0.41, coilRadius: 0.032, shape: "diamond", colorId: "gold", startAngleDeg: -45 }),
    ],
  }),

  buildCard({
    id: "sun_moon_medallion",
    title: "Sun & Moon Medallion",
    packId: "artisan_mandalas",
    packIndex: 2,
    defaultCardstock: "midnight_navy",
    slots: [
      single(0.5, 0.48, 0.052, "tight_coil", "sunflower", 0, 3),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 8, ringRadius: 0.135, coilRadius: 0.036, shape: "diamond", colorId: ["gold", "sky"] }),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 12, ringRadius: 0.25, coilRadius: 0.04, shape: "marquise", colorId: ["marigold", "sunflower", "sky", "cobalt"] }),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 12, ringRadius: 0.365, coilRadius: 0.034, shape: "teardrop", colorId: ["gold", "ivory"], startAngleDeg: -75 }),
    ],
  }),

  buildCard({
    id: "peacock_plume",
    title: "Peacock Plume",
    packId: "artisan_mandalas",
    packIndex: 3,
    defaultCardstock: "cream_cotton",
    slots: [
      single(0.5, 0.34, 0.046, "tight_coil", "indigo", 0, 3),
      ...radialRing({ cx: 0.5, cy: 0.34, count: 6, ringRadius: 0.115, coilRadius: 0.036, shape: "teardrop", colorId: "teal", angleOffsetDeg: 0 }),
      ...radialRing({ cx: 0.5, cy: 0.34, count: 8, ringRadius: 0.22, coilRadius: 0.044, shape: "marquise", colorId: ["mint", "gold"] }),
      ...arcChain({ cx: 0.5, cy: 0.34, count: 9, ringRadius: 0.33, coilRadius: 0.04, shape: "teardrop", startDeg: -175, endDeg: -5, colorId: ["teal", "forest", "gold"] }),
      ...bezierStem({ p0: [0.5, 0.56], p1: [0.5, 0.72], p2: [0.5, 0.87], count: 4, radius: 0.028, shape: "marquise", colorId: "gold" }),
      ...mirroredPair({ dx: 0.11, y: 0.66, radius: 0.04, shape: "curved_teardrop_left", colorId: "teal", angleDeg: -30 }),
      ...mirroredPair({ dx: 0.1, y: 0.78, radius: 0.038, shape: "curved_teardrop_left", colorId: "forest", angleDeg: -30 }),
    ],
  }),

  buildCard({
    id: "mariners_compass",
    title: "Mariner's Compass",
    packId: "artisan_mandalas",
    packIndex: 4,
    defaultCardstock: "kraft_brown",
    slots: [
      single(0.5, 0.48, 0.046, "tight_coil", "gold", 0, 3),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 4, ringRadius: 0.135, coilRadius: 0.046, shape: "diamond", colorId: "cobalt", startAngleDeg: -90 }),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 4, ringRadius: 0.135, coilRadius: 0.036, shape: "diamond", colorId: "crimson", startAngleDeg: -45 }),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 4, ringRadius: 0.28, coilRadius: 0.056, shape: "marquise", colorId: "indigo", startAngleDeg: -90 }),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 4, ringRadius: 0.25, coilRadius: 0.042, shape: "teardrop", colorId: "gold", startAngleDeg: -45 }),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 12, ringRadius: 0.37, coilRadius: 0.03, shape: "tight_coil", colorId: ["ivory", "cobalt"] }),
    ],
  }),

  buildCard({
    id: "filigree_crest",
    title: "Filigree Crest",
    packId: "artisan_mandalas",
    packIndex: 5,
    defaultCardstock: "midnight_navy",
    slots: [
      single(0.5, 0.48, 0.05, "diamond", "gold", 0, 3),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 6, ringRadius: 0.13, coilRadius: 0.036, shape: "teardrop", colorId: "ivory", angleOffsetDeg: 0 }),
      ...mirroredPair({ dx: 0.14, y: 0.24, radius: 0.044, shape: "s_scroll", colorId: "gold", angleDeg: -30 }),
      ...mirroredPair({ dx: 0.14, y: 0.72, radius: 0.044, shape: "s_scroll", colorId: "gold", angleDeg: 30 }),
      ...mirroredPair({ dx: 0.26, y: 0.36, radius: 0.046, shape: "curved_teardrop_left", colorId: "sky", angleDeg: -40 }),
      ...mirroredPair({ dx: 0.26, y: 0.6, radius: 0.046, shape: "curved_teardrop_right", colorId: "sky", angleDeg: 40 }),
      ...mirroredPair({ dx: 0.33, y: 0.48, radius: 0.044, shape: "marquise", colorId: "gold", angleDeg: 0 }),
      single(0.5, 0.16, 0.044, "teardrop", "gold", -90),
      single(0.5, 0.8, 0.044, "teardrop", "gold", 90),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 10, ringRadius: 0.26, coilRadius: 0.03, shape: "tight_coil", colorId: "butter" }),
    ],
  }),

  buildCard({
    id: "celtic_blossom",
    title: "Celtic Blossom",
    packId: "artisan_mandalas",
    packIndex: 6,
    defaultCardstock: "cream_cotton",
    slots: [
      single(0.5, 0.48, 0.046, "square", "forest", 0, 3),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 4, ringRadius: 0.13, coilRadius: 0.046, shape: "heart", colorId: "sage", startAngleDeg: -90, angleOffsetDeg: 90 }),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 8, ringRadius: 0.24, coilRadius: 0.044, shape: "s_scroll", colorId: ["forest", "gold"] }),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 8, ringRadius: 0.35, coilRadius: 0.042, shape: "marquise", colorId: ["mint", "forest"], startAngleDeg: -67.5 }),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 8, ringRadius: 0.4, coilRadius: 0.028, shape: "tight_coil", colorId: "gold", startAngleDeg: -90 }),
    ],
  }),

  buildCard({
    id: "starlight_kaleidoscope",
    title: "Starlight Kaleidoscope",
    packId: "artisan_mandalas",
    packIndex: 7,
    defaultCardstock: "midnight_navy",
    slots: [
      single(0.5, 0.48, 0.046, "tight_coil", "ivory", 0, 3),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 6, ringRadius: 0.125, coilRadius: 0.036, shape: "diamond", colorId: ["lavender", "sky"] }),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 12, ringRadius: 0.23, coilRadius: 0.036, shape: "teardrop", colorId: ["blush", "lavender", "sky", "mint"] }),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 12, ringRadius: 0.345, coilRadius: 0.038, shape: "marquise", colorId: ["gold", "ivory", "blush"], startAngleDeg: -75 }),
      ...radialRing({ cx: 0.5, cy: 0.48, count: 6, ringRadius: 0.41, coilRadius: 0.03, shape: "diamond", colorId: "gold", startAngleDeg: -90 }),
    ],
  }),

  buildCard({
    id: "victorian_frame",
    title: "Victorian Frame",
    packId: "artisan_mandalas",
    packIndex: 8,
    defaultCardstock: "soft_blush",
    slots: [
      // Center medallion
      single(0.5, 0.5, 0.046, "tight_coil", "crimson", 0, 3),
      ...radialRing({ cx: 0.5, cy: 0.5, count: 6, ringRadius: 0.115, coilRadius: 0.036, shape: "teardrop", colorId: "blush", angleOffsetDeg: 180 }),
      // Top & bottom border
      ...bezierStem({ p0: [0.22, 0.18], p1: [0.5, 0.14], p2: [0.78, 0.18], count: 5, radius: 0.034, shape: "s_scroll", colorId: ["gold", "ivory"] }),
      ...bezierStem({ p0: [0.22, 0.82], p1: [0.5, 0.86], p2: [0.78, 0.82], count: 5, radius: 0.034, shape: "s_scroll", colorId: ["gold", "ivory"] }),
      // Left & right border
      ...bezierStem({ p0: [0.16, 0.3], p1: [0.14, 0.5], p2: [0.16, 0.7], count: 5, radius: 0.034, shape: "marquise", colorId: ["plum", "gold"] }),
      ...bezierStem({ p0: [0.84, 0.3], p1: [0.86, 0.5], p2: [0.84, 0.7], count: 5, radius: 0.034, shape: "marquise", colorId: ["plum", "gold"] }),
      // Four ornate corners
      ...mirroredPair({ dx: 0.32, y: 0.22, radius: 0.042, shape: "diamond", colorId: "crimson", angleDeg: 0 }),
      ...mirroredPair({ dx: 0.32, y: 0.78, radius: 0.042, shape: "diamond", colorId: "crimson", angleDeg: 0 }),
      // Inner side accents
      ...mirroredPair({ dx: 0.22, y: 0.5, radius: 0.038, shape: "heart", colorId: "gold", angleDeg: 0 }),
    ],
  }),
];

export const CARD_BY_ID: Record<string, CardDefinition> = Object.fromEntries(
  CARD_LIBRARY.map((c) => [c.id, c]),
);

export function getCardsByPack(packId: PackId): CardDefinition[] {
  return CARD_LIBRARY.filter((c) => c.packId === packId).sort(
    (a, b) => a.packIndex - b.packIndex,
  );
}
