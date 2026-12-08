import type Phaser from 'phaser';
import { TEXTURE_KEYS } from '../shared/textureKeys';
import { createCanvasTexture, uploadAsPixelArt } from './canvasTexture';

/** Size in px of every pickup texture and of the chest. */
const PICKUP_SIZE = 16;
const CHEST_WIDTH = 24;
const CHEST_HEIGHT = 20;

const OUTLINE = '#1a1a1a';

/**
 * Draws the temporary looks of the floor pickups (a red vial, a green berry, a blue vial, a brown
 * book, a cyan swirl) and the brown-gold treasure chest, from rectangles and circles, so they stay
 * crisp. No asset files; real item art comes with phase 40.
 */
export function createPickupTextures(textures: Phaser.Textures.TextureManager): void {
  drawVial(textures, TEXTURE_KEYS.pickupRedPotion, '#d83a3a');
  drawVial(textures, TEXTURE_KEYS.pickupAwakeningPotion, '#3a7ad8');
  drawBerry(textures);
  drawBook(textures);
  drawSwirl(textures);
  drawChest(textures);
}

/** A potion vial: dark outline, a coloured body and a pale cork. */
function drawVial(textures: Phaser.Textures.TextureManager, key: string, liquid: string): void {
  const texture = createCanvasTexture(textures, key, PICKUP_SIZE, PICKUP_SIZE);
  const context = texture.getContext();
  context.fillStyle = OUTLINE;
  context.fillRect(5, 1, 6, 4); // neck
  context.fillRect(2, 5, 12, 10); // body
  context.fillStyle = '#e8d8b0';
  context.fillRect(6, 2, 4, 2); // cork
  context.fillStyle = liquid;
  context.fillRect(3, 6, 10, 8);
  context.fillStyle = '#ffffff';
  context.fillRect(4, 7, 2, 3); // glint
  uploadAsPixelArt(texture);
}

/** The Yggdrasil Berry: a green round berry with a leaf. */
function drawBerry(textures: Phaser.Textures.TextureManager): void {
  const texture = createCanvasTexture(
    textures,
    TEXTURE_KEYS.pickupYggdrasilBerry,
    PICKUP_SIZE,
    PICKUP_SIZE,
  );
  const context = texture.getContext();
  context.fillStyle = OUTLINE;
  context.beginPath();
  context.arc(8, 9, 7, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#4cc04c';
  context.beginPath();
  context.arc(8, 9, 6, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#b8f0a0';
  context.fillRect(5, 6, 2, 2); // glint
  context.fillStyle = '#2e8a2e';
  context.fillRect(8, 1, 5, 3); // leaf
  uploadAsPixelArt(texture);
}

/** The Battle Manual: a brown book with a gold clasp. */
function drawBook(textures: Phaser.Textures.TextureManager): void {
  const texture = createCanvasTexture(
    textures,
    TEXTURE_KEYS.pickupBattleManual,
    PICKUP_SIZE,
    PICKUP_SIZE,
  );
  const context = texture.getContext();
  context.fillStyle = OUTLINE;
  context.fillRect(2, 1, 12, 14);
  context.fillStyle = '#8a5a2c';
  context.fillRect(3, 2, 10, 12);
  context.fillStyle = '#e8d8b0';
  context.fillRect(4, 3, 1, 10); // pages
  context.fillStyle = '#e8c040';
  context.fillRect(7, 6, 4, 4); // clasp
  uploadAsPixelArt(texture);
}

/** The gem vacuum: a cyan swirl of two arcs around a bright centre. */
function drawSwirl(textures: Phaser.Textures.TextureManager): void {
  const texture = createCanvasTexture(
    textures,
    TEXTURE_KEYS.pickupGemVacuum,
    PICKUP_SIZE,
    PICKUP_SIZE,
  );
  const context = texture.getContext();
  context.lineWidth = 2;
  context.strokeStyle = OUTLINE;
  context.beginPath();
  context.arc(8, 8, 6, 0, Math.PI * 1.5);
  context.stroke();
  context.strokeStyle = '#40e0f0';
  context.beginPath();
  context.arc(8, 8, 5, 0.2, Math.PI * 1.3);
  context.stroke();
  context.beginPath();
  context.arc(8, 8, 2, 0, Math.PI * 2);
  context.stroke();
  context.fillStyle = '#ffffff';
  context.fillRect(7, 7, 2, 2);
  uploadAsPixelArt(texture);
}

/** The treasure chest: a brown box with a gold band and lock. */
function drawChest(textures: Phaser.Textures.TextureManager): void {
  const texture = createCanvasTexture(textures, TEXTURE_KEYS.chest, CHEST_WIDTH, CHEST_HEIGHT);
  const context = texture.getContext();
  context.fillStyle = OUTLINE;
  context.fillRect(0, 2, CHEST_WIDTH, CHEST_HEIGHT - 2);
  context.fillStyle = '#9a6a30';
  context.fillRect(1, 3, CHEST_WIDTH - 2, 7); // lid
  context.fillStyle = '#7a4a20';
  context.fillRect(1, 11, CHEST_WIDTH - 2, 8); // base
  context.fillStyle = '#e8c040';
  context.fillRect(1, 9, CHEST_WIDTH - 2, 2); // band
  context.fillRect(10, 8, 4, 5); // lock
  uploadAsPixelArt(texture);
}
