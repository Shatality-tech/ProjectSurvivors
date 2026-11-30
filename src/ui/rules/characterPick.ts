/**
 * Index of the card Left (-1) or Right (+1) moves the highlight to: the next card with a character,
 * skipping locked ones. Stays on `from` when no unlocked card lies that way (stops at the ends).
 */
export function nextUnlockedIndex(
  picks: readonly { readonly character: string | null }[],
  from: number,
  direction: -1 | 1,
): number {
  for (let index = from + direction; index >= 0 && index < picks.length; index += direction) {
    if (picks[index]!.character !== null) return index;
  }
  return from;
}
