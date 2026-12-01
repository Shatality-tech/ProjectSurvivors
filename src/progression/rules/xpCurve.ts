/**
 * XP needed to go from `level` to level + 1: 5 + 4(L-1) + (L-1)^2 (docs/design-numbers.md).
 * RangeError unless `level` is an integer >= 1.
 */
export function xpToNext(level: number): number {
  if (!Number.isInteger(level) || level < 1) {
    throw new RangeError(`Invalid level: ${level}`);
  }
  const stepsAboveOne = level - 1;
  return 5 + 4 * stepsAboveOne + stepsAboveOne * stepsAboveOne;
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
