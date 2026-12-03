import { describe, expect, it } from 'vitest';
import { createHealth } from '../../../src/player/rules/health';

// Slice 43 AC-3 (VIT) / amendment 9: Health.setMaxHp. Raising max HP raises current HP by the
// same amount; lowering only clamps; a dead player stays at 0.

describe('AC-3: Health.setMaxHp', () => {
  it('AC-3: raising max HP by 6 raises current HP by 6 (full HP stays full)', () => {
    const health = createHealth(100);
    health.setMaxHp(106);
    expect(health.maxHp).toBe(106);
    expect(health.hp).toBe(106);
  });

  it('AC-3: a wounded player gains the same amount (70/100 -> 76/106)', () => {
    const health = createHealth(100);
    health.damage(30);
    health.setMaxHp(106);
    expect(health.hp).toBe(76);
    expect(health.maxHp).toBe(106);
  });

  it('AC-3: lowering max HP below current clamps current HP', () => {
    const health = createHealth(100);
    health.setMaxHp(80);
    expect(health.maxHp).toBe(80);
    expect(health.hp).toBe(80);
  });

  it('AC-3: lowering max HP above current HP leaves current HP alone', () => {
    const health = createHealth(100);
    health.damage(60); // 40
    health.setMaxHp(90);
    expect(health.hp).toBe(40);
    expect(health.maxHp).toBe(90);
  });

  it('AC-3: an unchanged max HP changes nothing', () => {
    const health = createHealth(100);
    health.damage(10);
    health.setMaxHp(100);
    expect(health.hp).toBe(90);
  });

  it('AC-3: rejects 0, negative and non-finite values with RangeError and changes nothing', () => {
    const health = createHealth(100);
    for (const bad of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => health.setMaxHp(bad)).toThrow(RangeError);
    }
    expect(health.maxHp).toBe(100);
    expect(health.hp).toBe(100);
  });

  it('AC-3: a dead player stays at 0 HP and stays dead, but max HP still changes', () => {
    const health = createHealth(100);
    health.damage(100);
    expect(health.dead).toBe(true);
    health.setMaxHp(164);
    expect(health.maxHp).toBe(164);
    expect(health.hp).toBe(0);
    expect(health.dead).toBe(true);
  });
});
