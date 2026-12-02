import type { PassiveId, PassiveLevels } from '../progression/rules/passives';

/**
 * A passive upgrade (docs/design-numbers.md section 7). Each level adds `perLevel`: a percent for
 * swiftness, might, haste, magnet, swordMastery, spearMastery, twoHandQuicken and pecoPecoRide (its speed), HP per second for hpRecovery.
 */
export interface PassiveDef {
  readonly id: PassiveId;
  readonly name: string;
  readonly perLevel: number;
  /** Card text for one level. */
  readonly effect: string;
  /** True for a class passive: offered only to the classes that list it in `classPassives`. */
  readonly classOnly: boolean;
}

/** All passives. */
export const PASSIVES: Readonly<Record<PassiveId, PassiveDef>> = {
  swiftness: {
    id: 'swiftness',
    name: 'Swiftness',
    perLevel: 8,
    effect: '+8% move speed',
    classOnly: false,
  },
  might: { id: 'might', name: 'Might', perLevel: 10, effect: '+10% damage', classOnly: false },
  haste: { id: 'haste', name: 'Haste', perLevel: 8, effect: '-8% cooldowns', classOnly: false },
  magnet: {
    id: 'magnet',
    name: 'Magnet',
    perLevel: 30,
    effect: '+30% pickup radius',
    classOnly: false,
  },
  swordMastery: {
    id: 'swordMastery',
    name: 'Sword Mastery',
    perLevel: 8,
    effect: '+8% melee damage',
    classOnly: true,
  },
  hpRecovery: {
    id: 'hpRecovery',
    name: 'Increase HP Recovery',
    perLevel: 0.5,
    effect: '+0.5 HP/s',
    classOnly: true,
  },
  spearMastery: {
    id: 'spearMastery',
    name: 'Spear Mastery',
    perLevel: 8,
    effect: '+8% spear damage',
    classOnly: true,
  },
  pecoPecoRide: {
    id: 'pecoPecoRide',
    name: 'Peco Peco Ride',
    perLevel: 5,
    effect: '+5% speed, +6% spear range',
    classOnly: true,
  },
  twoHandQuicken: {
    id: 'twoHandQuicken',
    name: 'Two-Hand Quicken',
    perLevel: 5,
    effect: '-5% melee cooldowns',
    classOnly: true,
  },
};

/** Highest level of every passive. */
export const PASSIVE_MAX_LEVEL = 5;

/** `perLevel` of every passive, for `statModifiers`. */
export const PASSIVE_PER_LEVEL: PassiveLevels = {
  swiftness: PASSIVES.swiftness.perLevel,
  might: PASSIVES.might.perLevel,
  haste: PASSIVES.haste.perLevel,
  magnet: PASSIVES.magnet.perLevel,
  swordMastery: PASSIVES.swordMastery.perLevel,
  hpRecovery: PASSIVES.hpRecovery.perLevel,
  spearMastery: PASSIVES.spearMastery.perLevel,
  pecoPecoRide: PASSIVES.pecoPecoRide.perLevel,
  twoHandQuicken: PASSIVES.twoHandQuicken.perLevel,
};

/** Percent of spear skill range each Peco Peco Ride level adds (its speed share is the passive's `perLevel`). */
export const PECO_SPEAR_RANGE_PER_LEVEL = 6;
