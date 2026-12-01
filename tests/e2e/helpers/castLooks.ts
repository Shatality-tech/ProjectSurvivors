import { expect, type Page } from '@playwright/test';
import { FRAME_MS, kit, type KitState } from './swordmanKit';
import { step } from './runHooks';

// Local shapes of the slice 18 state additions (docs/slices/18-cast-circle-bench-close.md, section 6)
// and the spec's formulas, kept local so e2e files do not import src.

export interface CastCircleState {
  visible: boolean;
  x: number;
  y: number;
  feetY: number;
  tint: number;
  scale: number;
  alpha: number;
  shownCount: number;
}
export interface CallOutState {
  visible: boolean;
  text: string;
  x: number;
  bottomY: number;
  playerTop: number;
  alpha: number;
  shownCount: number;
}
export interface LooksState extends KitState {
  castCircle: CastCircleState | null;
  callOut: CallOutState | null;
  pools: { name: string; active: number; total: number }[];
}

export const CIRCLE_MS = 200;
export const CIRCLE_START_SCALE = 0.6;
export const CIRCLE_START_ALPHA = 0.8;
export const CALL_OUT_MS = 900;
export const CALL_OUT_FADE_START_MS = 600;
export const CALL_OUT_RISE_PX = 12;
export const CALL_OUT_GAP_PX = 4;
export const FIRE_MAIN = 0xff8a2a;
/** Tolerance on a readout that depends on a continuous formula. */
export const EPS = 0.02;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
export const circleScaleAt = (ageMs: number): number =>
  CIRCLE_START_SCALE + (1 - CIRCLE_START_SCALE) * clamp01(ageMs / CIRCLE_MS);
export const circleAlphaAt = (ageMs: number): number =>
  CIRCLE_START_ALPHA * (1 - clamp01(ageMs / CIRCLE_MS));
export const callOutRiseAt = (ageMs: number): number =>
  CALL_OUT_RISE_PX * clamp01(ageMs / CALL_OUT_MS);
export const callOutAlphaAt = (ageMs: number): number =>
  1 - clamp01((ageMs - CALL_OUT_FADE_START_MS) / (CALL_OUT_MS - CALL_OUT_FADE_START_MS));

export const looks = (page: Page): Promise<LooksState> =>
  page.evaluate(() => window.__test!.state() as unknown as LooksState);

/** One frame at a time until `done` holds; returns that state. */
export async function stepUntilLooks(
  page: Page,
  done: (state: LooksState) => boolean,
  maxFrames = 600,
): Promise<LooksState> {
  for (let frame = 0; frame < maxFrames; frame++) {
    await step(page, FRAME_MS);
    const state = await looks(page);
    if (done(state)) return state;
  }
  throw new Error(`condition not reached within ${maxFrames} frames`);
}

/** The pool named `name` from state().pools. */
export async function poolOf(
  page: Page,
  name: string,
): Promise<{ name: string; active: number; total: number } | undefined> {
  return (await looks(page)).pools.find((pool) => pool.name === name);
}

/** Steps whole seconds until the scene is GameOver (the mortal player dies). */
export async function runUntilGameOver(page: Page): Promise<LooksState> {
  for (let second = 0; second < 60; second++) {
    await step(page, 1000);
    const state = await looks(page);
    if (state.scene === 'GameOver') return state;
  }
  throw new Error('the run did not end');
}

export async function restartWithEnter(page: Page): Promise<void> {
  await page.keyboard.press('Enter');
  await step(page, 100);
  expect((await kit(page)).scene).toBe('Game');
}
