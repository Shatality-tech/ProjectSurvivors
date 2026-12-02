/**
 * Removes slot `index` from a per-slot array that uses its first `usedCount` entries: later slots
 * move down one and the freed last slot gets `emptyValue`. In place, no allocation. Used when an
 * evolution takes a skill out of a kind module's slots.
 */
export function removeSlot(
  values: Float64Array,
  index: number,
  usedCount: number,
  emptyValue: number,
): void {
  values.copyWithin(index, index + 1, usedCount);
  values[usedCount - 1] = emptyValue;
}
