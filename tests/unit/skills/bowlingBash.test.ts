import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../../../src/data/enemies';
import { SKILLS } from '../../../src/data/skills';
import { launchPathEnd, mergePathHits } from '../../../src/skills/rules/launch';
import { collectOnLine, type LinePoint } from '../../../src/skills/rules/line';
import { launchDistanceAtLevel } from '../../../src/skills/rules/skillStats';
import { findNearestInRange } from '../../../src/skills/rules/targeting';
import type { SplashCandidate } from '../../../src/skills/rules/strike';

// Slice 19c AC-1 (Bowling Bash): the launch path, the boss quarter path, two paths at L5, and the
// "once per cast" dedupe. The Phaser side (damage order, knockback status) is covered in e2e.

function enemy(
  x: number,
  y: number,
  radius = ENEMIES.walker.radius,
  active = true,
): SplashCandidate {
  return { x, y, active, def: { radius } };
}

const buffer = (size: number): number[] => new Array<number>(size).fill(-1);

/** The enemy indices on the path of `target` launched `distance` px away from the player at (0, 0), target included. */
function pathOf(
  target: SplashCandidate,
  candidates: SplashCandidate[],
  distance: number,
): number[] {
  const end: LinePoint = { x: 0, y: 0 };
  launchPathEnd(target.x, target.y, 0, 0, distance, end);
  const out = buffer(32);
  const count = collectOnLine(target.x, target.y, end.x, end.y, target.def.radius, candidates, out);
  return out.slice(0, count);
}

describe('AC-1: launchPathEnd', () => {
  it('AC-1: the end is the target position plus the launch distance, straight away from the player', () => {
    const out = { x: 0, y: 0 };
    launchPathEnd(50, 0, 0, 0, 160, out);
    expect(out.x).toBeCloseTo(210, 9);
    expect(out.y).toBeCloseTo(0, 9);
  });

  it('AC-1: the direction is player to target, whatever the angle (3-4-5 target, 10 px gives 6, 8 further)', () => {
    const out = { x: 0, y: 0 };
    launchPathEnd(30, 40, 0, 0, 10, out);
    expect(out.x).toBeCloseTo(36, 9);
    expect(out.y).toBeCloseTo(48, 9);
  });

  it('AC-1: the direction is measured from the player, not from the origin', () => {
    const out = { x: 0, y: 0 };
    launchPathEnd(100, 200, 100, 150, 40, out);
    expect(out.x).toBeCloseTo(100, 9);
    expect(out.y).toBeCloseTo(240, 9);
  });

  it('AC-1: a target left of the player is launched left', () => {
    const out = { x: 0, y: 0 };
    launchPathEnd(-50, 0, 0, 0, 160, out);
    expect(out.x).toBeCloseTo(-210, 9);
    expect(out.y).toBeCloseTo(0, 9);
  });

  it('AC-1: a target exactly on the player is launched to the right', () => {
    const out = { x: 0, y: 0 };
    launchPathEnd(10, 10, 10, 10, 160, out);
    expect(out.x).toBeCloseTo(170, 9);
    expect(out.y).toBeCloseTo(10, 9);
  });

  it('AC-1: a zero distance leaves the end on the target', () => {
    const out = { x: 0, y: 0 };
    launchPathEnd(50, 0, 0, 0, 0, out);
    expect(out.x).toBeCloseTo(50, 9);
    expect(out.y).toBeCloseTo(0, 9);
  });
});

describe('AC-1: the launch path (target radius + enemy radius around the segment)', () => {
  const target = enemy(50, 0);

  it('AC-1: the spec setup: the walkers at 120 and 180 px are on the path, the one 60 px below is not', () => {
    const all = [target, enemy(120, 0), enemy(180, 0), enemy(120, 60)];
    expect(pathOf(target, all, 160)).toEqual([0, 1, 2]); // the caller skips index 0, the target itself
  });

  it('AC-1: an enemy beyond the end of the path (distance from the end > radii) is not on it', () => {
    // The path ends at x = 210; a walker at 250 is 40 px past the end (> 14 + 14).
    expect(pathOf(target, [target, enemy(250, 0)], 160)).toEqual([0]);
    expect(pathOf(target, [target, enemy(235, 0)], 160)).toEqual([0, 1]); // 25 px past the end, inside 28
  });

  it('AC-1: the boundary is "centre within target radius + its radius" (28 px off the line is in, 29 is out)', () => {
    expect(pathOf(target, [target, enemy(120, 28)], 160)).toEqual([0, 1]);
    expect(pathOf(target, [target, enemy(120, 29)], 160)).toEqual([0]);
  });

  it('AC-1: a bigger enemy radius widens the hit (a brute, radius 22, at 35 px off the line is in)', () => {
    expect(pathOf(target, [target, enemy(120, 35, ENEMIES.brute.radius)], 160)).toEqual([0, 1]);
    expect(pathOf(target, [target, enemy(120, 35, ENEMIES.walker.radius)], 160)).toEqual([0]);
  });

  it('AC-1: a bigger target (brute) has a wider path: the half width is the target radius', () => {
    const brute = enemy(50, 0, ENEMIES.brute.radius);
    // 22 + 14 = 36 reach.
    expect(pathOf(brute, [brute, enemy(120, 35)], 160)).toEqual([0, 1]);
    expect(pathOf(brute, [brute, enemy(120, 37)], 160)).toEqual([0]);
  });

  it('AC-1: enemies behind the target (between the player and the target) are never on the path', () => {
    expect(pathOf(target, [target, enemy(20, 0)], 160)).toEqual([0]);
  });

  it('AC-1: inactive enemies are never on the path', () => {
    expect(pathOf(target, [target, enemy(120, 0, ENEMIES.walker.radius, false)], 160)).toEqual([0]);
  });

  it('AC-1: L3 launches 40 px farther (200): an enemy at 245 px is on the L3 path but not on the L1 path', () => {
    const all = [target, enemy(245, 0)];
    expect(pathOf(target, all, 160)).toEqual([0]);
    expect(pathOf(target, all, 200)).toEqual([0, 1]);
  });
});

describe('AC-1: the boss target is launched a quarter as far, so its path is a quarter as long', () => {
  const boss = enemy(50, 0, ENEMIES.boss.radius);
  const BOSS_PATH = 160 / 4;

  it('AC-1: the boss path is 40 px, not 160: a walker 100 px past the boss is not on it, but is on a normal target path', () => {
    const walker = enemy(150, 0);
    expect(pathOf(boss, [boss, walker], BOSS_PATH)).toEqual([0]);
    expect(pathOf(enemy(50, 0), [enemy(50, 0), walker], 160)).toEqual([0, 1]);
  });

  it('AC-1: a walker inside the quarter path (end at 90) is on the boss path', () => {
    expect(pathOf(boss, [boss, enemy(85, 0)], BOSS_PATH)).toEqual([0, 1]);
  });

  it('AC-1: the boss on a normal target path is on it as an ordinary enemy (the caller pushes it a quarter)', () => {
    const target = enemy(50, 0);
    expect(pathOf(target, [target, enemy(120, 0, ENEMIES.boss.radius)], 160)).toEqual([0, 1]);
  });
});

describe('AC-1: Level 5 launches the 2 nearest enemies (all paths collected before any damage)', () => {
  it('AC-1: findNearestInRange with an exclusion picks the second nearest as the second target', () => {
    const enemies = [enemy(200, 0), enemy(50, 0), enemy(70, 0)];
    const excluded: number[] = [];
    const first = findNearestInRange(0, 0, enemies, 80, excluded, 0);
    excluded.push(first);
    const second = findNearestInRange(0, 0, enemies, 80, excluded, 1);
    expect(first).toBe(1);
    expect(second).toBe(2);
    excluded.push(second);
    expect(findNearestInRange(0, 0, enemies, 80, excluded, 2)).toBe(-1); // 200 px is out of reach
  });
});

describe('AC-1: mergePathHits (paths in target order, targets skipped, an enemy taken once per cast)', () => {
  const stamps = (): Uint32Array => new Uint32Array(16);

  /** Merges `paths` (each an index list) for `targets`; returns the merged indices. */
  function merge(
    paths: number[][],
    targets: number[],
    stampArray: Uint32Array,
    castId: number,
    capacity = 16,
  ): number[] {
    const out = buffer(capacity);
    const counts = paths.map((path) => path.length);
    const count = mergePathHits(paths, counts, paths.length, targets, stampArray, castId, out);
    return out.slice(0, count);
  }

  it('AC-1: one path: its enemies in order, the target skipped', () => {
    expect(merge([[0, 3, 5]], [0], stamps(), 1)).toEqual([3, 5]);
  });

  it('AC-1: two paths come in target order: all of path 0, then the new ones of path 1', () => {
    expect(
      merge(
        [
          [0, 4, 6],
          [1, 7, 8],
        ],
        [0, 1],
        stamps(),
        1,
      ),
    ).toEqual([4, 6, 7, 8]);
  });

  it('AC-1: an enemy on two paths is taken once, by the first path (order kept)', () => {
    expect(
      merge(
        [
          [0, 4, 6],
          [1, 6, 4, 9],
        ],
        [0, 1],
        stamps(),
        1,
      ),
    ).toEqual([4, 6, 9]);
  });

  it('AC-1: every target is skipped on every path (a target on another target path keeps its launch, it is not a path enemy)', () => {
    // Target 1 stands on target 0's path, target 0 on target 1's path.
    expect(
      merge(
        [
          [0, 1, 5],
          [1, 0, 6],
        ],
        [0, 1],
        stamps(),
        1,
      ),
    ).toEqual([5, 6]);
  });

  it('AC-1: a target on the path of the second target only is also skipped there', () => {
    expect(
      merge(
        [
          [0, 3],
          [1, 0, 4],
        ],
        [0, 1],
        stamps(),
        1,
      ),
    ).toEqual([3, 4]);
  });

  it('AC-1: a new cast id re-collects enemies an earlier cast already stamped (stamps are per cast, never cleared)', () => {
    const shared = stamps();
    expect(merge([[0, 3, 5]], [0], shared, 1)).toEqual([3, 5]);
    expect(merge([[0, 3, 5]], [0], shared, 2)).toEqual([3, 5]);
  });

  it('AC-1: the same cast id twice would skip (it is the cast id that makes a hit once per cast)', () => {
    const shared = stamps();
    merge([[0, 3]], [0], shared, 7);
    expect(merge([[0, 3]], [0], shared, 7)).toEqual([]);
  });

  it('AC-1: no paths or empty paths merge to nothing', () => {
    expect(merge([], [], stamps(), 1)).toEqual([]);
    expect(merge([[0], [1]], [0, 1], stamps(), 1)).toEqual([]);
  });

  it('AC-1: the output is capped at out.length', () => {
    expect(merge([[0, 1, 2, 3, 4, 5]], [0], stamps(), 1, 3)).toEqual([1, 2, 3]);
  });

  it('AC-1: a path longer than its count is ignored past the count (buffers are reused, not cleared)', () => {
    const out = buffer(8);
    const count = mergePathHits([[0, 3, 99, 98]], [2], 1, [0], stamps(), 1, out);
    expect(out.slice(0, count)).toEqual([3]);
  });

  it('AC-1: only the first pathCount paths are read (L1 has one target, the second buffer holds stale data)', () => {
    const out = buffer(8);
    const count = mergePathHits(
      [
        [0, 3],
        [1, 9],
      ],
      [2, 2],
      1,
      [0],
      stamps(),
      1,
      out,
    );
    expect(out.slice(0, count)).toEqual([3]);
  });
});

describe('AC-1: launchDistanceAtLevel', () => {
  const launch = SKILLS.bowlingBash.launch!;

  it('AC-1: the launch is 160 px at L1 and L2, 200 at L3 to L5 (L3 +40 px)', () => {
    const distances = [1, 2, 3, 4, 5].map((level) =>
      launchDistanceAtLevel(launch, SKILLS.bowlingBash.upgrades, level),
    );
    expect(distances).toEqual([160, 160, 200, 200, 200]);
  });

  it('AC-1: level 0 and level 6 throw RangeError', () => {
    for (const level of [0, 6, 1.5]) {
      expect(() => launchDistanceAtLevel(launch, SKILLS.bowlingBash.upgrades, level)).toThrow(
        RangeError,
      );
    }
  });

  it('AC-1: stacks launchAdd steps (two +40 steps at level 3 give 240 from a 160 base)', () => {
    expect(
      launchDistanceAtLevel(
        { distancePx: 160, pathPushPx: 40 },
        [{ launchAdd: 40 }, { launchAdd: 40 }],
        3,
      ),
    ).toBe(240);
  });
});
