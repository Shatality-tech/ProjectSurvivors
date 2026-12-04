import { describe, expect, it } from 'vitest';
import {
  KNIGHT_BASE_STATS,
  KNIGHT_STAT_BONUS,
  NO_CLASS_BONUS,
  STAT_COST,
  STAT_PER_POINT,
  STAT_STEP,
} from '../../../src/data/stats';
import { CHARACTERS } from '../../../src/data/characters';
import { NO_STAT_EFFECTS, statEffects } from '../../../src/progression/rules/stats';

// Slice 43: shipped numbers (spec Rules table).

describe('AC-1 / AC-4: data/stats', () => {
  it('AC-1: the cost table is 1 below 10, 2 below 20, 3 from 20, max 99', () => {
    expect(STAT_COST.thresholds).toEqual([10, 20]);
    expect(STAT_COST.costs).toEqual([1, 2, 3]);
    expect(STAT_COST.maxValue).toBe(99);
  });

  it('AC-4: Knight base stats are STR 5, AGI 2, VIT 5, INT 1, DEX 2, LUK 1', () => {
    expect(KNIGHT_BASE_STATS).toEqual({ str: 5, agi: 2, vit: 5, int: 1, dex: 2, luk: 1 });
    expect(CHARACTERS.knight.baseStats).toEqual(KNIGHT_BASE_STATS);
  });

  it('AC-5: the Wizard has no stats (baseStats null)', () => {
    expect(CHARACTERS.wizard.baseStats).toBeNull();
  });

  it('AC-3: per-point values: STR 1.5 % damage, AGI 1.5 % speed, VIT 6 HP + 0.1 regen, INT 2 % XP, DEX 1.5 % cooldown, LUK 5 % pickup', () => {
    const base = { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 };
    const one = (id: keyof typeof base) =>
      statEffects({ ...base, [id]: 2 }, STAT_PER_POINT, NO_CLASS_BONUS, STAT_STEP);
    expect(one('str').damageBonus).toBeCloseTo(0.015, 12);
    expect(one('agi').moveSpeedBonus).toBeCloseTo(0.015, 12);
    expect(one('vit').maxHpAdd).toBeCloseTo(6, 12);
    expect(one('vit').hpRegenAdd).toBeCloseTo(0.1, 12);
    expect(one('int').xpGainBonus).toBeCloseTo(0.02, 12);
    expect(one('dex').cooldownReduction).toBeCloseTo(0.015, 12);
    expect(one('luk').pickupRadiusBonus).toBeCloseTo(0.05, 12);
  });

  it('AC-4: Knight bonus is +3 % physical damage per STR point and 0.3 contact cut per VIT point', () => {
    const effects = statEffects(
      { str: 2, agi: 1, vit: 2, int: 1, dex: 1, luk: 1 },
      STAT_PER_POINT,
      KNIGHT_STAT_BONUS,
      STAT_STEP,
    );
    expect(effects.physicalDamageBonus).toBeCloseTo(0.03, 12);
    expect(effects.contactDamageCut).toBeCloseTo(0.3, 12);
  });

  it('AC-5: NO_CLASS_BONUS adds nothing', () => {
    const effects = statEffects(
      { str: 50, agi: 1, vit: 50, int: 1, dex: 1, luk: 1 },
      STAT_PER_POINT,
      NO_CLASS_BONUS,
      STAT_STEP,
    );
    expect(effects.physicalDamageBonus).toBe(NO_STAT_EFFECTS.physicalDamageBonus);
    expect(effects.contactDamageCut).toBe(NO_STAT_EFFECTS.contactDamageCut);
  });
});
