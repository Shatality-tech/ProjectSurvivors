import Phaser from 'phaser';
import { PLAYER } from '../data/player';
import { createHealth, type Health } from '../logic/health';
import { createHitGate, type HitGate } from '../logic/hitGate';
import { isInvincible } from '../systems/invincibility';

export class Player extends Phaser.Physics.Arcade.Sprite {
  readonly health: Health;
  private moveSpeed: number = PLAYER.speed;
  private readonly hitGate: HitGate = createHitGate(PLAYER.invulnerabilityMs);

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'player');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    (this.body as Phaser.Physics.Arcade.Body).setCircle(PLAYER.radius);
    this.health = createHealth(PLAYER.maxHp);
  }

  /** Current move speed in px/s (base speed times the Swiftness modifier). */
  get speed(): number {
    return this.moveSpeed;
  }

  /** Sets the move speed in px/s. RangeError unless finite and > 0. */
  setMoveSpeed(pixelsPerSecond: number): void {
    if (!Number.isFinite(pixelsPerSecond) || pixelsPerSecond <= 0) {
      throw new RangeError(`Invalid move speed: ${pixelsPerSecond}`);
    }
    this.moveSpeed = pixelsPerSecond;
  }

  /**
   * Applies damage unless the test invincibility flag is on or the hit window is still open.
   * `nowMs` is run-clock time. Returns true if HP changed.
   */
  tryDamage(amount: number, nowMs: number): boolean {
    if (isInvincible()) return false;
    if (!this.hitGate.tryHit(nowMs)) return false;
    this.health.damage(amount);
    return true;
  }

  /** True while inside the hit window (not the test invincibility flag). */
  isInvulnerable(nowMs: number): boolean {
    return this.hitGate.isInvulnerable(nowMs);
  }
}
