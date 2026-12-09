import { CHARGE_TUNING } from '../data/enemies';
import { WAVE_EVENT_TUNING } from '../data/waveEvents';
import { STATUS_TUNING } from '../data/statuses';
import type { Player } from '../player/Player';
import type { Vec2 } from '../shared/vec2';
import type { Enemy } from './Enemy';
import { cancelCharge, startChargeClock, stepCharge } from './rules/chargeBehaviour';
import { chaseVelocity } from './rules/enemyMotion';
import { motionMode, wanderVelocity } from './rules/statusMotion';

/**
 * Sets each enemy's velocity for the frame: status motion first (pushed, held, wandering), else the
 * enemy's behaviour (plain chase, or the charge cycle). Statuses win: a push, hold or blind
 * cancels a wind-up or dash.
 */
export class EnemyMotion {
  /** Dashes started this run. */
  charges = 0;
  /** Wind-ups and dashes cut short by a status this run. */
  cancels = 0;
  private readonly scratch: Vec2 = { x: 0, y: 0 };

  constructor(private readonly player: Player) {}

  /** Writes `enemy`'s velocity for this frame. `nowMs` is the run clock. No allocation. */
  setVelocity(enemy: Enemy, nowMs: number): void {
    const statuses = enemy.statuses;
    const mode = motionMode(statuses, nowMs);
    if (enemy.crossing && mode === 'chase') {
      // A swarm member keeps its direction whatever the player does; statuses above still win.
      const crossSpeed = WAVE_EVENT_TUNING.swarmSpeedPxPerS * statuses.speedMultiplier(nowMs);
      enemy.setVelocity(enemy.crossDirX * crossSpeed, enemy.crossDirY * crossSpeed);
      return;
    }
    const charges = enemy.def.behaviour === 'charge' && !enemy.crossing;
    if (charges) startChargeClock(enemy.charge, nowMs, CHARGE_TUNING);
    if (charges && mode !== 'chase') {
      if (cancelCharge(enemy.charge, nowMs, CHARGE_TUNING) === 'cancel') this.cancels++;
    }
    switch (mode) {
      case 'pushed':
        enemy.setVelocity(statuses.pushVelocityX, statuses.pushVelocityY);
        return;
      case 'held':
        enemy.setVelocity(0, 0);
        return;
      case 'wander':
        wanderVelocity(
          statuses,
          nowMs,
          enemy.def.speed * enemy.enrageFactor,
          STATUS_TUNING.blindSpeedFactor,
          this.scratch,
        );
        enemy.setVelocity(this.scratch.x, this.scratch.y);
        return;
      case 'chase':
        if (charges) this.stepChargeCycle(enemy, nowMs);
        this.setChargeOrChaseVelocity(enemy, nowMs);
        return;
    }
  }

  /** Enemies currently in wind-up. Scans the pool: tests only. */
  windingCount(members: readonly Enemy[]): number {
    return countInPhase(members, 'windup');
  }

  /** Enemies currently dashing. Scans the pool: tests only. */
  dashingCount(members: readonly Enemy[]): number {
    return countInPhase(members, 'dash');
  }

  private stepChargeCycle(enemy: Enemy, nowMs: number): void {
    const event = stepCharge(
      enemy.charge,
      nowMs,
      this.player.x - enemy.x,
      this.player.y - enemy.y,
      CHARGE_TUNING,
    );
    if (event === 'dash') this.charges++;
  }

  private setChargeOrChaseVelocity(enemy: Enemy, nowMs: number): void {
    const charge = enemy.charge;
    if (charge.phase === 'windup') {
      enemy.setVelocity(0, 0);
    } else if (charge.phase === 'dash') {
      enemy.setVelocity(
        charge.dirX * CHARGE_TUNING.dashSpeed,
        charge.dirY * CHARGE_TUNING.dashSpeed,
      );
    } else {
      chaseVelocity(
        enemy.x,
        enemy.y,
        this.player.x,
        this.player.y,
        enemy.def.speed * enemy.enrageFactor * enemy.statuses.speedMultiplier(nowMs),
        this.scratch,
      );
      enemy.setVelocity(this.scratch.x, this.scratch.y);
    }
  }
}

function countInPhase(members: readonly Enemy[], phase: 'windup' | 'dash'): number {
  let count = 0;
  for (let i = 0; i < members.length; i++) {
    const enemy = members[i]!;
    if (enemy.active && enemy.charge.phase === phase) count++;
  }
  return count;
}
