/**
 * Scale of a nova ring `elapsedMs` after the blast: grows linearly from `startFraction` of
 * `fullScale` to `fullScale` over `durationMs`, then stays there (progress is clamped to 0..1).
 * `fullScale` is the nova radius divided by its texture radius.
 */
export function novaRingScale(
  fullScale: number,
  elapsedMs: number,
  durationMs: number,
  startFraction: number,
): number {
  const progress = Math.min(Math.max(elapsedMs / durationMs, 0), 1);
  return fullScale * (startFraction + (1 - startFraction) * progress);
}
