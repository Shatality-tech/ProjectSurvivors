import Phaser from 'phaser';
import { TEXTURE_KEYS } from '../shared/textureKeys';

/**
 * The endless field: one screen-sized TileSprite pinned to the camera, whose tile offset follows
 * the camera scroll, so the ground seems infinite without any world-sized object.
 */
export class ScrollingGround {
  private readonly tiles: Phaser.GameObjects.TileSprite;

  constructor(
    scene: Phaser.Scene,
    private readonly camera: Phaser.Cameras.Scene2D.Camera,
  ) {
    this.tiles = scene.add
      .tileSprite(0, 0, scene.scale.width, scene.scale.height, TEXTURE_KEYS.ground)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(-10);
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
