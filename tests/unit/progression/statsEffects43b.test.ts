import { describe, expect, it } from 'vitest';
import {
  NO_STAT_EFFECTS,
  statEffects,
  statSkillModifiers,
  type StatValues,
} from '../../../src/progression/rules/stats';
import { skillStats, type StatModifier } from '../../../src/skills/rules/skillStats';
import { EvolutionTracker } from '../../../src/progression/EvolutionTracker';
import { EVOLUTIONS } from '../../../src/data/evolutions';
import { CHARACTERS } from '../../../src/data/characters';
import { SKILLS } from '../../../src/data/skills';
import {
  KNIGHT_BASE_STATS,
  KNIGHT_STAT_BONUS,
  NO_CLASS_BONUS,
  STAT_PER_POINT,
  STAT_STEP,
  CRIT,
} from '../../../src/data/stats';

// Slice 43b (docs/slices/43b-crit-knockback-durations-bonuses.md): the new stat effects, the
// every-10 steps, the melee range/area modifiers and Enchant Blade's INT add. Amendment 9: the
// step table is the 4th argument of statEffects (`STAT_STEP`, with `every` and one step value per stat).

const ALL_ONES: StatValues = { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 };
const withStat = (id: keyof StatValues, value: number): StatValues => ({
  ...ALL_ONES,
  [id]: value,
});
const plain = (values: StatValues) =>
  statEffects(values, STAT_PER_POINT, NO_CLASS_BONUS, STAT_STEP);
const knight = (values: StatValues) =>
  statEffects(values, STAT_PER_POINT, KNIGHT_STAT_BONUS, STAT_STEP);

const LIMITS = { maxCooldownReduction: 0.75 };

describe('AC-3 / AC-4 / AC-1: data numbers (Rules table)', () => {
  it('AC-1: LUK gives 1 % crit per point; STR knockback and INT durations 2 % per point', () => {
    expect(STAT_PER_POINT.lukCrit).toBeCloseTo(0.01, 12);
    expect(STAT_PER_POINT.strKnockback).toBeCloseTo(0.02, 12);
    expect(STAT_PER_POINT.intDuration).toBeCloseTo(0.02, 12);
  });

  it('AC-3: the Knight bonus adds 2 % melee range and area per STR point', () => {
    expect(KNIGHT_STAT_BONUS.strMeleeArea).toBeCloseTo(0.02, 12);
    expect(NO_CLASS_BONUS.strMeleeArea).toBe(0);
  });

  it('AC-5: a step is every 10: STR +4 %, AGI +4 %, VIT +20 HP, INT +4 %, DEX -4 %, LUK +2 %', () => {
    expect(STAT_STEP.every).toBe(10);
    expect(STAT_STEP.str).toBeCloseTo(0.04, 12);
    expect(STAT_STEP.agi).toBeCloseTo(0.04, 12);
    expect(STAT_STEP.vit).toBe(20);
    expect(STAT_STEP.int).toBeCloseTo(0.04, 12);
    expect(STAT_STEP.dex).toBeCloseTo(0.04, 12);
    expect(STAT_STEP.luk).toBeCloseTo(0.02, 12);
  });

  it('AC-1 / AC-2: a crit is x1.5 damage and the number is drawn 1.3x larger', () => {
    expect(CRIT.multiplier).toBe(1.5);
    expect(CRIT.numberScale).toBe(1.3);
  });
});

describe('AC-1: crit chance from LUK', () => {
  it('AC-1: LUK 1 gives 0 % crit, LUK 2 gives 1 %', () => {
    expect(plain(ALL_ONES).critChance).toBe(0);
    expect(plain(withStat('luk', 2)).critChance).toBeCloseTo(0.01, 12);
  });

  it('AC-1: LUK 31 is 30 points + 3 steps = 36 %', () => {
    const effects = plain(withStat('luk', 31));
    expect(effects.steps.luk).toBe(3);
    expect(effects.critChance).toBeCloseTo(0.36, 12);
  });

  it('AC-5: LUK 10 adds one step: 9 points + 2 % = 11 %; LUK 9 has none: 8 %', () => {
    expect(plain(withStat('luk', 10)).critChance).toBeCloseTo(0.11, 12);
    expect(plain(withStat('luk', 9)).critChance).toBeCloseTo(0.08, 12);
  });

  it('AC-1: the Knight at base stats (LUK 1) has no crit', () => {
    expect(knight(KNIGHT_BASE_STATS).critChance).toBe(0);
  });
});

describe('AC-3: STR knockback and Knight melee area', () => {
  it('AC-3: STR 11 (10 points) is +20 % knockback and +20 % melee area for the Knight', () => {
    const effects = knight(withStat('str', 11));
    expect(effects.knockbackBonus).toBeCloseTo(0.2, 12);
    expect(effects.meleeAreaBonus).toBeCloseTo(0.2, 12);
  });

  it('AC-3: a class without the Knight bonus gets knockback but no melee area', () => {
    const effects = plain(withStat('str', 11));
    expect(effects.knockbackBonus).toBeCloseTo(0.2, 12);
    expect(effects.meleeAreaBonus).toBe(0);
  });

  it('AC-3: Knight base STR 5 is +8 % knockback and +8 % melee area (Rules: Knight base effects)', () => {
    const effects = knight(KNIGHT_BASE_STATS);
    expect(effects.knockbackBonus).toBeCloseTo(0.08, 12);
    expect(effects.meleeAreaBonus).toBeCloseTo(0.08, 12);
  });

  it('AC-3: statSkillModifiers adds range and area bonuses for family melee equal to meleeAreaBonus', () => {
    const modifiers = statSkillModifiers(knight(withStat('str', 11)));
    const melee = (stat: StatModifier['stat']) =>
      modifiers
        .filter((m) => m.stat === stat && m.filter.family === 'melee')
        .reduce((sum, m) => sum + m.bonus, 0);
    expect(melee('range')).toBeCloseTo(0.2, 12);
    expect(melee('area')).toBeCloseTo(0.2, 12);
  });

  it('AC-3: through the pipeline Bash reach 110 becomes 132 and its splash grows 20 %', () => {
    const modifiers = statSkillModifiers(knight(withStat('str', 11)));
    const bash = skillStats(SKILLS.bash, 1, modifiers, LIMITS);
    expect(bash.range).toBeCloseTo(132, 9);
    expect(bash.area).toBeCloseTo(SKILLS.bash.base.area * 1.2, 9);
  });

  it('AC-3: a non-melee skill (Pierce, family spear) keeps its range', () => {
    const modifiers = statSkillModifiers(knight(withStat('str', 11)));
    const neutral = skillStats(SKILLS.pierce, 1, [], LIMITS);
    const boosted = skillStats(SKILLS.pierce, 1, modifiers, LIMITS);
    expect(boosted.range).toBeCloseTo(neutral.range, 9);
    expect(boosted.area).toBeCloseTo(neutral.area, 9);
  });

  it('AC-3: all-1 stats leave Bash untouched (range 110)', () => {
    const modifiers = statSkillModifiers(knight(ALL_ONES));
    expect(skillStats(SKILLS.bash, 1, modifiers, LIMITS).range).toBe(110);
  });
});

describe('AC-4: INT durations and Enchant Blade input', () => {
  it('AC-4: INT 11 (10 points) is +20 % durations and intPoints 10', () => {
    const effects = plain(withStat('int', 11));
    expect(effects.statusDurationBonus).toBeCloseTo(0.2, 12);
    expect(effects.intPoints).toBe(10);
  });

  it('AC-4: INT 1 has no duration bonus and 0 intPoints', () => {
    const effects = plain(ALL_ONES);
    expect(effects.statusDurationBonus).toBe(0);
    expect(effects.intPoints).toBe(0);
  });
});

describe('AC-5: every-10 steps', () => {
  it('AC-5: steps are floor(value / 10) per stat, 0..9', () => {
    const values: StatValues = { str: 9, agi: 10, vit: 19, int: 20, dex: 99, luk: 1 };
    expect(plain(values).steps).toEqual({ str: 0, agi: 1, vit: 1, int: 2, dex: 9, luk: 0 });
  });

  it('AC-5: STR 9 has no step, STR 10 has 1: damage gains +4 % on top of the per-point bonus', () => {
    const nine = knight({ ...KNIGHT_BASE_STATS, str: 9 });
    const ten = knight({ ...KNIGHT_BASE_STATS, str: 10 });
    expect(nine.steps.str).toBe(0);
    expect(ten.steps.str).toBe(1);
    // 9 points x 1.5 % = 13.5 %, plus the step 4 %.
    expect(ten.damageBonus).toBeCloseTo(0.135 + 0.04, 12);
    expect(nine.damageBonus).toBeCloseTo(0.12, 12);
  });

  it('AC-5: AGI 10 adds +4 % move speed on top of 9 x 1.5 %', () => {
    expect(plain(withStat('agi', 10)).moveSpeedBonus).toBeCloseTo(0.135 + 0.04, 12);
  });

  it('AC-5: VIT 20 adds +40 max HP from steps (2 steps) on top of 19 x 6', () => {
    const effects = plain(withStat('vit', 20));
    expect(effects.steps.vit).toBe(2);
    expect(effects.maxHpAdd).toBeCloseTo(19 * 6 + 40, 9);
  });

  it('AC-5: INT 10 adds +4 % XP gain on top of 9 x 2 %', () => {
    expect(plain(withStat('int', 10)).xpGainBonus).toBeCloseTo(0.18 + 0.04, 12);
  });

  it('AC-5: DEX 10 adds -4 % cooldown on top of 9 x 1.5 %', () => {
    expect(plain(withStat('dex', 10)).cooldownReduction).toBeCloseTo(0.135 + 0.04, 12);
  });

  it('AC-5: DEX 99 steps keep the 75 % cooldown cap in the pipeline (Bash 1000 ms never below 250 ms)', () => {
    const effects = plain(withStat('dex', 99));
    expect(effects.cooldownReduction).toBeGreaterThan(0.75);
    const bash = skillStats(SKILLS.bash, 1, statSkillModifiers(effects), LIMITS);
    expect(bash.cooldownMs).toBeCloseTo(SKILLS.bash.base.cooldownMs * 0.25, 9);
  });

  it('AC-5: below 10 no stat has a step and the effects are the per-point ones only', () => {
    const effects = plain({ str: 9, agi: 9, vit: 9, int: 9, dex: 9, luk: 9 });
    expect(effects.steps).toEqual({ str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0 });
    expect(effects.damageBonus).toBeCloseTo(0.12, 12);
    expect(effects.maxHpAdd).toBeCloseTo(48, 9);
  });

  it('AC-5: the same steps apply to every class (Knight and plain give the same damageBonus)', () => {
    expect(knight(withStat('str', 20)).damageBonus).toBeCloseTo(
      plain(withStat('str', 20)).damageBonus,
      12,
    );
  });

  it('AC-5: the step table is a parameter: an all-zero step table gives no step effect', () => {
    const noStep = { every: 10, str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0 };
    const effects = statEffects(withStat('str', 20), STAT_PER_POINT, NO_CLASS_BONUS, noStep);
    expect(effects.damageBonus).toBeCloseTo(19 * 0.015, 12);
  });
});

describe('AC-1..AC-5: NO_STAT_EFFECTS and all-1s', () => {
  it('every new field of NO_STAT_EFFECTS is 0 and steps are all 0', () => {
    expect(NO_STAT_EFFECTS.knockbackBonus).toBe(0);
    expect(NO_STAT_EFFECTS.statusDurationBonus).toBe(0);
    expect(NO_STAT_EFFECTS.critChance).toBe(0);
    expect(NO_STAT_EFFECTS.meleeAreaBonus).toBe(0);
    expect(NO_STAT_EFFECTS.intPoints).toBe(0);
    expect(NO_STAT_EFFECTS.steps).toEqual({ str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0 });
  });

  it('all 1s equals NO_STAT_EFFECTS exactly', () => {
    expect(knight(ALL_ONES)).toEqual(NO_STAT_EFFECTS);
  });
});

describe('AC-4: Enchant Blade INT add (EvolutionTracker.passiveEffects(intPoints))', () => {
  const recipe = CHARACTERS.knight.evolutions.find(
    (entry) => entry.evolvesInto === 'enchantBlade',
  )!;
  const trackerWithEnchantBlade = (): EvolutionTracker => {
    const tracker = new EvolutionTracker(CHARACTERS.knight.evolutions);
    tracker.take(recipe);
    return tracker;
  };
  const adds = (intPoints: number): number[] =>
    trackerWithEnchantBlade()
      .passiveEffects(intPoints)
      .skillModifiers.filter((m) => m.stat === 'damage' && m.add > 0)
      .map((m) => m.add);

  it('AC-4: at 0 INT points both Enchant Blade rows keep the flat +4', () => {
    expect(adds(0)).toEqual([4, 4]);
  });

  it('AC-4: at 10 INT points both rows add 4 + 0.4 x 10 = 8', () => {
    const [first, second] = adds(10);
    expect(first).toBeCloseTo(8, 9);
    expect(second).toBeCloseTo(8, 9);
  });

  it('AC-4: the % bonuses of the rows are unchanged by INT', () => {
    const rows = trackerWithEnchantBlade().passiveEffects(10).skillModifiers;
    expect(rows.map((row) => row.bonus)).toEqual([0.15, 0.15]);
  });

  it('AC-4: EVOLUTIONS is never mutated (still +4 after a call with 10 points)', () => {
    trackerWithEnchantBlade().passiveEffects(10);
    const rows = EVOLUTIONS.enchantBlade.skillModifiers;
    expect(rows.map((row) => row.add)).toEqual([4, 4]);
  });

  it('AC-4: the result for 10 points does not leak into a later call with 0 points', () => {
    const tracker = trackerWithEnchantBlade();
    tracker.passiveEffects(10);
    expect(tracker.passiveEffects(0).skillModifiers.map((row) => row.add)).toEqual([4, 4]);
  });

  it('AC-4: another passive evolution (Aura Blade, add 5) is not changed by INT points', () => {
    const tracker = new EvolutionTracker(CHARACTERS.knight.evolutions);
    tracker.take(CHARACTERS.knight.evolutions.find((entry) => entry.evolvesInto === 'auraBlade')!);
    expect(tracker.passiveEffects(10).skillModifiers.map((row) => row.add)).toEqual([5]);
  });

  it('AC-4: with no evolution owned, INT points add no modifier', () => {
    expect(
      new EvolutionTracker(CHARACTERS.knight.evolutions).passiveEffects(10).skillModifiers,
    ).toEqual([]);
  });
});
