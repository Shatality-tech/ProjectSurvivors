import { describe, expect, it } from 'vitest';
import {
  collectSplash,
  describeStatusOnHit,
  rollsStatus,
  type SplashCandidate,
} from '../../../src/skills/rules/strike';
import { findNearestInRange } from '../../../src/skills/rules/targeting';
import { SKILLS } from '../../../src/data/skills';

// Slice 16 AC-4 (target choice, splash) and AC-5 (Fatal Blow roll and card text).

function candidate(x: number, y: number, radius = 14, active = true): SplashCandidate {
  return { x, y, active, def: { radius } };
}

/** A caller-owned buffer, pre-filled with -1 so untouched slots are visible. */
const buffer = (size: number): number[] => new Array<number>(size).fill(-1);

describe('AC-4: Bash target choice (findNearestInRange with reach 70)', () => {
  const REACH = 70;

  it('AC-4: picks the nearest active enemy within reach', () => {
    const enemies = [candidate(60, 0), candidate(30, 0), candidate(50, 0)];
    expect(findNearestInRange(0, 0, enemies, REACH)).toBe(1);
  });

  it('AC-4: ties go to the lowest pool index', () => {
    const enemies = [candidate(0, 40), candidate(40, 0), candidate(-40, 0)];
    expect(findNearestInRange(0, 0, enemies, REACH)).toBe(0);
  });

  it('AC-4: the reach edge is inclusive (exactly 70 is in, 70.01 is out)', () => {
    expect(findNearestInRange(0, 0, [candidate(70, 0)], REACH)).toBe(0);
    expect(findNearestInRange(0, 0, [candidate(70.01, 0)], REACH)).toBe(-1);
  });

  it('AC-4: reach is measured centre to centre, not to the enemy edge', () => {
    // A brute (radius 22) at 75 px has its edge inside 70 px but its centre outside.
    expect(findNearestInRange(0, 0, [candidate(75, 0, 22)], REACH)).toBe(-1);
  });

  it('AC-4: inactive enemies are never targets', () => {
    const enemies = [candidate(10, 0, 14, false), candidate(60, 0)];
    expect(findNearestInRange(0, 0, enemies, REACH)).toBe(1);
  });

  it('AC-4: a boss in reach can be the target (ties go to the lower index, boss or not)', () => {
    const boss = candidate(60, 0, 40);
    expect(findNearestInRange(0, 0, [boss], REACH)).toBe(0);
    expect(findNearestInRange(0, 0, [boss, candidate(0, 60)], REACH)).toBe(0);
  });

  it('AC-4: no enemy in reach gives -1', () => {
    expect(findNearestInRange(0, 0, [], REACH)).toBe(-1);
    expect(findNearestInRange(0, 0, [candidate(200, 0)], REACH)).toBe(-1);
  });
});

describe('AC-4: collectSplash', () => {
  it('AC-4: writes the other enemies within splash + their radius, in index order, and returns the count', () => {
    const enemies = [
      candidate(0, 0), // 0: the target
      candidate(40, 0), // 1: 40 <= 30 + 14
      candidate(500, 0), // 2: far away
      candidate(0, -40), // 3: 40 <= 30 + 14
    ];
    const out = buffer(4);
    const count = collectSplash(0, enemies, 30, out);
    expect(count).toBe(2);
    expect(out.slice(0, count)).toEqual([1, 3]);
  });

  it('AC-4: never includes the target itself', () => {
    const enemies = [candidate(0, 0), candidate(1, 0)];
    const out = buffer(2);
    const count = collectSplash(0, enemies, 30, out);
    expect(out.slice(0, count)).toEqual([1]);
  });

  it('AC-4: the edge rule is inclusive: centre distance exactly area + radius is hit', () => {
    const out = buffer(2);
    // Walker radius 14: 44 is hit, 44.01 is not.
    expect(collectSplash(0, [candidate(0, 0), candidate(44, 0)], 30, out)).toBe(1);
    expect(collectSplash(0, [candidate(0, 0), candidate(44.01, 0)], 30, out)).toBe(0);
  });

  it('AC-4: the radius of each candidate counts (brute 22 reaches 52, walker 14 does not)', () => {
    const out = buffer(3);
    const enemies = [candidate(0, 0), candidate(50, 0, 22), candidate(50, 0, 14)];
    const count = collectSplash(0, enemies, 30, out);
    expect(out.slice(0, count)).toEqual([1]);
  });

  it('AC-4: a boss (radius 40) is hit from 70 px away', () => {
    const out = buffer(2);
    expect(collectSplash(0, [candidate(0, 0), candidate(70, 0, 40)], 30, out)).toBe(1);
    expect(collectSplash(0, [candidate(0, 0), candidate(70.5, 0, 40)], 30, out)).toBe(0);
  });

  it('AC-4: inactive candidates are skipped', () => {
    const out = buffer(2);
    expect(collectSplash(0, [candidate(0, 0), candidate(10, 0, 14, false)], 30, out)).toBe(0);
  });

  it('AC-4: distance is measured from the target, not from the player or the origin', () => {
    const out = buffer(3);
    const enemies = [candidate(300, 300), candidate(330, 300), candidate(0, 0)];
    const count = collectSplash(0, enemies, 30, out);
    expect(out.slice(0, count)).toEqual([1]);
  });

  it('AC-4: a larger area (Bash L4: 45) reaches further than the base 30', () => {
    const out = buffer(2);
    const enemies = [candidate(0, 0), candidate(55, 0)];
    expect(collectSplash(0, enemies, 30, out)).toBe(0);
    expect(collectSplash(0, enemies, 45, out)).toBe(1);
  });

  it('AC-4: only the first count slots are written; the rest of the buffer is untouched', () => {
    const out = buffer(4);
    const count = collectSplash(0, [candidate(0, 0), candidate(20, 0)], 30, out);
    expect(count).toBe(1);
    expect(out).toEqual([1, -1, -1, -1]);
  });

  it('AC-4: the count is capped at the buffer length', () => {
    const enemies = [candidate(0, 0), candidate(10, 0), candidate(20, 0), candidate(30, 0)];
    const out = buffer(2);
    const count = collectSplash(0, enemies, 30, out);
    expect(count).toBe(2);
    expect(out).toEqual([1, 2]);
    expect(out).toHaveLength(2);
  });

  it('AC-4: reuses the caller buffer (same length, no growth) and does not mutate candidates', () => {
    const enemies = [candidate(0, 0), candidate(20, 0)];
    const snapshot = JSON.stringify(enemies);
    const out = buffer(3);
    collectSplash(0, enemies, 30, out);
    collectSplash(0, enemies, 30, out);
    expect(out).toHaveLength(3);
    expect(JSON.stringify(enemies)).toBe(snapshot);
  });

  it('AC-4: a lone target gives 0', () => {
    expect(collectSplash(0, [candidate(0, 0)], 30, buffer(1))).toBe(0);
  });

  it('AC-4: with the real Bash splash a touching walker at 28 px is hit', () => {
    const out = buffer(2);
    const area = SKILLS.bash.base.area;
    expect(collectSplash(0, [candidate(0, 0), candidate(28, 0)], area, out)).toBe(1);
  });
});

describe('AC-5: rollsStatus (Fatal Blow roll)', () => {
  it('AC-5: 25% succeeds for rolls below 0.25 and fails from 0.25 up', () => {
    expect(rollsStatus(25, 0)).toBe(true);
    expect(rollsStatus(25, 0.2499)).toBe(true);
    expect(rollsStatus(25, 0.25)).toBe(false);
    expect(rollsStatus(25, 0.9999)).toBe(false);
  });

  it('AC-5: 100% always succeeds for a roll in [0, 1)', () => {
    expect(rollsStatus(100, 0)).toBe(true);
    expect(rollsStatus(100, 0.999999)).toBe(true);
  });

  it('AC-5: 0% never succeeds', () => {
    expect(rollsStatus(0, 0)).toBe(false);
    expect(rollsStatus(0, 0.5)).toBe(false);
  });

  it('AC-5: over an evenly spaced sample exactly 25% of rolls succeed at 25%', () => {
    // A fixed sequence, no RNG involved.
    let hits = 0;
    for (let i = 0; i < 1000; i++) if (rollsStatus(25, i / 1000)) hits++;
    expect(hits).toBe(250);
  });
});

describe('AC-5: describeStatusOnHit (card text)', () => {
  const FATAL_BLOW = SKILLS.bash.statusOnHit;

  it('AC-5: Bash data carries Fatal Blow from level 5', () => {
    expect(FATAL_BLOW).toEqual({
      status: 'stun',
      chancePercent: 25,
      durationMs: 1000,
      strength: 0,
      fromLevel: 5,
    });
  });

  it('AC-5: the level-5 card adds "25% stun 1 s"', () => {
    expect(describeStatusOnHit(FATAL_BLOW, 5)).toBe('25% stun 1 s');
  });

  it('AC-5: levels before and after fromLevel add nothing', () => {
    for (const level of [1, 2, 3, 4, 6]) expect(describeStatusOnHit(FATAL_BLOW, level)).toBe('');
  });

  it('AC-5: no status on hit adds nothing', () => {
    expect(describeStatusOnHit(null, 5)).toBe('');
  });

  it('AC-5: Fire Bolt, Sight and Endure have no status on hit', () => {
    for (const id of ['fireBolt', 'sight', 'endure'] as const) {
      expect(SKILLS[id].statusOnHit).toBeNull();
    }
  });

  it('AC-2: Magnum Break burns from L5 (3 s, 2 per tick, certain)', () => {
    expect(SKILLS.magnumBreak.statusOnHit).toEqual({
      status: 'burn',
      chancePercent: 100,
      durationMs: 3000,
      strength: 2,
      fromLevel: 5,
    });
    expect(describeStatusOnHit(SKILLS.magnumBreak.statusOnHit, 5)).toBe('burn 3 s');
  });

  it('AC-3: Provoke applies vulnerable from L1 (certain)', () => {
    expect(SKILLS.provoke.statusOnHit).toEqual({
      status: 'vulnerable',
      chancePercent: 100,
      durationMs: 3000,
      strength: 0.15,
      fromLevel: 1,
    });
    expect(describeStatusOnHit(SKILLS.provoke.statusOnHit, 1)).toBe('vulnerable 3 s');
  });

  it('AC-1: a status that is certain (100%) leaves the chance out of the card text', () => {
    const burn = { status: 'burn', chancePercent: 100, durationMs: 3000, fromLevel: 5 };
    const stun = { status: 'stun', chancePercent: 25, durationMs: 1000, fromLevel: 5 };
    const slowStun = { status: 'stun', chancePercent: 99, durationMs: 1500, fromLevel: 2 };
    expect(describeStatusOnHit(burn, 5)).toBe('burn 3 s');
    expect(describeStatusOnHit(stun, 5)).toBe('25% stun 1 s');
    expect(describeStatusOnHit(slowStun, 2)).toBe('99% stun 1.5 s');
  });
});
