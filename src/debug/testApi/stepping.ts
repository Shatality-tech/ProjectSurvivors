import type Phaser from 'phaser';
import { FRAME_MS } from '../../run/rules/runClock';

/**
 * Drives the game with synthetic time instead of the browser's animation frames, so tests are
 * deterministic: each frame advances a synthetic clock by exactly one fixed frame.
 */
export class SyntheticStepper {
  /** Synthetic game time in ms, passed to `game.step`. */
  private timeMs = 0;

  constructor(private readonly game: Phaser.Game) {}

  /** Puts the browser-driven loop to sleep and continues synthetic time from where it stopped. */
  sleepLoop(): void {
    this.game.loop.sleep();
    this.timeMs = this.game.loop.time;
  }

  /** Like `sleepLoop`, but only if the loop is still running (it may already sleep). */
  takeOverLoop(): void {
    if (this.game.loop.running) this.sleepLoop();
  }

  /** Runs `frameCount` whole frames. Only the last one renders, which keeps long steps fast. */
  runFrames(frameCount: number): void {
    for (let i = 0; i < frameCount; i++) {
      this.timeMs += FRAME_MS;
      if (i < frameCount - 1) this.game.headlessStep(this.timeMs, FRAME_MS);
      else this.game.step(this.timeMs, FRAME_MS);
    }
  }

  /** Runs one rendered frame. */
  runRenderedFrame(): void {
    this.timeMs += FRAME_MS;
    this.game.step(this.timeMs, FRAME_MS);
  }
}
