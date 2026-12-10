import type { PlayerStatusId, PlayerStatusTuning } from '../player/rules/PlayerStatuses';

/** Defaults and legal strength range of one player status (the `applyPlayerStatus` hook uses them). */
export interface PlayerStatusDef {
  readonly defaultDurationMs: number;
  /** Slow and curse: fraction cut (0..0.9). Burn: damage per tick. Stun: unused (1). */
  readonly defaultStrength: number;
  /** A strength must be greater than this ... */
  readonly minStrengthExclusive: number;
  /** ... and at most this. */
  readonly maxStrength: number;
}

/** The four statuses bosses can put on the player (docs/bosses.md §2). */
export const PLAYER_STATUSES: Readonly<Record<PlayerStatusId, PlayerStatusDef>> = {
  slow: {
    defaultDurationMs: 2000,
    defaultStrength: 0.4,
    minStrengthExclusive: 0,
    maxStrength: 0.9,
  },
  stun: { defaultDurationMs: 500, defaultStrength: 1, minStrengthExclusive: 0, maxStrength: 1 },
  burn: {
    defaultDurationMs: 3000,
    defaultStrength: 4,
    minStrengthExclusive: 0,
    maxStrength: 1000,
  },
  curse: {
    defaultDurationMs: 4000,
    defaultStrength: 0.3,
    minStrengthExclusive: 0,
    maxStrength: 0.9,
  },
};

/** Stun cap, stun immunity and burn tick interval. */
export const PLAYER_STATUS_TUNING: PlayerStatusTuning = {
  stunMaxMs: 500,
  stunImmunityMs: 1500,
  burnTickMs: 500,
};
