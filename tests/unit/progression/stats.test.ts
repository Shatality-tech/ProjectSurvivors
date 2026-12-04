import { describe, expect, it } from 'vitest';
import {
  NO_STAT_EFFECTS,
  STAT_IDS,
  StatSheet,
  statEffects,
  statRaiseCost,
  statSkillModifiers,
  type StatValues,
} from '../../../src/progression/rules/stats';
import type { StatModifier } from '../../../src/skills/rules/skillStats';
import {
  KNIGHT_BASE_STATS,
  KNIGHT_STAT_BONUS,
  NO_CLASS_BONUS,
  STAT_COST,
  STAT_PER_POINT,
  STAT_STEP,
} from '../../../src/data/stats';

// Slice 43 (docs/slices/43-stat-points-core-effects.md): the pure stat model. Numbers come from the
// spec's Rules table; the data constants are used only as the carrier of per-point values.

const ALL_ONES: StatValues = { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 };
const withStat = (id: keyof StatValues, value: number): StatValues => ({
  ...ALL_ONES,
  [id]: value,
});

/** Sum of the `bonus` of the modifiers for `stat` whose filter equals `filter` exactly. */
function bonusFor(
  modifiers: readonly StatModifier[],
  stat: StatModifier['stat'],
  filter: StatModifier['filter'],
): number {
  return modifiers
    .filter((m) => m.stat === stat && JSON.stringify(m.filter) === JSON.stringify(filter))
    .reduce((sum, m) => sum + m.bonus, 0);
}

describe('AC-1: statRaiseCost', () => {
  it('AC-1: costs 1 below 10, 2 from 10 to 19, 3 from 20, null at 99', () => {
    expect(statRaiseCost(1, STAT_COST)).toBe(1);
    expect(statRaiseCost(9, STAT_COST)).toBe(1);
    expect(statRaiseCost(10, STAT_COST)).toBe(2);
    expect(statRaiseCost(19, STAT_COST)).toBe(2);
    expect(statRaiseCost(20, STAT_COST)).toBe(3);
    expect(statRaiseCost(98, STAT_COST)).toBe(3);
    expect(statRaiseCost(99, STAT_COST)).toBeNull();
  });

  it('AC-1: STAT_IDS lists the six stats in UI order', () => {
    expect(STAT_IDS).toEqual(['str', 'agi', 'vit', 'int', 'dex', 'luk']);
  });
});

describe('AC-1: StatSheet cost and banking', () => {
  it('AC-1: 3 banked points and STR 9: raising STR gives 10 and leaves 2 points', () => {
    const sheet = new StatSheet(withStat('str', 9), STAT_COST);
    sheet.bank(3);
    expect(sheet.points).toBe(3);
    expect(sheet.nextCost('str')).toBe(1);
    expect(sheet.raise('str')).toBe(true);
    expect(sheet.values.str).toBe(10);
    expect(sheet.points).toBe(2);
  });

  it('AC-1: the next STR raise from 10 costs 2 and leaves 0 points', () => {
    const sheet = new StatSheet(withStat('str', 10), STAT_COST);
    sheet.bank(2);
    expect(sheet.nextCost('str')).toBe(2);
    expect(sheet.raise('str')).toBe(true);
    expect(sheet.values.str).toBe(11);
    expect(sheet.points).toBe(0);
  });

  it('AC-1: with 1 point a cost-2 raise is refused and nothing changes', () => {
    const sheet = new StatSheet(withStat('str', 10), STAT_COST);
    sheet.bank(1);
    expect(sheet.raise('str')).toBe(false);
    expect(sheet.values.str).toBe(10);
    expect(sheet.points).toBe(1);
  });

  it('AC-1: a stat at 20 costs 3 (2 points refused, 3 accepted)', () => {
    const sheet = new StatSheet(withStat('vit', 20), STAT_COST);
    sheet.bank(2);
    expect(sheet.nextCost('vit')).toBe(3);
    expect(sheet.raise('vit')).toBe(false);
    sheet.bank(1);
    expect(sheet.raise('vit')).toBe(true);
    expect(sheet.values.vit).toBe(21);
    expect(sheet.points).toBe(0);
  });

  it('AC-1: with 0 points every raise is refused', () => {
    const sheet = new StatSheet(ALL_ONES, STAT_COST);
    for (const id of STAT_IDS) expect(sheet.raise(id)).toBe(false);
    expect(sheet.values).toEqual(ALL_ONES);
  });

  it('AC-1: bank(3) adds 3 points (a 3-level XP gain) and banks add up', () => {
    const sheet = new StatSheet(ALL_ONES, STAT_COST);
    sheet.bank(3);
    expect(sheet.points).toBe(3);
    sheet.bank(0);
    expect(sheet.points).toBe(3);
    sheet.bank(2);
    expect(sheet.points).toBe(5);
  });

  it('AC-1: bank rejects negative and non-integer level counts', () => {
    const sheet = new StatSheet(ALL_ONES, STAT_COST);
    expect(() => sheet.bank(-1)).toThrow(RangeError);
    expect(() => sheet.bank(1.5)).toThrow(RangeError);
    expect(() => sheet.bank(Number.NaN)).toThrow(RangeError);
    expect(sheet.points).toBe(0);
  });

  it('AC-1: at 99 a raise is refused even with many points, and nextCost is null', () => {
    const sheet = new StatSheet(withStat('luk', 99), STAT_COST);
    sheet.bank(50);
    expect(sheet.nextCost('luk')).toBeNull();
    expect(sheet.raise('luk')).toBe(false);
    expect(sheet.values.luk).toBe(99);
    expect(sheet.points).toBe(50);
  });

  it('AC-1: the last point below 99 is accepted (98 to 99 costs 3)', () => {
    const sheet = new StatSheet(withStat('luk', 98), STAT_COST);
    sheet.bank(3);
    expect(sheet.raise('luk')).toBe(true);
    expect(sheet.values.luk).toBe(99);
    expect(sheet.points).toBe(0);
  });

  it('AC-1: the constructor accepts the Knight base stats and rejects values outside 1..99 or non-integers', () => {
    expect(new StatSheet(KNIGHT_BASE_STATS, STAT_COST).values).toEqual(KNIGHT_BASE_STATS);
    expect(() => new StatSheet(withStat('str', 0), STAT_COST)).toThrow();
    expect(() => new StatSheet(withStat('str', 100), STAT_COST)).toThrow();
    expect(() => new StatSheet(withStat('agi', 2.5), STAT_COST)).toThrow();
  });

  it('AC-1: setValues replaces the values, keeps the banked points and validates', () => {
    const sheet = new StatSheet(KNIGHT_BASE_STATS, STAT_COST);
    sheet.bank(4);
    sheet.setValues(ALL_ONES);
    expect(sheet.values).toEqual(ALL_ONES);
    expect(sheet.points).toBe(4);
    expect(() => sheet.setValues(withStat('dex', 0))).toThrow();
    expect(sheet.values).toEqual(ALL_ONES);
  });
});

describe('AC-3: statEffects (effective points = value - 1)', () => {
  it('AC-3: all 1s gives no effect at all (a class at all 1s plays as today)', () => {
    const effects = statEffects(ALL_ONES, STAT_PER_POINT, NO_CLASS_BONUS, STAT_STEP);
    expect(effects).toEqual(NO_STAT_EFFECTS);
    for (const value of Object.values(NO_STAT_EFFECTS)) {
      if (typeof value === 'number') expect(value).toBe(0);
    }
    expect(effects.steps).toEqual({ str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0 });
  });

  it('AC-3: STR 2 (1 effective point) gives +1.5 % damage and +2 % knockback, nothing else', () => {
    const effects = statEffects(withStat('str', 2), STAT_PER_POINT, NO_CLASS_BONUS, STAT_STEP);
    expect(effects.damageBonus).toBeCloseTo(0.015, 12);
    expect(effects.physicalDamageBonus).toBe(0);
    expect(effects.knockbackBonus).toBeCloseTo(0.02, 12);
    expect(effects.meleeAreaBonus).toBe(0);
    expect({ ...effects, damageBonus: 0, knockbackBonus: 0 }).toEqual(NO_STAT_EFFECTS);
    const knight = statEffects(withStat('str', 2), STAT_PER_POINT, KNIGHT_STAT_BONUS, STAT_STEP);
    expect(knight.meleeAreaBonus).toBeCloseTo(0.02, 12);
  });

  it('AC-3: AGI 2 gives +1.5 % move speed', () => {
    const effects = statEffects(withStat('agi', 2), STAT_PER_POINT, NO_CLASS_BONUS, STAT_STEP);
    expect(effects.moveSpeedBonus).toBeCloseTo(0.015, 12);
    expect({ ...effects, moveSpeedBonus: 0 }).toEqual(NO_STAT_EFFECTS);
  });

  it('AC-3: VIT 2 gives +6 max HP and +0.1 HP/s', () => {
    const effects = statEffects(withStat('vit', 2), STAT_PER_POINT, NO_CLASS_BONUS, STAT_STEP);
    expect(effects.maxHpAdd).toBeCloseTo(6, 12);
    expect(effects.hpRegenAdd).toBeCloseTo(0.1, 12);
    expect(effects.contactDamageCut).toBe(0);
  });

  it('AC-3: INT 2 gives +2 % XP gain', () => {
    const effects = statEffects(withStat('int', 2), STAT_PER_POINT, NO_CLASS_BONUS, STAT_STEP);
    expect(effects.xpGainBonus).toBeCloseTo(0.02, 12);
  });

  it('AC-3: DEX 2 gives 1.5 % cooldown reduction', () => {
    const effects = statEffects(withStat('dex', 2), STAT_PER_POINT, NO_CLASS_BONUS, STAT_STEP);
    expect(effects.cooldownReduction).toBeCloseTo(0.015, 12);
  });

  it('AC-3: LUK 2 gives +5 % pickup radius', () => {
    const effects = statEffects(withStat('luk', 2), STAT_PER_POINT, NO_CLASS_BONUS, STAT_STEP);
    expect(effects.pickupRadiusBonus).toBeCloseTo(0.05, 12);
  });

  it('AC-3: effects scale linearly with value - 1 (STR 7 = 6 points = +9 %; VIT 99 = 98 points)', () => {
    expect(
      statEffects(withStat('str', 7), STAT_PER_POINT, NO_CLASS_BONUS, STAT_STEP).damageBonus,
    ).toBeCloseTo(0.09, 12);
    const maxVit = statEffects(withStat('vit', 99), STAT_PER_POINT, NO_CLASS_BONUS, STAT_STEP);
    expect(maxVit.maxHpAdd).toBeCloseTo(768, 9);
    expect(maxVit.hpRegenAdd).toBeCloseTo(9.8, 9);
  });

  it('AC-3: all six raised by 1 give every effect together', () => {
    const all2: StatValues = { str: 2, agi: 2, vit: 2, int: 2, dex: 2, luk: 2 };
    const effects = statEffects(all2, STAT_PER_POINT, NO_CLASS_BONUS, STAT_STEP);
    expect(effects.damageBonus).toBeCloseTo(0.015, 12);
    expect(effects.moveSpeedBonus).toBeCloseTo(0.015, 12);
    expect(effects.maxHpAdd).toBeCloseTo(6, 12);
    expect(effects.hpRegenAdd).toBeCloseTo(0.1, 12);
    expect(effects.xpGainBonus).toBeCloseTo(0.02, 12);
    expect(effects.cooldownReduction).toBeCloseTo(0.015, 12);
    expect(effects.pickupRadiusBonus).toBeCloseTo(0.05, 12);
  });
});

describe('AC-4: Knight class bonus in statEffects', () => {
  it('AC-4: Knight base stats give +18 % physical (STR bonus part 12 %), +24 HP, +0.4 HP/s, 1.2 contact cut, 1.5 % cooldown', () => {
    const effects = statEffects(KNIGHT_BASE_STATS, STAT_PER_POINT, KNIGHT_STAT_BONUS, STAT_STEP);
    // physicalDamageBonus is the Knight-only part: 3 % x 4 effective STR points.
    expect(effects.physicalDamageBonus).toBeCloseTo(0.12, 12);
    // all-class 1.5 % x 4; the pipeline adds it to the physical bonus: 0.06 + 0.12 = 0.18.
    expect(effects.damageBonus).toBeCloseTo(0.06, 12);
    expect(effects.damageBonus + effects.physicalDamageBonus).toBeCloseTo(0.18, 12);
    expect(effects.maxHpAdd).toBeCloseTo(24, 12);
    expect(effects.hpRegenAdd).toBeCloseTo(0.4, 12);
    expect(effects.contactDamageCut).toBeCloseTo(1.2, 12);
    expect(effects.moveSpeedBonus).toBeCloseTo(0.015, 12);
    expect(effects.cooldownReduction).toBeCloseTo(0.015, 12);
    expect(effects.xpGainBonus).toBe(0);
    expect(effects.pickupRadiusBonus).toBe(0);
  });

  it('AC-4: Knight VIT 40 cuts 0.3 x 39 = 11.7 contact damage', () => {
    const effects = statEffects(withStat('vit', 40), STAT_PER_POINT, KNIGHT_STAT_BONUS, STAT_STEP);
    expect(effects.contactDamageCut).toBeCloseTo(11.7, 9);
  });

  it('AC-4: the class bonus is absent for a class without it (NO_CLASS_BONUS)', () => {
    const effects = statEffects(KNIGHT_BASE_STATS, STAT_PER_POINT, NO_CLASS_BONUS, STAT_STEP);
    expect(effects.physicalDamageBonus).toBe(0);
    expect(effects.contactDamageCut).toBe(0);
  });
});

describe('AC-5: NO_STAT_EFFECTS (a class without stats)', () => {
  it('AC-5: every field is 0 so the pipeline adds nothing', () => {
    expect(NO_STAT_EFFECTS).toEqual({
      damageBonus: 0,
      physicalDamageBonus: 0,
      moveSpeedBonus: 0,
      maxHpAdd: 0,
      hpRegenAdd: 0,
      xpGainBonus: 0,
      cooldownReduction: 0,
      pickupRadiusBonus: 0,
      contactDamageCut: 0,
      knockbackBonus: 0,
      statusDurationBonus: 0,
      critChance: 0,
      meleeAreaBonus: 0,
      intPoints: 0,
      steps: { str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0 },
    });
  });

  it('AC-5: statSkillModifiers of NO_STAT_EFFECTS changes nothing (every bonus sums to 0)', () => {
    const modifiers = statSkillModifiers(NO_STAT_EFFECTS);
    for (const modifier of modifiers) {
      expect(modifier.bonus).toBe(0);
      expect(modifier.add).toBe(0);
    }
  });
});

describe('AC-3 / AC-4: statSkillModifiers', () => {
  const effects = statEffects(KNIGHT_BASE_STATS, STAT_PER_POINT, KNIGHT_STAT_BONUS, STAT_STEP);
  const modifiers = statSkillModifiers(effects);

  it('AC-3: damage for every skill is the all-class damage bonus', () => {
    expect(bonusFor(modifiers, 'damage', {})).toBeCloseTo(effects.damageBonus, 12);
  });

  it('AC-4: damage for physical skills is the Knight physical bonus', () => {
    expect(bonusFor(modifiers, 'damage', { damageType: 'physical' })).toBeCloseTo(
      effects.physicalDamageBonus,
      12,
    );
  });

  it('AC-3: cooldown for every skill is a negative bonus of the reduction', () => {
    expect(bonusFor(modifiers, 'cooldownMs', {})).toBeCloseTo(-effects.cooldownReduction, 12);
  });

  it('AC-3: modifiers are damage, cooldown and melee-family range/area bonuses, and carry no flat add', () => {
    for (const modifier of modifiers) {
      expect(['damage', 'cooldownMs', 'range', 'area']).toContain(modifier.stat);
      if (modifier.stat === 'range' || modifier.stat === 'area') {
        expect(modifier.filter).toEqual({ family: 'melee' });
      }
      expect(modifier.add).toBe(0);
    }
  });
});
