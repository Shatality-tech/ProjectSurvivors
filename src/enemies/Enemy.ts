import Phaser from 'phaser';
import { ENEMY_ART } from '../data/art';
import { ENEMIES, type EnemyDef } from '../data/enemies';
import { FEEL } from '../data/feel';
import { STATUS_TUNING } from '../data/statuses';
import { applyDamage } from '../skills/rules/skillMath';
import { ENEMY_TEXTURE_KEYS } from '../shared/textureKeys';
import { BossBrain } from './rules/bossMachine';
import type { BreakBar } from './rules/breakBar';
import { ChargeState } from './rules/chargeBehaviour';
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

  /** Merges this life took at the alive cap, 0..4; reset on spawn, kept through a recycle. */
  fuses = 0;

  /** Start HP of this life (an elite's x8 included) plus the HP added by fuses; `state().elite.maxHp` reads it. */
  maxHp = 0;

  /** The tint this life rests on (a per-type tint from `ENEMY_ART`, like the Golden Thief Bug's gold, or the elite's gold), or null for none; `restoreTint` brings it back. */
  baseTint: number | null = null;

  /** True for a wave event member; stays for the life (a recycle or fuse keeps it). The spawner's cap ignores these. */
  fromEvent = false;

  /** True for a crossing swarm member: it runs along (`crossDirX`, `crossDirY`) and leaves past the recycle radius. */
  crossing = false;

  /** Unit crossing direction; only read while `crossing`. */
  crossDirX = 0;
  crossDirY = 0;

  /** True for a boss skill's summon: it never fuses and counts toward the skill's alive cap. Reset on spawn, kept through a recycle. */
  summoned = false;

  /** Skill machine state; only the boss slot has one (set by EnemySystem), every other enemy has null. */
  brain: BossBrain | null = null;

  /** Break bar; only the boss slot has one (set by EnemySystem), every other enemy has null. */
  breakBar: BreakBar | null = null;

  /** Status timers of this pool slot; cleared on every spawn. */
  readonly statuses = new EnemyStatuses(STATUS_TUNING);

  /** Charge cycle state; only enemies whose def has `behaviour === 'charge'` step it. Reset on spawn and recycle. */
  readonly charge = new ChargeState();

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
    this.statuses.resetBreak();
    this.breakBar?.reset();
    this.charge.reset();
    this.maxHp = hp;
    this.fuses = 0;
    this.baseTint = null;
    this.fromEvent = false;
    this.summoned = false;
    this.crossing = false;
    this.crossDirX = 0;
    this.crossDirY = 0;
    this.clearTint();
    const restingTint = ENEMY_ART[def.id].tint;
    if (restingTint !== undefined) {
      this.baseTint = restingTint;
      this.setTint(restingTint);
    }
    this.setScale(1);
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

  /**
   * Turns this freshly spawned enemy into the stage elite: scaled up, tinted and given `eliteDef`,
   * a copy of its def with the radius scaled too (built once by EnemySystem, so nothing allocates here). Every hit check reads `def.radius`, so the scaled copy makes skills
   * reach the bigger body without touching each of them. Arcade rescales the circle body from the
   * sprite scale (its offset scales as well), so the body is not rebuilt here. Call right after
   * `spawn`; the next `spawn` resets all of it.
   */
  makeElite(eliteDef: EnemyDef, scale: number, tint: number): void {
    this.baseTint = tint;
    this.setScale(scale);
    this.def = eliteDef;
    this.setTint(tint);
  }

  /**
   * Folds one more spawn into this enemy: `baseHp` more current and max HP (damage taken stays),
   * `fusedDef` (the def for the new fuse count, radius scaled) and the matching sprite `scale`.
   * Arcade rescales the circle body from the sprite scale, like `makeElite`. `StrikeLaunch`
   * caches `def.radius` at launch, so an enemy fused mid-launch keeps its old radius for that launch.
   */
  fuse(fusedDef: EnemyDef, scale: number, baseHp: number): void {
    this.hp += baseHp;
    this.maxHp += baseHp;
    this.fuses++;
    this.def = fusedDef;
    this.setScale(scale);
  }

  /** Marks this freshly spawned enemy as a wave event member. */
  markFromEvent(): void {
    this.fromEvent = true;
  }

  /** Makes this freshly spawned enemy cross along the unit direction (`dirX`, `dirY`). */
  startCrossing(dirX: number, dirY: number): void {
    this.crossing = true;
    this.crossDirX = dirX;
    this.crossDirY = dirY;
  }

  /** Back to the resting tint after a flash or status tint: the type's or elite's gold, else none. */
  restoreTint(): void {
    if (this.baseTint === null) this.clearTint();
    else this.setTint(this.baseTint);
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
