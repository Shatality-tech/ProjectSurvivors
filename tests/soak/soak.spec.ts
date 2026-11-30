import { expect, test } from '@playwright/test';
import {
  collectErrors,
  open,
  pickUpgrade,
  setInvincible,
  setUpgradePool,
  step,
} from '../e2e/helpers/runHooks';
import { loadoutState, takeUpgrade } from '../e2e/helpers/loadout';

// Slice 08 AC-4: a full 5:00 run with invincibility on, spawning on, Orbit and Pulse owned.

const CHUNK_MS = 1000;
const MAX_CHUNKS = 600;
const BOSS_FROM_MS = 240000;
const RUN_LENGTH_MS = 300000;
const MAX_ENEMIES = 150;
const MAX_PROJECTILES = 100;
const MAX_GEMS = 200;
const MAX_ORBIT_BLADES = 3;

interface SoakState {
  elapsedMs: number;
  overlay: 'levelUp' | 'pause' | null;
  levelUp: unknown;
  enemies: { active: number } | null;
  projectiles: { active: number } | null;
  gems: { active: number } | null;
  orbitBlades: unknown[];
  pools: { name: string; active: number; total: number }[];
  boss: { alive: boolean } | null;
  gameOver: { outcome: string; timeMs: number } | null;
  skills: { id: string }[];
}

const soakState = async (page: import('@playwright/test').Page): Promise<SoakState> =>
  (await loadoutState(page)) as unknown as SoakState;

test('AC-4: 5:00 soak survives with bounded pools, boss at 4:00 and no errors', async ({
  page,
}) => {
  const errors = collectErrors(page);
  const wallStart = Date.now();

  await open(page, '?test=1&seed=1', false);
  await setInvincible(page, true);
  await takeUpgrade(page, 'sight');
  await takeUpgrade(page, 'magnumBreak');
  await setUpgradePool(page, null);

  const firstPoolTotals = new Map<string, number>();
  const peaks = { enemies: 0, projectiles: 0, gems: 0, blades: 0 };
  let chunks = 0;
  let current = await soakState(page);

  while (chunks < MAX_CHUNKS && current.gameOver === null) {
    const before = current.elapsedMs;
    await step(page, CHUNK_MS);
    chunks++;
    current = await soakState(page);

    expect(current.overlay, `chunk ${chunks}: pause overlay open`).not.toBe('pause');
    if (current.gameOver === null && current.levelUp === null) {
      expect(current.elapsedMs, `chunk ${chunks}: clock stalled`).toBeGreaterThan(before);
    }

    peaks.enemies = Math.max(peaks.enemies, current.enemies!.active);
    peaks.projectiles = Math.max(peaks.projectiles, current.projectiles!.active);
    peaks.gems = Math.max(peaks.gems, current.gems!.active);
    peaks.blades = Math.max(peaks.blades, current.orbitBlades.length);
    expect(current.enemies!.active, `chunk ${chunks}: enemies`).toBeLessThanOrEqual(MAX_ENEMIES);
    expect(current.projectiles!.active, `chunk ${chunks}: projectiles`).toBeLessThanOrEqual(
      MAX_PROJECTILES,
    );
    expect(current.gems!.active, `chunk ${chunks}: gems`).toBeLessThanOrEqual(MAX_GEMS);
    expect(current.orbitBlades.length, `chunk ${chunks}: blades`).toBeLessThanOrEqual(
      MAX_ORBIT_BLADES,
    );
    for (const pool of current.pools) {
      const first = firstPoolTotals.get(pool.name);
      if (first === undefined) firstPoolTotals.set(pool.name, pool.total);
      else expect(pool.total, `chunk ${chunks}: pool ${pool.name} total`).toBe(first);
    }

    if (current.elapsedMs >= BOSS_FROM_MS) {
      const won = current.gameOver?.outcome === 'won';
      expect(current.boss!.alive || won, `chunk ${chunks}: boss active or won`).toBe(true);
    }

    // Answer level-ups (also chained ones) with card 0 of the full catalog.
    while (current.gameOver === null && current.overlay === 'levelUp') {
      await pickUpgrade(page, 0);
      current = await soakState(page);
    }
  }

  const wallSeconds = (Date.now() - wallStart) / 1000;
  console.log(
    `soak peaks: ${JSON.stringify(peaks)} chunks=${chunks} elapsedMs=${current.elapsedMs}`,
  );
  console.log(`soak wall time: ${wallSeconds.toFixed(1)} s`);

  expect(current.gameOver, 'run ended within 600 chunks').not.toBeNull();
  expect(['won', 'timeUp']).toContain(current.gameOver!.outcome);
  expect(current.elapsedMs).toBeLessThanOrEqual(RUN_LENGTH_MS);
  const ids = current.skills.map((w) => w.id);
  expect(ids).toEqual(expect.arrayContaining(['fireBolt', 'sight', 'magnumBreak']));
  expect(errors).toEqual([]);
});
