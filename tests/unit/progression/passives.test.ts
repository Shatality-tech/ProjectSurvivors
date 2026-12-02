import { describe, expect, it } from 'vitest';
import {
  PASSIVE_IDS,
  passiveSkillModifiers,
  statModifiers,
  type PassiveLevels,
} from '../../../src/progression/rules/passives';
import {
  PASSIVES,
  PASSIVE_MAX_LEVEL,
  PASSIVE_PER_LEVEL,
  PECO_SPEAR_RANGE_PER_LEVEL,
} from '../../../src/data/passives';
import { PLAYER } from '../../../src/data/player';
import { MAX_COOLDOWN_REDUCTION, SKILLS } from '../../../src/data/skills';
import { matchesFilter, skillStats } from '../../../src/skills/rules/skillStats';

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
const modifiers = (levels: PassiveLevels) =>
  statModifiers(levels, PASSIVE_PER_LEVEL, PASSIVE_MAX_LEVEL, PECO_SPEAR_RANGE_PER_LEVEL);

describe('passive data', () => {
  it('AC-1: PASSIVE_IDS is in catalog order: the 4 shared passives, then the class passives', () => {
    expect([...PASSIVE_IDS]).toEqual([
      'swiftness',
      'might',
      'haste',
      'magnet',
      'swordMastery',
      'hpRecovery',
      'spearMastery',
      'pecoPecoRide',
      'twoHandQuicken',
    ]);
  });
  it('AC-1: per level is 8 / 10 / 8 / 30 percent, Sword Mastery 8 percent, HP Recovery 0.5 HP/s, and max level is 5', () => {
    expect(PASSIVE_PER_LEVEL).toEqual({
      swiftness: 8,
      might: 10,
      haste: 8,
      magnet: 30,
      swordMastery: 8,
      hpRecovery: 0.5,
      spearMastery: 8,
      pecoPecoRide: 5,
      twoHandQuicken: 5,
    });
    expect(PASSIVE_MAX_LEVEL).toBe(5);
    for (const id of PASSIVE_IDS) {
      expect(PASSIVES[id].id).toBe(id);
      expect(PASSIVES[id].perLevel).toBe(PASSIVE_PER_LEVEL[id]);
    }
  });
  it('AC-1: Sword Mastery and Increase HP Recovery are class-only; the 4 shared passives are not', () => {
    expect(PASSIVES.swordMastery.classOnly).toBe(true);
    expect(PASSIVES.hpRecovery.classOnly).toBe(true);
    for (const id of ['swiftness', 'might', 'haste', 'magnet'] as const) {
      expect(PASSIVES[id].classOnly).toBe(false);
    }
  });
  it('AC-1: class passive names and card texts', () => {
    expect(PASSIVES.swordMastery.name).toBe('Sword Mastery');
    expect(PASSIVES.swordMastery.effect).toBe('+8% melee damage');
    expect(PASSIVES.hpRecovery.name).toBe('Increase HP Recovery');
    expect(PASSIVES.hpRecovery.effect).toBe('+0.5 HP/s');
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
  it('Might becomes a damage bonus and Haste a negative cooldown bonus, for every skill; Sword Mastery a melee damage bonus', () => {
    const passives = modifiers({ ...ZERO, might: 3, haste: 2 });
    expect(passiveSkillModifiers(passives)).toEqual([
      { stat: 'damage', filter: {}, add: 0, bonus: passives.damageBonus },
      { stat: 'cooldownMs', filter: {}, add: 0, bonus: -passives.cooldownReduction },
      { stat: 'damage', filter: { family: 'melee' }, add: 0, bonus: passives.meleeDamageBonus },
      {
        stat: 'cooldownMs',
        filter: { family: 'melee' },
        add: 0,
        bonus: -passives.meleeCooldownReduction,
      },
      { stat: 'damage', filter: { family: 'spear' }, add: 0, bonus: passives.spearDamageBonus },
      { stat: 'range', filter: { family: 'spear' }, add: 0, bonus: passives.spearRangeBonus },
    ]);
  });
});

describe('class passives: melee bonus and HP regeneration (slice 17)', () => {
  const limits = { maxCooldownReduction: MAX_COOLDOWN_REDUCTION };

  it('AC-5: Sword Mastery gives +8% melee damage per level (L3 = 0.24, L5 = 0.40)', () => {
    expect(modifiers({ ...ZERO, swordMastery: 1 }).meleeDamageBonus).toBeCloseTo(0.08, 9);
    expect(modifiers({ ...ZERO, swordMastery: 3 }).meleeDamageBonus).toBeCloseTo(0.24, 9);
    expect(modifiers({ ...ZERO, swordMastery: 5 }).meleeDamageBonus).toBeCloseTo(0.4, 9);
  });

  it('AC-5: Increase HP Recovery gives +0.5 HP per second per level (L2 = 1, L5 = 2.5)', () => {
    expect(modifiers({ ...ZERO, hpRecovery: 1 }).hpRegenPerSecond).toBeCloseTo(0.5, 9);
    expect(modifiers({ ...ZERO, hpRecovery: 2 }).hpRegenPerSecond).toBeCloseTo(1, 9);
    expect(modifiers({ ...ZERO, hpRecovery: 5 }).hpRegenPerSecond).toBeCloseTo(2.5, 9);
  });

  it('AC-5: all levels 0 gives no melee bonus and no regeneration', () => {
    const m = modifiers(ZERO);
    expect(m.meleeDamageBonus).toBeCloseTo(0, 9);
    expect(m.hpRegenPerSecond).toBeCloseTo(0, 9);
  });

  it('AC-5: the class passives leave every shared modifier alone, and the shared ones leave them alone', () => {
    const classOnly = modifiers({ ...ZERO, swordMastery: 3, hpRecovery: 3 });
    expect(classOnly.moveSpeedMultiplier).toBeCloseTo(1, 9);
    expect(classOnly.damageBonus).toBeCloseTo(0, 9);
    expect(classOnly.cooldownReduction).toBeCloseTo(0, 9);
    expect(classOnly.pickupRadiusMultiplier).toBeCloseTo(1, 9);
    const shared = modifiers({ ...ZERO, might: 5, haste: 5, swiftness: 5, magnet: 5 });
    expect(shared.meleeDamageBonus).toBeCloseTo(0, 9);
    expect(shared.hpRegenPerSecond).toBeCloseTo(0, 9);
  });

  it('AC-5: class passive levels outside 0..5 throw RangeError', () => {
    for (const id of ['swordMastery', 'hpRecovery'] as const) {
      for (const bad of [-1, 6, 1.5, Number.NaN]) {
        expect(() => modifiers({ ...ZERO, [id]: bad })).toThrow(RangeError);
      }
    }
  });

  it('AC-5: the melee modifier matches Bash and Magnum Break but never Fire Bolt or Sight', () => {
    const melee = passiveSkillModifiers(modifiers({ ...ZERO, swordMastery: 3 }))[2]!;
    expect(matchesFilter(SKILLS.bash, melee.filter)).toBe(true);
    expect(matchesFilter(SKILLS.magnumBreak, melee.filter)).toBe(true);
    expect(matchesFilter(SKILLS.fireBolt, melee.filter)).toBe(false);
    expect(matchesFilter(SKILLS.sight, melee.filter)).toBe(false);
  });

  it('AC-5: Sword Mastery L3 gives Bash 24.8 and Magnum Break about 14.88; Fire Bolt is unchanged', () => {
    const modifierList = passiveSkillModifiers(modifiers({ ...ZERO, swordMastery: 3 }));
    expect(skillStats(SKILLS.bash, 1, modifierList, limits).damage).toBeCloseTo(24.8, 9);
    expect(skillStats(SKILLS.magnumBreak, 1, modifierList, limits).damage).toBeCloseTo(14.88, 9);
    expect(skillStats(SKILLS.fireBolt, 1, modifierList, limits)).toEqual(
      skillStats(SKILLS.fireBolt, 1, [], limits),
    );
  });

  it('AC-5: a melee skill with Sword Mastery at 0 keeps its stats exactly', () => {
    const modifierList = passiveSkillModifiers(modifiers(ZERO));
    expect(skillStats(SKILLS.bash, 1, modifierList, limits)).toEqual(
      skillStats(SKILLS.bash, 1, [], limits),
    );
  });

  it('AC-5: bonuses add: Sword Mastery L3, Might L2 and the fire bonus (+0.20) give Bash 20 x 1.64 = 32.8', () => {
    const modifierList = [
      ...passiveSkillModifiers(modifiers({ ...ZERO, swordMastery: 3, might: 2 })),
      { stat: 'damage' as const, filter: { damageType: 'physical' as const }, add: 0, bonus: 0.2 },
    ];
    expect(skillStats(SKILLS.bash, 1, modifierList, limits).damage).toBeCloseTo(32.8, 9);
  });
});
