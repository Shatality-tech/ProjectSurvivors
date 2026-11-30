import { describe, expect, it } from 'vitest';
import { createRng, deriveSeed, gameRng, setGameSeed } from '../../../src/shared/rng';

const take = (seed: number, n: number): number[] => {
  const r = createRng(seed);
  return Array.from({ length: n }, () => r.next());
};

describe('seeded rng', () => {
  it('AC-2: same seed gives the same first 100 values', () => {
    expect(take(7, 100)).toEqual(take(7, 100));
  });

  it('AC-2: seeds 1 and 2 give different sequences', () => {
    expect(take(1, 100)).not.toEqual(take(2, 100));
  });

  it('AC-2: next() is in [0, 1)', () => {
    for (const v of take(3, 10000)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('AC-2: int(min, max) stays within [min, max] inclusive over 10000 draws', () => {
    const r = createRng(5);
    let sawMin = false;
    let sawMax = false;
    for (let i = 0; i < 10000; i++) {
      const v = r.int(3, 9);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(9);
      if (v === 3) sawMin = true;
      if (v === 9) sawMax = true;
    }
    expect(sawMin).toBe(true);
    expect(sawMax).toBe(true);
  });

  it('AC-2: int(n, n) always returns n', () => {
    const r = createRng(9);
    for (let i = 0; i < 100; i++) expect(r.int(4, 4)).toBe(4);
  });

  it('AC-2: float(min, max) is in [min, max)', () => {
    const r = createRng(11);
    for (let i = 0; i < 10000; i++) {
      const v = r.float(-2, 5);
      expect(v).toBeGreaterThanOrEqual(-2);
      expect(v).toBeLessThan(5);
    }
  });

  it('AC-2: seed is exposed and normalised with >>> 0', () => {
    expect(createRng(42).seed).toBe(42);
    expect(createRng(-1).seed).toBe(4294967295);
  });

  it('AC-2: setGameSeed replaces the game-wide instance deterministically', () => {
    setGameSeed(7);
    const a = [gameRng('spawns').next(), gameRng('spawns').next()];
    setGameSeed(7);
    const b = [gameRng('spawns').next(), gameRng('spawns').next()];
    expect(a).toEqual(b);
    expect(gameRng('spawns').seed).toBe(7);
    setGameSeed(1);
  });

  it('AC-2: int rejects non-integer bounds and min > max with RangeError', () => {
    const r = createRng(1);
    expect(() => r.int(5, 3)).toThrow(RangeError);
    expect(() => r.int(0, 2.5)).toThrow(RangeError);
    expect(() => r.int(0.5, 3)).toThrow(RangeError);
  });
});

describe('named RNG streams (phase 9 K7)', () => {
  const draw = (rng: { next(): number }, n: number): number[] =>
    Array.from({ length: n }, () => rng.next());

  it("the spawns stream is exactly the run seed's generator (the pre-stream sequence)", () => {
    setGameSeed(42);
    expect(draw(gameRng('spawns'), 20)).toEqual(take(42, 20));
    setGameSeed(1);
  });

  it('drawing from one stream does not change the next values of another', () => {
    setGameSeed(7);
    const untouched = draw(gameRng('spawns'), 10);
    setGameSeed(7);
    draw(gameRng('upgrades'), 25);
    expect(draw(gameRng('spawns'), 10)).toEqual(untouched);
    setGameSeed(1);
  });

  it('the streams differ from each other and the upgrades seed differs from the run seed', () => {
    setGameSeed(7);
    expect(gameRng('upgrades').seed).not.toBe(7);
    expect(draw(gameRng('upgrades'), 10)).not.toEqual(draw(gameRng('spawns'), 10));
    setGameSeed(1);
  });

  it('the same seed gives the same streams', () => {
    setGameSeed(99);
    const first = draw(gameRng('upgrades'), 10);
    setGameSeed(99);
    expect(draw(gameRng('upgrades'), 10)).toEqual(first);
    setGameSeed(1);
  });

  it('deriveSeed: index 0 is the seed itself, other indices are fixed and distinct', () => {
    expect(deriveSeed(123, 0)).toBe(123);
    expect(deriveSeed(123, 1)).toBe(deriveSeed(123, 1));
    expect(new Set([deriveSeed(123, 1), deriveSeed(123, 2), deriveSeed(124, 1), 123]).size).toBe(4);
    for (const index of [1, 2, 3]) {
      const derived = deriveSeed(0xffffffff, index);
      expect(Number.isInteger(derived) && derived >= 0 && derived <= 0xffffffff).toBe(true);
    }
  });
});
