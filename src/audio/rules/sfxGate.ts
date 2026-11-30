/**
 * Spacing gate for sound effects: a sound may play again only after its minimum gap, so crowd
 * fights do not turn into noise. Blocked plays are skipped, not queued. Typed arrays only, so
 * `tryPlay` allocates nothing.
 */
export class SfxGate {
  private readonly lastPlayedMs: Float64Array;

  /** `minGapsMs[i]` is the minimum gap in ms of the sound with index `i`. */
  constructor(private readonly minGapsMs: readonly number[]) {
    // NaN = never played, so the first play of a key always passes, even at time 0.
    this.lastPlayedMs = new Float64Array(minGapsMs.length).fill(Number.NaN);
  }

  /**
   * True (and the time is recorded) when sound `keyIndex` has never played or at least its gap has
   * passed since its last play; false otherwise (the last play time is kept). Keys are independent.
   */
  tryPlay(keyIndex: number, nowMs: number): boolean {
    const last = this.lastPlayedMs[keyIndex]!;
    if (!Number.isNaN(last) && nowMs - last < this.minGapsMs[keyIndex]!) return false;
    this.lastPlayedMs[keyIndex] = nowMs;
    return true;
  }

  /** Forgets every key (a new run restarts the run clock at 0). */
  reset(): void {
    this.lastPlayedMs.fill(Number.NaN);
  }
}
