import type Phaser from 'phaser';
import { CHARGE_TUNING } from '../data/enemies';
import { CHARGE_LOOK } from '../data/feel';
import { STATUS_LOOKS } from '../data/statusLooks';
import type { EnemySystem } from '../enemies/EnemySystem';
import { registerPool } from '../shared/poolRegistry';
import { TEXTURE_KEYS } from '../shared/textureKeys';
import { NO_STATUS_TINT, statusTintFor } from './rules/statusLooks';

/** Above the enemies (0) so the line reads in a crowd, below the ice blocks (0.7), the player (1) and the damage numbers. */
const LINE_DEPTH = 0.5;

/** Length of the dash in px: the ground line is drawn this long. */
const DASH_LENGTH_PX = (CHARGE_TUNING.dashSpeed * CHARGE_TUNING.dashMs) / 1000;

/**
 * Temporary look of the charge wind-up: a red-orange tint pulse on the enemy and a thin ground line
 * along the locked dash direction. Render only. One hidden line image per enemy pool slot (same
 * index as `enemies.members()`), only shown and moved afterwards.
 */
export class ChargeLookSystem {
  private readonly lines: Phaser.GameObjects.Image[] = [];

  constructor(
    scene: Phaser.Scene,
    private readonly enemies: EnemySystem,
  ) {
    const slotCount = enemies.members().length;
    for (let slot = 0; slot < slotCount; slot++) {
      this.lines.push(
        scene.add
          .image(0, 0, TEXTURE_KEYS.launchBand)
          .setOrigin(0, 0.5)
          .setTint(CHARGE_LOOK.lineColor)
          .setAlpha(CHARGE_LOOK.lineAlpha)
          .setDepth(LINE_DEPTH)
          .setVisible(false),
      );
    }
    registerPool({
      name: 'chargeLines',
      active: () => this.visibleCount(),
      total: () => this.lines.length,
    });
  }

  /**
   * Refreshes the looks for run-clock time `nowMs`. Runs on POST_UPDATE right after the status
   * looks, so the pulse overrides the rest tint that frame. When a wind-up ends the status looks
   * restore the tint that same frame (they run first). No allocation.
   */
  update(nowMs: number): void {
    const members = this.enemies.members();
    for (let slot = 0; slot < members.length; slot++) {
      const enemy = members[slot]!;
      const line = this.lines[slot]!;
      if (!enemy.active || enemy.charge.phase !== 'windup') {
        if (line.visible) line.setVisible(false);
        continue;
      }
      const hasOtherTint =
        enemy.flashStartMs >= 0 ||
        statusTintFor(enemy.statuses, nowMs, STATUS_LOOKS.tints) !== NO_STATUS_TINT;
      if (!hasOtherTint) {
        const pulseOn = nowMs % CHARGE_LOOK.pulsePeriodMs < CHARGE_LOOK.pulsePeriodMs / 2;
        if (pulseOn) enemy.setTint(CHARGE_LOOK.pulseColor);
        else enemy.restoreTint();
      }
      line.setPosition(enemy.x, enemy.y);
      line.setRotation(Math.atan2(enemy.charge.dirY, enemy.charge.dirX));
      line.setDisplaySize(DASH_LENGTH_PX, CHARGE_LOOK.lineWidthPx);
      if (!line.visible) line.setVisible(true);
    }
  }

  /** Hides every line (the run ended). */
  hide(): void {
    for (let slot = 0; slot < this.lines.length; slot++) this.lines[slot]!.setVisible(false);
  }

  /** Number of lines currently shown. */
  visibleCount(): number {
    let count = 0;
    for (let slot = 0; slot < this.lines.length; slot++) {
      if (this.lines[slot]!.visible) count++;
    }
    return count;
  }

  /** Drops the pool references; the display list destroys the images with the scene. */
  destroy(): void {
    this.lines.length = 0;
  }
}
