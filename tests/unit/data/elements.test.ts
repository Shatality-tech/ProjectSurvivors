import { describe, expect, it } from 'vitest';
import { ELEMENT_PALETTE } from '../../../src/data/elements';
import type { Element } from '../../../src/skills/rules/skillTypes';

// Slice 15 (docs/slices/15-status-looks.md), AC-1: the element palette.

const ELEMENTS: readonly Element[] = [
  'neutral',
  'fire',
  'water',
  'wind',
  'earth',
  'holy',
  'shadow',
  'ghost',
  'poison',
];

const isColor = (value: number): boolean =>
  Number.isInteger(value) && value >= 0 && value <= 0xffffff;

describe('ELEMENT_PALETTE', () => {
  it('AC-1: has an entry for every element and no extra keys', () => {
    expect(Object.keys(ELEMENT_PALETTE).sort()).toEqual([...ELEMENTS].sort());
  });

  it('AC-1: every entry has main, light and dark as integers in 0..0xffffff', () => {
    for (const element of ELEMENTS) {
      const colors = ELEMENT_PALETTE[element];
      expect(isColor(colors.main), `${element}.main`).toBe(true);
      expect(isColor(colors.light), `${element}.light`).toBe(true);
      expect(isColor(colors.dark), `${element}.dark`).toBe(true);
    }
  });

  it('AC-1: the 9 main colours are distinct', () => {
    const mains = ELEMENTS.map((element) => ELEMENT_PALETTE[element].main);
    expect(new Set(mains).size).toBe(9);
  });

  it('AC-1: fire main is 0xff8a2a (the fireball orange) and poison main differs from it', () => {
    expect(ELEMENT_PALETTE.fire.main).toBe(0xff8a2a);
    expect(ELEMENT_PALETTE.poison.main).not.toBe(ELEMENT_PALETTE.fire.main);
  });
});
