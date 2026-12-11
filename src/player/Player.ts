import Phaser from 'phaser';
import type { CharacterDef } from '../data/characters';
import { PLAYER_STATUS_TUNING } from '../data/playerStatuses';
import { createHealth, type Health } from './rules/health';
import { createHitGate, type HitGate } from './rules/hitGate';
import { PlayerStatuses } from './rules/PlayerStatuses';
import { isRestActive, regenAmount, regenPerSecond, type RestRegen } from './rules/regen';
import { isInvincible } from '../run/runOverrides';
import { CHARACTER_TEXTURE_KEYS } from '../shared/textureKeys';

/**
 * The hero the human controls, built from the chosen character: an Arcade sprite with a circular
 * body, a move speed, HP and a short invulnerability window after each hit.
 */
export class Player extends Phaser.Physics.Arcade.Sprite {
  readonly health: Health;
  /**
   * Unit vector of the last non-zero movement direction (right at run start); cone skills aim
   * along it. Written by `PlayerController`.
   */
  aimX = 1;
  aimY = 0;
  /** True once the player has moved this run (a restart builds a new Player); Fire Wall aims by it. */
  movedOnce = false;
  /** Slow, stun, burn and curse put on the player by bosses. */
  readonly statuses = new PlayerStatuses(PLAYER_STATUS_TUNING);
  private moveSpeed: number;
  /** Multiplier on magic damage taken (burn ticks today); a card lowers it, 1 = unchanged. */
  private magicDamageTaken = 1;
  private readonly hitGate: HitGate;
  /** HP restored per second of run-clock time (Increase HP Recovery); 0 = none. */
  private hpRegenPerSecond = 0;
  /** Extra regeneration for staying unhurt (Tension Relax), or null. */
  private restRegen: RestRegen | null = null;
  /** Run-clock ms of the last damage that landed; 0 = never hit (counts from run start). */
  private lastDamagedMs = 0;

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

  /** Sets the multiplier on the magic damage taken. RangeError unless finite and >= 0. */
  setMagicDamageTaken(factor: number): void {
    if (!Number.isFinite(factor) || factor < 0) {
      throw new RangeError(`Invalid magic damage factor: ${factor}`);
    }
    this.magicDamageTaken = factor;
  }

  /** Sets the maximum HP (see `Health.setMaxHp`: a raise also heals by the difference). RangeError unless finite and > 0. */
  setMaxHp(maxHp: number): void {
    this.health.setMaxHp(maxHp);
  }

  /** Current hit window in ms (the character's base plus any bonus from skills). */
  get invulnerabilityMs(): number {
    return this.hitGate.windowMs;
  }

  /** Sets the hit window in ms; the last hit is kept. RangeError unless finite and >= 0. */
  setInvulnerabilityMs(windowMs: number): void {
    this.hitGate.setWindow(windowMs);
  }

  /** Sets the HP regenerated per second of run-clock time. RangeError unless finite and >= 0. */
  setHpRegen(hpPerSecond: number): void {
    if (!Number.isFinite(hpPerSecond) || hpPerSecond < 0) {
      throw new RangeError(`Invalid HP regeneration: ${hpPerSecond}`);
    }
    this.hpRegenPerSecond = hpPerSecond;
  }

  /** Sets the rest regeneration (null = none). */
  setRestRegen(rest: RestRegen | null): void {
    this.restRegen = rest;
  }

  /** True while the x3 rest regen is on at run-clock `nowMs` (Tension Relax owned and unhurt long enough). */
  isRestRegenActive(nowMs: number): boolean {
    return isRestActive(this.restRegen, nowMs - this.lastDamagedMs);
  }

  /** Current regeneration in HP per second at run-clock `nowMs`, rest bonus included. */
  regenPerSecondAt(nowMs: number): number {
    return regenPerSecond(this.hpRegenPerSecond, this.restRegen, nowMs - this.lastDamagedMs);
  }

  /**
   * Heals for `elapsedMs` of run-clock time at the regeneration of run-clock `nowMs`. HP stays
   * within the maximum and a dead player is not healed (`Health.heal`). Ignores the test
   * invincibility flag.
   */
  regenerate(elapsedMs: number, nowMs: number): void {
    // The whole tick heals at the rate at its end; a tick is 1 to a few frames, so this is accepted.
    const hpPerSecond = this.regenPerSecondAt(nowMs);
    if (hpPerSecond <= 0) return;
    this.health.heal(regenAmount(hpPerSecond, elapsedMs));
  }

  /**
   * True if a hit at `nowMs` would land: the test invincibility flag is off and the hit window is
   * not open. Lets the combat code decide things (like starting Endure) before it applies damage.
   */
  canTakeHit(nowMs: number): boolean {
    return !isInvincible() && !this.hitGate.isInvulnerable(nowMs);
  }

  /**
   * Applies damage unless the test invincibility flag is on or the hit window is still open.
   * `nowMs` is run-clock time. Returns true if HP changed.
   */
  tryDamage(amount: number, nowMs: number): boolean {
    if (isInvincible()) return false;
    if (!this.hitGate.tryHit(nowMs)) return false;
    this.health.damage(amount);
    this.lastDamagedMs = nowMs;
    return true;
  }

  /**
   * Delivers every burn tick due at `nowMs` straight to HP: no DEF or VIT cut, no hit window, no
   * hurt reaction. The test invincibility flag blocks it. A tick is damage, so it resets the rest
   * regeneration timer. Returns the HP lost. No allocation.
   */
  takeStatusTicks(nowMs: number): number {
    let lost = 0;
    let tick = this.statuses.takeDueBurnTick(nowMs);
    while (tick > 0) {
      if (!isInvincible()) {
        // Burn is the Fire Wall's fire: magic damage, so the card factor applies.
        const damage = tick * this.magicDamageTaken;
        this.health.damage(damage);
        this.lastDamagedMs = nowMs;
        lost += damage;
      }
      tick = this.statuses.takeDueBurnTick(nowMs);
    }
    return lost;
  }

  /** Ends every status on the player (restart, stage clear, stage jump). */
  clearStatuses(): void {
    this.statuses.clear();
  }

  /**
   * Starts the hit window without any damage: a contact hit that was blocked (Counter Attack).
   * `lastDamagedMs` is left alone, so a block does not reset Tension Relax's rest timer. Call it
   * only for a hit `canTakeHit` allowed.
   */
  blockHit(nowMs: number): void {
    this.hitGate.tryHit(nowMs);
  }

  /** True while inside the hit window (not the test invincibility flag). */
  isInvulnerable(nowMs: number): boolean {
    return this.hitGate.isInvulnerable(nowMs);
  }
}
