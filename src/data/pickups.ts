import type { PickupKindName } from '../progression/rules/pickups';
import { TEXTURE_KEYS } from '../shared/textureKeys';

/** The floor pickups a kill or a chest can drop (the name the pure rules use). */
export type PickupKind = PickupKindName;

/** One pickup kind: the call-out name, its weight in the drop table and its temporary texture. */
export interface PickupDef {
  /** Shown as the call-out when collected. */
  readonly name: string;
  /** Share of the drop table (the weights sum to 100). */
  readonly weight: number;
  /** Generated texture key (a temporary look until phase 40). */
  readonly texture: string;
}

/**
 * Every pickup kind, in drop-table order (the order is part of seeded determinism). The drop
 * table is these weights, for kill drops and chests alike.
 */
export const PICKUPS: Readonly<Record<PickupKind, PickupDef>> = {
  redPotion: { name: 'Red Potion', weight: 50, texture: TEXTURE_KEYS.pickupRedPotion },
  awakeningPotion: {
    name: 'Awakening Potion',
    weight: 15,
    texture: TEXTURE_KEYS.pickupAwakeningPotion,
  },
  battleManual: { name: 'Battle Manual', weight: 15, texture: TEXTURE_KEYS.pickupBattleManual },
  gemVacuum: { name: 'Gem vacuum', weight: 12, texture: TEXTURE_KEYS.pickupGemVacuum },
  yggdrasilBerry: {
    name: 'Yggdrasil Berry',
    weight: 8,
    texture: TEXTURE_KEYS.pickupYggdrasilBerry,
  },
};

/** Pickup numbers (first guesses, balance comes with phase 45). Times are run-clock ms, distances px. */
export const PICKUP_TUNING = {
  /** Chance a regular kill drops a pickup. */
  killDropChance: 0.01,
  /** HP a Red Potion restores. */
  redPotionHeal: 30,
  /** How long an Awakening Potion lasts. */
  awakeningMs: 10000,
  /** Factor on the next cooldown of every active skill while Awakening lasts. */
  awakeningCooldownScale: 0.75,
  /** How long a Battle Manual lasts. */
  battleManualMs: 30000,
  /** Extra gem XP while a Battle Manual lasts (0.5 = x1.5). */
  battleManualXpBonus: 0.5,
  /** A pickup is collected within the player's radius plus this. */
  pickupRadius: 8,
  /** A chest opens within the player's radius plus this. */
  chestRadius: 14,
  /** The pickup a chest drops lies this far below the chest. */
  chestPickupOffsetY: 40,
  pickupPoolSize: 24,
  chestPoolSize: 4,
} as const;

/** The stage elite: the stage's brute with more HP and size, one per stage, spawned at this stage time. */
export const ELITE_TUNING = {
  atStageMs: 120000,
  /** Multiplier on the brute's HP. */
  hpFactor: 8,
  /** Sprite and hit-circle scale. */
  scale: 1.5,
  /** Gold tint (a status tint or hit flash shows over it). */
  tint: 0xffc83c,
} as const;
