import type { Enemy } from '../../enemies/Enemy';
import type { StatusApplication } from '../../enemies/rules/statusTypes';
import type { Player } from '../../player/Player';
import { tauntPullDistance } from '../rules/taunt';
import type { SkillTaunt } from '../rules/skillTypes';
import type { SkillHooks } from './skillKind';

/**
 * Pulls enemies toward the player for a taunt (Provoke, Frenzy's pulses). It pushes through the
 * shared knockback status, so speed, wall and separation rules and the boss's quarter-size push
 * are the same as for every other push. Owns its status application so it never overwrites the
 * one its caller is filling.
 */
export class TauntPuller {
  private readonly application: StatusApplication = {
    durationMs: 0,
    strength: 0,
    sourceX: 0,
    sourceY: 0,
  };

  constructor(
    private readonly hooks: SkillHooks,
    private readonly player: Player,
  ) {}

  /**
   * Pulls `enemy` toward (`playerX`, `playerY`) by the taunt's distance for where it stands now,
   * never closer than the taunt's stop distance or the player's and enemy's radii together. An
   * enemy that would not move is left alone (a 0 px knockback would still stall it), and so is
   * one being pushed at `nowMs`: a new knockback would replace that push. The push
   * source is the enemy's own position moved 1 px farther from the player, so the
   * knockback (which pushes away from its source) points at the player. No allocation.
   */
  pull(enemy: Enemy, playerX: number, playerY: number, taunt: SkillTaunt, nowMs: number): void {
    if (enemy.statuses.isPushed(nowMs)) return;
    const dx = enemy.x - playerX;
    const dy = enemy.y - playerY;
    const distancePx = Math.sqrt(dx * dx + dy * dy);
    const pullPx = tauntPullDistance(
      distancePx,
      taunt,
      this.player.character.stats.radius + enemy.def.radius,
    );
    if (pullPx <= 0) return;
    const application = this.application;
    application.durationMs = 0;
    application.strength = pullPx;
    application.sourceX = enemy.x + dx / distancePx;
    application.sourceY = enemy.y + dy / distancePx;
    // A pull is not a push: STR's knockback bonus must not stretch it.
    this.hooks.pullEnemy(enemy, application);
  }
}
