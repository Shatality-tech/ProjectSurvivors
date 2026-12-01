import { describe, expect, it } from 'vitest';
import { regenAmount, regenPerSecond } from '../../../src/player/rules/regen';
import { createHealth } from '../../../src/player/rules/health';

// Slice 17 AC-5: Increase HP Recovery heals hpPerSecond x elapsed run-clock time.

describe('regenAmount', () => {
  it('AC-5: 1 HP/s over 1000 ms is 1 HP; 2 HP/s over 500 ms is 1 HP', () => {
    expect(regenAmount(1, 1000)).toBeCloseTo(1, 9);
    expect(regenAmount(2, 500)).toBeCloseTo(1, 9);
  });

  it('AC-5: Increase HP Recovery L2 (1 HP/s) over 5000 ms is 5 HP', () => {
    expect(regenAmount(1, 5000)).toBeCloseTo(5, 9);
  });

  it('AC-5: L5 (2.5 HP/s) over one 60 Hz frame is about 0.0417 HP', () => {
    expect(regenAmount(2.5, 1000 / 60)).toBeCloseTo(2.5 / 60, 9);
  });

  it('AC-5: zero rate or zero elapsed time heals nothing', () => {
    expect(regenAmount(0, 1000)).toBe(0);
    expect(regenAmount(1, 0)).toBe(0);
  });

  it('AC-5: it is linear in both inputs', () => {
    expect(regenAmount(0.5, 4000)).toBeCloseTo(2 * regenAmount(0.5, 2000), 9);
    expect(regenAmount(1.5, 1000)).toBeCloseTo(3 * regenAmount(0.5, 1000), 9);
  });

  it('AC-5: a negative or non-finite rate or time throws RangeError', () => {
    for (const bad of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => regenAmount(bad, 1000), `rate ${bad}`).toThrow(RangeError);
      expect(() => regenAmount(1, bad), `elapsed ${bad}`).toThrow(RangeError);
    }
  });
});

describe('regeneration through Health (the player applies it with heal)', () => {
  it('AC-5: never goes above max HP', () => {
    const health = createHealth(140);
    health.damage(1);
    health.heal(regenAmount(2.5, 5000));
    expect(health.hp).toBe(140);
  });

  it('AC-5: heals a wounded player by the regenerated amount (132 + 5 = 137)', () => {
    const health = createHealth(140);
    health.damage(8);
    health.heal(regenAmount(1, 5000));
    expect(health.hp).toBeCloseTo(137, 9);
  });

  it('AC-5: a dead player is not healed', () => {
    const health = createHealth(140);
    health.damage(140);
    expect(health.dead).toBe(true);
    health.heal(regenAmount(2.5, 10000));
    expect(health.hp).toBe(0);
    expect(health.dead).toBe(true);
  });
});

describe('regenPerSecond (slice 19 AC-5: Tension Relax rest regen)', () => {
  const rest = { hpPerSecond: 3, multiplier: 3, afterMs: 2000 };

  it('AC-5: without a rest regen the base rate is returned at any time since damage', () => {
    expect(regenPerSecond(2.5, null, 0)).toBe(2.5);
    expect(regenPerSecond(2.5, null, 100000)).toBe(2.5);
    expect(regenPerSecond(0, null, 5000)).toBe(0);
  });

  it('AC-5: with Tension Relax and no base regen it is 3 HP/s before 2000 ms and 9 HP/s from 2000 ms', () => {
    expect(regenPerSecond(0, rest, 0)).toBe(3);
    expect(regenPerSecond(0, rest, 1999)).toBe(3);
    expect(regenPerSecond(0, rest, 2000)).toBe(9);
    expect(regenPerSecond(0, rest, 60000)).toBe(9);
  });

  it('AC-5: the x3 applies to all regen: a base of 1 HP/s gives 4, then 12', () => {
    expect(regenPerSecond(1, rest, 500)).toBe(4);
    expect(regenPerSecond(1, rest, 2500)).toBe(12);
  });

  it('AC-5: the multiplier and window come from the rest data', () => {
    const custom = { hpPerSecond: 1, multiplier: 2, afterMs: 500 };
    expect(regenPerSecond(0, custom, 499)).toBe(1);
    expect(regenPerSecond(0, custom, 500)).toBe(2);
  });
});
