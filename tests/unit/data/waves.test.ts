import { describe, expect, it } from 'vitest';
import { BOSS_SPAWN_MS, RUN_LENGTH_MS, WAVES } from '../../../src/data/waves';
import { WORLD } from '../../../src/data/world';

describe('wave data', () => {
  it('AC-1: first row starts at 0 and startMs strictly increases', () => {
    expect(WAVES[0]!.startMs).toBe(0);
    for (let i = 1; i < WAVES.length; i++) {
      expect(WAVES[i]!.startMs).toBeGreaterThan(WAVES[i - 1]!.startMs);
    }
  });

  it('AC-1: each mix sums to 100 and has only walker, swarmer, brute', () => {
    for (const row of WAVES) {
      expect(Object.keys(row.mix).sort()).toEqual(['brute', 'swarmer', 'walker']);
      const { walker, swarmer, brute } = row.mix;
      expect(walker + swarmer + brute).toBe(100);
      for (const weight of [walker, swarmer, brute]) expect(weight).toBeGreaterThanOrEqual(0);
    }
  });

  it('AC-1: rates are > 0 and maxAlive fits the regular enemy pool', () => {
    for (const row of WAVES) {
      expect(Number.isFinite(row.spawnsPerSecond)).toBe(true);
      expect(row.spawnsPerSecond).toBeGreaterThan(0);
      expect(row.maxAlive).toBeGreaterThan(0);
      expect(row.maxAlive).toBeLessThanOrEqual(WORLD.enemyPoolSize);
    }
  });

  it('AC-1: boss spawn time is before the run length; both match design-numbers', () => {
    expect(BOSS_SPAWN_MS).toBe(240000);
    expect(RUN_LENGTH_MS).toBe(300000);
    expect(BOSS_SPAWN_MS).toBeLessThan(RUN_LENGTH_MS);
  });

  it('AC-1: the table matches design-numbers section 4 exactly', () => {
    expect(WAVES).toEqual([
      {
        startMs: 0,
        spawnsPerSecond: 1.0,
        maxAlive: 20,
        mix: { walker: 100, swarmer: 0, brute: 0 },
      },
      {
        startMs: 30000,
        spawnsPerSecond: 1.5,
        maxAlive: 35,
        mix: { walker: 70, swarmer: 30, brute: 0 },
      },
      {
        startMs: 60000,
        spawnsPerSecond: 3.0,
        maxAlive: 70,
        mix: { walker: 50, swarmer: 50, brute: 0 },
      },
      {
        startMs: 120000,
        spawnsPerSecond: 3.5,
        maxAlive: 100,
        mix: { walker: 40, swarmer: 40, brute: 20 },
      },
      {
        startMs: 180000,
        spawnsPerSecond: 5.0,
        maxAlive: 150,
        mix: { walker: 30, swarmer: 45, brute: 25 },
      },
      {
        startMs: 240000,
        spawnsPerSecond: 5.0,
        maxAlive: 150,
        mix: { walker: 30, swarmer: 50, brute: 20 },
      },
    ]);
  });
});
