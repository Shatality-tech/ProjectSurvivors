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

/** Extra regeneration earned by staying unhurt (Tension Relax). */
export interface RestRegen {
  /** HP per second added to the base rate. */
  readonly hpPerSecond: number;
  /** Multiplies the whole rate once `afterMs` have passed since the last damage. */
  readonly multiplier: number;
  /** Run-clock ms without damage before the multiplier applies. */
  readonly afterMs: number;
}

/**
 * Current regeneration in HP per second: the base rate, plus the rest bonus when a rest regen is
 * owned, times its multiplier once `msSinceDamage` has reached `afterMs`. Pure, no allocation.
 */
export function regenPerSecond(
  baseHpPerSecond: number,
  rest: RestRegen | null,
  msSinceDamage: number,
): number {
  if (rest === null) return baseHpPerSecond;
  const rate = baseHpPerSecond + rest.hpPerSecond;
  return msSinceDamage >= rest.afterMs ? rate * rest.multiplier : rate;
}

/**
 * True when the rest bonus multiplier is on: a rest regen is owned and `msSinceDamage` has reached
 * its `afterMs`. The same test `regenPerSecond` applies (Tension Relax's glow follows it).
 */
export function isRestActive(rest: RestRegen | null, msSinceDamage: number): boolean {
  return rest !== null && msSinceDamage >= rest.afterMs;
}
