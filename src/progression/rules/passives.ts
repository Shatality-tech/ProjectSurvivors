import type { StatModifier } from '../../skills/rules/skillStats';

/** Identifier of a passive; also the key in `PASSIVES` (data). */
export type PassiveId = 'swiftness' | 'might' | 'haste' | 'magnet' | 'swordMastery' | 'hpRecovery';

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
  /** HP restored per second of run-clock time (Increase HP Recovery). */
  readonly hpRegenPerSecond: number;
}

/**
 * Turns passive levels into modifiers. `perLevel` is a percent for every passive except
 * `hpRecovery`, where it is HP per second; levels add up linearly. RangeError unless every level
 * is an integer in [0, maxLevel]. Allocates (pick time only).
 */
export function statModifiers(
  levels: PassiveLevels,
  perLevel: PassiveLevels,
  maxLevel: number,
): StatModifiers {
  for (const id of PASSIVE_IDS) {
    const level = levels[id];
    if (!Number.isInteger(level) || level < 0 || level > maxLevel) {
      throw new RangeError(`Invalid ${id} level: ${level}`);
    }
  }
  const fraction = (id: PassiveId): number => (perLevel[id] * levels[id]) / 100;
  return {
    moveSpeedMultiplier: 1 + fraction('swiftness'),
    damageBonus: fraction('might'),
    cooldownReduction: fraction('haste'),
    pickupRadiusMultiplier: 1 + fraction('magnet'),
    meleeDamageBonus: fraction('swordMastery'),
    hpRegenPerSecond: perLevel.hpRecovery * levels.hpRecovery,
  };
}

/**
 * The passives' effect on skills as stat modifiers for the skill pipeline: Might = damage bonus
 * and Haste = cooldown bonus (negative), both for every skill; Sword Mastery = damage bonus for
 * `melee` skills (a skill without the family never matches it). Allocates (pick time only).
 */
export function passiveSkillModifiers(modifiers: StatModifiers): StatModifier[] {
  return [
    { stat: 'damage', filter: {}, add: 0, bonus: modifiers.damageBonus },
    { stat: 'cooldownMs', filter: {}, add: 0, bonus: -modifiers.cooldownReduction },
    { stat: 'damage', filter: { family: 'melee' }, add: 0, bonus: modifiers.meleeDamageBonus },
  ];
}
