import { describe, expect, it } from 'vitest';
import {
  advanceTransition,
  createStageProgress,
  isBossDue,
  isEnrageDue,
  jumpTo,
  stageSpawnRate,
  stageAt,
  stageElapsedMs,
  stageFrameStartMs,
  startClear,
} from '../../../src/run/rules/stageFlow';

// Slice 15 (docs/slices/15-stage-engine-prontera-culvert.md): the pure stage flow rules.
// Durations are passed in frames: 2000 ms = 120 frames, 1500 ms = 90 frames.

const CLEAR_FRAMES = 120;
const NAME_FRAMES = 90;
const BOSS_AT_MS = 240000;
const ENRAGE_AT_MS = 300000;

describe('AC-1: stageAt', () => {
  const stages = ['first', 'second'] as const;

  it('AC-1: is 1-based and returns the entry itself', () => {
    expect(stageAt(stages, 1)).toBe('first');
    expect(stageAt(stages, 2)).toBe('second');
  });

  it('AC-1: throws RangeError for 0, past the end, negative, fractional and NaN', () => {
    for (const bad of [0, 3, -1, 1.5, Number.NaN]) {
      expect(() => stageAt(stages, bad), String(bad)).toThrow(RangeError);
    }
  });

  it('AC-1: an empty table has no valid index', () => {
    expect(() => stageAt([], 1)).toThrow(RangeError);
  });
});

describe('AC-1: stage clock', () => {
  it('AC-1: a new progress starts at its index, with every flag off', () => {
    const progress = createStageProgress(1, 0);
    expect(progress.index).toBe(1);
    expect(progress.startFrame).toBe(0);
    expect(progress.bossSpawned).toBe(false);
    expect(progress.enraged).toBe(false);
    expect(progress.transition).toBeNull();
  });

  it('AC-1: stage ms is 0 at the start frame and uses the run clock rounding', () => {
    const progress = createStageProgress(1, 0);
    expect(stageElapsedMs(progress, 0)).toBe(0);
    expect(stageElapsedMs(progress, 1)).toBe(17);
    expect(stageElapsedMs(progress, 2)).toBe(33);
    expect(stageElapsedMs(progress, 60)).toBe(1000);
    expect(stageElapsedMs(progress, 14400)).toBe(240000);
  });

  it('AC-1: stage ms counts from the stage start frame, not from the run start', () => {
    const progress = createStageProgress(2, 600);
    expect(stageElapsedMs(progress, 600)).toBe(0);
    expect(stageElapsedMs(progress, 660)).toBe(1000);
  });

  it('AC-1: the spawner frame start is exact (unrounded) ms at the start of the ticked frames', () => {
    const progress = createStageProgress(1, 0);
    expect(stageFrameStartMs(progress, 1, 1)).toBe(0);
    expect(stageFrameStartMs(progress, 2, 1)).toBeCloseTo(1000 / 60, 10);
    expect(stageFrameStartMs(progress, 60, 60)).toBe(0);
    expect(stageFrameStartMs(progress, 120, 60)).toBeCloseTo(1000, 10);
  });
});

describe('AC-2: boss due', () => {
  it('AC-2: due exactly at 240000 stage ms, not one ms earlier', () => {
    const progress = createStageProgress(1, 0);
    expect(isBossDue(progress, 239999, BOSS_AT_MS)).toBe(false);
    expect(isBossDue(progress, 240000, BOSS_AT_MS)).toBe(true);
  });

  it('AC-2: due once: not due after the boss spawned', () => {
    const progress = createStageProgress(1, 0);
    progress.bossSpawned = true;
    expect(isBossDue(progress, 250000, BOSS_AT_MS)).toBe(false);
  });

  it('AC-2: still due later when it was missed (stage ms past the time)', () => {
    expect(isBossDue(createStageProgress(1, 0), 299999, BOSS_AT_MS)).toBe(true);
  });

  it('AC-4: not due during the clear phase, due again when a new stage begins', () => {
    const progress = createStageProgress(1, 0);
    startClear(progress, 100);
    expect(isBossDue(progress, 250000, BOSS_AT_MS)).toBe(false);
    advanceTransition(progress, 100 + CLEAR_FRAMES, CLEAR_FRAMES, NAME_FRAMES);
    expect(progress.bossSpawned).toBe(false);
    expect(isBossDue(progress, 240000, BOSS_AT_MS)).toBe(true);
  });
});

describe('AC-3: enrage due', () => {
  it('AC-3: due exactly at 300000 stage ms, not one ms earlier', () => {
    const progress = createStageProgress(1, 0);
    expect(isEnrageDue(progress, 299999, ENRAGE_AT_MS)).toBe(false);
    expect(isEnrageDue(progress, 300000, ENRAGE_AT_MS)).toBe(true);
  });

  it('AC-3: latches: not due again once enraged', () => {
    const progress = createStageProgress(1, 0);
    progress.enraged = true;
    expect(isEnrageDue(progress, 310000, ENRAGE_AT_MS)).toBe(false);
  });

  it('AC-3: enrage is per stage: the next stage starts not enraged', () => {
    const progress = createStageProgress(1, 0);
    progress.enraged = true;
    startClear(progress, 18000);
    advanceTransition(progress, 18000 + CLEAR_FRAMES, CLEAR_FRAMES, NAME_FRAMES);
    expect(progress.index).toBe(2);
    expect(progress.enraged).toBe(false);
  });

  it('AC-3: due during the name banner, not during the clear phase', () => {
    const named = createStageProgress(2, 0);
    named.transition = 'name';
    expect(isEnrageDue(named, 300000, ENRAGE_AT_MS)).toBe(true);
    const clearing = createStageProgress(1, 0);
    startClear(clearing, 10);
    expect(isEnrageDue(clearing, 300000, ENRAGE_AT_MS)).toBe(false);
  });
});

describe('AC-4: transition sequence', () => {
  it('AC-4: startClear sets clear and remembers the frame', () => {
    const progress = createStageProgress(1, 0);
    startClear(progress, 5000);
    expect(progress.transition).toBe('clear');
    expect(progress.transitionStartFrame).toBe(5000);
  });

  it('AC-4: startClear while a transition runs throws', () => {
    const progress = createStageProgress(1, 0);
    startClear(progress, 5000);
    expect(() => startClear(progress, 5001)).toThrow();
    const naming = createStageProgress(2, 0);
    naming.transition = 'name';
    expect(() => startClear(naming, 5001)).toThrow();
  });

  it('AC-4: nothing happens before 2000 ms (119 frames) of clear', () => {
    const progress = createStageProgress(1, 0);
    startClear(progress, 5000);
    expect(advanceTransition(progress, 5000, CLEAR_FRAMES, NAME_FRAMES)).toBe('none');
    expect(advanceTransition(progress, 5000 + CLEAR_FRAMES - 1, CLEAR_FRAMES, NAME_FRAMES)).toBe(
      'none',
    );
    expect(progress.transition).toBe('clear');
    expect(progress.index).toBe(1);
  });

  it('AC-4: at 120 frames of clear it returns loadNext and resets for the next stage', () => {
    const progress = createStageProgress(1, 0);
    progress.bossSpawned = true;
    progress.enraged = true;
    startClear(progress, 5000);
    const frames = 5000 + CLEAR_FRAMES;
    expect(advanceTransition(progress, frames, CLEAR_FRAMES, NAME_FRAMES)).toBe('loadNext');
    expect(progress.index).toBe(2);
    expect(progress.startFrame).toBe(frames);
    expect(progress.bossSpawned).toBe(false);
    expect(progress.enraged).toBe(false);
    expect(progress.transition).toBe('name');
    expect(progress.transitionStartFrame).toBe(frames);
    expect(stageElapsedMs(progress, frames)).toBe(0);
  });

  it('AC-4: the name banner lasts 90 frames, then nameDone and the transition is null', () => {
    const progress = createStageProgress(1, 0);
    startClear(progress, 5000);
    const loadFrame = 5000 + CLEAR_FRAMES;
    advanceTransition(progress, loadFrame, CLEAR_FRAMES, NAME_FRAMES);
    expect(
      advanceTransition(progress, loadFrame + NAME_FRAMES - 1, CLEAR_FRAMES, NAME_FRAMES),
    ).toBe('none');
    expect(progress.transition).toBe('name');
    expect(advanceTransition(progress, loadFrame + NAME_FRAMES, CLEAR_FRAMES, NAME_FRAMES)).toBe(
      'nameDone',
    );
    expect(progress.transition).toBeNull();
    expect(progress.index).toBe(2);
    expect(
      advanceTransition(progress, loadFrame + NAME_FRAMES + 1, CLEAR_FRAMES, NAME_FRAMES),
    ).toBe('none');
  });

  it('AC-4: with no transition running advanceTransition does nothing', () => {
    const progress = createStageProgress(1, 0);
    expect(advanceTransition(progress, 99999, CLEAR_FRAMES, NAME_FRAMES)).toBe('none');
    expect(progress.index).toBe(1);
    expect(progress.transition).toBeNull();
  });

  it('AC-4: the loadNext frame skip: the spawner skips a negative stage frame start (ticked 1 and 2)', () => {
    for (const ticked of [1, 2]) {
      const progress = createStageProgress(1, 0);
      startClear(progress, 5000);
      const frames = 5000 + CLEAR_FRAMES + ticked - 1;
      // Make the clear end on this tick: the frame count after the tick is the new start frame.
      progress.transitionStartFrame = frames - CLEAR_FRAMES;
      expect(advanceTransition(progress, frames, CLEAR_FRAMES, NAME_FRAMES)).toBe('loadNext');
      expect(progress.startFrame).toBe(frames);
      expect(stageFrameStartMs(progress, frames, ticked), `ticked ${ticked}`).toBe(-1);
    }
  });

  it('AC-4: the frame after the stage load has a non-negative stage frame start', () => {
    const progress = createStageProgress(1, 0);
    startClear(progress, 0);
    advanceTransition(progress, CLEAR_FRAMES, CLEAR_FRAMES, NAME_FRAMES);
    expect(stageFrameStartMs(progress, CLEAR_FRAMES + 1, 1)).toBe(0);
    expect(stageFrameStartMs(progress, CLEAR_FRAMES + 2, 1)).toBeCloseTo(1000 / 60, 10);
  });
});

describe('AC-6: jumpTo', () => {
  it('AC-6: resets to the given stage at the given frame with every flag off', () => {
    const progress = createStageProgress(1, 0);
    progress.bossSpawned = true;
    progress.enraged = true;
    startClear(progress, 700);
    jumpTo(progress, 2, 900);
    expect(progress.index).toBe(2);
    expect(progress.startFrame).toBe(900);
    expect(progress.bossSpawned).toBe(false);
    expect(progress.enraged).toBe(false);
    expect(progress.transition).toBeNull();
    expect(stageElapsedMs(progress, 900)).toBe(0);
  });

  it('AC-6: jumping to the stage already running still resets its clock', () => {
    const progress = createStageProgress(1, 0);
    jumpTo(progress, 1, 120);
    expect(progress.index).toBe(1);
    expect(stageElapsedMs(progress, 180)).toBe(1000);
  });
});

describe('AC-3: stageSpawnRate', () => {
  it('AC-3: the rate is unchanged when not enraged', () => {
    expect(stageSpawnRate(5, false, 1.5)).toBe(5);
    expect(stageSpawnRate(1.5, false, 1.5)).toBe(1.5);
  });

  it('AC-3: the rate is multiplied by the factor when enraged', () => {
    expect(stageSpawnRate(5, true, 1.5)).toBe(7.5);
    expect(stageSpawnRate(1, true, 1.5)).toBe(1.5);
  });
});

// Slice 16d (docs/slices/16d-mvp-reward.md) AC-2: the MVP chest holds the clear phase open.
// advanceTransition(progress, frames, clearFrames, nameFrames, mvp?: { withMvpChest, mvpPickPending }).

describe('AC-2: the MVP chest hold', () => {
  const advance = (
    progress: ReturnType<typeof createStageProgress>,
    frames: number,
    pending = false,
  ) =>
    advanceTransition(progress, frames, CLEAR_FRAMES, NAME_FRAMES, {
      withMvpChest: true,
      mvpPickPending: pending,
    });

  it('AC-2: a new progress and startClear have the chest not yet opened', () => {
    const progress = createStageProgress(1, 0);
    expect(progress.mvpChestOpened).toBe(false);
    progress.mvpChestOpened = true;
    startClear(progress, 10);
    expect(progress.mvpChestOpened).toBe(false);
  });

  it('AC-2: before the clear time is up nothing happens, with or without the chest', () => {
    const progress = createStageProgress(1, 0);
    startClear(progress, 5000);
    expect(advance(progress, 5000 + CLEAR_FRAMES - 1)).toBe('none');
    expect(progress.mvpChestOpened).toBe(false);
  });

  it('AC-2: when the clear time is up it returns openMvpChest and stays in clear on the same stage', () => {
    const progress = createStageProgress(1, 0);
    startClear(progress, 5000);
    expect(advance(progress, 5000 + CLEAR_FRAMES)).toBe('openMvpChest');
    expect(progress.transition).toBe('clear');
    expect(progress.index).toBe(1);
    expect(progress.mvpChestOpened).toBe(true);
  });

  it('AC-2: openMvpChest comes once; while a pick is pending the clear holds, however long', () => {
    const progress = createStageProgress(1, 0);
    startClear(progress, 0);
    expect(advance(progress, CLEAR_FRAMES)).toBe('openMvpChest');
    for (const frames of [CLEAR_FRAMES, CLEAR_FRAMES + 1, CLEAR_FRAMES + 600]) {
      expect(advance(progress, frames, true)).toBe('none');
    }
    expect(progress.transition).toBe('clear');
    expect(progress.index).toBe(1);
  });

  it('AC-2: the first call after the pick closed loads the next stage (name phase, flag reset)', () => {
    const progress = createStageProgress(1, 0);
    progress.bossSpawned = true;
    startClear(progress, 0);
    advance(progress, CLEAR_FRAMES);
    advance(progress, CLEAR_FRAMES + 5, true);
    const frames = CLEAR_FRAMES + 6;
    expect(advance(progress, frames, false)).toBe('loadNext');
    expect(progress.index).toBe(2);
    expect(progress.startFrame).toBe(frames);
    expect(progress.bossSpawned).toBe(false);
    expect(progress.transition).toBe('name');
    expect(progress.mvpChestOpened).toBe(false);
    expect(advance(progress, frames + NAME_FRAMES)).toBe('nameDone');
    expect(progress.transition).toBeNull();
  });

  it('AC-2: a pick resolved on the very next frame loads at once (no extra wait)', () => {
    const progress = createStageProgress(1, 0);
    startClear(progress, 0);
    expect(advance(progress, CLEAR_FRAMES)).toBe('openMvpChest');
    expect(advance(progress, CLEAR_FRAMES + 1, false)).toBe('loadNext');
  });

  it('AC-2: without the chest (the last stage, or the default) the clear still loads directly', () => {
    const progress = createStageProgress(1, 0);
    startClear(progress, 0);
    expect(
      advanceTransition(progress, CLEAR_FRAMES, CLEAR_FRAMES, NAME_FRAMES, {
        withMvpChest: false,
        mvpPickPending: false,
      }),
    ).toBe('loadNext');
    expect(progress.index).toBe(2);
  });

  it('AC-2: jumpTo resets the chest flag', () => {
    const progress = createStageProgress(1, 0);
    startClear(progress, 0);
    advance(progress, CLEAR_FRAMES);
    jumpTo(progress, 1, 200);
    expect(progress.mvpChestOpened).toBe(false);
    expect(progress.transition).toBeNull();
  });

  it('AC-2: the name phase is not held by the chest', () => {
    const progress = createStageProgress(1, 0);
    startClear(progress, 0);
    advance(progress, CLEAR_FRAMES);
    advance(progress, CLEAR_FRAMES + 1);
    expect(advance(progress, CLEAR_FRAMES + 1 + NAME_FRAMES, true)).toBe('nameDone');
  });
});
