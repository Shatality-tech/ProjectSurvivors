import { describe, expect, it } from 'vitest';
import { BREAK_BAR } from '../../../src/data/breakBar';
import { STATUS_TUNING } from '../../../src/data/statuses';

// Slice 16c (docs/slices/16c-break-bar.md) AC-1: break bar data values.

describe('BREAK_BAR data', () => {
  it('AC-1: values match the spec table', () => {
    expect(BREAK_BAR.firstSize).toBe(100);
    expect(BREAK_BAR.sizeGrowth).toBe(1.5);
    expect(BREAK_BAR.drainPerSecond).toBe(4);
    expect(BREAK_BAR.drainDelayMs).toBe(2000);
    expect(BREAK_BAR.brokenMs).toBe(3000);
    expect(BREAK_BAR.brokenDamageFactor).toBe(1.3);
    expect(BREAK_BAR.punishFactor).toBe(2);
  });

  it('AC-1: breakPower per status matches design-numbers section 12', () => {
    const expected = {
      knockback: 5,
      slow: 10,
      root: 15,
      freeze: 25,
      stun: 20,
      poison: 5,
      burn: 5,
      blind: 15,
      vulnerable: 10,
      weakened: 10,
      sleep: 25,
    };
    for (const [status, power] of Object.entries(expected)) {
      const def = (STATUS_TUNING.defs as Record<string, { breakPower: number }>)[status];
      expect(def?.breakPower, status).toBe(power);
    }
  });
});
