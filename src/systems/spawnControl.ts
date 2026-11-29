let spawningEnabled = true;

/** Game-state flag: the Spawner creates enemies only while on. Currently only set by `__test.setSpawning`. Survives restarts. */
export function setSpawningEnabled(on: boolean): void {
  spawningEnabled = on;
}

/** True while the Spawner may spawn. True by default. */
export function isSpawningEnabled(): boolean {
  return spawningEnabled;
}
