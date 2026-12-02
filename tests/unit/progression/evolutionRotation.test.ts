import { describe, expect, it } from 'vitest';
import { EvolutionTracker } from '../../../src/progression/EvolutionTracker';
import type { ClassEvolutionRecipe } from '../../../src/data/characters';
import { readyEvolution, type EvolutionRecipe } from '../../../src/progression/rules/evolution';

// Slice 19f AC-2: a skipped evolution card rotates to the next ready recipe in data order
// (wrapping); with one ready recipe it shows again. The rotation draws no RNG (the rule is pure).

const maxLevelOf = (): number => 5;
const recipe = (base: string, partner: string, evolvesInto: string): EvolutionRecipe => ({
  base,
  partner,
  evolvesInto,
  union: false,
});

const A = recipe('a', 'p', 'evoA');
const B = recipe('b', 'p', 'evoB');
const C = recipe('c', 'p', 'evoC');
const ALL_READY = { a: 5, b: 5, c: 5, p: 5 };

describe('AC-2: readyEvolution startAfterIndex rotation', () => {
  it("AC-2: the default (-1) keeps today's order: the first ready recipe", () => {
    expect(readyEvolution([A, B, C], ALL_READY, maxLevelOf, [])).toBe(A);
    expect(readyEvolution([A, B, C], ALL_READY, maxLevelOf, [], undefined, -1)).toBe(A);
  });

  it('AC-2: three ready recipes rotate: after A comes B, after B comes C, after C wraps to A', () => {
    expect(readyEvolution([A, B, C], ALL_READY, maxLevelOf, [], undefined, 0)).toBe(B);
    expect(readyEvolution([A, B, C], ALL_READY, maxLevelOf, [], undefined, 1)).toBe(C);
    expect(readyEvolution([A, B, C], ALL_READY, maxLevelOf, [], undefined, 2)).toBe(A);
  });

  it('AC-2: the skipped recipe comes last, so it returns when it is the only one ready', () => {
    const levels = { a: 5, p: 5 };
    expect(readyEvolution([A, B, C], levels, maxLevelOf, [], undefined, 0)).toBe(A);
  });

  it('AC-2: not-ready recipes are passed over while rotating', () => {
    const levels = { a: 5, b: 4, c: 5, p: 5 };
    expect(readyEvolution([A, B, C], levels, maxLevelOf, [], undefined, 0)).toBe(C);
    expect(readyEvolution([A, B, C], levels, maxLevelOf, [], undefined, 2)).toBe(A);
  });

  it('AC-2: canApply still filters during the rotation', () => {
    const noB = (r: EvolutionRecipe): boolean => r.evolvesInto !== 'evoB';
    expect(readyEvolution([A, B, C], ALL_READY, maxLevelOf, [], noB, 0)).toBe(C);
  });

  it('AC-2: nothing ready gives null whatever the start index; an out-of-range start does not throw', () => {
    expect(readyEvolution([A, B, C], {}, maxLevelOf, [], undefined, 1)).toBeNull();
    expect(readyEvolution([], {}, maxLevelOf, [], undefined, 5)).toBeNull();
  });

  it('AC-2: the rule is pure: the same call twice gives the same answer', () => {
    const first = readyEvolution([A, B, C], ALL_READY, maxLevelOf, [], undefined, 0);
    const second = readyEvolution([A, B, C], ALL_READY, maxLevelOf, [], undefined, 0);
    expect(second).toBe(first);
  });
});

describe('AC-2: EvolutionTracker.skip', () => {
  const recipes: ClassEvolutionRecipe[] = [
    { base: 'bowlingBash', partner: 'twoHandQuicken', evolvesInto: 'windCutter', union: false },
    { base: 'bowlingBash', partner: 'swordMastery', evolvesInto: 'stormBlast', union: false },
  ];
  const levels = { bowlingBash: 5, twoHandQuicken: 5, swordMastery: 5 };

  it('AC-2: ready() shows Wind Cutter first, skipping it shows Storm Blast, skipping that shows Wind Cutter again', () => {
    const tracker = new EvolutionTracker(recipes);
    expect(tracker.ready(levels, maxLevelOf)).toEqual(recipes[0]);
    tracker.skip(recipes[0]!);
    expect(tracker.ready(levels, maxLevelOf)).toEqual(recipes[1]);
    tracker.skip(recipes[1]!);
    expect(tracker.ready(levels, maxLevelOf)).toEqual(recipes[0]);
  });

  it('AC-2: with one ready recipe, skipping shows it again', () => {
    const tracker = new EvolutionTracker(recipes);
    const onlyWind = { bowlingBash: 5, twoHandQuicken: 5 };
    tracker.skip(recipes[0]!);
    expect(tracker.ready(onlyWind, maxLevelOf)).toEqual(recipes[0]);
  });

  it('AC-2: take clears the skip memory (the next evolution starts from the first ready again)', () => {
    const tracker = new EvolutionTracker([
      ...recipes,
      {
        base: 'x',
        partner: 'y',
        evolvesInto: 'tensionRelax',
        union: false,
      } as unknown as ClassEvolutionRecipe,
    ]);
    tracker.skip(recipes[0]!);
    tracker.take(recipes[1]!);
    // Bowling Bash is retired now: only the unrelated recipe can be ready.
    expect(tracker.ready({ ...levels, x: 5, y: 5 }, maxLevelOf)?.evolvesInto).toBe('tensionRelax');
    expect(tracker.retired().has('bowlingBash')).toBe(true);
  });

  it('AC-2: picking one road retires the base, so the other recipe is never ready again', () => {
    const tracker = new EvolutionTracker(recipes);
    tracker.take(recipes[1]!);
    expect(tracker.ready(levels, maxLevelOf)).toBeNull();
  });
});
