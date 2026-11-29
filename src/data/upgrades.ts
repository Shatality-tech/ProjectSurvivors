import type { UpgradeOption } from '../logic/upgradePicks';
import { WEAPONS, type WeaponId } from './weapons';

/** An upgrade offered on level-up. Phase 4: weapons only (passives join in Phase 5 as another kind). */
export interface UpgradeDef extends UpgradeOption {
  readonly id: WeaponId;
  readonly kind: 'weapon';
  readonly name: string;
  readonly maxLevel: number;
}

/** The upgrade pool: Bolt levels 2..5. */
export const UPGRADES: readonly UpgradeDef[] = [
  { id: 'bolt', kind: 'weapon', name: 'Bolt', maxLevel: WEAPONS.bolt.upgrades.length + 1 },
];

/** The filler card offered when no upgrade is available. amount = HP restored. */
export const HEAL = { name: 'Heal', amount: 30 } as const;
