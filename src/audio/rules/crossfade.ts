/** Equal-power crossfade math: the squares of the two gains always add up to 1, so loudness holds. */

const QUARTER_TURN = Math.PI / 2;

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/** Gain of the track fading in at progress `p` (clamped to 0..1): sin(p * pi/2). */
export function fadeInGain(p: number): number {
  return Math.sin(clamp01(p) * QUARTER_TURN);
}

/** Gain of the track fading out at progress `p` (clamped to 0..1): cos(p * pi/2). */
export function fadeOutGain(p: number): number {
  return Math.cos(clamp01(p) * QUARTER_TURN);
}

/** Fade progress 0..1 after `elapsedMs` of a `durationMs` fade; 1 for a zero-length fade. */
export function fadeProgress(elapsedMs: number, durationMs: number): number {
  if (durationMs <= 0) return 1;
  return clamp01(elapsedMs / durationMs);
}
