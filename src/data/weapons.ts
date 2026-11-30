import type { UpgradeLabels, WeaponStats, WeaponUpgrade } from '../weapons/rules/weaponStats';

/** Identifier of a weapon; also the key in `WEAPONS`. */
export type WeaponId = 'bolt' | 'orbit' | 'pulse';

/** How a weapon attacks: flying projectiles, blades circling the player, or an area pulse. */
export type WeaponKind = 'projectile' | 'orbit' | 'pulse';

/**
 * A weapon type (docs/design-numbers.md section 7). Stat meaning per kind: range = Bolt travel /
 * Orbit radius / Pulse radius; cooldownMs = fire interval (Bolt, Pulse) / per-blade re-hit interval
 * (Orbit); speed = px/s (Bolt) / degrees per second (Orbit) / unused (Pulse); count = bolts / blades
 * / unused; pierce is unused outside Bolt.
 */
export interface WeaponDef {
  readonly id: WeaponId;
  readonly kind: WeaponKind;
  readonly name: string;
  /** Card text when offered as a new weapon. */
  readonly description: string;
  readonly color: number;
  /** projectile: body radius px; orbit: blade radius px; pulse: ring texture radius px (scaled to the pulse radius). */
  readonly radius: number;
  /** Nouns for upgrade card text. */
  readonly labels: UpgradeLabels;
  /** Level 1 stats. */
  readonly base: WeaponStats;
  /** What levels 2..5 add, in order. */
  readonly upgrades: readonly WeaponUpgrade[];
}

/** All weapons. */
export const WEAPONS: Readonly<Record<WeaponId, WeaponDef>> = {
  bolt: {
    id: 'bolt',
    kind: 'projectile',
    name: 'Fireball',
    description: 'Fires at the nearest enemy, 10 damage',
    color: 0xff8a2a,
    radius: 4,
    labels: { count: 'fireball', range: 'range', speed: 'speed' },
    base: { damage: 10, cooldownMs: 800, count: 1, pierce: 1, speed: 400, range: 400 },
    upgrades: [
      { countAdd: 1 },
      { damageAdd: 5 },
      { cooldownPercent: -20 },
      { countAdd: 1, pierceAdd: 1 },
    ],
  },
  orbit: {
    id: 'orbit',
    kind: 'orbit',
    name: 'Orbit',
    description: '1 blade circles you, 8 damage',
    color: 0xe0e6f0,
    radius: 8,
    labels: { count: 'blade', range: 'radius', speed: 'turn speed' },
    base: { damage: 8, cooldownMs: 500, count: 1, pierce: 0, speed: 180, range: 70 },
    upgrades: [
      { countAdd: 1 },
      { damageAdd: 4 },
      { countAdd: 1 },
      { rangeAdd: 20, speedPercent: 25 },
    ],
  },
  pulse: {
    id: 'pulse',
    kind: 'pulse',
    name: 'Pulse',
    description: 'Hits every enemy within 90 px, 12 damage every 2 s',
    color: 0xff9f43,
    radius: 64,
    labels: { count: 'pulse', range: 'radius', speed: 'speed' },
    base: { damage: 12, cooldownMs: 2000, count: 1, pierce: 0, speed: 0, range: 90 },
    upgrades: [
      { rangeAdd: 15 },
      { damageAdd: 6 },
      { cooldownPercent: -20 },
      { rangeAdd: 15, damageAdd: 6 },
    ],
  },
};

/** True if `value` is a weapon id (own keys only, so 'toString' is rejected). */
export function isWeaponId(value: string): value is WeaponId {
  return Object.prototype.hasOwnProperty.call(WEAPONS, value);
}

/** Orbit blade pool size; at least Orbit's blade count at level 5. */
export const MAX_ORBIT_BLADES = 3;

/** How long the Pulse ring stays visible, in run-clock ms. */
export const PULSE_RING_MS = 250;

/** Upper bounds on a weapon's pierce and projectiles per shot (sizes the hit list and exclusion list). */
export const MAX_PIERCE = 8;
export const MAX_PROJECTILE_COUNT = 8;

/** The Wizard's starting weapon, at level 1 (design-numbers section 1); see `characters.ts`. */
export const STARTING_WEAPON: WeaponId = 'bolt';
