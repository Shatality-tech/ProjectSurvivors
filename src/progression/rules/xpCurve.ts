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
