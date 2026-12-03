import { describe, expect, it } from 'vitest';
import { levelStats, skillStats, type StatModifier } from '../../../src/skills/rules/skillStats';
import { SKILLS } from '../../../src/data/skills';

const at = (level: number) => levelStats(SKILLS.fireBolt.base, SKILLS.fireBolt.upgrades, level);

describe('skill stats per level (bolt)', () => {
  it('AC-1: L1 is the base stats', () => {
    expect(at(1)).toEqual({
      damage: 10,
      cooldownMs: 800,
      count: 1,
      pierce: 1,
      speed: 400,
      range: 400,
      area: 0,
    });
  });
  it('AC-1: L2 has count 2, rest as L1', () => {
    expect(at(2)).toEqual({
      damage: 10,
      cooldownMs: 800,
      count: 2,
      pierce: 1,
      speed: 400,
      range: 400,
      area: 0,
    });
  });
  it('AC-1: L3 has damage 15 and keeps count 2', () => {
    expect(at(3)).toEqual({
      damage: 15,
      cooldownMs: 800,
      count: 2,
      pierce: 1,
      speed: 400,
      range: 400,
      area: 0,
    });
  });
  it('AC-1: L4 has cooldownMs 640 and keeps earlier changes', () => {
    expect(at(4)).toEqual({
      damage: 15,
      cooldownMs: 640,
      count: 2,
      pierce: 1,
      speed: 400,
      range: 400,
      area: 0,
    });
  });
  it('AC-1: L5 has count 3 and pierce 2 and keeps earlier changes', () => {
    expect(at(5)).toEqual({
      damage: 15,
      cooldownMs: 640,
      count: 3,
      pierce: 2,
      speed: 400,
      range: 400,
      area: 0,
    });
  });
  it('AC-1: level 0, 6, negative and non-integer throw RangeError', () => {
    for (const level of [0, 6, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => at(level)).toThrow(RangeError);
    }
  });
  it('AC-1: the bound follows upgrades.length + 1 (generic, not hard-coded to 5)', () => {
    const base = { damage: 1, cooldownMs: 100, count: 1, pierce: 1, speed: 1, range: 1, area: 0 };
    expect(levelStats(base, [], 1)).toEqual(base);
    expect(() => levelStats(base, [], 2)).toThrow(RangeError);
  });
  it('AC-1: levelStats does not mutate the base and returns a new object', () => {
    const before = { ...SKILLS.fireBolt.base };
    const result = at(1);
    expect(SKILLS.fireBolt.base).toEqual(before);
    expect(result).not.toBe(SKILLS.fireBolt.base);
  });
});

describe('Bash stats per level (slice 16, AC-5)', () => {
  const LIMITS = { maxCooldownReduction: 0.75 };
  const bash = (level: number) => skillStats(SKILLS.bash, level, [], LIMITS);
  const DAMAGE = [20, 26, 26, 26, 34];
  const COOLDOWN = [1000, 1000, 800, 800, 800];
  const AREA = [30, 30, 30, 45, 45];

  it('AC-5: skillStats for Bash L1..L5 gives damage 20/26/26/26/34', () => {
    for (let level = 1; level <= 5; level++) expect(bash(level).damage).toBe(DAMAGE[level - 1]);
  });

  it('AC-5: cooldown is 1000/1000/800/800/800 ms', () => {
    for (let level = 1; level <= 5; level++) {
      expect(bash(level).cooldownMs).toBeCloseTo(COOLDOWN[level - 1]!, 6);
    }
  });

  it('AC-5: reach (range) stays 110 at every level', () => {
    for (let level = 1; level <= 5; level++) expect(bash(level).range).toBe(110);
  });

  it('AC-5: area (splash) is 30/30/30/45/45', () => {
    for (let level = 1; level <= 5; level++) expect(bash(level).area).toBe(AREA[level - 1]);
  });

  it('AC-5: Bash is a single hit with no pierce or speed (count 1, pierce 0, speed 0)', () => {
    const stats = bash(1);
    expect(stats.count).toBe(1);
    expect(stats.pierce).toBe(0);
    expect(stats.speed).toBe(0);
  });

  it('AC-5: levels 0 and 6 throw RangeError', () => {
    expect(() => bash(0)).toThrow(RangeError);
    expect(() => bash(6)).toThrow(RangeError);
  });

  it('AC-5: every other skill has area 0 at every level', () => {
    for (const id of ['fireBolt', 'sight', 'magnumBreak'] as const) {
      for (let level = 1; level <= 5; level++) {
        expect(skillStats(SKILLS[id], level, [], LIMITS).area).toBe(0);
      }
    }
  });

  it('AC-5: an area modifier scales Bash splash and no other stat', () => {
    const mods: StatModifier[] = [
      { stat: 'area', filter: { family: 'melee' }, add: 0, bonus: 0.1 },
    ];
    const stats = skillStats(SKILLS.bash, 4, mods, LIMITS);
    expect(stats.area).toBeCloseTo(49.5, 6);
    expect(stats.range).toBe(110);
    expect(stats.damage).toBe(26);
  });

  it('AC-5: a flat area add comes before bonuses like the other stats', () => {
    const mods: StatModifier[] = [{ stat: 'area', filter: { kind: 'strike' }, add: 5, bonus: 0.1 }];
    expect(skillStats(SKILLS.bash, 1, mods, LIMITS).area).toBeCloseTo(38.5, 6);
  });

  it('AC-5: levelStats applies areaAdd cumulatively', () => {
    expect(levelStats(SKILLS.bash.base, SKILLS.bash.upgrades, 5).area).toBe(45);
    const base = { damage: 1, cooldownMs: 100, count: 1, pierce: 0, speed: 0, range: 1, area: 10 };
    expect(levelStats(base, [{ areaAdd: 5 }, { areaAdd: 5 }], 3).area).toBe(20);
  });

  it('AC-5: a negative total area is a RangeError', () => {
    const mods: StatModifier[] = [{ stat: 'area', filter: {}, add: 0, bonus: -2 }];
    expect(() => skillStats(SKILLS.bash, 1, mods, LIMITS)).toThrow(RangeError);
  });
});
