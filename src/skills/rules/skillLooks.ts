/** Pure math for skill visuals (no Phaser, no data imports: constants are passed in). */

/**
 * Angle in degrees of Bash's sword `elapsedMs` into its swing: it sweeps linearly from
 * `strikeAngleDeg - sweepDeg / 2` to `strikeAngleDeg + sweepDeg / 2` over `durationMs`, clamped
 * at both ends. No wrapping: callers use the angle as it is.
 */
export function swingAngleDeg(
  strikeAngleDeg: number,
  elapsedMs: number,
  durationMs: number,
  sweepDeg: number,
): number {
  return strikeAngleDeg - sweepDeg / 2 + sweepDeg * progressOf(elapsedMs, durationMs);
}

/** Alpha of a fading image: 1 at the start, linear to 0 at `durationMs`, 0 after. */
export function fadeAlpha(elapsedMs: number, durationMs: number): number {
  return 1 - progressOf(elapsedMs, durationMs);
}

/**
 * Fraction of full length of a streak that shoots out over `growMs` and then shrinks back to 0
 * over `shrinkMs` (Phantom Thrust): 0 at the start, 1 at `growMs`, 0 from `growMs + shrinkMs` on.
 */
export function outAndBackFraction(elapsedMs: number, growMs: number, shrinkMs: number): number {
  if (elapsedMs < growMs) return progressOf(elapsedMs, growMs);
  return 1 - progressOf(elapsedMs - growMs, shrinkMs);
}

/**
 * Scale of a pulsing image `elapsedMs` after it started: a sine between `min` and `max` with
 * period `periodMs`, starting at the midpoint and rising first.
 */
export function pulseScale(elapsedMs: number, periodMs: number, min: number, max: number): number {
  const midpoint = (min + max) / 2;
  const halfRange = (max - min) / 2;
  return midpoint + halfRange * Math.sin((2 * Math.PI * elapsedMs) / periodMs);
}

/**
 * Height in px above the target of Bash's chop sword `elapsedMs` into the chop: linear from
 * `startRisePx` to `endRisePx` over `durationMs`, clamped at both ends. The sword's y is the
 * target y minus this rise.
 */
export function chopRisePx(
  elapsedMs: number,
  durationMs: number,
  startRisePx: number,
  endRisePx: number,
): number {
  return startRisePx + (endRisePx - startRisePx) * progressOf(elapsedMs, durationMs);
}

/** Progress 0..1 of an animation; clamped. */
function progressOf(elapsedMs: number, durationMs: number): number {
  return Math.min(Math.max(elapsedMs / durationMs, 0), 1);
}
