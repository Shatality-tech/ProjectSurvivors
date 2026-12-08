/** Phase of the charge cycle: normal chase motion, standing still to telegraph, or the straight dash. */
export type ChargePhase = 'chase' | 'windup' | 'dash';

/** What one step or cancel did: a phase change (`windup`, `dash`, `end`, `cancel`) or `none`. */
export type ChargeEvent = 'none' | 'windup' | 'dash' | 'end' | 'cancel';

/** Numbers of the charge cycle (times in ms, distances in px, speed in px/s). */
export interface ChargeTuning {
  /** Furthest distance to the player at which a wind-up can start. */
  readonly rangePx: number;
  /** Closest distance at which a wind-up can start (at contact the enemy keeps chasing). */
  readonly minRangePx: number;
  readonly windupMs: number;
  readonly dashSpeed: number;
  readonly dashMs: number;
  /** Wait after the end (or cancel) of a charge before the next one may start. */
  readonly cooldownMs: number;
  /** Wait after spawn before the first charge may start. */
  readonly firstDelayMs: number;
}

/** Per-enemy charge cycle state. Pooled with the enemy: `reset()` on every spawn and recycle. */
export class ChargeState {
  phase: ChargePhase = 'chase';
  /** Run-clock ms at which the current windup or dash ends. */
  phaseEndMs = 0;
  /** Run-clock ms from which a charge may start; -1 until the first step (the delay starts then). */
  readyAtMs = -1;
  /** Unit direction locked when the wind-up started. */
  dirX = 0;
  dirY = 0;

  /** Back to chase with the first-charge delay not started (it starts at the next step). */
  reset(): void {
    this.phase = 'chase';
    this.phaseEndMs = 0;
    this.readyAtMs = -1;
    this.dirX = 0;
    this.dirY = 0;
  }
}

/**
 * Starts the first-charge delay clock (`readyAtMs = nowMs + firstDelayMs`) while it is not started
 * (-1), so the delay counts from spawn even if the enemy is held or pushed at first.
 */
export function startChargeClock(state: ChargeState, nowMs: number, tuning: ChargeTuning): void {
  if (state.readyAtMs < 0) state.readyAtMs = nowMs + tuning.firstDelayMs;
}

/**
 * Advances the cycle by at most one transition. Call only while the enemy's motion mode is `chase`
 * (statuses win: see `cancelCharge`). (dx, dy) is player minus enemy. Dash and wind-up ends are
 * scheduled from the previous phase end, so a long frame does not drift the timing.
 * Five parameters, one over the soft limit: accepted to keep the hot path free of an options object.
 */
export function stepCharge(
  state: ChargeState,
  nowMs: number,
  dx: number,
  dy: number,
  tuning: ChargeTuning,
): ChargeEvent {
  if (state.readyAtMs < 0) state.readyAtMs = nowMs + tuning.firstDelayMs;
  switch (state.phase) {
    case 'chase':
      return startWindupIfReady(state, nowMs, dx, dy, tuning);
    case 'windup':
      if (nowMs < state.phaseEndMs) return 'none';
      state.phase = 'dash';
      state.phaseEndMs += tuning.dashMs;
      return 'dash';
    case 'dash':
      if (nowMs < state.phaseEndMs) return 'none';
      state.phase = 'chase';
      state.readyAtMs = state.phaseEndMs + tuning.cooldownMs;
      return 'end';
  }
}

/**
 * Ends a wind-up or dash early because a status took over the motion: back to chase, with the
 * cooldown counted from `nowMs`. Returns `cancel`, or `none` (state untouched) when not charging.
 */
export function cancelCharge(state: ChargeState, nowMs: number, tuning: ChargeTuning): ChargeEvent {
  if (state.phase === 'chase') return 'none';
  state.phase = 'chase';
  state.readyAtMs = nowMs + tuning.cooldownMs;
  return 'cancel';
}

function startWindupIfReady(
  state: ChargeState,
  nowMs: number,
  dx: number,
  dy: number,
  tuning: ChargeTuning,
): ChargeEvent {
  if (nowMs < state.readyAtMs) return 'none';
  const distanceSquared = dx * dx + dy * dy;
  if (distanceSquared < tuning.minRangePx * tuning.minRangePx) return 'none';
  if (distanceSquared > tuning.rangePx * tuning.rangePx) return 'none';
  const distance = Math.sqrt(distanceSquared);
  state.phase = 'windup';
  state.dirX = dx / distance;
  state.dirY = dy / distance;
  state.phaseEndMs = nowMs + tuning.windupMs;
  return 'windup';
}
