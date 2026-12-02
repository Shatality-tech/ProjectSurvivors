import { describe, expect, it } from 'vitest';
import { EvolutionTracker } from '../../../src/progression/EvolutionTracker';
import {
  PASSIVE_IDS,
  passiveSkillModifiers,
  statModifiers,
  withKeptLevels,
  type PassiveLevels,
} from '../../../src/progression/rules/passives';
import { CHARACTERS, type ClassEvolutionRecipe } from '../../../src/data/characters';
import {
  PASSIVE_MAX_LEVEL,
  PASSIVE_PER_LEVEL,
  PECO_SPEAR_RANGE_PER_LEVEL,
} from '../../../src/data/passives';
import { MAX_COOLDOWN_REDUCTION, SKILLS } from '../../../src/data/skills';
import { KNIGHT } from '../../../src/data/player';
import { skillStats } from '../../../src/skills/rules/skillStats';

// Slice 19d AC-1 (ready rule with an evolved partner) and AC-5 (passive evolution effects through
// today's pipeline). Written from the spec, "Numbers" and "Implementation plan" section 1 and 3.

const ZERO: PassiveLevels = {
  swiftness: 0,
  might: 0,
  haste: 0,
  magnet: 0,
  swordMastery: 0,
  hpRecovery: 0,
  spearMastery: 0,
  pecoPecoRide: 0,
  twoHandQuicken: 0,
};
const KNIGHT_RECIPES = CHARACTERS.knight.evolutions;
const recipeInto = (id: string): ClassEvolutionRecipe => {
  const recipe = KNIGHT_RECIPES.find((entry) => entry.evolvesInto === id);
  if (recipe === undefined) throw new Error(`no recipe into ${id}`);
  return recipe;
};
const maxLevelOf = (): number => 5;
const limits = { maxCooldownReduction: MAX_COOLDOWN_REDUCTION };

describe('AC-5: withKeptLevels', () => {
  it('AC-5: puts a kept level back for a retired base (level 0 -> 5)', () => {
    const levels = withKeptLevels(
      { ...ZERO, twoHandQuicken: 0, spearMastery: 5 },
      { twoHandQuicken: 5 },
    );
    expect(levels.twoHandQuicken).toBe(5);
    expect(levels.spearMastery).toBe(5);
  });

  it('AC-5: takes the maximum of the real and the kept level, never lowers', () => {
    expect(withKeptLevels({ ...ZERO, swordMastery: 5 }, { swordMastery: 3 }).swordMastery).toBe(5);
    expect(withKeptLevels({ ...ZERO, swordMastery: 2 }, { swordMastery: 5 }).swordMastery).toBe(5);
  });

  it('AC-5: no kept levels returns equal levels and does not change the input', () => {
    const input = { ...ZERO, might: 3 };
    const out = withKeptLevels(input, {});
    expect(out).toEqual(input);
    expect(input.might).toBe(3);
  });

  it('AC-5: every passive id is carried through', () => {
    const out = withKeptLevels(ZERO, { pecoPecoRide: 5 });
    for (const id of PASSIVE_IDS) expect(out[id]).toBe(id === 'pecoPecoRide' ? 5 : 0);
  });
});

describe('AC-5: EvolutionTracker.passiveEffects', () => {
  it('AC-5: with nothing owned: no kept levels, no modifiers, no move speed bonus', () => {
    const effects = new EvolutionTracker(KNIGHT_RECIPES).passiveEffects();
    expect(effects.keptLevels).toEqual({});
    expect(effects.skillModifiers).toEqual([]);
    expect(effects.moveSpeedBonus).toBe(0);
  });

  it('AC-5: Tension Relax keeps no base level and adds no modifier', () => {
    const tracker = new EvolutionTracker(KNIGHT_RECIPES);
    tracker.take(recipeInto('tensionRelax'));
    const effects = tracker.passiveEffects();
    expect(effects.keptLevels.hpRecovery ?? 0).toBe(0);
    expect(effects.skillModifiers).toEqual([]);
    expect(effects.moveSpeedBonus).toBe(0);
  });

  it('AC-5: Dragon Training keeps Peco Peco Ride at 5 and carries its modifiers and +0.20 speed', () => {
    const tracker = new EvolutionTracker(KNIGHT_RECIPES);
    tracker.take(recipeInto('dragonTraining'));
    const effects = tracker.passiveEffects();
    expect(effects.keptLevels).toEqual({ pecoPecoRide: 5 });
    expect(effects.skillModifiers).toHaveLength(2);
    expect(effects.moveSpeedBonus).toBeCloseTo(0.2, 9);
  });

  it('AC-5: two passive evolutions combine their modifiers and kept levels', () => {
    const tracker = new EvolutionTracker(KNIGHT_RECIPES);
    tracker.take(recipeInto('spearDynamo'));
    tracker.take(recipeInto('dragonTraining'));
    const effects = tracker.passiveEffects();
    expect(effects.keptLevels).toEqual({ twoHandQuicken: 5, pecoPecoRide: 5 });
    expect(effects.skillModifiers).toHaveLength(4);
    expect(effects.moveSpeedBonus).toBeCloseTo(0.2, 9);
  });

  it('AC-5: a skill evolution adds nothing to the passive effects', () => {
    const tracker = new EvolutionTracker(KNIGHT_RECIPES);
    tracker.take(recipeInto('clashingSpiral'));
    const effects = tracker.passiveEffects();
    expect(effects.keptLevels).toEqual({});
    expect(effects.skillModifiers).toEqual([]);
  });

  it('AC-5: restRegen() still returns Tension Relax when another passive evolution is owned first', () => {
    const tracker = new EvolutionTracker(KNIGHT_RECIPES);
    tracker.take(recipeInto('spearDynamo'));
    expect(tracker.restRegen()).toBeNull();
    tracker.take(recipeInto('tensionRelax'));
    expect(tracker.restRegen()).toEqual({ hpPerSecond: 3, multiplier: 3, afterMs: 2000 });
  });
});

describe('AC-1: the ready rule with the new recipes', () => {
  it('AC-1: Pierce L5 + Spear Mastery L5 is ready for Clashing Spiral', () => {
    const tracker = new EvolutionTracker(KNIGHT_RECIPES);
    expect(tracker.ready({ pierce: 5, spearMastery: 5 }, maxLevelOf)?.evolvesInto).toBe(
      'clashingSpiral',
    );
  });

  it('AC-1: Pierce L4 or Spear Mastery L4 is not ready', () => {
    const tracker = new EvolutionTracker(KNIGHT_RECIPES);
    expect(tracker.ready({ pierce: 4, spearMastery: 5 }, maxLevelOf)).toBeNull();
    expect(tracker.ready({ pierce: 5, spearMastery: 4 }, maxLevelOf)).toBeNull();
  });

  it('AC-1: each new recipe is ready with exactly its two entries at Lv 5', () => {
    const cases: [string, Record<string, number>][] = [
      ['clashingSpiral', { pierce: 5, spearMastery: 5 }],
      ['hundredSpears', { spearBoomerang: 5, spearMastery: 5 }],
      ['phantomThrust', { spearStab: 5, pecoPecoRide: 5 }],
      ['spearDynamo', { twoHandQuicken: 5, spearMastery: 5 }],
      ['auraBlade', { swordMastery: 5, twoHandQuicken: 5 }],
      ['enchantBlade', { spearMastery: 5, swordMastery: 5 }],
      ['dragonTraining', { pecoPecoRide: 5, spearMastery: 5 }],
    ];
    for (const [id, levels] of cases) {
      const ready = new EvolutionTracker(KNIGHT_RECIPES).ready(levels, maxLevelOf);
      expect(ready?.evolvesInto, id).toBe(id);
    }
  });

  it('AC-1: with two recipes ready, the first in data order is offered', () => {
    const tracker = new EvolutionTracker(KNIGHT_RECIPES);
    const ready = tracker.ready({ pierce: 5, spearBoomerang: 5, spearMastery: 5 }, maxLevelOf);
    expect(ready?.evolvesInto).toBe('clashingSpiral');
  });

  it('AC-1: an evolved Spear Mastery (Enchant Blade owned, level reads 0) still partners Clashing Spiral', () => {
    const tracker = new EvolutionTracker(KNIGHT_RECIPES);
    tracker.take(recipeInto('enchantBlade'));
    const ready = tracker.ready({ pierce: 5, spearMastery: 0, swordMastery: 5 }, maxLevelOf);
    expect(ready?.evolvesInto).toBe('clashingSpiral');
  });

  it('AC-1: an evolved Sword Mastery (Aura Blade owned, level reads 0) still partners Sonic Wave', () => {
    const tracker = new EvolutionTracker(KNIGHT_RECIPES);
    tracker.take(recipeInto('auraBlade'));
    const ready = tracker.ready({ bash: 5, swordMastery: 0 }, maxLevelOf);
    expect(ready?.evolvesInto).toBe('sonicWave');
  });

  it('AC-1: Enchant Blade is never ready again once owned; Spear Dynamo still readies with the retired Spear Mastery as partner', () => {
    const tracker = new EvolutionTracker(KNIGHT_RECIPES);
    tracker.take(recipeInto('enchantBlade'));
    expect(tracker.retired().has('spearMastery')).toBe(true);
    // Only the Enchant Blade entries at Lv 5: nothing else is ready.
    expect(tracker.ready({ spearMastery: 5, swordMastery: 5 }, maxLevelOf)).toBeNull();
    // Spear Dynamo: Two-Hand Quicken Lv 5 + the evolved Spear Mastery (level reads 0).
    expect(tracker.ready({ spearMastery: 0, twoHandQuicken: 5 }, maxLevelOf)?.evolvesInto).toBe(
      'spearDynamo',
    );
  });

  it('AC-1: taking an evolution retires only its base; the partner stays', () => {
    const tracker = new EvolutionTracker(KNIGHT_RECIPES);
    tracker.take(recipeInto('clashingSpiral'));
    expect(tracker.retired().has('pierce')).toBe(true);
    expect(tracker.retired().has('spearMastery')).toBe(false);
    tracker.take(recipeInto('dragonTraining'));
    expect(tracker.retired().has('pecoPecoRide')).toBe(true);
    expect(tracker.retired().has('spearMastery')).toBe(false);
  });
});

describe('AC-5: values through the pipeline (Bash L1, Spear Stab L1, partner and kept base at Lv 5)', () => {
  /** Pick time as `PassiveSystem.apply()` does it, for one owned passive evolution. */
  function pipeline(evolutionId: string, partnerLevels: Partial<PassiveLevels>) {
    const tracker = new EvolutionTracker(KNIGHT_RECIPES);
    tracker.take(recipeInto(evolutionId));
    const effects = tracker.passiveEffects();
    const effective = withKeptLevels({ ...ZERO, ...partnerLevels }, effects.keptLevels);
    const modifiers = statModifiers(
      effective,
      PASSIVE_PER_LEVEL,
      PASSIVE_MAX_LEVEL,
      PECO_SPEAR_RANGE_PER_LEVEL,
    );
    const all = [...passiveSkillModifiers(modifiers), ...effects.skillModifiers];
    return {
      bash: skillStats(SKILLS.bash, 1, all, limits),
      stab: skillStats(SKILLS.spearStab, 1, all, limits),
      speed: KNIGHT.speed * (modifiers.moveSpeedMultiplier + effects.moveSpeedBonus),
    };
  }

  it('AC-5: Spear Dynamo: Bash 23 dmg and 650 ms; Spear Stab 23.25 dmg and 1350 ms', () => {
    const out = pipeline('spearDynamo', { spearMastery: 5 });
    expect(out.bash.damage).toBeCloseTo(23, 6);
    expect(out.bash.cooldownMs).toBeCloseTo(650, 6);
    expect(out.stab.damage).toBeCloseTo(23.25, 6);
    expect(out.stab.cooldownMs).toBeCloseTo(1350, 6);
  });

  it('AC-5: Aura Blade: Bash (20 + 5) x 1.65 = 41.25 dmg and 750 ms; Spear Stab unchanged', () => {
    const out = pipeline('auraBlade', { twoHandQuicken: 5 });
    expect(out.bash.damage).toBeCloseTo(41.25, 6);
    expect(out.bash.cooldownMs).toBeCloseTo(750, 6);
    expect(out.stab.damage).toBeCloseTo(15, 6);
    expect(out.stab.cooldownMs).toBeCloseTo(1500, 6);
  });

  it('AC-5: Enchant Blade: Bash (20 + 4) x 1.55 = 37.2; Spear Stab (15 + 4) x 1.55 = 29.45', () => {
    const out = pipeline('enchantBlade', { swordMastery: 5 });
    expect(out.bash.damage).toBeCloseTo(37.2, 6);
    expect(out.stab.damage).toBeCloseTo(29.45, 6);
  });

  it('AC-5: Dragon Training: speed 217.5 px/s; Spear Stab 300 px long and 23.25 dmg', () => {
    const out = pipeline('dragonTraining', { spearMastery: 5 });
    expect(out.speed).toBeCloseTo(217.5, 6);
    expect(out.stab.range).toBeCloseTo(300, 6);
    expect(out.stab.damage).toBeCloseTo(23.25, 6);
  });

  it('AC-5: Spear Dynamo with Haste and Two-Hand Quicken stacked still respects the cooldown cap', () => {
    const tracker = new EvolutionTracker(KNIGHT_RECIPES);
    tracker.take(recipeInto('spearDynamo'));
    const effects = tracker.passiveEffects();
    const effective = withKeptLevels({ ...ZERO, haste: 5, spearMastery: 5 }, effects.keptLevels);
    const modifiers = statModifiers(
      effective,
      PASSIVE_PER_LEVEL,
      PASSIVE_MAX_LEVEL,
      PECO_SPEAR_RANGE_PER_LEVEL,
    );
    const all = [...passiveSkillModifiers(modifiers), ...effects.skillModifiers];
    const bash = skillStats(SKILLS.bash, 1, all, limits);
    expect(bash.cooldownMs).toBeGreaterThanOrEqual(
      SKILLS.bash.base.cooldownMs * (1 - MAX_COOLDOWN_REDUCTION) - 1e-9,
    );
  });
});
