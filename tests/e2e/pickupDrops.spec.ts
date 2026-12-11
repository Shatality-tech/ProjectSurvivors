import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { setMove, setPickup, setSkills, step } from './helpers/runHooks';
import { setSpawning, setStage, stepFrames } from './helpers/waves';
import { pickMvpCard } from './helpers/mvp';
import {
  collect,
  dropPickup,
  openQuiet,
  read,
  spawnEnemy,
  type PickupsState,
} from './helpers/pickups';

// Slice 15c AC-4, AC-5 (docs/slices/15c-elite-chest-pickups.md): kill drops, pools, determinism,
// stage clear and the setStage hook.

const KINDS = ['redPotion', 'yggdrasilBerry', 'awakeningPotion', 'battleManual', 'gemVacuum'];

/**
 * Kills many 1-HP regular enemies with the player idle: waves of 100 enemies on the ring (seeded
 * angles), Knight skills on, gem and pickup collection off. Returns every pickup seen on the field.
 */
async function killWaves(page: Page, waves: number): Promise<PickupsState> {
  await openQuiet(page);
  await setSkills(page, true);
  await setMove(page, 0, 0);
  let s = await read(page);
  for (let wave = 0; wave < waves; wave++) {
    await spawnEnemy(page, 'tarou', 100, { x: 90, y: 0 }, 1);
    await step(page, 1500);
    s = await read(page);
  }
  return s;
}

test.describe('AC-4: drops and pools', () => {
  test('AC-4: regular kills drop pickups now and then (about 1 %), of the known kinds', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const s = await killWaves(page, 12);
    expect(s.kills).toBeGreaterThan(500);
    expect(s.pickups.length).toBeGreaterThan(0);
    // Far fewer than one per kill: the drop chance is 1 %.
    expect(s.pickups.length).toBeLessThan(s.kills * 0.05);
    for (const pickup of s.pickups) expect(KINDS).toContain(pickup.kind);
    expect(s.chests).toEqual([]);
  });

  test('AC-4: the same seed and inputs drop the same pickups at the same places', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const first = await killWaves(page, 8);
    const second = await killWaves(page, 8);
    expect(first.pickups.length).toBeGreaterThan(0);
    expect(second.pickups).toEqual(first.pickups);
    expect(second.kills).toBe(first.kills);
  });

  test('AC-4: before the elite exists the other streams are untouched: a same-seed run matches enemies and crits exactly', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    // Spawner on, skills on, drops possible; the whole state of enemies and combat repeats.
    const runOnce = async () => {
      await openQuiet(page);
      await setSpawning(page, true);
      await setSkills(page, true);
      await setPickup(page, false);
      await step(page, 40000);
      const s = (await page.evaluate(() => window.__test!.state())) as unknown as {
        enemyList: unknown;
        kills: number;
        combat: { crits: number } | null;
        pickups: unknown;
      };
      return { enemies: s.enemyList, kills: s.kills, crits: s.combat?.crits, pickups: s.pickups };
    };
    const first = await runOnce();
    const second = await runOnce();
    expect(second).toEqual(first);
  });

  test('AC-4: the pickup pool holds 24, a drop past the cap is skipped', async ({ page }) => {
    await openQuiet(page);
    for (let i = 0; i < 26; i++) await dropPickup(page, 'redPotion', 200 + i * 30, 200);
    const s = await read(page);
    expect(s.pickups).toHaveLength(24);
    expect(s.pickups[0]).toEqual({ kind: 'redPotion', x: 200, y: 200 });
    const pool = s.pools.find((entry) => entry.name === 'pickups');
    expect(pool).toMatchObject({ active: 24, total: 24 });
  });

  test('AC-4: the chest pool holds 4, a drop past the cap is skipped', async ({ page }) => {
    await openQuiet(page);
    for (let i = 0; i < 6; i++) await dropPickup(page, 'chest', 200 + i * 30, 200);
    const s = await read(page);
    expect(s.chests).toHaveLength(4);
    const pool = s.pools.find((entry) => entry.name === 'chests');
    expect(pool).toMatchObject({ active: 4, total: 4 });
  });

  test('AC-4: a collected pickup frees its slot for the next drop', async ({ page }) => {
    await openQuiet(page);
    for (let i = 0; i < 23; i++) await dropPickup(page, 'gemVacuum', 200 + i * 30, 200);
    await dropPickup(page, 'redPotion', 0, 0); // the 24th, collected at once
    await stepFrames(page, 3);
    expect((await read(page)).pickups).toHaveLength(23);
    await dropPickup(page, 'battleManual', 300, -200);
    await dropPickup(page, 'battleManual', 330, -200); // past the cap again
    const s = await read(page);
    expect(s.pickups).toHaveLength(24);
    expect(s.pickups[23]).toEqual({ kind: 'battleManual', x: 300, y: -200 });
  });

  test('AC-4: pickups and chests never despawn by time', async ({ page }) => {
    await openQuiet(page);
    await dropPickup(page, 'battleManual', 300, 300);
    await dropPickup(page, 'chest', -300, 300);
    await step(page, 120000);
    const s = await read(page);
    expect(s.pickups).toEqual([{ kind: 'battleManual', x: 300, y: 300 }]);
    expect(s.chests).toEqual([{ x: -300, y: 300 }]);
  });
});

test.describe('AC-5: transition and hooks', () => {
  test('AC-5: dropPickup puts each kind and the chest on the field, listed with kind and place', async ({
    page,
  }) => {
    await openQuiet(page);
    for (const [i, kind] of KINDS.entries()) await dropPickup(page, kind, 100 + i * 40, 150);
    await dropPickup(page, 'chest', -200, -200);
    const s = await read(page);
    expect(s.pickups).toEqual(KINDS.map((kind, i) => ({ kind, x: 100 + i * 40, y: 150 })));
    expect(s.chests).toEqual([{ x: -200, y: -200 }]);
  });

  test('AC-5: a stage clear keeps pickups, chests and pickup timers', async ({ page }) => {
    await openQuiet(page);
    await collect(page, 'battleManual');
    await collect(page, 'awakeningPotion');
    await dropPickup(page, 'redPotion', 400, 300);
    await dropPickup(page, 'chest', -400, 300);
    await setSkills(page, true);
    expect(await spawnEnemy(page, 'boss', 1, { x: 100, y: 0 }, 1)).toBe(1);
    let s = await read(page);
    for (let i = 0; i < 200 && s.stage.transition !== 'clear'; i++) {
      await stepFrames(page, 1);
      s = await read(page);
    }
    expect(s.stage.transition).toBe('clear');
    expect(s.pickups).toEqual([{ kind: 'redPotion', x: 400, y: 300 }]);
    expect(s.chests).toEqual([{ x: -400, y: 300 }]);
    expect(s.pickupBuffs.battleManualMs).toBeGreaterThan(0);
    // Through the whole transition into stage 2 (2000 ms clear, the MVP chest pick of slice 16d,
    // 1500 ms name banner) they are still there.
    await stepFrames(page, 120);
    await pickMvpCard(page);
    await stepFrames(page, 10);
    s = await read(page);
    expect(s.stage.index).toBe(2);
    expect(s.pickups).toEqual([{ kind: 'redPotion', x: 400, y: 300 }]);
    expect(s.chests).toEqual([{ x: -400, y: 300 }]);
    expect(s.pickupBuffs.battleManualMs).toBeGreaterThan(20000);
    expect(s.pickupBuffs.battleManualMs).toBeLessThan(30000);
    expect(s.enemies!.active).toBe(0);
  });

  test('AC-5: the timers survive the stage transition on the run clock', async ({ page }) => {
    await openQuiet(page);
    await collect(page, 'battleManual');
    await setSkills(page, true);
    expect(await spawnEnemy(page, 'boss', 1, { x: 100, y: 0 }, 1)).toBe(1);
    // Slice 16d: the run pauses on the MVP chest after the 120 clear frames; the pick frames do not
    // count, so 140 + 1 + 270 steps still run about 400 frames of the run clock.
    await stepFrames(page, 140);
    await pickMvpCard(page);
    await stepFrames(page, 270);
    const s = await read(page);
    expect(s.stage.index).toBe(2);
    // About 400 frames (6.7 s) have run since the pickup.
    expect(s.pickupBuffs.battleManualMs).toBeGreaterThan(22000);
    expect(s.pickupBuffs.battleManualMs).toBeLessThan(24000);
  });

  test('AC-5: setStage releases every pickup and chest', async ({ page }) => {
    await openQuiet(page);
    for (let i = 0; i < 5; i++) await dropPickup(page, KINDS[i]!, 200 + i * 40, 100);
    await dropPickup(page, 'chest', -200, 100);
    await dropPickup(page, 'chest', -240, 100);
    await setStage(page, 2);
    const s = await read(page);
    expect(s.pickups).toEqual([]);
    expect(s.chests).toEqual([]);
    expect(s.pools.find((entry) => entry.name === 'pickups')!.active).toBe(0);
    expect(s.pools.find((entry) => entry.name === 'chests')!.active).toBe(0);
    // The released slots are reusable.
    await dropPickup(page, 'redPotion', 300, 100);
    expect((await read(page)).pickups).toHaveLength(1);
  });

  test('AC-5: setStage is a clean jump for the pickup timers too (plan)', async ({ page }) => {
    await openQuiet(page);
    await collect(page, 'awakeningPotion');
    await collect(page, 'battleManual');
    await setStage(page, 2);
    const s = await read(page);
    expect(s.pickupBuffs).toEqual({ awakeningMs: 0, battleManualMs: 0 });
    expect(s.pickupCooldownScale).toBe(1);
  });
});
