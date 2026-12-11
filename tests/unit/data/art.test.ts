import { describe, expect, it } from 'vitest';
import {
  ENEMY_ART,
  GEM_ART,
  GROUND_ART,
  GROUND_RECOLORS,
  KNIGHT_ART,
  ORBIT_BLADE_ART,
  PLAYER_ART,
  SHEET,
} from '../../../src/data/art';
import { ENEMIES, type EnemyId } from '../../../src/data/enemies';
import { PLAYER } from '../../../src/data/player';

// Slice 11 AC-1 (docs/slices/11-art.md): art data is valid.

const ENEMY_IDS: EnemyId[] = ['walker', 'swarmer', 'brute', 'boss'];
// Slice 15 adds three stage 1 enemy ids; the creature checks below stay on the original four.
const ALL_ENEMY_IDS: EnemyId[] = [
  ...ENEMY_IDS,
  'tarou',
  'thiefBug',
  'thiefBugMale',
  'goldenThiefBug', // slice 16: the stage 1 boss
  'spore', // slice 17: Payon Forest
  'wolf',
  'bigfoot',
];
const creatures: { name: string; art: { frame: number; size: number }; radius: number }[] = [
  { name: 'player', art: PLAYER_ART, radius: PLAYER.radius },
  ...ENEMY_IDS.map((id) => ({ name: id, art: ENEMY_ART[id], radius: ENEMIES[id].radius })),
];

describe('AC-1: art data', () => {
  it('AC-1: the sheet is 132 frames of 16 px', () => {
    expect(SHEET.frameCount).toBe(132);
    expect(SHEET.tileSize).toBe(16);
  });

  it('AC-1: ENEMY_ART has one entry per enemy type (all 11)', () => {
    expect(Object.keys(ENEMY_ART).sort()).toEqual([...ALL_ENEMY_IDS].sort());
  });

  it('AC-1: every entry has an integer frame in 0..131 and a positive integer size', () => {
    const all = [...creatures.map((c) => c.art), ORBIT_BLADE_ART];
    for (const art of all) {
      expect(Number.isInteger(art.frame)).toBe(true);
      expect(art.frame).toBeGreaterThanOrEqual(0);
      expect(art.frame).toBeLessThanOrEqual(131);
      expect(Number.isInteger(art.size)).toBe(true);
      expect(art.size).toBeGreaterThan(0);
    }
  });

  it('AC-1: player and the 4 enemy types use 5 distinct frames', () => {
    expect(new Set(creatures.map((c) => c.art.frame)).size).toBe(5);
  });

  it('AC-1: size is within [2r, 2r + 12] and size - 2r is even', () => {
    for (const { name, art, radius } of creatures) {
      expect(art.size, name).toBeGreaterThanOrEqual(2 * radius);
      expect(art.size, name).toBeLessThanOrEqual(2 * radius + 12);
      expect((art.size - 2 * radius) % 2, name).toBe(0);
    }
  });

  it('AC-1: mapping matches the approved table', () => {
    expect([PLAYER_ART.frame, PLAYER_ART.size]).toEqual([84, 32]);
    expect([ENEMY_ART.walker.frame, ENEMY_ART.walker.size]).toEqual([108, 32]);
    expect([ENEMY_ART.swarmer.frame, ENEMY_ART.swarmer.size]).toEqual([121, 24]);
    expect([ENEMY_ART.brute.frame, ENEMY_ART.brute.size]).toEqual([109, 48]);
    expect([ENEMY_ART.boss.frame, ENEMY_ART.boss.size]).toEqual([110, 80]);
    expect([ORBIT_BLADE_ART.frame, ORBIT_BLADE_ART.size]).toEqual([104, 28]);
  });

  it('AC-1: Payon Forest art (slice 17): spore 108 at 32 tinted 0xc8783c, wolf 124 at 24, bigfoot 111 at 48', () => {
    expect([ENEMY_ART.spore.frame, ENEMY_ART.spore.size]).toEqual([108, 32]);
    expect(ENEMY_ART.spore.tint).toBe(0xc8783c);
    expect([ENEMY_ART.wolf.frame, ENEMY_ART.wolf.size]).toEqual([124, 24]);
    expect([ENEMY_ART.bigfoot.frame, ENEMY_ART.bigfoot.size]).toEqual([111, 48]);
  });

  // Owner, 2026-12-11: the wizard tile looks right (it was read as left in slice 11).
  it('AC-1: facesRight per the plan (wizard, cyclops, demon right; slime, ghost left)', () => {
    expect(PLAYER_ART.facesRight).toBe(true);
    expect(ENEMY_ART.walker.facesRight).toBe(false);
    expect(ENEMY_ART.swarmer.facesRight).toBe(false);
    expect(ENEMY_ART.brute.facesRight).toBe(true);
    expect(ENEMY_ART.boss.facesRight).toBe(true);
  });

  it('Regression (owner, 2026-12-11): the Knight tile faces right, so walking right does not mirror it', () => {
    expect(KNIGHT_ART.facesRight).toBe(true);
  });
});

describe('AC-1: ground layout', () => {
  // Accepts a 16x16 table (rows of 16) or a flat list of 256.
  const rows: number[][] = Array.isArray(GROUND_ART.layout[0])
    ? (GROUND_ART.layout as unknown as number[][])
    : Array.from({ length: 16 }, (_, row) =>
        (GROUND_ART.layout as unknown as number[]).slice(row * 16, row * 16 + 16),
      );
  const cells = rows.flat();

  it('AC-1: the table is 16 x 16', () => {
    expect(rows).toHaveLength(16);
    for (const row of rows) expect(row).toHaveLength(16);
    expect(cells).toHaveLength(256);
  });

  it('AC-1: tile frames are {0, 12, 24}', () => {
    expect([...GROUND_ART.tileFrames].sort((a, b) => a - b)).toEqual([0, 12, 24]);
    for (const frame of cells) expect([0, 12, 24]).toContain(frame);
  });

  it('AC-1: at least 90% of the tiles are frame 0', () => {
    const plain = cells.filter((frame) => frame === 0).length;
    expect(plain / cells.length).toBeGreaterThanOrEqual(0.9);
  });

  it('AC-1: the drawn tile size is 32 px', () => {
    expect(GROUND_ART.drawnTileSize).toBe(32);
  });
});

describe('AC-7: recoloured ground and gem', () => {
  const recolor = GROUND_ART.recolor as readonly { from: number; to: number }[];

  it('AC-7: recolor has exactly the three spec mappings', () => {
    expect(recolor.map(({ from, to }) => [from, to])).toEqual(
      expect.arrayContaining([
        [0x763b36, 0x2c4a34],
        [0x3f2631, 0x1a2c22],
        [0xbd6c4a, 0x4a6e46],
      ]),
    );
    expect(recolor).toHaveLength(3);
  });

  it('AC-7: recolor targets are distinct and sources are not greys', () => {
    const targets = recolor.map((mapping) => mapping.to);
    expect(new Set(targets).size).toBe(3);
    const sources = recolor.map((mapping) => mapping.from);
    expect(new Set(sources).size).toBe(3);
    expect(sources).not.toContain(0xc0cbdc);
    expect(sources).not.toContain(0x8b9bb4);
  });

  it('AC-7: the floor target is dark (each channel <= 0x60)', () => {
    const floor = recolor.find((mapping) => mapping.from === 0x763b36);
    expect(floor).toBeDefined();
    const to = floor!.to;
    expect((to >> 16) & 0xff).toBeLessThanOrEqual(0x60);
    expect((to >> 8) & 0xff).toBeLessThanOrEqual(0x60);
    expect(to & 0xff).toBeLessThanOrEqual(0x60);
  });

  it('AC-7: gem outline is 0x143a5a', () => {
    expect(GEM_ART.outline).toBe(0x143a5a);
  });
});

describe('AC-1: per-ground recolours (slice 15)', () => {
  it('AC-1: the forest uses the green swaps', () => {
    expect(GROUND_RECOLORS.forest).toEqual(GROUND_ART.recolor);
  });

  it('owner request 2026-12-11: the culvert floor is cool stone grey, not the pack red-brown', () => {
    expect(GROUND_RECOLORS.culvert).toEqual([
      { from: 0x763b36, to: 0x6b6e70 },
      { from: 0x3f2631, to: 0x2e3034 },
      { from: 0xbd6c4a, to: 0x8c9094 },
    ]);
  });
});
