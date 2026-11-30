import { describe, expect, it } from 'vitest';
import {
  PASSIVE_IDS,
  passiveSkillModifiers,
  statModifiers,
  type PassiveLevels,
} from '../../../src/progression/rules/passives';
import { PASSIVES, PASSIVE_MAX_LEVEL, PASSIVE_PERCENTS } from '../../../src/data/passives';
import { PLAYER } from '../../../src/data/player';

const ZERO: PassiveLevels = { swiftness: 0, might: 0, haste: 0, magnet: 0 };
const modifiers = (levels: PassiveLevels) =>
  statModifiers(levels, PASSIVE_PERCENTS, PASSIVE_MAX_LEVEL);

describe('passive data', () => {
  it('AC-1: PASSIVE_IDS is in catalog order', () => {
    expect([...PASSIVE_IDS]).toEqual(['swiftness', 'might', 'haste', 'magnet']);
  });
  it('AC-1: percent per level is 8 / 10 / 8 / 30 and max level is 5', () => {
    expect(PASSIVE_PERCENTS).toEqual({ swiftness: 8, might: 10, haste: 8, magnet: 30 });
    expect(PASSIVE_MAX_LEVEL).toBe(5);
    for (const id of PASSIVE_IDS) {
      expect(PASSIVES[id].id).toBe(id);
      expect(PASSIVES[id].percentPerLevel).toBe(PASSIVE_PERCENTS[id]);
    }
  });
  it('AC-1: names and effect texts', () => {
    expect(PASSIVES.might.effect).toBe('+10% damage');
    expect(PASSIVES.swiftness.name).toBe('Swiftness');
    expect(PASSIVES.magnet.name).toBe('Magnet');
  });
});

describe('statModifiers', () => {
  it('AC-1: all levels 0 gives the neutral modifiers', () => {
    const m = modifiers(ZERO);
    expect(m.moveSpeedMultiplier).toBeCloseTo(1, 9);
    expect(m.damageBonus).toBeCloseTo(0, 9);
    expect(m.cooldownReduction).toBeCloseTo(0, 9);
    expect(m.pickupRadiusMultiplier).toBeCloseTo(1, 9);
  });
  it('AC-1: Swiftness L1 gives 172.8 px/s and L5 gives 224 px/s', () => {
    const l1 = modifiers({ ...ZERO, swiftness: 1 });
    expect(PLAYER.speed * l1.moveSpeedMultiplier).toBeCloseTo(172.8, 6);
    const l5 = modifiers({ ...ZERO, swiftness: 5 });
    expect(PLAYER.speed * l5.moveSpeedMultiplier).toBeCloseTo(224, 6);
  });
  it('AC-1: Might L5 gives x1.5 damage (bonus 0.5)', () => {
    const m = modifiers({ ...ZERO, might: 5 });
    expect(m.damageBonus).toBeCloseTo(0.5, 9);
  });
  it('AC-1: Haste L5 gives x0.6 cooldown (reduction 0.4)', () => {
    const m = modifiers({ ...ZERO, haste: 5 });
    expect(m.cooldownReduction).toBeCloseTo(0.4, 9);
  });
  it('AC-1: Magnet L1 gives 130 px and L5 gives 250 px pickup radius', () => {
    const l1 = modifiers({ ...ZERO, magnet: 1 });
    expect(PLAYER.gemPickupRadius * l1.pickupRadiusMultiplier).toBeCloseTo(130, 6);
    const l5 = modifiers({ ...ZERO, magnet: 5 });
    expect(PLAYER.gemPickupRadius * l5.pickupRadiusMultiplier).toBeCloseTo(250, 6);
  });
  it('AC-1: each passive affects only its own modifier', () => {
    const m = modifiers({ ...ZERO, might: 3 });
    expect(m.moveSpeedMultiplier).toBeCloseTo(1, 9);
    expect(m.cooldownReduction).toBeCloseTo(0, 9);
    expect(m.pickupRadiusMultiplier).toBeCloseTo(1, 9);
    expect(m.damageBonus).toBeCloseTo(0.3, 9);
  });
  it('AC-1: levels outside 0..5 or non-integer throw RangeError', () => {
    for (const id of PASSIVE_IDS) {
      for (const bad of [-1, 6, 1.5, Number.NaN, Infinity]) {
        expect(() => modifiers({ ...ZERO, [id]: bad })).toThrow(RangeError);
      }
    }
  });
});

describe('passiveSkillModifiers (phase 9)', () => {
  it('Might becomes a damage bonus and Haste a negative cooldown bonus, for every skill', () => {
    const passives = modifiers({ ...ZERO, might: 3, haste: 2 });
    expect(passiveSkillModifiers(passives)).toEqual([
      { stat: 'damage', filter: {}, add: 0, bonus: passives.damageBonus },
      { stat: 'cooldownMs', filter: {}, add: 0, bonus: -passives.cooldownReduction },
    ]);
  });
});
