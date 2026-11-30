/**
 * Nearest-rank percentile of an ascending-sorted array: index ceil(p/100 * n) - 1, clamped to [0, n-1].
 * RangeError on an empty array or p outside [0, 100].
 */
export function percentile(sortedAscending: readonly number[], p: number): number {
  const count = sortedAscending.length;
  if (count === 0) throw new RangeError('percentile of an empty array');
  if (!Number.isFinite(p) || p < 0 || p > 100) throw new RangeError(`Invalid percentile: ${p}`);
  const index = Math.min(count - 1, Math.max(0, Math.ceil((p / 100) * count) - 1));
  return sortedAscending[index]!;
}
