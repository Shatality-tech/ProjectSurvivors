/** Start button of the menu: centre and size in game coordinates (960x540). */
export const MENU_START_BUTTON = { x: 480, y: 300, width: 220, height: 56 } as const;

/** Character cards on the menu: centre y, size and the distance between card centres (x 195..765). */
export const MENU_CARDS = { y: 190, width: 170, height: 140, spacing: 190 } as const;

/**
 * Level-up cards (px): size, gap between cards, inner padding, title font (shrinks from `titleFontPx`
 * to `minTitleFontPx` in `titleFontStepPx` steps, then wraps), effect font, and where the title
 * centre and the effect top sit below the card top.
 */
export const LEVEL_UP_CARDS = {
  width: 240,
  height: 180,
  gap: 30,
  padding: 16,
  titleFontPx: 24,
  minTitleFontPx: 14,
  titleFontStepPx: 2,
  effectFontPx: 16,
  titleCenterFromTop: 40,
  effectTopFromTop: 66,
  /** Card width and gap when the evolution card makes it four cards (4 x 200 + 3 x 16 = 848 <= 960). */
  fourCardWidth: 200,
  fourCardGap: 16,
  /** Stroke of the highlighted evolution card (gold, `UI_COLORS.cardSelected`). */
  evolutionStrokePx: 3,
} as const;

/** Menu and HUD colours. */
export const UI_COLORS = {
  buttonFill: 0x3a6ea5,
  buttonFillHover: 0x4f8bc9,
  hintText: '#b0b4c0',
  hpFill: 0xe04848,
  xpFill: 0x5cff8a,
  bossHp: 0xe04848,
  breakFill: 0xffd34d,
  breakBroken: 0xffffff,
  barBack: 0x000000,
  cardFill: 0x22304a,
  cardSelected: 0xffd34d,
  cardLockedAlpha: 0.4,
} as const;

/**
 * Reroll / banish line under the level-up cards: y offset below the card bottom edge (cards are
 * centred on the canvas), gap between the two buttons, font, text colours and the red border the
 * normal cards get while banish is armed.
 */
export const LEVEL_UP_CONTROLS_BAR = {
  yBelowCards: 28,
  gapPx: 40,
  fontPx: 18,
  enabledColor: '#ffffff',
  disabledColor: '#777777',
  armedColor: '#ff5050',
  armedCardStroke: 0xff4040,
} as const;

/**
 * The damage table on the run-end screen: most rows listed before the rest is summed into `Other`,
 * the header and row font sizes, the line height of a row and the y positions (px from the top at
 * 540 px height) of the header and the first row.
 */
export const END_SCREEN_DAMAGE = {
  maxRows: 8,
  headerFontPx: 18,
  rowFontPx: 16,
  rowHeightPx: 18,
  headerY: 235,
  firstRowY: 260,
} as const;
