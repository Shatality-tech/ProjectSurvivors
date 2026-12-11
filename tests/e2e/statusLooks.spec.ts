import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { grantXp, pickUpgrade, spawn, step, setMove } from './helpers/runHooks';
import { setSkillOn, takeUpgrade } from './helpers/loadout';
import {
  applyStatus,
  openForStatuses,
  type StatusName,
  type StatusOptions,
  type StatusRunState,
} from './helpers/statuses';

// Slice 15 (docs/slices/15-status-looks.md): AC-2 tints, AC-3 overlays, AC-5 tick colours,
// AC-6 cost and determinism. Common setup: ?test=1&seed=1, spawning off, Fire Bolt off, pickup off,
// player idle at (0, 0). Looks update once per frame, so every case steps before it reads.
// AC-1 is a unit test; AC-4 lives in tests/unit/feel/feel.test.ts and tests/e2e/feel.spec.ts.

// Palette literals from the slice plan (not imported from src/, so a wrong constant fails).
const POISON_MAIN = 0x8fd14f;
const FIRE_MAIN = 0xff8a2a;
const SHADOW_DARK = 0x4a3a5a;
const WATER_LIGHT = 0xbfe6ff;
const WHITE = 0xffffff;
const BOSS_YELLOW = 0xffd84a;

type Tint = number | 'flash' | null;
type HeadIcon = 'stunStars' | 'sleepZ' | 'provokeMark' | null;

interface LookEntry {
  head: HeadIcon;
  body: 'iceBlock' | null;
  feet: 'snare' | null;
  headX: number;
  headY: number;
  bodyX: number;
  bodyY: number;
  bodyWidth: number;
  starFrame: number;
  zOffsetY: number;
}
interface LooksState {
  tints: Tint[];
  bossTint: Tint;
  overlays: {
    iceBlock: number;
    stunStars: number;
    sleepZ: number;
    provokeMark: number;
    snare: number;
  };
  list: LookEntry[];
  boss: LookEntry | null;
}
type LooksRunState = Omit<StatusRunState, 'statuses' | 'feel'> & {
  statuses: StatusRunState['statuses'] & { looks: LooksState };
  feel: {
    damageNumbers: number;
    lastDamageText: string;
    newest: { tint: number; ageMs: number } | null;
  } | null;
};

const looksState = (page: Page): Promise<LooksRunState> =>
  page.evaluate(() => window.__test!.state() as unknown as LooksRunState);

const ONE_FRAME_MS = 17; // rounds to exactly one 16.67 ms frame

/** Steps one frame at a time until `done` holds; returns that state. Never counts on real time. */
async function stepUntil(
  page: Page,
  done: (s: LooksRunState) => boolean,
  maxFrames = 300,
): Promise<LooksRunState> {
  for (let frame = 0; frame < maxFrames; frame++) {
    await step(page, ONE_FRAME_MS);
    const s = await looksState(page);
    if (done(s)) return s;
  }
  throw new Error('condition not reached within ' + maxFrames + ' frames');
}

const SIDE_FIELDS = 0.01;

// ---------------------------------------------------------------------------------------------
// AC-2: status tints
// ---------------------------------------------------------------------------------------------

const TINT_CASES: { name: string; statuses: StatusName[]; expected: number }[] = [
  { name: 'poisoned', statuses: ['poison'], expected: POISON_MAIN },
  { name: 'burned', statuses: ['burn'], expected: FIRE_MAIN },
  { name: 'blinded', statuses: ['blind'], expected: SHADOW_DARK },
  { name: 'frozen', statuses: ['freeze'], expected: WATER_LIGHT },
  { name: 'poisoned + burned', statuses: ['poison', 'burn'], expected: POISON_MAIN },
  { name: 'frozen + poisoned', statuses: ['freeze', 'poison'], expected: WATER_LIGHT },
];

for (const tintCase of TINT_CASES) {
  test(`AC-2: a ${tintCase.name} walker is tinted ${tintCase.expected.toString(16)} between ticks`, async ({
    page,
  }) => {
    await openForStatuses(page);
    await spawn(page, 'walker', 1, { x: 300, y: 0 });
    for (const status of tintCase.statuses) await applyStatus(page, 0, status);
    await step(page, 250); // between apply and the first tick (500 ms): no flash
    const s = await looksState(page);
    expect(s.statuses.looks.tints[0]).toBe(tintCase.expected);
  });
}

test('AC-2: a fresh walker is drawn untinted', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 300, y: 0 });
  await step(page, ONE_FRAME_MS);
  const s = await looksState(page);
  expect(s.statuses.looks.tints).toEqual([null]);
  expect(s.statuses.looks.bossTint).toBeNull();
});

test('AC-2: statuses without a tint (slow, weakened, stun, sleep, root, vulnerable) leave the walker untinted', async ({
  page,
}) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 6, { x: 300, y: 0 });
  const noTint: StatusName[] = ['slow', 'weakened', 'stun', 'sleep', 'root', 'vulnerable'];
  for (let index = 0; index < noTint.length; index++) {
    await applyStatus(page, index, noTint[index]!);
  }
  await step(page, 100);
  const s = await looksState(page);
  expect(s.statuses.looks.tints).toEqual([null, null, null, null, null, null]);
});

test('AC-2: a poisoned boss is tinted poison main between ticks (bossTint)', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'boss', 1, { x: 300, y: 0 });
  expect(await applyStatus(page, 'boss', 'poison')).toBe(1);
  await step(page, 250);
  const s = await looksState(page);
  expect(s.statuses.looks.bossTint).toBe(POISON_MAIN);
});

test('AC-2: when the status ends the tint is none', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'brute', 1, { x: 300, y: 0 });
  await applyStatus(page, 0, 'poison', { durationMs: 1000, damagePerTick: 2 });
  await step(page, 250);
  expect((await looksState(page)).statuses.looks.tints[0]).toBe(POISON_MAIN);
  await step(page, 1250); // 1500 ms after the apply: ended, and the last tick flash is over
  const s = await looksState(page);
  expect(s.statuses.list[0]).not.toContain('poison');
  expect(s.statuses.looks.tints[0]).toBeNull();
  expect(s.enemyList[0]!.hp).toBeLessThan(50); // it did tick, and survived
});

/** After a flash is first seen, checks it holds for 33 ms and gives way to `colour` by 100 ms. */
async function expectFlashThen(page: Page, colour: number): Promise<void> {
  await step(page, 33); // 2 frames after first seen: well inside the 80 ms flash
  expect((await looksState(page)).statuses.looks.tints[0]).toBe('flash');
  await step(page, 67); // 100 ms after first seen: flash over
  expect((await looksState(page)).statuses.looks.tints[0]).toBe(colour);
}

test('AC-2: a poisoned brute hit by a skill is drawn with the white flash, then poison main again (not none)', async ({
  page,
}) => {
  await openForStatuses(page, '?test=1&seed=1&class=knight');
  await setSkillOn(page, false, 'bash');
  await takeUpgrade(page, 'magnumBreak'); // Pulse hits the brute at (60, 0)
  await spawn(page, 'brute', 1, { x: 60, y: 0 });
  await applyStatus(page, 0, 'poison', { durationMs: 3000, damagePerTick: 2 });
  const hit = await stepUntil(page, (s) => s.statuses.looks.tints[0] === 'flash', 60);
  expect(hit.enemyList[0]!.hp).toBeLessThan(50);
  expect(hit.statuses.list[0]).toContain('poison');
  await expectFlashThen(page, POISON_MAIN);
});

test("AC-2: the same holds after a poison tick's own flash", async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'brute', 1, { x: 300, y: 0 });
  await applyStatus(page, 0, 'poison', { durationMs: 3000, damagePerTick: 2 });
  const tick = await stepUntil(page, (s) => s.statuses.looks.tints[0] === 'flash', 60);
  expect(tick.enemyList[0]!.hp).toBeLessThan(50);
  await expectFlashThen(page, POISON_MAIN);
});

test('AC-2: a flash on an untinted enemy still clears to none (regression of slice 10)', async ({
  page,
}) => {
  await openForStatuses(page, '?test=1&seed=1&class=knight');
  await setSkillOn(page, false, 'bash');
  await takeUpgrade(page, 'magnumBreak');
  await spawn(page, 'brute', 1, { x: 60, y: 0 });
  await stepUntil(page, (s) => s.statuses.looks.tints[0] === 'flash', 60);
  await step(page, 100);
  expect((await looksState(page)).statuses.looks.tints[0]).toBeNull();
});

test('AC-2: a respawned enemy in a slot freed by a poison kill has no tint', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 300, y: 0 });
  await applyStatus(page, 0, 'poison', { damagePerTick: 100, durationMs: 3000 });
  await applyStatus(page, 0, 'freeze', { durationMs: 10000 });
  await step(page, 600); // first tick (500 ms) kills it
  let s = await looksState(page);
  expect(s.enemyList).toHaveLength(0);
  await spawn(page, 'walker', 1, { x: 300, y: 0 });
  await step(page, ONE_FRAME_MS);
  s = await looksState(page);
  expect(s.enemyList).toHaveLength(1);
  expect(s.statuses.looks.tints).toEqual([null]);
});

test('AC-2: a recycled enemy comes back on the spawn ring untinted (statuses cleared)', async ({
  page,
}) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 1000, y: 0 }); // beyond the 900 px recycle radius
  await applyStatus(page, 0, 'poison', { durationMs: 3000 });
  await step(page, 100);
  let s = await looksState(page);
  expect(s.enemies!.recycled).toBeGreaterThanOrEqual(1);
  // The recycled walker stays in the list, moved back onto the spawn ring with its statuses cleared.
  expect(s.statuses.looks.tints).toEqual([null]);
  await spawn(page, 'walker', 1, { x: 300, y: 0 });
  await step(page, ONE_FRAME_MS);
  s = await looksState(page);
  expect(s.statuses.looks.tints).toEqual([null, null]);
});

// ---------------------------------------------------------------------------------------------
// AC-3: overlays
// ---------------------------------------------------------------------------------------------

const NO_OVERLAYS = { iceBlock: 0, stunStars: 0, sleepZ: 0, provokeMark: 0, snare: 0 };

test('AC-3: nothing is shown without statuses', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 2, { x: 200, y: 0 });
  await step(page, 100);
  const s = await looksState(page);
  expect(s.statuses.looks.overlays).toEqual(NO_OVERLAYS);
  for (const entry of s.statuses.looks.list) {
    expect(entry.head).toBeNull();
    expect(entry.body).toBeNull();
    expect(entry.feet).toBeNull();
    expect(entry.bodyWidth).toBe(0);
  }
});

test('AC-3: a frozen walker at (150, 0) shows a 32 px ice block at its position', async ({
  page,
}) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 150, y: 0 });
  await applyStatus(page, 0, 'freeze');
  await step(page, 100);
  const s = await looksState(page);
  const look = s.statuses.looks.list[0]!;
  expect(look.body).toBe('iceBlock');
  expect(look.bodyWidth).toBe(32);
  expect(Math.abs(look.bodyX - s.enemyList[0]!.x)).toBeLessThanOrEqual(SIDE_FIELDS);
  expect(Math.abs(look.bodyY - s.enemyList[0]!.y)).toBeLessThanOrEqual(SIDE_FIELDS);
  expect(s.statuses.looks.overlays).toEqual({ ...NO_OVERLAYS, iceBlock: 1 });
});

test('AC-3: ice blocks are sized to the enemy: swarmer 24, brute 48', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'swarmer', 1, { x: 150, y: 0 });
  await spawn(page, 'brute', 1, { x: -150, y: 0 });
  await applyStatus(page, 'all', 'freeze');
  await step(page, 100);
  const s = await looksState(page);
  const swarmer = s.enemyList.findIndex((enemy) => enemy.type === 'swarmer');
  const brute = s.enemyList.findIndex((enemy) => enemy.type === 'brute');
  expect(s.statuses.looks.list[swarmer]!.bodyWidth).toBe(24);
  expect(s.statuses.looks.list[brute]!.bodyWidth).toBe(48);
  expect(s.statuses.looks.overlays.iceBlock).toBe(2);
});

test('AC-3: the ice block moves with the frozen walker during a 40 px knockback', async ({
  page,
}) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 150, y: 0 });
  await applyStatus(page, 0, 'freeze', { durationMs: 10000 });
  await step(page, ONE_FRAME_MS);
  const before = (await looksState(page)).enemyList[0]!;
  expect(await applyStatus(page, 0, 'knockback', { distance: 40 })).toBe(1);
  let movedFar = false;
  for (let frame = 0; frame < 12; frame++) {
    await step(page, ONE_FRAME_MS);
    const s = await looksState(page);
    const enemy = s.enemyList[0]!;
    const look = s.statuses.looks.list[0]!;
    expect(look.body, 'frame ' + frame).toBe('iceBlock');
    expect(Math.abs(look.bodyX - enemy.x), 'x at frame ' + frame).toBeLessThanOrEqual(SIDE_FIELDS);
    expect(Math.abs(look.bodyY - enemy.y), 'y at frame ' + frame).toBeLessThanOrEqual(SIDE_FIELDS);
    if (Math.hypot(enemy.x - before.x, enemy.y - before.y) > 30) movedFar = true;
  }
  expect(movedFar).toBe(true); // the push really happened, so the follow check was meaningful
});

test('AC-3: stun shows stars 6 px above the sprite top (walker: icon bottom at y - 22)', async ({
  page,
}) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 150, y: 0 });
  await applyStatus(page, 0, 'stun', { durationMs: 5000 });
  await step(page, 100);
  const s = await looksState(page);
  const look = s.statuses.looks.list[0]!;
  const enemy = s.enemyList[0]!;
  expect(look.head).toBe('stunStars');
  expect(look.starFrame).toBeGreaterThanOrEqual(0);
  expect(look.starFrame).toBeLessThanOrEqual(3);
  expect(Math.abs(look.headX - enemy.x)).toBeLessThanOrEqual(SIDE_FIELDS);
  expect(Math.abs(look.headY - (enemy.y - 16 - 6))).toBeLessThanOrEqual(SIDE_FIELDS);
  expect(s.statuses.looks.overlays).toEqual({ ...NO_OVERLAYS, stunStars: 1 });
});

test('AC-3: the star frames cycle through 0..3 every 100 ms', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 150, y: 0 });
  await applyStatus(page, 0, 'stun', { durationMs: 5000 });
  await step(page, ONE_FRAME_MS);
  const seen = new Set<number>();
  for (let frame = 0; frame < 30; frame++) {
    await step(page, ONE_FRAME_MS);
    seen.add((await looksState(page)).statuses.looks.list[0]!.starFrame);
  }
  expect([...seen].sort()).toEqual([0, 1, 2, 3]);
});

test('AC-3: sleep shows Zzz bobbing within 2 px of 6 px above the sprite top', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 150, y: 0 });
  await applyStatus(page, 0, 'sleep', { durationMs: 5000 });
  await step(page, ONE_FRAME_MS);
  let minOffset = Infinity;
  let maxOffset = -Infinity;
  for (let frame = 0; frame < 66; frame++) {
    await step(page, ONE_FRAME_MS);
    const s = await looksState(page);
    const look = s.statuses.looks.list[0]!;
    expect(look.head).toBe('sleepZ');
    expect(look.starFrame).toBe(-1);
    expect(Math.abs(look.zOffsetY)).toBeLessThanOrEqual(2 + SIDE_FIELDS);
    // headY is the icon bottom including the bob.
    expect(Math.abs(look.headY - look.zOffsetY - (s.enemyList[0]!.y - 16 - 6))).toBeLessThanOrEqual(
      SIDE_FIELDS,
    );
    minOffset = Math.min(minOffset, look.zOffsetY);
    maxOffset = Math.max(maxOffset, look.zOffsetY);
  }
  expect(maxOffset).toBeGreaterThan(1.5); // a full 1000 ms period was stepped
  expect(minOffset).toBeLessThan(-1.5);
});

test('AC-3: vulnerable shows the Provoke mark above the head', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 150, y: 0 });
  await applyStatus(page, 0, 'vulnerable');
  await step(page, 100);
  const s = await looksState(page);
  const look = s.statuses.looks.list[0]!;
  expect(look.head).toBe('provokeMark');
  expect(Math.abs(look.headY - (s.enemyList[0]!.y - 16 - 6))).toBeLessThanOrEqual(SIDE_FIELDS);
  expect(s.statuses.looks.overlays).toEqual({ ...NO_OVERLAYS, provokeMark: 1 });
});

test('AC-3: root shows the snare at the feet', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 150, y: 0 });
  await applyStatus(page, 0, 'root');
  await step(page, 100);
  const s = await looksState(page);
  const look = s.statuses.looks.list[0]!;
  expect(look.feet).toBe('snare');
  expect(look.head).toBeNull();
  expect(look.body).toBeNull();
  expect(s.statuses.looks.overlays).toEqual({ ...NO_OVERLAYS, snare: 1 });
});

test('AC-3: stun + sleep + vulnerable shows only the stars', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 150, y: 0 });
  await applyStatus(page, 0, 'vulnerable');
  await applyStatus(page, 0, 'sleep');
  await applyStatus(page, 0, 'stun');
  await step(page, 100);
  const s = await looksState(page);
  expect(s.statuses.looks.list[0]!.head).toBe('stunStars');
  expect(s.statuses.looks.overlays).toEqual({ ...NO_OVERLAYS, stunStars: 1 });
});

test('AC-3: sleep + vulnerable shows only the Zzz (priority sleep > vulnerable)', async ({
  page,
}) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 150, y: 0 });
  await applyStatus(page, 0, 'vulnerable');
  await applyStatus(page, 0, 'sleep');
  await step(page, 100);
  const s = await looksState(page);
  expect(s.statuses.looks.list[0]!.head).toBe('sleepZ');
  expect(s.statuses.looks.overlays).toEqual({ ...NO_OVERLAYS, sleepZ: 1 });
});

test('AC-3: head icon, ice block and snare can show together on one enemy', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 150, y: 0 });
  await applyStatus(page, 0, 'freeze', { durationMs: 5000 });
  await applyStatus(page, 0, 'root', { durationMs: 5000 });
  await applyStatus(page, 0, 'vulnerable');
  await step(page, 100);
  const look = (await looksState(page)).statuses.looks.list[0]!;
  expect(look.body).toBe('iceBlock');
  expect(look.feet).toBe('snare');
  expect(look.head).toBe('provokeMark');
});

test('AC-3: a stunned boss shows stars 6 px above its 80 px sprite top (y - 46)', async ({
  page,
}) => {
  await openForStatuses(page);
  await spawn(page, 'boss', 1, { x: 300, y: 0 });
  expect(await applyStatus(page, 'boss', 'stun')).toBe(1);
  await step(page, 100);
  const s = await looksState(page);
  const bossLook = s.statuses.looks.boss;
  expect(bossLook).not.toBeNull();
  expect(bossLook!.head).toBe('stunStars');
  expect(Math.abs(bossLook!.headX - s.boss.x)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(bossLook!.headY - (s.boss.y - 40 - 6))).toBeLessThanOrEqual(0.5);
  expect(s.statuses.looks.overlays.stunStars).toBe(1); // boss counts
});

test('AC-3: no boss look while the boss is not alive', async ({ page }) => {
  await openForStatuses(page);
  await step(page, 100);
  const s = await looksState(page);
  expect(s.statuses.looks.boss === null || s.statuses.looks.boss.head === null).toBe(true);
  expect(s.statuses.looks.bossTint).toBeNull();
});

const HIDE_CASES: { status: StatusName; overlay: keyof LooksState['overlays'] }[] = [
  { status: 'freeze', overlay: 'iceBlock' },
  { status: 'stun', overlay: 'stunStars' },
  { status: 'sleep', overlay: 'sleepZ' },
  { status: 'vulnerable', overlay: 'provokeMark' },
  { status: 'root', overlay: 'snare' },
];

for (const hideCase of HIDE_CASES) {
  test(`AC-3: the ${hideCase.overlay} hides when ${hideCase.status} ends`, async ({ page }) => {
    await openForStatuses(page);
    await spawn(page, 'walker', 1, { x: 150, y: 0 });
    const options: StatusOptions = { durationMs: 500 };
    await applyStatus(page, 0, hideCase.status, options);
    await step(page, 100);
    let s = await looksState(page);
    expect(s.statuses.looks.overlays[hideCase.overlay]).toBe(1);
    await step(page, 600); // 700 ms after the apply: ended
    s = await looksState(page);
    expect(s.statuses.list[0]).not.toContain(hideCase.status);
    expect(s.statuses.looks.overlays).toEqual(NO_OVERLAYS);
    const look = s.statuses.looks.list[0]!;
    expect(look.head).toBeNull();
    expect(look.body).toBeNull();
    expect(look.feet).toBeNull();
  });

  test(`AC-3: the ${hideCase.overlay} hides when the enemy is killed`, async ({ page }) => {
    await openForStatuses(page);
    await spawn(page, 'walker', 1, { x: 150, y: 0 });
    await applyStatus(page, 0, hideCase.status, { durationMs: 10000 });
    await applyStatus(page, 0, 'poison', { damagePerTick: 100, durationMs: 3000 });
    await step(page, 100);
    expect((await looksState(page)).statuses.looks.overlays[hideCase.overlay]).toBe(1);
    await step(page, 600); // the first tick (500 ms) kills it
    const s = await looksState(page);
    expect(s.enemyList).toHaveLength(0);
    expect(s.statuses.looks.overlays).toEqual(NO_OVERLAYS);
  });

  test(`AC-3: the ${hideCase.overlay} hides when the enemy is recycled`, async ({ page }) => {
    await openForStatuses(page);
    await spawn(page, 'walker', 1, { x: 1000, y: 0 }); // beyond the 900 px recycle radius
    await applyStatus(page, 0, hideCase.status, { durationMs: 10000 });
    await step(page, 100);
    const s = await looksState(page);
    expect(s.enemies!.recycled).toBeGreaterThanOrEqual(1);
    expect(s.statuses.looks.overlays).toEqual(NO_OVERLAYS);
  });
}

test('AC-3: while paused (level-up, 1000 ms of stepping) the star frame and the Zzz offset hold', async ({
  page,
}) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 150, y: 0 });
  await spawn(page, 'walker', 1, { x: -150, y: 0 });
  await applyStatus(page, 0, 'stun', { durationMs: 10000 });
  await applyStatus(page, 1, 'sleep', { durationMs: 10000 });
  await step(page, 130);
  const before = await looksState(page);
  await grantXp(page, before.xpToNext - before.xp);
  await step(page, 100);
  const paused = await looksState(page);
  expect(paused.paused).toBe(true);
  await step(page, 1000);
  const later = await looksState(page);
  expect(later.paused).toBe(true);
  expect(later.statuses.looks.list[0]!.starFrame).toBe(paused.statuses.looks.list[0]!.starFrame);
  expect(later.statuses.looks.list[1]!.zOffsetY).toBe(paused.statuses.looks.list[1]!.zOffsetY);
  expect(later.statuses.looks.list[1]!.headY).toBe(paused.statuses.looks.list[1]!.headY);
  expect(later.statuses.looks.overlays).toEqual(paused.statuses.looks.overlays);

  // And the looks run again once the run does.
  await pickUpgrade(page, 0);
  await step(page, 130);
  const resumed = await looksState(page);
  expect(resumed.paused).toBe(false);
  expect(resumed.statuses.looks.list[0]!.starFrame).not.toBe(
    paused.statuses.looks.list[0]!.starFrame,
  );
});

// ---------------------------------------------------------------------------------------------
// AC-5: tick colours
// ---------------------------------------------------------------------------------------------

/** Steps until a damage number exists; returns its tint (frame-exact: nothing else can hit). */
async function firstNumberTint(page: Page): Promise<{ tint: number; text: string }> {
  const s = await stepUntil(page, (state) => (state.feel?.newest ?? null) !== null, 80);
  return { tint: s.feel!.newest!.tint, text: s.feel!.lastDamageText };
}

test('AC-5: a poison tick on a walker is poison main', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 300, y: 0 });
  await applyStatus(page, 0, 'poison', { damagePerTick: 2, durationMs: 3000 });
  expect(await firstNumberTint(page)).toEqual({ tint: POISON_MAIN, text: '2' });
});

test('AC-5: a burn tick on a walker is fire main', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 300, y: 0 });
  await applyStatus(page, 0, 'burn', { damagePerTick: 2, durationMs: 3000 });
  expect(await firstNumberTint(page)).toEqual({ tint: FIRE_MAIN, text: '2' });
});

test('AC-5: a poison tick on the boss is poison main (not boss yellow)', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'boss', 1, { x: 300, y: 0 });
  expect(await applyStatus(page, 'boss', 'poison', { damagePerTick: 2 })).toBe(1);
  expect((await firstNumberTint(page)).tint).toBe(POISON_MAIN);
});

test('AC-5: a burn tick on the boss is fire main (not boss yellow)', async ({ page }) => {
  await openForStatuses(page);
  await spawn(page, 'boss', 1, { x: 300, y: 0 });
  expect(await applyStatus(page, 'boss', 'burn', { damagePerTick: 2 })).toBe(1);
  expect((await firstNumberTint(page)).tint).toBe(FIRE_MAIN);
});

test('AC-5: a skill hit on a walker is white', async ({ page }) => {
  await openForStatuses(page);
  await setSkillOn(page, true, 'fireBolt');
  await spawn(page, 'walker', 1, { x: 120, y: 0 });
  expect((await firstNumberTint(page)).tint).toBe(WHITE);
});

test('AC-5: a skill hit on the boss is yellow 0xffd84a', async ({ page }) => {
  await openForStatuses(page);
  await setSkillOn(page, true, 'fireBolt');
  await spawn(page, 'boss', 1, { x: 120, y: 0 });
  expect((await firstNumberTint(page)).tint).toBe(BOSS_YELLOW);
});

// ---------------------------------------------------------------------------------------------
// AC-6: cost and determinism
// ---------------------------------------------------------------------------------------------

const looksPool = (s: LooksRunState) => s.pools.find((pool) => pool.name === 'statusLooks');

test('AC-6: the statusLooks pool has 456 images (3 per slot, 152 slots incl. the boss and the elite), none visible at rest', async ({
  page,
}) => {
  await openForStatuses(page);
  await step(page, 100);
  const pool = looksPool(await looksState(page));
  expect(pool).toEqual({ name: 'statusLooks', active: 0, total: 456 });
});

test('AC-6: applying statuses to many enemies never changes the pool total; active matches the visible overlays', async ({
  page,
}) => {
  await openForStatuses(page);
  await spawn(page, 'walker', 12, { x: 250, y: 0 });
  await applyStatus(page, 'all', 'freeze', { durationMs: 10000 });
  await applyStatus(page, 'all', 'root', { durationMs: 10000 });
  for (let index = 0; index < 4; index++) await applyStatus(page, index, 'stun');
  for (let index = 4; index < 8; index++) await applyStatus(page, index, 'sleep');
  await spawn(page, 'boss', 1, { x: -300, y: 0 });
  await applyStatus(page, 'boss', 'stun');
  for (let round = 0; round < 5; round++) {
    await step(page, 200);
    await applyStatus(page, 'all', 'vulnerable');
  }
  const s = await looksState(page);
  const overlays = s.statuses.looks.overlays;
  const visible =
    overlays.iceBlock +
    overlays.stunStars +
    overlays.sleepZ +
    overlays.provokeMark +
    overlays.snare;
  expect(overlays.iceBlock).toBe(12);
  expect(overlays.snare).toBe(12);
  expect(overlays.stunStars).toBe(0); // stuns on 0..3 ended after 1000 ms, the boss stun after 500 ms
  expect(looksPool(s)).toEqual({ name: 'statusLooks', active: visible, total: 456 });
});

/**
 * Pinned values recorded on the pre-slice build (see the report): slice 15 changes no game state.
 * Only fields that exist today are read. Recorded by running this very script on the build
 * before slice 15 (npm run build, then this spec with PINNED_AFTER_SCRIPT = null, which prints
 * RECORDED {...}); two recordings were identical.
 */
const PINNED_AFTER_SCRIPT: unknown = {
  elapsedMs: 20000,
  kills: 8,
  player: {
    x: 0,
    y: 0,
    hp: 100,
    maxHp: 100,
    speed: 160,
    invulnerable: false,
    statuses: [],
    stunImmuneUntilMs: 0,
  },
  enemyList: [
    { type: 'brute', x: 203.6727521997413, y: -63.647735062420054, hp: 22 },
    { type: 'brute', x: 274.0656515343047, y: -85.64551610446856, hp: 50 },
    { type: 'walker', x: -230.0607286151831, y: 121.68135521254635, hp: 2 },
    { type: 'walker', x: -313.0612519354226, y: 153.38974813532053, hp: 10 },
    { type: 'walker', x: -159.87550935637876, y: 116.90877989281047, hp: 10 },
  ],
  hp: 100,
  statusesList: [['poison'], ['slow'], ['burn'], ['blind'], ['vulnerable']],
};

/** The seeded script (a Wizard run without Magnum Break since slice 17): statuses applied, Fire Bolt on, 20 s stepped, player invincible (a mortal player dies at 7.4 s on this script). */
async function runPinnedScript(page: Page) {
  await openForStatuses(page);
  await setSkillOn(page, true, 'fireBolt');
  await spawn(page, 'walker', 4, { x: 200, y: 0 });
  await spawn(page, 'swarmer', 3, { x: -250, y: 60 });
  await spawn(page, 'brute', 1, { x: 0, y: 150 });
  await applyStatus(page, 0, 'slow');
  await applyStatus(page, 1, 'blind');
  await applyStatus(page, 2, 'knockback', { distance: 60 });
  await applyStatus(page, 3, 'poison', { damagePerTick: 3 });
  await applyStatus(page, 4, 'freeze');
  await applyStatus(page, 5, 'vulnerable');
  await applyStatus(page, 6, 'weakened');
  await applyStatus(page, 7, 'burn');
  await step(page, 1500);
  await applyStatus(page, 'all', 'stun', { durationMs: 500 });
  for (let second = 0; second < 16; second++) await step(page, 1000);
  await step(page, 500);
  // A late wave, so enemies with live statuses are still on the field at the end of the script.
  await spawn(page, 'brute', 2, { x: 320, y: -100 });
  await spawn(page, 'walker', 3, { x: -300, y: 200 });
  await applyStatus(page, 0, 'poison', { durationMs: 10000, damagePerTick: 2 });
  await applyStatus(page, 1, 'slow', { durationMs: 10000 });
  await applyStatus(page, 2, 'burn', { durationMs: 10000, damagePerTick: 2 });
  await applyStatus(page, 3, 'blind', { durationMs: 10000 });
  await applyStatus(page, 4, 'vulnerable', { durationMs: 10000 });
  await step(page, 2000);
  const s = await page.evaluate(() => window.__test!.state() as unknown as StatusRunState);
  return {
    elapsedMs: s.elapsedMs,
    kills: s.kills,
    player: s.player,
    // Slice 15d added fuses/scale/maxHp to the entries; the pin covers the pre-slice fields only.
    enemyList: s.enemyList.map(({ type, x, y, hp }) => ({ type, x, y, hp })),
    hp: s.player?.hp ?? null,
    statusesList: s.statuses.list,
  };
}

test('AC-6: looks change no game state (pinned pre-slice game fields after the seeded script)', async ({
  page,
}) => {
  const after = await runPinnedScript(page);
  expect(after).toEqual(PINNED_AFTER_SCRIPT);
});

test('AC-6: slice 14 two-page determinism (tests/e2e/statuses.spec.ts) compares whole state(), so it covers looks', async ({
  page,
}) => {
  // Not duplicated: the slice 14 test does expect(other).toEqual(first) on the entire state(),
  // which includes statuses.looks once it exists. This check only guards that looks are part of it.
  await openForStatuses(page);
  await step(page, ONE_FRAME_MS);
  const s = await looksState(page);
  expect(s.statuses.looks).toBeDefined();
  expect(s.statuses.looks.tints).toEqual([]);
  expect(s.statuses.looks.overlays).toEqual(NO_OVERLAYS);
});

test('AC-6: setMove-driven movement keeps ice blocks glued to chasing-free frozen enemies', async ({
  page,
}) => {
  // Looks follow the sprite every frame even while the camera and player move.
  await openForStatuses(page);
  await spawn(page, 'walker', 1, { x: 200, y: 0 });
  await applyStatus(page, 0, 'freeze', { durationMs: 10000 });
  await setMove(page, 1, 0);
  for (let frame = 0; frame < 10; frame++) {
    await step(page, ONE_FRAME_MS);
    const s = await looksState(page);
    const look = s.statuses.looks.list[0]!;
    expect(Math.abs(look.bodyX - s.enemyList[0]!.x)).toBeLessThanOrEqual(SIDE_FIELDS);
    expect(Math.abs(look.bodyY - s.enemyList[0]!.y)).toBeLessThanOrEqual(SIDE_FIELDS);
  }
});
