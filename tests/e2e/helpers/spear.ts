import { expect, type Page } from '@playwright/test';
import { setUpgradePool, step } from './runHooks';
import { openClass, read, spawnWithHp, type Slice16State } from './bash';
import { setSkillOn, takeUpgradeTimes } from './loadout';

// Local shapes of the slice 19b state additions (docs/slices/19b-spear-skills-sonic-wave.md, "Test API").

export const FRAME_MS = 17;
export const HUGE_HP = 100000;

export interface LinesState {
  fired: number;
  rolls: number;
  hits: number;
  looksVisible: number;
}

export type SpearState = Slice16State & {
  lines: LinesState | null;
  evolutions: string[];
  passives: Record<string, number> | null;
  boss: { alive: boolean; hp: number; x: number; y: number } | null;
  levelUp: {
    choices: { id: string; level: number }[];
    evolution: string | null;
  } | null;
  skills: (Slice16State['skills'][number] & { evolved?: boolean })[];
  strikes: (NonNullable<Slice16State['strikes']> & { flashVisible: number }) | null;
};

export const spearState = (page: Page): Promise<SpearState> =>
  read(page) as unknown as Promise<SpearState>;

/**
 * Opens the Knight run (quiet, invincible), turns Bash off and takes each `[skillId, level]`
 * (Pierce, Peco Peco Ride...) to its level through the level-up cards; passives are `[id, level]` too.
 * Leaves the overlay closed and the pool restored.
 */
export async function openSpearRun(
  page: Page,
  taken: readonly (readonly [string, number])[],
  options: { bashOn?: boolean } = {},
): Promise<void> {
  await openClass(page, 'knight');
  if (options.bashOn !== true) await setSkillOn(page, false, 'bash');
  for (const [id, level] of taken) await takeUpgradeTimes(page, id, level);
  await setUpgradePool(page, null);
  await step(page, 100);
  expect((await spearState(page)).overlay).toBeNull();
}

/** Roots every regular enemy and, when `boss`, the boss, for a long time. */
export const rootEnemies = (page: Page, boss = false): Promise<void> =>
  page.evaluate((withBoss) => {
    const api = window.__test as unknown as {
      applyStatus(t: 'all' | 'boss', s: string, o?: { durationMs: number }): number;
    };
    api.applyStatus('all', 'root', { durationMs: 20000 });
    if (withBoss) api.applyStatus('boss', 'root', { durationMs: 20000 });
  }, boss);

/** Spawns one enemy per entry, in order, then roots them all. */
export async function spawnRooted(
  page: Page,
  enemies: readonly { type: string; x: number; y: number; hp?: number }[],
): Promise<void> {
  for (const enemy of enemies) {
    const spawned = await spawnWithHp(
      page,
      enemy.type,
      1,
      { x: enemy.x, y: enemy.y },
      enemy.hp ?? HUGE_HP,
    );
    expect(spawned, `spawn ${enemy.type}`).toBe(1);
  }
  await rootEnemies(page);
}

/** The skill entry with `id`; fails if not owned. */
export async function skillState(page: Page, id: string) {
  const skill = (await spearState(page)).skills.find((entry) => entry.id === id);
  expect(skill, `skill ${id} owned`).toBeDefined();
  return skill!;
}
