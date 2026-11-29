let pickupEnabled = true;

/** Game-state flag: gems move and get collected only while on. Currently only set by `__test.setPickup`. Survives restarts. */
export function setPickupEnabled(on: boolean): void {
  pickupEnabled = on;
}

/** True while gems may be attracted and collected. True by default. */
export function isPickupEnabled(): boolean {
  return pickupEnabled;
}
