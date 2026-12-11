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
  /** Resting tint of this sprite (a boss's gold), or absent for none. */
  readonly tint?: number;
}

/** Player art (wizard); it looks right (owner, 2026-12-11). */
export const PLAYER_ART: SpriteArt = { frame: 84, size: 32, facesRight: true };

/** Player art (knight): the armoured knight tile; it looks right (owner, 2026-12-11). */
export const KNIGHT_ART: SpriteArt = { frame: 96, size: 32, facesRight: true };

/** Enemy art per type (slime, ghost, cyclops, demon). */
export const ENEMY_ART: Readonly<Record<EnemyId, SpriteArt>> = {
  walker: { frame: 108, size: 32, facesRight: false },
  swarmer: { frame: 121, size: 24, facesRight: false },
  brute: { frame: 109, size: 48, facesRight: true },
  boss: { frame: 110, size: 80, facesRight: true },
  // Prontera Culvert (temporary looks until phase 40): the rat, the spider, a bigger spider.
  tarou: { frame: 123, size: 32, facesRight: false },
  thiefBug: { frame: 122, size: 24, facesRight: false },
  thiefBugMale: { frame: 122, size: 48, facesRight: false },
  goldenThiefBug: { frame: 122, size: 80, facesRight: false, tint: 0xe0b030 },
  // Payon Forest (temporary looks until phase 40): the tinted slime, the grey beast, the furry brute.
  spore: { frame: 108, size: 32, facesRight: false, tint: 0xc8783c },
  wolf: { frame: 124, size: 24, facesRight: false },
  bigfoot: { frame: 111, size: 48, facesRight: false },
};

/** Orbit blade art (sword). The tile points up; each blade is rotated to point away from the player. */
export const ORBIT_BLADE_ART = { frame: 104, size: 28 } as const;

/**
 * Bash's temporary looks: the sword tile (blade points up) swung at the player and the white slash
 * streaks tile drawn at the target. Both are sheet frames pre-scaled to `*Size` px.
 */
export const STRIKE_LOOK_ART = {
  swordFrame: 104,
  swordSize: 32,
  slashFrame: 62,
  slashSize: 32,
  /** Bright yellow, so the streaks stand out from the white impact starburst under them. */
  slashTint: 0xffe600,
} as const;

/**
 * The line kind's two white boot textures, in px: the thrust streak (wide base at the left, tip at
 * the right; its width is scaled to the thrust length) and the blade wave crescent. The streak is
 * drawn `thrustThicknessScale` times thicker than its texture so it reads at full size.
 */
export const LINE_ART = {
  thrustWidth: 64,
  thrustHeight: 8,
  thrustThicknessScale: 1.5,
  waveWidth: 26,
  waveHeight: 48,
} as const;

/**
 * Icon over the player's head while a buff skill is active, per buff skill (sheet frame, px). A
 * `tint` recolours the frame (a temporary look: Frenzy is Endure's shield in red).
 */
export const BUFF_ICON_ART: Readonly<
  Record<'endure' | 'frenzy', { frame: number; size: number; tint?: number }>
> = {
  endure: { frame: 102, size: 24 },
  frenzy: { frame: 102, size: 24, tint: 0xe02a2a },
};

/**
 * Ground: the dirt tile (0) with a few variants (12, 24) in a fixed 16 x 16 table, so no RNG is
 * involved. Each tile is drawn at `drawnTileSize` px, giving a 512 px texture the TileSprite repeats.
 */
export const GROUND_ART = {
  tileFrames: [0, 12, 24],
  /**
   * Exact RGB swaps of the forest ground (`GROUND_RECOLORS.forest`): the pack's brown floor, rock
   * outline and rock highlight become a dark forest green. Greys stay.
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

/** The grounds a stage can use; one texture each. */
export type GroundId = 'culvert' | 'forest';

/**
 * Exact RGB swaps of the culvert ground (owner, 2026-12-11): the pack's red-brown floor, rock outline
 * and rock highlight become a cool sewer-stone grey, closer to RO's Prontera Culvert.
 */
const CULVERT_RECOLOR: readonly { readonly from: number; readonly to: number }[] = [
  { from: 0x763b36, to: 0x6b6e70 },
  { from: 0x3f2631, to: 0x2e3034 },
  { from: 0xbd6c4a, to: 0x8c9094 },
];

/** RGB swaps applied to each ground at boot. */
export const GROUND_RECOLORS: Readonly<
  Record<GroundId, readonly { readonly from: number; readonly to: number }[]>
> = {
  culvert: CULVERT_RECOLOR,
  forest: GROUND_ART.recolor,
};

/**
 * The Fire Bolt (skill id 'fireBolt'): a generated pixel sprite pointing right (+x), 8 x 6 pixels drawn
 * at `pixelSize` px each, giving the 16 x 12 texture `projectile-fireBolt`. Letters index `palette`,
 * `.` is transparent.
 */
export const FIRE_BOLT_ART = {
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

/** Re-exported so art data and its tests find the dead zone next to the other art numbers. */
export { FACING_DEAD_ZONE_PX } from '../player/rules/facing';
