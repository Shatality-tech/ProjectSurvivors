import type { StatModifier } from '../../skills/rules/skillStats';

/** Identifier of a passive; also the key in `PASSIVES` (data). */
export type PassiveId =
  | 'swiftness'
  | 'might'
  | 'haste'
  | 'magnet'
  | 'swordMastery'
  | 'hpRecovery'
  | 'spearMastery'
  | 'pecoPecoRide'
  | 'twoHandQuicken';

/**
 * Passives in catalog order: the shared ones every class can be offered, then the class passives
 * (offered only to the classes that list them).
 */
export const PASSIVE_IDS: readonly PassiveId[] = [
  'swiftness',
  'might',
  'haste',
  'magnet',
  'swordMastery',
  'hpRecovery',
  'spearMastery',
  'pecoPecoRide',
  'twoHandQuicken',
];

/** One number per passive (a level, or the effect per level). */
export type PassiveLevels = Readonly<Record<PassiveId, number>>;

/** Combined effect of all passives on the run. */
export interface StatModifiers {
  /** Multiplies the player's move speed: 1 + swiftness% * level / 100. */
  readonly moveSpeedMultiplier: number;
  /** Extra damage fraction (0.5 = +50%); input to `scaledDamage`. */
  readonly damageBonus: number;
  /** Cooldown reduction fraction (0.4 = 40% shorter); input to `scaledCooldown`. */
  readonly cooldownReduction: number;
  /** Multiplies the gem pickup radius: 1 + magnet% * level / 100. */
  readonly pickupRadiusMultiplier: number;
  /** Extra damage fraction for skills with the `melee` family (Sword Mastery). */
  readonly meleeDamageBonus: number;
  /** Extra damage fraction for skills with the `spear` family (Spear Mastery). */
  readonly spearDamageBonus: number;
  /** Extra range fraction for skills with the `spear` family (Peco Peco Ride). */
  readonly spearRangeBonus: number;
  /** Cooldown reduction fraction for skills with the `melee` family (Two-Hand Quicken). */
  readonly meleeCooldownReduction: number;
  /** HP restored per second of run-clock time (Increase HP Recovery). */
  readonly hpRegenPerSecond: number;
}

/**
 * Turns passive levels into modifiers. `perLevel` is a percent for every passive except
 * `hpRecovery`, where it is HP per second; levels add up linearly. `spearRangePerLevel` is the
 * percent of spear range each Peco Peco Ride level adds. RangeError unless every level
 * is an integer in [0, maxLevel]. Allocates (pick time only).
 */
export function statModifiers(
  levels: PassiveLevels,
  perLevel: PassiveLevels,
  maxLevel: number,
  spearRangePerLevel: number,
): StatModifiers {
  for (const id of PASSIVE_IDS) {
    const level = levels[id];
    if (!Number.isInteger(level) || level < 0 || level > maxLevel) {
      throw new RangeError(`Invalid ${id} level: ${level}`);
    }
  }
  const fraction = (id: PassiveId): number => (perLevel[id] * levels[id]) / 100;
  return {
    moveSpeedMultiplier: 1 + fraction('swiftness') + fraction('pecoPecoRide'),
    damageBonus: fraction('might'),
    cooldownReduction: fraction('haste'),
    pickupRadiusMultiplier: 1 + fraction('magnet'),
    meleeDamageBonus: fraction('swordMastery'),
    spearDamageBonus: fraction('spearMastery'),
    spearRangeBonus: (spearRangePerLevel * levels.pecoPecoRide) / 100,
    meleeCooldownReduction: fraction('twoHandQuicken'),
    hpRegenPerSecond: perLevel.hpRecovery * levels.hpRecovery,
  };
}

/**
 * The passives' effect on skills as stat modifiers for the skill pipeline: Might = damage bonus
 * and Haste = cooldown bonus (negative), both for every skill; Sword Mastery = damage bonus for
 * `melee` skills, Two-Hand Quicken = cooldown bonus (negative) for `melee` skills, Spear Mastery =
 * damage bonus and Peco Peco Ride = range bonus for `spear` skills (a skill without the family
 * never matches). The pipeline adds the cooldown bonuses and caps the total. Allocates (pick time only).
 */
export function passiveSkillModifiers(modifiers: StatModifiers): StatModifier[] {
  return [
    { stat: 'damage', filter: {}, add: 0, bonus: modifiers.damageBonus },
    { stat: 'cooldownMs', filter: {}, add: 0, bonus: -modifiers.cooldownReduction },
    { stat: 'damage', filter: { family: 'melee' }, add: 0, bonus: modifiers.meleeDamageBonus },
    {
      stat: 'cooldownMs',
      filter: { family: 'melee' },
      add: 0,
      bonus: -modifiers.meleeCooldownReduction,
    },
    { stat: 'damage', filter: { family: 'spear' }, add: 0, bonus: modifiers.spearDamageBonus },
    { stat: 'range', filter: { family: 'spear' }, add: 0, bonus: modifiers.spearRangeBonus },
  ];
}

/**
 * The levels a passive evolution makes count: each id takes the larger of its real level and its
 * kept level (an evolved base reads 0 but keeps its Lv 5 effect). Returns a new object; allocates
 * (pick time only).
 */
export function withKeptLevels(
  levels: PassiveLevels,
  kept: Readonly<Partial<Record<PassiveId, number>>>,
): PassiveLevels {
  const effective = { ...levels };
  for (const id of PASSIVE_IDS) {
    effective[id] = Math.max(levels[id], kept[id] ?? 0);
  }
  return effective;
}
