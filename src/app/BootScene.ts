import Phaser from 'phaser';
import {
  ENEMY_ART,
  FIREBALL_ART,
  GEM_ART,
  GROUND_ART,
  ORBIT_BLADE_ART,
  PLAYER_ART,
  SHEET,
} from '../data/art';
import { ENEMIES } from '../data/enemies';
import { GEM } from '../data/gems';
import { WEAPONS } from '../data/weapons';
import { FEEL } from '../data/feel';
import { REGISTRY_KEYS } from '../shared/registryKeys';
import { SFX, SFX_KEYS, SOUND_BUTTON, VOLUME_LEVELS } from '../data/audio';
import { AudioDirector, setAudio } from '../audio/AudioDirector';
import { getStartWithClickToBegin, getStartWithMenu } from './runOptions';
import { SCENE_KEYS } from '../shared/sceneKeys';
import {
  TEXTURE_KEYS,
  ENEMY_TEXTURE_KEYS,
  PROJECTILE_TEXTURE_KEYS,
  SOUND_ICON_KEYS,
} from '../shared/textureKeys';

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
    const sourceFrames: Record<string, number> = {};
    this.registry.set(REGISTRY_KEYS.artSourceFrames, sourceFrames);
    this.makeArtTexture(TEXTURE_KEYS.player, PLAYER_ART.frame, PLAYER_ART.size, sourceFrames);
    for (const def of Object.values(ENEMIES)) {
      const art = ENEMY_ART[def.id];
      this.makeArtTexture(ENEMY_TEXTURE_KEYS[def.id], art.frame, art.size, sourceFrames);
    }
    this.makeArtTexture(
      TEXTURE_KEYS.orbitBlade,
      ORBIT_BLADE_ART.frame,
      ORBIT_BLADE_ART.size,
      sourceFrames,
    );
    this.makeGroundTexture();

    const g = this.make.graphics({}, false);
    // Weapon textures are 2r x 2r, so a circular body at offset 0 (projectiles) centres on the sprite.
    // Orbit has no entry here: its blade is sheet art (see makeArtTexture above).
    for (const def of Object.values(WEAPONS)) {
      const size = 2 * def.radius;
      if (def.kind === 'projectile' && def.id === 'bolt') {
        this.makeFireballTexture();
      } else if (def.kind === 'projectile') {
        g.fillStyle(def.color, 1);
        g.fillCircle(def.radius, def.radius, def.radius);
        g.generateTexture(PROJECTILE_TEXTURE_KEYS[def.id], size, size);
      } else if (def.kind === 'pulse') {
        // Stroke inside the edge (r - 2, 3 px wide) so the ring is not clipped by the texture.
        g.lineStyle(3, def.color, 1);
        g.strokeCircle(def.radius, def.radius, def.radius - 2);
        g.generateTexture(TEXTURE_KEYS.pulseRing, size, size);
      }
      g.clear();
    }
    g.destroy();

    this.makeGemTexture();

    this.createDamageDigitFont();

    this.makeSoundIcons();
    setAudio(new AudioDirector(this.game));
    // Runs for the whole session, above every other scene (it is last in the scene list).
    this.scene.launch(SCENE_KEYS.soundButton);

    if (getStartWithMenu()) {
      this.scene.start(getStartWithClickToBegin() ? SCENE_KEYS.begin : SCENE_KEYS.menu);
    } else {
      this.scene.start(SCENE_KEYS.game);
    }
  }

  /**
   * Draws the four sound button icons (`sound-icon-0..3`): a speaker with 3, 2 or 1 sound waves,
   * and a speaker with an X when muted. 32 x 32 on a dark disc so they read on any background.
   */
  private makeSoundIcons(): void {
    const size = SOUND_BUTTON.iconSize;
    const centre = size / 2;
    const g = this.make.graphics({}, false);
    for (let frame = 0; frame < VOLUME_LEVELS.length; frame++) {
      const waves = VOLUME_LEVELS.length - 1 - frame; // 3, 2, 1, 0
      g.clear();
      g.fillStyle(0x000000, 0.45);
      g.fillCircle(centre, centre, centre);
      g.fillStyle(0xffffff, 1);
      g.fillRect(7, 12, 4, 8); // speaker body
      g.fillTriangle(11, 12, 17, 7, 17, 25); // cone, upper part
      g.fillTriangle(11, 12, 17, 25, 11, 20); // cone, lower part
      g.lineStyle(2, 0xffffff, 1);
      for (let wave = 1; wave <= waves; wave++) {
        const radius = 3 + wave * 4;
        g.beginPath();
        g.arc(14, centre, radius, -0.7, 0.7);
        g.strokePath();
      }
      if (waves === 0) {
        g.lineStyle(3, 0xff5050, 1);
        g.lineBetween(20, 11, 28, 21);
        g.lineBetween(28, 11, 20, 21);
      }
      g.generateTexture(SOUND_ICON_KEYS[frame]!, size, size);
    }
    g.destroy();
  }

  /**
   * Draws sheet frame `frame` into its own canvas texture `key` at `size` x `size`, nearest-neighbour,
   * and records the source frame for `state()`. Pre-scaling (instead of scaling the sprite) keeps
   * Arcade body radii whole numbers: a scaled sprite gives halfWidth = floor(size * scale / 2),
   * which can lose a pixel to floating point. Throws if the sheet or the canvas is missing.
   */
  private makeArtTexture(
    key: string,
    frame: number,
    size: number,
    sourceFrames: Record<string, number>,
  ): void {
    const texture = this.textures.createCanvas(key, size, size);
    if (texture === null) throw new Error(`Could not create the ${key} texture`);
    const ctx = texture.getContext();
    ctx.imageSmoothingEnabled = false;
    this.drawSheetFrame(ctx, frame, 0, 0, size);
    texture.refresh();
    // After refresh(): a refresh re-uploads the canvas with LINEAR filtering while antialias is on.
    texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    sourceFrames[key] = frame;
  }

  /** Draws one 16 px sheet tile onto `ctx` at (x, y), scaled to `size` px without smoothing. */
  private drawSheetFrame(
    ctx: CanvasRenderingContext2D,
    frame: number,
    x: number,
    y: number,
    size: number,
  ): void {
    if (!this.textures.exists(SHEET.key)) {
      throw new Error(`Sprite sheet missing: ${SHEET.path} did not load`);
    }
    const tile = this.textures.getFrame(SHEET.key, frame);
    const image = this.textures.get(SHEET.key).getSourceImage() as CanvasImageSource;
    ctx.drawImage(image, tile.cutX, tile.cutY, SHEET.tileSize, SHEET.tileSize, x, y, size, size);
  }

  /** Draws FIREBALL_ART pixel by pixel into the `projectile-bolt` canvas texture (16 x 12), NEAREST. */
  private makeFireballTexture(): void {
    const { pixelSize, palette, rows } = FIREBALL_ART;
    const width = rows[0]!.length * pixelSize;
    const height = rows.length * pixelSize;
    const texture = this.textures.createCanvas('projectile-bolt', width, height);
    if (texture === null) throw new Error('Could not create the fireball texture');
    const ctx = texture.getContext();
    for (let row = 0; row < rows.length; row++) {
      const cells = rows[row]!;
      for (let column = 0; column < cells.length; column++) {
        const color = palette[cells[column]!];
        if (color === undefined) continue; // '.' is transparent
        ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
        ctx.fillRect(column * pixelSize, row * pixelSize, pixelSize, pixelSize);
      }
    }
    texture.refresh();
    texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
  }

  /** The ground texture: GROUND_ART.layout drawn tile by tile (16 -> 32 px), NEAREST. */
  private makeGroundTexture(): void {
    const tileSize = GROUND_ART.drawnTileSize;
    const side = GROUND_ART.layout.length * tileSize;
    const texture = this.textures.createCanvas(TEXTURE_KEYS.ground, side, side);
    if (texture === null) throw new Error('Could not create the ground texture');
    const ctx = texture.getContext();
    ctx.imageSmoothingEnabled = false;
    for (let row = 0; row < GROUND_ART.layout.length; row++) {
      const cells = GROUND_ART.layout[row]!;
      for (let column = 0; column < cells.length; column++) {
        this.drawSheetFrame(ctx, cells[column]!, column * tileSize, row * tileSize, tileSize);
      }
    }
    this.recolorGround(ctx, side);
    texture.refresh();
    // After refresh(), as for the creature textures.
    texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
  }

  /** Swaps exact RGB matches from GROUND_ART.recolor in place (alpha kept). Boot only. */
  private recolorGround(ctx: CanvasRenderingContext2D, side: number): void {
    const image = ctx.getImageData(0, 0, side, side);
    const pixels = image.data;
    for (let i = 0; i < pixels.length; i += 4) {
      const rgb = (pixels[i]! << 16) | (pixels[i + 1]! << 8) | pixels[i + 2]!;
      for (const { from, to } of GROUND_ART.recolor) {
        if (rgb !== from) continue;
        pixels[i] = (to >> 16) & 0xff;
        pixels[i + 1] = (to >> 8) & 0xff;
        pixels[i + 2] = to & 0xff;
        break;
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  /**
   * The gem: a pixel diamond in the same 2r x 2r texture as before (fill GEM.color, 1 px outline),
   * drawn with whole-pixel rows so it stays crisp under NEAREST.
   */
  private makeGemTexture(): void {
    const size = 2 * GEM.radius;
    const texture = this.textures.createCanvas(TEXTURE_KEYS.gem, size, size);
    if (texture === null) throw new Error('Could not create the gem texture');
    const ctx = texture.getContext();
    const toCss = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;
    const half = size / 2;
    for (let row = 0; row < size; row++) {
      const rowWidth = 2 * (1 + Math.min(row, size - 1 - row)); // 2, 4, ... size, ... 4, 2
      const left = half - rowWidth / 2;
      ctx.fillStyle = toCss(GEM_ART.outline);
      ctx.fillRect(left, row, rowWidth, 1);
      const isEdgeRow = row === 0 || row === size - 1;
      if (!isEdgeRow) {
        ctx.fillStyle = toCss(GEM_ART.fill);
        ctx.fillRect(left + 1, row, rowWidth - 2, 1);
      }
    }
    texture.refresh();
    texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
  }

  /**
   * Generates the white, black-stroked digit font used by damage numbers (BitmapText: setText only
   * rebuilds quads, a Text would re-upload a canvas texture on every hit). White so setTint can
   * colour boss numbers. One cell per digit, sized from the measured glyph plus the stroke.
   */
  private createDamageDigitFont(): void {
    const digits = '0123456789';
    const strokeWidth = 3;
    const fontCss = `bold ${FEEL.damageNumberFontPx}px monospace`;
    const measureContext = document.createElement('canvas').getContext('2d')!;
    measureContext.font = fontCss;
    const glyphWidth = measureContext.measureText('0').width;
    const cellWidth = Math.ceil(glyphWidth + strokeWidth + 2);
    // Pull cells together by exactly what was added around the glyph (stroke + gutter + rounding).
    this.registry.set(REGISTRY_KEYS.damageLetterSpacing, -(cellWidth - glyphWidth));
    const cellHeight = FEEL.damageNumberFontPx + strokeWidth + 3;
    const texture = this.textures.createCanvas(
      TEXTURE_KEYS.damageDigits,
      digits.length * cellWidth,
      cellHeight,
    );
    if (texture === null) throw new Error('Could not create the damage digit texture');
    const ctx = texture.getContext();
    ctx.font = fontCss;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = strokeWidth;
    ctx.strokeStyle = '#000000';
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < digits.length; i++) {
      const centreX = i * cellWidth + cellWidth / 2;
      const centreY = cellHeight / 2;
      ctx.strokeText(digits[i]!, centreX, centreY);
      ctx.fillText(digits[i]!, centreX, centreY);
    }
    texture.refresh();
    const fontData = Phaser.GameObjects.RetroFont.Parse(this, {
      image: TEXTURE_KEYS.damageDigits,
      'offset.x': 0,
      'offset.y': 0,
      width: cellWidth,
      height: cellHeight,
      chars: digits,
      charsPerRow: digits.length,
      'spacing.x': 0,
      'spacing.y': 0,
      lineSpacing: 0,
    });
    this.cache.bitmapFont.add(TEXTURE_KEYS.damageFont, fontData);
  }
}
