import Phaser from 'phaser';
import type { CharacterDef } from '../data/characters';
import { createHealth, type Health } from './rules/health';
import { createHitGate, type HitGate } from './rules/hitGate';
import { isInvincible } from '../run/runOverrides';
import { CHARACTER_TEXTURE_KEYS } from '../shared/textureKeys';

/**
 * The hero the human controls, built from the chosen character: an Arcade sprite with a circular
 * body, a move speed, HP and a short invulnerability window after each hit.
 */
export class Player extends Phaser.Physics.Arcade.Sprite {
  readonly health: Health;
  private moveSpeed: number;
  private readonly hitGate: HitGate;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    readonly character: CharacterDef,
  ) {
    super(scene, x, y, CHARACTER_TEXTURE_KEYS[character.id]);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    const { stats, art } = character;
    // The texture is art.size wide, so offset the circle to keep it centred on the sprite.
    const bodyOffset = art.size / 2 - stats.radius;
    (this.body as Phaser.Physics.Arcade.Body).setCircle(stats.radius, bodyOffset, bodyOffset);
    this.health = createHealth(stats.maxHp);
    this.moveSpeed = stats.speed;
    this.hitGate = createHitGate(stats.invulnerabilityMs);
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
