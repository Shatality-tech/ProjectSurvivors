/** Numbers of the boss break bar (`data/breakBar.ts` holds the values). */
export interface BreakBarTuning {
  /** Bar size of the first break. */
  firstSize: number;
  /** Size multiplier applied after each break. */
  sizeGrowth: number;
  /** Fill lost per second once draining has started. */
  drainPerSecond: number;
  /** Ms after the last fill before the bar starts to drain. */
  drainDelayMs: number;
  /** How long a break lasts, ms. */
  brokenMs: number;
  /** Damage factor while broken. */
  brokenDamageFactor: number;
  /** Extra damage factor for Punish skills while broken. */
  punishFactor: number;
}

/**
 * The break bar of one boss: statuses fill it, a full bar breaks the boss for `brokenMs`. All times
 * are run-clock ms. The drain is computed lazily from the last fill time, so nothing runs per frame
 * and nothing allocates.
 */
export class BreakBar {
  /** Fill needed for the next break. */
  size: number;
  /** Breaks so far this life. */
  breaks = 0;
  /** End of the current break (0 = never broken); broken while `nowMs` is below it. */
  brokenUntilMs = 0;

  private storedValue = 0;
  private lastFillMs = 0;

  constructor(private readonly tuning: BreakBarTuning) {
    this.size = tuning.firstSize;
  }

  /** Current fill after the drain; 0 while broken. */
  valueAt(nowMs: number): number {
    if (this.isBroken(nowMs)) return 0;
    const drainingMs = Math.max(0, nowMs - this.lastFillMs - this.tuning.drainDelayMs);
    return Math.max(0, this.storedValue - (this.tuning.drainPerSecond * drainingMs) / 1000);
  }

  /**
   * Adds `power`. Ignored (false) while broken. Returns true when this fill broke the bar: the value
   * drops to 0 (an overflow is dropped), the size grows and the break starts.
   */
  fill(power: number, nowMs: number): boolean {
    if (this.isBroken(nowMs)) return false;
    this.storedValue = this.valueAt(nowMs) + power;
    this.lastFillMs = nowMs;
    if (this.storedValue < this.size) return false;
    this.storedValue = 0;
    this.size *= this.tuning.sizeGrowth;
    this.breaks++;
    this.brokenUntilMs = nowMs + this.tuning.brokenMs;
    return true;
  }

  /** True until exactly `brokenUntilMs` (exclusive). */
  isBroken(nowMs: number): boolean {
    return nowMs < this.brokenUntilMs;
  }

  /** 0..1 for the HUD: the time left of the break while broken (full to empty), else value / size. */
  fractionAt(nowMs: number): number {
    if (this.isBroken(nowMs)) return (this.brokenUntilMs - nowMs) / this.tuning.brokenMs;
    return this.valueAt(nowMs) / this.size;
  }

  /** Factor on damage taken: 1 unbroken, else the broken factor, times the Punish factor for a Punish hit. */
  damageTakenFactor(nowMs: number, isPunish: boolean): number {
    if (!this.isBroken(nowMs)) return 1;
    return this.tuning.brokenDamageFactor * (isPunish ? this.tuning.punishFactor : 1);
  }

  /** Back to a fresh bar (a boss spawns). */
  reset(): void {
    this.size = this.tuning.firstSize;
    this.breaks = 0;
    this.brokenUntilMs = 0;
    this.storedValue = 0;
    this.lastFillMs = 0;
  }
}
