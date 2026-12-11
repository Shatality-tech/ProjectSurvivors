import { ELEMENT_PALETTE } from './elements';

/** Game-feel numbers (design-numbers §9). Times are run-clock ms except the shake (see FeelSystem). */
export const FEEL = {
  flashMs: 80,
  /** How long an enemy flashes in a skill's colour when a skill marks it (Provoke). */
  statusFlashMs: 200,
  flashColor: 0xffffff,
  damageNumberPoolSize: 60,
  damageNumberLifetimeMs: 600,
  damageNumberFadeStartMs: 300,
  /** Peak height of the RO-style hop arc and sideways drift over the lifetime. */
  damageNumberHopPx: 28,
  /** Each further number shown for the same enemy in the same frame (multi-hit) starts this many px higher. */
  damageNumberStackOffsetPx: 10,
  damageNumberDriftPx: 14,
  damageNumberColor: 0xffffff,
  damageNumberBossColor: 0xffd84a,
  /** Font size the digit glyphs are rasterised at in BootScene (the bitmap font then draws 1:1). */
  damageNumberFontPx: 14,
  hurtShakeMs: 200,
  hurtShakeIntensity: 0.006,
} as const;

/** Temporary look of the charge wind-up: a ground line along the locked dash and a pulsing tint on the enemy. */
export const CHARGE_LOOK = {
  lineColor: 0xff5a2a,
  lineAlpha: 0.7,
  lineWidthPx: 4,
  pulseColor: 0xff7040,
  /** The tint is on during the first half of each period. */
  pulsePeriodMs: 200,
} as const;

/**
 * Temporary looks of boss skills (art replaces them in phase 40): the red ground telegraph, the
 * gold glow of the Golden Shell and the red flash of Power Up. Pulses are on during the first half
 * of each period (run-clock ms).
 */
export const BOSS_LOOK = {
  telegraphColor: 0xff3030,
  telegraphAlpha: 0.35,
  /** Slots of the telegraph pool; one boss shows one at a time, later bosses may show several. */
  telegraphPoolSize: 8,
  glowShellColor: 0xffd23a,
  glowPowerUpColor: 0xff3030,
  glowAlpha: 0.7,
  /** Glow image size around the boss, px. */
  glowSizePx: 160,
  glowPulsePeriodMs: 200,
  /** "Break!" text over the boss when its break bar fills. */
  breakText: 'Break!',
  breakTextShownMs: 1000,
  breakTextFontPx: 22,
  breakTextColor: '#ffd34d',
  breakTextOffsetY: 8,
  breakTextDepth: 6,
} as const;

/** Temporary look of the Fire Wall: three flame pillars along the wall that flicker (art replaces it in phase 40). */
export const FIRE_WALL_LOOK = {
  /** RO's three pillars: each wall shows this many, spread over its length. */
  pillarsPerWall: 3,
  /** Flame colours of a pillar (fire palette). */
  pillarColor: ELEMENT_PALETTE.fire.main,
  pillarCoreColor: ELEMENT_PALETTE.fire.light,
  pillarWidthPx: 28,
  pillarHeightPx: 44,
  /** Alpha swings between these two on a fixed period (run clock, no RNG); each pillar is offset in phase. */
  flickerAlphaMin: 0.55,
  flickerAlphaMax: 0.95,
  flickerPeriodMs: 240,
} as const;

/** Temporary look of the player's statuses: an icon row above the player and a burn tint. */
export const PLAYER_STATUS_LOOK = {
  /** One icon per status. */
  iconPoolSize: 4,
  iconSpacingPx: 14,
  /** Gap between the sprite top and the icons' bottom edge. */
  iconGapPx: 6,
  iconSizePx: 10,
  burnTint: ELEMENT_PALETTE.fire.main,
  slowColor: ELEMENT_PALETTE.water,
  burnColor: ELEMENT_PALETTE.fire,
  curseColor: ELEMENT_PALETTE.shadow,
} as const;
