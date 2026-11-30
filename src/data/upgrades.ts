import { PASSIVES, PASSIVE_MAX_LEVEL } from './passives';
import type { PassiveId } from '../progression/rules/passives';
import { WEAPONS, type WeaponId } from './weapons';

/** An upgrade offered on level-up: a weapon (level 1 = acquiring it) or a passive. */
export type UpgradeDef =
  | {
      readonly id: WeaponId;
      readonly kind: 'weapon';
      readonly name: string;
      readonly maxLevel: number;
    }
  | {
      readonly id: PassiveId;
      readonly kind: 'passive';
      readonly name: string;
      readonly maxLevel: number;
    };

function weaponEntry(id: WeaponId): UpgradeDef {
  const def = WEAPONS[id];
  return { id, kind: 'weapon', name: def.name, maxLevel: def.upgrades.length + 1 };
}

function passiveEntry(id: PassiveId): UpgradeDef {
  return { id, kind: 'passive', name: PASSIVES[id].name, maxLevel: PASSIVE_MAX_LEVEL };
}

/** The upgrade pool in catalog order (part of seeded determinism): bolt, orbit, pulse, swiftness, might, haste, magnet. */
export const UPGRADES: readonly UpgradeDef[] = [
  weaponEntry('bolt'),
  weaponEntry('orbit'),
  weaponEntry('pulse'),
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
