export interface PoolStat {
  name: string;
  active: () => number;
  total: () => number;
}

const pools: PoolStat[] = [];

/** Adds a pool, or replaces the one with the same name (scene restarts re-register). */
export function registerPool(stat: PoolStat): void {
  const existing = pools.findIndex((pool) => pool.name === stat.name);
  if (existing >= 0) pools[existing] = stat;
  else pools.push(stat);
}

export function getPools(): readonly PoolStat[] {
  return pools;
}
