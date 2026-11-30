import { xpToNext } from './xpCurve';

/** Player level and XP. */
export interface Progression {
  /** Current level; starts at 1. */
  readonly level: number;
  /** XP into the current level, always below `xpToNext`. */
  readonly xp: number;
  /** XP needed to finish the current level. */
  readonly xpToNext: number;
  /**
   * Adds XP, levelling up as often as the threshold is reached (the surplus carries over).
   * Returns the number of levels gained. RangeError unless a non-negative integer.
   */
  addXp(amount: number): number;
}

/** Creates a progression at level 1 with 0 XP. */
export function createProgression(): Progression {
  let level = 1;
  let xp = 0;
  return {
    get level() {
      return level;
    },
    get xp() {
      return xp;
    },
    get xpToNext() {
      return xpToNext(level);
    },
    addXp(amount: number): number {
      if (!Number.isInteger(amount) || amount < 0) {
        throw new RangeError(`Invalid XP amount: ${amount}`);
      }
      xp += amount;
      let gained = 0;
      while (xp >= xpToNext(level)) {
        xp -= xpToNext(level);
        level++;
        gained++;
      }
      return gained;
    },
  };
}
