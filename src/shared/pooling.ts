/** A pool member that records the order it was spawned in. */
export interface OrderedPoolItem {
  readonly active: boolean;
  readonly spawnOrder: number;
}

/** Index of the active item with the lowest `spawnOrder`; -1 if none is active. No allocation. */
export function findOldestActive(items: readonly OrderedPoolItem[]): number {
  let oldestIndex = -1;
  let oldestOrder = Infinity;
  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    if (item.active && item.spawnOrder < oldestOrder) {
      oldestIndex = i;
      oldestOrder = item.spawnOrder;
    }
  }
  return oldestIndex;
}
