/** Game-feel numbers (design-numbers §9). Times are run-clock ms except the shake (see FeelSystem). */
export const FEEL = {
  flashMs: 80,
  flashColor: 0xffffff,
  damageNumberPoolSize: 60,
  damageNumberLifetimeMs: 600,
  damageNumberFadeStartMs: 300,
  damageNumberRisePx: 30,
  damageNumberColor: 0xffffff,
  damageNumberBossColor: 0xffd84a,
  /** Font size the digit glyphs are rasterised at in BootScene (the bitmap font then draws 1:1). */
  damageNumberFontPx: 14,
  hurtShakeMs: 200,
  hurtShakeIntensity: 0.006,
} as const;
