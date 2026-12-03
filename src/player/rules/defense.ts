/**
 * Multiplier applied to a contact hit's damage: the class's own cut (`classTaken`, e.g. the
 * Knight's 0.75) times the skills' cut (`skillMultiplier`: Endure, Frenzy, Death Bound). The cuts
 * multiply, they never add.
 */
export function contactDamageFactor(classTaken: number, skillMultiplier: number): number {
  return classTaken * skillMultiplier;
}

/**
 * Damage of a contact hit: `x = base * factor`, then a flat cut that never takes the hit below 1
 * and never raises it: `min(x, max(1, x - flatCut))`. A hit already below 1 is unchanged and a 0
 * stays 0. With no cut the result is exactly `base * factor`.
 */
export function contactHitDamage(base: number, factor: number, flatCut: number): number {
  const afterMultipliers = base * factor;
  return Math.min(afterMultipliers, Math.max(1, afterMultipliers - flatCut));
}
