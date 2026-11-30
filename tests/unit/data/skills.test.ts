import { describe, expect, it } from 'vitest';
import {
  MAX_PIERCE,
  MAX_PROJECTILE_COUNT,
  STARTING_SKILL,
  SKILLS,
  type SkillId,
} from '../../../src/data/skills';
import { levelStats } from '../../../src/skills/rules/skillStats';
import { skillDataProblems } from '../../../src/skills/rules/skillValidation';
import { GEM } from '../../../src/data/gems';
import { ENEMIES } from '../../../src/data/enemies';
import { PLAYER, PLAYER_COLOR } from '../../../src/data/player';
import { WORLD } from '../../../src/data/world';

describe('skill data: kind, tags, requires, evolution (phase 9)', () => {
  it('the skill table has no tag, requires or evolution problems', () => {
    expect(skillDataProblems(Object.values(SKILLS))).toEqual([]);
  });

  it('the three skills keep their kinds and carry their RO tags', () => {
    expect(SKILLS.fireBolt.kind).toBe('projectile');
    expect(SKILLS.fireBolt.tags).toEqual({
      damageType: 'magic',
      element: 'fire',
      families: ['bolt'],
    });
    expect(SKILLS.sight.kind).toBe('orbit');
    expect(SKILLS.sight.tags).toEqual({ damageType: 'magic', element: 'fire', families: [] });
    expect(SKILLS.magnumBreak.kind).toBe('nova');
    expect(SKILLS.magnumBreak.tags).toEqual({
      damageType: 'physical',
      element: 'fire',
      families: ['melee'],
    });
  });

  it('no skill has prerequisites or an evolution yet', () => {
    for (const def of Object.values(SKILLS)) {
      expect(def.requires).toEqual([]);
      expect(def.evolution).toBeNull();
    }
  });
});

describe('skill data', () => {
  it('AC-1: bolt exists, id matches key, has 4 upgrades (5 levels) and is the starting skill', () => {
    expect(SKILLS.fireBolt.id).toBe('fireBolt');
    expect(SKILLS.fireBolt.upgrades).toHaveLength(4);
    expect(STARTING_SKILL).toBe('fireBolt');
  });
  it('AC-1: bolt base numbers match design-numbers (L1)', () => {
    expect(SKILLS.fireBolt.base).toEqual({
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
    expect(SKILLS.fireBolt.radius).toBe(4);
    expect(SKILLS.fireBolt.color).toBe(0xff8a2a);
  });
  it('AC-1: every skill def has a numeric colour and a positive radius', () => {
    for (const def of Object.values(SKILLS)) {
      expect(Number.isInteger(def.color)).toBe(true);
      expect(def.radius).toBeGreaterThan(0);
    }
  });
  it('AC-1: skill colours are distinct from each other', () => {
    const ids = Object.keys(SKILLS) as SkillId[];
    const colors = ids.map((id) => SKILLS[id].color);
    expect(new Set(colors).size).toBe(colors.length);
  });
  it('AC-1: skill colours are distinct from every enemy colour and from the player colour', () => {
    const enemyColors = Object.values(ENEMIES).map((enemy) => enemy.color);
    for (const def of Object.values(SKILLS)) {
      expect(enemyColors).not.toContain(def.color);
      expect(def.color).not.toBe(PLAYER_COLOR);
    }
  });
  it('AC-2: gem colour is 0x5ce1ff and distinct from player, enemies and skills', () => {
    expect(GEM.color).toBe(0x5ce1ff);
    expect(GEM.color).not.toBe(PLAYER_COLOR);
    expect(Object.values(ENEMIES).map((enemy) => enemy.color)).not.toContain(GEM.color);
    expect(Object.values(SKILLS).map((def) => def.color)).not.toContain(GEM.color);
  });
  it('AC-2: gem radius 5 px and speed 300 px/s; pickup radius 100 px; gem pool 200', () => {
    expect(GEM.radius).toBe(5);
    expect(GEM.speed).toBe(300);
    expect(PLAYER.gemPickupRadius).toBe(100);
    expect(WORLD.gemPoolSize).toBe(200);
  });
  it('AC-2: every skill stays within MAX_PIERCE and MAX_PROJECTILE_COUNT at its max level', () => {
    expect(MAX_PIERCE).toBe(8);
    expect(MAX_PROJECTILE_COUNT).toBe(8);
    for (const def of Object.values(SKILLS)) {
      const maxLevel = def.upgrades.length + 1;
      const stats = levelStats(def.base, def.upgrades, maxLevel);
      expect(stats.pierce).toBeLessThanOrEqual(MAX_PIERCE);
      expect(stats.count).toBeLessThanOrEqual(MAX_PROJECTILE_COUNT);
    }
  });
  it('AC-6: bolt at level 5 has count 3 and pierce 2; level 2 has count 2', () => {
    const upgrades = SKILLS.fireBolt.upgrades;
    expect(levelStats(SKILLS.fireBolt.base, upgrades, 2).count).toBe(2);
    const top = levelStats(SKILLS.fireBolt.base, upgrades, 5);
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
