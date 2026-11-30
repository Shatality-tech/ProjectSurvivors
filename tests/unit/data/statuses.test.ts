import { describe, expect, it } from 'vitest';
import { STATUS_TUNING } from '../../../src/data/statuses';
import { STATUS_IDS, isStatusId, type StatusId } from '../../../src/enemies/rules/statusTypes';

const defs = STATUS_TUNING.defs;

describe('STATUS_TUNING shared numbers', () => {
  it('AC-5: push 150 ms, tick 500 ms, freeze 3 hits, blind half speed', () => {
    expect(STATUS_TUNING.knockbackPushMs).toBe(150);
    expect(STATUS_TUNING.tickIntervalMs).toBe(500);
    expect(STATUS_TUNING.freezeHits).toBe(3);
    expect(STATUS_TUNING.blindSpeedFactor).toBe(0.5);
  });
});

describe('status ids', () => {
  it('AC-5: there are 11 ids and isStatusId accepts exactly them', () => {
    expect(STATUS_IDS).toHaveLength(11);
    for (const id of STATUS_IDS) expect(isStatusId(id)).toBe(true);
    expect(isStatusId('toString')).toBe(false);
    expect(isStatusId('stone')).toBe(false);
    expect(isStatusId('')).toBe(false);
  });

  it('AC-5: every id has a def and there are no extra defs', () => {
    for (const id of STATUS_IDS) expect(defs[id], id).toBeDefined();
    expect(Object.keys(defs).sort()).toEqual([...STATUS_IDS].sort());
  });
});

describe('breakPower', () => {
  it('AC-5: every status has a breakPower greater than 0', () => {
    for (const id of STATUS_IDS) expect(defs[id].breakPower, id).toBeGreaterThan(0);
  });

  it('AC-5: breakPower matches the spec table', () => {
    const expected: Record<StatusId, number> = {
      knockback: 5,
      slow: 10,
      root: 15,
      freeze: 25,
      stun: 20,
      poison: 5,
      burn: 5,
      blind: 15,
      vulnerable: 10,
      weakened: 10,
      sleep: 25,
    };
    for (const id of STATUS_IDS) expect(defs[id].breakPower, id).toBe(expected[id]);
  });
});

describe('defaults and ranges', () => {
  it('AC-5: statuses that use a duration have a positive integer default duration', () => {
    for (const id of STATUS_IDS) {
      if (!defs[id].usesDuration) continue;
      expect(Number.isInteger(defs[id].defaultDurationMs), id).toBe(true);
      expect(defs[id].defaultDurationMs, id).toBeGreaterThan(0);
    }
  });

  it('AC-5: statuses that use a strength have a default inside (0, maxStrength]', () => {
    for (const id of STATUS_IDS) {
      if (!defs[id].usesStrength) continue;
      expect(defs[id].defaultStrength, id).toBeGreaterThan(0);
      expect(defs[id].defaultStrength, id).toBeLessThanOrEqual(defs[id].maxStrength);
    }
  });

  it('AC-5: only knockback skips the duration; strength is used by exactly six statuses', () => {
    expect(STATUS_IDS.filter((id) => !defs[id].usesDuration)).toEqual(['knockback']);
    expect(STATUS_IDS.filter((id) => defs[id].usesStrength)).toEqual([
      'knockback',
      'slow',
      'poison',
      'burn',
      'vulnerable',
      'weakened',
    ]);
  });

  it('AC-5: default durations match the spec table', () => {
    expect(defs.slow.defaultDurationMs).toBe(2000);
    expect(defs.root.defaultDurationMs).toBe(2000);
    expect(defs.freeze.defaultDurationMs).toBe(2000);
    expect(defs.stun.defaultDurationMs).toBe(1000);
    expect(defs.poison.defaultDurationMs).toBe(3000);
    expect(defs.burn.defaultDurationMs).toBe(3000);
    expect(defs.blind.defaultDurationMs).toBe(3000);
    expect(defs.vulnerable.defaultDurationMs).toBe(3000);
    expect(defs.weakened.defaultDurationMs).toBe(3000);
    expect(defs.sleep.defaultDurationMs).toBe(3000);
  });

  it('AC-5: default strengths and max strengths match the spec table', () => {
    expect(defs.knockback.defaultStrength).toBe(40);
    expect(defs.slow.defaultStrength).toBe(0.3);
    expect(defs.poison.defaultStrength).toBe(2);
    expect(defs.burn.defaultStrength).toBe(2);
    expect(defs.vulnerable.defaultStrength).toBe(0.2);
    expect(defs.weakened.defaultStrength).toBe(0.3);
    expect(defs.slow.maxStrength).toBe(0.9);
    expect(defs.vulnerable.maxStrength).toBe(1);
    expect(defs.weakened.maxStrength).toBe(1);
    expect(defs.poison.maxStrength).toBe(1000);
    expect(defs.burn.maxStrength).toBe(1000);
    expect(defs.knockback.maxStrength).toBe(500);
  });
});

describe('boss resistance (classes/README section 5)', () => {
  it('AC-5: immune to root, freeze, blind and sleep, and to nothing else', () => {
    const immune = STATUS_IDS.filter((id) => defs[id].boss.immune);
    expect(immune.sort()).toEqual(['blind', 'freeze', 'root', 'sleep']);
  });

  it('AC-5: stun and slow last half as long (strength unchanged)', () => {
    for (const id of ['stun', 'slow'] as const) {
      expect(defs[id].boss.durationScale, id).toBe(0.5);
      expect(defs[id].boss.strengthScale, id).toBe(1);
    }
  });

  it('AC-5: weakened is half as strong (duration unchanged)', () => {
    expect(defs.weakened.boss.strengthScale).toBe(0.5);
    expect(defs.weakened.boss.durationScale).toBe(1);
  });

  it('AC-5: knockback is a quarter of the distance', () => {
    expect(defs.knockback.boss.strengthScale).toBe(0.25);
  });

  it('AC-5: poison, burn and vulnerable are full', () => {
    for (const id of ['poison', 'burn', 'vulnerable'] as const) {
      expect(defs[id].boss, id).toEqual({ immune: false, durationScale: 1, strengthScale: 1 });
    }
  });
});
