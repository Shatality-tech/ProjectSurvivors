import Phaser from 'phaser';
import { PULSE_RING_MS, SKILLS } from '../../../data/skills';
import type { Enemy } from '../../../enemies/Enemy';
import type { Player } from '../../../player/Player';
import type { Cooldown } from '../../rules/cooldown';
import type { SkillStats } from '../../rules/skillStats';
import type { EnemySystem } from '../../../enemies/EnemySystem';
import { TEXTURE_KEYS } from '../../../shared/textureKeys';

/** The Pulse skill: damages every enemy within its radius on a cooldown and flashes one pooled ring Image. */
export class PulseEmitter {
  private readonly ring: Phaser.GameObjects.Image;
  private visibleUntilMs = 0;
  /** Pulses fired this run (the emitter is rebuilt per run). */
  firedCount = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    private readonly enemies: EnemySystem,
    private readonly hitEnemy: (enemy: Enemy, damage: number) => void,
    private readonly isRunEnded: () => boolean,
  ) {
    this.ring = scene.add.image(0, 0, TEXTURE_KEYS.pulseRing).setDepth(0.6).setVisible(false);
  }

  /**
   * Runs from GameScene.update() after physics. Keeps the ring on the player while it is showing.
   * On a ticked frame with Pulse enabled, ready, and at least one enemy centre within `stats.range`,
   * it fires: every enemy in range takes `stats.damage` and the ring flashes. With no enemy in range
   * the cooldown stays ready. No allocation.
   */
  update(
    stats: SkillStats,
    cooldown: Cooldown,
    tickedFrames: number,
    nowMs: number,
    enabled: boolean,
  ): void {
    if (tickedFrames > 0 && enabled && cooldown.isReady(nowMs) && !this.isRunEnded()) {
      this.tryPulse(stats, cooldown, nowMs);
    }
    if (nowMs < this.visibleUntilMs) {
      const center = (this.player.body as Phaser.Physics.Arcade.Body).center;
      this.ring
        .setPosition(center.x, center.y)
        .setAlpha((this.visibleUntilMs - nowMs) / PULSE_RING_MS)
        .setVisible(true);
    } else {
      this.ring.setVisible(false);
    }
  }

  private tryPulse(stats: SkillStats, cooldown: Cooldown, nowMs: number): void {
    const rangeSquared = stats.range * stats.range;
    const targets = this.enemies.members();
    let anyInRange = false;
    for (let i = 0; i < targets.length && !anyInRange; i++) {
      const enemy = targets[i]!;
      if (!enemy.active) continue;
      const dx = enemy.x - this.player.x;
      const dy = enemy.y - this.player.y;
      anyInRange = dx * dx + dy * dy <= rangeSquared;
    }
    if (!anyInRange) return;
    cooldown.tryFire(nowMs);
    this.firedCount++;
    for (let i = 0; i < targets.length; i++) {
      if (this.isRunEnded()) break;
      const enemy = targets[i]!;
      if (!enemy.active) continue;
      const dx = enemy.x - this.player.x;
      const dy = enemy.y - this.player.y;
      if (dx * dx + dy * dy <= rangeSquared) this.hitEnemy(enemy, stats.damage);
    }
    // An Orbit or Pulse kill of the boss just ended the run: no ring on the frozen end frame.
    if (this.isRunEnded()) return;
    this.ring.setScale(stats.range / SKILLS.pulse.radius);
    this.visibleUntilMs = nowMs + PULSE_RING_MS;
  }

  /** Hides the ring and cancels its fade. */
  hideRing(): void {
    this.visibleUntilMs = 0;
    this.ring.setVisible(false);
  }

  /** Called from the scene's SHUTDOWN (plain images do not destroy themselves). */
  destroy(): void {
    this.ring.destroy();
  }
}
