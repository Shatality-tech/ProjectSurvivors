let weaponsEnabled = true;

/** Game-state flag: weapons auto-fire only while on. Currently only set by `__test.setWeapons`. Survives restarts. */
export function setWeaponsEnabled(on: boolean): void {
  weaponsEnabled = on;
}

/** True while weapons may auto-fire. True by default. */
export function areWeaponsEnabled(): boolean {
  return weaponsEnabled;
}
