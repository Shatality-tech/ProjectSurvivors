/** XP to go from level L to L + 1 for L = 1..9 (index L - 1). Mirrored in docs/design-numbers.md section 3. */
const EARLY_XP_TO_NEXT = [5, 10, 25, 50, 60, 170, 190, 210, 240] as const;

/** XP added to each step after the table ends (linear, Vampire Survivors style). */
const LATE_XP_STEP = 10;

/**
 * XP needed to go from `level` to level + 1: a table for levels 1-9, then the last table step plus
 * `LATE_XP_STEP` per level above 9 (docs/design-numbers.md section 3).
 * RangeError unless `level` is an integer >= 1.
 */
export function xpToNext(level: number): number {
  if (!Number.isInteger(level) || level < 1) {
    throw new RangeError(`Invalid level: ${level}`);
  }
  const lastTableLevel = EARLY_XP_TO_NEXT.length;
  if (level <= lastTableLevel) return EARLY_XP_TO_NEXT[level - 1] as number;
  const lastTableStep = EARLY_XP_TO_NEXT[lastTableLevel - 1] as number;
  return lastTableStep + LATE_XP_STEP * (level - lastTableLevel);
}

/**
 * Total XP from the start of the run (level 1, 0 XP) to the moment `level` is reached: the sum of
 * `xpToNext` over levels 1..level-1. RangeError unless `level` is an integer >= 1.
 */
export function totalXpToReach(level: number): number {
  if (!Number.isInteger(level) || level < 1) {
    throw new RangeError(`Invalid level: ${level}`);
  }
  let total = 0;
  for (let from = 1; from < level; from++) total += xpToNext(from);
  return total;
}
