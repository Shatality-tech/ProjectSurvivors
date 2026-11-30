import { describe, expect, it } from 'vitest';
import { SHEET } from '../../../src/data/art';
import { CHARACTERS, DEFAULT_CHARACTER } from '../../../src/data/characters';
import { isWeaponId } from '../../../src/data/weapons';

const characters = Object.values(CHARACTERS);

describe('character data', () => {
  it('each entry is stored under its own id, and the default exists', () => {
    for (const [id, character] of Object.entries(CHARACTERS)) expect(character.id).toBe(id);
    expect(CHARACTERS[DEFAULT_CHARACTER]).toBeDefined();
  });

  it('every character starts with a real weapon and has a name', () => {
    for (const character of characters) {
      expect(isWeaponId(character.startingWeapon)).toBe(true);
      expect(character.name.length).toBeGreaterThan(0);
    }
  });

  it('stats are positive and the body fits inside the drawn sprite with a whole-pixel offset', () => {
    for (const { stats, art } of characters) {
      for (const value of Object.values(stats)) expect(value).toBeGreaterThan(0);
      expect(stats.radius * 2).toBeLessThanOrEqual(art.size);
      expect(Number.isInteger(art.size / 2 - stats.radius)).toBe(true);
      expect(art.frame).toBeGreaterThanOrEqual(0);
      expect(art.frame).toBeLessThan(SHEET.frameCount);
    }
  });

  it('the wizard has the design-number player stats (design-numbers section 1)', () => {
    expect(CHARACTERS.wizard.stats).toEqual({
      speed: 160,
      maxHp: 100,
      radius: 14,
      invulnerabilityMs: 500,
      gemPickupRadius: 100,
    });
    expect(CHARACTERS.wizard.startingWeapon).toBe('bolt');
  });
});
