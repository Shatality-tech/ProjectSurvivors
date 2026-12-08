import Phaser from 'phaser';
import { GEM } from '../data/gems';
import { registerPool } from '../shared/poolRegistry';
import { Gem } from './Gem';
import type { Player } from '../player/Player';
import { chaseVelocity } from '../enemies/rules/enemyMotion';
import type { Vec2 } from '../shared/vec2';
import { findOldestActive } from '../shared/pooling';
import { FRAME_MS } from '../run/rules/runClock';
import { isPickupEnabled } from '../run/runOverrides';
import { TEXTURE_KEYS } from '../shared/textureKeys';

/** Owns the XP gem pool: drops, magnet movement and collection. Gems have no physics bodies. */
export class GemSystem {
  readonly group: Phaser.GameObjects.Group;
  private nextSpawnOrder = 0;
  /** Magnet radius in px (character base times the Magnet passive). */
  private radius: number;
  private radiusSquared: number;
  /** A gem is collected when its centre is this close to the player's (player + gem radius). */
  private readonly collectRadiusSquared: number;
  private readonly scratch: Vec2 = { x: 0, y: 0 };

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    poolSize: number,
  ) {
    const stats = player.character.stats;
    this.radius = stats.gemPickupRadius;
    this.radiusSquared = stats.gemPickupRadius * stats.gemPickupRadius;
    const collectRadius = stats.radius + GEM.radius;
    this.collectRadiusSquared = collectRadius * collectRadius;
    this.group = scene.add.group({ classType: Gem, maxSize: poolSize });
    // Two loops on purpose: a get-then-release loop would hand back the same member every time.
    for (let i = 0; i < poolSize; i++) {
      this.group.create(0, 0, TEXTURE_KEYS.gem, undefined, false, false);
    }
    const members = this.members();
    for (let i = 0; i < members.length; i++) members[i]!.release();
    registerPool({
      name: 'gems',
      active: () => this.group.countActive(true),
      total: () => this.group.getLength(),
    });
  }

  /**
   * Drops a gem worth `xp` at (x, y). xp <= 0 drops nothing. With a full pool the XP is added to
   * the oldest active gem instead, so no XP is lost.
   */
  drop(x: number, y: number, xp: number): void {
    if (xp <= 0) return;
    const gem = this.group.getFirstDead(false) as Gem | null;
    if (gem !== null) {
      gem.drop(x, y, xp, this.nextSpawnOrder++);
      return;
    }
    const members = this.members();
    const oldestIndex = findOldestActive(members);
    if (oldestIndex !== -1) members[oldestIndex]!.xp += xp;
  }

  /**
   * Runs from GameScene.update() with the number of run-clock frames that just ticked, so gem
   * speed follows game time and not the display refresh rate. Per tick, gems within the pickup
   * radius become attracted, and attracted gems fly toward the player at GEM.speed (clamped so a
   * gem never overshoots the player). Does nothing while pickup is disabled. No allocation.
   */
  update(tickedFrames: number): void {
    if (!isPickupEnabled()) return;
    const playerX = this.player.x;
    const playerY = this.player.y;
    const members = this.members();
    const stepLength = (GEM.speed * FRAME_MS) / 1000;
    for (let tick = 0; tick < tickedFrames; tick++) {
      for (let i = 0; i < members.length; i++) {
        const gem = members[i]!;
        if (!gem.active) continue;
        const dx = playerX - gem.x;
        const dy = playerY - gem.y;
        const distanceSquared = dx * dx + dy * dy;
        if (!gem.attracted && distanceSquared <= this.radiusSquared) gem.attracted = true;
        if (!gem.attracted) continue;
        if (distanceSquared <= stepLength * stepLength) {
          gem.setPosition(playerX, playerY);
        } else {
          chaseVelocity(gem.x, gem.y, playerX, playerY, stepLength, this.scratch);
          gem.x += this.scratch.x;
          gem.y += this.scratch.y;
        }
      }
    }
  }

  /**
   * Makes every active gem fly to the player as if it were inside the pickup radius (the gem
   * vacuum). They are collected by `collect` like any attracted gem, so with pickup off they wait.
   */
  attractAll(): void {
    const members = this.members();
    for (let i = 0; i < members.length; i++) {
      if (members[i]!.active) members[i]!.attracted = true;
    }
  }

  /** Releases every gem touching the player and returns their total XP. Call after physics. */
  collect(): number {
    if (!isPickupEnabled()) return 0;
    const playerX = this.player.x;
    const playerY = this.player.y;
    const members = this.members();
    let xp = 0;
    for (let i = 0; i < members.length; i++) {
      const gem = members[i]!;
      if (!gem.active) continue;
      const dx = gem.x - playerX;
      const dy = gem.y - playerY;
      if (dx * dx + dy * dy <= this.collectRadiusSquared) {
        xp += gem.xp;
        gem.release();
      }
    }
    return xp;
  }

  /**
   * Releases every active gem and returns their total XP. Ignores the pickup switch: the stage
   * clear credits every gem on the field.
   */
  releaseAll(): number {
    const members = this.members();
    let xp = 0;
    for (let i = 0; i < members.length; i++) {
      const gem = members[i]!;
      if (!gem.active) continue;
      xp += gem.xp;
      gem.release();
    }
    return xp;
  }

  /** Distance in px within which gems start flying to the player. */
  get pickupRadius(): number {
    return this.radius;
  }

  /** Sets the magnet radius in px (Magnet passive). RangeError unless finite and > 0. */
  setPickupRadius(pixels: number): void {
    if (!Number.isFinite(pixels) || pixels <= 0) {
      throw new RangeError(`Invalid pickup radius: ${pixels}`);
    }
    this.radius = pixels;
    this.radiusSquared = pixels * pixels;
  }

  /** Gems on the ground. */
  activeCount(): number {
    return this.group.countActive(true);
  }

  /** Pool size. */
  totalCount(): number {
    return this.group.getLength();
  }

  /** Sum of the XP of all active gems. For `state()` only. */
  xpTotal(): number {
    const members = this.members();
    let total = 0;
    for (let i = 0; i < members.length; i++) {
      if (members[i]!.active) total += members[i]!.xp;
    }
    return total;
  }

  /** Called from the scene's SHUTDOWN. Destroys the pool (a plain group does not destroy its children on its own). */
  destroy(): void {
    this.group.destroy(true);
  }

  private members(): Gem[] {
    return this.group.getChildren() as Gem[];
  }
}
