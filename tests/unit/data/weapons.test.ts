import { describe, expect, it } from 'vitest';
import {
  MAX_PIERCE,
  MAX_PROJECTILE_COUNT,
  STARTING_WEAPON,
  WEAPONS,
  type WeaponId,
} from '../../../src/data/weapons';
import { weaponStatsAt } from '../../../src/weapons/rules/weaponStats';
import { GEM } from '../../../src/data/gems';
import { ENEMIES } from '../../../src/data/enemies';
import { PLAYER, PLAYER_COLOR } from '../../../src/data/player';
import { WORLD } from '../../../src/data/world';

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
  // Colour changed from cyan 0x5ad1ff to orange by the owner in slice 11 (Fireball, AC-8).
  it('AC-1: bolt projectile radius is 4 and colour is orange 0xff8a2a', () => {
    expect(WEAPONS.bolt.radius).toBe(4);
    expect(WEAPONS.bolt.color).toBe(0xff8a2a);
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
  it('AC-2: gem colour is 0x5ce1ff and distinct from player, enemies and weapons', () => {
    expect(GEM.color).toBe(0x5ce1ff);
    expect(GEM.color).not.toBe(PLAYER_COLOR);
    expect(Object.values(ENEMIES).map((enemy) => enemy.color)).not.toContain(GEM.color);
    expect(Object.values(WEAPONS).map((def) => def.color)).not.toContain(GEM.color);
  });
  it('AC-2: gem radius 5 px and speed 300 px/s; pickup radius 100 px; gem pool 200', () => {
    expect(GEM.radius).toBe(5);
    expect(GEM.speed).toBe(300);
    expect(PLAYER.gemPickupRadius).toBe(100);
    expect(WORLD.gemPoolSize).toBe(200);
  });
  it('AC-2: every weapon stays within MAX_PIERCE and MAX_PROJECTILE_COUNT at its max level', () => {
    expect(MAX_PIERCE).toBe(8);
    expect(MAX_PROJECTILE_COUNT).toBe(8);
    for (const def of Object.values(WEAPONS)) {
      const maxLevel = def.upgrades.length + 1;
      const stats = weaponStatsAt(def.base, def.upgrades, maxLevel);
      expect(stats.pierce).toBeLessThanOrEqual(MAX_PIERCE);
      expect(stats.count).toBeLessThanOrEqual(MAX_PROJECTILE_COUNT);
    }
  });
  it('AC-6: bolt at level 5 has count 3 and pierce 2; level 2 has count 2', () => {
    const upgrades = WEAPONS.bolt.upgrades;
    expect(weaponStatsAt(WEAPONS.bolt.base, upgrades, 2).count).toBe(2);
    const top = weaponStatsAt(WEAPONS.bolt.base, upgrades, 5);
    expect(top.count).toBe(3);
    expect(top.pierce).toBe(2);
    expect(top.damage).toBe(15);
    expect(top.cooldownMs).toBeCloseTo(640);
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
