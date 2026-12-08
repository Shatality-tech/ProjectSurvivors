import type Phaser from 'phaser';
import { ENEMY_ART } from '../data/art';
import { STATUS_LOOKS } from '../data/statusLooks';
import type { Enemy } from '../enemies/Enemy';
import type { EnemySystem } from '../enemies/EnemySystem';
import { registerPool } from '../shared/poolRegistry';
import {
  ICE_BLOCK_TEXTURE_KEYS,
  SNARE_TEXTURE_KEYS,
  STATUS_ICON_KEYS,
  STUN_STAR_TEXTURE_KEYS,
} from '../shared/textureKeys';
import {
  headIconFor,
  NO_STATUS_TINT,
  sleepBobOffset,
  statusTintFor,
  stunStarFrame,
} from './rules/statusLooks';

/** Draw depths: snare under enemies (0) and gems, ice above enemies and the nova ring (0.6), icons above projectiles (2). */
const SNARE_DEPTH = -1;
const ICE_DEPTH = 0.7;
const HEAD_DEPTH = 3;

/**
 * Makes enemy statuses visible: a tint on the sprite, an ice block over it, a snare ring at its
 * feet and one icon over its head (stars, Zzz or the Provoke mark). Render only: it reads the
 * statuses and the run clock and changes no game state.
 *
 * Three hidden images are created per enemy pool slot (the boss slot included) and only shown,
 * moved and re-textured afterwards, so nothing is created per apply or per frame.
 */
export class StatusLookSystem {
  /** Head icon image per pool slot (same index as `enemies.members()`). */
  readonly heads: readonly Phaser.GameObjects.Image[];
  /** Ice block image per pool slot. */
  readonly bodies: readonly Phaser.GameObjects.Image[];
  /** Snare ring image per pool slot. */
  readonly feet: readonly Phaser.GameObjects.Image[];

  constructor(
    scene: Phaser.Scene,
    private readonly enemies: EnemySystem,
  ) {
    const slotCount = enemies.members().length;
    const heads: Phaser.GameObjects.Image[] = [];
    const bodies: Phaser.GameObjects.Image[] = [];
    const feet: Phaser.GameObjects.Image[] = [];
    for (let slot = 0; slot < slotCount; slot++) {
      heads.push(createHiddenImage(scene, STATUS_ICON_KEYS.provoke, HEAD_DEPTH, 1));
      bodies.push(createHiddenImage(scene, ICE_BLOCK_TEXTURE_KEYS.walker, ICE_DEPTH, 0.5));
      feet.push(createHiddenImage(scene, SNARE_TEXTURE_KEYS.walker, SNARE_DEPTH, 0.5));
    }
    this.heads = heads;
    this.bodies = bodies;
    this.feet = feet;
    registerPool({
      name: 'statusLooks',
      active: () => this.visibleCount(),
      total: () => this.totalCount(),
    });
  }

  /**
   * Refreshes every look for run-clock time `nowMs`. Runs on POST_UPDATE, after Arcade has written
   * the bodies back to the sprites, so the overlays sit on the enemy's drawn position. No allocation.
   */
  update(nowMs: number): void {
    const members = this.enemies.members();
    for (let slot = 0; slot < members.length; slot++) {
      const enemy = members[slot]!;
      const head = this.heads[slot]!;
      const body = this.bodies[slot]!;
      const foot = this.feet[slot]!;
      if (!enemy.active) {
        // Only touch what is shown, so idle slots cost nothing.
        if (head.visible) head.setVisible(false);
        if (body.visible) body.setVisible(false);
        if (foot.visible) foot.setVisible(false);
        continue;
      }
      applyStatusTint(enemy, nowMs);
      const enemyId = enemy.def.id;
      // Overlays follow the sprite scale (the elite and fused enemies are drawn bigger; 1 for the rest).
      const scale = enemy.scaleX;
      const halfSize = (ENEMY_ART[enemyId].size / 2) * scale;
      if (enemy.statuses.isActive('freeze', nowMs)) {
        showImage(body, ICE_BLOCK_TEXTURE_KEYS[enemyId], enemy.x, enemy.y);
        body.setScale(scale);
      } else if (body.visible) {
        body.setVisible(false);
      }
      if (enemy.statuses.isActive('root', nowMs)) {
        const snareY = enemy.y + halfSize - STATUS_LOOKS.snareRaisePx;
        showImage(foot, SNARE_TEXTURE_KEYS[enemyId], enemy.x, snareY);
        foot.setScale(scale);
      } else if (foot.visible) {
        foot.setVisible(false);
      }
      const icon = headIconFor(enemy.statuses, nowMs);
      if (icon === null) {
        if (head.visible) head.setVisible(false);
        continue;
      }
      const iconBottomY = enemy.y - halfSize - STATUS_LOOKS.headGapPx;
      if (icon === 'stunStars') {
        const frame = stunStarFrame(nowMs, STATUS_LOOKS.starFrameMs, STATUS_LOOKS.starFrameCount);
        showImage(head, STUN_STAR_TEXTURE_KEYS[frame]!, enemy.x, iconBottomY);
      } else if (icon === 'sleepZ') {
        const bob = sleepBobOffset(nowMs, STATUS_LOOKS.sleepBobPeriodMs, STATUS_LOOKS.sleepBobPx);
        showImage(head, STATUS_ICON_KEYS.sleep, enemy.x, iconBottomY + bob);
      } else {
        showImage(head, STATUS_ICON_KEYS.provoke, enemy.x, iconBottomY);
      }
    }
  }

  /** Number of overlay images currently shown (all three kinds). */
  visibleCount(): number {
    let count = 0;
    for (let slot = 0; slot < this.heads.length; slot++) {
      if (this.heads[slot]!.visible) count++;
      if (this.bodies[slot]!.visible) count++;
      if (this.feet[slot]!.visible) count++;
    }
    return count;
  }

  /** Overlay images created: three per enemy pool slot. */
  totalCount(): number {
    return this.heads.length * 3;
  }

  /** Drops the pool references; the display list destroys the images with the scene. */
  destroy(): void {
    (this.heads as Phaser.GameObjects.Image[]).length = 0;
    (this.bodies as Phaser.GameObjects.Image[]).length = 0;
    (this.feet as Phaser.GameObjects.Image[]).length = 0;
  }
}

/** A hidden image of `textureKey` at `depth` with origin (0.5, `originY`). */
function createHiddenImage(
  scene: Phaser.Scene,
  textureKey: string,
  depth: number,
  originY: number,
): Phaser.GameObjects.Image {
  return scene.add
    .image(0, 0, textureKey)
    .setOrigin(0.5, originY)
    .setDepth(depth)
    .setVisible(false);
}

/** Shows `image` with `textureKey` at (x, y). The texture is only swapped when it changes. */
function showImage(
  image: Phaser.GameObjects.Image,
  textureKey: string,
  x: number,
  y: number,
): void {
  if (image.texture.key !== textureKey) image.setTexture(textureKey);
  image.setPosition(x, y);
  if (!image.visible) image.setVisible(true);
}

/**
 * Sets the sprite's status tint, unless the white hit flash owns the tint right now (the flash
 * wins; FeelSystem clears it when it ends and the next call here brings the status tint back).
 * Written every frame instead of cached: setTint only writes four fields, and the sprite itself
 * stays the only record of its tint.
 */
function applyStatusTint(enemy: Enemy, nowMs: number): void {
  if (enemy.flashStartMs >= 0) return;
  const tint = statusTintFor(enemy.statuses, nowMs, STATUS_LOOKS.tints);
  if (tint === NO_STATUS_TINT) enemy.restoreTint();
  else enemy.setTint(tint);
}
