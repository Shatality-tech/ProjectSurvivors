import { describe, expect, it } from 'vitest';
import { EvolutionTracker } from '../../../src/progression/EvolutionTracker';
import { CHARACTERS } from '../../../src/data/characters';

// Slice 19 (Implementation plan section 4): the one source of truth for owned evolutions.
// Phaser-free, built from a class's recipes.

const KNIGHT_RECIPES = CHARACTERS.knight.evolutions;
const TENSION = KNIGHT_RECIPES[0]!;
const maxLevelOf = (): number => 5;
const READY_LEVELS = { hpRecovery: 5, swordMastery: 5 };

describe('EvolutionTracker', () => {
  it('AC-5: starts with nothing owned, nothing retired and no rest regen', () => {
    const tracker = new EvolutionTracker(KNIGHT_RECIPES);
    expect(tracker.owned()).toEqual([]);
    expect(tracker.retired().size).toBe(0);
    expect(tracker.ownsEvolution('tensionRelax')).toBe(false);
    expect(tracker.restRegen()).toBeNull();
  });

  it('AC-3: ready() is the Knight recipe at Lv 5 + Lv 5, null at Lv 4', () => {
    const tracker = new EvolutionTracker(KNIGHT_RECIPES);
    expect(tracker.ready(READY_LEVELS, maxLevelOf)).toEqual(TENSION);
    expect(tracker.ready({ hpRecovery: 4, swordMastery: 5 }, maxLevelOf)).toBeNull();
  });

  it('AC-3: a tracker built with no recipes is never ready', () => {
    expect(new EvolutionTracker([]).ready(READY_LEVELS, maxLevelOf)).toBeNull();
  });

  it('AC-5: take() records the evolution, retires its base and keeps the partner', () => {
    const tracker = new EvolutionTracker(KNIGHT_RECIPES);
    tracker.take(TENSION);
    expect(tracker.ownsEvolution('tensionRelax')).toBe(true);
    expect(tracker.owned().map((evolution) => evolution.id)).toEqual(['tensionRelax']);
    expect(tracker.owned()[0]!.originals).toContain('hpRecovery');
    expect(tracker.retired().has('hpRecovery')).toBe(true);
    expect(tracker.retired().has('swordMastery')).toBe(false);
  });

  it('AC-5: after take() the recipe is no longer ready, even with both entries at Lv 5', () => {
    const tracker = new EvolutionTracker(KNIGHT_RECIPES);
    tracker.take(TENSION);
    expect(tracker.ready(READY_LEVELS, maxLevelOf)).toBeNull();
  });

  it('AC-5: after taking Tension Relax the rest regen is +3 HP/s, x3 after 2000 ms', () => {
    const tracker = new EvolutionTracker(KNIGHT_RECIPES);
    tracker.take(TENSION);
    expect(tracker.restRegen()).toEqual({ hpPerSecond: 3, multiplier: 3, afterMs: 2000 });
  });

  it('AC-3: two trackers do not share state', () => {
    const first = new EvolutionTracker(KNIGHT_RECIPES);
    const second = new EvolutionTracker(KNIGHT_RECIPES);
    first.take(TENSION);
    expect(second.ownsEvolution('tensionRelax')).toBe(false);
    expect(second.ready(READY_LEVELS, maxLevelOf)).toEqual(TENSION);
  });
});
