/** True if `roll` (a draw in [0, 1)) is under `chance`, so the proc happens. The draw stays with the caller. */
export function rollsBlock(chance: number, roll: number): boolean {
  return roll < chance;
}

/**
 * True while a repeating window that first opened at `startMs` is open at `nowMs`: it opens every
 * `periodMs` for `openMs` (the opening instant counts, the closing instant does not). An `openMs`
 * equal to the period means always open.
 */
export function isReflectWindowOpen(
  startMs: number,
  nowMs: number,
  periodMs: number,
  openMs: number,
): boolean {
  const sinceStartMs = nowMs - startMs;
  if (sinceStartMs < 0) return false;
  return sinceStartMs % periodMs < openMs;
}
