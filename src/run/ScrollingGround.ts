import Phaser from 'phaser';
import type { GroundId } from '../data/art';
import { GROUND_TEXTURE_KEYS } from '../shared/textureKeys';

/**
 * The endless field: one screen-sized TileSprite pinned to the camera, whose tile offset follows
 * the camera scroll, so the ground seems infinite without any world-sized object.
 */
export class ScrollingGround {
  private readonly tiles: Phaser.GameObjects.TileSprite;
  private shownTextureKey: string;

  constructor(
    scene: Phaser.Scene,
    private readonly camera: Phaser.Cameras.Scene2D.Camera,
    groundId: GroundId,
  ) {
    this.shownTextureKey = GROUND_TEXTURE_KEYS[groundId];
    this.tiles = scene.add
      .tileSprite(0, 0, scene.scale.width, scene.scale.height, this.shownTextureKey)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(-10);
  }

  /** Swaps the ground look (a new stage); the scroll position is kept. */
  setGround(groundId: GroundId): void {
    this.shownTextureKey = GROUND_TEXTURE_KEYS[groundId];
    this.tiles.setTexture(this.shownTextureKey);
  }

  /**
   * Key of the ground texture now shown (for `state().art`). Kept here because a TileSprite's own
   * `texture` is a private copy with another key.
   */
  get textureKey(): string {
    return this.shownTextureKey;
  }

  /** Starts following the camera scroll. Call once, after the camera follows the player. */
  followCamera(): void {
    this.camera.on(Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, this.syncToCamera);
  }

  /**
   * Stops following the camera. Call on scene shutdown: the camera's listeners outlive the scene's
   * objects. The TileSprite itself is destroyed with the scene.
   */
  stopFollowingCamera(): void {
    this.camera.off(Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, this.syncToCamera);
  }

  private readonly syncToCamera = (camera: Phaser.Cameras.Scene2D.Camera): void => {
    // Whole pixels keep the NEAREST ground tiles crisp and aligned with the roundPixels camera.
    this.tiles.tilePositionX = Math.round(camera.scrollX);
    this.tiles.tilePositionY = Math.round(camera.scrollY);
  };
}
