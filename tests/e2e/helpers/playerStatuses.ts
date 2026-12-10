import type { Page } from '@playwright/test';

// Local shapes of the slice 16b test hook and state additions
// (docs/slices/16b-player-statuses-fire-wall.md, "Test plan" and "Implementation plan").

export type PlayerStatusName = 'slow' | 'stun' | 'burn' | 'curse';

export interface PlayerStatusEntry {
  id: PlayerStatusName;
  endMs: number;
  strength: number;
}

export interface PlayerStatusesState {
  scene: string;
  elapsedMs: number;
  frames: number;
  kills: number;
  player: {
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    speed: number;
    invulnerable: boolean;
    statuses: PlayerStatusEntry[];
    stunImmuneUntilMs: number;
  };
  feel: { shaking: boolean } | null;
  combat: { crits: number } | null;
  enemyList: { type: string; x: number; y: number; hp: number }[];
  fireWalls: FireWallEntry[];
  pools: { name: string; active: number; total: number }[];
  gameOver: { timeMs: number; kills: number; level: number } | null;
}

/** One live wall: centre, long-axis angle (radians), length, thickness and end time. */
export interface FireWallEntry {
  x: number;
  y: number;
  angle: number;
  length: number;
  width: number;
  endMs: number;
}

export const FRAME_MS = 1000 / 60;

export const readPlayerState = (page: Page): Promise<PlayerStatusesState> =>
  page.evaluate(() => window.__test!.state() as unknown as PlayerStatusesState);

/** Calls the hook; returns 'applied' | 'immune', or `error:<name>` when it threw. */
export const applyPlayerStatus = (
  page: Page,
  id: unknown,
  durationMs?: number,
  strength?: number,
): Promise<string> =>
  page.evaluate(
    ({ id, durationMs, strength }) => {
      try {
        const result = (
          window.__test as unknown as {
            applyPlayerStatus(i: unknown, d?: number, s?: number): string;
          }
        ).applyPlayerStatus(id, durationMs, strength);
        return result;
      } catch (error) {
        return `error:${(error as Error).name}`;
      }
    },
    { id, durationMs, strength },
  );

/** Steps whole frames until the run clock is at or past `targetMs`. */
export async function stepToElapsed(page: Page, targetMs: number): Promise<PlayerStatusesState> {
  const now = (await readPlayerState(page)).elapsedMs;
  const frames = Math.max(0, Math.ceil((targetMs - now) / FRAME_MS - 1e-9));
  if (frames > 0) await page.evaluate((count) => window.__test!.step((count * 1000) / 60), frames);
  return readPlayerState(page);
}
