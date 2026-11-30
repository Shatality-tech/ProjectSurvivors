import Phaser from 'phaser';

/** Creates an empty canvas texture `key` of `width` x `height` px. Throws if Phaser cannot create it. */
export function createCanvasTexture(
  textures: Phaser.Textures.TextureManager,
  key: string,
  width: number,
  height: number,
): Phaser.Textures.CanvasTexture {
  const texture = textures.createCanvas(key, width, height);
  if (texture === null) throw new Error(`Could not create the ${key} texture`);
  return texture;
}

/**
 * Uploads what was drawn on the canvas and switches the texture to NEAREST filtering, so pixel art
 * stays crisp. The filter must be set after `refresh()`: a refresh re-uploads the canvas with
 * LINEAR filtering while the game's antialias is on.
 */
export function uploadAsPixelArt(texture: Phaser.Textures.CanvasTexture): void {
  texture.refresh();
  texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

/** `0xRRGGBB` as a CSS colour string `#rrggbb`. */
export function cssColor(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}
