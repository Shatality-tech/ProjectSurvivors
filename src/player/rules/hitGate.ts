/** Invulnerability window after a hit. Times are run-clock milliseconds. */
export interface HitGate {
  /** True and starts the window if there was no hit yet or nowMs >= last hit + windowMs; else false. */
  tryHit(nowMs: number): boolean;
  /** True while a hit happened and nowMs < last hit + windowMs. */
  isInvulnerable(nowMs: number): boolean;
  /** Forgets the last hit. */
  reset(): void;
}

/** Creates a gate with a window of `windowMs`. RangeError unless finite and >= 0. */
export function createHitGate(windowMs: number): HitGate {
  if (!Number.isFinite(windowMs) || windowMs < 0) {
    throw new RangeError(`Invalid hit window: ${windowMs}`);
  }
  let hasHit = false;
  let lastHitMs = 0;
  const isInvulnerable = (nowMs: number): boolean => hasHit && nowMs < lastHitMs + windowMs;
  return {
    tryHit(nowMs: number): boolean {
      if (isInvulnerable(nowMs)) return false;
      hasHit = true;
      lastHitMs = nowMs;
      return true;
    },
    isInvulnerable,
    reset(): void {
      hasHit = false;
      lastHitMs = 0;
    },
  };
}
