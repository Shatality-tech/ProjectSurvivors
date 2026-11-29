/** Fire gate for a weapon. Times are run-clock milliseconds. */
export interface Cooldown {
  /** True if never fired or nowMs >= lastFire + cooldownMs. */
  isReady(nowMs: number): boolean;
  /** If ready: records nowMs as the last fire and returns true; else false. No catch-up bursts. */
  tryFire(nowMs: number): boolean;
  /** Forgets the last fire. */
  reset(): void;
}

/** Creates a gate with a cooldown of `cooldownMs`. RangeError unless finite and > 0. */
export function createCooldown(cooldownMs: number): Cooldown {
  if (!Number.isFinite(cooldownMs) || cooldownMs <= 0) {
    throw new RangeError(`Invalid cooldown: ${cooldownMs}`);
  }
  let hasFired = false;
  let lastFireMs = 0;
  const isReady = (nowMs: number): boolean => !hasFired || nowMs >= lastFireMs + cooldownMs;
  return {
    isReady,
    tryFire(nowMs: number): boolean {
      if (!isReady(nowMs)) return false;
      hasFired = true;
      lastFireMs = nowMs;
      return true;
    },
    reset(): void {
      hasFired = false;
      lastFireMs = 0;
    },
  };
}
