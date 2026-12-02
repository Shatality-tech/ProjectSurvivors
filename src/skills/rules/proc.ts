/** True if `roll` (a draw in [0, 1)) is under `chance`, so the proc happens. The draw stays with the caller. */
export function rollsBlock(chance: number, roll: number): boolean {
  return roll < chance;
}
