import { beforeEach, describe, expect, it } from 'vitest';
import { ProgressionSystem } from '../../../src/progression/ProgressionSystem';
import { EvolutionTracker } from '../../../src/progression/EvolutionTracker';
import { CHARACTERS } from '../../../src/data/characters';
import { setUpgradePool } from '../../../src/run/runOverrides';
import { setGameSeed } from '../../../src/shared/rng';
import type { PassiveSystem } from '../../../src/progression/PassiveSystem';
import type { SkillLoadout } from '../../../src/skills/SkillLoadout';
import type { Player } from '../../../src/player/Player';

// Slice 15c AC-2 (docs/slices/15c-elite-chest-pickups.md, "Chest pick"): the chest pick flow in
// ProgressionSystem. Fakes as in progressionSystem.test.ts (constructor: loadout, passives, player,
// tracker). Needed members: `pendingChestPicks`, `queueChestPick()`, `isChestPick`.

function build(): ProgressionSystem {
  const skillLevels: Record<string, number> = { bash: 1 };
  const passiveLevels: Record<string, number> = {
    swiftness: 0,
    might: 0,
    haste: 0,
    magnet: 0,
    swordMastery: 0,
    hpRecovery: 0,
  };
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
  const passives = {
    levels: () => ({ ...passiveLevels }),
    setLevel: (id: string, level: number) => {
      passiveLevels[id] = level;
    },
    evolve: () => undefined,
  } as unknown as PassiveSystem;
  const player = {
    character: CHARACTERS.knight,
    health: { heal: () => undefined },
  } as unknown as Player;
  return new ProgressionSystem(
    loadout,
    passives,
    player,
    new EvolutionTracker(CHARACTERS.knight.evolutions),
  );
}

beforeEach(() => {
  setGameSeed(7);
  setUpgradePool(null);
});

describe('AC-2: chest pick', () => {
  it('AC-2: queueChestPick rolls 3 cards and marks the pick as a chest pick', () => {
    const system = build();
    expect(system.pendingChestPicks).toBe(0);
    expect(system.isChestPick).toBe(false);
    system.queueChestPick();
    expect(system.pendingChestPicks).toBe(1);
    expect(system.pendingLevelUps).toBe(0);
    expect(system.isChestPick).toBe(true);
    expect(system.choices).toHaveLength(3);
  });

  it('AC-2: choosing a card applies it and leaves level, XP and the pick state clean', () => {
    const system = build();
    const before = { level: system.progression.level, xp: system.progression.xp };
    system.queueChestPick();
    const more = system.choose(0);
    expect(more).toBe(false);
    expect(system.progression.level).toBe(before.level);
    expect(system.progression.xp).toBe(before.xp);
    expect(system.pendingChestPicks).toBe(0);
    expect(system.pendingLevelUps).toBe(0);
    expect(system.choices).toHaveLength(0);
    expect(system.isChestPick).toBe(false);
  });

  it('AC-2: choose with an invalid index is a RangeError and spends nothing', () => {
    const system = build();
    system.queueChestPick();
    expect(() => system.choose(7)).toThrow(RangeError);
    expect(system.pendingChestPicks).toBe(1);
  });

  it('AC-2: pending level-ups come first, the chest pick after them', () => {
    const system = build();
    system.addXp(system.progression.xpToNext - system.progression.xp);
    expect(system.pendingLevelUps).toBe(1);
    system.queueChestPick();
    expect(system.pendingChestPicks).toBe(1);
    expect(system.isChestPick, 'a level-up is still first').toBe(false);

    expect(system.choose(0), 'another pick follows the level-up').toBe(true);
    expect(system.pendingLevelUps).toBe(0);
    expect(system.pendingChestPicks).toBe(1);
    expect(system.isChestPick).toBe(true);
    expect(system.choices).toHaveLength(3);

    const levelAfterLevelUp = system.progression.level;
    expect(system.choose(0)).toBe(false);
    expect(system.progression.level).toBe(levelAfterLevelUp);
    expect(system.choices).toHaveLength(0);
  });

  it('AC-2: a level-up gained while a chest pick is open is picked first', () => {
    const system = build();
    system.queueChestPick();
    system.addXp(system.progression.xpToNext - system.progression.xp);
    expect(system.pendingLevelUps).toBe(1);
    expect(system.isChestPick).toBe(false);
    expect(system.choose(0)).toBe(true);
    expect(system.isChestPick).toBe(true);
    expect(system.choose(0)).toBe(false);
  });

  it('AC-2: two chests queue two picks in a row', () => {
    const system = build();
    system.queueChestPick();
    system.queueChestPick();
    expect(system.pendingChestPicks).toBe(2);
    expect(system.choose(0)).toBe(true);
    expect(system.pendingChestPicks).toBe(1);
    expect(system.isChestPick).toBe(true);
    expect(system.choose(0)).toBe(false);
    expect(system.pendingChestPicks).toBe(0);
  });

  it('AC-2: reroll and banish work during a chest pick', () => {
    const system = build();
    system.queueChestPick();
    const rerollsBefore = system.controls.rerollsLeft;
    const banishesBefore = system.controls.banishesLeft;
    const cardsBefore = system.choices.map((choice) => choice.id);
    expect(system.reroll()).toBe(true);
    expect(system.controls.rerollsLeft).toBe(rerollsBefore - 1);
    expect(system.choices).toHaveLength(3);
    expect(system.choices.map((choice) => choice.id)).not.toEqual(cardsBefore);
    const banishIndex = system.choices.findIndex((choice) => choice.id !== 'heal');
    expect(system.banish(banishIndex)).toBe(true);
    expect(system.controls.banishesLeft).toBe(banishesBefore - 1);
    expect(system.choices).toHaveLength(3);
  });
});
