import { describe, expect, it } from 'vitest';
import { critAmount, rollsCrit, type CritMode } from '../../../src/run/rules/crit';
import { gameRng, setGameSeed } from '../../../src/shared/rng';

// Slice 43b AC-1 / AC-2: the pure crit rules (docs/slices/43b-crit-knockback-durations-bonuses.md).

describe('AC-1: rollsCrit(chance, roll)', () => {
  it('AC-1: a crit when roll < chance (strict)', () => {
    expect(rollsCrit(0.36, 0.359)).toBe(true);
    expect(rollsCrit(0.36, 0.36)).toBe(false);
    expect(rollsCrit(0.36, 0.5)).toBe(false);
    expect(rollsCrit(0.36, 0)).toBe(true);
  });

  it('AC-1: chance 0 never crits, even on a roll of 0', () => {
    expect(rollsCrit(0, 0)).toBe(false);
    expect(rollsCrit(0, 0.999)).toBe(false);
  });

  it('AC-1: chance 1 always crits for any roll in [0, 1)', () => {
    expect(rollsCrit(1, 0)).toBe(true);
    expect(rollsCrit(1, 0.9999999)).toBe(true);
  });

  it('AC-1: a chance above 1 (LUK 99 with steps) always crits', () => {
    expect(rollsCrit(1.16, 0.999)).toBe(true);
  });
});

describe('AC-1: critAmount(amount, multiplier)', () => {
  it('AC-1: x1.5 of the amount', () => {
    expect(critAmount(20, 1.5)).toBeCloseTo(30, 9);
    expect(critAmount(40, 1.5)).toBeCloseTo(60, 9);
  });

  it('AC-1: 0 stays 0 and the multiplier 1 changes nothing', () => {
    expect(critAmount(0, 1.5)).toBe(0);
    expect(critAmount(17.3, 1)).toBeCloseTo(17.3, 9);
  });
});

describe('AC-2: CritMode', () => {
  it('AC-2: the three modes are roll, sure and never', () => {
    const modes: CritMode[] = ['roll', 'sure', 'never'];
    expect(modes).toHaveLength(3);
  });
});

describe('AC-1: the crits rng stream', () => {
  it('AC-1: gameRng("crits") is deterministic per seed and independent of other streams', () => {
    setGameSeed(1);
    const first = [gameRng('crits').next(), gameRng('crits').next(), gameRng('crits').next()];
    setGameSeed(1);
    gameRng('combat').next(); // drawing from another stream must not shift crits
    gameRng('procs').next();
    const second = [gameRng('crits').next(), gameRng('crits').next(), gameRng('crits').next()];
    expect(second).toEqual(first);
  });

  it('AC-1: seeds 1 and 2 give different crit sequences', () => {
    setGameSeed(1);
    const one = gameRng('crits').next();
    setGameSeed(2);
    const two = gameRng('crits').next();
    expect(one).not.toBe(two);
  });

  it('AC-1: the new stream does not change the first values of the existing streams (fixed index)', () => {
    setGameSeed(1);
    const before = ['spawns', 'upgrades', 'combat', 'procs'].map((name) =>
      gameRng(name as 'spawns').next(),
    );
    setGameSeed(1);
    gameRng('crits').next();
    const after = ['spawns', 'upgrades', 'combat', 'procs'].map((name) =>
      gameRng(name as 'spawns').next(),
    );
    expect(after).toEqual(before);
  });
});

describe('AC-1: the crits stream takes the next fixed index (4)', () => {
  it('AC-1: gameRng("crits") equals a generator derived from index 4 of the run seed', async () => {
    const { createRng, deriveSeed } = await import('../../../src/shared/rng');
    setGameSeed(7);
    const expected = createRng(deriveSeed(7, 4)).next();
    expect(gameRng('crits').next()).toBe(expected);
  });
});
