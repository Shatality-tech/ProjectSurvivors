import type { PassiveId, PassiveLevels } from '../progression/rules/passives';

/**
 * A passive upgrade (docs/design-numbers.md section 7). Each level adds `perLevel`: a percent for
 * swiftness, might, haste, magnet and swordMastery, HP per second for hpRecovery.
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
};
