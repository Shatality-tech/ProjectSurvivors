import { describe, expect, it } from 'vitest';
import { collectInCone } from '../../../src/skills/rules/cone';
import type { SplashCandidate } from '../../../src/skills/rules/strike';

// Slice 19c AC-2 (Brandish Spear, kind `cone`): the angle and range test.

const WALKER_RADIUS = 14;
const RANGE = 110;
const HALF_ANGLE = 60; // a 120 degree cone

function walker(x: number, y: number, radius = WALKER_RADIUS, active = true): SplashCandidate {
  return { x, y, active, def: { radius } };
}

/** A walker `distance` px from the origin at `degrees` (counter-clockwise on screen: +y is up, so y is negated). */
function polar(distance: number, degrees: number): SplashCandidate {
  const radians = (degrees * Math.PI) / 180;
  return walker(distance * Math.cos(radians), -distance * Math.sin(radians));
}

const buffer = (size: number): number[] => new Array<number>(size).fill(-1);

/** Indices collected for the cone at the origin with the given (unit) aim. */
function collect(
  candidates: SplashCandidate[],
  aim: { x: number; y: number } = { x: 1, y: 0 },
  range = RANGE,
  halfAngle = HALF_ANGLE,
  out = buffer(16),
): number[] {
  const count = collectInCone(0, 0, aim.x, aim.y, range, halfAngle, candidates, out);
  return out.slice(0, count);
}

describe('AC-2: collectInCone (L1: range 110, 120 degrees, aim right)', () => {
  it('AC-2: the spec setup: 80 px right and 80 px at 50 degrees are in; 70 degrees, 80 px left and 140 px right are not', () => {
    const enemies = [walker(80, 0), polar(80, 50), polar(80, 70), walker(-80, 0), walker(140, 0)];
    expect(collect(enemies)).toEqual([0, 1]);
  });

  it('AC-2: the angle is symmetric: 50 degrees below the axis is in, 70 degrees below is out', () => {
    expect(collect([polar(80, -50), polar(80, -70)])).toEqual([0]);
  });

  it('AC-2: the edge of the angle is inclusive (just inside 60 degrees in, just outside out)', () => {
    expect(collect([polar(80, 59.9)])).toEqual([0]);
    expect(collect([polar(80, 60.1)])).toEqual([]);
  });

  it('AC-2: range is centre distance <= range + the enemy radius, inclusive', () => {
    expect(collect([walker(RANGE + WALKER_RADIUS, 0)])).toEqual([0]);
    expect(collect([walker(RANGE + WALKER_RADIUS + 0.5, 0)])).toEqual([]);
  });

  it('AC-2: a bigger enemy radius reaches farther (a 40 px radius enemy at 149 px is in, a 14 px one is not)', () => {
    expect(collect([walker(149, 0, 40)])).toEqual([0]);
    expect(collect([walker(149, 0, 14)])).toEqual([]);
  });

  it('AC-2: an enemy centred on the player counts (distance 0 has no angle)', () => {
    expect(collect([walker(0, 0)])).toEqual([0]);
  });

  it('AC-2: an enemy centred on the player counts whatever the aim', () => {
    expect(collect([walker(0, 0)], { x: 0, y: -1 })).toEqual([0]);
  });

  it('AC-2: an enemy just outside the cone but overlapping the player is not special-cased beyond distance 0', () => {
    // 1 px to the left of the player, aim right: angle 180 degrees, so it is out.
    expect(collect([walker(-1, 0)])).toEqual([]);
  });
});

describe('AC-2: collectInCone aim direction', () => {
  it('AC-2: aiming up: a walker 80 px above is in, one 80 px right is out', () => {
    const up = { x: 0, y: -1 };
    expect(collect([walker(0, -80), walker(80, 0)], up)).toEqual([0]);
  });

  it('AC-2: aiming left or down mirrors the right-hand case', () => {
    expect(collect([walker(-80, 0), walker(80, 0)], { x: -1, y: 0 })).toEqual([0]);
    expect(collect([walker(0, 80), walker(0, -80)], { x: 0, y: 1 })).toEqual([0]);
  });

  it('AC-2: a diagonal unit aim (down-right) takes the enemy on the diagonal and the two on the axes (45 degrees off), not the one behind', () => {
    const half = Math.SQRT1_2;
    const diagonal = { x: half, y: half };
    const enemies = [
      walker(80 * half, 80 * half), // on the diagonal, 0 degrees off
      walker(80, 0), // 45 degrees off
      walker(0, 80), // 45 degrees off
      walker(-80 * half, -80 * half), // behind, 180 degrees off
    ];
    expect(collect(enemies, diagonal)).toEqual([0, 1, 2]);
  });

  it('AC-2: a diagonal unit aim keeps the angle test exact (70 degrees off the diagonal is out, 50 is in)', () => {
    const half = Math.SQRT1_2;
    const diagonal = { x: half, y: half };
    const at = (degreesOff: number) => {
      const base = Math.PI / 4;
      const angle = base + (degreesOff * Math.PI) / 180;
      return walker(80 * Math.cos(angle), 80 * Math.sin(angle));
    };
    expect(collect([at(50), at(-50)], diagonal)).toEqual([0, 1]);
    expect(collect([at(70), at(-70)], diagonal)).toEqual([]);
  });

  it('AC-2: the cone origin is added back (an offset player)', () => {
    const out = buffer(4);
    const count = collectInCone(
      500,
      300,
      1,
      0,
      RANGE,
      HALF_ANGLE,
      [walker(580, 300), walker(420, 300)],
      out,
    );
    expect(out.slice(0, count)).toEqual([0]);
  });
});

describe('AC-2: collectInCone other angles, caps and ordering', () => {
  it('AC-2: a 360 degree cone (half angle 180) takes every enemy in range, behind included', () => {
    const enemies = [walker(80, 0), walker(-80, 0), walker(0, 80), walker(300, 0)];
    expect(collect(enemies, { x: 1, y: 0 }, RANGE, 180)).toEqual([0, 1, 2]);
  });

  it('AC-2: a narrow cone (half angle 10) takes only enemies nearly on the axis', () => {
    expect(collect([polar(80, 5), polar(80, 20)], { x: 1, y: 0 }, RANGE, 10)).toEqual([0]);
  });

  it('AC-2: a longer range (L2: 130 px) takes an enemy at 140 px that L1 missed', () => {
    const enemies = [walker(140, 0)];
    expect(collect(enemies, { x: 1, y: 0 }, 110)).toEqual([]);
    expect(collect(enemies, { x: 1, y: 0 }, 130)).toEqual([0]);
  });

  it('AC-2: inactive candidates are skipped', () => {
    expect(collect([walker(80, 0, WALKER_RADIUS, false), walker(60, 0)])).toEqual([1]);
  });

  it('AC-2: indices come in index order, not distance order', () => {
    expect(collect([walker(100, 0), walker(20, 0), walker(60, 10)])).toEqual([0, 1, 2]);
  });

  it('AC-2: returns the count written and caps at out.length', () => {
    const out = buffer(2);
    const count = collectInCone(
      0,
      0,
      1,
      0,
      RANGE,
      HALF_ANGLE,
      [walker(20, 0), walker(40, 0), walker(60, 0), walker(80, 0)],
      out,
    );
    expect(count).toBe(2);
    expect(out).toEqual([0, 1]);
  });

  it('AC-2: an empty candidate list collects nothing and leaves the buffer alone', () => {
    const out = buffer(3);
    expect(collectInCone(0, 0, 1, 0, RANGE, HALF_ANGLE, [], out)).toBe(0);
    expect(out).toEqual([-1, -1, -1]);
  });

  it('AC-2: a zero-length buffer collects nothing', () => {
    expect(collectInCone(0, 0, 1, 0, RANGE, HALF_ANGLE, [walker(20, 0)], [])).toBe(0);
  });
});
