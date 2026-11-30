import type { WeaponId } from '../data/weapons';
import type { Vec2 } from '../shared/vec2';

/**
 * Run overrides: switches that tests (and the bench) flip through `window.__test`. Game code
 * reads them as plain state, so there is no `if (test)` branch anywhere. Every switch keeps its
 * value across scene restarts, for the whole page load.
 */

let invincible = false;
let spawningEnabled = true;
let weaponsEnabled = true;
const weaponEnabledById: Record<WeaponId, boolean> = { bolt: true, orbit: true, pulse: true };
let pickupEnabled = true;
let upgradePool: ReadonlySet<string> | null = null;
const moveOverride: Vec2 = { x: 0, y: 0 };

/** While on, the player takes no damage. Off by default. */
export function setInvincible(on: boolean): void {
  invincible = on;
}

export function isInvincible(): boolean {
  return invincible;
}

/** While off, the Spawner creates no regular enemies (the boss still comes). On by default. */
export function setSpawningEnabled(on: boolean): void {
  spawningEnabled = on;
}

export function isSpawningEnabled(): boolean {
  return spawningEnabled;
}

/** The global weapons switch. On by default. */
export function setWeaponsEnabled(on: boolean): void {
  weaponsEnabled = on;
}

export function areWeaponsEnabled(): boolean {
  return weaponsEnabled;
}

/** One weapon's own switch. On by default. */
export function setWeaponEnabled(id: WeaponId, on: boolean): void {
  weaponEnabledById[id] = on;
}

/** Weapon `id`'s own switch, ignoring the global one (lets the bench save and restore it). */
export function isWeaponFlagOn(id: WeaponId): boolean {
  return weaponEnabledById[id];
}

/** True if weapon `id` may act: the global switch AND its own. The only check weapons use. */
export function isWeaponEnabled(id: WeaponId): boolean {
  return weaponsEnabled && weaponEnabledById[id];
}

/** While off, gems neither fly to the player nor get collected. On by default. */
export function setPickupEnabled(on: boolean): void {
  pickupEnabled = on;
}

export function isPickupEnabled(): boolean {
  return pickupEnabled;
}

/**
 * Restricts which catalog entries level-ups may offer, from the next roll. null = the full
 * catalog; an empty list leaves only Heal cards.
 */
export function setUpgradePool(ids: readonly string[] | null): void {
  upgradePool = ids === null ? null : new Set(ids);
}

/** The allowed upgrade ids, or null for the full catalog. */
export function getUpgradePool(): ReadonlySet<string> | null {
  return upgradePool;
}

/** Overrides keyboard movement with direction (x, y); (0, 0) clears it. TypeError unless finite. */
export function setMoveOverride(x: number, y: number): void {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new TypeError(`Invalid move vector: ${x}, ${y}`);
  }
  moveOverride.x = x;
  moveOverride.y = y;
}

/** The live override vector (no allocation). */
export function getMoveOverride(): Readonly<Vec2> {
  return moveOverride;
}
