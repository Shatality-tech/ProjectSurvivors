import type Phaser from 'phaser';
import { BOSS_LOOK } from '../data/feel';
import type { EnemySystem } from '../enemies/EnemySystem';
import { runningSkill, shellActive } from '../enemies/rules/bossMachine';
import { TEXTURE_KEYS } from '../shared/textureKeys';

/** Just below the enemies (0), so the glow sits behind the boss sprite. */
const GLOW_DEPTH = -0.1;

/**
 * Temporary look of the boss's self skills: a glow behind the boss, a gold pulse while the Golden
 * Shell telegraphs, steady gold while the shell is up, and a red pulse while Power Up telegraphs.
 * Render only. One image (not a pool: it is only shown and moved), separate from the boss sprite so
 * it never fights the hit flash or status tints.
 */
export class BossLooks {
  private readonly glow: Phaser.GameObjects.Image;

  constructor(
    scene: Phaser.Scene,
    private readonly enemies: EnemySystem,
  ) {
    this.glow = scene.add
      .image(0, 0, TEXTURE_KEYS.bonusGlow)
      .setDepth(GLOW_DEPTH)
      .setAlpha(BOSS_LOOK.glowAlpha)
      .setDisplaySize(BOSS_LOOK.glowSizePx, BOSS_LOOK.glowSizePx)
      .setVisible(false);
  }

  /** Refreshes the glow for run-clock time `nowMs`. Runs on POST_UPDATE, after the bodies are written back. No allocation. */
  update(nowMs: number): void {
    const boss = this.enemies.boss;
    const brain = boss.brain;
    if (!boss.active || brain === null || brain.def === null) {
      this.hide();
      return;
    }
    const skill = runningSkill(brain);
    const pulseOn = nowMs % BOSS_LOOK.glowPulsePeriodMs < BOSS_LOOK.glowPulsePeriodMs / 2;
    if (brain.state === 'telegraph' && skill?.kind === 'self') {
      const color =
        skill.effect === 'shell' ? BOSS_LOOK.glowShellColor : BOSS_LOOK.glowPowerUpColor;
      this.show(boss.x, boss.y, color, pulseOn);
    } else if (shellActive(brain, nowMs)) {
      this.show(boss.x, boss.y, BOSS_LOOK.glowShellColor, true);
    } else {
      this.hide();
    }
  }

  /** Hides the glow (the run ended). */
  hide(): void {
    if (this.glow.visible) this.glow.setVisible(false);
  }

  /** Drops the image reference; the display list destroys it with the scene. */
  destroy(): void {
    this.glow.setVisible(false);
  }

  private show(x: number, y: number, color: number, visible: boolean): void {
    this.glow.setPosition(x, y);
    this.glow.setTint(color);
    this.glow.setVisible(visible);
  }
}
