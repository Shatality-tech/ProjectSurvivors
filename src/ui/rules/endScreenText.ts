import type { RunOutcome } from '../../run/rules/runOutcome';

/** Title per way the run can end. */
export const OUTCOME_TITLES: Readonly<Record<RunOutcome, string>> = {
  won: 'Victory',
  timeUp: "Time's up",
  died: 'Game Over',
};

/** Hint line on the end screen; lists every input that restarts the run. */
export const RESTART_HINT = 'Press Enter, Space or click to restart';
