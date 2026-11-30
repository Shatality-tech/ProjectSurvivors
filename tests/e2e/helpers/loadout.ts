import { expect, type Page } from '@playwright/test';
import {
  grantXp,
  pickUpgrade,
  setUpgradePool,
  state,
  step,
  type ProgressionState,
} from './runHooks';

// Local shapes of the slice 07 state additions (docs/slices/07-orbit-pulse-passives.md, "Test hooks").

export interface LoadoutWeapon {
  id: string;
  level: number;
  damage: number;
  cooldownMs: number;
  count: number;
  pierce: number;
  range: number;
  speed: number;
}
export interface PassiveLevelsState {
  swiftness: number;
  might: number;
  haste: number;
  magnet: number;
}
export interface EnemyListEntry {
  type: string;
  x: number;
  y: number;
  hp: number;
}
export type LoadoutState = Omit<ProgressionState, 'weapons' | 'player'> & {
  weapons: LoadoutWeapon[];
  player: {
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    speed: number;
  } | null;
  /** Gem pickup radius in px; null before ready. */
  pickupRadius: number | null;
  passives: PassiveLevelsState | null;
  orbitBlades: { x: number; y: number }[];
  enemyList: EnemyListEntry[];
};

export const loadoutState = (page: Page): Promise<LoadoutState> =>
  page.evaluate(() => window.__test!.state() as unknown as LoadoutState);

/** Turns one weapon on or off (`setWeapons(on, id)`). */
export const setWeaponOn = (page: Page, on: boolean, id: string) =>
  page.evaluate(
    ({ on, id }) =>
      (window.__test as unknown as { setWeapons(on: boolean, id?: string): void }).setWeapons(
        on,
        id,
      ),
    { on, id },
  );

/**
 * "Take X" from the spec: restrict the pool to [id], grant exactly the XP for the next level,
 * step(100) to open the level-up, pick the card of `id`. Does not step afterwards, so the run is
 * still paused when this returns.
 */
export async function takeUpgrade(page: Page, id: string): Promise<void> {
  await setUpgradePool(page, [id]);
  const before = await state(page);
  await grantXp(page, before.xpToNext - before.xp);
  await step(page, 100);
  const s = await state(page);
  expect(s.levelUp).not.toBeNull();
  const index = s.levelUp!.choices.findIndex((choice) => choice.id === id);
  expect(index).toBeGreaterThanOrEqual(0);
  await pickUpgrade(page, index);
}

/** Takes `id` `times` times in a row. */
export async function takeUpgradeTimes(page: Page, id: string, times: number): Promise<void> {
  for (let i = 0; i < times; i++) await takeUpgrade(page, id);
}

/** The weapon entry with `id` in state().weapons; fails if not owned. */
export async function weaponOf(page: Page, id: string): Promise<LoadoutWeapon> {
  const s = await loadoutState(page);
  const weapon = s.weapons.find((w) => w.id === id);
  expect(weapon, `weapon ${id} owned`).toBeDefined();
  return weapon!;
}

/** Active regular enemies of `type` from state().enemyList. */
export async function enemiesOfType(page: Page, type: string): Promise<EnemyListEntry[]> {
  const s = await loadoutState(page);
  return s.enemyList.filter((e) => e.type === type);
}

/** Angle in degrees (0..360, +y down) of a blade around the player. */
export function angleAround(
  center: { x: number; y: number },
  point: { x: number; y: number },
): number {
  const degrees = (Math.atan2(point.y - center.y, point.x - center.x) * 180) / Math.PI;
  return (degrees + 360) % 360;
}

/** Distance from the player to a point. */
export function distanceFrom(
  center: { x: number; y: number },
  point: { x: number; y: number },
): number {
  return Math.hypot(point.x - center.x, point.y - center.y);
}

/** (to - from) mod 360, in [0, 360). */
export function turnedBy(from: number, to: number): number {
  return (((to - from) % 360) + 360) % 360;
}

/**
 * Name of the error thrown by `window.__test[hook](...args)`, or 'none'. `args` must be JSON-serializable.
 */
export async function errorNameOf(page: Page, hook: string, args: unknown[]): Promise<string> {
  return page.evaluate(
    ({ name, rawArgs }) => {
      const api = window.__test as unknown as Record<string, (...a: unknown[]) => unknown>;
      try {
        api[name]!(...rawArgs);
        return 'none';
      } catch (e) {
        if (e instanceof RangeError) return 'RangeError';
        if (e instanceof TypeError) return 'TypeError';
        if (e instanceof Error) return 'Error';
        return String(e);
      }
    },
    { name: hook, rawArgs: args },
  );
}
