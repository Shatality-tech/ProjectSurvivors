import { PASSIVES, PASSIVE_MAX_LEVEL } from './passives';
import type { PassiveId } from '../progression/rules/passives';
import { SKILLS, type SkillId } from './skills';

/**
 * How many skills and passives a run may own besides the free ones: the starting skill's slot is
 * free (so is the evolution that takes it), evolutions stay in their base's slot. Same for every class.
 */
export const SLOT_CAPS = { active: 4, passive: 4 } as const;

/** An upgrade offered on level-up: a skill (level 1 = acquiring it) or a passive. */
export type UpgradeDef =
  | {
      readonly id: SkillId;
      readonly kind: 'skill';
      readonly name: string;
      readonly maxLevel: number;
    }
  | {
      readonly id: PassiveId;
      readonly kind: 'passive';
      readonly name: string;
      readonly maxLevel: number;
      /** Offered only to classes that list it (see `CharacterDef.classPassives`). */
      readonly classOnly: boolean;
    };

function skillEntry(id: SkillId): UpgradeDef {
  const def = SKILLS[id];
  return { id, kind: 'skill', name: def.name, maxLevel: def.upgrades.length + 1 };
}

function passiveEntry(id: PassiveId): UpgradeDef {
  const def = PASSIVES[id];
  return {
    id,
    kind: 'passive',
    name: def.name,
    maxLevel: PASSIVE_MAX_LEVEL,
    classOnly: def.classOnly,
  };
}

/**
 * The upgrade pool in catalog order (part of seeded determinism): bash, fireBolt, sight,
 * magnumBreak, provoke, endure, pierce, bowlingBash, brandishSpear, spearBoomerang,
 * counterAttack, swiftness, might, haste, magnet, swordMastery, hpRecovery, spearMastery,
 * pecoPecoRide, twoHandQuicken.
 */
export const UPGRADES: readonly UpgradeDef[] = [
  skillEntry('bash'),
  skillEntry('fireBolt'),
  skillEntry('sight'),
  skillEntry('magnumBreak'),
  skillEntry('provoke'),
  skillEntry('endure'),
  skillEntry('pierce'),
  skillEntry('bowlingBash'),
  skillEntry('brandishSpear'),
  skillEntry('spearBoomerang'),
  skillEntry('counterAttack'),
  passiveEntry('swiftness'),
  passiveEntry('might'),
  passiveEntry('haste'),
  passiveEntry('magnet'),
  passiveEntry('swordMastery'),
  passiveEntry('hpRecovery'),
  passiveEntry('spearMastery'),
  passiveEntry('pecoPecoRide'),
  passiveEntry('twoHandQuicken'),
];

/** The upgrade with this id, or undefined (own ids only). */
export function findUpgrade(id: string): UpgradeDef | undefined {
  return UPGRADES.find((upgrade) => upgrade.id === id);
}

/** True if `value` is a catalog id ('heal' is not one). */
export function isUpgradeId(value: string): boolean {
  return findUpgrade(value) !== undefined;
}

/**
 * Relative chance of a card being offered (docs/design-numbers.md section 17): an entry the player
 * already owns (level 1 or more, not maxed) weighs 130, a new one 100, so owned skills and passives
 * come up 30% more often and reach max level (and evolve) sooner (owner, 2026-12-01).
 */
export const OFFER_WEIGHTS = { owned: 130, fresh: 100 } as const;

/** The filler card offered when no upgrade is available. amount = HP restored. */
export const HEAL = { name: 'Heal', amount: 30 } as const;

/**
 * Level-up controls a run starts with (docs/design-numbers.md): rerolls redraw the 3 normal cards,
 * banishes remove one card's entry from the run's offers for good. They carry across level-ups.
 */
export const LEVEL_UP_CONTROLS = { rerolls: 3, banishes: 2 } as const;
