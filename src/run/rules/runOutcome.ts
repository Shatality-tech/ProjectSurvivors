/** How a run ended. There is no time-up: only death loses, only the last stage's boss wins. */
export type RunOutcome = 'won' | 'died';

/**
 * Priority: playerDead gives 'died'; finalBossKilled (the last stage's boss) gives 'won';
 * otherwise null (the run goes on). Positional arguments so the per-frame call allocates nothing.
 */
export function decideOutcome(playerDead: boolean, finalBossKilled: boolean): RunOutcome | null {
  if (playerDead) return 'died';
  if (finalBossKilled) return 'won';
  return null;
}
