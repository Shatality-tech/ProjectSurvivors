import { describe, expect, it } from 'vitest';
import { isRestActive, regenPerSecond, type RestRegen } from '../../../src/player/rules/regen';

// Slice 42d AC-3: the Tension Relax glow shows exactly when the x3 rest regen is on.
// Assumed signature: isRestActive(rest, msSinceDamage), the same argument order as regenPerSecond.

const REST: RestRegen = { hpPerSecond: 3, multiplier: 3, afterMs: 2000 };

describe('isRestActive', () => {
  it('AC-3: without a rest regen it is never active', () => {
    expect(isRestActive(null, 0)).toBe(false);
    expect(isRestActive(null, 1_000_000)).toBe(false);
  });

  it('AC-3: inactive before afterMs since the last damage', () => {
    expect(isRestActive(REST, 0)).toBe(false);
    expect(isRestActive(REST, 1999)).toBe(false);
  });

  it('AC-3: active from exactly afterMs on', () => {
    expect(isRestActive(REST, 2000)).toBe(true);
    expect(isRestActive(REST, 60_000)).toBe(true);
  });

  it('AC-3: agrees with regenPerSecond (multiplier applied iff active)', () => {
    for (const ms of [0, 1000, 1999, 2000, 5000]) {
      const boosted = regenPerSecond(1, REST, ms) === (1 + 3) * 3;
      expect(isRestActive(REST, ms), `at ${ms} ms`).toBe(boosted);
    }
  });
});
