import { describe, expect, it } from 'vitest';
import { totalXpToReach, xpToNext } from '../../../src/progression/rules/xpCurve';

describe('xpToNext', () => {
  it('AC-1: matches the design table for listed levels', () => {
    const table: [number, number][] = [
      [1, 5],
      [2, 10],
      [3, 17],
      [4, 26],
      [5, 37],
      [6, 50],
      [8, 82],
      [10, 122],
      [12, 170],
      [13, 197],
    ];
    for (const [level, expected] of table) {
      expect(xpToNext(level)).toBe(expected);
    }
  });
  it('AC-1: cumulative XP to reach level 5 / 10 / 13 is 58 / 393 / 830', () => {
    const cumulativeTo = (target: number): number => {
      let total = 0;
      for (let level = 1; level < target; level++) total += xpToNext(level);
      return total;
    };
    expect(cumulativeTo(5)).toBe(58);
    expect(cumulativeTo(10)).toBe(393);
    expect(cumulativeTo(13)).toBe(830);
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

  it('AC-6: level 2 needs 5, level 3 needs 15, level 5 needs 58', () => {
    expect(totalXpToReach(2)).toBe(5);
    expect(totalXpToReach(3)).toBe(15);
    expect(totalXpToReach(5)).toBe(58);
  });

  it('AC-6: it is the sum of xpToNext over levels 1..N-1, up to level 30', () => {
    let sum = 0;
    for (let level = 1; level <= 30; level++) {
      expect(totalXpToReach(level), `level ${level}`).toBe(sum);
      sum += xpToNext(level);
    }
  });
});
