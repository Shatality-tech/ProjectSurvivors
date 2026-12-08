import type Phaser from 'phaser';
import { FEEL } from '../data/feel';
import type { Enemy } from '../enemies/Enemy';
import { isEffectActive, statusFlashAllowed } from './rules/feel';
import type { EnemySystem } from '../enemies/EnemySystem';

/**
 * Enemy hit flash (run clock) and the player-hurt camera shake (Phaser's frame delta). Render-only:
 * nothing here touches physics, the run clock or the seeded RNG. Phaser's shake uses Math.random
 * internally; that never reaches game logic.
 */
export class FeelSystem {
  constructor(
    private readonly camera: Phaser.Cameras.Scene2D.Camera,
    private readonly enemies: EnemySystem,
  ) {}

  /** Starts (or restarts) the white hit flash on `enemy` at run-clock time `nowMs`; it replaces a status flash. */
  flashEnemy(enemy: Enemy, nowMs: number): void {
    enemy.flashStartMs = nowMs;
    enemy.flashDurationMs = FEEL.flashMs;
    enemy.flashIsStatus = false;
    enemy.setTintFill(FEEL.flashColor);
  }

  /**
   * Starts (or restarts) a flash in `color` that lasts `FEEL.statusFlashMs`, for an enemy a skill
   * marked (Provoke). Does nothing while a damage flash is active: the hit flash wins.
   */
  flashEnemyStatus(enemy: Enemy, nowMs: number, color: number): void {
    const damageFlashActive =
      enemy.flashStartMs >= 0 &&
      !enemy.flashIsStatus &&
      isEffectActive(enemy.flashStartMs, enemy.flashDurationMs, nowMs);
    if (!statusFlashAllowed(damageFlashActive)) return;
    enemy.flashStartMs = nowMs;
    enemy.flashDurationMs = FEEL.statusFlashMs;
    enemy.flashIsStatus = true;
    enemy.setTintFill(color);
  }

  /** Clears the flash of enemies whose flash window (80 ms hit, 200 ms status) is over. No allocation. */
  update(nowMs: number): void {
    const members = this.enemies.members();
    for (let i = 0; i < members.length; i++) {
      const enemy = members[i]!;
      if (!enemy.active || enemy.flashStartMs < 0) continue;
      if (!isEffectActive(enemy.flashStartMs, enemy.flashDurationMs, nowMs)) {
        enemy.restoreTint();
        enemy.flashStartMs = -1;
        enemy.flashIsStatus = false;
      }
    }
  }

  /** Number of active enemies currently in a status flash (Provoke's red). */
  statusFlashingCount(): number {
    const members = this.enemies.members();
    let count = 0;
    for (let i = 0; i < members.length; i++) {
      const enemy = members[i]!;
      if (enemy.active && enemy.flashStartMs >= 0 && enemy.flashIsStatus) count++;
    }
    return count;
  }

  /** Number of active enemies currently drawn with a tint fill, white or status (the visible state). */
  flashingCount(): number {
    const members = this.enemies.members();
    let count = 0;
    for (let i = 0; i < members.length; i++) {
      const enemy = members[i]!;
      if (enemy.active && enemy.tintFill) count++;
    }
    return count;
  }

  /** Shakes the camera for the player-hurt feedback. */
  hurtShake(): void {
    this.camera.shake(FEEL.hurtShakeMs, FEEL.hurtShakeIntensity);
  }

  /** Stops any shake at once (offset back to 0), so a frozen frame is never left offset. */
  stopShake(): void {
    this.camera.shakeEffect.reset();
  }

  /** True while a camera shake is in progress. */
  get shaking(): boolean {
    return this.camera.shakeEffect.isRunning;
  }
}
