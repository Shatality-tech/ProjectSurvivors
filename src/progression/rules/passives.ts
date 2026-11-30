import type { StatModifier } from '../../skills/rules/skillStats';

/** Identifier of a passive; also the key in `PASSIVES` (data). */
export type PassiveId = 'swiftness' | 'might' | 'haste' | 'magnet';

/** Passives in catalog order. */
export const PASSIVE_IDS: readonly PassiveId[] = ['swiftness', 'might', 'haste', 'magnet'];

/** One number per passive (a level, or a percent per level). */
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
}

/**
 * Turns passive levels into modifiers; each level adds `percentPerLevel` percent, additively.
 * RangeError unless every level is an integer in [0, maxLevel]. Allocates (pick time only).
 */
export function statModifiers(
  levels: PassiveLevels,
  percentPerLevel: PassiveLevels,
  maxLevel: number,
): StatModifiers {
  for (const id of PASSIVE_IDS) {
    const level = levels[id];
    if (!Number.isInteger(level) || level < 0 || level > maxLevel) {
      throw new RangeError(`Invalid ${id} level: ${level}`);
    }
  }
  const fraction = (id: PassiveId): number => (percentPerLevel[id] * levels[id]) / 100;
  return {
    moveSpeedMultiplier: 1 + fraction('swiftness'),
    damageBonus: fraction('might'),
    cooldownReduction: fraction('haste'),
    pickupRadiusMultiplier: 1 + fraction('magnet'),
  };
}

/**
 * The passives' effect on skills as stat modifiers for the skill pipeline: Might = damage bonus,
 * Haste = cooldown bonus (negative), both for every skill. Allocates (pick time only).
 */
export function passiveSkillModifiers(modifiers: StatModifiers): StatModifier[] {
  return [
    { stat: 'damage', filter: {}, add: 0, bonus: modifiers.damageBonus },
    { stat: 'cooldownMs', filter: {}, add: 0, bonus: -modifiers.cooldownReduction },
  ];
}
