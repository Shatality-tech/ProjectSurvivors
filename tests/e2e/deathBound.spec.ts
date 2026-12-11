import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { setInvincible, step } from './helpers/runHooks';
import {
  FRAME_MS,
  HUGE_HP,
  hpAtX,
  openEvolved,
  procCount,
  reflectWindowOpen,
  spawnRootedAt,
  stepToMs,
  stepUntilHpAtMost,
  stepUntilState,
  unionState,
} from './helpers/union';

// Slice 19e AC-4 and AC-5 (docs/slices/19e-union-frenzy-ignition-death-bound.md): Death Bound.
// Setup: ?test=1&seed=1&class=knight, Bash off, spawning and pickup off; Counter Attack and Hp
// Recovery to Lv 5, then the evolution card; the player is mortal where the case says so.
// Blocks are rolled from the seeded `procs` stream, so "a landed hit" is found by stepping until
// the player's HP drops (a blocked hit costs nothing and reflects nothing).

const WALKER_CONTACT = 8;
// Knight DEF (slice 42): every contact hit on the Knight is multiplied by 0.75, on top of buff cuts.
const KNIGHT_DEF = 0.75;
const KNIGHT_HP = 140;
/** Hp Recovery L5 heals about 0.04 HP in the frame of a hit; one frame of regen is tolerated. */
const REGEN_TOLERANCE = 0.1;
const REFLECT = 5 * WALKER_CONTACT;
const WINDOW_OPEN_MS = 3000;
const WINDOW_PERIOD_MS = 10000;

/** The Knight with Death Bound taken. Mortal when asked; `extra` more evolutions to take after. */
const openBound = (page: Page, mortal = false) =>
  openEvolved(page, { ids: ['counterAttack', 'hpRecovery'], picks: ['deathBound'], mortal });

/** Steps until the player's HP is below `hp`; returns that state. */
const untilHurt = (page: Page, hp: number) =>
  stepUntilState(page, (state) => state.player!.hp < hp - 1e-6, 400);

test.describe('AC-4: the window', () => {
  test('AC-4: Death Bound takes Counter Attack slot and the window is open at once', async ({
    page,
  }) => {
    await openBound(page);
    const state = await unionState(page);
    const ids = state.skills.map((skill) => skill.id);
    expect(ids).toContain('deathBound');
    expect(ids).not.toContain('counterAttack');
    expect(state.evolutions).toEqual(['deathBound']);
    expect(reflectWindowOpen(state)).toBe(true);
  });

  test('AC-4: the window stays open 3000 ms, closes, and reopens 10000 ms after the first opening', async ({
    page,
  }) => {
    await openBound(page);
    const first = await unionState(page);
    expect(reflectWindowOpen(first)).toBe(true);
    // The window opened on the first ticked frame after the pick: within 2 frames of `elapsedMs`.
    const open0 = first.elapsedMs - FRAME_MS;
    expect(reflectWindowOpen(await stepToMs(page, open0 + WINDOW_OPEN_MS - 3 * FRAME_MS))).toBe(
      true,
    );
    expect(reflectWindowOpen(await stepToMs(page, open0 + WINDOW_OPEN_MS + 3 * FRAME_MS))).toBe(
      false,
    );
    expect(reflectWindowOpen(await stepToMs(page, open0 + WINDOW_PERIOD_MS - 3 * FRAME_MS))).toBe(
      false,
    );
    expect(reflectWindowOpen(await stepToMs(page, open0 + WINDOW_PERIOD_MS + 3 * FRAME_MS))).toBe(
      true,
    );
    expect(
      reflectWindowOpen(
        await stepToMs(page, open0 + WINDOW_PERIOD_MS + WINDOW_OPEN_MS + 3 * FRAME_MS),
      ),
    ).toBe(false);
  });
});

test.describe('AC-4: reflect', () => {
  test('AC-4: inside the window a landed hit costs half of the DEF-cut hit (3) and every enemy within 100 px takes 5 x 8 = 40; one at 130 px takes nothing', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await openBound(page, true);
    await spawnRootedAt(page, [
      { type: 'walker', x: 0, y: 0 },
      { type: 'walker', x: 80, y: 0, hp: 1000 },
      { type: 'walker', x: 130, y: 0, hp: 1000 },
    ]);
    const hit = await untilHurt(page, KNIGHT_HP);
    expect(Math.abs(KNIGHT_HP - hit.player!.hp - (WALKER_CONTACT * KNIGHT_DEF) / 2)).toBeLessThan(
      REGEN_TOLERANCE,
    );
    const reflects = procCount(hit, 'reflects');
    expect(reflects).toBe(1);
    expect(1000 - hpAtX(hit, 80)).toBeCloseTo(REFLECT, 6);
    expect(hpAtX(hit, 130)).toBe(1000);
    // The toucher took the reflect (and maybe a Death Bound block strike of 40).
    const toucher = hit.enemyList.find((enemy) => Math.abs(enemy.x) < 20)!;
    expect(HUGE_HP - toucher.hp).toBeGreaterThanOrEqual(REFLECT);
    // One number per enemy hit: the reflect hit the toucher and the walker at 80 px.
    expect(procCount(hit, 'reflectHits')).toBe(2);
  });

  test('AC-4: blocked hits reflect nothing: reflects = landed hits = rolls - blocks, and HP only drops 3 per landed hit', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await openBound(page, true);
    await spawnRootedAt(page, [{ type: 'walker', x: 0, y: 0 }]);
    const state = await stepUntilState(page, (s) => procCount(s, 'rolls') >= 4, 400);
    expect(state.elapsedMs).toBeLessThan(WINDOW_OPEN_MS + 200);
    const landed = procCount(state, 'rolls') - procCount(state, 'blocks');
    expect(procCount(state, 'reflects')).toBe(landed);
    // HP regenerates between hits (Hp Recovery L5), so only the loss per hit is exact (checked above); here at most the halved total can be lost.
    expect(KNIGHT_HP - state.player!.hp).toBeLessThanOrEqual(
      ((WALKER_CONTACT * KNIGHT_DEF) / 2) * landed + 1e-6,
    );
  });

  test('AC-4: blocks still happen as Counter Attack L5 (rolls drawn, blocks > 0 over many contacts)', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await openBound(page, true);
    await spawnRootedAt(page, [{ type: 'walker', x: 0, y: 0 }]);
    const state = await stepUntilState(page, (s) => procCount(s, 'rolls') >= 10, 1500);
    expect(procCount(state, 'rolls')).toBeGreaterThanOrEqual(10);
    expect(procCount(state, 'blocks')).toBeGreaterThan(0);
  });

  test('AC-4: outside the window a landed hit costs 6 (8 x Knight DEF) and reflects nothing', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await openBound(page, true);
    const first = await unionState(page);
    await stepToMs(page, first.elapsedMs + WINDOW_OPEN_MS + 500);
    const closed = await unionState(page);
    expect(reflectWindowOpen(closed)).toBe(false);
    await spawnRootedAt(page, [
      { type: 'walker', x: 0, y: 0 },
      { type: 'walker', x: 80, y: 0, hp: 1000 },
    ]);
    const reflectsBefore = procCount(closed, 'reflects');
    const hpBefore = closed.player!.hp;
    const hit = await untilHurt(page, hpBefore);
    expect(Math.abs(hpBefore - hit.player!.hp - WALKER_CONTACT * KNIGHT_DEF)).toBeLessThan(
      REGEN_TOLERANCE,
    );
    expect(procCount(hit, 'reflects')).toBe(reflectsBefore);
    expect(hpAtX(hit, 80)).toBe(1000);
  });

  test('AC-4: the invincible flag lets no hit through, so nothing is reflected', async ({
    page,
  }) => {
    await openBound(page);
    await spawnRootedAt(page, [
      { type: 'walker', x: 0, y: 0 },
      { type: 'walker', x: 80, y: 0, hp: 1000 },
    ]);
    await step(page, 1500);
    const state = await unionState(page);
    expect(procCount(state, 'reflects')).toBe(0);
    expect(hpAtX(state, 80)).toBe(1000);
  });
});

test.describe('AC-5: interactions', () => {
  test('AC-5: Frenzy and Death Bound open together cut a landed contact hit to 0.1875 x 8 (1.5: 8 x DEF 0.75 x 0.5 x 0.5)', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await openEvolved(page, {
      ids: ['provoke', 'endure', 'counterAttack', 'hpRecovery'],
      // Death Bound first: levelling Counter Attack skipped the ready Frenzy card, so the
      // rotation (slice 19f) now shows Death Bound before it.
      picks: ['deathBound', 'frenzy'],
      mortal: true,
    });
    const state = await unionState(page);
    expect(state.buffs!.find((buff) => buff.skill === 'frenzy')!.active).toBe(true);
    expect(reflectWindowOpen(state)).toBe(true);
    await spawnRootedAt(page, [{ type: 'walker', x: 0, y: 0 }]);
    const hit = await untilHurt(page, KNIGHT_HP);
    expect(Math.abs(KNIGHT_HP - hit.player!.hp - WALKER_CONTACT * KNIGHT_DEF * 0.25)).toBeLessThan(
      REGEN_TOLERANCE,
    );
    // Death Bound reflects the RAW damage (8), not the cut one.
    const toucher = hit.enemyList[0]!;
    expect(HUGE_HP - toucher.hp).toBeGreaterThanOrEqual(REFLECT);
  });

  test('AC-5: a lethal contact hit inside the window reflects nothing (reflects unchanged on the death frame)', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openBound(page, true);
    const first = await unionState(page);
    const open0 = first.elapsedMs - FRAME_MS;
    // Window closed: let a brute (contact 15) wear the Knight down, then hold invincible until the
    // window reopens. Regen is irrelevant: the HP is read right before the lethal phase and the
    // phase is driven until death, whatever the HP is.
    await stepToMs(page, open0 + WINDOW_OPEN_MS + 500);
    await spawnRootedAt(page, [{ type: 'brute', x: 0, y: 0 }]);
    // Brute hits are 11.25 since Knight DEF (slice 42), so wearing the Knight down takes longer.
    await stepUntilHpAtMost(page, 20);
    await stepUntilState(page, (s) => s.player!.hp <= 15, 1800);
    await setInvincible(page, true);
    const reopened = await stepUntilState(page, (s) => reflectWindowOpen(s), 1200);
    await setInvincible(page, false);
    // Few hits from death even after regen: the lethal hit falls inside the 3 s window.
    expect(reopened.player!.hp).toBeGreaterThan(0);
    expect(reopened.player!.hp).toBeLessThanOrEqual(45);

    // Frame by frame until death. Every frame the previous state is kept; the lethal hit is the
    // frame where gameOver appears, and that frame must not add a reflect. Landed hits before it
    // (halved, reflecting) are fine; the guard is that the window was open on the frame before.
    let previous = await unionState(page);
    let current = previous;
    for (let frame = 0; frame < 600 && current.gameOver === null; frame++) {
      previous = current;
      await step(page, FRAME_MS);
      current = await unionState(page);
    }
    expect(current.gameOver, 'the player died').not.toBeNull();
    // The lethal hit landed while the window was open (setup guard), and reflected nothing.
    expect(reflectWindowOpen(previous)).toBe(true);
    expect(procCount(current, 'reflects')).toBe(procCount(previous, 'reflects'));
    expect(procCount(current, 'reflectHits')).toBe(procCount(previous, 'reflectHits'));
  });

  test('AC-5: the run ending stops the window: no reflect after the game is over', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openBound(page, true);
    await spawnRootedAt(page, [{ type: 'brute', x: 0, y: 0 }]);
    // Wear the player down in chunks (fast), then go frame by frame so the death frame is exact.
    await stepUntilHpAtMost(page, 20);
    const dead = await stepUntilState(page, (s) => s.gameOver !== null, 1500);
    const reflects = procCount(dead, 'reflects');
    // Past the next opening at 10 s.
    await step(page, 15000);
    const later = await unionState(page);
    expect(later.gameOver).not.toBeNull();
    expect(procCount(later, 'reflects')).toBe(reflects);
  });
});
