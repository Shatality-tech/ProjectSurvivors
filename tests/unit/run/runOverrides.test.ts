import { afterEach, describe, expect, it } from 'vitest';
import {
  getMoveOverride,
  isInvincible,
  setInvincible,
  setMoveOverride,
} from '../../../src/run/runOverrides';

afterEach(() => setMoveOverride(0, 0));

describe('move override', () => {
  it('AC-5: set and clear', () => {
    setMoveOverride(1, 0);
    expect({ ...getMoveOverride() }).toEqual({ x: 1, y: 0 });
    setMoveOverride(0, 0);
    expect({ ...getMoveOverride() }).toEqual({ x: 0, y: 0 });
  });

  it('AC-5: non-finite throws TypeError and leaves state unchanged', () => {
    setMoveOverride(0.5, -1);
    for (const [x, y] of [
      [NaN, 0],
      [0, NaN],
      [Infinity, 0],
      [0, -Infinity],
    ] as const) {
      expect(() => setMoveOverride(x, y)).toThrow(TypeError);
    }
    expect({ ...getMoveOverride() }).toEqual({ x: 0.5, y: -1 });
  });
});

describe('invincibility flag', () => {
  it('AC-2: false by default, settable', () => {
    expect(isInvincible()).toBe(false);
    setInvincible(true);
    expect(isInvincible()).toBe(true);
    setInvincible(false);
    expect(isInvincible()).toBe(false);
  });
});
