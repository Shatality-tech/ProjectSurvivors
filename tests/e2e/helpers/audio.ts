import { expect, type Page } from '@playwright/test';
import { open, setInvincible, setPickup, setSkills, state as baseState } from './runHooks';

// Shared helpers for the slice 12 specs (docs/slices/12-audio.md). Local shapes of state().audio,
// like the earlier slice specs, so these files do not depend on debug/testApi/types.ts typing.

export const SFX_KEYS = [
  'shoot',
  'hit',
  'kill',
  'pickup',
  'pulse',
  'hurt',
  'levelUp',
  'select',
  'bossSpawn',
  'win',
  'lose',
] as const;
export type SfxKeyName = (typeof SFX_KEYS)[number];
export const MUSIC_NAMES = ['menu', 'battle', 'boss', 'forest'] as const;
export type MusicName = (typeof MUSIC_NAMES)[number];

export const MUSIC_VOLUME = 0.35;
export const GAME_SIZE = { width: 960, height: 540 };

export interface MusicTrackState {
  playing: boolean;
  volume: number;
  phaserVolume: number;
}
export interface AudioState {
  loaded: string[];
  played: Record<SfxKeyName, number>;
  music: {
    current: MusicName | null;
    fading: boolean;
    tracks: Record<MusicName, MusicTrackState>;
  };
  contextState: string;
  volumeLevel: number;
  volume: number;
  muted: boolean;
  button: { x: number; y: number; visible: boolean; frame: number };
}
export interface AudioSliceState {
  scene: string;
  ready: boolean;
  frames: number;
  elapsedMs: number;
  paused: boolean;
  overlay: 'levelUp' | 'pause' | null;
  level: number;
  xp: number;
  xpToNext: number;
  audio: AudioState | null;
  enemyList: { type: string; x: number; y: number; hp: number }[];
  enemies: { active: number } | null;
  player: { hp: number } | null;
  gameOver: { outcome: string; timeMs: number } | null;
  boss: { alive: boolean; spawns: number } | null;
}

export const step = (page: Page, ms: number) => page.evaluate((m) => window.__test!.step(m), ms);
export const fullState = (page: Page): Promise<AudioSliceState> =>
  page.evaluate(() => window.__test!.state() as unknown as AudioSliceState);

/** state().audio; fails when the director does not exist yet. */
export async function audioState(page: Page): Promise<AudioState> {
  const audio = (await fullState(page)).audio;
  expect(audio, 'state().audio is null').not.toBeNull();
  return audio!;
}

export async function played(page: Page): Promise<Record<SfxKeyName, number>> {
  return (await audioState(page)).played;
}

export const spawn = (page: Page, type: string, count: number, at?: { x: number; y: number }) =>
  page.evaluate(
    ({ type, count, at }) =>
      (
        window.__test as unknown as {
          spawn(t: string, c: number, a?: { x: number; y: number }): number;
        }
      ).spawn(type, count, at),
    { type, count, at },
  );

export const setFireBoltOn = (page: Page, on: boolean) =>
  page.evaluate(
    (v) =>
      (window.__test as unknown as { setSkills(on: boolean, id?: string): void }).setSkills(
        v,
        'fireBolt',
      ),
    on,
  );

/** The common AC setup: fresh seeded run, ready, spawning off, pickup off, invincible, idle at (0, 0). */
export async function openRun(page: Page, query = '?test=1&seed=1'): Promise<void> {
  await open(page, query, false);
  await page.evaluate(() => {
    const api = window.__test as unknown as {
      setSpawning(on: boolean): void;
      setPickup(on: boolean): void;
      setInvincible(on: boolean): void;
    };
    api.setSpawning(false);
    api.setPickup(false);
    // Invincible unless a case turns it off, so stray contact never ends the run or plays hurt.
    api.setInvincible(true);
  });
}

/** Waits (real time, background loading) until every given key is in state().audio.loaded. */
export async function waitLoaded(page: Page, keys: readonly string[]): Promise<void> {
  await page.waitForFunction(
    (wanted) => {
      const audio = (window.__test?.state() as unknown as AudioSliceState | undefined)?.audio;
      return audio !== null && audio !== undefined && wanted.every((k) => audio.loaded.includes(k));
    },
    [...keys],
    { timeout: 15000 },
  );
}

/** Steps in chunks until the scene is GameOver (fails after `maxChunks`). */
export async function stepUntilGameOver(page: Page, chunkMs: number, maxChunks: number) {
  for (let i = 0; i < maxChunks; i += 1) {
    await step(page, chunkMs);
    if ((await fullState(page)).scene === 'GameOver') return;
  }
  throw new Error(`Run did not end within ${maxChunks} x ${chunkMs} ms`);
}

/** Idle player, invincibility off, Bolt off, a brute on the player: dies in about 3.5 s. */
export async function dieByBrute(page: Page, chunkMs = 100): Promise<void> {
  await setFireBoltOn(page, false);
  await setInvincible(page, false);
  expect(await spawn(page, 'brute', 1, { x: 0, y: 0 })).toBe(1);
  await stepUntilGameOver(page, chunkMs, 200);
}

export { open, setInvincible, setPickup, setSkills, baseState };

/** Maps a point in game coordinates (960x540) to page coordinates via the canvas bounding box. */
export async function canvasPoint(
  page: Page,
  gameX: number,
  gameY: number,
): Promise<{ x: number; y: number }> {
  const box = await page.locator('canvas').boundingBox();
  expect(box).not.toBeNull();
  return {
    x: box!.x + (gameX * box!.width) / GAME_SIZE.width,
    y: box!.y + (gameY * box!.height) / GAME_SIZE.height,
  };
}

/** Collects console errors and page errors. */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}
