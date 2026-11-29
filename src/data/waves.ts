import type { EnemyId } from './enemies';

/** First row of design-numbers section 4. Phase 5 replaces it with the full schedule. */
export const EARLY_WAVE: {
  readonly spawnIntervalMs: number;
  readonly maxAlive: number;
  readonly enemy: EnemyId;
} = { spawnIntervalMs: 1000, maxAlive: 20, enemy: 'walker' };
