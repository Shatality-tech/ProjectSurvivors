import { describe, expect, it } from 'vitest';
import { CHARGE_TUNING, ENEMIES, isEnemyId, type EnemyId } from '../../../src/data/enemies';
import { STAGES } from '../../../src/data/stages';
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

describe('slice 44: enemy behaviour data', () => {
  it('AC-3: every stage except the placeholder has a roster enemy that is not a chaser', () => {
    for (const stage of STAGES) {
      if (stage.id === 'placeholderField') continue;
      const behaviours = Object.values(stage.roster).map((id) => ENEMIES[id].behaviour);
      expect(
        behaviours.some((behaviour) => behaviour !== 'chase'),
        stage.id,
      ).toBe(true);
    }
  });

  it('AC-3: the boss def has no behaviour (chase); thiefBugMale charges; the others chase', () => {
    expect(ENEMIES.boss.behaviour).toBe('chase');
    expect(ENEMIES.thiefBugMale.behaviour).toBe('charge');
    for (const id of ['walker', 'swarmer', 'brute', 'tarou', 'thiefBug'] as const) {
      expect(ENEMIES[id].behaviour, id).toBe('chase');
    }
  });

  it('AC-3: every def states a known behaviour', () => {
    for (const enemy of Object.values(ENEMIES)) {
      expect(['chase', 'charge']).toContain(enemy.behaviour);
    }
  });

  it('AC-1: CHARGE_TUNING matches design-numbers section 2', () => {
    expect(CHARGE_TUNING).toEqual({
      rangePx: 200,
      minRangePx: 60,
      windupMs: 600,
      dashSpeed: 360,
      dashMs: 500,
      cooldownMs: 4000,
      firstDelayMs: 1500,
    });
  });
});
