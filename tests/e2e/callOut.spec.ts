import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { setInvincible, setMove, setUpgradePool, step } from './helpers/runHooks';
import { openClass, rootAll, spawnWithHp } from './helpers/bash';
import { openSpearRun, spawnRooted } from './helpers/spear';
import { openEvolved, spawnRootedAt } from './helpers/union';
import { takeUpgrade } from './helpers/loadout';
import {
  FRAME_MS,
  HUGE_HP,
  kit,
  openKit,
  pauseWithEsc,
  resumeWithEsc,
  spawnTough,
  stepUntilKit,
} from './helpers/knightKit';
import {
  CALL_OUT_GAP_PX,
  CALL_OUT_MS,
  CALL_OUT_RISE_PX,
  EPS,
  callOutAlphaAt,
  callOutRiseAt,
  looks,
  poolOf,
  restartWithEnter,
  runUntilGameOver,
  stepUntilLooks,
  type LooksState,
} from './helpers/castLooks';

// Slice 18 AC-2..AC-4: skill call-out. Knight run, spawning off, pickup off, invincible unless
// mortal, player idle at (0, 0), Bash off unless a case needs it. Nova casts report the clock at
// the cast; a reading may be one frame (16.7 ms) older or younger than the frame the call-out was
// first seen, so formula checks accept either age.

const MAGNUM_BREAK_TEXT = 'Magnum Break!!';
/** Half the Knight sprite's height (32 px art, origin at the centre). */
const PLAYER_SPRITE_HALF_HEIGHT = 16;

/** Knight with Magnum Break L1 taken and a brute parked in its range. */
async function openWithMagnumBreak(page: Page, options: { mortal?: boolean } = {}): Promise<void> {
  await openKit(page, options);
  await takeUpgrade(page, 'magnumBreak');
  await setUpgradePool(page, null);
  await spawnTough(page, 'brute', { x: 50, y: 0 });
  await rootAll(page);
}

/** Checks the position and alpha of a visible call-out `sinceMs` after the frame it was first seen. */
function expectCallOutAt(s: LooksState, sinceMs: number): void {
  const callOut = s.callOut!;
  const riseNow = callOut.playerTop - CALL_OUT_GAP_PX - callOut.bottomY;
  expect(riseNow).toBeGreaterThanOrEqual(callOutRiseAt(sinceMs) - 0.5);
  expect(riseNow).toBeLessThanOrEqual(callOutRiseAt(sinceMs + FRAME_MS) + 0.5);
  expect(callOut.alpha).toBeLessThanOrEqual(callOutAlphaAt(sinceMs) + EPS);
  expect(callOut.alpha).toBeGreaterThanOrEqual(callOutAlphaAt(sinceMs + FRAME_MS) - EPS);
}

test('AC-2: before any cast the call-out is hidden', async ({ page }) => {
  await openKit(page);
  const s = await looks(page);
  expect(s.callOut).not.toBeNull();
  expect(s.callOut!.visible).toBe(false);
  expect(s.callOut!.shownCount).toBe(0);
});

test('AC-2: Magnum Break shows "Magnum Break!!" centred over the player head on its first cast', async ({
  page,
}) => {
  await openWithMagnumBreak(page);
  const s = await stepUntilLooks(page, (state) => state.callOut!.shownCount >= 1, 30);
  const callOut = s.callOut!;
  expect(callOut.shownCount).toBe(1);
  expect(callOut.visible).toBe(true);
  expect(callOut.text).toBe(MAGNUM_BREAK_TEXT);
  expect(Math.abs(callOut.x - s.player!.x)).toBeLessThanOrEqual(1);
  // Bottom 4 px above the sprite top at +0 ms (up to one frame of rise already).
  expectCallOutAt(s, 0);
  expect(callOut.playerTop - CALL_OUT_GAP_PX - callOut.bottomY).toBeLessThan(1);
});

test('AC-2: the call-out rises 12 px over 900 ms, keeps alpha 1 until +600 ms, fades to 0 at +900 ms, then hides', async ({
  page,
}) => {
  await openWithMagnumBreak(page);
  const first = await stepUntilLooks(page, (state) => state.callOut!.shownCount >= 1, 30);
  const seenMs = first.elapsedMs;
  let sawHidden = false;
  let sawFading = false;
  let sawFull = false;
  for (let frame = 0; frame < 70; frame++) {
    await step(page, FRAME_MS);
    const s = await looks(page);
    const sinceMs = s.elapsedMs - seenMs;
    if (s.callOut!.visible) {
      expectCallOutAt(s, sinceMs);
      if (sinceMs + FRAME_MS <= 600) {
        expect(s.callOut!.alpha).toBeCloseTo(1, 2);
        sawFull = true;
      }
      if (sinceMs - FRAME_MS > 600) {
        expect(s.callOut!.alpha).toBeLessThan(1);
        sawFading = true;
      }
    } else {
      sawHidden = true;
      expect(sinceMs).toBeGreaterThanOrEqual(CALL_OUT_MS - FRAME_MS);
      break;
    }
  }
  expect(sawFull).toBe(true);
  expect(sawFading).toBe(true);
  expect(sawHidden).toBe(true);
});

test('AC-2: Provoke shows "Provoke!!" on its cast', async ({ page }) => {
  await openKit(page);
  await takeUpgrade(page, 'provoke');
  await setUpgradePool(page, null);
  await spawnTough(page, 'walker', { x: 100, y: 0 });
  await rootAll(page);
  const s = await stepUntilLooks(page, (state) => state.callOut!.shownCount >= 1, 30);
  expect(s.callOut!.visible).toBe(true);
  expect(s.callOut!.text).toBe('Provoke!!');
});

test('AC-2: Endure shows "Endure!!" when it activates (mortal player, walker on the player), not before', async ({
  page,
}) => {
  await openKit(page, { mortal: true });
  await takeUpgrade(page, 'endure');
  await setUpgradePool(page, null);
  await step(page, 100);
  expect((await looks(page)).callOut!.shownCount).toBe(0);
  await spawnTough(page, 'walker', { x: 0, y: 0 });
  const before = (await kit(page)).player!.hp;
  await stepUntilKit(page, (state) => state.player!.hp < before - 0.0001, 200);
  const s = await looks(page);
  expect(s.callOut!.shownCount).toBe(1);
  expect(s.callOut!.visible).toBe(true);
  expect(s.callOut!.text).toBe('Endure!!');
});

test('AC-2 (amendment): Endure call-out sits above the shield icon', async ({ page }) => {
  const ICON_SIZE_PX = 24;
  await openKit(page, { mortal: true });
  await takeUpgrade(page, 'endure');
  await setUpgradePool(page, null);
  await spawnTough(page, 'walker', { x: 0, y: 0 });
  const before = (await kit(page)).player!.hp;
  await stepUntilKit(page, (state) => state.player!.hp < before - 0.0001, 200);
  const s = (await looks(page)) as LooksState & {
    buffs: { iconVisible: boolean; iconBottomY: number }[];
  };
  const icon = s.buffs[0]!;
  expect(icon.iconVisible).toBe(true);
  expect(s.callOut!.visible).toBe(true);
  // Needs an icon top readout: assumed iconBottomY - 24 until a field such as iconTopY exists.
  const iconTop = icon.iconBottomY - ICON_SIZE_PX;
  const rise = iconTop - CALL_OUT_GAP_PX - s.callOut!.bottomY;
  // Bottom 4 px above the icon top at +0 ms, plus up to one frame of rise.
  expect(rise).toBeGreaterThanOrEqual(-0.5);
  expect(rise).toBeLessThanOrEqual(callOutRiseAt(FRAME_MS) + 0.5);
  // Clearly not the sprite-top position (the icon sits above the sprite top).
  expect(s.callOut!.bottomY).toBeLessThan(s.callOut!.playerTop - CALL_OUT_GAP_PX - 2);
});

test('owner request 2026-12-11: Bash calls out "Bash!!" on every strike (about 1000 ms apart) over 10.5 s', async ({
  page,
}) => {
  await openKit(page, { bashOn: true });
  await spawnTough(page, 'brute', { x: 50, y: 0 });
  await rootAll(page);
  // One page.evaluate for the whole 10.5 s (one frame per step), like the Magnum Break case below.
  const result = await page.evaluate(
    ({ frameMs, totalMs }) => {
      const api = window.__test as unknown as {
        step(ms: number): void;
        state(): {
          elapsedMs: number;
          strikes: { fired: number };
          callOut: { shownCount: number; text: string };
        };
      };
      const shown: { elapsedMs: number; strike: number; text: string }[] = [];
      let lastCount = 0;
      for (let elapsed = 0; elapsed < totalMs; elapsed += frameMs) {
        api.step(frameMs);
        const after = api.state();
        if (after.callOut.shownCount > lastCount) {
          lastCount = after.callOut.shownCount;
          shown.push({
            elapsedMs: after.elapsedMs,
            strike: after.strikes.fired,
            text: after.callOut.text,
          });
        }
      }
      return { shown, finalCount: api.state().callOut.shownCount };
    },
    { frameMs: FRAME_MS, totalMs: 10500 },
  );
  expect(result.finalCount).toBe(11);
  expect(result.shown.map((entry) => entry.strike)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  for (const entry of result.shown) expect(entry.text).toBe('Bash!!');
  expect(result.shown[0]!.elapsedMs).toBeLessThan(500);
  for (let index = 1; index < result.shown.length; index++) {
    const gap = result.shown[index]!.elapsedMs - result.shown[index - 1]!.elapsedMs;
    expect(Math.abs(gap - 1000)).toBeLessThanOrEqual(2 * FRAME_MS);
  }
});

test('AC-2: Fire Bolt shows "Fire Bolt!!" on its first bolt', async ({ page }) => {
  await openClass(page, 'wizard');
  await spawnTough(page, 'brute', { x: 150, y: 0 });
  await rootAll(page);
  const s = await stepUntilLooks(page, (state) => state.callOut!.shownCount >= 1, 60);
  expect(s.callOut!.visible).toBe(true);
  expect(s.callOut!.text).toBe('Fire Bolt!!');
});

/** Frame-by-frame readout of a proc run (Counter Attack / Death Bound blocks), done inside one evaluate. */
interface ProcCallOutRun {
  shownWhileNoBlock: number;
  atFirstBlock: { text: string; shownCount: number; visible: boolean } | null;
  laterMaxShown: number;
  laterBlocks: number;
}

/**
 * Steps frame by frame until `procs.blocks` first becomes 1, then `laterMs` more. Records the highest
 * shownCount seen while rolls happened with no block, the call-out on the first block frame, and
 * what happened afterwards.
 */
function runProcCallOuts(page: Page, laterMs: number): Promise<ProcCallOutRun> {
  return page.evaluate(
    ({ frameMs, later, maxFrames }) => {
      const api = window.__test as unknown as {
        step(ms: number): void;
        state(): {
          procs: { rolls: number; blocks: number };
          callOut: { shownCount: number; text: string; visible: boolean };
        };
      };
      const run: ProcCallOutRun = {
        shownWhileNoBlock: 0,
        atFirstBlock: null,
        laterMaxShown: 0,
        laterBlocks: 0,
      };
      for (let frame = 0; frame < maxFrames && run.atFirstBlock === null; frame++) {
        api.step(frameMs);
        const state = api.state();
        if (state.procs.blocks >= 1) {
          run.atFirstBlock = {
            text: state.callOut.text,
            shownCount: state.callOut.shownCount,
            visible: state.callOut.visible,
          };
        } else if (state.procs.rolls > 0) {
          run.shownWhileNoBlock = Math.max(run.shownWhileNoBlock, state.callOut.shownCount);
        }
      }
      for (let elapsed = 0; elapsed < later; elapsed += frameMs) {
        api.step(frameMs);
        const state = api.state();
        run.laterMaxShown = Math.max(run.laterMaxShown, state.callOut.shownCount);
        run.laterBlocks = state.procs.blocks - 1;
      }
      return run;
    },
    { frameMs: FRAME_MS, later: laterMs, maxFrames: 900 },
  );
}

test('AC-3: Counter Attack L5 calls out "Counter Attack!!" on every block, not on rolls without a block', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await openSpearRun(page, [['counterAttack', 5]]);
  await setInvincible(page, false);
  await spawnRooted(page, [{ type: 'walker', x: 0, y: 0, hp: HUGE_HP }]);
  const run = await runProcCallOuts(page, 4000);
  expect(run.shownWhileNoBlock).toBe(0);
  expect(run.atFirstBlock, 'a block within 900 frames').not.toBeNull();
  expect(run.atFirstBlock!.text).toBe('Counter Attack!!');
  expect(run.atFirstBlock!.shownCount).toBe(1);
  expect(run.atFirstBlock!.visible).toBe(true);
  // Owner request 2026-12-11: every later block calls out too (no per-skill gap).
  expect(run.laterBlocks, 'at least one more block (seed 1)').toBeGreaterThanOrEqual(1);
  expect(run.laterMaxShown).toBe(1 + run.laterBlocks);
});

test('AC-3: Death Bound calls out "Death Bound!!" on every block, not on rolls without a block', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await openEvolved(page, {
    ids: ['counterAttack', 'hpRecovery'],
    picks: ['deathBound'],
    mortal: true,
  });
  await spawnRootedAt(page, [{ type: 'walker', x: 0, y: 0 }]);
  const run = await runProcCallOuts(page, 4000);
  expect(run.shownWhileNoBlock).toBe(0);
  expect(run.atFirstBlock, 'a block within 900 frames').not.toBeNull();
  expect(run.atFirstBlock!.text).toBe('Death Bound!!');
  expect(run.atFirstBlock!.shownCount).toBe(1);
  expect(run.atFirstBlock!.visible).toBe(true);
  expect(run.laterBlocks, 'at least one more block (seed 1)').toBeGreaterThanOrEqual(1);
  expect(run.laterMaxShown).toBe(1 + run.laterBlocks);
});

test('owner request 2026-12-11: Magnum Break (2000 ms cooldown) calls out on every cast, 2000 ms apart', async ({
  page,
}) => {
  await openKit(page);
  await takeUpgrade(page, 'magnumBreak');
  await setUpgradePool(page, null);
  // One page.evaluate for the whole 13 s (one frame per step): per-frame round trips made this too slow.
  const calls = await page.evaluate(
    ({ frameMs, totalMs }) => {
      const api = window.__test as unknown as {
        step(ms: number): void;
        spawn(t: string, c: number, a: { x: number; y: number }, o: { hp: number }): number;
        state(): {
          elapsedMs: number;
          enemyList: { x: number; y: number }[];
          callOut: { shownCount: number };
        };
      };
      const started: number[] = [];
      let lastCount = 0;
      for (let elapsed = 0; elapsed < totalMs; elapsed += frameMs) {
        // Knockback pushes the brute out of reach: keep one inside it.
        const near = api.state().enemyList.some((enemy) => Math.hypot(enemy.x, enemy.y) < 70);
        if (!near) api.spawn('brute', 1, { x: 40, y: 0 }, { hp: 100000 });
        api.step(frameMs);
        const after = api.state();
        if (after.callOut.shownCount > lastCount) {
          lastCount = after.callOut.shownCount;
          started.push(after.elapsedMs);
        }
      }
      return started;
    },
    { frameMs: FRAME_MS, totalMs: 13000 },
  );
  expect(calls).toHaveLength(7);
  expect(calls[0]!).toBeLessThan(500);
  for (let index = 1; index < calls.length; index++) {
    expect(Math.abs(calls[index]! - calls[index - 1]! - 2000)).toBeLessThanOrEqual(2 * FRAME_MS);
  }
});

test('AC-3: a call-out from another skill replaces the visible one (newest wins, one at a time)', async ({
  page,
}) => {
  await openWithMagnumBreak(page);
  await stepUntilLooks(page, (state) => state.callOut!.shownCount >= 1, 30);
  // Owner request 2026-12-11: skill call-outs are at least 100 ms apart, so Provoke comes after that.
  await step(page, 100);
  await takeUpgrade(page, 'provoke');
  await setUpgradePool(page, null);
  const s = await stepUntilLooks(page, (state) => state.callOut!.shownCount >= 2, 40);
  expect(s.callOut!.visible).toBe(true);
  expect(s.callOut!.text).toBe('Provoke!!');
  // The replacement restarts the timing: back near full alpha and the bottom of its rise.
  expect(s.callOut!.alpha).toBeCloseTo(1, 2);
  expect(s.callOut!.playerTop - CALL_OUT_GAP_PX - s.callOut!.bottomY).toBeLessThan(2);
  // Owner request 2026-12-11 (no per-skill gap): Magnum Break's next cast takes the text back.
  const back = await stepUntilLooks(page, (state) => state.callOut!.shownCount >= 3, 150);
  expect(back.callOut!.text).toBe(MAGNUM_BREAK_TEXT);
});

test('AC-3: the call-out freezes while paused', async ({ page }) => {
  await openWithMagnumBreak(page);
  await stepUntilLooks(page, (state) => state.callOut!.shownCount >= 1, 30);
  await step(page, 200);
  await pauseWithEsc(page);
  const paused = await looks(page);
  expect(paused.callOut!.visible).toBe(true);
  await step(page, 1000);
  const later = await looks(page);
  expect(later.callOut!.visible).toBe(true);
  expect(later.callOut!.alpha).toBeCloseTo(paused.callOut!.alpha, 6);
  expect(later.callOut!.bottomY).toBeCloseTo(paused.callOut!.bottomY, 6);
  await resumeWithEsc(page);
});

test('AC-3: the call-out hides at run end and is cleared on restart', async ({ page }) => {
  await openWithMagnumBreak(page, { mortal: true });
  const shown = await stepUntilLooks(page, (state) => state.callOut!.shownCount >= 1, 30);
  expect(shown.callOut!.visible).toBe(true);
  const ended = await runUntilGameOver(page);
  if (ended.callOut !== null) expect(ended.callOut.visible).toBe(false);
  await restartWithEnter(page);
  const restarted = await looks(page);
  expect(restarted.callOut === null || restarted.callOut.visible === false).toBe(true);
  expect(restarted.callOut === null || restarted.callOut.shownCount === 0).toBe(true);
});

test('AC-4: one circle Image and one call-out Text exist from run start (pools castCircle 1, callOut 1)', async ({
  page,
}) => {
  await openKit(page);
  expect(await poolOf(page, 'castCircle')).toMatchObject({ total: 1 });
  expect(await poolOf(page, 'callOut')).toMatchObject({ total: 1 });
  const names = (await looks(page)).pools.map((pool) => pool.name);
  // Registered after every existing pool, so pool order and seeded runs stay as they were.
  expect(names.indexOf('castCircle')).toBe(names.length - 2);
  expect(names.indexOf('callOut')).toBe(names.length - 1);
});

test('AC-4: after many casts both pools still total 1 (nothing is created per cast)', async ({
  page,
}) => {
  await openWithMagnumBreak(page);
  await takeUpgrade(page, 'provoke');
  await setUpgradePool(page, null);
  for (let second = 0; second < 8; second++) await step(page, 1000);
  const s = await looks(page);
  expect(s.callOut!.shownCount).toBeGreaterThanOrEqual(2);
  expect(await poolOf(page, 'castCircle')).toMatchObject({ total: 1 });
  expect(await poolOf(page, 'callOut')).toMatchObject({ total: 1 });
});

test('AC-4: a Wizard run has the same two pools of 1 and casts keep it that way', async ({
  page,
}) => {
  await openClass(page, 'wizard');
  await spawnTough(page, 'brute', { x: 150, y: 0 });
  await rootAll(page);
  await step(page, 4000);
  expect((await looks(page)).castCircle!.shownCount).toBeGreaterThanOrEqual(2);
  expect(await poolOf(page, 'castCircle')).toMatchObject({ total: 1 });
  expect(await poolOf(page, 'callOut')).toMatchObject({ total: 1 });
});

test('Regression (slice 42b2 review): a proc block that kills the boss ends the run without adding a call-out', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await openSpearRun(page, [['counterAttack', 5]]);
  await page.evaluate(() =>
    (window.__test as unknown as { setStage(n: number): void }).setStage(2),
  ); // slice 15: only the last stage's boss kill wins
  await setInvincible(page, false);
  // One 40-damage Counter Attack block kills a boss with 30 hp; the boss stands on the player.
  expect(await spawnWithHp(page, 'boss', 1, { x: 0, y: 0 }, 30)).toBe(1);
  const result = await page.evaluate(
    ({ frameMs, maxFrames }) => {
      const api = window.__test as unknown as {
        step(ms: number): void;
        applyStatus(target: 'boss', status: string, options?: { durationMs: number }): number;
        state(): {
          gameOver: unknown;
          procs: { blocks: number };
          callOut: { shownCount: number; visible: boolean };
        };
      };
      api.applyStatus('boss', 'root', { durationMs: 20000 });
      let shownBefore = api.state().callOut.shownCount;
      for (let frame = 0; frame < maxFrames; frame++) {
        api.step(frameMs);
        const state = api.state();
        if (state.gameOver !== null) {
          return {
            ended: true,
            shownBefore,
            shownAfter: state.callOut.shownCount,
            visible: state.callOut.visible,
            blocks: state.procs.blocks,
          };
        }
        shownBefore = state.callOut.shownCount;
      }
      return { ended: false, shownBefore, shownAfter: shownBefore, visible: false, blocks: 0 };
    },
    { frameMs: FRAME_MS, maxFrames: 900 },
  );
  expect(result.ended, 'the run ends by the boss dying to a block (seed 1)').toBe(true);
  expect(result.blocks).toBeGreaterThanOrEqual(1);
  expect(result.shownAfter).toBe(result.shownBefore);
  expect(result.visible).toBe(false);
});

// Owner request 2026-12-11: the call-out no longer smears while the player moves (it follows the
// player's current position in whole pixels), and two skill call-outs are at least 100 ms apart.

test('owner request 2026-12-11: a call-out follows the moving player on whole pixels, the same frame', async ({
  page,
}) => {
  await openWithMagnumBreak(page);
  await stepUntilLooks(page, (state) => state.callOut!.shownCount >= 1, 30);
  await setMove(page, 1, 1);
  for (let frame = 0; frame < 20; frame++) {
    await step(page, FRAME_MS);
    const s = await looks(page);
    if (!s.callOut!.visible) continue;
    const spriteTop = s.player!.y - PLAYER_SPRITE_HALF_HEIGHT;
    expect(Number.isInteger(s.callOut!.x), `x ${s.callOut!.x}`).toBe(true);
    expect(Number.isInteger(s.callOut!.bottomY), `y ${s.callOut!.bottomY}`).toBe(true);
    expect(Math.abs(s.callOut!.x - s.player!.x)).toBeLessThanOrEqual(0.5);
    const rise = spriteTop - CALL_OUT_GAP_PX - s.callOut!.bottomY;
    expect(rise).toBeGreaterThanOrEqual(-0.5);
    expect(rise).toBeLessThanOrEqual(CALL_OUT_RISE_PX + 0.5);
  }
});

test('owner request 2026-12-11: two skill call-outs are at least 100 ms apart (Bash and Magnum Break)', async ({
  page,
}) => {
  await openKit(page, { bashOn: true });
  await takeUpgrade(page, 'magnumBreak');
  await setUpgradePool(page, null);
  await spawnTough(page, 'brute', { x: 50, y: 0 });
  await rootAll(page);
  const calls = await page.evaluate(
    ({ frameMs, totalMs }) => {
      const api = window.__test as unknown as {
        step(ms: number): void;
        state(): { elapsedMs: number; callOut: { shownCount: number } };
      };
      const started: { elapsedMs: number; added: number }[] = [];
      let lastCount = api.state().callOut.shownCount;
      for (let elapsed = 0; elapsed < totalMs; elapsed += frameMs) {
        api.step(frameMs);
        const after = api.state();
        if (after.callOut.shownCount > lastCount) {
          started.push({ elapsedMs: after.elapsedMs, added: after.callOut.shownCount - lastCount });
          lastCount = after.callOut.shownCount;
        }
      }
      return started;
    },
    { frameMs: FRAME_MS, totalMs: 3000 },
  );
  expect(calls.length).toBeGreaterThanOrEqual(2);
  for (const call of calls) expect(call.added).toBe(1);
  for (let index = 1; index < calls.length; index++) {
    expect(calls[index]!.elapsedMs - calls[index - 1]!.elapsedMs).toBeGreaterThanOrEqual(100);
  }
});
