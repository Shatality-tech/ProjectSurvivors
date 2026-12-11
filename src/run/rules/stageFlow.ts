/**
 * Pure rules of the stage flow: which stage a run is in, its clock, when its boss and enrage are
 * due, and the clear / name-banner transition between stages. Durations are in run-clock frames
 * (the caller converts ms once). No Phaser, no `data/` import: the numbers come in as arguments.
 */

/** The transition phase between stages: the "Stage clear" (or "MVP!") banner, then the new stage's name banner. */
export type StageTransition = 'clear' | 'name';

/** The MVP chest inputs of `advanceTransition` (omit it for a stage without a chest). */
export interface MvpHold {
  /** True if this stage's boss opens an MVP chest after the clear. */
  withMvpChest: boolean;
  /** True while its card pick is open. */
  mvpPickPending: boolean;
}

/** What `advanceTransition` did this frame. */
export type TransitionStep = 'none' | 'openMvpChest' | 'loadNext' | 'nameDone';

/** Mutable state of the stage a run is in. One object per run, reused for every stage. */
export interface StageProgress {
  /** 1-based stage index. */
  index: number;
  /** Run-clock frame count at which this stage's clock started. */
  startFrame: number;
  /** True once this stage's boss has spawned. */
  bossSpawned: boolean;
  /** True once this stage's elite has spawned (one per stage). */
  eliteSpawned: boolean;
  /** True once this stage enraged (latches until the next stage). */
  enraged: boolean;
  /** The running transition, or null. */
  transition: StageTransition | null;
  /** Run-clock frame count at which the current transition (or its current phase) started. */
  transitionStartFrame: number;
  /** True once this clear opened its MVP chest (reset by `startClear` and `jumpTo`). */
  mvpChestOpened: boolean;
}

/** The entry `index` (1-based) of a stage table. RangeError unless an integer in 1..length. */
export function stageAt<T>(stages: readonly T[], index: number): T {
  if (!Number.isInteger(index) || index < 1 || index > stages.length) {
    throw new RangeError(`Invalid stage index: ${index} (1..${stages.length})`);
  }
  return stages[index - 1]!;
}

/** A fresh progress for stage `index`, whose clock starts at run-clock frame `startFrame`. */
export function createStageProgress(index: number, startFrame: number): StageProgress {
  return {
    index,
    startFrame,
    bossSpawned: false,
    eliteSpawned: false,
    enraged: false,
    transition: null,
    transitionStartFrame: startFrame,
    mvpChestOpened: false,
  };
}

/** Stage time in ms after `frames` run-clock frames; rounded like the run clock. */
export function stageElapsedMs(progress: Readonly<StageProgress>, frames: number): number {
  return Math.round(((frames - progress.startFrame) * 1000) / 60);
}

/**
 * Exact (unrounded) stage time at the start of the `tickedFrames` that just ran, for the spawner's
 * wave row lookup. Returns -1 when it would be negative: a stage that loaded during this tick has
 * no frame to spawn in yet, and `waveAt` must never see a negative time.
 */
export function stageFrameStartMs(
  progress: Readonly<StageProgress>,
  totalFrames: number,
  tickedFrames: number,
): number {
  const frameStartMs = ((totalFrames - tickedFrames - progress.startFrame) * 1000) / 60;
  return frameStartMs < 0 ? -1 : frameStartMs;
}

/** True when the stage's boss should spawn now: not yet spawned, not clearing, and the time came. */
export function isBossDue(
  progress: Readonly<StageProgress>,
  stageMs: number,
  bossAtMs: number,
): boolean {
  return !progress.bossSpawned && progress.transition !== 'clear' && stageMs >= bossAtMs;
}

/**
 * True when the stage's elite should spawn now: not yet spawned, spawning enabled, not clearing,
 * and the time came. Unlike the boss, the elite respects the spawning switch (it only ignores the
 * alive cap), so a run with spawning off never meets it.
 */
export function isEliteDue(
  progress: Readonly<StageProgress>,
  stageMs: number,
  eliteAtMs: number,
  spawningEnabled: boolean,
): boolean {
  return (
    !progress.eliteSpawned &&
    spawningEnabled &&
    progress.transition !== 'clear' &&
    stageMs >= eliteAtMs
  );
}

/** True when the stage should enrage now: not yet enraged, not clearing, and the time came. */
export function isEnrageDue(
  progress: Readonly<StageProgress>,
  stageMs: number,
  enrageAtMs: number,
): boolean {
  return !progress.enraged && progress.transition !== 'clear' && stageMs >= enrageAtMs;
}

/** Starts the clear phase at run-clock frame `frames`. Throws while a transition is running. */
export function startClear(progress: StageProgress, frames: number): void {
  if (progress.transition !== null) {
    throw new Error(`Cannot start a clear during the '${progress.transition}' transition`);
  }
  progress.transition = 'clear';
  progress.transitionStartFrame = frames;
  progress.mvpChestOpened = false;
}

/**
 * Moves the transition on at run-clock frame `frames`. After `clearFrames` of clear it loads the
 * next stage (progress reset for `index + 1`, clock starting now, name phase begins) and returns
 * 'loadNext'; after `nameFrames` of name it ends the transition and returns 'nameDone'. 'none'
 * otherwise, also when no transition runs.
 *
 * With `mvp.withMvpChest` the clear is held open instead: when its time is up the first call returns
 * 'openMvpChest' once (and stays in clear); while `mvp.mvpPickPending` it returns 'none'; the first
 * call after the pick closed loads the next stage. (The run is paused during the pick, so no
 * frames run while it is open.)
 */
export function advanceTransition(
  progress: StageProgress,
  frames: number,
  clearFrames: number,
  nameFrames: number,
  mvp?: Readonly<MvpHold>,
): TransitionStep {
  if (progress.transition === 'clear' && frames - progress.transitionStartFrame >= clearFrames) {
    if (mvp?.withMvpChest) {
      if (!progress.mvpChestOpened) {
        progress.mvpChestOpened = true;
        return 'openMvpChest';
      }
      if (mvp.mvpPickPending) return 'none';
    }
    progress.index++;
    progress.startFrame = frames;
    progress.bossSpawned = false;
    progress.eliteSpawned = false;
    progress.enraged = false;
    progress.transition = 'name';
    progress.transitionStartFrame = frames;
    progress.mvpChestOpened = false;
    return 'loadNext';
  }
  if (progress.transition === 'name' && frames - progress.transitionStartFrame >= nameFrames) {
    progress.transition = null;
    return 'nameDone';
  }
  return 'none';
}

/** Resets the progress to stage `index` starting at run-clock frame `frames`, no transition (the `setStage` hook). */
export function jumpTo(progress: StageProgress, index: number, frames: number): void {
  progress.index = index;
  progress.startFrame = frames;
  progress.bossSpawned = false;
  progress.eliteSpawned = false;
  progress.enraged = false;
  progress.transition = null;
  progress.transitionStartFrame = frames;
  progress.mvpChestOpened = false;
}

/** Spawns per second of the current wave row, boosted by `enrageSpawnFactor` while enraged. */
export function stageSpawnRate(
  spawnsPerSecond: number,
  enraged: boolean,
  enrageSpawnFactor: number,
): number {
  return enraged ? spawnsPerSecond * enrageSpawnFactor : spawnsPerSecond;
}
