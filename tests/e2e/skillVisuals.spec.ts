import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { setInvincible, setUpgradePool, step } from './helpers/runHooks';
import { takeUpgrade } from './helpers/loadout';
import { rootAll } from './helpers/bash';
import { openSpearRun } from './helpers/spear';
import {
  FRAME_MS,
  buffOf,
  kit,
  novaOf,
  openKit,
  pauseWithEsc,
  resumeWithEsc,
  spawnTough,
  stepUntilKit,
  timedBonusOf,
  type KitState,
} from './helpers/knightKit';

// Slice 17b (docs/slices/17b-skill-visuals.md): temporary skill visuals, read through state().
// Common setup: ?test=1&seed=1&class=knight, spawning off, pickup off, invincible unless mortal,
// player idle at (0, 0). One step(17) is one frame (16.67 ms of run clock). Enemies that must not
// move are rooted. Angles are in degrees; every angle comparison wraps modulo 360.

const SWING_MS = 150;
const SWING_SWEEP_DEG = 120;
const SLASH_MS = 250;
const STATUS_FLASH_MS = 200;
const ANGLE_TOLERANCE_DEG = 5;
const PROVOKE_RING_LOOK = 'filledRing';
const PLAYER_SPRITE_HALF_HEIGHT = 16;
const ICON_GAP_PX = 6;
const CHOP_MS = 100;
const CHOP_START_RISE_PX = 40;
const CHOP_END_RISE_PX = 8;

// Local shapes of the slice 17b state additions (section 5 of the spec).
interface StrikeLooks {
  fired: number;
  swingVisible: boolean;
  swingAngle: number;
  slashVisible: boolean;
  slashX: number;
  slashY: number;
  slashAngle: number;
  slashAlpha: number;
  slashTint: number;
  flashVisible: number;
  flashX: number;
  flashY: number;
  // Slice 42b2: Bash chop sword and Bowling Bash trail texture.
  chopVisible: boolean;
  chopX: number;
  chopY: number;
  chopAngle: number;
  launchTrailTexture: string;
}
interface TimedBonusLook {
  skill: string;
  active: boolean;
  untilMs: number;
  glowVisible: boolean;
  playerTinted: boolean;
  overlayVisible: boolean;
}
interface BuffLook {
  skill: string;
  active: boolean;
  untilMs: number;
  readyAtMs: number;
  auraVisible: boolean;
  iconVisible: boolean;
  iconBottomY: number;
  auraScale: number;
}
interface LooksState extends Omit<
  KitState,
  'strikes' | 'timedBonuses' | 'buffs' | 'novas' | 'feel' | 'statuses' | 'player'
> {
  player: { x: number; y: number; hp: number; maxHp: number; invulnerable: boolean } | null;
  strikes: StrikeLooks | null;
  timedBonuses: TimedBonusLook[] | null;
  buffs: BuffLook[] | null;
  novas: { skill: string; textureKey: string; ringVisible: boolean; look: string }[] | null;
  feel: {
    damageNumbers: number;
    lastDamageText: string;
    flashing: number;
    statusFlashing: number;
  } | null;
  statuses: KitState['statuses'] & { looks?: { tints: (number | null)[] } };
  pools: { name: string; active: number; total: number }[];
}

const look = (page: Page): Promise<LooksState> =>
  page.evaluate(() => window.__test!.state() as unknown as LooksState);

/** Smallest signed difference between two angles in degrees, in (-180, 180]. */
function angleGap(a: number, b: number): number {
  const wrapped = ((((a - b) % 360) + 540) % 360) - 180;
  return wrapped === -180 ? 180 : wrapped;
}

/** The spec's swing formula, kept local so the e2e file does not import src. */
function expectedSwing(strikeAngle: number, elapsedMs: number): number {
  const fraction = Math.min(1, Math.max(0, elapsedMs / SWING_MS));
  return strikeAngle - SWING_SWEEP_DEG / 2 + SWING_SWEEP_DEG * fraction;
}
const expectedFade = (elapsedMs: number): number =>
  Math.min(1, Math.max(0, 1 - elapsedMs / SLASH_MS));

/**
 * Where the strike started inside the strike frame is not part of the spec (the clock before or
 * after the frame's advance), so a reading `sinceFrameMs` after the strike frame is accepted when it
 * matches the formula for either start, within the spec's tolerance.
 */
function expectSwingNear(
  swingAngle: number,
  strikeAngle: number,
  sinceFrameMs: number,
  frameClockMs: number,
): void {
  const early = expectedSwing(strikeAngle, sinceFrameMs);
  const late = expectedSwing(strikeAngle, sinceFrameMs + frameClockMs);
  const gapEarly = angleGap(swingAngle, early);
  const gapLate = angleGap(swingAngle, late);
  const insideWindow =
    Math.abs(gapEarly) <= ANGLE_TOLERANCE_DEG ||
    Math.abs(gapLate) <= ANGLE_TOLERANCE_DEG ||
    (gapEarly > 0 && gapLate < 0) ||
    (gapEarly < 0 && gapLate > 0);
  expect(insideWindow, `swing ${swingAngle} vs ${early}..${late}`).toBe(true);
}

/** Bowling Bash L1 (Bash off) against a rooted brute at `at`; returns the state of the strike frame. */
async function strikeAt(page: Page, at: { x: number; y: number }): Promise<LooksState> {
  await openSpearRun(page, [['bowlingBash', 1]]);
  await spawnTough(page, 'brute', at);
  await rootAll(page);
  await step(page, FRAME_MS);
  const s = await look(page);
  expect(s.strikes!.fired).toBe(1);
  return s;
}

/** Bash L1 against a rooted brute at `at`; returns the state of the strike frame (slice 42b2 AC-4). */
async function chopStrikeAt(page: Page, at: { x: number; y: number }): Promise<LooksState> {
  await openKit(page, { bashOn: true });
  await spawnTough(page, 'brute', at);
  await rootAll(page);
  await step(page, FRAME_MS);
  const s = await look(page);
  expect(s.strikes!.fired).toBe(1);
  return s;
}

/** Steps whole seconds until the scene is GameOver (the mortal player dies). */
async function runUntilGameOver(page: Page): Promise<LooksState> {
  for (let second = 0; second < 40; second++) {
    await step(page, 1000);
    const s = await look(page);
    if (s.scene === 'GameOver') return s;
  }
  throw new Error('the run did not end');
}

async function restartWithEnter(page: Page): Promise<void> {
  await page.keyboard.press('Enter');
  await step(page, 100);
  expect((await look(page)).scene).toBe('Game');
}

// ---------------------------------------------------------------------------------------------
// AC-5: Bowling Bash swing and slash
// ---------------------------------------------------------------------------------------------

test.describe('AC-5: Bowling Bash swing and slash', () => {
  test('AC-5: before any strike the swing and the slash are hidden', async ({ page }) => {
    await openKit(page, { bashOn: true });
    const s = await look(page);
    expect(s.strikes!.swingVisible).toBe(false);
    expect(s.strikes!.slashVisible).toBe(false);
  });

  test('AC-5: on the strike frame the swing shows and the slash shows at the flash position, rotated strike angle + 90', async ({
    page,
  }) => {
    const s = await strikeAt(page, { x: 50, y: 0 });
    expect(s.strikes!.swingVisible).toBe(true);
    expect(s.strikes!.slashVisible).toBe(true);
    expect(s.strikes!.slashTint).toBe(0xffa040);
    expect(s.strikes!.slashX).toBeCloseTo(s.strikes!.flashX, 3);
    expect(s.strikes!.slashY).toBeCloseTo(s.strikes!.flashY, 3);
    expect(s.strikes!.slashX).toBeCloseTo(50, 3);
    expect(s.strikes!.slashY).toBeCloseTo(0, 3);
    // Strike angle 0 (target straight right), so the slash is rotated 90.
    expect(Math.abs(angleGap(s.strikes!.slashAngle, 90))).toBeLessThanOrEqual(ANGLE_TOLERANCE_DEG);
  });

  test.describe('AC-5: the slash is rotated across the strike direction', () => {
    const directions = [
      { name: 'down', at: { x: 0, y: 50 }, strikeAngle: 90 },
      { name: 'up', at: { x: 0, y: -50 }, strikeAngle: -90 },
      { name: 'left', at: { x: -50, y: 0 }, strikeAngle: 180 },
      { name: 'diagonal down-right', at: { x: 35, y: 35 }, strikeAngle: 45 },
    ];
    for (const direction of directions) {
      test(`AC-5: target ${direction.name}: slashAngle = ${direction.strikeAngle} + 90`, async ({
        page,
      }) => {
        const s = await strikeAt(page, direction.at);
        expect(s.strikes!.slashX).toBeCloseTo(direction.at.x, 3);
        expect(s.strikes!.slashY).toBeCloseTo(direction.at.y, 3);
        expect(
          Math.abs(angleGap(s.strikes!.slashAngle, direction.strikeAngle + 90)),
        ).toBeLessThanOrEqual(ANGLE_TOLERANCE_DEG);
      });
    }
  });

  test('AC-5: the swing sweeps from strike angle - 60 to + 60 over 150 ms and passes the strike angle near +83 ms', async ({
    page,
  }) => {
    const first = await strikeAt(page, { x: 50, y: 0 });
    const frameClock = first.elapsedMs;
    // Near the start the blade is about 60 degrees before the strike angle.
    expectSwingNear(first.strikes!.swingAngle, 0, 0, frameClock);
    expect(angleGap(first.strikes!.swingAngle, 0)).toBeLessThan(0);

    // 5 frames = 83 ms after the strike frame: about the strike angle (the spec's +83 ms).
    await step(page, 5 * FRAME_MS);
    const middle = await look(page);
    expect(middle.strikes!.swingVisible).toBe(true);
    expectSwingNear(middle.strikes!.swingAngle, 0, middle.elapsedMs - frameClock, frameClock);
    // The spec reads this as the strike angle +- 5; the formula itself gives 6.4 at 83 ms and the
    // start inside the strike frame is not pinned, so allow the one-frame ambiguity on top.
    expect(Math.abs(angleGap(middle.strikes!.swingAngle, 0))).toBeLessThanOrEqual(
      ANGLE_TOLERANCE_DEG + 8,
    );

    // 8 frames after the strike frame (133 ms): still sweeping, past the strike angle.
    await step(page, 3 * FRAME_MS);
    const late = await look(page);
    expect(late.strikes!.swingVisible).toBe(true);
    expect(angleGap(late.strikes!.swingAngle, middle.strikes!.swingAngle)).toBeGreaterThan(0);
    expectSwingNear(late.strikes!.swingAngle, 0, late.elapsedMs - frameClock, frameClock);
  });

  test('AC-5: the swing angle never decreases while it shows, and hides by 150 ms + one frame', async ({
    page,
  }) => {
    const first = await strikeAt(page, { x: 50, y: 0 });
    let previous = first.strikes!.swingAngle;
    for (let frame = 0; frame < 12; frame++) {
      await step(page, FRAME_MS);
      const s = await look(page);
      if (!s.strikes!.swingVisible) {
        expect(s.elapsedMs - first.elapsedMs).toBeGreaterThanOrEqual(SWING_MS - FRAME_MS);
        break;
      }
      expect(s.strikes!.swingAngle).toBeGreaterThanOrEqual(previous - 1e-6);
      previous = s.strikes!.swingAngle;
    }
    await step(page, SWING_MS + FRAME_MS);
    expect((await look(page)).strikes!.swingVisible).toBe(false);
  });

  test('AC-5: the slash alpha falls linearly and the slash hides at +250 ms', async ({ page }) => {
    const first = await strikeAt(page, { x: 50, y: 0 });
    const frameClock = first.elapsedMs;
    expect(first.strikes!.slashAlpha).toBeGreaterThan(0.9);
    expect(first.strikes!.slashAlpha).toBeLessThanOrEqual(1);

    let previousAlpha = first.strikes!.slashAlpha;
    for (const frames of [3, 3, 3]) {
      await step(page, frames * FRAME_MS);
      const s = await look(page);
      const since = s.elapsedMs - frameClock;
      expect(s.strikes!.slashVisible).toBe(true);
      expect(s.strikes!.slashAlpha).toBeLessThan(previousAlpha);
      expect(s.strikes!.slashAlpha).toBeLessThanOrEqual(expectedFade(since) + 0.07);
      expect(s.strikes!.slashAlpha).toBeGreaterThanOrEqual(expectedFade(since + frameClock) - 0.07);
      previousAlpha = s.strikes!.slashAlpha;
    }

    // 9 frames in is 150 ms; 18 frames in is 300 ms: gone.
    await step(page, 9 * FRAME_MS);
    expect((await look(page)).strikes!.slashVisible).toBe(false);
  });

  test('AC-5: the swing hides before the slash (150 ms < 250 ms)', async ({ page }) => {
    const first = await strikeAt(page, { x: 50, y: 0 });
    // About 190 ms after the strike frame: the swing is over, the slash still fades.
    await step(page, 11 * FRAME_MS);
    const s = await look(page);
    expect(s.elapsedMs - first.elapsedMs).toBeGreaterThan(SWING_MS + FRAME_MS);
    expect(s.elapsedMs - first.elapsedMs).toBeLessThan(SLASH_MS - FRAME_MS);
    expect(s.strikes!.swingVisible).toBe(false);
    expect(s.strikes!.slashVisible).toBe(true);
  });

  test('AC-5: both freeze while paused and finish after the resume', async ({ page }) => {
    await strikeAt(page, { x: 50, y: 0 });
    await step(page, 3 * FRAME_MS);
    await pauseWithEsc(page);
    const paused = await look(page);
    expect(paused.strikes!.swingVisible).toBe(true);
    expect(paused.strikes!.slashVisible).toBe(true);

    await step(page, 1000);
    const still = await look(page);
    expect(still.elapsedMs).toBe(paused.elapsedMs);
    expect(still.strikes!.swingVisible).toBe(true);
    expect(still.strikes!.slashVisible).toBe(true);
    expect(still.strikes!.swingAngle).toBeCloseTo(paused.strikes!.swingAngle, 6);
    expect(still.strikes!.slashAlpha).toBeCloseTo(paused.strikes!.slashAlpha, 6);

    await resumeWithEsc(page);
    await step(page, 400);
    const after = await look(page);
    expect(after.strikes!.swingVisible).toBe(false);
    expect(after.strikes!.slashVisible).toBe(false);
  });

  test('AC-5: every strike restarts the swing and slash (second strike about 1600 ms later)', async ({
    page,
  }) => {
    await strikeAt(page, { x: 50, y: 0 });
    await step(page, 400);
    expect((await look(page)).strikes!.slashVisible).toBe(false);
    // Bowling Bash knocks its target out of reach: park a fresh brute for the second cast.
    await spawnTough(page, 'brute', { x: 50, y: 0 });
    await rootAll(page);
    const second = await stepUntilKit(page, (state) => state.strikes!.fired >= 2, 140);
    expect(second.strikes!.fired).toBe(2);
    const s = await look(page);
    expect(s.strikes!.swingVisible).toBe(true);
    expect(s.strikes!.slashVisible).toBe(true);
    expect(s.strikes!.slashAlpha).toBeGreaterThan(0.9);
  });

  test('AC-5: both hide when the run ends and after the restart', async ({ page }) => {
    await openSpearRun(page, [['bowlingBash', 1]]);
    await setInvincible(page, false);
    await spawnTough(page, 'walker', { x: 0, y: 0 });
    await step(page, FRAME_MS);
    expect((await look(page)).strikes!.swingVisible).toBe(true);

    // Bowling Bash launches the walker away each cast, so keep a fresh one on the player until death.
    let ended = await look(page);
    for (
      let second = 0;
      second < 80 && ended.scene !== 'GameOver' && ended.gameOver === null;
      second++
    ) {
      await spawnTough(page, 'walker', { x: 0, y: 0 });
      await step(page, 500);
      ended = await look(page);
    }
    await step(page, 100);
    ended = await look(page);
    expect(ended.scene).toBe('GameOver');
    if (ended.strikes !== null) {
      expect(ended.strikes.swingVisible).toBe(false);
      expect(ended.strikes.slashVisible).toBe(false);
    }

    await restartWithEnter(page);
    const restarted = await look(page);
    expect(restarted.strikes!.swingVisible).toBe(false);
    expect(restarted.strikes!.slashVisible).toBe(false);
  });

  test('AC-1: the pools strikeFlashes, strikeSwings and strikeSlashes total 6 each from run start and never grow', async ({
    page,
  }) => {
    await openKit(page, { bashOn: true });
    const totals = (s: LooksState): number[] =>
      ['strikeFlashes', 'strikeSwings', 'strikeSlashes'].map(
        (name) => s.pools.find((pool) => pool.name === name)?.total ?? -1,
      );
    expect(totals(await look(page))).toEqual([6, 6, 6]);

    await spawnTough(page, 'brute', { x: 50, y: 0 });
    await rootAll(page);
    await step(page, 3200);
    const s = await look(page);
    expect(s.strikes!.fired).toBeGreaterThanOrEqual(3);
    expect(totals(s)).toEqual([6, 6, 6]);
  });

  test('AC-1: the new pools exist for a class without Bash too (Wizard)', async ({ page }) => {
    await page.goto('/?test=1&seed=1&class=wizard');
    await page.waitForFunction(() => window.__test?.ready === true);
    const s = await look(page);
    expect(s.pools.find((pool) => pool.name === 'strikeSwings')?.total).toBe(6);
    expect(s.pools.find((pool) => pool.name === 'strikeSlashes')?.total).toBe(6);
  });
});

// ---------------------------------------------------------------------------------------------
// AC-2: fire bonus reads
// ---------------------------------------------------------------------------------------------

async function openWithMagnumBreak(page: Page, mortal = false): Promise<void> {
  await openKit(page, { mortal });
  await takeUpgrade(page, 'magnumBreak');
  await setUpgradePool(page, null);
}

const bonusOfLook = async (page: Page): Promise<TimedBonusLook> => {
  const bonuses = (await look(page)).timedBonuses!;
  const found = bonuses.find((entry) => entry.skill === 'magnumBreak');
  expect(found, 'magnumBreak bonus').toBeDefined();
  return found!;
};

test.describe('AC-2: fire bonus reads', () => {
  test('AC-2: the fire overlay shows while the bonus is on and the player sprite stays untinted', async ({
    page,
  }) => {
    await openWithMagnumBreak(page);
    const idle = await bonusOfLook(page);
    expect(idle.playerTinted).toBe(false);
    expect(idle.overlayVisible).toBe(false);

    await spawnTough(page, 'brute', { x: 60, y: 0 });
    await step(page, FRAME_MS);
    const bonus = await bonusOfLook(page);
    expect(bonus.active).toBe(true);
    expect(bonus.glowVisible).toBe(true);
    expect(bonus.overlayVisible).toBe(true);
    expect(bonus.playerTinted).toBe(false);

    // Still shown well inside the 1000 ms window.
    await step(page, 500);
    const inside = await bonusOfLook(page);
    expect(inside.active).toBe(true);
    expect(inside.overlayVisible).toBe(true);
    expect(inside.playerTinted).toBe(false);
  });

  test('AC-2: on the frame the bonus ends the overlay hides, together with the glow', async ({
    page,
  }) => {
    await openWithMagnumBreak(page);
    await spawnTough(page, 'brute', { x: 60, y: 0 });
    await step(page, FRAME_MS);
    const until = (await bonusOfLook(page)).untilMs;

    const ended = await stepUntilKit(page, (state) => !state.timedBonuses![0]!.active, 120);
    const bonus = (ended as unknown as LooksState).timedBonuses![0]!;
    expect(ended.elapsedMs).toBeGreaterThanOrEqual(until - 1e-6);
    expect(bonus.overlayVisible).toBe(false);
    expect(bonus.playerTinted).toBe(false);
    expect(bonus.glowVisible).toBe(false);
  });

  test('AC-2: the overlay and the bonus clock are frozen while paused', async ({ page }) => {
    await openWithMagnumBreak(page);
    await spawnTough(page, 'brute', { x: 60, y: 0 });
    await step(page, FRAME_MS);
    await pauseWithEsc(page);
    await step(page, 3000);
    const held = await bonusOfLook(page);
    expect(held.active).toBe(true);
    expect(held.overlayVisible).toBe(true);
    expect(held.playerTinted).toBe(false);
    await resumeWithEsc(page);
  });

  test('AC-2: the hurt window keeps the overlay and leaves the sprite untinted (mortal player hit while the bonus is on)', async ({
    page,
  }) => {
    await openWithMagnumBreak(page, true);
    await spawnTough(page, 'brute', { x: 60, y: 0 });
    await spawnTough(page, 'walker', { x: 0, y: 0 });
    await stepUntilKit(page, (state) => state.player!.hp < state.player!.maxHp, 60);
    const hurt = await look(page);
    expect(hurt.player!.invulnerable).toBe(true);
    const bonus = hurt.timedBonuses![0]!;
    expect(bonus.active).toBe(true);
    expect(bonus.overlayVisible).toBe(true);
    expect(bonus.playerTinted).toBe(false);
  });

  test('AC-2: at run end and after a restart the overlay is hidden and the player untinted', async ({
    page,
  }) => {
    await openWithMagnumBreak(page, true);
    await spawnTough(page, 'brute', { x: 60, y: 0 });
    await spawnTough(page, 'walker', { x: 0, y: 0 });
    await step(page, FRAME_MS);
    expect((await bonusOfLook(page)).overlayVisible).toBe(true);

    const ended = await runUntilGameOver(page);
    for (const bonus of ended.timedBonuses ?? []) {
      expect(bonus.playerTinted).toBe(false);
      expect(bonus.overlayVisible).toBe(false);
    }

    await restartWithEnter(page);
    const restarted = await look(page);
    for (const bonus of restarted.timedBonuses ?? []) {
      expect(bonus.playerTinted).toBe(false);
      expect(bonus.overlayVisible).toBe(false);
    }
  });

  test('AC-2: Magnum Break owned but never cast shows no overlay and leaves the player untinted', async ({
    page,
  }) => {
    await openWithMagnumBreak(page);
    await step(page, 3000);
    const idle = await bonusOfLook(page);
    expect(idle.playerTinted).toBe(false);
    expect(idle.overlayVisible).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// AC-3: Provoke reads
// ---------------------------------------------------------------------------------------------

async function openWithProvoke(page: Page, bashOn = false): Promise<void> {
  await openKit(page, { bashOn });
  await takeUpgrade(page, 'provoke');
  await setUpgradePool(page, null);
}

test.describe('AC-3: Provoke reads', () => {
  test('AC-3: the Provoke nova reports look filledRing and keeps its nova-provoke texture key', async ({
    page,
  }) => {
    await openWithProvoke(page);
    const nova = (await look(page)).novas!.find((entry) => entry.skill === 'provoke')!;
    expect(nova.look).toBe(PROVOKE_RING_LOOK);
    expect(nova.textureKey).toBe('nova-provoke');
    expect((await novaOf(page, 'provoke')).textureKey).toBe('nova-provoke');
  });

  test('AC-3: nothing flashes before Provoke fires', async ({ page }) => {
    await openWithProvoke(page);
    expect((await look(page)).feel!.statusFlashing).toBe(0);
  });

  test('AC-3: on the Provoke frame both enemies in range flash red for 200 ms, then stop; the status tint is none', async ({
    page,
  }) => {
    await openWithProvoke(page);
    await spawnTough(page, 'walker', { x: 100, y: 0 });
    await spawnTough(page, 'walker', { x: 0, y: 140 });
    await spawnTough(page, 'walker', { x: 200, y: 0 });
    await rootAll(page);
    await step(page, FRAME_MS);
    const first = await look(page);
    // Only the two walkers inside 150 px are marked and flash.
    expect(first.feel!.statusFlashing).toBe(2);
    expect(first.statuses.list[0]).toContain('vulnerable');
    expect(first.statuses.list[1]).toContain('vulnerable');
    expect(first.statuses.list[2]).not.toContain('vulnerable');

    await step(page, 100);
    expect((await look(page)).feel!.statusFlashing).toBe(2);

    // 250 ms after the Provoke frame: the 200 ms flash is over.
    await step(page, 150);
    const over = await look(page);
    expect(over.elapsedMs - first.elapsedMs).toBeGreaterThanOrEqual(STATUS_FLASH_MS + FRAME_MS);
    expect(over.feel!.statusFlashing).toBe(0);
    expect(over.statuses.list[0]).toContain('vulnerable');
    const tints = over.statuses.looks?.tints;
    if (tints) expect(tints.slice(0, 2)).toEqual([null, null]);
  });

  test('AC-3: the flash ends within one frame of 200 ms of run clock', async ({ page }) => {
    await openWithProvoke(page);
    await spawnTough(page, 'walker', { x: 100, y: 0 });
    await rootAll(page);
    await step(page, FRAME_MS);
    const first = await look(page);
    expect(first.feel!.statusFlashing).toBe(1);
    const over = await stepUntilKit(
      page,
      (state) => (state as unknown as LooksState).feel!.statusFlashing === 0,
      30,
    );
    const lasted = over.elapsedMs - first.elapsedMs;
    expect(lasted).toBeGreaterThanOrEqual(STATUS_FLASH_MS - FRAME_MS);
    expect(lasted).toBeLessThanOrEqual(STATUS_FLASH_MS + 2 * FRAME_MS);
  });

  test('AC-3: the flash is frozen while paused', async ({ page }) => {
    await openWithProvoke(page);
    await spawnTough(page, 'walker', { x: 100, y: 0 });
    await rootAll(page);
    await step(page, FRAME_MS);
    await pauseWithEsc(page);
    await step(page, 2000);
    expect((await look(page)).feel!.statusFlashing).toBe(1);
    await resumeWithEsc(page);
    await step(page, 300);
    expect((await look(page)).feel!.statusFlashing).toBe(0);
  });

  test('AC-3: an enemy outside the radius never flashes', async ({ page }) => {
    await openWithProvoke(page);
    await spawnTough(page, 'walker', { x: 200, y: 0 });
    await rootAll(page);
    await step(page, 1000);
    expect((await look(page)).feel!.statusFlashing).toBe(0);
  });

  test('AC-3: a damage hit on a marked enemy shows the white hit flash, not the red one (damage wins)', async ({
    page,
  }) => {
    await openWithProvoke(page, true);
    await spawnTough(page, 'walker', { x: 50, y: 0 });
    await rootAll(page);
    await step(page, FRAME_MS);
    const s = await look(page);
    // Provoke acts before Bash in the frame: the enemy is marked and then hit.
    expect(s.statuses.list[0]).toContain('vulnerable');
    expect(s.feel!.lastDamageText).toBe('23');
    expect(s.feel!.flashing).toBe(1);
    expect(s.feel!.statusFlashing).toBe(0);
  });
});

// ---------------------------------------------------------------------------------------------
// AC-4: Endure reads
// ---------------------------------------------------------------------------------------------

async function openWithEndure(page: Page): Promise<void> {
  await openKit(page, { mortal: true });
  await takeUpgrade(page, 'endure');
  await setUpgradePool(page, null);
}

const endureOf = async (page: Page): Promise<BuffLook> => {
  const found = (await look(page)).buffs!.find((entry) => entry.skill === 'endure');
  expect(found, 'endure buff').toBeDefined();
  return found!;
};

/** Steps frame by frame until the first contact hit starts Endure; returns that state. */
const untilEndureStarts = async (page: Page): Promise<LooksState> => {
  await stepUntilKit(page, (state) => state.buffs![0]!.active, 200);
  return look(page);
};

/** Expected aura scale `sinceMs` after the activation (midpoint 1, half-range 0.1, period 400). */
const expectedPulse = (sinceMs: number): number =>
  1 + 0.1 * Math.sin((2 * Math.PI * sinceMs) / 400);

test.describe('AC-4: Endure reads', () => {
  test('AC-4: before Endure starts there is no icon and the aura is hidden', async ({ page }) => {
    await openWithEndure(page);
    const idle = await endureOf(page);
    expect(idle.active).toBe(false);
    expect(idle.auraVisible).toBe(false);
    expect(idle.iconVisible).toBe(false);
  });

  test('AC-4: when Endure starts the aura and the shield icon show, the icon bottom 6 px above the sprite top', async ({
    page,
  }) => {
    await openWithEndure(page);
    await spawnTough(page, 'walker', { x: 0, y: 0 });
    const started = await untilEndureStarts(page);
    const buff = started.buffs![0]!;
    expect(buff.auraVisible).toBe(true);
    expect(buff.iconVisible).toBe(true);
    const spriteTop = started.player!.y - PLAYER_SPRITE_HALF_HEIGHT;
    expect(buff.iconBottomY).toBeCloseTo(spriteTop - ICON_GAP_PX, 0);
    expect(buff.iconBottomY).toBeLessThan(started.player!.y);
  });

  test('AC-4: the aura scale pulses 1.0, 1.1, 1.0, 0.9 at +0, +100, +200, +300 ms of the activation', async ({
    page,
  }) => {
    await openWithEndure(page);
    await spawnTough(page, 'walker', { x: 0, y: 0 });
    const started = await untilEndureStarts(page);
    const activation = started.buffs![0]!.untilMs - 2000;

    // Tolerance 0.05 covers one frame of slope (0.026) plus the start-in-callback ambiguity.
    const first = started.buffs![0]!.auraScale;
    expect(first).toBeGreaterThanOrEqual(0.9 - 1e-6);
    expect(first).toBeLessThanOrEqual(1.1 + 1e-6);
    expect(Math.abs(first - expectedPulse(started.elapsedMs - activation))).toBeLessThanOrEqual(
      0.05,
    );

    for (const wanted of [100, 200, 300]) {
      await stepUntilKit(page, (state) => state.elapsedMs - activation >= wanted, 60);
      const reading = await look(page);
      const since = reading.elapsedMs - activation;
      expect(reading.buffs![0]!.active).toBe(true);
      expect(Math.abs(reading.buffs![0]!.auraScale - expectedPulse(since))).toBeLessThanOrEqual(
        0.05,
      );
    }
  });

  test('AC-4: the aura scale stays inside [0.9, 1.1], reaches both ends, and moves, over the whole 2000 ms', async ({
    page,
  }) => {
    await openWithEndure(page);
    await spawnTough(page, 'walker', { x: 0, y: 0 });
    await untilEndureStarts(page);
    const scales = await page.evaluate(() => {
      const api = window.__test!;
      const read = () =>
        api.state() as unknown as { buffs: { active: boolean; auraScale: number }[] };
      const seen: number[] = [];
      for (let frame = 0; frame < 110; frame++) {
        api.step(17);
        const buff = read().buffs[0]!;
        if (buff.active) seen.push(buff.auraScale);
      }
      return seen;
    });
    expect(scales.length).toBeGreaterThan(80);
    expect(Math.min(...scales)).toBeGreaterThanOrEqual(0.9 - 1e-6);
    expect(Math.max(...scales)).toBeLessThanOrEqual(1.1 + 1e-6);
    expect(Math.min(...scales)).toBeLessThan(0.93);
    expect(Math.max(...scales)).toBeGreaterThan(1.07);
  });

  test('AC-4: the aura and the icon hide when Endure ends', async ({ page }) => {
    await openWithEndure(page);
    await spawnTough(page, 'walker', { x: 0, y: 0 });
    const started = await untilEndureStarts(page);
    const until = started.buffs![0]!.untilMs;
    await stepUntilKit(page, (state) => !state.buffs![0]!.active, 200);
    const ended = await look(page);
    expect(ended.elapsedMs).toBeGreaterThanOrEqual(until - 1e-6);
    expect(ended.buffs![0]!.auraVisible).toBe(false);
    expect(ended.buffs![0]!.iconVisible).toBe(false);
  });

  test('AC-4: the aura pulse stays continuous when Endure levels up mid-buff', async ({ page }) => {
    await openWithEndure(page);
    await spawnTough(page, 'walker', { x: 0, y: 0 });
    const started = await untilEndureStarts(page);
    // Read before the level-up: level 1 lasts 2000 ms, so activation = untilMs - 2000.
    const activation = started.buffs![0]!.untilMs - 2000;
    await stepUntilKit(page, (state) => state.elapsedMs - activation >= 150, 60);

    await takeUpgrade(page, 'endure');
    await setUpgradePool(page, null);
    await step(page, 3 * FRAME_MS);
    const after = await look(page);
    const buff = after.buffs![0]!;
    expect(buff.active).toBe(true);
    const since = after.elapsedMs - activation;
    expect(Math.abs(buff.auraScale - expectedPulse(since))).toBeLessThanOrEqual(0.05);
  });

  test('AC-4: the pulse and the icon freeze while paused', async ({ page }) => {
    await openWithEndure(page);
    await spawnTough(page, 'walker', { x: 0, y: 0 });
    await untilEndureStarts(page);
    await step(page, 3 * FRAME_MS);
    await pauseWithEsc(page);
    const paused = await endureOf(page);
    await step(page, 3000);
    const held = await endureOf(page);
    expect(held.auraScale).toBeCloseTo(paused.auraScale, 9);
    expect(held.iconVisible).toBe(true);
    expect(held.auraVisible).toBe(true);
    await resumeWithEsc(page);
  });

  test('AC-4: the icon follows the player', async ({ page }) => {
    await openWithEndure(page);
    await spawnTough(page, 'walker', { x: 0, y: 0 });
    await untilEndureStarts(page);
    await page.evaluate(() =>
      (window.__test as unknown as { setMove(x: number, y: number): void }).setMove(1, 0),
    );
    await step(page, 300);
    const s = await look(page);
    expect(s.player!.x).toBeGreaterThan(10);
    const buff = s.buffs![0]!;
    expect(buff.iconVisible).toBe(true);
    expect(buff.iconBottomY).toBeCloseTo(s.player!.y - PLAYER_SPRITE_HALF_HEIGHT - ICON_GAP_PX, 0);
  });

  test('AC-4: aura and icon hide at run end and after the restart', async ({ page }) => {
    await openWithEndure(page);
    await spawnTough(page, 'walker', { x: 0, y: 0 });
    await untilEndureStarts(page);

    const ended = await runUntilGameOver(page);
    for (const buff of ended.buffs ?? []) {
      expect(buff.auraVisible).toBe(false);
      expect(buff.iconVisible).toBe(false);
    }

    await restartWithEnter(page);
    const restarted = await look(page);
    for (const buff of restarted.buffs ?? []) {
      expect(buff.auraVisible).toBe(false);
      expect(buff.iconVisible).toBe(false);
    }
  });

  test('AC-4: with invincibility on Endure never starts, so no icon shows', async ({ page }) => {
    await openWithEndure(page);
    await setInvincible(page, true);
    await spawnTough(page, 'walker', { x: 0, y: 0 });
    await step(page, 2000);
    const buff = await endureOf(page);
    expect(buff.iconVisible).toBe(false);
    expect(buff.auraVisible).toBe(false);
    expect((await buffOf(page, 'endure')).active).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// Slice 42b2 AC-4: Bash overhead chop; AC-6: blunt Bowling Bash trail
// ---------------------------------------------------------------------------------------------

/** Spec rule: rise above the target centre, linear 40 -> 8 over 100 ms, clamped. */
function expectedChopRise(elapsedMs: number): number {
  const fraction = Math.min(1, Math.max(0, elapsedMs / CHOP_MS));
  return CHOP_START_RISE_PX + (CHOP_END_RISE_PX - CHOP_START_RISE_PX) * fraction;
}

test.describe('AC-4: Bash chop', () => {
  test('AC-4: before any strike the chop sword is hidden', async ({ page }) => {
    await openKit(page, { bashOn: true });
    expect((await look(page)).strikes!.chopVisible).toBe(false);
  });

  test('AC-4: on the strike frame the chop sword is above the target pointing down, there is no swing at the player, and the flash and slash still show', async ({
    page,
  }) => {
    const target = { x: 50, y: 20 };
    const s = await chopStrikeAt(page, target);
    expect(s.strikes!.chopVisible).toBe(true);
    expect(s.strikes!.swingVisible).toBe(false);
    expect(Math.abs(s.strikes!.chopX - target.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(angleGap(s.strikes!.chopAngle, 180))).toBeLessThanOrEqual(0.5);
    const rise = target.y - s.strikes!.chopY;
    expect(rise).toBeGreaterThanOrEqual(CHOP_END_RISE_PX - 0.5);
    expect(rise).toBeLessThanOrEqual(CHOP_START_RISE_PX + 0.5);
    expect(s.strikes!.slashVisible).toBe(true);
    expect(s.strikes!.flashVisible).toBeGreaterThanOrEqual(1);
  });

  test('AC-4: the chop sword falls 40 -> 8 px above the target over 100 ms and is hidden from 100 ms on', async ({
    page,
  }) => {
    const target = { x: 50, y: 20 };
    const first = await chopStrikeAt(page, target);
    const frameClock = first.elapsedMs;
    let sawLanding = false;
    let previousRise = Infinity;
    for (let frame = 0; frame < 10; frame++) {
      const s = await look(page);
      const since = s.elapsedMs - frameClock;
      if (since - FRAME_MS >= CHOP_MS) {
        expect(s.strikes!.chopVisible, `hidden at +${since} ms`).toBe(false);
        sawLanding = true;
        break;
      }
      if (s.strikes!.chopVisible) {
        const rise = target.y - s.strikes!.chopY;
        expect(rise).toBeLessThanOrEqual(expectedChopRise(since) + 0.5);
        expect(rise).toBeGreaterThanOrEqual(expectedChopRise(since + FRAME_MS) - 0.5);
        expect(rise).toBeLessThanOrEqual(previousRise + 1e-6);
        previousRise = rise;
        expect(Math.abs(s.strikes!.chopX - target.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(angleGap(s.strikes!.chopAngle, 180))).toBeLessThanOrEqual(0.5);
      } else {
        expect(since + FRAME_MS, 'hidden no earlier than 100 ms').toBeGreaterThanOrEqual(CHOP_MS);
      }
      await step(page, FRAME_MS);
    }
    expect(sawLanding).toBe(true);
    // After 100 ms the slash still shows (250 ms) while the chop sword is gone.
    const later = await look(page);
    expect(later.strikes!.chopVisible).toBe(false);
  });

  test('AC-4: the chop follows the target position of each strike (target at the left)', async ({
    page,
  }) => {
    const s = await chopStrikeAt(page, { x: -50, y: 0 });
    expect(Math.abs(s.strikes!.chopX + 50)).toBeLessThanOrEqual(1);
    expect(Math.abs(angleGap(s.strikes!.chopAngle, 180))).toBeLessThanOrEqual(0.5);
    expect(s.strikes!.chopY).toBeLessThan(-CHOP_END_RISE_PX + 0.5);
  });

  test('AC-4: Bowling Bash does not chop (swing shows, chop hidden)', async ({ page }) => {
    const s = await strikeAt(page, { x: 50, y: 0 });
    expect(s.strikes!.swingVisible).toBe(true);
    expect(s.strikes!.chopVisible).toBe(false);
  });
});

test.describe('AC-6: blunt launch trail', () => {
  test('AC-6: after a Bowling Bash launch the trail texture is launch-band', async ({ page }) => {
    await strikeAt(page, { x: 50, y: 0 });
    await step(page, FRAME_MS);
    expect((await look(page)).strikes!.launchTrailTexture).toBe('launch-band');
  });
});

// ---------------------------------------------------------------------------------------------
// AC-5: looks only (the rest is the existing suite staying green and npm run bench)
// ---------------------------------------------------------------------------------------------

test.describe('AC-5: looks only', () => {
  test('AC-5: the new visuals change no gameplay number (Bash hits 20 per strike)', async ({
    page,
  }) => {
    await openKit(page, { bashOn: true });
    await spawnTough(page, 'brute', { x: 50, y: 0 });
    await rootAll(page);
    await step(page, 3200);
    const s = await look(page);
    expect(s.strikes!.fired).toBeGreaterThanOrEqual(3);
    expect(s.enemyList[0]!.hp).toBeCloseTo(100000 - 20 * s.strikes!.fired, 6);
  });

  test('AC-5: the Magnum Break tint adds no timing change (the bonus still lasts 1000 ms)', async ({
    page,
  }) => {
    await openWithMagnumBreak(page);
    await spawnTough(page, 'brute', { x: 60, y: 0 });
    await step(page, FRAME_MS);
    const s = await kit(page);
    const bonus = await timedBonusOf(page, 'magnumBreak');
    expect(bonus.untilMs - s.elapsedMs).toBeCloseTo(1000, 3);
  });
});
