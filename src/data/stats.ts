import type {
  ClassStatBonus,
  StatCostTable,
  StatPerPoint,
  StatValues,
} from '../progression/rules/stats';

/** Stat raise cost: 1 point below 10, 2 below 20, 3 from 20; no raise at 99 (RO-style). */
export const STAT_COST: StatCostTable = {
  thresholds: [10, 20],
  costs: [1, 2, 3],
  maxValue: 99,
};

/**
 * What one effective stat point (value - 1) does for every class. Fractions: 0.015 = 1.5 %.
 * Numbers also in docs/design-numbers.md "Stats (phase 43)".
 */
export const STAT_PER_POINT: StatPerPoint = {
  strDamage: 0.015,
  agiSpeed: 0.015,
  vitMaxHp: 6,
  vitRegenPerSecond: 0.1,
  intXpGain: 0.02,
  dexCooldown: 0.015,
  lukPickupRadius: 0.05,
};

/** The Knight's starting stats. */
export const KNIGHT_BASE_STATS: StatValues = { str: 5, agi: 2, vit: 5, int: 1, dex: 2, luk: 1 };

/** The Knight's own extras per effective point: +3 % physical damage per STR, 0.3 contact cut per VIT. */
export const KNIGHT_STAT_BONUS: ClassStatBonus = {
  strPhysicalDamage: 0.03,
  vitContactCut: 0.3,
};

/** The class bonus of a class with none. */
export const NO_CLASS_BONUS: ClassStatBonus = { strPhysicalDamage: 0, vitContactCut: 0 };

/** Phaser key names that spend a point on STR AGI VIT INT DEX LUK (keys 5 6 7 8 9 0), in that order. */
export const STAT_KEY_NAMES = ['FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'ZERO'] as const;

/**
 * The stat row on the level-up overlay (px in the 960 x 540 canvas): the `Points: N` line, the six
 * buttons (label and cost on two lines) centred under the reroll/banish bar, and their look.
 */
export const STAT_ROW = {
  pointsY: 432,
  /** Dark band behind the row, full width to the canvas bottom, hiding the HUD lists. */
  bandMarginAbovePx: 16,
  bandAlpha: 0.85,
  buttonCenterY: 485,
  buttonWidth: 100,
  buttonHeight: 44,
  gapPx: 12,
  labelFontPx: 16,
  costFontPx: 14,
  pointsFontPx: 16,
  enabledColor: '#ffffff',
  disabledColor: '#777777',
  fillColor: 0x2a3042,
  disabledFillColor: 0x1a1d28,
  strokeColor: 0x8a93ad,
} as const;

/** The stat lines on the pause overlay: first line y, line height and font size (px). */
export const STAT_PAUSE_LINES = {
  firstY: 345,
  lineHeight: 22,
  fontPx: 16,
} as const;
