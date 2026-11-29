export interface PoolStat {
  name: string;
  active: () => number;
  total: () => number;
}

const pools: PoolStat[] = [];

export function registerPool(stat: PoolStat): void {
  pools.push(stat);
}

export function getPools(): readonly PoolStat[] {
  return pools;
}
