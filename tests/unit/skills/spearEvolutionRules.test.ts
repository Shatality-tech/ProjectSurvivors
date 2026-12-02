import { describe, expect, it } from 'vitest';
import { findToughestInRange } from '../../../src/skills/rules/targeting';
import { collectSplash, rollsFreeThrow } from '../../../src/skills/rules/strike';
import { pullDistance } from '../../../src/skills/rules/line';

// Slice 19d: the pure rules, "Implementation plan" section 3.

interface Candidate {
  x: number;
  y: number;
  active: boolean;
  hp: number;
}
const enemy = (x: number, y: number, hp: number, active = true): Candidate => ({
  x,
  y,
  active,
  hp,
});
const NO_PRIORITY = -1;

describe('AC-2: findToughestInRange', () => {
  it('AC-2: the highest HP in range wins over the nearest', () => {
    const list = [enemy(60, 0, 200), enemy(140, 0, 1000)];
    expect(findToughestInRange(0, 0, list, 150, NO_PRIORITY)).toBe(1);
  });

  it('AC-2: the priority index (boss) wins whatever the others HP, when active and in range', () => {
    const list = [enemy(60, 0, 100000), enemy(120, 0, 800)];
    expect(findToughestInRange(0, 0, list, 150, 1)).toBe(1);
  });

  it('AC-2: a priority index out of range falls back to the highest HP', () => {
    const list = [enemy(60, 0, 200), enemy(400, 0, 800)];
    expect(findToughestInRange(0, 0, list, 150, 1)).toBe(0);
  });

  it('AC-2: an inactive priority index falls back to the highest HP', () => {
    const list = [enemy(60, 0, 200), enemy(100, 0, 800, false)];
    expect(findToughestInRange(0, 0, list, 150, 1)).toBe(0);
  });

  it('AC-2: a tie in HP goes to the nearer enemy', () => {
    const list = [enemy(100, 0, 500), enemy(50, 0, 500), enemy(120, 0, 500)];
    expect(findToughestInRange(0, 0, list, 150, NO_PRIORITY)).toBe(1);
  });

  it('AC-2: a tie in HP and distance goes to the lower index', () => {
    const list = [enemy(0, 80, 500), enemy(80, 0, 500), enemy(-80, 0, 500)];
    expect(findToughestInRange(0, 0, list, 150, NO_PRIORITY)).toBe(0);
  });

  it('AC-2: an enemy at exactly the range counts (inclusive); one px beyond does not', () => {
    expect(findToughestInRange(0, 0, [enemy(150, 0, 10)], 150, NO_PRIORITY)).toBe(0);
    expect(findToughestInRange(0, 0, [enemy(151, 0, 10)], 150, NO_PRIORITY)).toBe(-1);
  });

  it('AC-2: tougher enemies out of range are ignored', () => {
    const list = [enemy(400, 0, 99999), enemy(100, 0, 5)];
    expect(findToughestInRange(0, 0, list, 150, NO_PRIORITY)).toBe(1);
  });

  it('AC-2: inactive enemies are skipped, even the toughest', () => {
    const list = [enemy(50, 0, 9999, false), enemy(100, 0, 5)];
    expect(findToughestInRange(0, 0, list, 150, NO_PRIORITY)).toBe(1);
  });

  it('AC-2: no candidates, or none in range, returns -1', () => {
    expect(findToughestInRange(0, 0, [], 150, NO_PRIORITY)).toBe(-1);
    expect(findToughestInRange(0, 0, [enemy(300, 0, 10)], 150, NO_PRIORITY)).toBe(-1);
  });

  it('AC-2: measures from the given origin', () => {
    const list = [enemy(0, 0, 900), enemy(210, 100, 10)];
    expect(findToughestInRange(200, 100, list, 50, NO_PRIORITY)).toBe(1);
  });
});

describe('AC-3: rollsFreeThrow', () => {
  it('AC-3: a roll under 10 % succeeds, 0.10 and above fails (strictly below)', () => {
    expect(rollsFreeThrow(10, 0)).toBe(true);
    expect(rollsFreeThrow(10, 0.099)).toBe(true);
    expect(rollsFreeThrow(10, 0.1)).toBe(false);
    expect(rollsFreeThrow(10, 0.5)).toBe(false);
  });

  it('AC-3: 100 % always succeeds for a roll in [0, 1)', () => {
    expect(rollsFreeThrow(100, 0.999999)).toBe(true);
  });
});

describe('AC-2 / AC-3: splash collection for the finishers', () => {
  const walker = (x: number, y: number, active = true) => ({ x, y, active, def: { radius: 14 } });

  it('AC-3: the target is excluded; a walker 55 px away (edge rule 50 + 14) is in, 70 px away is out', () => {
    const list = [walker(150, 0), walker(150, 55), walker(150, -70)];
    const out = new Array<number>(8).fill(-1);
    expect(collectSplash(0, list, 50, out)).toBe(1);
    expect(out[0]).toBe(1);
  });

  it('AC-2: the Clashing Spiral burst (60 px): 40 px in, 90 px out', () => {
    const list = [walker(140, 0), walker(140, 40), walker(140, 90)];
    const out = new Array<number>(8).fill(-1);
    expect(collectSplash(0, list, 60, out)).toBe(1);
    expect(out[0]).toBe(1);
  });
});

describe('AC-4: pullDistance', () => {
  it('AC-4: an enemy 220 px along the thrust is pulled 190 px (to 30 px from the player)', () => {
    expect(pullDistance(220, 30)).toBe(190);
  });

  it('AC-4: an enemy exactly 30 px along stays', () => {
    expect(pullDistance(30, 30)).toBe(0);
  });

  it('AC-4: an enemy already within 30 px is never pushed outward (never negative)', () => {
    expect(pullDistance(20, 30)).toBe(0);
    expect(pullDistance(0, 30)).toBe(0);
  });

  it('AC-4: an enemy behind the player (negative along) is not pulled', () => {
    expect(pullDistance(-10, 30)).toBe(0);
  });

  it('AC-4: a pull-to of 0 pulls all the way', () => {
    expect(pullDistance(100, 0)).toBe(100);
  });
});
