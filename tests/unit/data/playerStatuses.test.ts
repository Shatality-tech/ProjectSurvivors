import { describe, expect, it } from 'vitest';
import { PLAYER_STATUSES, PLAYER_STATUS_TUNING } from '../../../src/data/playerStatuses';
import { PLAYER_STATUS_IDS } from '../../../src/player/rules/PlayerStatuses';

// Slice 16b AC-1: data/playerStatuses.ts defaults sit inside their own ranges and match the spec table.

describe('AC-1: player status data', () => {
  it('AC-1: one entry per status id', () => {
    expect(Object.keys(PLAYER_STATUSES).sort()).toEqual([...PLAYER_STATUS_IDS].sort());
  });

  it('AC-1: tuning is stun max 500, immunity 1500, burn tick 500', () => {
    expect(PLAYER_STATUS_TUNING).toEqual({ stunMaxMs: 500, stunImmunityMs: 1500, burnTickMs: 500 });
  });

  it('AC-1: spec defaults: slow 2000 ms / 0.4, stun 500 ms, burn 3000 ms / 4, curse 4000 ms / 0.3', () => {
    expect(PLAYER_STATUSES.slow).toMatchObject({ defaultDurationMs: 2000, defaultStrength: 0.4 });
    expect(PLAYER_STATUSES.stun).toMatchObject({ defaultDurationMs: 500 });
    expect(PLAYER_STATUSES.burn).toMatchObject({ defaultDurationMs: 3000, defaultStrength: 4 });
    expect(PLAYER_STATUSES.curse).toMatchObject({ defaultDurationMs: 4000, defaultStrength: 0.3 });
  });

  it('AC-1: every default strength lies inside its range (0, max] and every duration is positive', () => {
    for (const id of PLAYER_STATUS_IDS) {
      const def = PLAYER_STATUSES[id];
      expect(def.defaultDurationMs, id).toBeGreaterThan(0);
      expect(def.defaultStrength, id).toBeGreaterThan(def.minStrengthExclusive);
      expect(def.defaultStrength, id).toBeLessThanOrEqual(def.maxStrength);
    }
  });

  it('AC-1: strength ranges: slow and curse up to 0.9, burn up to 1000', () => {
    expect(PLAYER_STATUSES.slow.maxStrength).toBe(0.9);
    expect(PLAYER_STATUSES.curse.maxStrength).toBe(0.9);
    expect(PLAYER_STATUSES.burn.maxStrength).toBe(1000);
    expect(PLAYER_STATUSES.slow.minStrengthExclusive).toBe(0);
    expect(PLAYER_STATUSES.burn.minStrengthExclusive).toBe(0);
    expect(PLAYER_STATUSES.curse.minStrengthExclusive).toBe(0);
  });
});
