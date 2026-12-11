import { WAVE_EVENT_TUNING } from '../data/waveEvents';
import { STATUS_TUNING } from '../data/statuses';
import type { Player } from '../player/Player';
import type { Vec2 } from '../shared/vec2';
import type { Enemy } from './Enemy';
import { bossSpeedFactor, runningSkill, type BossBrain } from './rules/bossMachine';
import {
  cancelCharge,
  startChargeClock,
  stepCharge,
  type ChargeTuning,
} from './rules/chargeBehaviour';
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
    const brain = enemy.brain;
    if (brain !== null && this.setSkillVelocity(enemy, brain, nowMs)) return;
    const statuses = enemy.statuses;
    const mode = motionMode(statuses, nowMs);
    if (enemy.crossing && mode === 'chase') {
      // A swarm member keeps its direction whatever the player does; statuses above still win.
      const crossSpeed = WAVE_EVENT_TUNING.swarmSpeedPxPerS * statuses.speedMultiplier(nowMs);
      enemy.setVelocity(enemy.crossDirX * crossSpeed, enemy.crossDirY * crossSpeed);
      return;
    }
    const tuning = enemy.def.charge;
    const charges = tuning !== null && !enemy.crossing;
    if (charges) startChargeClock(enemy.charge, nowMs, tuning);
    if (charges && mode !== 'chase') {
      if (cancelCharge(enemy.charge, nowMs, tuning) === 'cancel') this.cancels++;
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
        if (charges) this.stepChargeCycle(enemy, nowMs, tuning);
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

  /**
   * Velocity of a boss in the middle of a skill: standing still (or walking, for a skill that
   * walks) in the telegraph, the locked dash in a charge act, still in recover. Statuses are not
   * read here: a push is ignored (super armour) and a stun cancels the skill in `BossSkillSystem`.
   * Returns false in chase (and for a boss without skills), where the normal motion applies.
   */
  private setSkillVelocity(enemy: Enemy, brain: BossBrain, nowMs: number): boolean {
    if (brain.def === null || brain.state === 'chase') return false;
    // Super armour is for telegraph and act only: a recovering boss is pushed and held like any enemy.
    if (brain.state === 'recover' && motionMode(enemy.statuses, nowMs) !== 'chase') return false;
    const skill = runningSkill(brain);
    if (brain.state === 'act' && skill?.kind === 'charge') {
      const dashSpeed = (skill.dashPx / skill.dashMs) * 1000;
      enemy.setVelocity(brain.dirX * dashSpeed, brain.dirY * dashSpeed);
    } else if (brain.state !== 'recover' && skill?.walksDuringTelegraph === true) {
      this.setChaseVelocity(enemy, nowMs);
    } else {
      enemy.setVelocity(0, 0);
    }
    return true;
  }

  private stepChargeCycle(enemy: Enemy, nowMs: number, tuning: ChargeTuning): void {
    const event = stepCharge(
      enemy.charge,
      nowMs,
      this.player.x - enemy.x,
      this.player.y - enemy.y,
      tuning,
    );
    if (event === 'dash') this.charges++;
  }

  private setChargeOrChaseVelocity(enemy: Enemy, nowMs: number): void {
    const charge = enemy.charge;
    if (charge.phase === 'windup') {
      enemy.setVelocity(0, 0);
    } else if (charge.phase === 'dash') {
      // A dash only starts for an enemy with a tuning, and a def never changes while pooled.
      const dashSpeed = enemy.def.charge?.dashSpeed ?? 0;
      enemy.setVelocity(charge.dirX * dashSpeed, charge.dirY * dashSpeed);
    } else {
      this.setChaseVelocity(enemy, nowMs);
    }
  }

  private setChaseVelocity(enemy: Enemy, nowMs: number): void {
    const bossFactor = enemy.brain === null ? 1 : bossSpeedFactor(enemy.brain);
    chaseVelocity(
      enemy.x,
      enemy.y,
      this.player.x,
      this.player.y,
      enemy.def.speed * enemy.enrageFactor * bossFactor * enemy.statuses.speedMultiplier(nowMs),
      this.scratch,
    );
    enemy.setVelocity(this.scratch.x, this.scratch.y);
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
