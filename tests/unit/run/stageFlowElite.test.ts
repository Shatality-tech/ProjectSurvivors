import { describe, expect, it } from 'vitest';
import {
  advanceTransition,
  createStageProgress,
  isEliteDue,
  jumpTo,
  startClear,
} from '../../../src/run/rules/stageFlow';

// Slice 15c AC-1: the elite timing rule (docs/slices/15c-elite-chest-pickups.md).

const ELITE_AT_MS = 120000;

describe('AC-1: StageProgress.eliteSpawned', () => {
  it('AC-1: a fresh progress has not spawned its elite', () => {
    expect(createStageProgress(1, 0).eliteSpawned).toBe(false);
  });

  it('AC-1: jumpTo (the setStage path) resets it', () => {
    const progress = createStageProgress(1, 0);
    progress.eliteSpawned = true;
    jumpTo(progress, 2, 500);
    expect(progress.eliteSpawned).toBe(false);
  });

  it('AC-1: loading the next stage after a clear resets it', () => {
    const progress = createStageProgress(1, 0);
    progress.eliteSpawned = true;
    startClear(progress, 100);
    expect(advanceTransition(progress, 220, 120, 90)).toBe('loadNext');
    expect(progress.eliteSpawned).toBe(false);
  });

  it('AC-1: the clear phase itself keeps the flag until the next stage loads', () => {
    const progress = createStageProgress(1, 0);
    progress.eliteSpawned = true;
    startClear(progress, 100);
    expect(advanceTransition(progress, 150, 120, 90)).toBe('none');
    expect(progress.eliteSpawned).toBe(true);
  });
});

describe('AC-1: isEliteDue', () => {
  it('AC-1: due exactly at 120000, not one ms earlier', () => {
    const progress = createStageProgress(1, 0);
    expect(isEliteDue(progress, 119999, ELITE_AT_MS, true)).toBe(false);
    expect(isEliteDue(progress, 120000, ELITE_AT_MS, true)).toBe(true);
    expect(isEliteDue(progress, 150000, ELITE_AT_MS, true)).toBe(true);
  });

  it('AC-1: only one elite per stage: not due again once spawned', () => {
    const progress = createStageProgress(1, 0);
    progress.eliteSpawned = true;
    expect(isEliteDue(progress, 120000, ELITE_AT_MS, true)).toBe(false);
    expect(isEliteDue(progress, 200000, ELITE_AT_MS, true)).toBe(false);
  });

  it('AC-1: the elite respects setSpawning(false) (unlike the boss)', () => {
    const progress = createStageProgress(1, 0);
    expect(isEliteDue(progress, 130000, ELITE_AT_MS, false)).toBe(false);
    // Turning spawning back on later still spawns it (it was never marked spawned).
    expect(isEliteDue(progress, 130000, ELITE_AT_MS, true)).toBe(true);
  });

  it('AC-1: not due during the clear phase, due again in the name phase of the next stage only by time', () => {
    const progress = createStageProgress(1, 0);
    startClear(progress, 10);
    expect(isEliteDue(progress, 125000, ELITE_AT_MS, true)).toBe(false);
    advanceTransition(progress, 130, 120, 90);
    expect(progress.transition).toBe('name');
    expect(isEliteDue(progress, 0, ELITE_AT_MS, true)).toBe(false);
    expect(isEliteDue(progress, 120000, ELITE_AT_MS, true)).toBe(true);
  });

  it('AC-1: a new stage gets its own elite after a jump', () => {
    const progress = createStageProgress(1, 0);
    progress.eliteSpawned = true;
    jumpTo(progress, 2, 0);
    expect(isEliteDue(progress, 120000, ELITE_AT_MS, true)).toBe(true);
  });
});
