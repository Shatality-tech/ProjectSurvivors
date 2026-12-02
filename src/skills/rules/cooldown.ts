/** Fire gate for a skill. Times are run-clock milliseconds. */
export interface Cooldown {
  /** True if never fired or nowMs >= lastFire + cooldownMs x the scale recorded at that fire. */
  isReady(nowMs: number): boolean;
  /**
   * If ready: records nowMs as the last fire (and the next-fire scale in force) and returns true;
   * else false. No catch-up bursts.
   */
  tryFire(nowMs: number): boolean;
  /** Changes the cooldown length, keeping the last fire time. RangeError unless finite and > 0. */
  setDuration(cooldownMs: number): void;
  /**
   * Sets the factor the cooldown of the **next** fire is multiplied by (Frenzy: 0.7 for a 30 %
   * shorter cooldown). A gate already running keeps the scale it started with. Default 1.
   * RangeError unless finite and in (0, 1].
   */
  setNextFireScale(scale: number): void;
  /** Run-clock ms the gate is ready again: last fire + duration x recorded scale, or 0 if it never fired. */
  readyAtMs(): number;
  /** Forgets the last fire. */
  reset(): void;
}

function checkDuration(cooldownMs: number): void {
  if (!Number.isFinite(cooldownMs) || cooldownMs <= 0) {
    throw new RangeError(`Invalid cooldown: ${cooldownMs}`);
  }
}

function checkScale(scale: number): void {
  if (!Number.isFinite(scale) || scale <= 0 || scale > 1) {
    throw new RangeError(`Invalid cooldown scale: ${scale}`);
  }
}

/** Creates a gate with a cooldown of `cooldownMs`. RangeError unless finite and > 0. */
export function createCooldown(initialCooldownMs: number): Cooldown {
  checkDuration(initialCooldownMs);
  let cooldownMs = initialCooldownMs;
  let nextFireScale = 1;
  let recordedScale = 1;
  let hasFired = false;
  let lastFireMs = 0;
  const readyAt = (): number => lastFireMs + cooldownMs * recordedScale;
  const isReady = (nowMs: number): boolean => !hasFired || nowMs >= readyAt();
  return {
    isReady,
    tryFire(nowMs: number): boolean {
      if (!isReady(nowMs)) return false;
      hasFired = true;
      lastFireMs = nowMs;
      recordedScale = nextFireScale;
      return true;
    },
    setDuration(nextCooldownMs: number): void {
      checkDuration(nextCooldownMs);
      cooldownMs = nextCooldownMs;
    },
    setNextFireScale(scale: number): void {
      checkScale(scale);
      nextFireScale = scale;
    },
    readyAtMs: (): number => (hasFired ? readyAt() : 0),
    reset(): void {
      hasFired = false;
      lastFireMs = 0;
      recordedScale = 1;
    },
  };
}
