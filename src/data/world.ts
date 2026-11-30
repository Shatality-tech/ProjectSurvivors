/** How crowded enemies are kept apart: no push-apart, or an Arcade group self-collider. */
export type Separation = 'none' | 'arcade';

/** World distances in px and pool sizes (docs/design-numbers.md sections 5 and 6). */
export const WORLD = {
  spawnRingRadius: 600,
  recycleRadius: 900,
  enemyPoolSize: 150,
  benchEnemyPoolSize: 300,
  projectilePoolSize: 100,
  benchProjectilePoolSize: 200,
  gemPoolSize: 200,
} as const;

/**
 * How enemies push each other apart: the Arcade group self-collider, chosen by `npm run bench`
 * (cheap enough with 300 enemies; see docs/perf.md and decisions.md).
 */
export const ENEMY_SEPARATION: Separation = 'arcade';
