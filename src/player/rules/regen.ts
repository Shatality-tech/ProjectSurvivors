/**
 * HP restored by regeneration of `hpPerSecond` over `elapsedMs` of run-clock time. RangeError for
 * a negative or non-finite rate or time. The caller heals with the result (a dead player is not
 * healed and HP never passes the maximum: both are `Health.heal`'s job).
 */
export function regenAmount(hpPerSecond: number, elapsedMs: number): number {
  if (!Number.isFinite(hpPerSecond) || hpPerSecond < 0) {
    throw new RangeError(`Invalid regeneration rate: ${hpPerSecond}`);
  }
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) {
    throw new RangeError(`Invalid regeneration time: ${elapsedMs}`);
  }
  return (hpPerSecond * elapsedMs) / 1000;
}
