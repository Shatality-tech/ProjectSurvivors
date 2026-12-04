import { describe, expect, it } from 'vitest';
import { decideOutcome } from '../../../src/run/rules/runOutcome';

// Slice 15: the time-up rule is gone (owner decision 2026-11-30). Only death loses; the last
// stage's boss kill wins; `decideOutcome(playerDead, finalBossKilled)`.

describe('decideOutcome', () => {
  it('AC-1: dead gives died', () => {
    expect(decideOutcome(true, false)).toBe('died');
  });

  it('AC-1: dead beats a boss kill on the same frame', () => {
    expect(decideOutcome(true, true)).toBe('died');
  });

  it('AC-1: boss killed and not dead gives won', () => {
    expect(decideOutcome(false, true)).toBe('won');
  });

  it('AC-3: neither gives null however long the run has gone (no time-up outcome)', () => {
    expect(decideOutcome(false, false)).toBeNull();
  });
});
