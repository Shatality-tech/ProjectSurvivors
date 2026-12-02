import { beforeEach, describe, expect, it } from 'vitest';
import { ProgressionSystem } from '../../../src/progression/ProgressionSystem';
import { EvolutionTracker } from '../../../src/progression/EvolutionTracker';
import { CHARACTERS, type ClassEvolutionRecipe } from '../../../src/data/characters';
import { readyEvolution } from '../../../src/progression/rules/evolution';
import { SKILLS, type SkillId } from '../../../src/data/skills';
import { setUpgradePool } from '../../../src/run/runOverrides';
import { gameRng, setGameSeed } from '../../../src/shared/rng';
import type { PassiveSystem } from '../../../src/progression/PassiveSystem';
import type { SkillLoadout } from '../../../src/skills/SkillLoadout';
import type { Player } from '../../../src/player/Player';

// Slice 19b AC-5: the skill evolution in ProgressionSystem (Sonic Wave). Same fake approach and the
// same ASSUMPTION about the constructor as progressionSystem.test.ts: (loadout, passives, player,
// tracker). The loadout fake offers the whole read API (find, levelOf, require, ownedLevels) so the
// system may use any of them to check the base is owned.

interface Built {
  system: ProgressionSystem;
  tracker: EvolutionTracker;
  skillLevels: Record<string, number>;
  passiveLevels: Record<string, number>;
  replaced: [string, string][];
  merged: [string, string, string][];
}

/** A Knight with Bash L5, Spear Stab L1 and Sword Mastery L5 (the AC-5 setup); `canReplace` is configurable. */
function build(
  canReplace = true,
  replaceThrows = false,
  recipes: readonly ClassEvolutionRecipe[] = CHARACTERS.knight.evolutions.filter(
    (recipe) => recipe.evolvesInto === 'sonicWave',
  ),
  skillStart: Record<string, number> = { bash: 5, spearStab: 1 },
): Built {
  const tracker = new EvolutionTracker([...recipes]);
  const skillLevels: Record<string, number> = { ...skillStart };
  const passiveLevels: Record<string, number> = {
    swiftness: 0,
    might: 0,
    haste: 0,
    magnet: 0,
    swordMastery: 5,
    hpRecovery: 0,
    spearMastery: 0,
    pecoPecoRide: 0,
    twoHandQuicken: 0,
  };
  const replaced: [string, string][] = [];
  const merged: [string, string, string][] = [];
  const loadout = {
    hasRoomFor: () => true,
    canReplace: () => canReplace,
    canMerge: () => true,
    mergeSkills: (base: string, partner: string, evolved: string) => {
      merged.push([base, partner, evolved]);
      delete skillLevels[base];
      delete skillLevels[partner];
      skillLevels[evolved] = 1;
    },
    ownedLevels: () => ({ ...skillLevels }),
    levelOf: (id: string) => skillLevels[id] ?? 0,
    find: (id: string) => (skillLevels[id] === undefined ? null : { level: skillLevels[id] }),
    require: (id: string) => ({ level: skillLevels[id] }),
    addSkill: (id: string) => {
      skillLevels[id] = 1;
    },
    setLevel: (id: string, level: number) => {
      skillLevels[id] = level;
    },
    replaceSkill: (base: string, evolved: string) => {
      if (replaceThrows) throw new Error('replace failed');
      replaced.push([base, evolved]);
      delete skillLevels[base];
      skillLevels[evolved] = 1;
    },
  } as unknown as SkillLoadout;
  const passives = {
    levels: () => ({ ...passiveLevels }),
    setLevel: (id: string, level: number) => {
      passiveLevels[id] = level;
    },
    evolve: (base: string) => {
      passiveLevels[base] = 0;
    },
  } as unknown as PassiveSystem;
  const player = {
    character: CHARACTERS.knight,
    health: { heal: () => undefined },
  } as unknown as Player;
  const system = new ProgressionSystem(loadout, passives, player, tracker);
  return { system, tracker, skillLevels, passiveLevels, replaced, merged };
}

function openLevelUp(system: ProgressionSystem): string[] {
  system.addXp(system.progression.xpToNext - system.progression.xp);
  return system.choices.map((choice) => choice.id);
}

beforeEach(() => {
  setGameSeed(7);
  setUpgradePool(null);
});

describe('ProgressionSystem skill evolution (slice 19b AC-5)', () => {
  it('AC-5: Bash L5 + Sword Mastery L5 offers Sonic Wave as the evolution card; 3 normal cards stay', () => {
    const { system } = build();
    openLevelUp(system);
    expect(system.evolutionChoice).toEqual({
      base: 'bash',
      partner: 'swordMastery',
      evolvesInto: 'sonicWave',
      union: false,
    });
    expect(system.choices).toHaveLength(3);
    expect(system.choices.map((choice) => choice.id)).not.toContain('sonicWave');
  });

  it('AC-5: Bash L4 is not ready', () => {
    const built = build();
    built.skillLevels.bash = 4;
    openLevelUp(built.system);
    expect(built.system.evolutionChoice).toBeNull();
  });

  it('AC-5: choose(3) swaps Bash for Sonic Wave through the loadout and records the evolution', () => {
    const { system, tracker, replaced, passiveLevels } = build();
    openLevelUp(system);
    system.choose(3);
    expect(replaced).toEqual([['bash', 'sonicWave']]);
    expect(tracker.ownsEvolution('sonicWave')).toBe(true);
    expect(passiveLevels.swordMastery).toBe(5);
  });

  it('AC-5: Bash and Sonic Wave are never offered after the evolution (60 level-ups)', () => {
    const { system } = build();
    openLevelUp(system);
    system.choose(3);
    for (let round = 0; round < 60; round++) {
      const ids = openLevelUp(system);
      expect(ids, `round ${round}`).not.toContain('bash');
      expect(ids, `round ${round}`).not.toContain('sonicWave');
      expect(system.evolutionChoice, `round ${round}`).toBeNull();
      system.choose(0);
    }
  });

  it('AC-5: a ready skill evolution is dropped when canReplace is false (no card, no throw)', () => {
    const { system } = build(false);
    openLevelUp(system);
    expect(system.evolutionChoice).toBeNull();
    expect(system.choices).toHaveLength(3);
    expect(() => system.choose(3)).toThrow(RangeError);
  });

  it('AC-5: dropping the evolution draws no RNG (the upgrades stream matches the offered case)', () => {
    setGameSeed(5);
    openLevelUp(build(true).system);
    const withCard = gameRng('upgrades').next();
    setGameSeed(5);
    openLevelUp(build(false).system);
    const withoutCard = gameRng('upgrades').next();
    expect(withoutCard).toBe(withCard);
  });

  it('AC-5: if the loadout swap fails nothing is recorded and Bash is not retired', () => {
    const { system, tracker } = build(true, true);
    openLevelUp(system);
    expect(() => system.choose(3)).toThrow();
    expect(tracker.ownsEvolution('sonicWave')).toBe(false);
    expect(tracker.retired().has('bash')).toBe(false);
  });

  it('AC-5: Sonic Wave is not a card: it is in no upgrade entry the system can roll (data)', () => {
    const id: SkillId = 'sonicWave';
    expect(SKILLS[id]).toBeDefined();
    const { system } = build();
    for (let round = 0; round < 40; round++) {
      expect(openLevelUp(system)).not.toContain('sonicWave');
      system.choose(0);
    }
  });
});

// Code review: a skill evolution that cannot be applied must not hide a ready passive evolution.
describe('skill evolution that cannot apply (code review)', () => {
  const SONIC: ClassEvolutionRecipe = {
    base: 'bash',
    partner: 'swordMastery',
    evolvesInto: 'sonicWave',
    union: false,
  };
  const TENSION: ClassEvolutionRecipe = {
    base: 'hpRecovery',
    partner: 'swordMastery',
    evolvesInto: 'tensionRelax',
    union: false,
  };
  const ALL_AT_MAX = { bash: 5, swordMastery: 5, hpRecovery: 5 };
  const maxLevelOf = (): number => 5;

  it('readyEvolution skips a recipe whose canApply is false and returns the next ready one', () => {
    const recipes = [SONIC, TENSION];
    expect(readyEvolution(recipes, ALL_AT_MAX, maxLevelOf, [], () => true)).toEqual(SONIC);
    const skipSonic = (recipe: ClassEvolutionRecipe): boolean => recipe.evolvesInto !== 'sonicWave';
    expect(readyEvolution(recipes, ALL_AT_MAX, maxLevelOf, [], skipSonic)).toEqual(TENSION);
    expect(readyEvolution(recipes, ALL_AT_MAX, maxLevelOf, [], () => false)).toBeNull();
  });

  it('EvolutionTracker.ready passes canApply through', () => {
    const tracker = new EvolutionTracker([SONIC, TENSION]);
    const skipSonic = (recipe: ClassEvolutionRecipe): boolean => recipe.evolvesInto !== 'sonicWave';
    expect(tracker.ready(ALL_AT_MAX, maxLevelOf, skipSonic)).toEqual(TENSION);
  });

  it('ProgressionSystem: Sonic Wave listed first and ready but canReplace false: Tension Relax is offered, not null', () => {
    // hpRecovery starts at 0 in the fake: lift it to 5.
    const built = build(false, false, [SONIC, TENSION], { bash: 5 });
    built.passiveLevels.hpRecovery = 5;
    openLevelUp(built.system);
    expect(built.system.evolutionChoice).toEqual(TENSION);
  });
});

// Slice 19e AC-1: unions are applied. The old code-review assertion (choose(3) on a union throws
// and mentions 19e) was replaced by this owner-approved behaviour. The loadout fake records
// mergeSkills; its index handling is covered in unionLoadout.test.ts.
describe('union skill evolution (slice 19e AC-1)', () => {
  const FRENZY = CHARACTERS.knight.evolutions.filter((recipe) => recipe.evolvesInto === 'frenzy');

  it('AC-1: Provoke Lv 5 + Endure Lv 5 offer Frenzy as the evolution card; 3 normal cards stay', () => {
    const { system } = build(true, false, FRENZY, { provoke: 5, endure: 5 });
    openLevelUp(system);
    expect(system.evolutionChoice).toEqual(FRENZY[0]);
    expect(system.choices).toHaveLength(3);
    expect(system.choices.map((choice) => choice.id)).not.toContain('frenzy');
  });

  it('AC-1: choose(3) merges Provoke and Endure into Frenzy through mergeSkills (not replaceSkill) and records the union', () => {
    const { system, tracker, merged, replaced } = build(true, false, FRENZY, {
      provoke: 5,
      endure: 5,
    });
    openLevelUp(system);
    system.choose(3);
    expect(merged).toEqual([['provoke', 'endure', 'frenzy']]);
    expect(replaced).toEqual([]);
    expect(tracker.ownsEvolution('frenzy')).toBe(true);
    expect(tracker.owned()[0]!.originals).toEqual(['provoke', 'endure']);
    expect([...tracker.retired()].sort()).toEqual(['endure', 'provoke']);
  });

  it('AC-1: Provoke and Endure are never offered after the union (40 level-ups)', () => {
    const { system } = build(true, false, FRENZY, { provoke: 5, endure: 5 });
    openLevelUp(system);
    system.choose(3);
    for (let round = 0; round < 40; round++) {
      const ids = openLevelUp(system);
      expect(ids, `round ${round}`).not.toContain('provoke');
      expect(ids, `round ${round}`).not.toContain('endure');
      expect(system.evolutionChoice, `round ${round}`).toBeNull();
      system.choose(0);
    }
  });
});
