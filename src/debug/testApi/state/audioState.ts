import type Phaser from 'phaser';
import { findAudio } from '../../../audio/AudioDirector';
import { SCENE_KEYS } from '../../../shared/sceneKeys';
import type { SoundButtonScene } from '../../../ui/SoundButtonScene';
import type { AudioState } from '../types';

/** Builds `state().audio`; null before the AudioDirector exists. Allocates: state only. */
export function buildAudioState(game: Phaser.Game): AudioState | null {
  const audio = findAudio();
  if (audio === null) return null;
  const { iconFrame, ...snapshot } = audio.snapshot();
  const buttonScene = game.scene.getScene(SCENE_KEYS.soundButton) as SoundButtonScene;
  return { ...snapshot, button: { ...buttonScene.buttonState(), frame: iconFrame } };
}

/**
 * True until a user gesture has unlocked audio. `sound.locked` alone only flips on the next
 * PRE_STEP (BaseSoundManager.update), which never comes while the test loop sleeps, so `unlocked`
 * (set as soon as AudioContext.resume() resolves; missing from phaser.d.ts) is checked too.
 */
export function isAudioLocked(game: Phaser.Game): boolean {
  const sound = game.sound as Phaser.Sound.BaseSoundManager & { unlocked?: boolean };
  return sound.locked && !sound.unlocked;
}
