/** Fire gate for a skill. Times are run-clock milliseconds. */
export interface Cooldown {
  /** True if never fired or nowMs >= lastFire + cooldownMs. */
  isReady(nowMs: number): boolean;
  /** If ready: records nowMs as the last fire and returns true; else false. No catch-up bursts. */
  tryFire(nowMs: number): boolean;
  /** Changes the cooldown length, keeping the last fire time. RangeError unless finite and > 0. */
  setDuration(cooldownMs: number): void;
  /** Run-clock ms the gate is ready again: last fire + duration, or 0 if it never fired. */
  readyAtMs(): number;
  /** Forgets the last fire. */
  reset(): void;
}

function checkDuration(cooldownMs: number): void {
  if (!Number.isFinite(cooldownMs) || cooldownMs <= 0) {
    throw new RangeError(`Invalid cooldown: ${cooldownMs}`);
  }
}

/** Creates a gate with a cooldown of `cooldownMs`. RangeError unless finite and > 0. */
export function createCooldown(initialCooldownMs: number): Cooldown {
  checkDuration(initialCooldownMs);
  let cooldownMs = initialCooldownMs;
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
    setDuration(nextCooldownMs: number): void {
      checkDuration(nextCooldownMs);
      cooldownMs = nextCooldownMs;
    },
    readyAtMs: (): number => (hasFired ? lastFireMs + cooldownMs : 0),
    reset(): void {
      hasFired = false;
      lastFireMs = 0;
    },
  };
}
