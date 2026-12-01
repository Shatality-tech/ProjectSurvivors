/** Pure math for the game-feel effects (no Phaser, no data imports: constants are passed in). */

/** Damage as shown on a number: rounded to the nearest integer, never below 1. */
export function formatDamage(amount: number): string {
  return String(Math.max(1, Math.round(amount)));
}

/**
 * Vertical offset in px of a damage number `ageMs` after it appeared: an RO-style hop arc
 * `-peakPx * 4p(1 - p)` (p = age / lifetime), 0 at the start, `-peakPx` (up) at half the
 * lifetime, back to 0 at `lifetimeMs`. Ages outside the lifetime give 0.
 */
export function damageNumberHop(ageMs: number, lifetimeMs: number, peakPx: number): number {
  const progress = lifeProgress(ageMs, lifetimeMs);
  return -peakPx * 4 * progress * (1 - progress);
}

/**
 * Horizontal offset in px of a damage number: `driftPx * p`, to the right for an even
 * `spawnOrder` and to the left for an odd one (no RNG, so numbers in a row fan out).
 */
export function damageNumberDrift(
  ageMs: number,
  lifetimeMs: number,
  driftPx: number,
  spawnOrder: number,
): number {
  const direction = spawnOrder % 2 === 0 ? 1 : -1;
  return direction * driftPx * lifeProgress(ageMs, lifetimeMs);
}

/** Alpha of a damage number: 1 until `fadeStartMs`, linear to 0 at `lifetimeMs`, 0 after. */
export function damageNumberAlpha(ageMs: number, fadeStartMs: number, lifetimeMs: number): number {
  if (ageMs <= fadeStartMs) return 1;
  if (ageMs >= lifetimeMs) return 0;
  return 1 - (ageMs - fadeStartMs) / (lifetimeMs - fadeStartMs);
}

/** True for startMs <= nowMs < startMs + durationMs. */
export function isEffectActive(startMs: number, durationMs: number, nowMs: number): boolean {
  return nowMs >= startMs && nowMs < startMs + durationMs;
}

/**
 * True if a status flash (Provoke's red) may start on an enemy: never while a damage flash is
 * active, which always wins. A damage flash replaces a status flash without asking.
 */
export function statusFlashAllowed(damageFlashActive: boolean): boolean {
  return !damageFlashActive;
}

/** Progress 0..1 of a damage number's life; clamped, so ages outside the lifetime stay at the ends. */
function lifeProgress(ageMs: number, lifetimeMs: number): number {
  return Math.min(1, Math.max(0, ageMs / lifetimeMs));
}
