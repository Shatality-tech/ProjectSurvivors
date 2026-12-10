import Phaser from 'phaser';
import { createCritBurstTexture } from '../art/critBurstTexture';
import { createDamageDigitFonts } from '../art/damageFont';
import { createGemTexture, createSkillTextures } from '../art/generatedTextures';
import { createPickupTextures } from '../art/pickupTextures';
import { createSheetTextures } from '../art/sheetTextures';
import { createSoundIcons } from '../art/soundIcons';
import { createPlayerStatusTextures } from '../art/playerStatusTextures';
import { createStatusLookTextures } from '../art/statusLookTextures';
import { AudioDirector, setAudio } from '../audio/AudioDirector';
import { SHEET } from '../data/art';
import { SFX, SFX_KEYS } from '../data/audio';
import { getLaunchOptions } from '../shared/launchOptions';
import { REGISTRY_KEYS } from '../shared/registryKeys';
import { SCENE_KEYS } from '../shared/sceneKeys';

/**
 * First scene: loads the sprite sheet and sound effects, draws every texture, creates the
 * game-wide audio, then opens the first screen (Begin, Menu or straight into Game).
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENE_KEYS.boot);
  }

  preload(): void {
    this.load.spritesheet(SHEET.key, SHEET.path, {
      frameWidth: SHEET.tileSize,
      frameHeight: SHEET.tileSize,
    });
    // Only the small sound effects block boot; the music loads later in the background.
    for (const key of SFX_KEYS) this.load.audio(key, SFX[key].path);
  }

  create(): void {
    this.registry.set(REGISTRY_KEYS.artSourceFrames, createSheetTextures(this.textures));
    createSkillTextures(this);
    createStatusLookTextures(this);
    createPlayerStatusTextures(this);
    createGemTexture(this.textures);
    createPickupTextures(this.textures);
    const damageFonts = createDamageDigitFonts(this);
    this.registry.set(REGISTRY_KEYS.damageLetterSpacing, damageFonts.normalLetterSpacing);
    this.registry.set(REGISTRY_KEYS.damageCritLetterSpacing, damageFonts.critLetterSpacing);
    createCritBurstTexture(this.textures);
    createSoundIcons(this);

    // Before any scene that plays sound starts: getAudio() throws until this has run.
    setAudio(new AudioDirector(this.game));
    // Runs for the whole session, above every other scene (it is last in the scene list).
    this.scene.launch(SCENE_KEYS.soundButton);

    const { startWithMenu, startWithClickToBegin } = getLaunchOptions();
    if (startWithMenu) {
      this.scene.start(startWithClickToBegin ? SCENE_KEYS.begin : SCENE_KEYS.menu);
    } else {
      this.scene.start(SCENE_KEYS.game);
    }
  }
}
