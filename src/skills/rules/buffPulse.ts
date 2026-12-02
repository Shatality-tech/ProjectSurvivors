/**
 * Run-clock time pulse number `index` (0 = at the start) of a timer buff is due: `startMs + index
 * x everyMs`, or Infinity when that time is not before `activeUntilMs` (a pulse that would land on
 * the end of the window never happens).
 */
export function nextPulseAtMs(
  startMs: number,
  index: number,
  everyMs: number,
  activeUntilMs: number,
): number {
  const dueMs = startMs + index * everyMs;
  return dueMs < activeUntilMs ? dueMs : Infinity;
}
