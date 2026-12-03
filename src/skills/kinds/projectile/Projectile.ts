import Phaser from 'phaser';
import { MAX_PIERCE, type SkillDef, type SkillId } from '../../../data/skills';
import { createHitList } from '../../rules/hitList';
import type { SkillStats } from '../../rules/skillStats';
import { PROJECTILE_TEXTURE_KEYS } from '../../../shared/textureKeys';

/**
 * Pooled projectile: an Arcade sprite with a circular body. Used as the `classType` of the
 * projectile physics group, which adds it to the scene and gives it a body, so the constructor
 * only calls super.
 */
export class Projectile extends Phaser.Physics.Arcade.Sprite {
  /** The skill that fired it: credited with its hits in the damage tally. */
  sourceId: SkillId = 'fireBolt';
  /** Damage dealt per hit. */
  damage = 0;
  /** Enemies it can still hit; released when this reaches 0. */
  hitsLeft = 0;
  /** Where it was launched (px); range is measured from here. */
  startX = 0;
  startY = 0;
  /** Travel distance in px after which it is released. */
  range = 0;
  /** True for a bolt fired at the boss: it passes through regular enemies and hits only the boss. */
  bossOnly = false;

  private readonly hits = createHitList(MAX_PIERCE);

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, PROJECTILE_TEXTURE_KEYS.fireBolt);
  }

  /** Brings this pooled projectile to life at (x, y) with the skill's texture, body and stats, moving at (vx, vy) px/s. */
  launch(
    def: SkillDef,
    stats: SkillStats,
    x: number,
    y: number,
    vx: number,
    vy: number,
    bossOnly = false,
  ): void {
    this.setTexture(PROJECTILE_TEXTURE_KEYS[def.id]);
    this.enableBody(true, x, y, true, true);
    // After setTexture: offset centres the circle on the sprite (0 for generic 2r x 2r textures,
    // (4, 2) for the 16 x 12 Fire Bolt sprite). Whole pixels, so the body radius stays exact.
    (this.body as Phaser.Physics.Arcade.Body).setCircle(
      def.radius,
      this.width / 2 - def.radius,
      this.height / 2 - def.radius,
    );
    this.setDepth(2); // above enemies (player is 1)
    this.sourceId = def.id;
    this.damage = stats.damage;
    this.hitsLeft = stats.pierce;
    this.hits.clear();
    this.startX = x;
    this.startY = y;
    this.range = stats.range;
    this.bossOnly = bossOnly; // reset on every launch: pooled bolts are reused
    this.setVelocity(vx, vy);
    this.setRotation(Math.atan2(vy, vx)); // head first
  }

  /** True if this projectile already hit the enemy life `lifeId` (a bolt hits each enemy once). */
  hasHit(lifeId: number): boolean {
    return this.hits.has(lifeId);
  }

  /**
   * Records a hit on enemy life `lifeId` and counts it against the pierce; releases itself when no
   * hits are left. The list can only fill for bench bolts (1e9 hits), which are never real hits.
   */
  registerHit(lifeId: number): void {
    if (!this.hits.isFull()) this.hits.add(lifeId);
    this.hitsLeft--;
    if (this.hitsLeft <= 0) this.release();
  }

  /** Returns this projectile to the pool. disableBody (not just setActive) stops the body colliding. */
  release(): void {
    this.disableBody(true, true);
  }
}
