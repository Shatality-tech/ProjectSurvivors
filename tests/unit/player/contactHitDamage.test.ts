import { describe, expect, it } from 'vitest';
import { contactHitDamage } from '../../../src/player/rules/defense';

// Slice 43 AC-4 (amendment 7): Knight VIT cuts contact damage by a flat amount after the
// multipliers: min(x, max(1, x - cut)) with x = base x factor.

describe('AC-4: contactHitDamage', () => {
  it("AC-4: no flat cut gives exactly base x factor (today's value)", () => {
    expect(contactHitDamage(8, 0.75, 0)).toBe(6);
    expect(contactHitDamage(8, 1, 0)).toBe(8);
    expect(contactHitDamage(8, 0.375, 0)).toBeCloseTo(3, 12);
  });

  it('AC-4: Knight base: 8 x 0.75 - 1.2 = 4.8', () => {
    expect(contactHitDamage(8, 0.75, 1.2)).toBeCloseTo(4.8, 12);
  });

  it('AC-4: with VIT 40 (cut 11.7) a walker hit deals 1, the floor', () => {
    expect(contactHitDamage(8, 0.75, 11.7)).toBe(1);
  });

  it('AC-4: the cut never takes a hit below 1', () => {
    expect(contactHitDamage(3, 1, 2.5)).toBe(1);
    expect(contactHitDamage(5, 1, 4)).toBe(1);
  });

  it('AC-4: a hit already below 1 is unchanged (never raised to 1)', () => {
    expect(contactHitDamage(0.5, 1, 1.2)).toBe(0.5);
    expect(contactHitDamage(1, 0.5, 10)).toBe(0.5);
  });

  it('AC-4: exactly 1 stays 1 and a 0 stays 0', () => {
    expect(contactHitDamage(1, 1, 5)).toBe(1);
    expect(contactHitDamage(0, 1, 5)).toBe(0);
    expect(contactHitDamage(0, 0.75, 0)).toBe(0);
  });

  it('AC-4: the cut never raises a hit (cut 0 or tiny gives <= x)', () => {
    for (const base of [0.2, 1, 4, 8, 40]) {
      for (const cut of [0, 0.3, 1.2, 11.7]) {
        expect(contactHitDamage(base, 0.75, cut)).toBeLessThanOrEqual(base * 0.75 + 1e-12);
      }
    }
  });
});
