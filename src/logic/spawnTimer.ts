/** Fixed-interval spawn timer driven by explicit deltas (run-clock time). */
export interface SpawnTimer {
  /** Adds deltaMs; returns how many intervals completed (spawns due). RangeError on negative or non-finite. */
  advance(deltaMs: number): number;
}

/**
 * Creates a timer that reports one spawn per `intervalMs`. RangeError unless the interval is finite and > 0.
 * Uses the same 1e-6 tolerance as the run clock so 60 frames of 1000/60 ms give exactly one spawn.
 */
export function createSpawnTimer(intervalMs: number): SpawnTimer {
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) {
    throw new RangeError(`Invalid spawn interval: ${intervalMs}`);
  }
  let accumulatedMs = 0;
  return {
    advance(deltaMs: number): number {
      if (!Number.isFinite(deltaMs) || deltaMs < 0) {
        throw new RangeError(`Invalid delta: ${deltaMs}`);
      }
      accumulatedMs += deltaMs;
      let due = 0;
      while (accumulatedMs >= intervalMs - 1e-6) {
        due++;
        accumulatedMs -= intervalMs;
      }
      if (accumulatedMs < 0) accumulatedMs = 0;
      return due;
    },
  };
}
