import type { PassiveId, PassiveLevels } from '../progression/rules/passives';

/** A passive upgrade (docs/design-numbers.md section 7). Each level adds `percentPerLevel` percent. */
export interface PassiveDef {
  readonly id: PassiveId;
  readonly name: string;
  readonly percentPerLevel: number;
  /** Card text for one level. */
  readonly effect: string;
}

/** All passives. */
export const PASSIVES: Readonly<Record<PassiveId, PassiveDef>> = {
  swiftness: { id: 'swiftness', name: 'Swiftness', percentPerLevel: 8, effect: '+8% move speed' },
  might: { id: 'might', name: 'Might', percentPerLevel: 10, effect: '+10% damage' },
  haste: { id: 'haste', name: 'Haste', percentPerLevel: 8, effect: '-8% cooldowns' },
  magnet: { id: 'magnet', name: 'Magnet', percentPerLevel: 30, effect: '+30% pickup radius' },
};

/** Highest level of every passive. */
export const PASSIVE_MAX_LEVEL = 5;

/** Percent per level of every passive, for `statModifiers`. */
export const PASSIVE_PERCENTS: PassiveLevels = {
  swiftness: PASSIVES.swiftness.percentPerLevel,
  might: PASSIVES.might.percentPerLevel,
  haste: PASSIVES.haste.percentPerLevel,
  magnet: PASSIVES.magnet.percentPerLevel,
};
