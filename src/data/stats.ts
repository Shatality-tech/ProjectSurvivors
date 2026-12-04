import type {
  ClassStatBonus,
  StatCostTable,
  StatPerPoint,
  StatStepTable,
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
  strKnockback: 0.02,
  intDuration: 0.02,
  lukCrit: 0.01,
};

/**
 * The every-10 bonus per stat (slice 43b): STR +4 % damage, AGI +4 % move speed, VIT +20 max HP,
 * INT +4 % XP gain, DEX -4 % cooldown, LUK +2 % crit chance, for each full 10 of the value.
 */
export const STAT_STEP: StatStepTable = {
  every: 10,
  str: 0.04,
  agi: 0.04,
  vit: 20,
  int: 0.04,
  dex: 0.04,
  luk: 0.02,
};

/** Crits: damage multiplier, damage number scale and the starburst behind it (temporary look). */
export const CRIT = {
  multiplier: 1.5,
  numberScale: 1.3,
  burstSizePx: 28,
  burstColor: 0xffb030,
  /** The burst pops in from this scale to 1 over `burstPopMs`. */
  burstStartScale: 0.4,
  burstPopMs: 120,
} as const;

/** The Knight's starting stats. */
export const KNIGHT_BASE_STATS: StatValues = { str: 5, agi: 2, vit: 5, int: 1, dex: 2, luk: 1 };

/**
 * The Knight's own extras per effective point: +3 % physical damage and +2 % melee range/area per
 * STR, 0.3 contact cut per VIT.
 */
export const KNIGHT_STAT_BONUS: ClassStatBonus = {
  strPhysicalDamage: 0.03,
  vitContactCut: 0.3,
  strMeleeArea: 0.02,
};

/** The class bonus of a class with none. */
export const NO_CLASS_BONUS: ClassStatBonus = {
  strPhysicalDamage: 0,
  vitContactCut: 0,
  strMeleeArea: 0,
};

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
