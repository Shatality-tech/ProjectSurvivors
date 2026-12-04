import Phaser from 'phaser';
import { ENEMY_ART } from '../data/art';
import { ENEMIES, type EnemyDef } from '../data/enemies';
import { FEEL } from '../data/feel';
import { STATUS_TUNING } from '../data/statuses';
import { applyDamage } from '../skills/rules/skillMath';
import { ENEMY_TEXTURE_KEYS } from '../shared/textureKeys';
import { EnemyStatuses } from './rules/EnemyStatuses';

/**
 * Pooled enemy: an Arcade sprite with a circular body. Used as the `classType` of the enemy
 * physics group, which adds it to the scene and gives it a body, so the constructor only calls super.
 */
export class Enemy extends Phaser.Physics.Arcade.Sprite {
  /** Type of the current life; walker until the first spawn. */
  def: EnemyDef = ENEMIES.walker;
  /** Current HP; set on spawn (def.hp or an override) and on recycle. */
  hp: number = ENEMIES.walker.hp;

  /** Id of the current life; a new one per spawn (not per recycle), so projectiles can tell lives apart. 0 until the first spawn. */
  lifeId = 0;

  /** Run-clock ms when the current flash started; -1 when not flashing. */
  flashStartMs = -1;

  /** How long the current flash lasts, in run-clock ms (the hit flash or a longer status flash). */
  flashDurationMs: number = FEEL.flashMs;

  /** True while the current flash is a skill's status flash (Provoke's red), false for the hit flash. */
  flashIsStatus = false;

  /**
   * True while this enemy is flying from a Bowling Bash launch: the enemy-vs-enemy collider skips
   * every pair with it, so it passes through the others. Set by the launch, cleared by
   * `EnemySystem.update` when the push ends, and on spawn and release.
   */
  passesThrough = false;

  /**
   * Speed and contact damage multiplier of an enraged stage boss (1 for everything else). Set by
   * `EnemySystem.spawnAt`, reset on every spawn.
   */
  enrageFactor = 1;

  /** Status timers of this pool slot; cleared on every spawn. */
  readonly statuses = new EnemyStatuses(STATUS_TUNING);

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'enemy-walker');
  }

  /** Brings this pooled enemy to life at (x, y) as the given type, with `hp` (default the type's HP). */
  spawn(def: EnemyDef, x: number, y: number, hp: number = def.hp): void {
    this.def = def;
    this.hp = hp;
    // A reused slot never starts white.
    this.flashStartMs = -1;
    this.flashDurationMs = FEEL.flashMs;
    this.flashIsStatus = false;
    this.passesThrough = false;
    this.enrageFactor = 1;
    this.statuses.clear();
    this.clearTint();
    this.setTexture(ENEMY_TEXTURE_KEYS[def.id]);
    this.setFlipX(false);
    this.enableBody(true, x, y, true, true);
    // After setTexture: the texture is the drawn size, so this offset centres the circle on the sprite.
    const bodyOffset = ENEMY_ART[def.id].size / 2 - def.radius;
    (this.body as Phaser.Physics.Arcade.Body).setCircle(def.radius, bodyOffset, bodyOffset);
    this.setVelocity(0, 0);
    // A slot recycled while it held its place must collide normally again.
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.immovable = false;
    body.pushable = true;
  }

  /** Applies damage; returns true if this hit took HP to 0. */
  takeDamage(amount: number): boolean {
    this.hp = applyDamage(this.hp, amount);
    return this.hp === 0;
  }

  /** Returns this enemy to the pool. disableBody (not just setActive) stops the body colliding. */
  release(): void {
    this.passesThrough = false;
    this.disableBody(true, true);
  }
}
