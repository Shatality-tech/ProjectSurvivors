import { describe, expect, it } from 'vitest';
import { percentile } from '../../../src/debug/stats';

const oneToHundred = Array.from({ length: 100 }, (_, i) => i + 1);

describe('percentile (nearest rank)', () => {
  it('AC-7: p50, p95, p100 of [1..100]', () => {
    expect(percentile(oneToHundred, 50)).toBe(50);
    expect(percentile(oneToHundred, 95)).toBe(95);
    expect(percentile(oneToHundred, 100)).toBe(100);
  });

  it('AC-7: p0 clamps to the first element', () => {
    expect(percentile(oneToHundred, 0)).toBe(1);
  });

  it('AC-7: single element returns it for any p', () => {
    expect(percentile([7], 0)).toBe(7);
    expect(percentile([7], 95)).toBe(7);
    expect(percentile([7], 100)).toBe(7);
  });

  it('AC-7: empty array throws RangeError', () => {
    expect(() => percentile([], 50)).toThrow(RangeError);
  });

  it('AC-7: p outside [0,100] throws RangeError', () => {
    expect(() => percentile([1, 2], -1)).toThrow(RangeError);
    expect(() => percentile([1, 2], 100.5)).toThrow(RangeError);
  });
});
