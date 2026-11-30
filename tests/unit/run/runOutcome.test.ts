import { describe, expect, it } from 'vitest';
import { decideOutcome } from '../../../src/run/rules/runOutcome';

const RUN_MS = 300000;

describe('decideOutcome', () => {
  it('AC-1: dead gives died', () => {
    expect(decideOutcome(true, false, 1000, RUN_MS)).toBe('died');
  });

  it('AC-1: dead beats a boss kill on the same frame', () => {
    expect(decideOutcome(true, true, 1000, RUN_MS)).toBe('died');
  });

  it('AC-1: dead beats time being up', () => {
    expect(decideOutcome(true, false, RUN_MS, RUN_MS)).toBe('died');
    expect(decideOutcome(true, true, RUN_MS + 1000, RUN_MS)).toBe('died');
  });

  it('AC-1: boss killed and not dead gives won', () => {
    expect(decideOutcome(false, true, 250000, RUN_MS)).toBe('won');
  });

  it('AC-1: a boss kill on the frame the clock reaches the end still wins', () => {
    expect(decideOutcome(false, true, RUN_MS, RUN_MS)).toBe('won');
  });

  it('AC-1: neither, elapsed at or past the run length gives timeUp', () => {
    expect(decideOutcome(false, false, RUN_MS, RUN_MS)).toBe('timeUp');
    expect(decideOutcome(false, false, RUN_MS + 17, RUN_MS)).toBe('timeUp');
  });

  it('AC-1: neither, before the run length gives null', () => {
    expect(decideOutcome(false, false, 0, RUN_MS)).toBeNull();
    expect(decideOutcome(false, false, RUN_MS - 1, RUN_MS)).toBeNull();
  });
});
