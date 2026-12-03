import { SKILLS } from '../../../data/skills';
import type { Enemy } from '../../../enemies/Enemy';
import type { EnemySystem } from '../../../enemies/EnemySystem';
import type { StatusApplication } from '../../../enemies/rules/statusTypes';
import { gameRng } from '../../../shared/rng';
import { collectSplash, rollsFreeThrow } from '../../rules/strike';
import type { OwnedSkill } from '../../SkillLoadout';
import type { FreeThrower, SkillHooks } from '../skillKind';

/**
 * The extras of the strikes of the spear evolutions, split from `StrikeHitter` to keep it small.
 * A strike calls `plan` before any damage (it records where the target stood and collects the
 * burst's enemies), `afterHit` after every landed hit on the target (the free-throw roll) and
 * `execute` once the target's hits are done (the burst). All three do nothing for a skill without
 * a `finisher` / `freeThrow`.
 */
export class StrikeFinisher {
  /** Free throws that left the player this run. */
  freeThrows = 0;
  /** `procs` rolls drawn by the free-throw chance this run. */
  freeRolls = 0;

  /** Burst enemies of the planned strike, sized to the enemy pool and filled before any damage. */
  private readonly burstBuffer: number[];
  private burstCount = 0;
  /** Where the target stood at plan time (its sprite may be released by a kill). */
  private targetX = 0;
  private targetY = 0;
  private readonly application: StatusApplication = {
    durationMs: 0,
    strength: 0,
    sourceX: 0,
    sourceY: 0,
  };

  constructor(
    private readonly enemies: EnemySystem,
    private readonly hooks: SkillHooks,
    private readonly freeThrower: FreeThrower,
  ) {
    this.burstBuffer = new Array<number>(enemies.members().length).fill(0);
  }

  /** Records the target's position and collects the burst's enemies. Call before any damage. */
  plan(skill: OwnedSkill, targetIndex: number, target: Enemy): void {
    this.targetX = target.x;
    this.targetY = target.y;
    const finisher = skill.def.finisher;
    this.burstCount =
      finisher === null
        ? 0
        : collectSplash(targetIndex, this.enemies.members(), finisher.radiusPx, this.burstBuffer);
  }

  /**
   * One landed hit on the target: rolls the free-throw chance (the roll is drawn before the pool
   * check, so the `procs` sequence does not depend on how many spears are in the air) and throws.
   * No roll once the run has ended.
   */
  afterHit(skill: OwnedSkill): void {
    const freeThrow = skill.def.freeThrow;
    const stats = skill.freeThrowStats;
    if (freeThrow === null || stats === null || this.hooks.isRunEnded()) return;
    this.freeRolls++;
    if (!rollsFreeThrow(freeThrow.chancePercent, gameRng('procs').next())) return;
    const thrown = this.freeThrower.throwFree(
      SKILLS[freeThrow.skill],
      stats,
      this.targetX,
      this.targetY,
      // The striking skill (Hundred Spears) owns the spear's damage, not the bounce def it throws.
      skill.def.id,
    );
    if (thrown) this.freeThrows++;
  }

  /**
   * The burst: every collected enemy takes `damageScale` times the skill's damage and is pushed
   * `pushPx` away from the target's plan-time position. Runs even if the target died on an earlier
   * hit. Stops once the run has ended.
   */
  execute(skill: OwnedSkill): void {
    const finisher = skill.def.finisher;
    if (finisher === null) return;
    const members = this.enemies.members();
    const damage = skill.stats.damage * finisher.damageScale;
    for (let i = 0; i < this.burstCount && !this.hooks.isRunEnded(); i++) {
      const enemy = members[this.burstBuffer[i]!]!;
      this.hooks.hitEnemy(enemy, damage, skill.def.id);
      if (this.hooks.isRunEnded()) return;
      // A 0 px knockback would still stall the enemy and cancel a push in progress.
      if (finisher.pushPx > 0 && enemy.active) this.pushAway(enemy, finisher.pushPx);
    }
  }

  /** Pushes `enemy` `distancePx` away from the planned target position (bosses move less). */
  private pushAway(enemy: Enemy, distancePx: number): void {
    const application = this.application;
    application.durationMs = 0;
    application.strength = distancePx;
    application.sourceX = this.targetX;
    application.sourceY = this.targetY;
    this.hooks.applyStatus(enemy, 'knockback', application);
  }
}
