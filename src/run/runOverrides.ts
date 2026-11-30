import type { WeaponId } from '../data/weapons';

/**
 * Run overrides: switches that tests (and the bench) flip through `window.__test`. Game code
 * reads them as plain state, so there is no `if (test)` branch anywhere. All of them keep their
 * value across scene restarts, for the whole page load.
 */

let invincible = false;

/** Game-state flag: the player takes no damage while on. Currently only set by the `__test.setInvincible` hook. Survives restarts. */
export function setInvincible(on: boolean): void {
  invincible = on;
}

/** True while the player ignores damage. False by default. */
export function isInvincible(): boolean {
  return invincible;
}

let spawningEnabled = true;

/** Game-state flag: the Spawner creates enemies only while on. Currently only set by `__test.setSpawning`. Survives restarts. */
export function setSpawningEnabled(on: boolean): void {
  spawningEnabled = on;
}

/** True while the Spawner may spawn. True by default. */
export function isSpawningEnabled(): boolean {
  return spawningEnabled;
}

let weaponsEnabled = true;
const weaponEnabledById: Record<WeaponId, boolean> = { bolt: true, orbit: true, pulse: true };

/** Game-state flag: weapons act only while on. Currently only set by `__test.setWeapons`. Survives restarts. */
export function setWeaponsEnabled(on: boolean): void {
  weaponsEnabled = on;
}

/** True while the global weapons flag is on. True by default. */
export function areWeaponsEnabled(): boolean {
  return weaponsEnabled;
}

/** Switches one weapon on or off (test hook). Survives restarts. */
export function setWeaponEnabled(id: WeaponId, on: boolean): void {
  weaponEnabledById[id] = on;
}

/** True if weapon `id`'s own flag is on, ignoring the global flag. Lets callers save and restore it. */
export function isWeaponFlagOn(id: WeaponId): boolean {
  return weaponEnabledById[id];
}

/** True if weapon `id` may act: the global flag AND its own flag. The only check any weapon uses. */
export function isWeaponEnabled(id: WeaponId): boolean {
  return weaponsEnabled && weaponEnabledById[id];
}

let pickupEnabled = true;

/** Game-state flag: gems move and get collected only while on. Currently only set by `__test.setPickup`. Survives restarts. */
export function setPickupEnabled(on: boolean): void {
  pickupEnabled = on;
}

/** True while gems may be attracted and collected. True by default. */
export function isPickupEnabled(): boolean {
  return pickupEnabled;
}

let pool: ReadonlySet<string> | null = null;

/**
 * Restricts which catalog entries level-ups may offer (test hook). null = the full catalog; an
 * empty list leaves only Heal cards. Applied at the next roll; survives restarts.
 */
export function setUpgradePool(ids: readonly string[] | null): void {
  pool = ids === null ? null : new Set(ids);
}

/** The allowed upgrade ids, or null for the full catalog. */
export function getUpgradePool(): ReadonlySet<string> | null {
  return pool;
}

export interface MoveVector {
  x: number;
  y: number;
}

const override: MoveVector = { x: 0, y: 0 };

/** Throws TypeError if x or y is not finite; state unchanged then. (0,0) clears. */
export function setMoveOverride(x: number, y: number): void {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new TypeError(`Invalid move vector: ${x}, ${y}`);
  }
  override.x = x;
  override.y = y;
}

/** Live module-level object (no allocation). */
export function getMoveOverride(): Readonly<MoveVector> {
  return override;
}
