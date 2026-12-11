import type { BreakBarTuning } from '../enemies/rules/breakBar';

/** Boss break bar numbers (docs/design-numbers.md). Status fill amounts are `breakPower` in `data/statuses.ts`. */
export const BREAK_BAR: BreakBarTuning = {
  firstSize: 100,
  sizeGrowth: 1.5,
  drainPerSecond: 4,
  drainDelayMs: 2000,
  brokenMs: 3000,
  brokenDamageFactor: 1.3,
  punishFactor: 2,
};
