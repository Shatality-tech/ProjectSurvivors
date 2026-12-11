import {
  STATUS_IDS,
  type StatusApplication,
  type StatusId,
  type StatusOutcome,
  type StatusTarget,
  type StatusTuning,
} from './statusTypes';

const KNOCKBACK = STATUS_IDS.indexOf('knockback');
const SLOW = STATUS_IDS.indexOf('slow');
const ROOT = STATUS_IDS.indexOf('root');
const FREEZE = STATUS_IDS.indexOf('freeze');
const STUN = STATUS_IDS.indexOf('stun');
const POISON = STATUS_IDS.indexOf('poison');
const BURN = STATUS_IDS.indexOf('burn');
const BLIND = STATUS_IDS.indexOf('blind');
const VULNERABLE = STATUS_IDS.indexOf('vulnerable');
const WEAKENED = STATUS_IDS.indexOf('weakened');
const SLEEP = STATUS_IDS.indexOf('sleep');

/**
 * The status timers of one enemy (one object per pool slot). All times are run-clock ms exactly as
 * the caller sees them; callers pass the clock value they have (movement and overlap callbacks the
 * previous frame's, ticks the current one). Nothing allocates after the constructor.
 */
export class EnemyStatuses {
  /** Push velocity of the current knockback, px/s (valid while `isPushed`). */
  pushVelocityX = 0;
  pushVelocityY = 0;
  /** Unit direction a blind enemy wanders along. */
  wanderDirectionX = 1;
  wanderDirectionY = 0;

  /** End time per status ordinal; a status is active while `nowMs < endMs`. */
  private readonly endMs = new Float64Array(STATUS_IDS.length);
  /** Strength per status ordinal (poison / burn: damage per tick). */
  private readonly strength = new Float64Array(STATUS_IDS.length);
  private freezeHitsLeft = 0;
  private nextPoisonTickMs = Infinity;
  private nextBurnTickMs = Infinity;
  /** End of the break hold (not a status: `clear()` leaves it, only `resetBreak()` frees it). */
  private brokenUntilMs = 0;

  constructor(private readonly tuning: StatusTuning) {}

  /**
   * Applies `status`. Boss resistance first (immune: nothing changes), then reapply rules: the later
   * end time wins, the larger strength wins, and a tick status keeps its tick schedule while it is
   * still running. Knockback replaces any push in progress.
   */
  apply(
    status: StatusId,
    application: StatusApplication,
    target: StatusTarget,
    nowMs: number,
  ): StatusOutcome {
    const def = this.tuning.defs[status];
    let durationMs = application.durationMs;
    let strength = application.strength;
    if (target.isBoss) {
      if (def.boss.immune) return 'immune';
      durationMs *= def.boss.durationScale;
      strength *= def.boss.strengthScale;
    }
    const slot = STATUS_IDS.indexOf(status);
    if (slot === KNOCKBACK) {
      this.startPush(strength, application, target, nowMs);
      return 'applied';
    }
    const wasRunning = this.isRunning(slot, nowMs);
    const newEndMs = nowMs + durationMs;
    this.endMs[slot] = wasRunning ? Math.max(this.endMs[slot]!, newEndMs) : newEndMs;
    this.strength[slot] = wasRunning ? Math.max(this.strength[slot]!, strength) : strength;
    if (slot === FREEZE) {
      this.freezeHitsLeft = this.tuning.freezeHits;
    } else if (slot === BLIND) {
      if (!wasRunning) this.startWander(target);
    } else if (slot === POISON) {
      if (!wasRunning) this.nextPoisonTickMs = nowMs + this.tuning.tickIntervalMs;
    } else if (slot === BURN) {
      if (!wasRunning) this.nextBurnTickMs = nowMs + this.tuning.tickIntervalMs;
    }
    return 'applied';
  }

  /** True while `status` is in effect (a knockback counts while it pushes). Ends exactly at apply + duration. */
  isActive(status: StatusId, nowMs: number): boolean {
    return this.isActiveSlot(STATUS_IDS.indexOf(status), nowMs);
  }

  /** True while a knockback push is in progress. */
  isPushed(nowMs: number): boolean {
    return this.isActiveSlot(KNOCKBACK, nowMs);
  }

  /** Holds the enemy still and harmless until `untilMs` (a boss break). */
  holdBroken(untilMs: number): void {
    this.brokenUntilMs = untilMs;
  }

  /** True while a break hold is running. */
  isBroken(nowMs: number): boolean {
    return nowMs < this.brokenUntilMs;
  }

  /** Ends the break hold (a boss spawns). Separate from `clear()`, which a boss recycle also calls. */
  resetBreak(): void {
    this.brokenUntilMs = 0;
  }

  /** Frozen, stunned, asleep or broken: no contact damage. */
  blocksContact(nowMs: number): boolean {
    return (
      this.isBroken(nowMs) ||
      this.isActiveSlot(FREEZE, nowMs) ||
      this.isActiveSlot(STUN, nowMs) ||
      this.isActiveSlot(SLEEP, nowMs)
    );
  }

  /** Frozen, stunned, asleep, broken or rooted: cannot move by itself. */
  holdsPlace(nowMs: number): boolean {
    return this.blocksContact(nowMs) || this.isActiveSlot(ROOT, nowMs);
  }

  /** Factor on all damage taken (1 + vulnerable strength while vulnerable). */
  damageTakenMultiplier(nowMs: number): number {
    return this.isActiveSlot(VULNERABLE, nowMs) ? 1 + this.strength[VULNERABLE]! : 1;
  }

  /** Factor on contact damage dealt (1 - weakened strength while weakened). */
  contactDamageMultiplier(nowMs: number): number {
    return this.isActiveSlot(WEAKENED, nowMs) ? 1 - this.strength[WEAKENED]! : 1;
  }

  /** Factor on walking speed (1 - slow strength while slowed). Never applies to a push. */
  speedMultiplier(nowMs: number): number {
    return this.isActiveSlot(SLOW, nowMs) ? 1 - this.strength[SLOW]! : 1;
  }

  /**
   * Call for every skill hit (not for poison / burn ticks): sleep ends at once, and the hit that
   * uses up the last freeze hit ends the freeze.
   */
  onSkillHit(nowMs: number): void {
    if (this.isActiveSlot(SLEEP, nowMs)) this.endMs[SLEEP] = nowMs;
    if (this.isActiveSlot(FREEZE, nowMs)) {
      this.freezeHitsLeft--;
      if (this.freezeHitsLeft <= 0) this.endMs[FREEZE] = nowMs;
    }
  }

  /**
   * If a tick of `status` is due at `nowMs` (and not after the status's end), consumes it and
   * returns its damage; otherwise 0. Callers loop while it returns more than 0, so a frame longer
   * than the interval still delivers every tick. The tick at exactly the end time still fires.
   */
  takeDueTick(status: 'poison' | 'burn', nowMs: number): number {
    const slot = status === 'poison' ? POISON : BURN;
    const nextTickMs = slot === POISON ? this.nextPoisonTickMs : this.nextBurnTickMs;
    if (nextTickMs > nowMs || nextTickMs > this.endMs[slot]!) return 0;
    const followingTickMs = nextTickMs + this.tuning.tickIntervalMs;
    if (slot === POISON) this.nextPoisonTickMs = followingTickMs;
    else this.nextBurnTickMs = followingTickMs;
    return this.strength[slot]!;
  }

  /** Ends every status and resets the tick schedules (spawn and recycle). */
  clear(): void {
    this.endMs.fill(0);
    this.strength.fill(0);
    this.freezeHitsLeft = 0;
    this.nextPoisonTickMs = Infinity;
    this.nextBurnTickMs = Infinity;
    this.pushVelocityX = 0;
    this.pushVelocityY = 0;
  }

  /** Appends the ids of the active statuses to `out` in `STATUS_IDS` order. For `state()` only. */
  appendActiveIds(nowMs: number, out: StatusId[]): void {
    for (let slot = 0; slot < STATUS_IDS.length; slot++) {
      if (this.isActiveSlot(slot, nowMs)) out.push(STATUS_IDS[slot]!);
    }
  }

  private isActiveSlot(slot: number, nowMs: number): boolean {
    return nowMs < this.endMs[slot]!;
  }

  /** Active, or (poison / burn) still owing a tick at or before its end. */
  private isRunning(slot: number, nowMs: number): boolean {
    if (this.isActiveSlot(slot, nowMs)) return true;
    if (slot === POISON) return this.nextPoisonTickMs <= this.endMs[POISON]!;
    if (slot === BURN) return this.nextBurnTickMs <= this.endMs[BURN]!;
    return false;
  }

  private startPush(
    distance: number,
    application: StatusApplication,
    target: StatusTarget,
    nowMs: number,
  ): void {
    let dx = target.x - application.sourceX;
    let dy = target.y - application.sourceY;
    const length = Math.hypot(dx, dy);
    if (length === 0) {
      dx = 1;
      dy = 0;
    } else {
      dx /= length;
      dy /= length;
    }
    const speed = distance / (this.tuning.knockbackPushMs / 1000);
    this.pushVelocityX = dx * speed;
    this.pushVelocityY = dy * speed;
    this.endMs[KNOCKBACK] = nowMs + this.tuning.knockbackPushMs;
  }

  /** Fixes the wander direction: the chase direction turned 90 degrees, side by life id parity. */
  private startWander(target: StatusTarget): void {
    let dx = target.playerX - target.x;
    let dy = target.playerY - target.y;
    const length = Math.hypot(dx, dy);
    if (length === 0) {
      this.wanderDirectionX = 1;
      this.wanderDirectionY = 0;
      return;
    }
    dx /= length;
    dy /= length;
    if (target.lifeId % 2 === 0) {
      this.wanderDirectionX = dy;
      this.wanderDirectionY = -dx;
    } else {
      this.wanderDirectionX = -dy;
      this.wanderDirectionY = dx;
    }
  }
}
