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
import { openClass } from '../e2e/helpers/bash';

// Slice 08 AC-4 (slice 15: stops at 5:00, no time-up): a full 5:00 run with invincibility on, spawning on, Orbit owned (Wizard).
// Slice 17 AC-6: the same bounds for a Knight with Magnum Break, Provoke and Endure owned.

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
  stage: { index: number; transition: string | null };
  gameOver: { outcome: string; timeMs: number } | null;
  skills: { id: string }[];
}

const soakState = async (page: import('@playwright/test').Page): Promise<SoakState> =>
  (await loadoutState(page)) as unknown as SoakState;

/** Opens the run and takes the skills the case needs (the soak loop restores the full class pool). */
type Setup = (page: import('@playwright/test').Page) => Promise<void>;

/**
 * One full 5:00 run: `setup` opens the page and takes its skills; the loop then steps 1 s at a time
 * (answering level-ups with card 0) and checks the bounds; at the end `expectedIds` are all owned.
 */
async function runSoak(
  page: import('@playwright/test').Page,
  setup: Setup,
  expectedIds: string[],
): Promise<void> {
  const errors = collectErrors(page);
  const wallStart = Date.now();

  await setup(page);
  await setUpgradePool(page, null);

  const firstPoolTotals = new Map<string, number>();
  const peaks = { enemies: 0, projectiles: 0, gems: 0, blades: 0 };
  let chunks = 0;
  let current = await soakState(page);

  while (chunks < MAX_CHUNKS && current.gameOver === null && current.elapsedMs < RUN_LENGTH_MS) {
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
      // Slice 15: killing the stage 1 boss loads stage 2, so the boss may be gone (stage index 2), or
      // be dead during the 2 s "Stage clear" window (transition 'clear', index still 1).
      const clearedStage = current.stage.index > 1 || current.stage.transition === 'clear';
      expect(
        current.boss!.alive || won || clearedStage,
        `chunk ${chunks}: boss active, won or stage cleared`,
      ).toBe(true);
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

  // Slice 15: there is no time-up; the soak stops at 5:00 and accepts a run that is still going.
  expect(chunks, 'stopped within 600 chunks').toBeLessThanOrEqual(MAX_CHUNKS);
  if (current.gameOver !== null) expect(current.gameOver.outcome).toBe('won');
  else
    expect(current.elapsedMs, 'still running at the limit').toBeGreaterThanOrEqual(RUN_LENGTH_MS);
  expect(current.elapsedMs).toBeLessThanOrEqual(RUN_LENGTH_MS + CHUNK_MS);
  const ids = current.skills.map((w) => w.id);
  expect(ids).toEqual(expect.arrayContaining(expectedIds));
  expect(errors).toEqual([]);
}

test('AC-4: 5:00 soak survives with bounded pools, boss at 4:00 and no errors', async ({
  page,
}) => {
  await runSoak(
    page,
    async (p) => {
      await open(p, '?test=1&seed=1', false);
      await setInvincible(p, true);
      await takeUpgrade(p, 'sight');
    },
    ['fireBolt', 'sight'],
  );
});

test('AC-6: Knight 5:00 soak (Magnum Break, Provoke, Endure) survives with the same bounds', async ({
  page,
}) => {
  await runSoak(
    page,
    async (p) => {
      await openClass(p, 'knight');
      // openClass turns the spawner and gem pickup off; the soak needs the real waves and gems.
      await p.evaluate(() => {
        const api = window.__test as unknown as {
          setSpawning(on: boolean): void;
          setPickup(on: boolean): void;
        };
        api.setSpawning(true);
        api.setPickup(true);
      });
      await setInvincible(p, true);
      await takeUpgrade(p, 'magnumBreak');
      await takeUpgrade(p, 'provoke');
      await takeUpgrade(p, 'endure');
    },
    ['bash', 'magnumBreak', 'provoke', 'endure'],
  );
});
