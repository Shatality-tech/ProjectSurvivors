/** How a run ended. */
export type RunOutcome = 'won' | 'died' | 'timeUp';

/**
 * Priority: playerDead gives 'died'; bossKilled gives 'won'; elapsedMs >= runLengthMs gives
 * 'timeUp'; otherwise null (the run goes on). Positional arguments so the per-frame call allocates nothing.
 */
export function decideOutcome(
  playerDead: boolean,
  bossKilled: boolean,
  elapsedMs: number,
  runLengthMs: number,
): RunOutcome | null {
  if (playerDead) return 'died';
  if (bossKilled) return 'won';
  if (elapsedMs >= runLengthMs) return 'timeUp';
  return null;
}
