import { describe, expect, it } from 'vitest';
import { applyDamage, scaledCooldown, scaledDamage } from '../../../src/weapons/rules/weaponMath';

describe('scaledDamage', () => {
  it('AC-1: bonus 0 keeps the base', () => {
    expect(scaledDamage(10, 0)).toBeCloseTo(10);
  });
  it('AC-1: bonus 0.5 gives 15', () => {
    expect(scaledDamage(10, 0.5)).toBeCloseTo(15);
  });
  it('AC-1: base 0 gives 0', () => {
    expect(scaledDamage(0, 0.5)).toBeCloseTo(0);
  });
  it('AC-1: negative or non-finite base or bonus throw RangeError', () => {
    expect(() => scaledDamage(-1, 0)).toThrow(RangeError);
    expect(() => scaledDamage(10, -0.1)).toThrow(RangeError);
    expect(() => scaledDamage(Number.NaN, 0)).toThrow(RangeError);
    expect(() => scaledDamage(10, Number.NaN)).toThrow(RangeError);
    expect(() => scaledDamage(Number.POSITIVE_INFINITY, 0)).toThrow(RangeError);
    expect(() => scaledDamage(10, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe('scaledCooldown', () => {
  it('AC-1: reduction 0 keeps the base', () => {
    expect(scaledCooldown(800, 0)).toBeCloseTo(800);
  });
  it('AC-1: 640 with reduction 0.4 gives 384', () => {
    expect(scaledCooldown(640, 0.4)).toBeCloseTo(384);
  });
  it('AC-1: reduction just below 1 is allowed', () => {
    expect(scaledCooldown(800, 0.99)).toBeCloseTo(8);
  });
  it('AC-1: reduction < 0, >= 1 or non-finite throws RangeError', () => {
    expect(() => scaledCooldown(800, -0.1)).toThrow(RangeError);
    expect(() => scaledCooldown(800, 1)).toThrow(RangeError);
    expect(() => scaledCooldown(800, 1.5)).toThrow(RangeError);
    expect(() => scaledCooldown(800, Number.NaN)).toThrow(RangeError);
    expect(() => scaledCooldown(800, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
  it('AC-1: negative or non-finite base throws RangeError', () => {
    expect(() => scaledCooldown(-1, 0)).toThrow(RangeError);
    expect(() => scaledCooldown(Number.NaN, 0)).toThrow(RangeError);
    expect(() => scaledCooldown(Number.POSITIVE_INFINITY, 0)).toThrow(RangeError);
  });
});

describe('applyDamage', () => {
  it('AC-1: 10 - 4 leaves 6', () => {
    expect(applyDamage(10, 4)).toBe(6);
  });
  it('AC-1: overkill clamps at 0', () => {
    expect(applyDamage(3, 10)).toBe(0);
  });
  it('AC-1: exact kill gives 0 and zero damage changes nothing', () => {
    expect(applyDamage(10, 10)).toBe(0);
    expect(applyDamage(10, 0)).toBe(10);
  });
  it('AC-1: negative or non-finite hp or amount throws RangeError', () => {
    expect(() => applyDamage(-1, 1)).toThrow(RangeError);
    expect(() => applyDamage(10, -1)).toThrow(RangeError);
    expect(() => applyDamage(Number.NaN, 1)).toThrow(RangeError);
    expect(() => applyDamage(10, Number.NaN)).toThrow(RangeError);
    expect(() => applyDamage(10, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
