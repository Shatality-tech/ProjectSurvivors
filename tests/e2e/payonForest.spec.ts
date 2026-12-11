import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { fullState, waitLoaded } from './helpers/audio';
import { pickMvpCard, mvpState } from './helpers/mvp';
import { setMove, setSkills } from './helpers/runHooks';
import { openQuiet, pulseSpawning, spawnEnemy, stepToJustBeforeElite } from './helpers/pickups';
import { applyStatus } from './helpers/statuses';
import { setSpawning, setStage, stepFrames } from './helpers/waves';

// Slice 17 (docs/slices/17-payon-forest.md): Payon Forest. AC-1 is unit, AC-5 and AC-6 are manual.
// Quiet Knight run (skills, gem pickup and spawning off, invincible, idle at the origin), jumped to
// stage 2 with setStage. Wolf leap: range 40..160 px, wind-up 400 ms (24 frames), 450 px/s for
// 300 ms (18 frames, 135 px), cooldown 3000 ms, first leap 1000 ms (60 frames) after spawn.
// Velocities are px/s.

const FRAME_MS = 1000 / 60;
const FOREST_GROUND = 0x2c4a34;
const RANGE_PX = 160;
const MIN_RANGE_PX = 40;
const WINDUP_FRAMES = 24;
const DASH_FRAMES = 18;
const DASH_SPEED = 450;
const COOLDOWN_MS = 3000;
const FIRST_LEAP_FRAMES = 60;
const FOREST_TYPES = ['spore', 'wolf', 'bigfoot'];

type ChargePhase = 'chase' | 'windup' | 'dash';

interface ForestEnemy {
  type: string;
  x: number;
  y: number;
  hp: number;
  phase: ChargePhase;
  vx: number;
  vy: number;
  crossing: boolean;
  fromEvent: boolean;
}

interface ForestState {
  player: { x: number; y: number } | null;
  stage: { index: number; id: string; name: string; transition: string | null };
  stageBanner: string | null;
  hud: { stage: string } | null;
  art: { groundSample: number };
  enemyList: ForestEnemy[];
  behaviours: { charges: number; cancels: number; winding: number; dashing: number };
  elite: { spawned: boolean; alive: boolean; hp: number; maxHp: number };
}

const read = (page: Page): Promise<ForestState> =>
  page.evaluate(() => window.__test!.state() as unknown as ForestState);

const speedOf = (enemy: ForestEnemy): number => Math.hypot(enemy.vx, enemy.vy);

const distanceToPlayer = (s: ForestState, enemy: ForestEnemy): number =>
  Math.hypot(enemy.x - s.player!.x, enemy.y - s.player!.y);

const startEvent = (page: Page, index: number) =>
  page.evaluate(
    (i) => (window.__test as unknown as { startWaveEvent(i: number): void }).startWaveEvent(i),
    index,
  );

/** Quiet Knight run jumped to stage 2 (no name banner after setStage). */
async function openForest(page: Page): Promise<void> {
  await openQuiet(page);
  await setStage(page, 2);
}

/** Steps single frames until `done` holds (bounded). Fails when `maxFrames` pass first. */
async function stepUntil(
  page: Page,
  done: (s: ForestState) => boolean,
  maxFrames: number,
  label: string,
): Promise<{ s: ForestState; frames: number }> {
  for (let frames = 1; frames <= maxFrames; frames++) {
    await stepFrames(page, 1);
    const s = await read(page);
    if (done(s)) return { s, frames };
  }
  throw new Error(`${label}: not reached within ${maxFrames} frames`);
}

/** One Wolf at (x, 0) on the idle player of stage 2. */
async function spawnWolf(page: Page, x: number, y = 0): Promise<void> {
  expect(await spawnEnemy(page, 'wolf', 1, { x, y })).toBe(1);
}

test.describe('AC-2: stage 2 plays', () => {
  test('AC-2: setStage(2) shows Payon Forest: id, HUD name, forest ground, forest music wanted', async ({
    page,
  }) => {
    await openForest(page);
    await waitLoaded(page, ['forest']);
    await setStage(page, 2); // reload once the track is cached so the crossfade can start
    await stepFrames(page, 1);
    const s = await read(page);
    expect(s.stage).toMatchObject({ index: 2, id: 'payonForest', name: 'Payon Forest' });
    expect(s.hud!.stage).toBe('Payon Forest');
    expect(s.art.groundSample).toBe(FOREST_GROUND);
    expect((await fullState(page)).audio!.music.current).toBe('forest');
  });

  test('AC-2: killing the stage 1 boss and picking the MVP card loads Payon Forest with its name banner and music', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    await waitLoaded(page, ['battle', 'boss', 'forest']);
    await page.evaluate(() =>
      (
        window.__test as unknown as {
          spawn(t: string, c: number, a: { x: number; y: number }, o: { hp: number }): number;
        }
      ).spawn('boss', 1, { x: 100, y: 0 }, { hp: 1 }),
    );
    await setSkills(page, true);
    for (let i = 0; i < 100 && !(await mvpState(page)).levelUp?.mvp; i++)
      await stepFrames(page, 10);
    await pickMvpCard(page);
    const s = await read(page);
    expect(s.stage).toMatchObject({
      index: 2,
      id: 'payonForest',
      name: 'Payon Forest',
      transition: 'name',
    });
    expect(s.stageBanner).toBe('Payon Forest');
    expect(s.hud!.stage).toBe('Payon Forest');
    expect(s.art.groundSample).toBe(FOREST_GROUND);
    await stepFrames(page, 1);
    expect((await fullState(page)).audio!.music.current).toBe('forest');
  });

  test('AC-2: after 60 s of stage 2 every active regular enemy is a spore, wolf or bigfoot; spore and wolf were seen', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await openForest(page);
    await setSpawning(page, true);
    const seen = new Set<string>();
    let s = await read(page);
    for (let chunk = 0; chunk < 12; chunk++) {
      await page.evaluate(() => window.__test!.step(5000));
      s = await read(page);
      for (const enemy of s.enemyList) {
        expect(FOREST_TYPES, `at ${(chunk + 1) * 5} s`).toContain(enemy.type);
        seen.add(enemy.type);
      }
    }
    expect(s.enemyList.length).toBeGreaterThan(0);
    expect(seen.has('spore')).toBe(true);
    expect(seen.has('wolf')).toBe(true);
  });

  test('AC-2: bigfoot brutes join the stage 2 mix once the brute wave starts (stage time 2:00 on, as stage 1)', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await openForest(page);
    await setSpawning(page, true);
    const seen = new Set<string>();
    for (let chunk = 0; chunk < 28; chunk++) {
      await page.evaluate(() => window.__test!.step(5000));
      for (const enemy of (await read(page)).enemyList) {
        expect(FOREST_TYPES).toContain(enemy.type);
        seen.add(enemy.type);
      }
    }
    expect([...seen].sort()).toEqual(['bigfoot', 'spore', 'wolf']);
  });
});

test.describe('AC-3: Wolf leap', () => {
  test('AC-3: chase until within 160 px and 1000 ms old; wind-up 400 ms at speed 0; dash 450 px/s for 300 ms along the locked direction; then chase', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openForest(page);
    await spawnWolf(page, 250);
    let s = await read(page);
    expect(s.enemyList[0]!.type).toBe('wolf');
    expect(s.enemyList[0]!.phase).toBe('chase');

    // Chase: 250 px at 120 px/s is within 160 px after about 750 ms, but the first leap waits 1000 ms.
    await stepFrames(page, FIRST_LEAP_FRAMES - 6);
    s = await read(page);
    expect(s.enemyList[0]!.phase).toBe('chase');
    expect(distanceToPlayer(s, s.enemyList[0]!)).toBeLessThan(RANGE_PX); // in range, still waiting
    let frames = FIRST_LEAP_FRAMES - 6;
    while (s.enemyList[0]!.phase === 'chase' && frames < FIRST_LEAP_FRAMES + 10) {
      const before = distanceToPlayer(s, s.enemyList[0]!);
      await stepFrames(page, 1);
      frames++;
      s = await read(page);
      if (s.enemyList[0]!.phase !== 'chase') {
        expect(before).toBeLessThanOrEqual(RANGE_PX + 2);
        expect(frames).toBeGreaterThanOrEqual(FIRST_LEAP_FRAMES - 1);
      }
    }
    expect(s.enemyList[0]!.phase).toBe('windup');
    expect(s.behaviours.winding).toBe(1);
    // The Knight (160 px/s) runs away along the locked direction so the 135 px leap never
    // reaches it (contact would zero the Wolf's velocity). The lock was taken at wind-up start.
    await setMove(page, -1, 0);

    // Wind-up: speed 0 for 400 ms.
    const windStart = { x: s.enemyList[0]!.x, y: s.enemyList[0]!.y };
    let windupFrames = 0;
    while (s.enemyList[0]!.phase === 'windup' && windupFrames < 60) {
      expect(speedOf(s.enemyList[0]!)).toBeLessThan(1);
      await stepFrames(page, 1);
      windupFrames++;
      s = await read(page);
    }
    expect(Math.abs(windupFrames - WINDUP_FRAMES)).toBeLessThanOrEqual(2);
    expect(s.enemyList[0]!.phase).toBe('dash');
    expect(
      Math.hypot(s.enemyList[0]!.x - windStart.x, s.enemyList[0]!.y - windStart.y),
    ).toBeLessThanOrEqual(9); // stood still; at most one dash frame (7.5 px)

    // Dash: 450 +- 1 px/s along the locked direction (toward the origin) for 300 ms.
    expect(s.behaviours).toMatchObject({ charges: 1, dashing: 1 });
    const dashStart = { x: s.enemyList[0]!.x, y: s.enemyList[0]!.y };
    const dirLength = Math.hypot(dashStart.x, dashStart.y);
    let dashFrames = 0;
    while (s.enemyList[0]!.phase === 'dash' && dashFrames < 60) {
      const wolf = s.enemyList[0]!;
      expect(Math.abs(speedOf(wolf) - DASH_SPEED)).toBeLessThanOrEqual(1);
      expect(
        (-wolf.vx * dashStart.x - wolf.vy * dashStart.y) / (speedOf(wolf) * dirLength),
      ).toBeGreaterThan(0.999);
      await stepFrames(page, 1);
      dashFrames++;
      s = await read(page);
    }
    expect(Math.abs(dashFrames - DASH_FRAMES)).toBeLessThanOrEqual(2);
    expect(s.enemyList[0]!.phase).toBe('chase');
    expect(s.behaviours).toMatchObject({ charges: 1, dashing: 0, winding: 0 });
    const covered = Math.hypot(s.enemyList[0]!.x - dashStart.x, s.enemyList[0]!.y - dashStart.y);
    expect(covered).toBeGreaterThan(125);
    expect(covered).toBeLessThan(145); // 135 px
  });

  test('AC-3: after the leap no new wind-up for 3000 ms, then the next one', async ({ page }) => {
    test.setTimeout(180_000);
    await openForest(page);
    await spawnWolf(page, 250);
    await stepUntil(page, (st) => st.enemyList[0]!.phase === 'windup', 120, 'first windup');
    await setMove(page, -1, 0); // run away so the leap does not land on the Knight
    await stepUntil(page, (st) => st.enemyList[0]!.phase === 'dash', 40, 'first dash');
    await stepUntil(page, (st) => st.enemyList[0]!.phase === 'chase', 40, 'dash end');

    // The Knight (160 px/s) outruns the Wolf (120 px/s): keep it in the 40..160 band by stepping
    // away from it when it gets close, so only the cooldown can hold the next wind-up back.
    let framesSinceDashEnd = 0;
    let windupAtMs = -1;
    while (framesSinceDashEnd < 300 && windupAtMs < 0) {
      const s = await read(page);
      const wolf = s.enemyList[0]!;
      const dx = s.player!.x - wolf.x;
      const dy = s.player!.y - wolf.y;
      const distance = Math.hypot(dx, dy);
      // (dx, dy) points from the Wolf to the Knight, so it is already the direction away from the Wolf.
      await setMove(page, distance < 100 ? dx / distance : 0, distance < 100 ? dy / distance : 0);
      await stepFrames(page, 3);
      framesSinceDashEnd += 3;
      if ((await read(page)).enemyList[0]!.phase !== 'chase')
        windupAtMs = framesSinceDashEnd * FRAME_MS;
    }
    expect(windupAtMs).toBeGreaterThanOrEqual(COOLDOWN_MS - 4 * FRAME_MS);
    expect(windupAtMs).toBeLessThanOrEqual(COOLDOWN_MS + 6 * FRAME_MS);
  });

  test('AC-3: a Wolf closer than 40 px stays in chase (no leap at contact)', async ({ page }) => {
    test.setTimeout(120_000);
    await openForest(page);
    await spawnWolf(page, 30);
    for (let i = 0; i < 8; i++) {
      await stepFrames(page, 15); // 2 s in total: well past the 1000 ms first-leap delay
      const s = await read(page);
      expect(distanceToPlayer(s, s.enemyList[0]!)).toBeLessThan(MIN_RANGE_PX);
      expect(s.enemyList[0]!.phase).toBe('chase');
    }
    expect((await read(page)).behaviours).toEqual({
      charges: 0,
      cancels: 0,
      winding: 0,
      dashing: 0,
    });
  });

  test('AC-3: a stun in wind-up holds the Wolf; afterwards it is in chase and waits 3000 ms from the stun', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openForest(page);
    await spawnWolf(page, 250);
    await stepUntil(page, (st) => st.enemyList[0]!.phase === 'windup', 120, 'windup');
    expect(await applyStatus(page, 0, 'stun', { durationMs: 1000 })).toBe(1);
    await stepFrames(page, 1);
    let s = await read(page);
    expect(s.enemyList[0]!.phase).toBe('chase');
    expect(speedOf(s.enemyList[0]!)).toBeLessThan(1);
    expect(s.behaviours).toMatchObject({ cancels: 1, charges: 0, winding: 0, dashing: 0 });

    const frames = Math.floor(COOLDOWN_MS / FRAME_MS) - 3;
    for (let i = 0; i < frames; i += 5) {
      await stepFrames(page, 5);
      s = await read(page);
      expect(s.enemyList[0]!.phase).toBe('chase');
    }
    expect(s.behaviours).toMatchObject({ cancels: 1, charges: 0 });
  });

  test('AC-3: the Spore and the Bigfoot never leave chase (only the Wolf leaps)', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openForest(page);
    expect(await spawnEnemy(page, 'spore', 1, { x: 120, y: 0 })).toBe(1);
    expect(await spawnEnemy(page, 'bigfoot', 1, { x: 0, y: 120 })).toBe(1);
    for (let i = 0; i < 20; i++) {
      await stepFrames(page, 5);
      const s = await read(page);
      expect(s.enemyList.every((enemy) => enemy.phase === 'chase')).toBe(true);
    }
    expect((await read(page)).behaviours.charges).toBe(0);
  });
});

test.describe('AC-4: swarm wolves and the elite', () => {
  test('AC-4: a crossing swarm of Wolves never enters wind-up while it crosses', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await openForest(page);
    await stepFrames(page, 100); // past the 1500 ms stage name banner (startWaveEvent is refused during it)
    await startEvent(page, 0); // the stage 2 events are the stage 1 table: event 0 is a swarm
    await stepFrames(page, 1);
    let s = await read(page);
    expect(s.enemyList.length).toBe(12);
    expect(s.enemyList.every((e) => e.type === 'wolf' && e.crossing && e.fromEvent)).toBe(true);

    let cameWithinRange = false;
    for (let i = 0; i < 120; i++) {
      // 8 s of crossing at 240 px/s past the player, 4 frames per round trip
      await stepFrames(page, 4);
      s = await read(page);
      for (const wolf of s.enemyList) {
        expect(wolf.phase).toBe('chase');
        if (distanceToPlayer(s, wolf) <= RANGE_PX) cameWithinRange = true;
      }
      expect(s.behaviours).toMatchObject({ charges: 0, winding: 0, dashing: 0 });
    }
    expect(cameWithinRange).toBe(true); // they did cross the leap band, and still never wound up
  });

  test('AC-4: at stage time 2:00 the stage 2 elite is a Bigfoot with 880 HP', async ({ page }) => {
    test.setTimeout(120_000);
    await openForest(page);
    await stepToJustBeforeElite(page);
    expect((await read(page)).elite.spawned).toBe(false);
    await pulseSpawning(page);
    const s = await read(page);
    expect(s.elite).toMatchObject({ spawned: true, alive: true, hp: 880, maxHp: 880 });
  });
});
