import Phaser from 'phaser';
import { SOUND_BUTTON } from '../data/audio';
import { getAudio } from '../audio/AudioDirector';
import { SCENE_KEYS } from '../shared/sceneKeys';
import { SOUND_ICON_KEYS } from '../shared/textureKeys';

/**
 * The always-on-top speaker button (bottom-right) and the M mute key. Launched once by Boot and
 * never paused, so it works on every screen: menu, run, level-up, pause and GameOver. It is last
 * in the scene list, so it renders above and receives input before every other scene.
 *
 * It also owns the loader that brings in the music in the background after boot.
 */
export class SoundButtonScene extends Phaser.Scene {
  private icon: Phaser.GameObjects.Image | null = null;
  private shownFrame = -1;
  /** `timeStamp` of the last M key event handled; replayed events are not newer. */
  private lastMuteEventStamp = -Infinity;

  constructor() {
    super(SCENE_KEYS.soundButton);
  }

  create(): void {
    this.icon = this.add.image(SOUND_BUTTON.x, SOUND_BUTTON.y, 'sound-icon-0');
    const hitArea = this.add
      .zone(SOUND_BUTTON.x, SOUND_BUTTON.y, SOUND_BUTTON.hitSize, SOUND_BUTTON.hitSize)
      .setInteractive({ useHandCursor: true });
    hitArea.on('pointerdown', this.onClick);
    this.input.keyboard!.on('keydown-M', this.onMuteKey);
    getAudio()?.loadMusic(this.load);
  }

  /** Keeps the icon in step with the volume level (a cheap compare; swaps the texture on change). */
  override update(): void {
    const frame = getAudio()?.iconFrame() ?? 0;
    if (frame === this.shownFrame) return;
    this.shownFrame = frame;
    this.icon?.setTexture(SOUND_ICON_KEYS[frame]!);
  }

  /** What `state().audio.button` reports. Allocates: tests only. */
  buttonState(): { x: number; y: number; visible: boolean } {
    // The scene is created one frame after Boot, so state() may ask before the icon exists.
    if (this.icon === null) return { x: SOUND_BUTTON.x, y: SOUND_BUTTON.y, visible: false };
    return { x: this.icon.x, y: this.icon.y, visible: this.sys.isVisible() && this.icon.visible };
  }

  /** Changes only the volume: stopPropagation keeps lower scenes (Start, restart, cards) from also getting the click. */
  private readonly onClick = (): void => {
    getAudio()?.clickVolume();
    this.input.stopPropagation();
  };

  /**
   * Ignores key repeats and replays: while the test loop sleeps Phaser re-reads its queued key
   * events, which keep their original (not newer) timeStamp.
   */
  private readonly onMuteKey = (event: KeyboardEvent): void => {
    if (event.repeat || event.timeStamp <= this.lastMuteEventStamp) return;
    this.lastMuteEventStamp = event.timeStamp;
    getAudio()?.toggleMute();
  };
}
