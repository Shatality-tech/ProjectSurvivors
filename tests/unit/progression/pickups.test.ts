import { describe, expect, it } from 'vitest';
import {
  PickupTimers,
  healAmount,
  pickKind,
  rollKillDrop,
} from '../../../src/progression/rules/pickups';

// Slice 15c (docs/slices/15c-elite-chest-pickups.md): the pure pickup rules. Numbers come in as
// arguments (rules/ never import data/).

const WEIGHTS = [
  { kind: 'redPotion', weight: 50 },
  { kind: 'awakeningPotion', weight: 15 },
  { kind: 'battleManual', weight: 15 },
  { kind: 'gemVacuum', weight: 12 },
  { kind: 'yggdrasilBerry', weight: 8 },
] as const;

describe('AC-4: rollKillDrop (1 % per regular kill)', () => {
  it('AC-4: drops when roll < chance, not when roll >= chance (strict boundary)', () => {
    expect(rollKillDrop(0, 0.01)).toBe(true);
    expect(rollKillDrop(0.0099, 0.01)).toBe(true);
    expect(rollKillDrop(0.01, 0.01)).toBe(false);
    expect(rollKillDrop(0.5, 0.01)).toBe(false);
    expect(rollKillDrop(0.999999, 0.01)).toBe(false);
  });

  it('AC-4: chance 0 never drops, chance 1 always drops for a roll in [0, 1)', () => {
    expect(rollKillDrop(0, 0)).toBe(false);
    expect(rollKillDrop(0.999999, 1)).toBe(true);
  });
});

describe('AC-4: pickKind (weights 50 / 15 / 15 / 12 / 8, cumulative)', () => {
  it('AC-4: roll 0 is the first entry, a roll just under 1 is the last', () => {
    expect(pickKind(WEIGHTS, 0)).toBe('redPotion');
    expect(pickKind(WEIGHTS, 0.999999)).toBe('yggdrasilBerry');
  });

  it('AC-4: bands follow the cumulative weights out of 100', () => {
    expect(pickKind(WEIGHTS, 0.4999)).toBe('redPotion');
    expect(pickKind(WEIGHTS, 0.5)).toBe('awakeningPotion');
    expect(pickKind(WEIGHTS, 0.6499)).toBe('awakeningPotion');
    expect(pickKind(WEIGHTS, 0.65)).toBe('battleManual');
    expect(pickKind(WEIGHTS, 0.7999)).toBe('battleManual');
    expect(pickKind(WEIGHTS, 0.8)).toBe('gemVacuum');
    expect(pickKind(WEIGHTS, 0.9199)).toBe('gemVacuum');
    expect(pickKind(WEIGHTS, 0.92)).toBe('yggdrasilBerry');
  });

  it('AC-4: sweeping 1000 evenly spaced rolls reproduces the weights', () => {
    const counts: Record<string, number> = {};
    for (let i = 0; i < 1000; i++) {
      const kind = pickKind(WEIGHTS, i / 1000);
      counts[kind] = (counts[kind] ?? 0) + 1;
    }
    expect(counts).toEqual({
      redPotion: 500,
      awakeningPotion: 150,
      battleManual: 150,
      gemVacuum: 120,
      yggdrasilBerry: 80,
    });
  });

  it('AC-4: weights that do not sum to 100 are normalised by their total', () => {
    const weights = [
      { kind: 'redPotion', weight: 1 },
      { kind: 'gemVacuum', weight: 3 },
    ] as const;
    expect(pickKind(weights, 0.24)).toBe('redPotion');
    expect(pickKind(weights, 0.25)).toBe('gemVacuum');
  });
});

describe('AC-3: healAmount', () => {
  it('AC-3: Red Potion heals 30, capped at the missing HP', () => {
    expect(healAmount('redPotion', 50, 140, 30)).toBe(30);
    expect(healAmount('redPotion', 120, 140, 30)).toBe(20);
    expect(healAmount('redPotion', 140, 140, 30)).toBe(0);
    expect(healAmount('redPotion', 111, 140, 30)).toBe(29);
    expect(healAmount('redPotion', 110, 140, 30)).toBe(30);
  });

  it('AC-3: Yggdrasil Berry heals up to max HP', () => {
    expect(healAmount('yggdrasilBerry', 1, 140, 30)).toBe(139);
    expect(healAmount('yggdrasilBerry', 140, 140, 30)).toBe(0);
  });

  it('AC-3: the other kinds heal nothing', () => {
    for (const kind of ['awakeningPotion', 'battleManual', 'gemVacuum'] as const) {
      expect(healAmount(kind, 10, 140, 30), kind).toBe(0);
    }
  });
});

describe('AC-3: PickupTimers (run-clock ms, no stacking)', () => {
  it('AC-3: both timers are off before any start', () => {
    const timers = new PickupTimers();
    expect(timers.isActive('awakeningPotion', 0)).toBe(false);
    expect(timers.isActive('battleManual', 0)).toBe(false);
    expect(timers.remainingMs('awakeningPotion', 0)).toBe(0);
    expect(timers.remainingMs('battleManual', 5000)).toBe(0);
  });

  it('AC-3: start sets the remaining time and it counts down on the clock passed in', () => {
    const timers = new PickupTimers();
    timers.start('awakeningPotion', 1000, 10000);
    expect(timers.remainingMs('awakeningPotion', 1000)).toBe(10000);
    expect(timers.remainingMs('awakeningPotion', 4000)).toBe(7000);
    expect(timers.isActive('awakeningPotion', 10999)).toBe(true);
  });

  it('AC-3: it ends exactly at start + duration and never reports negative time', () => {
    const timers = new PickupTimers();
    timers.start('battleManual', 2000, 30000);
    expect(timers.isActive('battleManual', 31999)).toBe(true);
    expect(timers.isActive('battleManual', 32000)).toBe(false);
    expect(timers.remainingMs('battleManual', 32000)).toBe(0);
    expect(timers.remainingMs('battleManual', 99999)).toBe(0);
  });

  it('AC-3: starting again while active resets to the full length (no stacking)', () => {
    const timers = new PickupTimers();
    timers.start('awakeningPotion', 0, 10000);
    timers.start('awakeningPotion', 6000, 10000);
    expect(timers.remainingMs('awakeningPotion', 6000)).toBe(10000);
    expect(timers.remainingMs('awakeningPotion', 12000)).toBe(4000);
    expect(timers.isActive('awakeningPotion', 15999)).toBe(true);
    expect(timers.isActive('awakeningPotion', 16000)).toBe(false);
  });

  it('AC-3: starting after it ended starts a fresh full window', () => {
    const timers = new PickupTimers();
    timers.start('battleManual', 0, 30000);
    timers.start('battleManual', 40000, 30000);
    expect(timers.remainingMs('battleManual', 40000)).toBe(30000);
  });

  it('AC-3: the two timers are independent', () => {
    const timers = new PickupTimers();
    timers.start('awakeningPotion', 0, 10000);
    expect(timers.isActive('battleManual', 0)).toBe(false);
    timers.start('battleManual', 5000, 30000);
    expect(timers.remainingMs('awakeningPotion', 5000)).toBe(5000);
    expect(timers.remainingMs('battleManual', 5000)).toBe(30000);
    expect(timers.isActive('awakeningPotion', 10000)).toBe(false);
    expect(timers.isActive('battleManual', 10000)).toBe(true);
  });

  it('AC-3: the clock not advancing (paused) keeps the remaining time', () => {
    const timers = new PickupTimers();
    timers.start('awakeningPotion', 3000, 10000);
    expect(timers.remainingMs('awakeningPotion', 5000)).toBe(8000);
    expect(timers.remainingMs('awakeningPotion', 5000)).toBe(8000);
  });
});
