import type { RunOutcome } from './runOutcome';

/** What the GameOver screen shows about the finished run. */
export interface RunSummary {
  timeMs: number;
  kills: number;
  level: number;
  /** How the run ended. */
  outcome: RunOutcome;
  /** The damage table as text rows (`Name  12,345  41%`), or `No damage dealt`. */
  damageRows: string[];
}

/** Formats milliseconds as 'm:ss' with seconds floored (6000 -> '0:06'). RangeError on negative or non-finite. */
export function formatRunTime(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) throw new RangeError(`Invalid run time: ${ms}`);
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
}
