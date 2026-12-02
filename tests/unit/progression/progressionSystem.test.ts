import { beforeEach, describe, expect, it } from 'vitest';
import { ProgressionSystem } from '../../../src/progression/ProgressionSystem';
import { EvolutionTracker } from '../../../src/progression/EvolutionTracker';
import { CHARACTERS } from '../../../src/data/characters';
import { setUpgradePool } from '../../../src/run/runOverrides';
import { gameRng, setGameSeed } from '../../../src/shared/rng';
import type { PassiveSystem } from '../../../src/progression/PassiveSystem';
import type { SkillLoadout } from '../../../src/skills/SkillLoadout';
import type { Player } from '../../../src/player/Player';

// Slice 19 AC-4: ProgressionSystem with the evolution card. ProgressionSystem imports Phaser types
// only (type imports), so it runs in Vitest with plain fakes for the loadout, the passives and the
// player. ASSUMPTION about the constructor: (loadout, passives, player, tracker), the tracker last.
// If the implementation orders the arguments differently, only `build()` below changes.

interface Fakes {
  system: ProgressionSystem;
  tracker: EvolutionTracker;
  passiveLevels: Record<string, number>;
  skillLevels: Record<string, number>;
}

/** A Knight progression system with Bash at level 1 and the given passive levels. */
function build(withRecipes: boolean, passives: Record<string, number> = {}): Fakes {
  const tracker = new EvolutionTracker(withRecipes ? CHARACTERS.knight.evolutions : []);
  const passiveLevels: Record<string, number> = {
    swiftness: 0,
    might: 0,
    haste: 0,
    magnet: 0,
    swordMastery: 0,
    hpRecovery: 0,
    ...passives,
  };
  const skillLevels: Record<string, number> = { bash: 1 };
  const loadout = {
    hasRoomFor: () => true,
    canReplace: () => true,
    canMerge: () => true,
    ownedLevels: () => ({ ...skillLevels }),
    addSkill: (id: string) => {
      skillLevels[id] = 1;
    },
    setLevel: (id: string, level: number) => {
      skillLevels[id] = level;
    },
  } as unknown as SkillLoadout;
  const passiveSystem = {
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
  const system = new ProgressionSystem(loadout, passiveSystem, player, tracker);
  return { system, tracker, passiveLevels, skillLevels };
}

const READY = { hpRecovery: 5, swordMastery: 5 };

/** Gains exactly one level and returns the rolled cards' ids. */
function openLevelUp(system: ProgressionSystem): string[] {
  system.addXp(system.progression.xpToNext - system.progression.xp);
  return system.choices.map((choice) => choice.id);
}

beforeEach(() => {
  setGameSeed(7);
  setUpgradePool(null);
});

describe('ProgressionSystem evolution card', () => {
  it('AC-4: evolutionChoice is null with no ready recipe, and the level-up has 3 cards', () => {
    const { system } = build(true, { hpRecovery: 5, swordMastery: 4 });
    openLevelUp(system);
    expect(system.evolutionChoice).toBeNull();
    expect(system.choices).toHaveLength(3);
  });

  it('AC-4: evolutionChoice is the Knight recipe at Lv 5 + Lv 5, and choices still has 3 entries', () => {
    const { system } = build(true, READY);
    openLevelUp(system);
    expect(system.evolutionChoice).toEqual(CHARACTERS.knight.evolutions[0]);
    expect(system.choices).toHaveLength(3);
    expect(system.choices.map((choice) => choice.id)).not.toContain('tensionRelax');
  });

  it('AC-4: a class with no recipes never has an evolutionChoice', () => {
    const { system } = build(false, READY);
    openLevelUp(system);
    expect(system.evolutionChoice).toBeNull();
  });

  it('AC-4: the 3 normal cards are identical with empty and with Knight recipes (same seed, same levels)', () => {
    for (const seed of [1, 7, 42, 12345]) {
      setGameSeed(seed);
      const without = openLevelUp(build(false, READY).system);
      setGameSeed(seed);
      const withRecipe = openLevelUp(build(true, READY).system);
      expect(withRecipe, `seed ${seed}`).toEqual(without);
    }
  });

  it('AC-4: the evolution card draws no RNG (the upgrades stream is in the same state after the roll)', () => {
    setGameSeed(5);
    openLevelUp(build(false, READY).system);
    const nextWithout = gameRng('upgrades').next();
    setGameSeed(5);
    openLevelUp(build(true, READY).system);
    const nextWith = gameRng('upgrades').next();
    expect(nextWith).toBe(nextWithout);
  });

  it('AC-4: choose(3) with no evolution offered is a RangeError and spends nothing', () => {
    const { system } = build(true, { hpRecovery: 4, swordMastery: 5 });
    openLevelUp(system);
    expect(() => system.choose(3)).toThrow(RangeError);
    expect(system.pendingLevelUps).toBe(1);
    expect(system.choices).toHaveLength(3);
  });

  it('AC-4: choose with an index above 3 or a non-integer is still a RangeError with an evolution ready', () => {
    const { system } = build(true, READY);
    openLevelUp(system);
    for (const bad of [4, -1, 1.5, Number.NaN]) {
      expect(() => system.choose(bad), String(bad)).toThrow(RangeError);
    }
    expect(system.pendingLevelUps).toBe(1);
  });

  it('AC-4: choose(0..2) keeps the recipe ready: the next level-up offers the evolution again', () => {
    const { system } = build(true, READY);
    system.addXp(system.progression.xpToNext - system.progression.xp);
    system.addXp(system.progression.xpToNext); // a second level-up queued behind the first
    expect(system.pendingLevelUps).toBe(2);
    expect(system.evolutionChoice).not.toBeNull();
    expect(system.choose(0)).toBe(true);
    expect(system.evolutionChoice).toEqual(CHARACTERS.knight.evolutions[0]);
  });

  it('AC-5: choose(3) takes the evolution: Increase HP Recovery goes to 0, Sword Mastery stays at 5', () => {
    const { system, tracker, passiveLevels } = build(true, READY);
    openLevelUp(system);
    expect(system.choose(3)).toBe(false);
    expect(tracker.ownsEvolution('tensionRelax')).toBe(true);
    expect(passiveLevels.hpRecovery).toBe(0);
    expect(passiveLevels.swordMastery).toBe(5);
  });

  it('AC-4: evolutionChoice and choices are cleared after the last pending level-up is resolved', () => {
    const { system } = build(true, READY);
    openLevelUp(system);
    system.choose(0);
    expect(system.pendingLevelUps).toBe(0);
    expect(system.choices).toEqual([]);
    expect(system.evolutionChoice).toBeNull();
    expect(() => system.choose(3)).toThrow(); // no level-up pending (Error)
  });

  it('AC-4: after an evolution pick with more level-ups pending, the next roll has no evolution card', () => {
    const { system } = build(true, READY);
    system.addXp(system.progression.xpToNext - system.progression.xp);
    system.addXp(system.progression.xpToNext);
    expect(system.choose(3)).toBe(true);
    expect(system.evolutionChoice).toBeNull();
    expect(system.choices).toHaveLength(3);
  });

  it('AC-5: once taken, Increase HP Recovery and Tension Relax are never offered again (60 level-ups)', () => {
    const { system } = build(true, READY);
    openLevelUp(system);
    system.choose(3);
    for (let round = 0; round < 60; round++) {
      const ids = openLevelUp(system);
      expect(ids, `round ${round}`).not.toContain('hpRecovery');
      expect(ids, `round ${round}`).not.toContain('tensionRelax');
      // A ready Sonic Wave is allowed now (Bash may reach L5); Tension Relax never comes back.
      expect(system.evolutionChoice?.evolvesInto, `round ${round}`).not.toBe('tensionRelax');
      system.choose(0);
    }
  });

  it('AC-5: retired entries are also filtered with a test pool set (pool holds only the retired entry: Heal fillers)', () => {
    const { system } = build(true, READY);
    openLevelUp(system);
    system.choose(3);
    setUpgradePool(['hpRecovery']);
    expect(openLevelUp(system)).toEqual(['heal', 'heal', 'heal']);
  });
});

// Owner 2026-12-01: the Knight is offered only its Ragnarok entries, and an owned entry is offered
// 30% more often (OFFER_WEIGHTS), so its skills max out and evolve sooner.
describe('ProgressionSystem Knight rolls (owner 2026-12-01)', () => {
  const ROLLS = 2000;
  const SHARED = ['swiftness', 'might', 'haste', 'magnet'];

  /** Rolls `ROLLS` level-ups with Bash at L1 and nothing else owned; returns every card id. */
  function rollMany(): string[][] {
    const { system, skillLevels, passiveLevels } = build(false);
    const rolls: string[][] = [];
    for (let i = 0; i < ROLLS; i++) {
      rolls.push(openLevelUp(system));
      system.choose(0);
      for (const id of Object.keys(skillLevels)) delete skillLevels[id];
      skillLevels.bash = 1;
      for (const id of Object.keys(passiveLevels)) passiveLevels[id] = 0;
    }
    return rolls;
  }

  it('AC-1: a Knight level-up never offers a shared passive', () => {
    for (const cards of rollMany()) for (const id of SHARED) expect(cards).not.toContain(id);
  });

  it('AC-2: owned Bash shows up clearly more often than a fresh entry (0.20 unweighted) (3 of 15 cards: weights 130 vs fourteen at 100, P = 1 - (1400/1530)(1300/1430)(1200/1330) = 0.249; slice 19c pool of 15)', () => {
    const rolls = rollMany();
    const withBash = rolls.filter((cards) => cards.includes('bash')).length / ROLLS;
    expect(withBash).toBeGreaterThan(0.204);
    expect(withBash).toBeLessThan(0.294);
  });
});
