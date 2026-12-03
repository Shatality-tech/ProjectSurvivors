import { describe, expect, it } from 'vitest';
import { contactDamageFactor } from '../../../src/player/rules/defense';
import { CHARACTERS } from '../../../src/data/characters';
import { KNIGHT, PLAYER } from '../../../src/data/player';

// Slice 42 AC-1: Knight DEF. The contact multiplier composes the class DEF with the buff cuts
// (Endure, Frenzy, Death Bound); the field is data on every character.

describe('AC-1: contactDamageFactor', () => {
  it('AC-1: no class DEF and no buff is a factor of 1', () => {
    expect(contactDamageFactor(1, 1)).toBe(1);
  });

  it('AC-1: Knight DEF alone gives 0.75 (8 contact damage becomes 6)', () => {
    expect(contactDamageFactor(0.75, 1)).toBe(0.75);
    expect(8 * contactDamageFactor(0.75, 1)).toBe(6);
  });

  it('AC-1: with Endure active (0.5) the Knight takes 0.375 (8 becomes 3)', () => {
    expect(contactDamageFactor(0.75, 0.5)).toBeCloseTo(0.375, 12);
    expect(8 * contactDamageFactor(0.75, 0.5)).toBeCloseTo(3, 12);
  });

  it('AC-1: Frenzy and Death Bound open together (0.25) with DEF give 0.1875', () => {
    expect(contactDamageFactor(0.75, 0.25)).toBeCloseTo(0.1875, 12);
  });

  it('AC-1: a Wizard (class 1) takes exactly the buff multiplier', () => {
    expect(contactDamageFactor(1, 0.5)).toBe(0.5);
    expect(contactDamageFactor(1, 0.25)).toBe(0.25);
  });

  it('AC-1: the factor is the product, in either order', () => {
    expect(contactDamageFactor(0.6, 0.5)).toBeCloseTo(contactDamageFactor(0.5, 0.6), 12);
  });

  it('AC-1: a zero skill multiplier (no damage) stays zero', () => {
    expect(contactDamageFactor(0.75, 0)).toBe(0);
  });
});

describe('AC-1: contactDamageTaken data', () => {
  it('AC-1: every character has contactDamageTaken in (0, 1]', () => {
    for (const [id, def] of Object.entries(CHARACTERS)) {
      expect(def.stats.contactDamageTaken, id).toBeGreaterThan(0);
      expect(def.stats.contactDamageTaken, id).toBeLessThanOrEqual(1);
    }
  });

  it('AC-1: the Knight has 0.75 and the Wizard 1', () => {
    expect(KNIGHT.contactDamageTaken).toBe(0.75);
    expect(PLAYER.contactDamageTaken).toBe(1);
    expect(CHARACTERS.knight.stats.contactDamageTaken).toBe(0.75);
    expect(CHARACTERS.wizard.stats.contactDamageTaken).toBe(1);
  });
});
