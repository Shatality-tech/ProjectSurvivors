import { describe, expect, it } from 'vitest';
import { STARTING_WEAPON, WEAPONS, type WeaponId } from '../../src/data/weapons';
import { ENEMIES } from '../../src/data/enemies';
import { PLAYER_COLOR } from '../../src/data/player';
import { WORLD } from '../../src/data/world';

describe('weapon data', () => {
  it('AC-1: bolt exists, id matches key, has 4 upgrades (5 levels) and is the starting weapon', () => {
    expect(WEAPONS.bolt.id).toBe('bolt');
    expect(WEAPONS.bolt.upgrades).toHaveLength(4);
    expect(STARTING_WEAPON).toBe('bolt');
  });
  it('AC-1: bolt base numbers match design-numbers (L1)', () => {
    expect(WEAPONS.bolt.base).toEqual({
      damage: 10,
      cooldownMs: 800,
      count: 1,
      pierce: 1,
      speed: 400,
      range: 400,
    });
  });
  it('AC-1: bolt projectile radius is 4 and colour is cyan 0x5ad1ff', () => {
    expect(WEAPONS.bolt.radius).toBe(4);
    expect(WEAPONS.bolt.color).toBe(0x5ad1ff);
  });
  it('AC-1: every weapon def has a numeric colour and a positive radius', () => {
    for (const def of Object.values(WEAPONS)) {
      expect(Number.isInteger(def.color)).toBe(true);
      expect(def.radius).toBeGreaterThan(0);
    }
  });
  it('AC-1: weapon colours are distinct from each other', () => {
    const ids = Object.keys(WEAPONS) as WeaponId[];
    const colors = ids.map((id) => WEAPONS[id].color);
    expect(new Set(colors).size).toBe(colors.length);
  });
  it('AC-1: weapon colours are distinct from every enemy colour and from the player colour', () => {
    const enemyColors = Object.values(ENEMIES).map((enemy) => enemy.color);
    for (const def of Object.values(WEAPONS)) {
      expect(enemyColors).not.toContain(def.color);
      expect(def.color).not.toBe(PLAYER_COLOR);
    }
  });
  it('AC-1: player colour is 0xe8d36a', () => {
    expect(PLAYER_COLOR).toBe(0xe8d36a);
  });
});

describe('enemy colours and sizes', () => {
  it('AC-1: enemy colours are distinct from each other and from the player colour', () => {
    const colors = Object.values(ENEMIES).map((enemy) => enemy.color);
    expect(new Set(colors).size).toBe(colors.length);
    expect(colors).not.toContain(PLAYER_COLOR);
  });
  it('AC-1: enemy radius grows with strength: swarmer < walker < brute < boss', () => {
    expect(ENEMIES.swarmer.radius).toBe(10);
    expect(ENEMIES.walker.radius).toBe(14);
    expect(ENEMIES.brute.radius).toBe(22);
    expect(ENEMIES.boss.radius).toBe(40);
    expect(ENEMIES.swarmer.radius).toBeLessThan(ENEMIES.walker.radius);
    expect(ENEMIES.walker.radius).toBeLessThan(ENEMIES.brute.radius);
    expect(ENEMIES.brute.radius).toBeLessThan(ENEMIES.boss.radius);
  });
});

describe('world data', () => {
  it('AC-1: projectile pool is 100 (bench 200)', () => {
    expect(WORLD.projectilePoolSize).toBe(100);
    expect(WORLD.benchProjectilePoolSize).toBe(200);
  });
});
