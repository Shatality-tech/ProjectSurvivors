import { describe, expect, it } from 'vitest';
import { FIREBALL_ART } from '../../../src/data/art';
import { GEM } from '../../../src/data/gems';
import { WEAPONS } from '../../../src/data/weapons';

// Slice 11 AC-8 (docs/slices/11-art.md, "Owner change 2"): Bolt becomes Fireball.

const SPEC_ROWS = ['...RRO..', '.RROOYO.', 'ROOYYYYO', 'ROOYYYYO', '.RROOYO.', '...RRO..'];

describe('AC-8: Fireball weapon data', () => {
  it('AC-8: display name is Fireball and the count noun is fireball', () => {
    expect(WEAPONS.bolt.name).toBe('Fireball');
    expect(WEAPONS.bolt.labels.count).toBe('fireball');
  });

  it('AC-8: id and radius are unchanged', () => {
    expect(WEAPONS.bolt.id).toBe('bolt');
    expect(WEAPONS.bolt.radius).toBe(4);
  });

  it('AC-8: colour is 0xff8a2a, warm (red > blue) and differs from the gem colour', () => {
    const color = WEAPONS.bolt.color;
    expect(color).toBe(0xff8a2a);
    expect((color >> 16) & 0xff).toBeGreaterThan(color & 0xff);
    expect(color).not.toBe(GEM.color);
  });
});

describe('AC-8: FIREBALL_ART data', () => {
  it('AC-8: pixelSize is 2', () => {
    expect(FIREBALL_ART.pixelSize).toBe(2);
  });

  it('AC-8: 6 rows of 8 characters', () => {
    expect(FIREBALL_ART.rows).toHaveLength(6);
    for (const row of FIREBALL_ART.rows) expect(row).toHaveLength(8);
  });

  it('AC-8: rows use only palette letters and "."', () => {
    const allowed = new Set(['R', 'O', 'Y', 'D', '.']);
    for (const row of FIREBALL_ART.rows) {
      for (const letter of row) expect(allowed.has(letter), `letter ${letter}`).toBe(true);
    }
  });

  it('AC-8: every used letter is in the palette', () => {
    for (const row of FIREBALL_ART.rows) {
      for (const letter of row) {
        if (letter === '.') continue;
        expect(FIREBALL_ART.palette[letter], `palette ${letter}`).toBeTypeOf('number');
      }
    }
  });

  it('AC-8: palette values are D 0x3f2631, R 0xc8402c, O 0xff8a2a, Y 0xffe066', () => {
    expect(FIREBALL_ART.palette['D']).toBe(0x3f2631);
    expect(FIREBALL_ART.palette['R']).toBe(0xc8402c);
    expect(FIREBALL_ART.palette['O']).toBe(0xff8a2a);
    expect(FIREBALL_ART.palette['Y']).toBe(0xffe066);
  });

  it('AC-8: rows equal the spec pattern', () => {
    expect([...FIREBALL_ART.rows]).toEqual(SPEC_ROWS);
  });

  it('AC-8: texture size is 16 x 12 (8 x 6 pixels at 2 px)', () => {
    expect(FIREBALL_ART.rows[0]!.length * FIREBALL_ART.pixelSize).toBe(16);
    expect(FIREBALL_ART.rows.length * FIREBALL_ART.pixelSize).toBe(12);
  });
});
