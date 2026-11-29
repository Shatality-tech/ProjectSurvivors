import type { WeaponStats, WeaponUpgrade } from '../logic/weaponStats';

/** Identifier of a weapon; also the key in `WEAPONS`. */
export type WeaponId = 'bolt';

/** A weapon type (docs/design-numbers.md section 7). radius = projectile body radius px; color = projectile fill. */
export interface WeaponDef {
  readonly id: WeaponId;
  readonly color: number;
  readonly radius: number;
  /** Level 1 stats. */
  readonly base: WeaponStats;
  /** What levels 2..5 add, in order. */
  readonly upgrades: readonly WeaponUpgrade[];
}

/** All weapons. Only Bolt exists until Phase 5. */
export const WEAPONS: Readonly<Record<WeaponId, WeaponDef>> = {
  bolt: {
    id: 'bolt',
    color: 0x5ad1ff,
    radius: 4,
    base: { damage: 10, cooldownMs: 800, count: 1, pierce: 1, speed: 400, range: 400 },
    upgrades: [
      { countAdd: 1 },
      { damageAdd: 5 },
      { cooldownPercent: -20 },
      { countAdd: 1, pierceAdd: 1 },
    ],
  },
};

/** Upper bounds on a weapon's pierce and projectiles per shot (sizes the hit list and exclusion list). */
export const MAX_PIERCE = 8;
export const MAX_PROJECTILE_COUNT = 8;

/** Weapon every run starts with, at level 1 (design-numbers section 1). */
export const STARTING_WEAPON: WeaponId = 'bolt';
