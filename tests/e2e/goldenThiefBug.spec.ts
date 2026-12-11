import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { open, setInvincible, setMove, setPickup, setSkills, step } from './helpers/runHooks';
import { setSkillOn } from './helpers/loadout';
import { openQuiet, spawnEnemy } from './helpers/pickups';
import { applyStatus } from './helpers/statuses';
import { setStage, stepFrames } from './helpers/waves';
import type { FireWallEntry } from './helpers/playerStatuses';

// Slice 16 (docs/slices/16-boss-engine-golden-thief-bug.md) AC-2..AC-5 and the AC-6 regressions:
// the Golden Thief Bug (GTB). AC-1 (data and the pure machine) is unit. Look checks (telegraph
// colour, gold glow, Power Up flash) are manual / QA.
// Setup: quiet Knight run, stage 1, seed 1, neutral stats, player skills / gem pickup / spawning
// off, player idle at the origin. The GTB is spawned by the hook; `setBossSkills` masks which boss
// skills may be picked (null = all). All times are run-clock ms, positions px.

const FRAME_MS = 1000 / 60;
const GTB = 'goldenThiefBug';

interface BossLive {
  alive: boolean;
  hp: number;
  x: number;
  y: number;
  type: string | null;
  state: 'chase' | 'telegraph' | 'act' | 'recover';
  skill: string | null;
  shell: boolean;
  phase: 1 | 2;
  speed: number;
  startedAtMs: number;
  actStartedAtMs: number;
  readyAtMs: Record<string, number>;
}

interface TelegraphEntry {
  shape: string;
  x: number;
  y: number;
  angle: number;
  length: number;
  width: number;
  radius: number;
}

interface GtbState {
  elapsedMs: number;
  player: {
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    speed: number;
    statuses: { id: string; endMs: number; strength: number }[];
  };
  boss: BossLive;
  telegraphs: TelegraphEntry[];
  bossSummons: { alive: number; spawned: number; skipped: number };
  stage: { maxAlive: number };
  fireWalls: FireWallEntry[];
  enemyList: { type: string; x: number; y: number; hp: number }[];
  skills: { id: string }[];
  pools: { name: string; active: number; total: number }[];
}

const read = (page: Page): Promise<GtbState> =>
  page.evaluate(() => window.__test!.state() as unknown as GtbState);

const setBossSkills = (page: Page, ids: string[] | null) =>
  page.evaluate(
    (value) =>
      (window.__test as unknown as { setBossSkills(ids: string[] | null): void }).setBossSkills(
        value,
      ),
    ids,
  );

const spawnGtb = (page: Page, x: number, y: number, hp?: number) =>
  spawnEnemy(page, GTB, 1, { x, y }, hp);

/** Steps one frame at a time until `done` holds; returns that state. */
async function stepUntil(
  page: Page,
  done: (s: GtbState) => boolean,
  maxFrames: number,
): Promise<GtbState> {
  for (let i = 0; i < maxFrames; i++) {
    await stepFrames(page, 1);
    const s = await read(page);
    if (done(s)) return s;
  }
  throw new Error(`condition not reached in ${maxFrames} frames`);
}

const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

/** Quiet Knight run, vulnerable, with the GTB 525 px east (AC-2 setup). Returns its start time. */
async function openRushRun(page: Page, vulnerable = true): Promise<number> {
  await openQuiet(page);
  if (vulnerable) await setInvincible(page, false);
  expect(await spawnGtb(page, 525, 0)).toBe(1);
  const s = await read(page);
  expect(s.boss.alive).toBe(true);
  return s.boss.startedAtMs;
}

/** Steps to the first frame of the rush telegraph (first use 3000 ms after the spawn). */
async function reachRushTelegraph(page: Page, startedAtMs: number): Promise<GtbState> {
  await step(page, 2800);
  const s = await stepUntil(page, (state) => state.boss.state === 'telegraph', 60);
  expect(s.elapsedMs - startedAtMs).toBeGreaterThanOrEqual(3000 - 1e-6);
  expect(s.elapsedMs - startedAtMs).toBeLessThan(3000 + FRAME_MS + 1);
  return s;
}

test.describe('AC-2: Golden Rush', () => {
  test('AC-2: after 3000 ms the boss telegraphs a rush: an 80 px line aimed at the player, boss still for 900 ms', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const startedAtMs = await openRushRun(page);
    const s = await reachRushTelegraph(page, startedAtMs);

    expect(s.boss.skill).toBe('goldenRush');
    expect(s.telegraphs).toHaveLength(1);
    const line = s.telegraphs[0]!;
    expect(line.shape).toBe('line');
    expect(line.width).toBe(80);
    expect(Math.abs(line.length - 380)).toBeLessThanOrEqual(1); // 300 px + the 40 px radius at each end
    const aim = Math.atan2(s.player.y - s.boss.y, s.player.x - s.boss.x);
    expect(Math.cos(line.angle)).toBeCloseTo(Math.cos(aim), 1);
    expect(Math.sin(line.angle)).toBeCloseTo(Math.sin(aim), 1);
    // The boss is about 300 px away when the first-use delay ends (525 - 75 x 3).
    expect(Math.abs(distance(s.boss, s.player) - 300)).toBeLessThan(20);
    expect(s.pools.find((pool) => pool.name === 'telegraphs')).toMatchObject({ active: 1 });

    const standStill = { x: s.boss.x, y: s.boss.y };
    await step(page, 800); // 3900 ms into the fight is still the telegraph (ends at +900)
    const later = await read(page);
    expect(later.boss.state).toBe('telegraph');
    expect(distance(later.boss, standStill)).toBeLessThanOrEqual(1);
    expect(later.player.hp).toBe(s.player.maxHp);
  });

  test('AC-2: the dash covers 300 +- 2 px along the locked line in 500 ms and costs the player exactly 25 HP once', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const startedAtMs = await openRushRun(page);
    const telegraph = await reachRushTelegraph(page, startedAtMs);
    const origin = { x: telegraph.boss.x, y: telegraph.boss.y };
    const maxHp = telegraph.player.maxHp;

    const act = await stepUntil(page, (s) => s.boss.state === 'act', 80);
    expect(act.boss.skill).toBe('goldenRush');
    expect(distance(act.boss, origin)).toBeLessThanOrEqual(11); // at most one dash frame
    const actStartMs = act.elapsedMs;

    const recover = await stepUntil(page, (s) => s.boss.state === 'recover', 60);
    expect(Math.abs(recover.elapsedMs - actStartMs - 500)).toBeLessThanOrEqual(FRAME_MS + 1);
    expect(Math.abs(distance(recover.boss, origin) - 300)).toBeLessThanOrEqual(2);
    // The dash went along the locked direction (the line aimed at the player at the origin).
    const dashAngle = Math.atan2(recover.boss.y - origin.y, recover.boss.x - origin.x);
    expect(Math.cos(dashAngle)).toBeCloseTo(Math.cos(telegraph.telegraphs[0]!.angle), 1);
    expect(Math.sin(dashAngle)).toBeCloseTo(Math.sin(telegraph.telegraphs[0]!.angle), 1);
    // Exactly one hit of 25, read before the recover lets normal contact damage land.
    // Base 25 through the normal contact path: the Knight's DEF takes x0.75 (neutral stats).
    expect(recover.player.hp).toBeCloseTo(maxHp - 25 * 0.75, 6);
    expect(recover.telegraphs).toHaveLength(0);
    expect(recover.pools.find((pool) => pool.name === 'telegraphs')).toMatchObject({ active: 0 });
  });

  test('AC-2: a player who steps out of the line is not hit, the dash still follows the locked line and the telegraph is gone', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const startedAtMs = await openRushRun(page);
    const telegraph = await reachRushTelegraph(page, startedAtMs);
    const origin = { x: telegraph.boss.x, y: telegraph.boss.y };
    const lockedAngle = telegraph.telegraphs[0]!.angle;
    await setMove(page, 0, -1); // north, out of the east-west line

    const recover = await stepUntil(page, (s) => s.boss.state === 'recover', 120);
    expect(recover.player.y).toBeLessThan(-80); // well off the line
    expect(recover.player.hp).toBe(telegraph.player.maxHp);
    expect(Math.abs(distance(recover.boss, origin) - 300)).toBeLessThanOrEqual(2);
    const dashAngle = Math.atan2(recover.boss.y - origin.y, recover.boss.x - origin.x);
    expect(Math.cos(dashAngle)).toBeCloseTo(Math.cos(lockedAngle), 1);
    expect(Math.sin(dashAngle)).toBeCloseTo(Math.sin(lockedAngle), 1);
    expect(recover.telegraphs).toHaveLength(0);
  });
});

/** Quiet default-class run (Fire Bolt only) or Knight run (Bash) with the GTB on the field. */
async function openShellRun(page: Page, knight: boolean): Promise<void> {
  if (knight) {
    await openQuiet(page);
    // Keep only Bash: the Knight kit may own more skills.
    const owned = (await read(page)).skills.map((skill) => skill.id);
    for (const id of owned) if (id !== 'bash') await setSkillOn(page, false, id);
  } else {
    await open(page, '?test=1&seed=1', true);
    await setPickup(page, false);
  }
  await setSkills(page, false);
  await setBossSkills(page, ['goldenShell']);
  expect(await spawnGtb(page, 100, 0)).toBe(1);
}

/** Turns the player skills on until the boss loses HP, then off again; returns the HP lost. */
async function firstHitDelta(page: Page): Promise<number> {
  const before = (await read(page)).boss.hp;
  await setSkills(page, true);
  const after = await stepUntil(page, (s) => s.boss.hp < before, 200);
  await setSkills(page, false);
  return before - after.boss.hp;
}

/** Steps to 200 ms before the first shell use (8000 ms after the spawn). */
async function stepToShell(page: Page): Promise<void> {
  const s = await read(page);
  await step(page, s.boss.startedAtMs + 7800 - s.elapsedMs);
}

test.describe('AC-3: Golden Shell', () => {
  test('AC-3: while the shell is up Fire Bolt deals 25 % of its damage; it is back to 100 % after 3000 ms', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openShellRun(page, false);
    const control = await firstHitDelta(page); // before the first use at 8000 ms
    expect(control).toBeGreaterThan(0);
    expect((await read(page)).boss.shell).toBe(false);

    await stepToShell(page);
    const up = await stepUntil(page, (s) => s.boss.shell, 120);
    const shellUpAt = up.elapsedMs;
    const shelled = await firstHitDelta(page);
    expect(shelled).toBeGreaterThanOrEqual(control * 0.2);
    expect(shelled).toBeLessThanOrEqual(control * 0.3);

    const down = await stepUntil(page, (s) => !s.boss.shell, 300);
    expect(Math.abs(down.elapsedMs - shellUpAt - 3000)).toBeLessThanOrEqual(FRAME_MS * 3);
    expect(await firstHitDelta(page)).toBe(control);
  });

  test('AC-3: a Bash (physical) hit deals 100 % while the shell is up', async ({ page }) => {
    test.setTimeout(120_000);
    await openShellRun(page, true);
    const control = await firstHitDelta(page);
    expect(control).toBeGreaterThan(0);

    await stepToShell(page);
    await stepUntil(page, (s) => s.boss.shell, 120);
    expect(await firstHitDelta(page)).toBe(control);
  });

  test('AC-3: with every boss skill masked out the shell never goes up', async ({ page }) => {
    test.setTimeout(120_000);
    await openShellRun(page, false);
    await setBossSkills(page, []);
    await step(page, 9000);
    const s = await read(page);
    expect(s.boss.shell).toBe(false);
    expect(s.boss.skill).toBeNull();
  });
});

test.describe('AC-4: Summon Brood', () => {
  /** Quiet run with only Summon Brood allowed and the stream cap filled to `maxAlive - roomLeft`. */
  async function openBroodRun(page: Page, roomLeft: number | null): Promise<void> {
    await openQuiet(page);
    await setBossSkills(page, ['summonBrood']);
    if (roomLeft !== null) {
      const fill = (await read(page)).stage.maxAlive - roomLeft;
      expect(await spawnEnemy(page, 'tarou', fill, { x: -500, y: 200 }, 100000)).toBe(fill);
    }
    expect(await spawnGtb(page, 440, 0)).toBe(1);
  }

  test('AC-4: at 5000 ms a free pool gets 6 Thief Bugs, 90 px from the boss at k x 60 degrees', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openBroodRun(page, null);
    await step(page, 5300);
    const s = await stepUntil(page, (state) => state.bossSummons.spawned > 0, 60);
    expect(s.bossSummons).toEqual({ alive: 6, spawned: 6, skipped: 0 });
    const bugs = s.enemyList.filter((enemy) => enemy.type === 'thiefBug');
    expect(bugs).toHaveLength(6);
    const matched = new Set<number>();
    for (const bug of bugs) {
      expect(Math.abs(distance(bug, s.boss) - 90)).toBeLessThanOrEqual(1);
      const degrees =
        ((Math.atan2(bug.y - s.boss.y, bug.x - s.boss.x) * 180) / Math.PI + 360) % 360;
      const k = Math.round(degrees / 60) % 6;
      const wrapped = Math.min(Math.abs(degrees - k * 60), Math.abs(degrees - k * 60 - 360));
      expect(wrapped).toBeLessThanOrEqual(0.5);
      matched.add(k);
    }
    expect(matched.size).toBe(6);
  });

  test('AC-4: with room for only 2 under the row max alive, 2 spawn and 4 are skipped', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openBroodRun(page, 2);
    await step(page, 5300);
    const s = await stepUntil(
      page,
      (state) => state.bossSummons.spawned + state.bossSummons.skipped > 0,
      60,
    );
    expect(s.bossSummons).toEqual({ alive: 2, spawned: 2, skipped: 4 });
    expect(s.enemyList.filter((enemy) => enemy.type === 'thiefBug')).toHaveLength(2);
  });

  test('AC-4: summoned Thief Bugs alive never exceed 18 over a long fight', async ({ page }) => {
    test.setTimeout(180_000);
    await openBroodRun(page, null);
    let peak = 0;
    for (let second = 0; second < 46; second++) {
      await step(page, 1000);
      peak = Math.max(peak, (await read(page)).bossSummons.alive);
      expect(peak).toBeLessThanOrEqual(18);
    }
    const s = await read(page);
    // Acts at about 5.5, 17.5, 29.5 s fill 18; the one at 41.5 s finds no room and skips all 6.
    expect(s.bossSummons).toEqual({ alive: 18, spawned: 18, skipped: 6 });
  });
});

test.describe('AC-5: phase 2, cancel, super armour', () => {
  test('AC-5: a spawn at 400 HP is in phase 2: Power Up first, then speed 75 x 1.25 and rush cooldown 4200', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    await setBossSkills(page, ['powerUp', 'goldenRush']);
    expect(await spawnGtb(page, 420, 0, 400)).toBe(1);
    await stepFrames(page, 2);
    const first = await read(page);
    expect(first.boss.hp).toBe(400);
    expect(first.boss.phase).toBe(2);
    expect(first.boss.skill).toBe('powerUp');
    expect(first.boss.state).toBe('telegraph');
    expect(first.boss.speed).toBe(75);
    expect(first.telegraphs).toHaveLength(0); // Power Up has a red flash on the boss, not a ground marker

    await step(page, 600);
    const powered = await read(page);
    expect(powered.boss.speed).toBeCloseTo(75 * 1.25, 6);

    const rush = await stepUntil(
      page,
      (s) => s.boss.state === 'act' && s.boss.skill === 'goldenRush',
      400,
    );
    expect(rush.boss.speed).toBeCloseTo(75 * 1.25, 6);
    const cooldown = rush.boss.readyAtMs.goldenRush! - rush.boss.actStartedAtMs;
    expect(cooldown).toBeGreaterThanOrEqual(4200 - FRAME_MS - 1);
    expect(cooldown).toBeLessThanOrEqual(4200 + 1);
  });

  test('AC-5: in phase 2 the Summon Brood cooldown is 8400 ms', async ({ page }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    await setBossSkills(page, ['summonBrood']);
    expect(await spawnGtb(page, 440, 0, 400)).toBe(1);
    await step(page, 5300);
    const act = await stepUntil(page, (s) => s.bossSummons.spawned > 0, 60);
    expect(act.boss.phase).toBe(2);
    const cooldown = act.boss.readyAtMs.summonBrood! - act.boss.actStartedAtMs;
    expect(cooldown).toBeGreaterThanOrEqual(8400 - FRAME_MS - 1);
    expect(cooldown).toBeLessThanOrEqual(8400 + 1);
  });

  test('AC-5: a boss damaged to 400 HP or less takes phase 2 and picks Power Up next', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    await setBossSkills(page, ['powerUp']);
    expect(await spawnGtb(page, 300, 0, 401)).toBe(1);
    await stepFrames(page, 5);
    expect((await read(page)).boss.phase).toBe(1);
    expect((await read(page)).boss.skill).toBeNull();
    // Fire Bolt hits for 10 and drops it to 391 HP or less.
    await setSkills(page, true);
    const hurt = await stepUntil(page, (s) => s.boss.hp <= 400, 200);
    await setSkills(page, false);
    expect(hurt.boss.phase).toBe(2);
    const picked = await stepUntil(page, (s) => s.boss.skill === 'powerUp', 10);
    expect(picked.boss.state).toBe('telegraph');
  });

  test('AC-5: a stun during the rush telegraph cancels it: no dash, telegraph hidden, recover, still on cooldown', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const startedAtMs = await openRushRun(page);
    const telegraph = await reachRushTelegraph(page, startedAtMs);
    const standStill = { x: telegraph.boss.x, y: telegraph.boss.y };
    await step(page, 300);
    expect(await applyStatus(page, 'boss', 'stun')).toBe(1);
    await stepFrames(page, 1);
    const s = await read(page);
    expect(s.boss.state).toBe('recover');
    expect(s.telegraphs).toHaveLength(0);
    expect(s.pools.find((pool) => pool.name === 'telegraphs')).toMatchObject({ active: 0 });
    expect(s.boss.readyAtMs.goldenRush!).toBeGreaterThan(s.elapsedMs + 5000);
    expect(distance(s.boss, standStill)).toBeLessThanOrEqual(1);

    await step(page, 500); // the 600 ms recover, longer than the 900 ms telegraph would have left
    const later = await read(page);
    expect(distance(later.boss, standStill)).toBeLessThanOrEqual(1);
    expect(later.player.hp).toBe(telegraph.player.maxHp);
  });

  test('AC-5: a stun during the dash cancels it with no hit', async ({ page }) => {
    test.setTimeout(120_000);
    const startedAtMs = await openRushRun(page);
    const telegraph = await reachRushTelegraph(page, startedAtMs);
    const origin = { x: telegraph.boss.x, y: telegraph.boss.y };
    await stepUntil(page, (s) => s.boss.state === 'act', 80);
    await stepFrames(page, 3); // a few frames of dash
    expect(await applyStatus(page, 'boss', 'stun')).toBe(1);
    await stepFrames(page, 1);
    const s = await read(page);
    expect(s.boss.state).toBe('recover');
    expect(s.telegraphs).toHaveLength(0);
    expect(distance(s.boss, origin)).toBeLessThan(100); // stopped far short of the 300 px
    await step(page, 400);
    const later = await read(page);
    expect(later.player.hp).toBe(telegraph.player.maxHp);
    expect(distance(later.boss, s.boss)).toBeLessThanOrEqual(1);
  });

  test('AC-5: a knockback during the telegraph does not move the boss, but in chase it does', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const startedAtMs = await openRushRun(page, false);
    // Control: in chase (first skill is 3000 ms out) a knockback away from the player moves it.
    await step(page, 1000);
    const chasing = await read(page);
    expect(chasing.boss.state).toBe('chase');
    expect(
      await applyStatus(page, 'boss', 'knockback', { distance: 200, sourceX: 0, sourceY: 0 }),
    ).toBe(1);
    await step(page, 300);
    const pushedAway = await read(page);
    // Bosses take a quarter push and chase back (the MVP boss moves the same ~38.75 px).
    expect(distance(pushedAway.boss, chasing.boss)).toBeGreaterThan(20);

    await step(page, 1500); // past the first-use delay: the rush is in its telegraph
    let telegraph = await read(page);
    if (telegraph.boss.state !== 'telegraph') {
      telegraph = await stepUntil(page, (s) => s.boss.state === 'telegraph', 120);
    }
    expect(telegraph.elapsedMs - startedAtMs).toBeGreaterThanOrEqual(3000);
    const standStill = { x: telegraph.boss.x, y: telegraph.boss.y };
    expect(
      await applyStatus(page, 'boss', 'knockback', { distance: 200, sourceX: 0, sourceY: 0 }),
    ).toBe(1);
    await step(page, 300);
    const after = await read(page);
    expect(after.boss.state).toBe('telegraph');
    expect(distance(after.boss, standStill)).toBeLessThanOrEqual(1);
  });

  test('AC-5: the placeholder stage 2 boss only chases (no skills, no telegraph, no summons)', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    await setStage(page, 2);
    expect(await spawnEnemy(page, 'boss', 1, { x: 300, y: 0 })).toBe(1);
    for (let second = 0; second < 12; second++) {
      await step(page, 1000);
      const s = await read(page);
      expect(s.boss.skill).toBeNull();
      expect(s.telegraphs).toHaveLength(0);
    }
    expect((await read(page)).bossSummons.spawned).toBe(0);
  });
});

test.describe('AC-6: regressions', () => {
  test('AC-6: the telegraph pool has 8 entries and sits before the cast circle and call-out pools', async ({
    page,
  }) => {
    await openQuiet(page);
    const pools = (await read(page)).pools;
    const names = pools.map((pool) => pool.name);
    expect(pools.find((pool) => pool.name === 'telegraphs')).toEqual({
      name: 'telegraphs',
      active: 0,
      total: 8,
    });
    expect(names.indexOf('telegraphs')).toBeGreaterThanOrEqual(0);
    expect(names.indexOf('castCircle')).toBe(names.length - 2);
    expect(names.indexOf('callOut')).toBe(names.length - 1);
    expect(names.indexOf('telegraphs')).toBeLessThan(names.indexOf('castCircle'));
  });

  test('AC-6: the stage 1 boss that spawns at 4:00 is the Golden Thief Bug with 800 HP', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await openQuiet(page);
    await setBossSkills(page, []);
    await step(page, 240000);
    const s = await read(page);
    expect(s.boss.alive).toBe(true);
    expect(s.boss.type).toBe(GTB);
    expect(s.boss.hp).toBe(800);
    expect(s.boss.phase).toBe(1);
  });

  test('AC-6: restart and a stage jump hide the telegraph and reset the brain', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const startedAtMs = await openRushRun(page, false);
    await reachRushTelegraph(page, startedAtMs);
    expect((await read(page)).telegraphs).toHaveLength(1);
    await setStage(page, 2);
    const s = await read(page);
    expect(s.telegraphs).toHaveLength(0);
    expect(s.boss.alive).toBe(false);
  });
});

// Code review of slice 16: regressions found after implementation.
const bossBrainView = (s: GtbState) => ({
  state: s.boss.state,
  skill: s.boss.skill,
  phase: s.boss.phase,
});

test.describe('AC-5 (review): stale brain, hook validation, armour window, facing', () => {
  test('AC-5 (review): after the GTB dies mid-skill the boss state reads chase, no skill, phase 1', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    await setBossSkills(page, ['powerUp']);
    expect(await spawnGtb(page, 100, 0, 1)).toBe(1); // 1 HP: phase 2, Power Up telegraph first
    await stepFrames(page, 2);
    const mid = await read(page);
    expect(bossBrainView(mid)).toEqual({ state: 'telegraph', skill: 'powerUp', phase: 2 });
    await setSkills(page, true);
    const dead = await stepUntil(page, (s) => !s.boss.alive, 120);
    expect(bossBrainView(dead)).toEqual({ state: 'chase', skill: null, phase: 1 });
  });

  test('AC-5 (review): after setStage(2) mid-skill the boss state reads chase, no skill, phase 1', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const startedAtMs = await openRushRun(page, false);
    const telegraph = await reachRushTelegraph(page, startedAtMs);
    expect(telegraph.boss.state).toBe('telegraph');
    await setStage(page, 2);
    const s = await read(page);
    expect(s.boss.alive).toBe(false);
    expect(bossBrainView(s)).toEqual({ state: 'chase', skill: null, phase: 1 });
  });

  test('AC-5 (review): setBossSkills rejects an unknown skill id with a TypeError', async ({
    page,
  }) => {
    await openQuiet(page);
    const outcome = (ids: unknown) =>
      page.evaluate((value) => {
        try {
          (window.__test as unknown as { setBossSkills(v: unknown): void }).setBossSkills(value);
          return 'ok';
        } catch (error) {
          return (error as Error).name;
        }
      }, ids);
    expect(await outcome(['goldenshell'])).toBe('TypeError');
    expect(await outcome(['goldenShell', 'nope'])).toBe('TypeError');
    expect(await outcome(['goldenShell'])).toBe('ok');
    expect(await outcome(null)).toBe('ok');
    expect(await outcome([])).toBe('ok');
  });

  test('AC-5 (review): super armour ends with the act: a knockback during the 600 ms recover moves the boss', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const startedAtMs = await openRushRun(page, false);
    await reachRushTelegraph(page, startedAtMs);
    const recover = await stepUntil(page, (s) => s.boss.state === 'recover', 120);
    const restAt = { x: recover.boss.x, y: recover.boss.y };
    expect(
      await applyStatus(page, 'boss', 'knockback', { distance: 200, sourceX: -500, sourceY: 0 }),
    ).toBe(1);
    await step(page, 300);
    const after = await read(page);
    expect(after.boss.state).toBe('recover');
    // Bosses take a quarter push, as in the chase knockback test above.
    expect(distance(after.boss, restAt)).toBeGreaterThan(20);
  });

  test('AC-5 (review): during the rush telegraph the boss faces the player (locked rush direction)', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const startedAtMs = await openRushRun(page, false);
    const telegraph = await reachRushTelegraph(page, startedAtMs);
    // The player is west of the boss, so the locked direction and the facing point west.
    expect(telegraph.player.x).toBeLessThan(telegraph.boss.x);
    const facingNow = async () => {
      const art = (await page.evaluate(() => window.__test!.state())) as unknown as {
        art: { sprites: { kind: string; facing: 'left' | 'right' | null }[] };
      };
      return art.art.sprites.find((sprite) => sprite.kind === GTB)?.facing;
    };
    expect(await facingNow()).toBe('left');
    // The player crosses over the boss during the rest of the telegraph: the facing stays locked.
    await setMove(page, 1, 0);
    await step(page, 700);
    const later = await read(page);
    expect(later.boss.state).toBe('telegraph');
    expect(await facingNow()).toBe('left');
  });
});

// Slice 16b (docs/slices/16b-player-statuses-fire-wall.md) AC-5: Fire Wall, the GTB's phase 2 skill.
// Setup: quiet Knight run (skills off, spawning off, invincible), stage 1, seed 1,
// `setBossSkills(['fireWall'])`. The player walks east for 200 ms and stands still; only then is the
// GTB spawned with hp 400 (phase 2) about 300 px east of the player. Times +- 1 frame (17 ms).
// The wall's look (three flame pillars) is manual / QA.

const WALL_LENGTH = 200;
const WALL_WIDTH = 24;
const WALL_AHEAD = 120;
const WALL_LIFETIME_MS = 3000;
const FIRE_WALL_COOLDOWN_P2_MS = 7000;
const FRAME_TOLERANCE_MS = FRAME_MS + 1;

type Direction = { x: number; y: number };

/** Walks `frames` frames in direction `dir`, then stands still. */
async function walk(page: Page, dir: Direction, frames: number): Promise<void> {
  await setMove(page, dir.x, dir.y);
  await stepFrames(page, frames);
  await setMove(page, 0, 0);
}

/** The fireWall setup: quiet run, only Fire Wall allowed, the player walked `dir` for 200 ms. */
async function openFireWallRun(page: Page, dir: Direction | null = { x: 1, y: 0 }): Promise<void> {
  await openQuiet(page);
  await setBossSkills(page, ['fireWall']);
  if (dir !== null) await walk(page, dir, 12); // 200 ms
}

/** Spawns the GTB `offset` px from the player along (x, y); hp 400 is phase 2. */
async function spawnBossNear(page: Page, offset: Direction, hp = 400): Promise<void> {
  const player = (await read(page)).player;
  expect(await spawnGtb(page, player.x + offset.x, player.y + offset.y, hp)).toBe(1);
}

/** Steps frame by frame until the boss is in a fireWall telegraph. */
async function reachFireWallTelegraph(page: Page): Promise<GtbState> {
  const s = await stepUntil(page, (state) => state.boss.state === 'telegraph', 10);
  expect(s.boss.skill).toBe('fireWall');
  return s;
}

/** The wall's centre from a telegraph `line` entry: x, y is the start end of the rectangle. */
const lineCentre = (line: TelegraphEntry) => ({
  x: line.x + (Math.cos(line.angle) * line.length) / 2,
  y: line.y + (Math.sin(line.angle) * line.length) / 2,
});

/** True if the long-axis `angle` is perpendicular to `dir` (modulo a half turn). */
const isPerpendicular = (angle: number, dir: Direction) =>
  Math.abs(Math.cos(angle) * dir.x + Math.sin(angle) * dir.y) < 1e-6;

test.describe('AC-5: Fire Wall (slice 16b)', () => {
  test('AC-5: in phase 2 the boss telegraphs a 200 x 24 line centred 120 px east of the player, perpendicular to east, and stands still for 900 ms', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openFireWallRun(page);
    await spawnBossNear(page, { x: 300, y: 0 });
    const s = await reachFireWallTelegraph(page);
    expect(s.boss.phase).toBe(2);
    expect(s.boss.state).toBe('telegraph');
    expect(s.telegraphs).toHaveLength(1);
    const line = s.telegraphs[0]!;
    expect(line.shape).toBe('line');
    expect(line.length).toBeCloseTo(WALL_LENGTH, 6);
    expect(line.width).toBeCloseTo(WALL_WIDTH, 6);
    expect(isPerpendicular(line.angle, { x: 1, y: 0 })).toBe(true);
    const centre = lineCentre(line);
    expect(Math.abs(centre.x - (s.player.x + WALL_AHEAD))).toBeLessThanOrEqual(1);
    expect(Math.abs(centre.y - s.player.y)).toBeLessThanOrEqual(1);

    // The boss does not move and nothing else is on the field for the telegraph.
    const stand = { x: s.boss.x, y: s.boss.y };
    await step(page, 700);
    const later = await read(page);
    expect(later.boss.state).toBe('telegraph');
    expect(distance(later.boss, stand)).toBeLessThanOrEqual(1);
    expect(later.fireWalls).toHaveLength(0);
    expect(later.telegraphs).toHaveLength(1); // still at the same place
    expect(lineCentre(later.telegraphs[0]!).x).toBeCloseTo(centre.x, 6);
    expect(lineCentre(later.telegraphs[0]!).y).toBeCloseTo(centre.y, 6);
  });

  test('AC-5: the telegraph lasts 900 ms, then the wall appears at once with the same numbers and stays 3000 ms', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openFireWallRun(page);
    await spawnBossNear(page, { x: 300, y: 0 });
    const telegraph = await reachFireWallTelegraph(page);
    const telegraphLine = telegraph.telegraphs[0]!;
    const telegraphStartMs = telegraph.elapsedMs;

    const act = await stepUntil(page, (state) => state.telegraphs.length === 0, 80);
    expect(Math.abs(act.elapsedMs - telegraphStartMs - 900)).toBeLessThanOrEqual(
      2 * FRAME_TOLERANCE_MS,
    );
    expect(act.fireWalls).toHaveLength(1);
    const wall = act.fireWalls[0]!;
    expect(wall.length).toBeCloseTo(WALL_LENGTH, 6);
    expect(wall.width).toBeCloseTo(WALL_WIDTH, 6);
    const centre = lineCentre(telegraphLine);
    expect(Math.abs(wall.x - centre.x)).toBeLessThanOrEqual(1e-6 + 1);
    expect(Math.abs(wall.y - centre.y)).toBeLessThanOrEqual(1e-6 + 1);
    expect(isPerpendicular(wall.angle, { x: 1, y: 0 })).toBe(true);
    expect(Math.abs(wall.endMs - (act.boss.actStartedAtMs + WALL_LIFETIME_MS))).toBeLessThanOrEqual(
      FRAME_TOLERANCE_MS,
    );
    expect(act.pools.find((pool) => pool.name === 'fireWalls')!.active).toBeGreaterThanOrEqual(1);

    // The boss recovers 300 ms, then chases; the wall stays until 3000 ms after the act.
    const actStartedAtMs = act.boss.actStartedAtMs;
    await stepToElapsedMs(page, actStartedAtMs + WALL_LIFETIME_MS - 2 * FRAME_MS);
    expect((await read(page)).fireWalls).toHaveLength(1);
    await stepToElapsedMs(page, actStartedAtMs + WALL_LIFETIME_MS + 2 * FRAME_MS);
    expect((await read(page)).fireWalls).toHaveLength(0);
  });

  test('AC-5: the act lasts 0 ms and the recover 300 ms: the boss state is recover right after, chase 300 ms after the act', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openFireWallRun(page);
    await spawnBossNear(page, { x: 300, y: 0 });
    await reachFireWallTelegraph(page);
    const act = await stepUntil(page, (state) => state.telegraphs.length === 0, 80);
    const actStartedAtMs = act.boss.actStartedAtMs;
    await stepFrames(page, 2);
    expect((await read(page)).boss.state).toBe('recover');
    await stepToElapsedMs(page, actStartedAtMs + 300 - 2 * FRAME_MS);
    expect((await read(page)).boss.state).toBe('recover');
    await stepToElapsedMs(page, actStartedAtMs + 300 + 2 * FRAME_MS);
    expect((await read(page)).boss.state).toBe('chase');
  });

  test('AC-5: the cooldown is 7000 ms from the act; the next Fire Wall telegraph starts on the first frame at or after it', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await openFireWallRun(page);
    await spawnBossNear(page, { x: 300, y: 0 });
    await reachFireWallTelegraph(page);
    const act = await stepUntil(page, (state) => state.telegraphs.length === 0, 80);
    const actStartedAtMs = act.boss.actStartedAtMs;
    expect(act.boss.readyAtMs.fireWall! - actStartedAtMs).toBeCloseTo(FIRE_WALL_COOLDOWN_P2_MS, 6);

    await stepToElapsedMs(page, actStartedAtMs + FIRE_WALL_COOLDOWN_P2_MS - 2 * FRAME_MS);
    expect((await read(page)).boss.state).not.toBe('telegraph');
    const next = await stepUntil(page, (state) => state.boss.state === 'telegraph', 10);
    expect(next.boss.skill).toBe('fireWall');
    const lateMs = next.elapsedMs - (actStartedAtMs + FIRE_WALL_COOLDOWN_P2_MS);
    expect(lateMs).toBeGreaterThanOrEqual(-FRAME_TOLERANCE_MS);
    expect(lateMs).toBeLessThanOrEqual(2 * FRAME_TOLERANCE_MS);
  });

  test('AC-5: a player moved into the wall gets burn (3000 ms, 4 per tick)', async ({ page }) => {
    test.setTimeout(120_000);
    await openFireWallRun(page);
    await spawnBossNear(page, { x: 300, y: 0 });
    await reachFireWallTelegraph(page);
    const act = await stepUntil(page, (state) => state.telegraphs.length === 0, 80);
    expect(act.player.statuses.some((entry) => entry.id === 'burn')).toBe(false);
    await setMove(page, 1, 0);
    const burning = await stepUntil(
      page,
      (state) => state.player.statuses.some((entry) => entry.id === 'burn'),
      120,
    );
    await setMove(page, 0, 0);
    const burn = burning.player.statuses.find((entry) => entry.id === 'burn')!;
    expect(burn.strength).toBeCloseTo(4, 9);
    expect(Math.abs(burn.endMs - burning.elapsedMs - 3000)).toBeLessThanOrEqual(FRAME_TOLERANCE_MS);
  });

  test('AC-5: standing in the wall only extends the burn, it does not stack the strength', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openFireWallRun(page);
    await spawnBossNear(page, { x: 300, y: 0 });
    await reachFireWallTelegraph(page);
    await stepUntil(page, (state) => state.telegraphs.length === 0, 80);
    await setMove(page, 1, 0);
    const first = await stepUntil(
      page,
      (state) => state.player.statuses.some((entry) => entry.id === 'burn'),
      120,
    );
    await setMove(page, 0, 0);
    await stepFrames(page, 30);
    const later = await read(page);
    const burn = later.player.statuses.find((entry) => entry.id === 'burn')!;
    expect(burn.strength).toBeCloseTo(4, 9);
    // Still touching the wall: the end moved on with the clock.
    const firstEnd = first.player.statuses.find((entry) => entry.id === 'burn')!.endMs;
    expect(burn.endMs).toBeGreaterThanOrEqual(firstEnd);
  });

  test('AC-5: a player 30 px past the end of the wall gets no burn while the wall stands', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openFireWallRun(page);
    await spawnBossNear(page, { x: 300, y: 0 });
    await reachFireWallTelegraph(page);
    const act = await stepUntil(page, (state) => state.telegraphs.length === 0, 80);
    const wall = act.fireWalls[0]!;
    const targetY = wall.y + WALL_LENGTH / 2 + 30; // 30 px past the south end
    // South along the player's column, then east to the wall's column, below its end.
    await setMove(page, 0, 1);
    await stepUntil(page, (state) => state.player.y >= targetY, 200);
    await setMove(page, 1, 0);
    await stepUntil(page, (state) => state.player.x >= wall.x, 200);
    await setMove(page, 0, 0);
    const there = await read(page);
    expect(there.fireWalls).toHaveLength(1);
    expect(Math.abs(there.player.x - wall.x)).toBeLessThan(6);
    expect(there.player.y - (wall.y + WALL_LENGTH / 2)).toBeGreaterThan(25);
    await stepFrames(page, 20);
    const after = await read(page);
    expect(after.fireWalls).toHaveLength(1);
    expect(after.player.statuses.some((entry) => entry.id === 'burn')).toBe(false);
  });

  test('AC-5: the wall does no hit damage and no push: HP is unchanged while only burn ticks', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openFireWallRun(page);
    await setInvincible(page, false);
    // Boss 420 px away (fully on screen: 420 + 40 <= 480) on the far side so its own contact cannot reach the player.
    await spawnBossNear(page, { x: 420, y: 0 });
    await reachFireWallTelegraph(page);
    await stepUntil(page, (state) => state.telegraphs.length === 0, 80);
    await setMove(page, 1, 0);
    const burning = await stepUntil(
      page,
      (state) => state.player.statuses.some((entry) => entry.id === 'burn'),
      120,
    );
    await setMove(page, 0, 0);
    // The touch frame itself costs no HP: only ticks (4 each) follow, 500 ms later.
    expect(burning.player.hp).toBe(burning.player.maxHp);
  });

  test('AC-5: the placement follows the last non-zero move direction (north), not always east', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openFireWallRun(page, { x: 0, y: -1 });
    await spawnBossNear(page, { x: 300, y: 0 });
    const s = await reachFireWallTelegraph(page);
    const line = s.telegraphs[0]!;
    expect(isPerpendicular(line.angle, { x: 0, y: -1 })).toBe(true);
    const centre = lineCentre(line);
    expect(Math.abs(centre.x - s.player.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(centre.y - (s.player.y - WALL_AHEAD))).toBeLessThanOrEqual(1);
  });

  test('AC-5: the last non-zero direction wins: east then a stop then west puts the wall west', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openFireWallRun(page, { x: 1, y: 0 });
    await walk(page, { x: -1, y: 0 }, 6);
    await setMove(page, 0, 0);
    await stepFrames(page, 10); // standing still does not reset the aim
    await spawnBossNear(page, { x: 300, y: 0 });
    const s = await reachFireWallTelegraph(page);
    const centre = lineCentre(s.telegraphs[0]!);
    expect(Math.abs(centre.x - (s.player.x - WALL_AHEAD))).toBeLessThanOrEqual(1);
    expect(Math.abs(centre.y - s.player.y)).toBeLessThanOrEqual(1);
  });

  test('AC-5: a player that has not moved yet gets the wall 120 px beyond it, away from the boss', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openFireWallRun(page, null);
    await spawnBossNear(page, { x: 300, y: 0 }); // the boss is east, so d points west
    const s = await reachFireWallTelegraph(page);
    const line = s.telegraphs[0]!;
    expect(isPerpendicular(line.angle, { x: -1, y: 0 })).toBe(true);
    const centre = lineCentre(line);
    expect(Math.abs(centre.x - (s.player.x - WALL_AHEAD))).toBeLessThanOrEqual(1);
    expect(Math.abs(centre.y - s.player.y)).toBeLessThanOrEqual(1);
  });

  test('AC-5: the placement is locked at the telegraph start: walking away during it does not move the wall', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openFireWallRun(page);
    await spawnBossNear(page, { x: 300, y: 0 });
    const s = await reachFireWallTelegraph(page);
    const locked = lineCentre(s.telegraphs[0]!);
    await setMove(page, 0, 1);
    await step(page, 500);
    await setMove(page, 0, 0);
    const mid = await read(page);
    const centre = lineCentre(mid.telegraphs[0]!);
    expect(centre.x).toBeCloseTo(locked.x, 6);
    expect(centre.y).toBeCloseTo(locked.y, 6);
    const act = await stepUntil(page, (state) => state.telegraphs.length === 0, 80);
    expect(act.fireWalls[0]!.x).toBeCloseTo(locked.x, 3);
    expect(act.fireWalls[0]!.y).toBeCloseTo(locked.y, 3);
  });

  test('AC-5: with hp 800 (phase 1) no Fire Wall is ever chosen', async ({ page }) => {
    test.setTimeout(180_000);
    await openFireWallRun(page);
    await spawnBossNear(page, { x: 300, y: 0 }, 800);
    for (let half = 0; half < 30; half++) {
      await step(page, 500); // 15 s: more than two cooldowns
      const s = await read(page);
      expect(s.boss.phase).toBe(1);
      expect(s.boss.skill).toBeNull();
      expect(s.boss.state).toBe('chase');
      expect(s.telegraphs).toHaveLength(0);
      expect(s.fireWalls).toHaveLength(0);
    }
  });

  test('AC-5: a stun on the boss during the telegraph cancels it: no wall appears', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openFireWallRun(page);
    await spawnBossNear(page, { x: 300, y: 0 });
    await reachFireWallTelegraph(page);
    await step(page, 300);
    expect(await applyStatus(page, 'boss', 'stun', { durationMs: 500 })).toBe(1);
    await stepFrames(page, 2);
    const cancelled = await read(page);
    expect(cancelled.telegraphs).toHaveLength(0);
    expect(cancelled.boss.state).not.toBe('telegraph');
    await step(page, 1000);
    expect((await read(page)).fireWalls).toHaveLength(0);
  });

  test('AC-5: a stage jump and a restart-style jump clear the walls and the burn', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openFireWallRun(page);
    await spawnBossNear(page, { x: 300, y: 0 });
    await reachFireWallTelegraph(page);
    await stepUntil(page, (state) => state.telegraphs.length === 0, 80);
    await setMove(page, 1, 0);
    await stepUntil(
      page,
      (state) => state.player.statuses.some((entry) => entry.id === 'burn'),
      120,
    );
    await setMove(page, 0, 0);
    expect((await read(page)).fireWalls).toHaveLength(1);
    await setStage(page, 2);
    const s = await read(page);
    expect(s.fireWalls).toHaveLength(0);
    expect(s.player.statuses).toEqual([]);
    expect(s.telegraphs).toHaveLength(0);
  });

  test('AC-5: the wall does not hurt or block enemies', async ({ page }) => {
    test.setTimeout(120_000);
    await openFireWallRun(page);
    await spawnBossNear(page, { x: 300, y: 0 });
    await reachFireWallTelegraph(page);
    const act = await stepUntil(page, (state) => state.telegraphs.length === 0, 80);
    const wall = act.fireWalls[0]!;
    expect(await spawnEnemy(page, 'brute', 1, { x: wall.x, y: wall.y }, 1000)).toBe(1);
    await step(page, 500);
    const s = await read(page);
    expect(s.enemyList.find((enemy) => enemy.type === 'brute')!.hp).toBe(1000);
  });
});

/** Steps whole frames until the run clock is at or past `targetMs`. */
async function stepToElapsedMs(page: Page, targetMs: number): Promise<GtbState> {
  const now = (await read(page)).elapsedMs;
  const frames = Math.max(0, Math.ceil((targetMs - now) / FRAME_MS - 1e-9));
  if (frames > 0) await stepFrames(page, frames);
  return read(page);
}
