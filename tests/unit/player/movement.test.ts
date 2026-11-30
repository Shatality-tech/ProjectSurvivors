import { describe, expect, it } from 'vitest';
import { moveDirection } from '../../../src/player/rules/movement';
import type { Vec2 } from '../../../src/shared/vec2';

const D = Math.SQRT1_2; // 0.7071...

interface Keys {
  l?: boolean;
  r?: boolean;
  u?: boolean;
  d?: boolean;
}

function dir(keys: Keys, ox = 0, oy = 0): Vec2 {
  const out: Vec2 = { x: 99, y: 99 };
  const ret = moveDirection(!!keys.l, !!keys.r, !!keys.u, !!keys.d, ox, oy, out);
  expect(ret).toBe(out);
  return out;
}

describe('moveDirection keys', () => {
  it('AC-1: no keys gives (0, 0)', () => {
    const v = dir({});
    expect(v.x).toBeCloseTo(0, 6);
    expect(v.y).toBeCloseTo(0, 6);
  });

  it('AC-1: right gives (1, 0)', () => {
    const v = dir({ r: true });
    expect(v.x).toBeCloseTo(1, 6);
    expect(v.y).toBeCloseTo(0, 6);
  });

  it('AC-1: left gives (-1, 0)', () => {
    const v = dir({ l: true });
    expect(v.x).toBeCloseTo(-1, 6);
    expect(v.y).toBeCloseTo(0, 6);
  });

  it('AC-1: up gives (0, -1) (screen y grows down)', () => {
    const v = dir({ u: true });
    expect(v.x).toBeCloseTo(0, 6);
    expect(v.y).toBeCloseTo(-1, 6);
  });

  it('AC-1: down gives (0, 1)', () => {
    const v = dir({ d: true });
    expect(v.x).toBeCloseTo(0, 6);
    expect(v.y).toBeCloseTo(1, 6);
  });

  it('AC-1: right+down is (0.7071, 0.7071) with length 1', () => {
    const v = dir({ r: true, d: true });
    expect(Math.abs(v.x - 0.7071)).toBeLessThan(1e-4);
    expect(Math.abs(v.y - 0.7071)).toBeLessThan(1e-4);
    expect(Math.abs(Math.hypot(v.x, v.y) - 1)).toBeLessThan(1e-4);
  });

  it('AC-1: every diagonal has length 1 and the right signs', () => {
    const cases: [Keys, number, number][] = [
      [{ l: true, u: true }, -D, -D],
      [{ l: true, d: true }, -D, D],
      [{ r: true, u: true }, D, -D],
    ];
    for (const [keys, ex, ey] of cases) {
      const v = dir(keys);
      expect(Math.abs(v.x - ex)).toBeLessThan(1e-4);
      expect(Math.abs(v.y - ey)).toBeLessThan(1e-4);
    }
  });

  it('AC-1: left+right cancel to (0, 0)', () => {
    const v = dir({ l: true, r: true });
    expect(v.x).toBeCloseTo(0, 6);
    expect(v.y).toBeCloseTo(0, 6);
  });

  it('AC-1: up+down cancel to (0, 0)', () => {
    const v = dir({ u: true, d: true });
    expect(v.x).toBeCloseTo(0, 6);
    expect(v.y).toBeCloseTo(0, 6);
  });

  it('AC-1: left+right+up gives (0, -1)', () => {
    const v = dir({ l: true, r: true, u: true });
    expect(v.x).toBeCloseTo(0, 6);
    expect(v.y).toBeCloseTo(-1, 6);
  });

  it('AC-1: all four keys give (0, 0)', () => {
    const v = dir({ l: true, r: true, u: true, d: true });
    expect(v.x).toBeCloseTo(0, 6);
    expect(v.y).toBeCloseTo(0, 6);
  });

  it('AC-1: no input never produces NaN', () => {
    const v = dir({});
    expect(Number.isNaN(v.x)).toBe(false);
    expect(Number.isNaN(v.y)).toBe(false);
  });
});

describe('moveDirection override', () => {
  it('AC-1: non-zero override replaces keys: (1, 0) with left held gives (1, 0)', () => {
    const v = dir({ l: true }, 1, 0);
    expect(v.x).toBeCloseTo(1, 6);
    expect(v.y).toBeCloseTo(0, 6);
  });

  it('AC-1: override (3, 4) is clamped to length 1: (0.6, 0.8)', () => {
    const v = dir({}, 3, 4);
    expect(v.x).toBeCloseTo(0.6, 6);
    expect(v.y).toBeCloseTo(0.8, 6);
  });

  it('AC-1: override (0.5, 0) below length 1 is kept', () => {
    const v = dir({}, 0.5, 0);
    expect(v.x).toBeCloseTo(0.5, 6);
    expect(v.y).toBeCloseTo(0, 6);
  });

  it('AC-1: override (0, 0) falls back to the keys', () => {
    const v = dir({ r: true }, 0, 0);
    expect(v.x).toBeCloseTo(1, 6);
    expect(v.y).toBeCloseTo(0, 6);
  });

  it('AC-1: override (-1, 1) is clamped to length 1', () => {
    const v = dir({}, -1, 1);
    expect(Math.abs(v.x + D)).toBeLessThan(1e-4);
    expect(Math.abs(v.y - D)).toBeLessThan(1e-4);
  });

  it('AC-1: override of exactly length 1 is unchanged', () => {
    const v = dir({}, 0, -1);
    expect(v.x).toBeCloseTo(0, 6);
    expect(v.y).toBeCloseTo(-1, 6);
  });

  it('AC-1: non-finite override throws TypeError', () => {
    const out: Vec2 = { x: 0, y: 0 };
    expect(() => moveDirection(false, false, false, false, NaN, 0, out)).toThrow(TypeError);
    expect(() => moveDirection(false, false, false, false, 0, Infinity, out)).toThrow(TypeError);
    expect(() => moveDirection(false, false, false, false, 0, -Infinity, out)).toThrow(TypeError);
  });

  it('AC-1: the out vector is reused across calls (no stale state)', () => {
    const out: Vec2 = { x: 0, y: 0 };
    moveDirection(false, true, false, false, 0, 0, out);
    moveDirection(false, false, false, false, 0, 0, out);
    expect(out.x).toBeCloseTo(0, 6);
    expect(out.y).toBeCloseTo(0, 6);
  });
});
