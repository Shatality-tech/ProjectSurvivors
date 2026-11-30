export const FRAME_MS = 1000 / 60;

export interface RunClock {
  readonly frames: number;
  readonly elapsedMs: number;
  /** Adds deltaMs and ticks whole frames; returns frames ticked. Throws RangeError on negative or non-finite. */
  advance(deltaMs: number): number;
}

export function createRunClock(): RunClock {
  let frames = 0;
  let acc = 0;
  return {
    get frames() {
      return frames;
    },
    get elapsedMs() {
      return Math.round((frames * 1000) / 60);
    },
    advance(deltaMs: number): number {
      if (!Number.isFinite(deltaMs) || deltaMs < 0) {
        throw new RangeError(`Invalid delta: ${deltaMs}`);
      }
      acc += deltaMs;
      let ticked = 0;
      while (acc >= FRAME_MS - 1e-6) {
        frames++;
        ticked++;
        acc -= FRAME_MS;
      }
      if (acc < 0) acc = 0;
      return ticked;
    },
  };
}
