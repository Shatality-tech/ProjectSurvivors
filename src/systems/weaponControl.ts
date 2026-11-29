import type { WeaponId } from '../data/weapons';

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
