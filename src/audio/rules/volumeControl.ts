/** Master volume rules of the sound button and the M key. Pure: every function returns a new value. */

/** Volume setting: a level index into the volume steps, plus a mute flag set by the M key. */
export interface VolumeState {
  /** Index into the volume levels; the last level is muted. */
  level: number;
  /** Muted by the M key (the level is kept, so unmuting returns to it). */
  mutedByKey: boolean;
}

/** True when muted by M or at the last (muted) level. */
export function isMuted(state: VolumeState, levelCount: number): boolean {
  return state.mutedByKey || state.level === levelCount - 1;
}

/**
 * A click on the sound button. While muted by M it only unmutes, at the current level. Otherwise
 * it moves to the next level and wraps from the muted level back to the first.
 */
export function clickVolume(state: VolumeState, levelCount: number): VolumeState {
  if (state.mutedByKey) return { level: state.level, mutedByKey: false };
  return { level: (state.level + 1) % levelCount, mutedByKey: false };
}

/**
 * The M key. From unmuted it mutes and keeps the level. From muted by M it unmutes back to that
 * level. From the muted level it unmutes to the first level (100 %).
 */
export function toggleMuteKey(state: VolumeState, levelCount: number): VolumeState {
  if (state.mutedByKey) return { level: state.level, mutedByKey: false };
  if (state.level === levelCount - 1) return { level: 0, mutedByKey: false };
  return { level: state.level, mutedByKey: true };
}

/** Master volume to apply: 0 when muted, else the level's volume. */
export function effectiveVolume(state: VolumeState, levels: readonly number[]): number {
  if (isMuted(state, levels.length)) return 0;
  return levels[state.level]!;
}
