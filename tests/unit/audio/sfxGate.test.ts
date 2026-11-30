import { describe, expect, it } from 'vitest';
import { SfxGate } from '../../../src/audio/rules/sfxGate';

// Slice 12 AC-1: SfxGate.
describe('SfxGate (slice 12)', () => {
  it('AC-1: hit (50 ms gap) plays at 0, not 30, plays 50, not 99, plays 100', () => {
    const gate = new SfxGate([50]);
    expect(gate.tryPlay(0, 0)).toBe(true);
    expect(gate.tryPlay(0, 30)).toBe(false);
    expect(gate.tryPlay(0, 50)).toBe(true);
    expect(gate.tryPlay(0, 99)).toBe(false);
    expect(gate.tryPlay(0, 100)).toBe(true);
  });

  it('AC-1: a blocked attempt does not move the recorded time', () => {
    const gate = new SfxGate([50]);
    expect(gate.tryPlay(0, 0)).toBe(true);
    expect(gate.tryPlay(0, 40)).toBe(false);
    // If the blocked 40 had been recorded, 80 would be blocked.
    expect(gate.tryPlay(0, 80)).toBe(true);
  });

  it('AC-1: a key that never played plays at any time, including time 0', () => {
    const gate = new SfxGate([50, 60]);
    expect(gate.tryPlay(1, 0)).toBe(true);
    expect(gate.tryPlay(0, 12345)).toBe(true);
  });

  it('AC-1: a zero gap always plays, even at the same instant', () => {
    const gate = new SfxGate([0]);
    expect(gate.tryPlay(0, 100)).toBe(true);
    expect(gate.tryPlay(0, 100)).toBe(true);
  });

  it('AC-1: keys do not affect each other', () => {
    const gate = new SfxGate([50, 60, 0]);
    expect(gate.tryPlay(0, 10)).toBe(true);
    expect(gate.tryPlay(1, 10)).toBe(true);
    expect(gate.tryPlay(0, 20)).toBe(false);
    expect(gate.tryPlay(1, 20)).toBe(false);
    expect(gate.tryPlay(2, 20)).toBe(true);
  });

  it('AC-1: reset forgets every key', () => {
    const gate = new SfxGate([50, 60]);
    expect(gate.tryPlay(0, 100)).toBe(true);
    expect(gate.tryPlay(1, 100)).toBe(true);
    expect(gate.tryPlay(0, 110)).toBe(false);
    gate.reset();
    expect(gate.tryPlay(0, 110)).toBe(true);
    expect(gate.tryPlay(1, 110)).toBe(true);
  });

  it('AC-1: after reset the run clock may go back to 0 (new run) and still plays', () => {
    const gate = new SfxGate([50]);
    expect(gate.tryPlay(0, 90000)).toBe(true);
    gate.reset();
    expect(gate.tryPlay(0, 0)).toBe(true);
  });
});
