import { expect, type Page } from '@playwright/test';
import { setInvincible, step } from './runHooks';
import { openClass, spawnWithHp } from './bash';
import { setSkillOn } from './loadout';

// Local shapes of the slice 17 state additions (docs/slices/17-swordman-kit.md, "state() additions").
// Kept local, like the earlier slice specs, so these files do not depend on debug/testApi/types.ts.

export const FRAME_MS = 17;
/** Enough HP that nothing in these specs kills the target. */
export const HUGE_HP = 100000;

export interface KitSkillState {
  id: string;
  level: number;
  damage: number;
  cooldownMs: number;
  range: number;
  area: number;
  effectDurationMs: number;
  effectStrength: number;
}
export interface TimedBonusState {
  skill: string;
  active: boolean;
  untilMs: number;
  glowVisible: boolean;
}
export interface BuffState {
  skill: string;
  active: boolean;
  untilMs: number;
  readyAtMs: number;
  auraVisible: boolean;
}
export interface NovaState {
  skill: string;
  textureKey: string;
  ringVisible: boolean;
  ringScale: number;
}
export interface KitState {
  scene: string;
  frames: number;
  elapsedMs: number;
  kills: number;
  paused: boolean;
  overlay: 'levelUp' | 'pause' | null;
  character: string | null;
  invulnerabilityMs: number;
  skills: KitSkillState[];
  timedBonuses: TimedBonusState[] | null;
  buffs: BuffState[] | null;
  novas: NovaState[] | null;
  passives: Record<string, number> | null;
  player: { x: number; y: number; hp: number; maxHp: number } | null;
  enemyList: { type: string; x: number; y: number; hp: number }[];
  boss: { alive: boolean; hp: number; x: number; y: number };
  statuses: { list: string[][]; boss: string[] };
  feel: { damageNumbers: number; lastDamageText: string } | null;
  strikes: { fired: number; rolls: number } | null;
  levelUp: { choices: { id: string; level: number }[] } | null;
  gameOver: { outcome: string } | null;
}

export const kit = (page: Page): Promise<KitState> =>
  page.evaluate(() => window.__test!.state() as unknown as KitState);

/** The skills entry with `id`; fails if not owned. */
export async function kitSkill(page: Page, id: string): Promise<KitSkillState> {
  const found = (await kit(page)).skills.find((skill) => skill.id === id);
  expect(found, `skill ${id} owned`).toBeDefined();
  return found!;
}

/** The novas entry of `id`; fails if not owned. */
export async function novaOf(page: Page, id: string): Promise<NovaState> {
  const novas = (await kit(page)).novas;
  expect(novas, 'state().novas').not.toBeNull();
  const found = novas!.find((nova) => nova.skill === id);
  expect(found, `nova ${id}`).toBeDefined();
  return found!;
}

/** The buffs entry of `id`; fails if not owned. */
export async function buffOf(page: Page, id: string): Promise<BuffState> {
  const buffs = (await kit(page)).buffs;
  expect(buffs, 'state().buffs').not.toBeNull();
  const found = buffs!.find((buff) => buff.skill === id);
  expect(found, `buff ${id}`).toBeDefined();
  return found!;
}

/** The timedBonuses entry of `id`; fails if not owned. */
export async function timedBonusOf(page: Page, id: string): Promise<TimedBonusState> {
  const bonuses = (await kit(page)).timedBonuses;
  expect(bonuses, 'state().timedBonuses').not.toBeNull();
  const found = bonuses!.find((bonus) => bonus.skill === id);
  expect(found, `timed bonus ${id}`).toBeDefined();
  return found!;
}

/** One frame (17 ms) at a time until `done` holds; returns that state. Fails after `maxFrames`. */
export async function stepUntilKit(
  page: Page,
  done: (state: KitState) => boolean,
  maxFrames = 400,
): Promise<KitState> {
  for (let frame = 0; frame < maxFrames; frame++) {
    await step(page, FRAME_MS);
    const state = await kit(page);
    if (done(state)) return state;
  }
  throw new Error(`condition not reached within ${maxFrames} frames`);
}

/**
 * The Swordman run of the slice 17 specs: `?test=1&seed=1&class=swordman`, spawning off, pickup off,
 * Bash off (unless `bashOn`), player idle at (0, 0), invincible unless `mortal`.
 */
export async function openKit(
  page: Page,
  options: { mortal?: boolean; bashOn?: boolean } = {},
): Promise<void> {
  await openClass(page, 'swordman', options.mortal !== true);
  if (options.bashOn !== true) await setSkillOn(page, false, 'bash');
}

/** Spawns an unkillable enemy of `type` at `at` and returns nothing; the spawn must succeed. */
export async function spawnTough(
  page: Page,
  type: string,
  at: { x: number; y: number },
): Promise<void> {
  expect(await spawnWithHp(page, type, 1, at, HUGE_HP)).toBe(1);
}

/** Presses Esc (the run pauses on the next frame) and steps one frame so the overlay opens. */
export async function pauseWithEsc(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await step(page, FRAME_MS);
  expect((await kit(page)).overlay).toBe('pause');
}

/** Presses Esc again to resume. */
export async function resumeWithEsc(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await step(page, FRAME_MS);
  expect((await kit(page)).overlay).toBeNull();
}

export { setInvincible };
