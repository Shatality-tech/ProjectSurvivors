import { describe, expect, it } from 'vitest';
import { levelStats } from '../../../src/skills/rules/skillStats';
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
    });
  });
  it('AC-1: level 0, 6, negative and non-integer throw RangeError', () => {
    for (const level of [0, 6, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => at(level)).toThrow(RangeError);
    }
  });
  it('AC-1: the bound follows upgrades.length + 1 (generic, not hard-coded to 5)', () => {
    const base = { damage: 1, cooldownMs: 100, count: 1, pierce: 1, speed: 1, range: 1 };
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
