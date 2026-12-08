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
