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

/** Chosen by `npm run bench` (slice 03, 2026-11-29): Arcade group self-collider, p95 0.80 ms with 300 enemies (rule: arcade if ≤ 8 ms). */
export const ENEMY_SEPARATION: Separation = 'arcade';
