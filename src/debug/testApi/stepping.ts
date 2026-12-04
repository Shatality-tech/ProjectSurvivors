import type Phaser from 'phaser';
import { FRAME_MS } from '../../run/rules/runClock';

/**
 * Least real time (ms) between two renders of `runFrames`. Tests that call `step(17)` thousands of
 * times in one evaluate never yield to the browser, so software WebGL queued every rendered frame
 * and the next page action waited out the backlog (36 s seen, CI timeouts). Pixels are never
 * asserted, so skipping renders inside such a burst changes nothing the tests read.
 */
const MIN_RENDER_INTERVAL_MS = 100;

/**
 * Drives the game with synthetic time instead of the browser's animation frames, so tests are
 * deterministic: each frame advances a synthetic clock by exactly one fixed frame.
 */
export class SyntheticStepper {
  /** Frames that were rendered (read by `state().renderedFrames`). */
  renderedFrames = 0;

  /** Synthetic game time in ms, passed to `game.step`. */
  private timeMs = 0;

  /** Real time (`performance.now()`) of the last render; drawing only, never game time. */
  private lastRenderAtMs = Number.NEGATIVE_INFINITY;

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

  /**
   * Runs `frameCount` whole frames. Only the last one renders, and only if the previous render was
   * at least `MIN_RENDER_INTERVAL_MS` of real time ago; otherwise it runs headless and the cameras
   * are updated by hand, so camera state still matches the frame.
   */
  runFrames(frameCount: number): void {
    for (let i = 0; i < frameCount; i++) {
      this.timeMs += FRAME_MS;
      const isLast = i === frameCount - 1;
      if (!isLast) {
        this.game.headlessStep(this.timeMs, FRAME_MS);
      } else if (performance.now() - this.lastRenderAtMs >= MIN_RENDER_INTERVAL_MS) {
        this.renderStep();
      } else {
        this.game.headlessStep(this.timeMs, FRAME_MS);
        this.updateCameras();
      }
    }
  }

  /** Runs one rendered frame. */
  runRenderedFrame(): void {
    this.timeMs += FRAME_MS;
    this.renderStep();
  }

  private renderStep(): void {
    this.game.step(this.timeMs, FRAME_MS);
    this.renderedFrames++;
    this.lastRenderAtMs = performance.now();
  }

  /**
   * What a render would do to the cameras without drawing: Phaser moves a following camera (scroll,
   * midPoint, the FOLLOW_UPDATE the ground listens to) only in `preRender`.
   */
  private updateCameras(): void {
    for (const scene of this.game.scene.getScenes(true)) {
      for (const camera of scene.cameras.cameras) camera.preRender();
    }
  }
}
