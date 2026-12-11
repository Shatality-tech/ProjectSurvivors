import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import {
  collectErrors,
  dropGem,
  setInvincible,
  setMove,
  setPickup,
  setSkills,
  spawn,
  step,
} from './helpers/runHooks';
import { fullState, waitLoaded } from './helpers/audio';
import { pickMvpCard } from './helpers/mvp';
import { openWave, quietRun, setSpawning, setStage, state, stepFrames } from './helpers/waves';

const setBossSkills = (page: Page, ids: string[] | null) =>
  page.evaluate(
    (value) =>
      (window.__test as unknown as { setBossSkills(ids: string[] | null): void }).setBossSkills(
        value,
      ),
    ids,
  );

// Slice 15 (docs/slices/15-stage-engine-prontera-culvert.md): the stage engine and Prontera Culvert.
// One run-clock frame is 1000/60 ms; the clear phase is 120 frames (2000 ms), the name banner 90 (1500 ms).

const CLEAR_FRAMES = 120;
const NAME_FRAMES = 90;
const BOSS_FRAMES = 14400; // 240000 ms
const ENRAGE_FRAMES = 18000; // 300000 ms
/** Culvert floor after the grey recolour (owner request 2026-12-11; was the pack red-brown 0x763b36). */
const CULVERT_GROUND = 0x6b6e70;
const FOREST_GROUND = 0x2c4a34;
const STAGE_1_IDS = ['tarou', 'thiefBug', 'thiefBugMale'];
const STAGE_2_IDS = ['spore', 'wolf', 'bigfoot'];

/** Spawns a boss with 1 HP; it dies to the first Fire Bolt hit. Returns the spawn count. */
const spawnWeakBoss = (page: Page, x = 250, y = 0) =>
  page.evaluate(
    ({ x, y }) =>
      (
        window.__test as unknown as {
          spawn(t: string, c: number, a: { x: number; y: number }, o: { hp: number }): number;
        }
      ).spawn('boss', 1, { x, y }, { hp: 1 }),
    { x, y },
  );

const callSetStage = (page: Page, n: unknown): Promise<string> =>
  page.evaluate((value) => {
    try {
      (window.__test as unknown as { setStage(n: unknown): void }).setStage(value);
      return 'ok';
    } catch (error) {
      return (error as Error).name;
    }
  }, n);

/** Steps one frame at a time until the stage transition is 'clear'; returns the frame count then. */
async function stepUntilClear(page: Page, maxFrames = 600): Promise<number> {
  for (let i = 0; i < maxFrames; i++) {
    await stepFrames(page, 1);
    const s = await state(page);
    if (s.stage.transition === 'clear') return s.frames;
  }
  throw new Error('the stage never reached the clear phase');
}

/**
 * Quiet stage 1 run with a boss killed by Fire Bolt on the field: regular enemies and gems are
 * placed first. Spawning, gem pickup off (gems wait for the clear); skills on.
 */
async function setupBossKill(page: Page, gemXp: number): Promise<void> {
  await openWave(page);
  await setSpawning(page, false);
  await setPickup(page, false);
  expect(await spawn(page, 'tarou', 4, { x: -450, y: 0 })).toBe(4);
  await dropGem(page, 300, 300, gemXp);
  await dropGem(page, -300, 300, gemXp);
  await dropGem(page, 0, -300, gemXp);
  await step(page, 1);
  expect(await spawnWeakBoss(page)).toBe(1);
}

test.describe('AC-1: stage table and clock', () => {
  test('AC-1: a new run is stage 1, Prontera Culvert, clock 0, not enraged, no transition', async ({
    page,
  }) => {
    await openWave(page);
    const s = await state(page);
    expect(s.stage).toEqual({
      index: 1,
      id: 'pronteraCulvert',
      name: 'Prontera Culvert',
      stageMs: 0,
      enraged: false,
      transition: null,
      maxAlive: 20,
    });
    expect(s.stageBanner).toBeNull();
  });

  test('AC-1: stageMs advances with the run clock', async ({ page }) => {
    await openWave(page);
    await quietRun(page);
    await step(page, 1000);
    let s = await state(page);
    expect(s.stage.stageMs).toBe(s.elapsedMs);
    expect(s.stage.stageMs).toBe(1000);
    await stepFrames(page, 1);
    s = await state(page);
    expect(s.stage.stageMs).toBe(s.elapsedMs);
  });

  test('AC-1: the ground is the culvert floor in stage 1', async ({ page }) => {
    await openWave(page);
    const art = (await page.evaluate(() => window.__test!.state())) as unknown as {
      art: { groundSample: number };
    };
    expect(art.art.groundSample).toBe(CULVERT_GROUND);
  });

  test('AC-1: only Tarou, Thief Bug and Thief Bug Male spawn in stage 1 (130 s of spawns)', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openWave(page);
    await setSkills(page, false);
    await setPickup(page, false);
    const seen = new Set<string>();
    for (let chunk = 0; chunk < 13; chunk++) {
      await step(page, 10000);
      const s = await state(page);
      for (const enemy of s.enemyList) seen.add(enemy.type);
      for (const enemy of s.enemyList) expect(STAGE_1_IDS).toContain(enemy.type);
      if (chunk === 0) expect(s.enemyList.length).toBeGreaterThan(0);
      // Counts by role keep their keys: tarou counts as walker, thiefBug as swarmer.
      const tarou = s.enemyList.filter((enemy) => enemy.type === 'tarou').length;
      expect(s.enemyTypes!.walker).toBe(tarou);
    }
    expect([...seen].sort()).toEqual([...STAGE_1_IDS].sort());
  });
});

test.describe('AC-2: boss per stage', () => {
  test('AC-2: the boss spawns once at stage time 240000, not one frame earlier, with the boss music', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openWave(page);
    await quietRun(page);
    await waitLoaded(page, ['battle', 'boss']);
    await stepFrames(page, BOSS_FRAMES - 1);
    let s = await state(page);
    expect(s.stage.stageMs).toBeLessThan(240000);
    expect(s.boss!.alive).toBe(false);
    expect(s.boss!.spawns).toBe(0);

    await stepFrames(page, 1);
    s = await state(page);
    expect(s.stage.stageMs).toBe(240000);
    expect(s.boss!.alive).toBe(true);
    expect(s.boss!.spawns).toBe(1);
    await stepFrames(page, 2);
    expect((await fullState(page)).audio!.music.current).toBe('boss');

    await step(page, 5000);
    s = await state(page);
    expect(s.boss!.spawns).toBe(1);
    expect(s.gameOver).toBeNull();
  });

  test('AC-2: at stage time 299999 nothing ends and the boss is alive', async ({ page }) => {
    test.setTimeout(120_000);
    await openWave(page);
    await quietRun(page);
    await stepFrames(page, ENRAGE_FRAMES - 1);
    const s = await state(page);
    expect(s.stage.stageMs).toBeLessThan(300000);
    expect(s.stage.enraged).toBe(false);
    expect(s.scene).toBe('Game');
    expect(s.gameOver).toBeNull();
    expect(s.boss!.alive).toBe(true);
    expect(s.boss!.enrageFactor).toBe(1);
  });

  test('AC-2: stage 2 has its own boss at its own stage time 240000 after the transition', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await setupBossKill(page, 1);
    await stepUntilClear(page);
    await setSkills(page, false);
    await setSpawning(page, false);
    await stepFrames(page, CLEAR_FRAMES);
    await pickMvpCard(page); // slice 16d: the MVP chest holds the clear until a card is picked
    let s = await state(page);
    expect(s.stage.index).toBe(2);
    expect(s.boss!.alive).toBe(false);
    await stepFrames(page, BOSS_FRAMES - 1);
    s = await state(page);
    expect(s.stage.stageMs).toBeLessThan(240000);
    expect(s.boss!.alive).toBe(false);
    await stepFrames(page, 1);
    s = await state(page);
    expect(s.stage.stageMs).toBe(240000);
    expect(s.boss!.alive).toBe(true);
    expect(s.scene).toBe('Game');
  });
});

test.describe('AC-3: enrage, no time loss', () => {
  test('AC-3: at stage time 300000 the stage is enraged and the boss factor is 1.3', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openWave(page);
    await quietRun(page);
    await stepFrames(page, ENRAGE_FRAMES - 1);
    expect((await state(page)).stage.enraged).toBe(false);
    await stepFrames(page, 1);
    const s = await state(page);
    expect(s.stage.stageMs).toBe(300000);
    expect(s.stage.enraged).toBe(true);
    expect(s.boss!.alive).toBe(true);
    expect(s.boss!.enrageFactor).toBe(1.3);
  });

  test('AC-3: the run does not end at 300000 or 310000 (no timeUp), still stage 1', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openWave(page);
    await quietRun(page);
    await step(page, 300000);
    let s = await state(page);
    expect(s.scene).toBe('Game');
    expect(s.gameOver).toBeNull();
    expect(s.stage.enraged).toBe(true);
    await step(page, 10000);
    s = await state(page);
    expect(s.elapsedMs).toBe(310000);
    expect(s.scene).toBe('Game');
    expect(s.gameOver).toBeNull();
    expect(s.stage.index).toBe(1);
    expect(s.stage.enraged).toBe(true);
  });

  test('AC-3: the boss moves 1.3 times as fast once enraged', async ({ page }) => {
    test.setTimeout(120_000);
    await openWave(page);
    await quietRun(page);
    await setBossSkills(page, []); // the stage 1 boss is the GTB: its rushes would disturb the speed reading
    await stepFrames(page, ENRAGE_FRAMES - 120);
    // The boss has reached the idle player; the player now runs away in a straight line and the
    // boss follows at its own speed. Speed = distance moved by the boss / time, before and after.
    await setMove(page, 1, 0);
    await stepFrames(page, 30);
    const speedOver = async (frames: number): Promise<number> => {
      const before = await state(page);
      await stepFrames(page, frames);
      const after = await state(page);
      const moved = Math.hypot(after.boss!.x - before.boss!.x, after.boss!.y - before.boss!.y);
      return moved / ((after.elapsedMs - before.elapsedMs) / 1000);
    };
    const calm = await speedOver(30);
    expect((await state(page)).stage.enraged).toBe(false);
    await stepFrames(page, 60);
    expect((await state(page)).stage.enraged).toBe(true);
    const angry = await speedOver(30);
    expect(calm).toBeGreaterThan(60);
    expect(angry / calm).toBeGreaterThan(1.25);
    expect(angry / calm).toBeLessThan(1.35);
  });

  test('AC-3: enrage resets on the next stage', async ({ page }) => {
    test.setTimeout(120_000);
    await openWave(page);
    await quietRun(page);
    await step(page, 300000);
    expect((await state(page)).stage.enraged).toBe(true);
    await setStage(page, 2);
    const s = await state(page);
    expect(s.stage.enraged).toBe(false);
    expect(s.stage.stageMs).toBe(0);
  });

  test('AC-3: death still loses with outcome died', async ({ page }) => {
    await openWave(page);
    await quietRun(page);
    await setInvincible(page, false);
    expect(await spawn(page, 'thiefBugMale', 1, { x: 0, y: 0 })).toBe(1);
    for (let i = 0; i < 30 && (await state(page)).scene !== 'GameOver'; i++) await step(page, 1000);
    const s = await state(page);
    expect(s.scene).toBe('GameOver');
    expect(s.gameOver!.outcome).toBe('died');
  });
});

test.describe('AC-4: transition', () => {
  test('AC-4: the boss kill clears the field, credits the gems and starts the clear phase', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await setupBossKill(page, 1);
    await setInvincible(page, false);
    const before = await state(page);
    expect(before.enemies!.active).toBe(4); // the boss slot is not counted
    expect(before.boss!.alive).toBe(true);
    expect(before.gems!.active).toBe(3);
    expect(before.kills).toBe(0);
    expect(before.xp).toBe(0);

    await stepUntilClear(page);
    const s = await state(page);
    expect(s.stage.transition).toBe('clear');
    expect(s.stage.index).toBe(1);
    expect(s.enemies!.active).toBe(0);
    expect(s.boss!.alive).toBe(false);
    expect(s.gems!.active).toBe(0);
    expect(s.kills).toBe(1); // the boss only: released enemies give no kill
    expect(s.xp).toBe(3); // the three gems, credited at once
    expect(s.level).toBe(1);
    expect(s.stageBanner).toBe('MVP!'); // slice 16d: was 'Stage clear'
    expect(s.gameOver).toBeNull();
    expect(errors).toEqual([]);
  });

  test('AC-4: gem XP that fills a level opens the level-up as usual', async ({ page }) => {
    await setupBossKill(page, 3);
    await stepUntilClear(page);
    const s = await state(page);
    expect(s.level).toBe(2);
    expect(s.overlay).toBe('levelUp');
    expect(s.xp).toBe(4); // 9 XP in total, 5 spent on level 1
    expect(s.stage.transition).toBe('clear');
  });

  test('AC-4: the MVP! banner lasts 2000 ms, then the MVP chest, then stage 2 loads with its name banner for 1500 ms', async ({
    page,
  }) => {
    await setupBossKill(page, 1);
    const clearFrame = await stepUntilClear(page);
    await setSkills(page, false);

    await stepFrames(page, CLEAR_FRAMES - 1);
    let s = await state(page);
    expect(s.frames).toBe(clearFrame + CLEAR_FRAMES - 1);
    expect(s.stage.index).toBe(1);
    expect(s.stage.transition).toBe('clear');
    expect(s.stageBanner).toBe('MVP!'); // slice 16d: was 'Stage clear'

    await stepFrames(page, 1); // the clear time is up: the MVP chest opens, the stage is still 1
    s = await state(page);
    expect(s.stage.index).toBe(1);
    await pickMvpCard(page); // slice 16d: picking loads stage 2
    s = await state(page);
    expect(s.stage).toEqual({
      index: 2,
      id: 'payonForest',
      name: 'Payon Forest',
      stageMs: 0,
      enraged: false,
      transition: 'name',
      maxAlive: 20,
    });
    expect(s.stageBanner).toBe('Payon Forest');
    expect(s.hud!.stage).toBe('Payon Forest');
    const art = (await page.evaluate(() => window.__test!.state())) as unknown as {
      art: { groundSample: number };
    };
    expect(art.art.groundSample).toBe(FOREST_GROUND);

    await stepFrames(page, NAME_FRAMES - 1);
    s = await state(page);
    expect(s.stage.transition).toBe('name');
    expect(s.stageBanner).toBe('Payon Forest');
    await stepFrames(page, 1);
    s = await state(page);
    expect(s.stage.transition).toBeNull();
    expect(s.stageBanner).toBeNull();
    expect(s.stage.index).toBe(2);
    expect(s.stage.stageMs).toBe(NAME_FRAMES * (1000 / 60));
  });

  test('AC-4: the stage music plays after the transition', async ({ page }) => {
    await setupBossKill(page, 1);
    await waitLoaded(page, ['battle', 'boss', 'forest']);
    await stepUntilClear(page);
    await setSkills(page, false);
    await stepFrames(page, CLEAR_FRAMES);
    await pickMvpCard(page); // slice 16d
    await stepFrames(page, 1);
    expect((await fullState(page)).audio!.music.current).toBe('forest');
  });

  test('AC-4: the run clock never pauses for the transition', async ({ page }) => {
    await setupBossKill(page, 1);
    const clearFrame = await stepUntilClear(page);
    const clearMs = (await state(page)).elapsedMs;
    await setSkills(page, false);
    // Slice 16d: the clear phase still runs on the run clock; the MVP chest then pauses for the pick.
    await stepFrames(page, CLEAR_FRAMES - 1);
    const s = await state(page);
    expect(s.paused).toBe(false);
    expect(s.frames).toBe(clearFrame + CLEAR_FRAMES - 1);
    expect(Math.abs(s.elapsedMs - clearMs - (CLEAR_FRAMES - 1) * (1000 / 60))).toBeLessThanOrEqual(
      1,
    );
  });

  test('AC-4: spawning stops during the clear phase and restarts with the stage 2 roster', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await setupBossKill(page, 1);
    await stepUntilClear(page);
    await setSkills(page, false);
    await setSpawning(page, true);
    await stepFrames(page, CLEAR_FRAMES - 1);
    let s = await state(page);
    expect(s.stage.transition).toBe('clear');
    expect(s.enemies!.active).toBe(0);

    await stepFrames(page, 1);
    await pickMvpCard(page); // slice 16d
    expect((await state(page)).stage.index).toBe(2);
    await step(page, 20000);
    s = await state(page);
    expect(s.enemyList.length).toBeGreaterThan(0);
    for (const enemy of s.enemyList) expect(STAGE_2_IDS).toContain(enemy.type);
    expect(s.enemies!.active).toBeGreaterThan(0);
  });

  test('AC-4: no contact damage during the 2000 ms clear phase', async ({ page }) => {
    await setupBossKill(page, 1);
    await setInvincible(page, false);
    await stepUntilClear(page);
    await setSkills(page, false);
    const hpAtClear = (await state(page)).player!.hp;
    await stepFrames(page, CLEAR_FRAMES - 1);
    const s = await state(page);
    expect(s.stage.transition).toBe('clear');
    expect(s.player!.hp).toBe(hpAtClear);
  });

  test('AC-4: a boss killed during the transition is ignored (no error, still stage 2 next)', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await setupBossKill(page, 1);
    await stepUntilClear(page);
    await stepFrames(page, 10);
    await spawnWeakBoss(page, 200, 0);
    await stepFrames(page, 20);
    let s = await state(page);
    expect(s.stage.transition).toBe('clear');
    expect(s.gameOver).toBeNull();
    await setSkills(page, false);
    await stepFrames(page, CLEAR_FRAMES);
    await pickMvpCard(page); // slice 16d
    s = await state(page);
    expect(s.stage.index).toBe(2);
    expect(s.gameOver).toBeNull();
    expect(errors).toEqual([]);
  });
});

test.describe('AC-5: last stage wins', () => {
  test('AC-5: killing the stage 1 boss does not end the run', async ({ page }) => {
    await setupBossKill(page, 1);
    await stepUntilClear(page);
    const s = await state(page);
    expect(s.gameOver).toBeNull();
    expect(s.scene).toBe('Game');
  });

  test('AC-5: killing the stage 2 boss wins the run', async ({ page }) => {
    const errors = collectErrors(page);
    await openWave(page);
    await setSpawning(page, false);
    await setPickup(page, false);
    await setStage(page, 2);
    expect(await spawnWeakBoss(page)).toBe(1);
    for (let i = 0; i < 100 && (await state(page)).gameOver === null; i++) await step(page, 100);
    const s = await state(page);
    expect(s.gameOver!.outcome).toBe('won');
    expect(s.gameOver!.kills).toBe(1);
    expect(s.stage.transition).toBeNull();
    await step(page, 100);
    expect((await state(page)).scene).toBe('GameOver');
    expect(errors).toEqual([]);
  });

  test('AC-5: the win plays the win sound once and not lose', async ({ page }) => {
    await openWave(page);
    await setSpawning(page, false);
    await setStage(page, 2);
    expect(await spawnWeakBoss(page)).toBe(1);
    for (let i = 0; i < 100 && (await state(page)).gameOver === null; i++) await step(page, 100);
    const played = (await fullState(page)).audio!.played;
    expect(played.win).toBe(1);
    expect(played.lose).toBe(0);
  });
});

test.describe('AC-6: setStage hook and HUD', () => {
  test('AC-6: the HUD shows the stage name and state().hud.stage mirrors it', async ({ page }) => {
    await openWave(page);
    const s = await state(page);
    expect(s.hud!.stage).toBe('Prontera Culvert');
    expect(s.hud!.stage).toBe(s.stage.name);
  });

  test('AC-6: setStage(2) puts the run in stage 2 at stage time 0, no banner, field ground', async ({
    page,
  }) => {
    await openWave(page);
    await setStage(page, 2);
    const s = await state(page);
    expect(s.stage).toEqual({
      index: 2,
      id: 'payonForest',
      name: 'Payon Forest',
      stageMs: 0,
      enraged: false,
      transition: null,
      maxAlive: 20,
    });
    expect(s.stageBanner).toBeNull();
    expect(s.hud!.stage).toBe('Payon Forest');
    const art = (await page.evaluate(() => window.__test!.state())) as unknown as {
      art: { groundSample: number };
    };
    expect(art.art.groundSample).toBe(FOREST_GROUND);
  });

  test('AC-6: setStage(1) goes back to the culvert ground', async ({ page }) => {
    await openWave(page);
    await setStage(page, 2);
    await setStage(page, 1);
    const s = await state(page);
    expect(s.stage.id).toBe('pronteraCulvert');
    expect(s.hud!.stage).toBe('Prontera Culvert');
    const art = (await page.evaluate(() => window.__test!.state())) as unknown as {
      art: { groundSample: number };
    };
    expect(art.art.groundSample).toBe(CULVERT_GROUND);
  });

  test('AC-6: setStage rejects 0, 3, a fraction, a negative and NaN with a RangeError', async ({
    page,
  }) => {
    await openWave(page);
    for (const bad of [0, 3, 1.5, -1, null]) {
      expect(await callSetStage(page, bad), String(bad)).toBe('RangeError');
    }
    expect((await state(page)).stage.index).toBe(1);
  });

  test('AC-6: setStage(2) spawns stage 2 enemies', async ({ page }) => {
    await openWave(page);
    await setSkills(page, false);
    await setStage(page, 2);
    await step(page, 10000);
    const s = await state(page);
    expect(s.enemyList.length).toBeGreaterThan(0);
    for (const enemy of s.enemyList) expect(STAGE_2_IDS).toContain(enemy.type);
  });

  test('AC-6: setStage mid-run empties the field without XP or kills and keeps the run clock', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openWave(page);
    await setSkills(page, false);
    await setPickup(page, false);
    await dropGem(page, 300, 300, 2);
    await step(page, 10000);
    expect(await spawnWeakBoss(page, 300, 0)).toBe(1);
    const before = await state(page);
    expect(before.enemies!.active).toBeGreaterThan(0);
    expect(before.gems!.active).toBeGreaterThan(0);

    await setStage(page, 2);
    const s = await state(page);
    expect(s.enemies!.active).toBe(0);
    expect(s.boss!.alive).toBe(false);
    expect(s.gems!.active).toBe(0);
    expect(s.xp).toBe(before.xp);
    expect(s.kills).toBe(before.kills);
    expect(s.frames).toBe(before.frames);
    expect(s.stage.stageMs).toBe(0);
    expect(s.stage.transition).toBeNull();
  });

  test('AC-6: setStage during the clear phase cancels the transition and its banner', async ({
    page,
  }) => {
    await setupBossKill(page, 1);
    await stepUntilClear(page);
    await setSkills(page, false);
    await setStage(page, 1);
    let s = await state(page);
    expect(s.stage.transition).toBeNull();
    expect(s.stageBanner).toBeNull();
    expect(s.stage.index).toBe(1);
    await stepFrames(page, CLEAR_FRAMES + 1);
    s = await state(page);
    expect(s.stage.index).toBe(1);
    expect(s.stageBanner).toBeNull();
  });

  test('AC-6: setStage after the enrage resets it and the boss can spawn again at 4:00', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await openWave(page);
    await quietRun(page);
    await step(page, 300000);
    expect((await state(page)).stage.enraged).toBe(true);
    await setStage(page, 1);
    let s = await state(page);
    expect(s.stage.enraged).toBe(false);
    expect(s.boss!.alive).toBe(false);
    await stepFrames(page, BOSS_FRAMES);
    s = await state(page);
    expect(s.boss!.alive).toBe(true);
    expect(s.boss!.enrageFactor).toBe(1);
  });
});
