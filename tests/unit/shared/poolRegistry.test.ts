import { describe, expect, it } from 'vitest';
import { getPools, registerPool } from '../../../src/shared/poolRegistry';

describe('debug pool registry', () => {
  it('AC-6: registering the same name twice keeps one entry, the newer', () => {
    registerPool({ name: 'unit-test-pool', active: () => 1, total: () => 10 });
    registerPool({ name: 'unit-test-pool', active: () => 2, total: () => 20 });
    const matches = getPools().filter((pool) => pool.name === 'unit-test-pool');
    expect(matches).toHaveLength(1);
    expect(matches[0]!.active()).toBe(2);
    expect(matches[0]!.total()).toBe(20);
  });

  it('AC-6: different names stay separate', () => {
    registerPool({ name: 'unit-pool-a', active: () => 0, total: () => 1 });
    registerPool({ name: 'unit-pool-b', active: () => 0, total: () => 2 });
    const names = getPools().map((pool) => pool.name);
    expect(names).toContain('unit-pool-a');
    expect(names).toContain('unit-pool-b');
  });
});
