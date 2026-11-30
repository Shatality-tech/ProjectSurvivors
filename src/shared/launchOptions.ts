import { ENEMY_SEPARATION, WORLD, type Separation } from '../data/world';

/** How this page load runs the game. Set once in main.ts from the URL, before the game is built. */
export interface LaunchOptions {
  /** Regular enemy slots in the pool (150; 300 in bench mode). */
  enemyPoolSize: number;
  /** Projectile pool size (100; 200 in bench mode). */
  projectilePoolSize: number;
  /** How enemies push each other apart. */
  separation: Separation;
  /** Boot continues to the menu (true) or straight into a run (false, test mode default). */
  startWithMenu: boolean;
  /** The menu is preceded by the "Click to begin" screen (production only). */
  startWithClickToBegin: boolean;
}

const options: LaunchOptions = {
  enemyPoolSize: WORLD.enemyPoolSize,
  projectilePoolSize: WORLD.projectilePoolSize,
  separation: ENEMY_SEPARATION,
  startWithMenu: true,
  startWithClickToBegin: false,
};

/**
 * Changes the options given; the others (and any given as undefined) keep their value. RangeError
 * unless every pool size given is a positive integer (nothing changes then).
 */
export function setLaunchOptions(changes: Partial<LaunchOptions>): void {
  requirePositiveInteger('enemy pool size', changes.enemyPoolSize);
  requirePositiveInteger('projectile pool size', changes.projectilePoolSize);
  if (changes.enemyPoolSize !== undefined) options.enemyPoolSize = changes.enemyPoolSize;
  if (changes.projectilePoolSize !== undefined) {
    options.projectilePoolSize = changes.projectilePoolSize;
  }
  if (changes.separation !== undefined) options.separation = changes.separation;
  if (changes.startWithMenu !== undefined) options.startWithMenu = changes.startWithMenu;
  if (changes.startWithClickToBegin !== undefined) {
    options.startWithClickToBegin = changes.startWithClickToBegin;
  }
}

/** The live options object (no allocation). */
export function getLaunchOptions(): Readonly<LaunchOptions> {
  return options;
}

function requirePositiveInteger(name: string, value: number | undefined): void {
  if (value === undefined) return;
  if (!Number.isInteger(value) || value <= 0) throw new RangeError(`Invalid ${name}: ${value}`);
}
