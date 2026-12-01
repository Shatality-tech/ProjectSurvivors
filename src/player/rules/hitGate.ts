/** Invulnerability window after a hit. Times are run-clock milliseconds. */
export interface HitGate {
  /** True and starts the window if there was no hit yet or nowMs >= last hit + windowMs; else false. */
  tryHit(nowMs: number): boolean;
  /** True while a hit happened and nowMs < last hit + windowMs. */
  isInvulnerable(nowMs: number): boolean;
  /** Changes the window length, keeping the last hit. RangeError unless finite and >= 0. */
  setWindow(windowMs: number): void;
  /** The current window length in ms. */
  readonly windowMs: number;
  /** Forgets the last hit. */
  reset(): void;
}

function checkWindow(windowMs: number): void {
  if (!Number.isFinite(windowMs) || windowMs < 0) {
    throw new RangeError(`Invalid hit window: ${windowMs}`);
  }
}

/** Creates a gate with a window of `initialWindowMs`. RangeError unless finite and >= 0. */
export function createHitGate(initialWindowMs: number): HitGate {
  checkWindow(initialWindowMs);
  let windowMs = initialWindowMs;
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
    setWindow(nextWindowMs: number): void {
      checkWindow(nextWindowMs);
      windowMs = nextWindowMs;
    },
    get windowMs(): number {
      return windowMs;
    },
    reset(): void {
      hasHit = false;
      lastHitMs = 0;
    },
  };
}
