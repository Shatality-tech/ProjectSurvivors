/** Start button of the menu: centre and size in game coordinates (960x540). */
export const MENU_START_BUTTON = { x: 480, y: 300, width: 220, height: 56 } as const;

/** Character cards on the menu: centre y, size and the distance between card centres (x 195..765). */
export const MENU_CARDS = { y: 190, width: 170, height: 140, spacing: 190 } as const;

/** Menu and HUD colours. */
export const UI_COLORS = {
  buttonFill: 0x3a6ea5,
  buttonFillHover: 0x4f8bc9,
  hintText: '#b0b4c0',
  hpFill: 0xe04848,
  xpFill: 0x5cff8a,
  barBack: 0x000000,
  cardFill: 0x22304a,
  cardSelected: 0xffd34d,
  cardLockedAlpha: 0.4,
} as const;
