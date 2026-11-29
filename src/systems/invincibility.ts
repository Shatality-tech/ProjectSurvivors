let invincible = false;

/** Game-state flag: the player takes no damage while on. Currently only set by the `__test.setInvincible` hook. Survives restarts. */
export function setInvincible(on: boolean): void {
  invincible = on;
}

/** True while the player ignores damage. False by default. */
export function isInvincible(): boolean {
  return invincible;
}
