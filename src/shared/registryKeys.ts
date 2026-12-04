/** Keys of values BootScene puts in the game-wide registry for later scenes to read. */
export const REGISTRY_KEYS = {
  /** `Record<textureKey, sheetFrame>`: which sheet frame each art texture was drawn from. */
  artSourceFrames: 'artSourceFrames',
  /** Letter spacing (px, negative) that undoes the padding of the damage digit font cells. */
  damageLetterSpacing: 'damageLetterSpacing',
  /** The same for the larger crit digit font. */
  damageCritLetterSpacing: 'damageCritLetterSpacing',
} as const;
