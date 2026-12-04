import Phaser from 'phaser';
import { ENEMY_ART, SHEET } from '../../../data/art';
import { enemyArtList } from '../../../enemies/enemyQueries';
import { facingOf } from '../../../player/rules/facing';
import type { GameScene } from '../../../run/GameScene';
import { REGISTRY_KEYS } from '../../../shared/registryKeys';
import {
  CHARACTER_TEXTURE_KEYS,
  ENEMY_TEXTURE_KEYS,
  GROUND_TEXTURE_KEYS,
  PROJECTILE_TEXTURE_KEYS,
  TEXTURE_KEYS,
} from '../../../shared/textureKeys';
import type { ArtState } from '../types';

/** Texture keys whose NEAREST filter `state().art.nearest` checks. */
const ART_TEXTURE_KEYS = [
  ...Object.values(CHARACTER_TEXTURE_KEYS),
  ...Object.values(ENEMY_TEXTURE_KEYS),
  TEXTURE_KEYS.orbitBlade,
  PROJECTILE_TEXTURE_KEYS.fireBolt,
  ...Object.values(GROUND_TEXTURE_KEYS),
  TEXTURE_KEYS.gem,
];

/** True if every art texture uses NEAREST (the WebGL texture's magFilter, or scaleMode on Canvas). */
function allArtTexturesNearest(game: Phaser.Game): boolean {
  const renderer = game.renderer;
  const gl = (renderer as Phaser.Renderer.WebGL.WebGLRenderer).gl as
    WebGLRenderingContext | undefined;
  for (const key of ART_TEXTURE_KEYS) {
    const source = game.textures.get(key).source[0]!;
    const isNearest =
      gl !== undefined
        ? source.glTexture !== null && source.glTexture.magFilter === gl.NEAREST
        : source.scaleMode === Phaser.ScaleModes.NEAREST;
    if (!isNearest) return false;
  }
  return true;
}

/** RGB int of pixel (0, 0) of the ground texture the run shows now (it follows the stage). */
function readGroundSample(game: Phaser.Game, scene: GameScene): number {
  const texture = game.textures.get(scene.ground.textureKey) as Phaser.Textures.CanvasTexture;
  const [red, green, blue] = texture.getContext().getImageData(0, 0, 1, 1).data;
  return (red! << 16) | (green! << 8) | blue!;
}

/** Builds `state().art`. Allocates: state only. */
export function buildArtState(game: Phaser.Game, scene: GameScene): ArtState {
  const sourceFrames = game.registry.get(REGISTRY_KEYS.artSourceFrames) as Record<string, number>;
  const sprites: ArtState['sprites'] = [];
  const bodies: ArtState['bodies'] = [];
  const player = scene.player;
  const playerBody = player.body as Phaser.Physics.Arcade.Body;
  sprites.push({
    kind: 'player',
    x: player.x,
    y: player.y,
    texture: player.texture.key,
    sourceFrame: sourceFrames[player.texture.key] ?? -1,
    displayWidth: player.displayWidth,
    rotation: player.rotation,
    flipX: player.flipX,
    facing: facingOf(player.flipX, player.character.art.facesRight),
  });
  bodies.push({
    kind: 'player',
    radius: playerBody.halfWidth,
    centreOffset: Math.hypot(playerBody.center.x - player.x, playerBody.center.y - player.y),
  });
  for (const enemy of enemyArtList(scene.enemies)) {
    sprites.push({
      kind: enemy.kind,
      x: enemy.x,
      y: enemy.y,
      texture: enemy.texture,
      sourceFrame: sourceFrames[enemy.texture] ?? -1,
      displayWidth: enemy.displayWidth,
      rotation: enemy.rotation,
      flipX: enemy.flipX,
      facing: facingOf(enemy.flipX, ENEMY_ART[enemy.kind].facesRight),
    });
    bodies.push({ kind: enemy.kind, radius: enemy.radius, centreOffset: enemy.centreOffset });
  }
  for (const blade of scene.skills.orbit.artList()) {
    sprites.push({
      kind: 'orbitBlade',
      x: blade.x,
      y: blade.y,
      texture: blade.texture,
      sourceFrame: sourceFrames[blade.texture] ?? -1,
      displayWidth: blade.displayWidth,
      rotation: blade.rotation,
      flipX: false,
      facing: null,
    });
  }
  return {
    sheetFrames: game.textures.get(SHEET.key).frameTotal - 1,
    nearest: allArtTexturesNearest(game),
    cameraRoundPixels: scene.cameras.main.roundPixels,
    groundSample: readGroundSample(game, scene),
    projectiles: projectileArt(scene),
    sprites,
    bodies,
  };
}

/** Art and body data of the active projectiles, for `state().art`. Allocates: state only. */
function projectileArt(scene: GameScene): ArtState['projectiles'] {
  const list: ArtState['projectiles'] = [];
  const projectiles = scene.skills.projectiles.allProjectiles();
  for (let i = 0; i < projectiles.length; i++) {
    const projectile = projectiles[i]!;
    if (!projectile.active) continue;
    const body = projectile.body as Phaser.Physics.Arcade.Body;
    list.push({
      texture: projectile.texture.key,
      displayWidth: projectile.displayWidth,
      displayHeight: projectile.displayHeight,
      rotation: projectile.rotation,
      vx: body.velocity.x,
      vy: body.velocity.y,
      bodyRadius: body.halfWidth,
      centreOffset: Math.hypot(body.center.x - projectile.x, body.center.y - projectile.y),
    });
  }
  return list;
}
