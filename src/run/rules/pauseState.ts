/** Why the run is paused: the level-up overlay or the Esc/blur pause overlay. */
export type PauseReason = 'levelUp' | 'menu';

/** The single pause mechanism of a run: at most one reason at a time. */
export interface PauseState {
  /** Current reason; null while running (or after the run ended). */
  readonly reason: PauseReason | null;
  /** True once the run is over; nothing can pause it again. */
  readonly ended: boolean;
  /** Running and not ended: pauses with `reason` and returns true. Otherwise false, nothing changes. */
  pause(reason: PauseReason): boolean;
  /** Paused with exactly `reason`: runs again, true. Otherwise false. */
  resume(reason: PauseReason): boolean;
  /** Run over: clears the reason; every later pause() returns false. */
  end(): void;
}

/** Creates a running, not-ended pause state. */
export function createPauseState(): PauseState {
  let reason: PauseReason | null = null;
  let ended = false;
  return {
    get reason() {
      return reason;
    },
    get ended() {
      return ended;
    },
    pause(next: PauseReason): boolean {
      if (ended || reason !== null) return false;
      reason = next;
      return true;
    },
    resume(current: PauseReason): boolean {
      if (reason !== current) return false;
      reason = null;
      return true;
    },
    end(): void {
      ended = true;
      reason = null;
    },
  };
}
