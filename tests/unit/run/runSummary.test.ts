import { describe, expect, it } from 'vitest';
import { formatRunTime } from '../../../src/run/rules/runSummary';

describe('formatRunTime', () => {
  it('AC-5: formats m:ss with seconds floored', () => {
    expect(formatRunTime(0)).toBe('0:00');
    expect(formatRunTime(6000)).toBe('0:06');
    expect(formatRunTime(59999)).toBe('0:59');
    expect(formatRunTime(65000)).toBe('1:05');
    expect(formatRunTime(600000)).toBe('10:00');
  });

  it('AC-5: negative or non-finite throws RangeError', () => {
    for (const bad of [-1, NaN, Infinity]) {
      expect(() => formatRunTime(bad)).toThrow(RangeError);
    }
  });
});
