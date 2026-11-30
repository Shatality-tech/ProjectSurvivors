import type { EnemyId } from './enemies';
import { GEM } from './gems';

/** The Kenney Tiny Dungeon sheet (CC0): 12 x 11 tiles of 16 px, no spacing, 132 frames. */
export const SHEET = {
  key: 'dungeon',
  path: 'assets/kenney-tiny-dungeon/tilemap_packed.png',
  tileSize: 16,
  frameCount: 132,
} as const;

/** One sprite's art: a sheet frame drawn at `size` px, and which way the unflipped tile looks. */
export interface SpriteArt {
  /** Tile index in the sheet, row-major from 0. */
  readonly frame: number;
  /** Drawn size in px (square). `size / 2 - bodyRadius` is the whole-pixel body offset. */
  readonly size: number;
  /** True if the unflipped tile faces right. */
  readonly facesRight: boolean;
}

/** Player art (wizard). */
export const PLAYER_ART: SpriteArt = { frame: 84, size: 32, facesRight: false };

/** Enemy art per type (slime, ghost, cyclops, demon). */
export const ENEMY_ART: Readonly<Record<EnemyId, SpriteArt>> = {
  walker: { frame: 108, size: 32, facesRight: false },
  swarmer: { frame: 121, size: 24, facesRight: false },
  brute: { frame: 109, size: 48, facesRight: true },
  boss: { frame: 110, size: 80, facesRight: true },
};

/** Orbit blade art (sword). The tile points up; each blade is rotated to point away from the player. */
export const ORBIT_BLADE_ART = { frame: 104, size: 28 } as const;

/**
 * Ground: the dirt tile (0) with a few variants (12, 24) in a fixed 16 x 16 table, so no RNG is
 * involved. Each tile is drawn at `drawnTileSize` px, giving a 512 px texture the TileSprite repeats.
 */
export const GROUND_ART = {
  tileFrames: [0, 12, 24],
  /**
   * Exact RGB swaps applied to the drawn ground at boot: the pack's brown floor, rock outline and
   * rock highlight become a dark forest green (owner choice). Greys stay.
   */
  recolor: [
    { from: 0x763b36, to: 0x2c4a34 },
    { from: 0x3f2631, to: 0x1a2c22 },
    { from: 0xbd6c4a, to: 0x4a6e46 },
  ] as readonly { readonly from: number; readonly to: number }[],
  drawnTileSize: 32,
  layout: [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 24, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 24, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 24, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 12, 0],
    [0, 24, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 12, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 24, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 24, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 12, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 24, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 12, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 24, 0, 0, 0, 0, 0, 0, 0],
    [12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  ],
} as const;

/**
 * The Fireball (weapon id 'bolt'): a generated pixel sprite pointing right (+x), 8 x 6 pixels drawn
 * at `pixelSize` px each, giving the 16 x 12 texture `projectile-bolt`. Letters index `palette`,
 * `.` is transparent.
 */
export const FIREBALL_ART = {
  pixelSize: 2,
  palette: { D: 0x3f2631, R: 0xc8402c, O: 0xff8a2a, Y: 0xffe066 } as Readonly<
    Record<string, number>
  >,
  rows: [
    '...RRO..',
    '.RROOYO.',
    'ROOYYYYO',
    'ROOYYYYO',
    '.RROOYO.',
    '...RRO..',
  ] as readonly string[],
};

/** Gem diamond: the fill stays `GEM.color`, with a 1 px outline in this colour. */
export const GEM_ART = { outline: 0x143a5a, fill: GEM.color } as const;

/** Registry key: `Record<textureKey, sheetFrame>` written by Boot, read by `state()`. */
export const ART_SOURCE_FRAMES_KEY = 'artSourceFrames';

/** Re-exported so art data and its tests find the dead zone next to the other art numbers. */
export { FACING_DEAD_ZONE_PX } from '../player/rules/facing';
