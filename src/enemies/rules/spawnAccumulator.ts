/** Spawn credit at a rate that may change on every call. */
export interface SpawnAccumulator {
  /**
   * Adds deltaMs * spawnsPerSecond / 1000 of credit; returns how many whole spawns are due
   * (credit >= 1 - 1e-6 per spawn, same tolerance as the run clock; credit never goes below 0).
   * RangeError for negative or non-finite deltaMs or spawnsPerSecond (credit is left unchanged).
   */
  advance(deltaMs: number, spawnsPerSecond: number): number;
  /** Drops all credit (a new stage starts from none). */
  reset(): void;
}

/** Creates an accumulator with no credit. */
export function createSpawnAccumulator(): SpawnAccumulator {
  let credit = 0;
  return {
    advance(deltaMs: number, spawnsPerSecond: number): number {
      if (!Number.isFinite(deltaMs) || deltaMs < 0) {
        throw new RangeError(`Invalid delta: ${deltaMs}`);
      }
      if (!Number.isFinite(spawnsPerSecond) || spawnsPerSecond < 0) {
        throw new RangeError(`Invalid spawn rate: ${spawnsPerSecond}`);
      }
      credit += (deltaMs * spawnsPerSecond) / 1000;
      let due = 0;
      while (credit >= 1 - 1e-6) {
        due++;
        credit -= 1;
      }
      if (credit < 0) credit = 0;
      return due;
    },
    reset(): void {
      credit = 0;
    },
  };
}
