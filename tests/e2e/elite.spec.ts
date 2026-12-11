import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { setMove, setSkills } from './helpers/runHooks';
import { setSpawning, setStage, stepFrames } from './helpers/waves';
import { mvpState, pickMvpCard } from './helpers/mvp';
import {
  openQuiet,
  pulseSpawning,
  read,
  spawnEnemy,
  stepToJustBeforeElite,
  ELITE_FRAMES,
} from './helpers/pickups';

// Slice 15c AC-1 (docs/slices/15c-elite-chest-pickups.md): the stage elite at stage time 120000.
// Quiet run (skills, gem pickup and spawning off). The elite respects setSpawning(false), so the
// tests turn spawning on for one frame at the due time. Stage 1 elite: Thief Bug Male, 50 x 8 HP.

const ELITE_HP = 400;
const STAGE_2_ELITE_HP = 880; // Bigfoot 110 x 8
const GOLD = 0xffc83c;
const SPAWN_RING = 600;

/** Kites the live elite with skills on until it dies (see the comment in the kill test). */
async function killEliteKiting(page: Page) {
  await setSkills(page, true);
  let s = await read(page);
  let last = s.elite;
  for (let i = 0; i < 2400 && s.elite.alive; i++) {
    const dx = s.elite.x - s.player!.x;
    const dy = s.elite.y - s.player!.y;
    const distance = Math.hypot(dx, dy);
    const toward = distance > 95 ? 1 : distance < 70 ? -1 : 0;
    await setMove(page, (toward * dx) / distance, (toward * dy) / distance);
    await stepFrames(page, 5);
    s = await read(page);
    if (s.elite.alive) last = s.elite;
  }
  await setMove(page, 0, 0);
  return { s, last };
}

test.describe('AC-1: elite', () => {
  test('AC-1: before 120000 there is no elite; at 120000 exactly one spawns with HP x8, size x1.5', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openQuiet(page, 'knight');
    let s = await read(page);
    expect(s.elite).toMatchObject({ spawned: false, alive: false });

    await stepToJustBeforeElite(page);
    s = await read(page);
    expect(s.stage.stageMs).toBeLessThan(120000);
    await setSpawning(page, true);
    expect(s.elite.spawned).toBe(false);

    await stepFrames(page, 1);
    await setSpawning(page, false);
    s = await read(page);
    expect(s.stage.stageMs).toBeGreaterThanOrEqual(120000);
    expect(s.elite).toMatchObject({ spawned: true, alive: true, hp: ELITE_HP, maxHp: ELITE_HP });
    expect(s.elite.radius).toBeCloseTo(33, 5); // thiefBugMale radius 22 x 1.5
    // On the spawn ring around the player (idle at the origin), not in the regular enemyList.
    expect(Math.hypot(s.elite.x - s.player!.x, s.elite.y - s.player!.y)).toBeCloseTo(
      SPAWN_RING,
      -1,
    );
    expect(s.enemyList.every((enemy) => enemy.hp !== ELITE_HP)).toBe(true);
  });

  test('AC-1: with spawning off the elite does not spawn at 120000 (it respects the flag)', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openQuiet(page, 'knight');
    await stepFrames(page, 7300);
    expect((await read(page)).elite.spawned).toBe(false);
    // Turning spawning on later still brings it.
    await pulseSpawning(page);
    expect((await read(page)).elite).toMatchObject({ spawned: true, alive: true });
  });

  test('AC-1: it spawns even when the max-alive cap is full', async ({ page }) => {
    test.setTimeout(120_000);
    await openQuiet(page, 'knight');
    // Fill the regular pool completely (spawn returns 0 once it is full).
    let spawned = 0;
    for (let i = 0; i < 60; i++) {
      const count = await spawnEnemy(page, 'tarou', 20, undefined, 100000);
      spawned += count;
      if (count < 20) break;
    }
    expect(spawned).toBeGreaterThan(100);
    expect(await spawnEnemy(page, 'tarou', 1)).toBe(0);
    await stepToJustBeforeElite(page);
    await pulseSpawning(page);
    expect((await read(page)).elite).toMatchObject({ spawned: true, alive: true, hp: ELITE_HP });
  });

  test('AC-1: same speed as the regular brute (it walks toward the player at 50 px/s)', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openQuiet(page, 'knight');
    await stepToJustBeforeElite(page);
    await pulseSpawning(page);
    const first = await read(page);
    await stepFrames(page, 60);
    const second = await read(page);
    const distanceBefore = Math.hypot(first.elite.x, first.elite.y);
    const distanceAfter = Math.hypot(second.elite.x, second.elite.y);
    expect(distanceBefore - distanceAfter).toBeGreaterThan(40);
    expect(distanceBefore - distanceAfter).toBeLessThan(60);
  });

  test('AC-1: its gold tint shows in looks', async ({ page }) => {
    test.setTimeout(120_000);
    await openQuiet(page, 'knight');
    await stepToJustBeforeElite(page);
    await pulseSpawning(page);
    const looks = (await read(page)).statuses.looks;
    // Where the elite tint lives in `looks` is not fixed by the plan: `looks.elite.tint` or `looks.eliteTint`.
    expect(looks.elite?.tint ?? looks.eliteTint ?? null).toBe(GOLD);
  });

  test('AC-1: killed, it drops no gem, counts as a kill and a chest lies where it died', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openQuiet(page, 'knight');
    await stepToJustBeforeElite(page);
    await pulseSpawning(page);
    let s = await read(page);
    // The Spawner may add a regular enemy on the pulse frame; the elite is told apart by state().elite.
    const killsBefore = s.kills;
    const result = await killEliteKiting(page);
    s = result.s;
    const last = result.last;
    expect(s.elite.alive).toBe(false);
    expect(s.elite.spawned).toBe(true);
    // Every regular kill drops one gem (pickup is off, so they stay); the elite's kill drops none.
    const regularKills = s.kills - killsBefore - 1;
    expect(regularKills).toBeGreaterThanOrEqual(0);
    expect(s.gems!.active).toBe(regularKills);
    expect(s.chests).toHaveLength(1);
    expect(Math.hypot(s.chests[0]!.x - last.x, s.chests[0]!.y - last.y)).toBeLessThan(15);
    expect(s.overlay).toBeNull();
  });

  test('AC-1: only one elite per stage, also when the stage runs past 2:00 again', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openQuiet(page, 'knight');
    await stepToJustBeforeElite(page);
    await pulseSpawning(page);
    let { s } = await killEliteKiting(page);
    expect(s.elite.alive).toBe(false);
    const kills = s.kills;
    await setSkills(page, false);
    await setSpawning(page, true);
    await stepFrames(page, 600);
    await setSpawning(page, false);
    s = await read(page);
    expect(s.elite).toMatchObject({ spawned: true, alive: false });
    expect(s.kills).toBe(kills);
  });

  test('AC-1: the elite resets on setStage(n) and on the next stage', async ({ page }) => {
    test.setTimeout(120_000);
    await openQuiet(page, 'knight');
    await stepToJustBeforeElite(page);
    await pulseSpawning(page);
    expect((await read(page)).elite.alive).toBe(true);
    await setStage(page, 2);
    let s = await read(page);
    expect(s.elite).toMatchObject({ spawned: false, alive: false });
    expect(s.stage.index).toBe(2);
    // The new stage's clock starts at 0, so its elite is due again 120000 ms later.
    await stepFrames(page, ELITE_FRAMES - 1);
    await pulseSpawning(page);
    s = await read(page);
    expect(s.elite).toMatchObject({ spawned: true, alive: true });
    // Stage 2's brute is the Bigfoot (HP 110 x 8 = 880).
    expect(s.elite.maxHp).toBe(STAGE_2_ELITE_HP);
  });

  test('AC-1: a stage clear loads the next stage with a fresh elite flag', async ({ page }) => {
    test.setTimeout(120_000);
    await openQuiet(page, 'knight');
    await stepToJustBeforeElite(page);
    await pulseSpawning(page);
    expect((await read(page)).elite.spawned).toBe(true);
    // A 1-HP boss on the field dies to the first hit and clears stage 1.
    await page.evaluate(() =>
      (
        window.__test as unknown as {
          spawn(t: string, c: number, a: { x: number; y: number }, o: { hp: number }): number;
        }
      ).spawn('boss', 1, { x: 100, y: 0 }, { hp: 1 }),
    );
    await setSkills(page, true);
    // Slice 16d: the clear ends in the MVP chest; stage 2 loads when a card is picked.
    for (let i = 0; i < 100 && !(await mvpState(page)).levelUp?.mvp; i++)
      await stepFrames(page, 10);
    await pickMvpCard(page);
    const s = await read(page);
    expect(s.stage.index).toBe(2);
    expect(s.elite).toMatchObject({ spawned: false, alive: false });
  });
});
