import { describe, expect, it } from 'vitest';
import {
  readyEvolution,
  retiredEntries,
  type EvolutionRecipe,
  type OwnedEvolution,
} from '../../../src/progression/rules/evolution';

// Slice 19 AC-3: the ready rule and the retired entries, with made-up recipes (the Knight data has
// no union and no evolved partner yet).

const maxLevelOf = (): number => 5;

const recipe = (
  base: string,
  partner: string,
  evolvesInto: string,
  union = false,
): EvolutionRecipe => ({ base, partner, evolvesInto, union });

const TENSION = recipe('hpRecovery', 'swordMastery', 'tensionRelax');

describe('readyEvolution', () => {
  it('AC-3: base and partner both at level 5 make the recipe ready', () => {
    const levels = { hpRecovery: 5, swordMastery: 5 };
    expect(readyEvolution([TENSION], levels, maxLevelOf, [])).toBe(TENSION);
  });

  it('AC-3: level 4 on the base or on the partner is not ready', () => {
    expect(
      readyEvolution([TENSION], { hpRecovery: 4, swordMastery: 5 }, maxLevelOf, []),
    ).toBeNull();
    expect(
      readyEvolution([TENSION], { hpRecovery: 5, swordMastery: 4 }, maxLevelOf, []),
    ).toBeNull();
  });

  it('AC-3: an entry that is not owned (absent or 0) is not ready', () => {
    expect(readyEvolution([TENSION], {}, maxLevelOf, [])).toBeNull();
    expect(readyEvolution([TENSION], { hpRecovery: 5 }, maxLevelOf, [])).toBeNull();
    expect(
      readyEvolution([TENSION], { hpRecovery: 5, swordMastery: 0 }, maxLevelOf, []),
    ).toBeNull();
  });

  it('AC-3: no recipes means nothing is ready', () => {
    expect(readyEvolution([], { hpRecovery: 5, swordMastery: 5 }, maxLevelOf, [])).toBeNull();
  });

  it('AC-3: the max level comes from maxLevelOf per entry (a max of 3 is ready at 3)', () => {
    const perEntry = (id: string): number => (id === 'hpRecovery' ? 3 : 5);
    expect(readyEvolution([TENSION], { hpRecovery: 3, swordMastery: 5 }, perEntry, [])).toBe(
      TENSION,
    );
    expect(readyEvolution([TENSION], { hpRecovery: 3, swordMastery: 4 }, perEntry, [])).toBeNull();
  });

  it('AC-3: an evolution the player already owns is not offered again', () => {
    const owned: OwnedEvolution[] = [{ id: 'tensionRelax', originals: ['hpRecovery'] }];
    const levels = { hpRecovery: 5, swordMastery: 5 };
    expect(readyEvolution([TENSION], levels, maxLevelOf, owned)).toBeNull();
  });

  it('AC-3: a retired base (replaced by another evolution) makes the recipe not ready', () => {
    const owned: OwnedEvolution[] = [{ id: 'otherEvo', originals: ['hpRecovery'] }];
    const levels = { hpRecovery: 5, swordMastery: 5 };
    expect(readyEvolution([TENSION], levels, maxLevelOf, owned)).toBeNull();
  });

  it('AC-3: an evolved partner counts as its original (partner level 0, owned evolution lists it)', () => {
    const cross = recipe('magnumBreak', 'bash', 'crossEvo');
    const owned: OwnedEvolution[] = [{ id: 'sonicWave', originals: ['bash'] }];
    // bash is gone (evolved, level 0) but still satisfies the partner slot of `cross`.
    const levels = { magnumBreak: 5, bash: 0 };
    expect(readyEvolution([cross], levels, maxLevelOf, owned)).toBe(cross);
  });

  it('AC-3: an evolved base does not count as a base (the base must be owned un-evolved)', () => {
    const cross = recipe('bash', 'magnumBreak', 'crossEvo');
    const owned: OwnedEvolution[] = [{ id: 'sonicWave', originals: ['bash'] }];
    const levels = { bash: 5, magnumBreak: 5 };
    expect(readyEvolution([cross], levels, maxLevelOf, owned)).toBeNull();
  });

  it('AC-3: a union counts as both originals for the partner slot', () => {
    const owned: OwnedEvolution[] = [{ id: 'frenzy', originals: ['bash', 'magnumBreak'] }];
    const viaFirst = recipe('provoke', 'bash', 'evoA');
    const viaSecond = recipe('provoke', 'magnumBreak', 'evoB');
    const levels = { provoke: 5 };
    expect(readyEvolution([viaFirst], levels, maxLevelOf, owned)).toBe(viaFirst);
    expect(readyEvolution([viaSecond], levels, maxLevelOf, owned)).toBe(viaSecond);
  });

  it('AC-3: an evolved entry that is not in originals does not satisfy a partner slot', () => {
    const owned: OwnedEvolution[] = [{ id: 'sonicWave', originals: ['bash'] }];
    const needsProvoke = recipe('swordMastery', 'provoke', 'evo');
    expect(readyEvolution([needsProvoke], { swordMastery: 5 }, maxLevelOf, owned)).toBeNull();
  });

  it('AC-3: with several ready recipes the first in data order is returned', () => {
    const first = recipe('hpRecovery', 'swordMastery', 'evoFirst');
    const second = recipe('swordMastery', 'hpRecovery', 'evoSecond');
    const levels = { hpRecovery: 5, swordMastery: 5 };
    expect(readyEvolution([first, second], levels, maxLevelOf, [])).toBe(first);
    expect(readyEvolution([second, first], levels, maxLevelOf, [])).toBe(second);
  });

  it('AC-3: a not-ready recipe earlier in the list does not hide a ready one later', () => {
    const notReady = recipe('might', 'haste', 'evoX');
    const levels = { hpRecovery: 5, swordMastery: 5 };
    expect(readyEvolution([notReady, TENSION], levels, maxLevelOf, [])).toBe(TENSION);
  });

  it('AC-3: does not mutate its inputs', () => {
    const levels = Object.freeze({ hpRecovery: 5, swordMastery: 5 });
    const recipes = Object.freeze([TENSION]);
    const owned = Object.freeze([] as OwnedEvolution[]);
    expect(() => readyEvolution(recipes, levels, maxLevelOf, owned)).not.toThrow();
  });
});

describe('retiredEntries', () => {
  it('AC-3: no owned evolutions retire nothing', () => {
    expect(retiredEntries([]).size).toBe(0);
  });

  it('AC-3: the originals of every owned evolution are retired', () => {
    const owned: OwnedEvolution[] = [
      { id: 'tensionRelax', originals: ['hpRecovery'] },
      { id: 'frenzy', originals: ['bash', 'magnumBreak'] },
    ];
    expect([...retiredEntries(owned)].sort()).toEqual(['bash', 'hpRecovery', 'magnumBreak']);
  });

  it('AC-3: the partner of a passive evolution is not retired (only the base)', () => {
    const retired = retiredEntries([{ id: 'tensionRelax', originals: ['hpRecovery'] }]);
    expect(retired.has('hpRecovery')).toBe(true);
    expect(retired.has('swordMastery')).toBe(false);
  });
});
