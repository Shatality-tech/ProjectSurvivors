import { describe, expect, it } from 'vitest';
import { collectOnLine, lineEnd } from '../../../src/skills/rules/line';
import { strikeHitCount, type SplashCandidate } from '../../../src/skills/rules/strike';
import { findNearestInRange } from '../../../src/skills/rules/targeting';
import { skillDataProblems, type SkillShape } from '../../../src/skills/rules/skillValidation';

// Slice 19b AC-1 (line geometry, targets, second thrust), AC-2 (hits by size) and AC-4 (validation).

function walker(x: number, y: number, radius = 14, active = true): SplashCandidate {
  return { x, y, active, def: { radius } };
}

const buffer = (size: number): number[] => new Array<number>(size).fill(-1);

describe('AC-1: lineEnd', () => {
  it('AC-1: points from the origin toward the target, scaled to the length', () => {
    const out = { x: 0, y: 0 };
    lineEnd(0, 0, 100, 0, 200, out);
    expect(out.x).toBeCloseTo(200, 9);
    expect(out.y).toBeCloseTo(0, 9);
  });

  it('AC-1: the length is exact on a diagonal (3-4-5 scaled to 10 gives 6, 8)', () => {
    const out = { x: 0, y: 0 };
    lineEnd(0, 0, 3, 4, 10, out);
    expect(out.x).toBeCloseTo(6, 9);
    expect(out.y).toBeCloseTo(8, 9);
  });

  it('AC-1: the line starts at from (an offset origin is added back)', () => {
    const out = { x: 0, y: 0 };
    lineEnd(10, 10, 10, 20, 50, out);
    expect(out.x).toBeCloseTo(10, 9);
    expect(out.y).toBeCloseTo(60, 9);
  });

  it('AC-1: a target nearer than the length still gives the full length', () => {
    const out = { x: 0, y: 0 };
    lineEnd(0, 0, 0, -30, 260, out);
    expect(out.x).toBeCloseTo(0, 9);
    expect(out.y).toBeCloseTo(-260, 9);
  });
});

describe('AC-1: collectOnLine (segment (0,0)-(200,0), width 30)', () => {
  const HALF_WIDTH = 15;
  const run = (candidates: SplashCandidate[], out = buffer(16)): number[] => {
    const count = collectOnLine(0, 0, 200, 0, HALF_WIDTH, candidates, out);
    return out.slice(0, count);
  };

  it('AC-1: the spec setup: three walkers on the line are collected, the one 60 px below is not', () => {
    const enemies = [walker(60, 0), walker(120, 0), walker(180, 0), walker(120, 60)];
    expect(run(enemies)).toEqual([0, 1, 2]);
  });

  it('AC-1: returns the count written and indices come in index order', () => {
    const out = buffer(8);
    const count = collectOnLine(0, 0, 200, 0, HALF_WIDTH, [walker(150, 0), walker(50, 0)], out);
    expect(count).toBe(2);
    expect(out.slice(0, 2)).toEqual([0, 1]);
  });

  it('AC-1: the side edge is inclusive: centre distance halfWidth + radius is in, a hair more is out', () => {
    expect(run([walker(100, 29)])).toEqual([0]);
    expect(run([walker(100, 29.01)])).toEqual([]);
    expect(run([walker(100, -29)])).toEqual([0]);
  });

  it('AC-1: the enemy radius counts (a brute radius 22 at 36 px is in, a walker is not)', () => {
    expect(run([walker(100, 36, 22)])).toEqual([0]);
    expect(run([walker(100, 36, 14)])).toEqual([]);
  });

  it('AC-1: enemies behind the origin (projection < 0) are never hit, even next to the player', () => {
    expect(run([walker(-1, 0), walker(-50, 0), walker(-10, 5)])).toEqual([]);
  });

  it('AC-1: the far end is clamped to the segment end: 10 px past it is in range, 40 px past is not', () => {
    expect(run([walker(210, 0)])).toEqual([0]);
    expect(run([walker(240, 0)])).toEqual([]);
  });

  it('AC-1: inactive candidates are skipped', () => {
    expect(run([walker(60, 0, 14, false), walker(80, 0)])).toEqual([1]);
  });

  it('AC-1: works for any direction (a segment pointing down)', () => {
    const out = buffer(8);
    const count = collectOnLine(0, 0, 0, 200, HALF_WIDTH, [walker(0, 100), walker(60, 100)], out);
    expect(count).toBe(1);
    expect(out[0]).toBe(0);
  });

  it('AC-1: an empty candidate list collects nothing', () => {
    expect(run([])).toEqual([]);
  });
});

describe('AC-1: thrust targets (nearest centre within the length, second thrust = second nearest)', () => {
  const LENGTH = 200;

  it('AC-1: the target is the nearest centre within the length (the edge is inclusive)', () => {
    const enemies = [walker(180, 0), walker(60, 0), walker(200, 0), walker(201, 0)];
    expect(findNearestInRange(0, 0, enemies, LENGTH)).toBe(1);
    expect(findNearestInRange(0, 0, [walker(200, 0)], LENGTH)).toBe(0);
    expect(findNearestInRange(0, 0, [walker(200.01, 0)], LENGTH)).toBe(-1);
  });

  it('AC-1: no enemy within the length gives no target', () => {
    expect(findNearestInRange(0, 0, [walker(250, 0), walker(0, -300)], LENGTH)).toBe(-1);
  });

  it('AC-1: the second thrust takes the second-nearest enemy when the first is excluded', () => {
    const enemies = [walker(120, 0), walker(60, 0), walker(0, 90)];
    const first = findNearestInRange(0, 0, enemies, LENGTH);
    expect(first).toBe(1);
    expect(findNearestInRange(0, 0, enemies, LENGTH, [first], 1)).toBe(2);
  });

  it('AC-1: with one enemy the second thrust finds none (one thrust only)', () => {
    expect(findNearestInRange(0, 0, [walker(60, 0)], LENGTH, [0], 1)).toBe(-1);
  });
});

describe('AC-2: strikeHitCount', () => {
  const BY_SIZE = { small: 1, medium: 2, large: 3 } as const;

  it('AC-2: without hits by size a strike is one hit, whatever the size or count', () => {
    expect(strikeHitCount(null, 'small', 1)).toBe(1);
    expect(strikeHitCount(null, 'large', 3)).toBe(1);
  });

  it('AC-2: a hits-by-size strike (1 / 2 / 3, as the test table) hits 1 / 2 / 3 times on small / medium / large', () => {
    expect(strikeHitCount(BY_SIZE, 'small', 1)).toBe(1);
    expect(strikeHitCount(BY_SIZE, 'medium', 1)).toBe(2);
    expect(strikeHitCount(BY_SIZE, 'large', 1)).toBe(3);
  });

  it('AC-2: a hits-by-size strike with count 2 adds one hit on every size: 2 / 3 / 4', () => {
    expect(strikeHitCount(BY_SIZE, 'small', 2)).toBe(2);
    expect(strikeHitCount(BY_SIZE, 'medium', 2)).toBe(3);
    expect(strikeHitCount(BY_SIZE, 'large', 2)).toBe(4);
  });
});

describe('AC-4: skill validation for line and hits by size', () => {
  const TAGS = { damageType: 'physical', element: 'neutral', families: ['spear'] } as const;

  /** A sound line skill; overrides break one rule at a time. Cast: the planned shape adds range and hitsBySize. */
  function skill(overrides: Record<string, unknown> = {}): SkillShape {
    return {
      id: 'testSkill',
      tags: TAGS,
      requires: [],
      kind: 'line',
      base: { damage: 15, area: 30, range: 200 },
      upgrades: [],
      statusOnHit: null,
      selfBuff: null,
      knockbackPx: 30,
      timedBonus: null,
      hitsBySize: null,
      lineTargets: 1,
      ...overrides,
    } as unknown as SkillShape;
  }

  it('AC-4: a sound line skill has no problems', () => {
    expect(skillDataProblems([skill()])).toEqual([]);
  });

  it('AC-4: a line without length (range 0) is a problem naming the skill', () => {
    const problems = skillDataProblems([skill({ base: { damage: 15, area: 30, range: 0 } })]);
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.join('\n')).toContain('testSkill');
  });

  it('AC-4: a line without width (area 0) is a problem', () => {
    const problems = skillDataProblems([skill({ base: { damage: 15, area: 0, range: 200 } })]);
    expect(problems.length).toBeGreaterThan(0);
  });

  it('AC-4: a strike with splash 0 and no hits by size is a problem', () => {
    const strike = skill({
      kind: 'strike',
      base: { damage: 8, area: 0, range: 90 },
      lineTargets: null,
    });
    expect(skillDataProblems([strike]).length).toBeGreaterThan(0);
  });

  it('AC-4: a strike with splash 0 is fine when it has hits by size', () => {
    const strike = skill({
      kind: 'strike',
      base: { damage: 8, area: 0, range: 90 },
      hitsBySize: { small: 1, medium: 2, large: 3 },
      lineTargets: null,
    });
    expect(skillDataProblems([strike])).toEqual([]);
  });

  it('AC-4: hits by size on a non-strike skill is a problem', () => {
    const line = skill({ hitsBySize: { small: 1, medium: 2, large: 3 } });
    expect(skillDataProblems([line]).length).toBeGreaterThan(0);
  });

  it('AC-4: a hit count below 1 or not an integer is a problem', () => {
    for (const bad of [0, -1, 1.5]) {
      const strike = skill({
        kind: 'strike',
        base: { damage: 8, area: 0, range: 90 },
        hitsBySize: { small: bad, medium: 2, large: 3 },
        lineTargets: null,
      });
      expect(skillDataProblems([strike]).length, `small: ${bad}`).toBeGreaterThan(0);
    }
  });

  it('AC-4: knockback is allowed on a line skill', () => {
    expect(skillDataProblems([skill({ knockbackPx: 30 })])).toEqual([]);
  });
});
