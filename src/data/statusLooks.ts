import type { StatusTintColors } from '../feel/rules/statusLooks';
import { ELEMENT_PALETTE } from './elements';

/** How enemy statuses look (docs/slices/15-status-looks.md). Times are run-clock ms, sizes px. */
export const STATUS_LOOKS = {
  /** Tint per status (freeze > poison > burn > blind). */
  tints: {
    freeze: ELEMENT_PALETTE.water.light,
    poison: ELEMENT_PALETTE.poison.main,
    burn: ELEMENT_PALETTE.fire.main,
    blind: ELEMENT_PALETTE.shadow.dark,
  } satisfies StatusTintColors,
  /** Gap between a sprite's top edge and the bottom of a head icon. */
  headGapPx: 6,
  /** How far the snare ring sits above the sprite's bottom edge. */
  snareRaisePx: 4,
  /** Stun stars: frames per cycle and ms per frame. */
  starFrameCount: 4,
  starFrameMs: 100,
  /** Zzz bob: period and amplitude. */
  sleepBobPeriodMs: 1000,
  sleepBobPx: 2,
  /** Ice block fill opacity (outline and highlights are opaque). */
  iceFillAlpha: 0.45,
  /** Stun star texture: size, star size, orbit radii. */
  starTextureWidth: 24,
  starTextureHeight: 10,
  starSizePx: 4,
  starOrbitRadiusX: 10,
  starOrbitRadiusY: 3,
  /** Stars on the far half of the orbit are drawn this transparent. */
  starFarAlpha: 0.6,
  starColor: ELEMENT_PALETTE.fire.light,
  /** Provoke mark texture (square) and colours. */
  markSizePx: 10,
  markColor: 0xe02a2a,
  markOutline: 0x3a0a0a,
  /** Zzz texture size and colours. */
  sleepTextureWidth: 20,
  sleepTextureHeight: 14,
  sleepColor: 0xffffff,
  sleepOutline: 0x2a2a4a,
  /** Snare ring: size as a fraction of the enemy draw size, and colours. */
  snareWidthScale: 0.9,
  snareHeightScale: 0.3,
  snareColor: ELEMENT_PALETTE.earth.main,
  snareNotchColor: ELEMENT_PALETTE.earth.dark,
  /** Ice block colours. */
  iceFill: ELEMENT_PALETTE.water.light,
  iceOutline: ELEMENT_PALETTE.water.main,
  iceHighlight: 0xffffff,
  /** Ice highlight strokes (top-left), as rectangles in px. */
  iceHighlightStrokes: [
    { x: 3, y: 3, width: 1, height: 6 },
    { x: 3, y: 3, width: 6, height: 1 },
    { x: 5, y: 5, width: 1, height: 3 },
  ],
  snareLineWidth: 2,
  sleepOutlineWidth: 2,
  /** The three Zs of the Zzz, small to large: font size and the text position (baseline) in the texture. */
  sleepLetters: [
    { sizePx: 7, x: 1, baselineY: 13 },
    { sizePx: 8, x: 7, baselineY: 11 },
    { sizePx: 10, x: 12, baselineY: 9 },
  ],
  /** Provoke mark: corner arc radius as a fraction of the texture size, and the line widths. */
  markReachScale: 0.4,
  markOutlineWidth: 3,
  markLineWidth: 1.5,
} as const;
