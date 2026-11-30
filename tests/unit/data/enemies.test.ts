import { describe, expect, it } from 'vitest';
import { ENEMIES, isEnemyId, type EnemyId } from '../../../src/data/enemies';
import { WAVES } from '../../../src/data/waves';
import { WORLD } from '../../../src/data/world';
import { PLAYER } from '../../../src/data/player';

describe('enemy data', () => {
  it('AC-1: has walker, swarmer, brute (and boss) entries whose id matches the key', () => {
    for (const key of ['walker', 'swarmer', 'brute', 'boss'] as const) {
      expect(ENEMIES[key]).toBeDefined();
      expect(ENEMIES[key].id).toBe(key);
    }
  });

  it('AC-1: numbers match design-numbers section 2', () => {
    const pick = (id: EnemyId): number[] => {
      const e = ENEMIES[id];
      return [e.hp, e.speed, e.contactDamage, e.xp, e.radius];
    };
    expect(pick('walker')).toEqual([10, 70, 8, 1, 14]);
    expect(pick('swarmer')).toEqual([6, 115, 5, 1, 10]);
    expect(pick('brute')).toEqual([50, 50, 15, 4, 22]);
    expect(pick('boss')).toEqual([800, 75, 30, 0, 40]);
  });

  it('AC-1: all numbers are finite and > 0 (xp >= 0)', () => {
    for (const e of Object.values(ENEMIES)) {
      for (const n of [e.hp, e.speed, e.contactDamage, e.radius]) {
        expect(Number.isFinite(n)).toBe(true);
        expect(n).toBeGreaterThan(0);
      }
      expect(Number.isFinite(e.xp)).toBe(true);
      expect(e.xp).toBeGreaterThanOrEqual(0);
    }
  });

  it('AC-1: isEnemyId accepts known ids and rejects others', () => {
    expect(isEnemyId('walker')).toBe(true);
    expect(isEnemyId('boss')).toBe(true);
    expect(isEnemyId('dragon')).toBe(false);
    expect(isEnemyId('')).toBe(false);
    expect(isEnemyId('toString')).toBe(false);
  });
});

describe('world and wave data', () => {
  it('AC-3: world numbers match design-numbers', () => {
    expect(WORLD.spawnRingRadius).toBe(600);
    expect(WORLD.recycleRadius).toBe(900);
    expect(WORLD.enemyPoolSize).toBe(150);
    expect(WORLD.benchEnemyPoolSize).toBe(300);
  });

  it('AC-3: early wave is one walker per second, max 20 alive', () => {
    // Slice 06: EARLY_WAVE became the WAVES table; same rule, new shape.
    expect(WAVES[0]).toEqual({
      startMs: 0,
      spawnsPerSecond: 1,
      maxAlive: 20,
      mix: { walker: 100, swarmer: 0, brute: 0 },
    });
  });

  it('AC-2: player invulnerability window is 500 ms', () => {
    expect(PLAYER.invulnerabilityMs).toBe(500);
  });
});
