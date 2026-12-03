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
import { CHARACTERS } from '../../../src/data/characters';
import { MAX_COOLDOWN_REDUCTION, SKILLS } from '../../../src/data/skills';
import { matchesFilter, skillStats } from '../../../src/skills/rules/skillStats';

// Slice 19b AC-3: Spear Mastery and Peco Peco Ride.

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
const limits = { maxCooldownReduction: MAX_COOLDOWN_REDUCTION };
const statsWith = (id: 'pierce' | 'clashingSpiral' | 'bash', levels: PassiveLevels) =>
  skillStats(SKILLS[id], 1, passiveSkillModifiers(modifiers(levels)), limits);

describe('AC-3: spear passive data', () => {
  it('AC-3: both are appended to PASSIVE_IDS and are class passives of the Knight only', () => {
    expect([...PASSIVE_IDS].slice(-3, -1)).toEqual(['spearMastery', 'pecoPecoRide']);
    expect(PASSIVES.spearMastery.classOnly).toBe(true);
    expect(PASSIVES.pecoPecoRide.classOnly).toBe(true);
    expect(CHARACTERS.wizard.classPassives).not.toContain('spearMastery');
    expect(CHARACTERS.knight.classPassives).toContain('spearMastery');
    expect(CHARACTERS.knight.classPassives).toContain('pecoPecoRide');
  });

  it('AC-3: per level: Spear Mastery 8, Peco Peco Ride 5 (speed), range 6 per level; max level 5', () => {
    expect(PASSIVE_PER_LEVEL.spearMastery).toBe(8);
    expect(PASSIVE_PER_LEVEL.pecoPecoRide).toBe(5);
    expect(PECO_SPEAR_RANGE_PER_LEVEL).toBe(6);
    expect(PASSIVE_MAX_LEVEL).toBe(5);
    for (const id of ['spearMastery', 'pecoPecoRide'] as const) {
      expect(PASSIVES[id].id).toBe(id);
      expect(PASSIVES[id].perLevel).toBe(PASSIVE_PER_LEVEL[id]);
    }
  });

  it('AC-3: card texts', () => {
    expect(PASSIVES.spearMastery.name).toBe('Spear Mastery');
    expect(PASSIVES.spearMastery.effect).toBe('+8% spear damage');
    expect(PASSIVES.pecoPecoRide.name).toBe('Peco Peco Ride');
    expect(PASSIVES.pecoPecoRide.effect).toBe('+5% speed, +6% spear range');
  });
});

describe('AC-3: statModifiers', () => {
  it('AC-3: all zero gives no spear bonus and neutral speed', () => {
    const m = modifiers(ZERO);
    expect(m.spearDamageBonus).toBeCloseTo(0, 9);
    expect(m.spearRangeBonus).toBeCloseTo(0, 9);
    expect(m.moveSpeedMultiplier).toBeCloseTo(1, 9);
  });

  it('AC-3: Spear Mastery gives +8% per level (L5 = 0.40) and nothing else', () => {
    expect(modifiers({ ...ZERO, spearMastery: 1 }).spearDamageBonus).toBeCloseTo(0.08, 9);
    const m = modifiers({ ...ZERO, spearMastery: 5 });
    expect(m.spearDamageBonus).toBeCloseTo(0.4, 9);
    expect(m.spearRangeBonus).toBeCloseTo(0, 9);
    expect(m.moveSpeedMultiplier).toBeCloseTo(1, 9);
    expect(m.meleeDamageBonus).toBeCloseTo(0, 9);
  });

  it('AC-3: Peco Peco Ride gives +5% move speed and +6% spear range per level (L5 = x1.25, 0.30)', () => {
    const m = modifiers({ ...ZERO, pecoPecoRide: 5 });
    expect(m.moveSpeedMultiplier).toBeCloseTo(1.25, 9);
    expect(m.spearRangeBonus).toBeCloseTo(0.3, 9);
    expect(m.spearDamageBonus).toBeCloseTo(0, 9);
  });

  it('AC-3: Peco Peco Ride L5 moves the Knight 150 to 187.5 px/s', () => {
    const m = modifiers({ ...ZERO, pecoPecoRide: 5 });
    expect(CHARACTERS.knight.stats.speed).toBe(150);
    expect(CHARACTERS.knight.stats.speed * m.moveSpeedMultiplier).toBeCloseTo(187.5, 6);
  });

  it('AC-3: move speed bonuses add with Swiftness (Swiftness L5 + Peco L5 = x1.65, not x1.75)', () => {
    const m = modifiers({ ...ZERO, swiftness: 5, pecoPecoRide: 5 });
    expect(m.moveSpeedMultiplier).toBeCloseTo(1 + 0.4 + 0.25, 9);
  });

  it('AC-3: levels outside 0..5 or non-integer throw RangeError', () => {
    for (const id of ['spearMastery', 'pecoPecoRide'] as const) {
      for (const bad of [-1, 6, 1.5, Number.NaN]) {
        expect(() => modifiers({ ...ZERO, [id]: bad })).toThrow(RangeError);
      }
    }
  });
});

describe('AC-3: effect on skills (spear tag filter)', () => {
  it('AC-3: Spear Mastery L5 gives Pierce L1 9.8 damage (7 x 1.4) and Clashing Spiral 25.2', () => {
    expect(statsWith('pierce', { ...ZERO, spearMastery: 5 }).damage).toBeCloseTo(9.8, 9);
    expect(statsWith('clashingSpiral', { ...ZERO, spearMastery: 5 }).damage).toBeCloseTo(25.2, 9);
  });

  it('AC-3: Spear Mastery leaves Bash unchanged', () => {
    expect(statsWith('bash', { ...ZERO, spearMastery: 5 })).toEqual(statsWith('bash', ZERO));
  });

  it('AC-3: Peco Peco Ride L5: Pierce length 160 to 208, Clashing Spiral reach 150 to 195, Bash reach unchanged', () => {
    const levels = { ...ZERO, pecoPecoRide: 5 };
    expect(statsWith('pierce', levels).range).toBeCloseTo(208, 9);
    expect(statsWith('clashingSpiral', levels).range).toBeCloseTo(195, 9);
    expect(statsWith('bash', levels).range).toBe(110);
  });

  it('AC-3: Peco Peco Ride does not change spear damage, cooldown or width', () => {
    const levels = { ...ZERO, pecoPecoRide: 5 };
    const stats = statsWith('pierce', levels);
    expect(stats.damage).toBe(7);
    expect(stats.cooldownMs).toBe(1200);
    expect(stats.area).toBe(30);
  });

  it('AC-3: the spear modifiers match Pierce and Clashing Spiral but never Bash, Magnum Break or Fire Bolt', () => {
    const list = passiveSkillModifiers(modifiers({ ...ZERO, spearMastery: 3, pecoPecoRide: 3 }));
    const spearDamage = list.find(
      (modifier) => modifier.stat === 'damage' && modifier.filter.family === 'spear',
    );
    const spearRange = list.find(
      (modifier) => modifier.stat === 'range' && modifier.filter.family === 'spear',
    );
    expect(spearDamage).toBeDefined();
    expect(spearRange).toBeDefined();
    for (const modifier of [spearDamage!, spearRange!]) {
      expect(matchesFilter(SKILLS.clashingSpiral, modifier.filter)).toBe(true);
      expect(matchesFilter(SKILLS.pierce, modifier.filter)).toBe(true);
      expect(matchesFilter(SKILLS.bash, modifier.filter)).toBe(false);
      expect(matchesFilter(SKILLS.magnumBreak, modifier.filter)).toBe(false);
      expect(matchesFilter(SKILLS.fireBolt, modifier.filter)).toBe(false);
    }
    expect(spearDamage!.bonus).toBeCloseTo(0.24, 9);
    expect(spearRange!.bonus).toBeCloseTo(0.18, 9);
  });

  it('AC-3: bonuses add with the other modifiers: Spear Mastery L5 + Might L2 give Pierce 7 x 1.6 = 11.2', () => {
    expect(statsWith('pierce', { ...ZERO, spearMastery: 5, might: 2 }).damage).toBeCloseTo(11.2, 9);
  });

  it('AC-3: Sword Mastery does not boost a spear skill (no melee family) and Spear Mastery does not boost Sonic Wave', () => {
    expect(statsWith('pierce', { ...ZERO, swordMastery: 5 }).damage).toBe(7);
    const waveWith = skillStats(
      SKILLS.sonicWave,
      1,
      passiveSkillModifiers(modifiers({ ...ZERO, spearMastery: 5 })),
      limits,
    );
    expect(waveWith.damage).toBe(40);
  });

  it('AC-3: Sonic Wave with Sword Mastery L5 deals 56 (melee)', () => {
    const wave = skillStats(
      SKILLS.sonicWave,
      1,
      passiveSkillModifiers(modifiers({ ...ZERO, swordMastery: 5 })),
      limits,
    );
    expect(wave.damage).toBeCloseTo(56, 9);
  });
});
