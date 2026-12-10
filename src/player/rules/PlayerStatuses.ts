/** Identifier of a status a boss can put on the player. */
export type PlayerStatusId = 'slow' | 'stun' | 'burn' | 'curse';

/** The ids in their fixed order: the order of `state().player.statuses` and of the icon row. */
export const PLAYER_STATUS_IDS: readonly PlayerStatusId[] = ['slow', 'stun', 'burn', 'curse'];

/** Numbers the rules need from data (passed in, so tests can feed any value). */
export interface PlayerStatusTuning {
  /** A stun never lasts longer than this, ms. */
  readonly stunMaxMs: number;
  /** After a stun ends the player cannot be stunned for this long, ms. */
  readonly stunImmunityMs: number;
  /** Time between burn ticks, ms (the first tick comes this long after the apply). */
  readonly burnTickMs: number;
}

/** Result of `apply`: a stun can be refused ('immune'); every other status always applies. */
export type PlayerStatusOutcome = 'applied' | 'immune';

const SLOW = 0;
const STUN = 1;
const BURN = 2;
const CURSE = 3;

const SLOT_BY_ID: Readonly<Record<PlayerStatusId, number>> = {
  slow: SLOW,
  stun: STUN,
  burn: BURN,
  curse: CURSE,
};

/**
 * The statuses on the player (slow, stun, burn, curse): end time and strength per status in typed
 * arrays, so applying and reading allocate nothing. All times are run-clock ms. A reapply of slow,
 * burn or curse ends at the later end time and keeps the larger strength; a stun never chains
 * (see `apply`). No Phaser, no data: the caller passes the tuning.
 */
export class PlayerStatuses {
  /** Run ms until which a stun is refused (the end of the last stun plus the immunity). */
  stunImmuneUntilMs = 0;
  private readonly endTimesMs = new Float64Array(PLAYER_STATUS_IDS.length);
  private readonly strengths = new Float64Array(PLAYER_STATUS_IDS.length);
  /** Run ms of the next burn tick; Infinity while no burn runs. */
  private nextBurnTickMs = Infinity;

  constructor(private readonly tuning: PlayerStatusTuning) {}

  /**
   * Puts status `id` on the player at `nowMs`. Active: the end becomes the later of the two and
   * the strength the larger (a burn keeps its tick schedule). Not active: both are replaced (a burn
   * starts a new schedule, first tick one interval later). A stun is capped at `stunMaxMs`, is
   * refused ('immune', nothing changes) while stunned or before `stunImmuneUntilMs`, and sets the
   * next immunity window from its own end. Range checks are the caller's job.
   */
  apply(
    id: PlayerStatusId,
    durationMs: number,
    strength: number,
    nowMs: number,
  ): PlayerStatusOutcome {
    const slot = SLOT_BY_ID[id];
    if (slot === STUN) return this.applyStun(durationMs, strength, nowMs);
    const newEndMs = nowMs + durationMs;
    if (nowMs < this.endTimesMs[slot]!) {
      this.endTimesMs[slot] = Math.max(this.endTimesMs[slot]!, newEndMs);
      this.strengths[slot] = Math.max(this.strengths[slot]!, strength);
      return 'applied';
    }
    this.endTimesMs[slot] = newEndMs;
    this.strengths[slot] = strength;
    if (slot === BURN) this.nextBurnTickMs = nowMs + this.tuning.burnTickMs;
    return 'applied';
  }

  /** True while status `id` runs at `nowMs` (now is before its end). */
  isActive(id: PlayerStatusId, nowMs: number): boolean {
    return nowMs < this.endTimesMs[SLOT_BY_ID[id]]!;
  }

  /** Run ms status `id` ends (0 = never applied); stays after it expired. */
  endMs(id: PlayerStatusId): number {
    return this.endTimesMs[SLOT_BY_ID[id]]!;
  }

  /** Strength of status `id` (0 = never applied); stays after it expired. */
  strength(id: PlayerStatusId): number {
    return this.strengths[SLOT_BY_ID[id]]!;
  }

  /** True while a stun holds the player in place. */
  isStunned(nowMs: number): boolean {
    return nowMs < this.endTimesMs[STUN]!;
  }

  /** Multiplier on the move speed: 1 - the slow strength while slowed, else 1. */
  speedFactor(nowMs: number): number {
    return nowMs < this.endTimesMs[SLOW]! ? 1 - this.strengths[SLOW]! : 1;
  }

  /** Multiplier on damage the player deals: 1 - the curse strength while cursed, else 1. */
  damageDealtFactor(nowMs: number): number {
    return nowMs < this.endTimesMs[CURSE]! ? 1 - this.strengths[CURSE]! : 1;
  }

  /**
   * If a burn tick is due at `nowMs`, schedules the next one and returns the tick's damage;
   * otherwise 0. Callers loop while it returns more than 0, so a long frame still delivers every
   * tick. The tick at exactly the end time still fires.
   */
  takeDueBurnTick(nowMs: number): number {
    const dueMs = this.nextBurnTickMs;
    if (dueMs > nowMs || dueMs > this.endTimesMs[BURN]!) return 0;
    this.nextBurnTickMs = dueMs + this.tuning.burnTickMs;
    return this.strengths[BURN]!;
  }

  /** Ends every status, the stun immunity and the burn schedule (restart, stage clear, stage jump). */
  clear(): void {
    this.endTimesMs.fill(0);
    this.strengths.fill(0);
    this.stunImmuneUntilMs = 0;
    this.nextBurnTickMs = Infinity;
  }

  private applyStun(durationMs: number, strength: number, nowMs: number): PlayerStatusOutcome {
    if (nowMs < this.stunImmuneUntilMs) return 'immune';
    const endMs = nowMs + Math.min(durationMs, this.tuning.stunMaxMs);
    this.endTimesMs[STUN] = endMs;
    this.strengths[STUN] = strength;
    this.stunImmuneUntilMs = endMs + this.tuning.stunImmunityMs;
    return 'applied';
  }
}
