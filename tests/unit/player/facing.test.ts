import { describe, expect, it } from 'vitest';
import { faceFlipX, facingOf } from '../../../src/player/rules/facing';
import { FACING_DEAD_ZONE_PX } from '../../../src/data/art';

// Slice 11 AC-1 (docs/slices/11-art.md): facing rule with a 4 px dead zone.

describe('AC-1: faceFlipX', () => {
  it('AC-1: the dead zone is 4 px', () => {
    expect(FACING_DEAD_ZONE_PX).toBe(4);
  });

  it('AC-1: dx <= -4 faces left: flipX = facesRight', () => {
    expect(faceFlipX(-4, true, false)).toBe(true);
    expect(faceFlipX(-4, false, true)).toBe(false);
    expect(faceFlipX(-100, true, false)).toBe(true);
    expect(faceFlipX(-100, false, true)).toBe(false);
  });

  it('AC-1: dx >= 4 faces right: flipX = !facesRight', () => {
    expect(faceFlipX(4, true, true)).toBe(false);
    expect(faceFlipX(4, false, false)).toBe(true);
    expect(faceFlipX(100, true, true)).toBe(false);
    expect(faceFlipX(100, false, false)).toBe(true);
  });

  it('AC-1: |dx| < 4 keeps the current flipX (both values, both facesRight)', () => {
    for (const dx of [0, -0, 3.999, -3.999, 1, -1]) {
      for (const facesRight of [true, false]) {
        for (const current of [true, false]) {
          expect(faceFlipX(dx, facesRight, current)).toBe(current);
        }
      }
    }
  });

  it('AC-1: boundary just inside and on the dead zone edge', () => {
    expect(faceFlipX(-3.99, false, false)).toBe(false);
    expect(faceFlipX(-4, false, false)).toBe(false); // faces left, facesRight false -> no flip
    expect(faceFlipX(-4, true, false)).toBe(true);
    expect(faceFlipX(3.99, false, false)).toBe(false);
    expect(faceFlipX(4, false, false)).toBe(true);
  });

  it('AC-1: the player controller input 4 * sign(dir.x) turns, 0 keeps', () => {
    expect(faceFlipX(FACING_DEAD_ZONE_PX * Math.sign(-0.707), false, false)).toBe(false);
    expect(faceFlipX(FACING_DEAD_ZONE_PX * Math.sign(0.707), false, false)).toBe(true);
    expect(faceFlipX(FACING_DEAD_ZONE_PX * Math.sign(0), false, true)).toBe(true);
  });
});

describe('AC-1: facingOf', () => {
  it('AC-1: facesRight true: unflipped is right, flipped is left', () => {
    expect(facingOf(false, true)).toBe('right');
    expect(facingOf(true, true)).toBe('left');
  });

  it('AC-1: facesRight false: unflipped is left, flipped is right', () => {
    expect(facingOf(false, false)).toBe('left');
    expect(facingOf(true, false)).toBe('right');
  });

  it('AC-1: facingOf agrees with faceFlipX for every combination', () => {
    for (const facesRight of [true, false]) {
      for (const current of [true, false]) {
        expect(facingOf(faceFlipX(-10, facesRight, current), facesRight)).toBe('left');
        expect(facingOf(faceFlipX(10, facesRight, current), facesRight)).toBe('right');
      }
    }
  });
});
