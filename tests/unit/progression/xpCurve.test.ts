import { describe, expect, it } from 'vitest';
import { totalXpToReach, xpToNext } from '../../../src/progression/rules/xpCurve';

describe('xpToNext', () => {
  it('AC-1: levels 1-9 follow the design table 5, 10, 25, 50, 60, 170, 190, 210, 240', () => {
    const expected = [5, 10, 25, 50, 60, 170, 190, 210, 240];
    expected.forEach((xp, index) => {
      expect(xpToNext(index + 1), `level ${index + 1}`).toBe(xp);
    });
  });
  it('AC-1: from level 10 the step grows linearly: 240 + 10 * (L - 9)', () => {
    expect(xpToNext(10)).toBe(250);
    expect(xpToNext(11)).toBe(260);
    expect(xpToNext(25)).toBe(400);
    expect(xpToNext(40)).toBe(550);
    for (let level = 10; level <= 100; level++) {
      expect(xpToNext(level), `level ${level}`).toBe(240 + 10 * (level - 9));
    }
  });
  it('AC-1: the slope is continuous at the table end (level 9 to 10 grows by 10)', () => {
    expect(xpToNext(10) - xpToNext(9)).toBe(10);
  });
  it('AC-1: cumulative XP to reach level 5 / 10 / 13 is 90 / 960 / 1 740', () => {
    const cumulativeTo = (target: number): number => {
      let total = 0;
      for (let level = 1; level < target; level++) total += xpToNext(level);
      return total;
    };
    expect(cumulativeTo(5)).toBe(90);
    expect(cumulativeTo(10)).toBe(960);
    expect(cumulativeTo(13)).toBe(1740);
  });
  it('AC-1: level 0, negative and non-integer levels throw RangeError', () => {
    for (const bad of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => xpToNext(bad)).toThrow(RangeError);
    }
  });
});

describe('totalXpToReach (slice 19 AC-6)', () => {
  it('AC-6: level 1 needs no XP', () => {
    expect(totalXpToReach(1)).toBe(0);
  });

  it('AC-6: level 2 needs 5, level 3 needs 15, level 5 needs 90', () => {
    expect(totalXpToReach(2)).toBe(5);
    expect(totalXpToReach(3)).toBe(15);
    expect(totalXpToReach(5)).toBe(90);
  });

  it('AC-1: checkpoints: level 8 = 510, level 10 = 960, level 25 = 5760, level 40 = 12810', () => {
    expect(totalXpToReach(8)).toBe(510);
    expect(totalXpToReach(10)).toBe(960);
    expect(totalXpToReach(25)).toBe(5760);
    expect(totalXpToReach(40)).toBe(12810);
  });

  it('AC-1: invalid levels throw RangeError', () => {
    for (const bad of [0, -1, 1.5, Number.NaN]) {
      expect(() => totalXpToReach(bad)).toThrow(RangeError);
    }
  });

  it('AC-6: it is the sum of xpToNext over levels 1..N-1, up to level 30', () => {
    let sum = 0;
    for (let level = 1; level <= 30; level++) {
      expect(totalXpToReach(level), `level ${level}`).toBe(sum);
      sum += xpToNext(level);
    }
  });
});
