import { ENEMY_SEPARATION, WORLD, type Separation } from '../data/world';

/** Per page-load options of a run (set once in main.ts before the game is built). */
export interface RunOptions {
  enemyPoolSize: number;
  separation: Separation;
}

const options: RunOptions = {
  enemyPoolSize: WORLD.enemyPoolSize,
  separation: ENEMY_SEPARATION,
};

// Kept outside `options` on purpose: tests assert the exact shape of getRunOptions().
let projectilePoolSize: number = WORLD.projectilePoolSize;

/** Replaces the options. RangeError unless the pool size is a positive integer. */
export function setRunOptions(next: RunOptions): void {
  if (!Number.isInteger(next.enemyPoolSize) || next.enemyPoolSize <= 0) {
    throw new RangeError(`Invalid enemy pool size: ${next.enemyPoolSize}`);
  }
  options.enemyPoolSize = next.enemyPoolSize;
  options.separation = next.separation;
}

/** Live options object (no allocation). */
export function getRunOptions(): Readonly<RunOptions> {
  return options;
}

/** Sets the projectile pool size for this page load. RangeError unless a positive integer. */
export function setProjectilePoolSize(size: number): void {
  if (!Number.isInteger(size) || size <= 0) {
    throw new RangeError(`Invalid projectile pool size: ${size}`);
  }
  projectilePoolSize = size;
}

/** Projectile pool size for this page load (100; 200 in bench mode). */
export function getProjectilePoolSize(): number {
  return projectilePoolSize;
}

// Separate from `options` for the same exact-shape reason as the projectile pool size.
let startWithMenu = true;

/** Sets whether Boot continues to the Menu scene (true) or straight into Game (false). */
export function setStartWithMenu(on: boolean): void {
  startWithMenu = on;
}

/** True when Boot should open the menu (default). */
export function getStartWithMenu(): boolean {
  return startWithMenu;
}

// Separate from `options` for the same exact-shape reason as the projectile pool size.
let startWithClickToBegin = false;

/** Sets whether the menu is preceded by the "Click to begin" screen (production only). */
export function setStartWithClickToBegin(on: boolean): void {
  startWithClickToBegin = on;
}

/** True when Boot should show the "Click to begin" screen before the menu. */
export function getStartWithClickToBegin(): boolean {
  return startWithClickToBegin;
}
