import { describe, expect, it } from 'vitest';
import { BreakBar, type BreakBarTuning } from '../../../src/enemies/rules/breakBar';

// Slice 16c (docs/slices/16c-break-bar.md) AC-1: the pure break bar rules.

const TUNING: BreakBarTuning = {
  firstSize: 100,
  sizeGrowth: 1.5,
  drainPerSecond: 4,
  drainDelayMs: 2000,
  brokenMs: 3000,
  brokenDamageFactor: 1.3,
  punishFactor: 2,
};

const newBar = () => new BreakBar(TUNING);

describe('BreakBar fill', () => {
  it('AC-1: a new bar is empty, size 100, no breaks, not broken', () => {
    const bar = newBar();
    expect(bar.valueAt(0)).toBe(0);
    expect(bar.size).toBe(100);
    expect(bar.breaks).toBe(0);
    expect(bar.isBroken(0)).toBe(false);
    expect(bar.fractionAt(0)).toBe(0);
  });

  it('AC-1: fill adds power and returns false while below the size', () => {
    const bar = newBar();
    expect(bar.fill(25, 1000)).toBe(false);
    expect(bar.valueAt(1000)).toBe(25);
    expect(bar.fill(10, 1000)).toBe(false);
    expect(bar.valueAt(1000)).toBe(35);
    expect(bar.fractionAt(1000)).toBeCloseTo(0.35, 9);
  });

  it('AC-1: the fill that reaches the size exactly breaks it', () => {
    const bar = newBar();
    bar.fill(75, 0);
    expect(bar.fill(25, 500)).toBe(true);
    expect(bar.breaks).toBe(1);
    expect(bar.size).toBe(150);
    expect(bar.valueAt(500)).toBe(0);
    expect(bar.brokenUntilMs).toBe(3500);
  });

  it('AC-1: an overflow is dropped (value 0 after the break, not the remainder)', () => {
    const bar = newBar();
    bar.fill(90, 0);
    expect(bar.fill(40, 0)).toBe(true);
    expect(bar.valueAt(0)).toBe(0);
    expect(bar.valueAt(3000)).toBe(0);
    // after the break the next fill starts from 0
    bar.fill(10, 3000);
    expect(bar.valueAt(3000)).toBe(10);
  });

  it('AC-1: the size grows x1.5 after each break (100, 150, 225)', () => {
    const bar = newBar();
    expect(bar.fill(100, 0)).toBe(true);
    expect(bar.size).toBe(150);
    expect(bar.fill(150, 3000)).toBe(true);
    expect(bar.size).toBe(225);
    expect(bar.breaks).toBe(2);
    expect(bar.fill(224, 6000)).toBe(false);
    expect(bar.fill(1, 6000)).toBe(true);
    expect(bar.size).toBe(337.5);
  });

  it('AC-1: fills while broken are ignored (return false, value stays 0)', () => {
    const bar = newBar();
    bar.fill(100, 0);
    expect(bar.fill(50, 1000)).toBe(false);
    expect(bar.valueAt(1000)).toBe(0);
    expect(bar.breaks).toBe(1);
    expect(bar.brokenUntilMs).toBe(3000);
    expect(bar.fill(150, 2999)).toBe(false);
    expect(bar.breaks).toBe(1);
  });

  it('AC-1: a fill at exactly the end time counts again', () => {
    const bar = newBar();
    bar.fill(100, 0);
    expect(bar.fill(20, 3000)).toBe(false);
    expect(bar.valueAt(3000)).toBe(20);
  });

  it('AC-1: a zero-power fill changes nothing', () => {
    const bar = newBar();
    expect(bar.fill(0, 100)).toBe(false);
    expect(bar.valueAt(100)).toBe(0);
  });
});

describe('BreakBar drain', () => {
  it('AC-1: no drain for 2000 ms after the last fill', () => {
    const bar = newBar();
    bar.fill(50, 1000);
    expect(bar.valueAt(1000)).toBe(50);
    expect(bar.valueAt(2999)).toBe(50);
    expect(bar.valueAt(3000)).toBe(50);
  });

  it('AC-1: drains 4 per second after the delay', () => {
    const bar = newBar();
    bar.fill(50, 0);
    expect(bar.valueAt(4000)).toBeCloseTo(42, 9);
    expect(bar.valueAt(4500)).toBeCloseTo(40, 9);
    expect(bar.valueAt(2250)).toBeCloseTo(49, 9);
  });

  it('AC-1: a new fill restarts the delay from the drained value', () => {
    const bar = newBar();
    bar.fill(50, 0);
    bar.fill(10, 4500); // 40 + 10
    expect(bar.valueAt(4500)).toBeCloseTo(50, 9);
    expect(bar.valueAt(6500)).toBeCloseTo(50, 9);
    expect(bar.valueAt(7500)).toBeCloseTo(46, 9);
  });

  it('AC-1: never below 0', () => {
    const bar = newBar();
    bar.fill(5, 0);
    expect(bar.valueAt(2000 + 1250)).toBeCloseTo(0, 9);
    expect(bar.valueAt(100000)).toBe(0);
    expect(bar.fractionAt(100000)).toBe(0);
  });

  it('AC-1: valueAt is a pure read (calling it does not change the stored value)', () => {
    const bar = newBar();
    bar.fill(50, 0);
    bar.valueAt(10000);
    expect(bar.valueAt(4500)).toBeCloseTo(40, 9);
  });
});

describe('BreakBar broken state', () => {
  it('AC-1: isBroken is true until exactly the end time (exclusive)', () => {
    const bar = newBar();
    bar.fill(100, 1000);
    expect(bar.isBroken(1000)).toBe(true);
    expect(bar.isBroken(3999)).toBe(true);
    expect(bar.isBroken(4000)).toBe(false);
    expect(bar.isBroken(5000)).toBe(false);
  });

  it('AC-1: fractionAt while broken drains from 1 to 0 over the break', () => {
    const bar = newBar();
    bar.fill(100, 0);
    expect(bar.fractionAt(0)).toBe(1);
    expect(bar.fractionAt(1500)).toBeCloseTo(0.5, 9);
    expect(bar.fractionAt(2999)).toBeCloseTo(1 / 3000, 9);
    expect(bar.fractionAt(3000)).toBe(0);
  });

  it('AC-1: the value reads 0 while broken', () => {
    const bar = newBar();
    bar.fill(100, 0);
    expect(bar.valueAt(1500)).toBe(0);
  });
});

describe('BreakBar damageTakenFactor', () => {
  it('AC-1: 1 when not broken, for both punish and normal', () => {
    const bar = newBar();
    expect(bar.damageTakenFactor(0, false)).toBe(1);
    expect(bar.damageTakenFactor(0, true)).toBe(1);
  });

  it('AC-1: 1.3 broken, 2.6 broken and punish', () => {
    const bar = newBar();
    bar.fill(100, 0);
    expect(bar.damageTakenFactor(100, false)).toBeCloseTo(1.3, 9);
    expect(bar.damageTakenFactor(100, true)).toBeCloseTo(2.6, 9);
  });

  it('AC-1: back to 1 at the end time', () => {
    const bar = newBar();
    bar.fill(100, 0);
    expect(bar.damageTakenFactor(2999, true)).toBeCloseTo(2.6, 9);
    expect(bar.damageTakenFactor(3000, true)).toBe(1);
    expect(bar.damageTakenFactor(3000, false)).toBe(1);
  });
});

describe('BreakBar reset', () => {
  it('AC-1: reset clears value, size, breaks and the broken state', () => {
    const bar = newBar();
    bar.fill(100, 0);
    bar.fill(150, 3000);
    bar.fill(20, 6000);
    bar.reset();
    expect(bar.size).toBe(100);
    expect(bar.breaks).toBe(0);
    expect(bar.brokenUntilMs).toBe(0);
    expect(bar.valueAt(6000)).toBe(0);
    expect(bar.isBroken(6000)).toBe(false);
    expect(bar.isBroken(0)).toBe(false);
  });

  it('AC-1: reset while broken frees it at once and a fresh bar can break again', () => {
    const bar = newBar();
    bar.fill(100, 0);
    bar.reset();
    expect(bar.isBroken(100)).toBe(false);
    expect(bar.fill(100, 100)).toBe(true);
    expect(bar.size).toBe(150);
  });
});

describe('BreakBar tuning', () => {
  it('AC-1: uses the tuning it is given', () => {
    const bar = new BreakBar({ ...TUNING, firstSize: 40, brokenMs: 1000, brokenDamageFactor: 2 });
    expect(bar.fill(40, 0)).toBe(true);
    expect(bar.brokenUntilMs).toBe(1000);
    expect(bar.damageTakenFactor(0, false)).toBe(2);
    expect(bar.damageTakenFactor(0, true)).toBe(4);
  });
});
