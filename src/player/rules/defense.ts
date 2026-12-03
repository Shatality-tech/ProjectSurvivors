/**
 * Multiplier applied to a contact hit's damage: the class's own cut (`classTaken`, e.g. the
 * Knight's 0.75) times the skills' cut (`skillMultiplier`: Endure, Frenzy, Death Bound). The cuts
 * multiply, they never add.
 */
export function contactDamageFactor(classTaken: number, skillMultiplier: number): number {
  return classTaken * skillMultiplier;
}
