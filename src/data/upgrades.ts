import { PASSIVES, PASSIVE_MAX_LEVEL } from './passives';
import type { PassiveId } from '../progression/rules/passives';
import { SKILLS, type SkillId } from './skills';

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
    };

function skillEntry(id: SkillId): UpgradeDef {
  const def = SKILLS[id];
  return { id, kind: 'skill', name: def.name, maxLevel: def.upgrades.length + 1 };
}

function passiveEntry(id: PassiveId): UpgradeDef {
  return { id, kind: 'passive', name: PASSIVES[id].name, maxLevel: PASSIVE_MAX_LEVEL };
}

/** The upgrade pool in catalog order (part of seeded determinism): bash, fireBolt, sight, magnumBreak, swiftness, might, haste, magnet. */
export const UPGRADES: readonly UpgradeDef[] = [
  skillEntry('bash'),
  skillEntry('fireBolt'),
  skillEntry('sight'),
  skillEntry('magnumBreak'),
  passiveEntry('swiftness'),
  passiveEntry('might'),
  passiveEntry('haste'),
  passiveEntry('magnet'),
];

/** The upgrade with this id, or undefined (own ids only). */
export function findUpgrade(id: string): UpgradeDef | undefined {
  return UPGRADES.find((upgrade) => upgrade.id === id);
}

/** True if `value` is a catalog id ('heal' is not one). */
export function isUpgradeId(value: string): boolean {
  return findUpgrade(value) !== undefined;
}

/** The filler card offered when no upgrade is available. amount = HP restored. */
export const HEAL = { name: 'Heal', amount: 30 } as const;
