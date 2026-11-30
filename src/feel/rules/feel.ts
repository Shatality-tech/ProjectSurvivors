/** Pure math for the game-feel effects (no Phaser, no data imports: constants are passed in). */

/** Damage as shown on a number: rounded to the nearest integer, never below 1. */
export function formatDamage(amount: number): string {
  return String(Math.max(1, Math.round(amount)));
}

/**
 * Vertical offset in px of a damage number `ageMs` after it appeared: 0 at the start, rising
 * linearly to `-risePx` at `lifetimeMs` and staying there. Negative ages give 0.
 */
export function damageNumberOffset(ageMs: number, lifetimeMs: number, risePx: number): number {
  const progress = Math.min(1, Math.max(0, ageMs / lifetimeMs));
  return -risePx * progress;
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
