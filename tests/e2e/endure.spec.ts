import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { setInvincible, setUpgradePool, step } from './helpers/runHooks';
import { setSkillOn, takeUpgrade, takeUpgradeTimes } from './helpers/loadout';
import { applyStatus } from './helpers/statuses';
import {
  FRAME_MS,
  buffOf,
  kit,
  openKit,
  pauseWithEsc,
  resumeWithEsc,
  spawnTough,
  stepUntilKit,
  type KitState,
} from './helpers/knightKit';

// Slice 17 AC-4: Endure (first buff kind). Common setup: ?test=1&seed=1&class=knight, Bash off,
// spawning off, pickup off, player idle at (0, 0). Cases that need damage run with the player mortal
// (140 HP, window 500 ms) and one walker (contact damage 8) standing on the player.
// Times that start inside the contact callback are read from state() (untilMs), not from elapsedMs:
// overlap callbacks see the clock before the frame's advance (decisions 2026-11-30).

// Knight DEF (slice 42): contact hits are multiplied by 0.75 before Endure's 0.5, so a walker hit
// is 6 and an Endure hit 3.
const KNIGHT_DEF = 0.75;
const WALKER_CONTACT = 8 * KNIGHT_DEF;
const KNIGHT_HP = 140;

/** A mortal Knight with Endure L`level` taken; the walker is spawned by the case. */
async function openWithEndure(page: Page, level = 1): Promise<void> {
  await openKit(page, { mortal: true });
  await takeUpgradeTimes(page, 'endure', level);
  await setUpgradePool(page, null);
}

const hpOf = (state: KitState): number => state.player!.hp;

/** Steps frame by frame until the player's HP drops below `hpBefore`; returns that state. */
const untilHit = (page: Page, hpBefore: number): Promise<KitState> =>
  stepUntilKit(page, (state) => hpOf(state) < hpBefore - 0.0001, 200);

test('AC-4: the first contact hit takes 3 HP and starts Endure (active, untilMs = activation + 2000, aura visible)', async ({
  page,
}) => {
  await openWithEndure(page);
  const idle = await buffOf(page, 'endure');
  expect(idle.active).toBe(false);
  expect(idle.readyAtMs).toBe(0);
  expect(idle.auraVisible).toBe(false);

  await spawnTough(page, 'walker', { x: 0, y: 0 });
  const hit = await untilHit(page, KNIGHT_HP);
  expect(hpOf(hit)).toBeCloseTo(KNIGHT_HP - WALKER_CONTACT / 2, 6);
  const buff = hit.buffs![0]!;
  expect(buff.skill).toBe('endure');
  expect(buff.active).toBe(true);
  expect(buff.auraVisible).toBe(true);
  // The hit landed inside the contact callback: the clock it saw is at most one frame before ours.
  expect(buff.untilMs).toBeGreaterThan(hit.elapsedMs + 2000 - 2 * FRAME_MS);
  expect(buff.untilMs).toBeLessThanOrEqual(hit.elapsedMs + 2000 + 1e-6);
  // Cooldown 12 000 ms from the activation.
  expect(buff.readyAtMs - buff.untilMs).toBeCloseTo(10000, 3);
});

test('AC-4: every hit before untilMs takes 3, the first hit after it takes 6 and does not restart Endure', async ({
  page,
}) => {
  await openWithEndure(page);
  await spawnTough(page, 'walker', { x: 0, y: 0 });
  const first = await untilHit(page, KNIGHT_HP);
  const until = first.buffs![0]!.untilMs;
  const readyAt = first.buffs![0]!.readyAtMs;

  const hits: { at: number; damage: number }[] = [
    { at: first.elapsedMs, damage: WALKER_CONTACT / 2 },
  ];
  let hp = hpOf(first);
  while (hits.length < 6) {
    const next = await untilHit(page, hp);
    hits.push({ at: next.elapsedMs, damage: hp - hpOf(next) });
    hp = hpOf(next);
  }

  // The second hit comes after the 500 ms window and still inside the 2000 ms of Endure.
  expect(hits[1]!.at - hits[0]!.at).toBeGreaterThanOrEqual(480);
  expect(hits[1]!.at).toBeLessThan(until);
  expect(hits[1]!.damage).toBeCloseTo(WALKER_CONTACT / 2, 6);

  // Hits clearly before untilMs take 4, hits clearly after it take 8 (a hit within one frame of the
  // end may fall either way).
  const margin = 2 * FRAME_MS;
  for (const hit of hits) {
    if (hit.at < until - margin)
      expect(hit.damage, `hit at ${hit.at}`).toBeCloseTo(WALKER_CONTACT / 2, 6);
    if (hit.at > until + margin)
      expect(hit.damage, `hit at ${hit.at}`).toBeCloseTo(WALKER_CONTACT, 6);
  }
  expect(hits.some((hit) => hit.at > until + margin)).toBe(true);

  const later = await buffOf(page, 'endure');
  expect(later.active).toBe(false);
  expect(later.auraVisible).toBe(false);
  // Not restarted: same end, same ready time as at the activation.
  expect(later.untilMs).toBe(until);
  expect(later.readyAtMs).toBe(readyAt);
});

test('AC-4: after the cooldown, invincibility blocks Endure; with it off the next hit takes 3 and restarts Endure', async ({
  page,
}) => {
  await openWithEndure(page);
  await spawnTough(page, 'walker', { x: 0, y: 0 });
  const first = await untilHit(page, KNIGHT_HP);
  const readyAt = first.buffs![0]!.readyAtMs;

  // Let the Endure window run out, then take one full-damage hit, then hold invincibility on.
  await stepUntilKit(page, (state) => state.elapsedMs > first.buffs![0]!.untilMs + 100, 200);
  const hpNow = hpOf(await kit(page));
  await setInvincible(page, true);
  // Past the cooldown with the walker still on the player: nothing hits, Endure never starts.
  while ((await kit(page)).elapsedMs < readyAt + 500) await step(page, 1000);
  const guarded = await kit(page);
  expect(guarded.player!.hp).toBeGreaterThanOrEqual(hpNow - WALKER_CONTACT);
  const whileInvincible = await buffOf(page, 'endure');
  expect(whileInvincible.active).toBe(false);
  expect(whileInvincible.readyAtMs).toBe(readyAt);

  await setInvincible(page, false);
  const hpBefore = hpOf(await kit(page));
  const hit = await untilHit(page, hpBefore);
  expect(hpBefore - hpOf(hit)).toBeCloseTo(WALKER_CONTACT / 2, 6);
  const restarted = hit.buffs![0]!;
  expect(restarted.active).toBe(true);
  expect(restarted.untilMs).toBeGreaterThan(first.buffs![0]!.untilMs);
  expect(restarted.readyAtMs).toBeGreaterThan(readyAt);
});

test('AC-4: invincibility on: a contact never starts Endure', async ({ page }) => {
  await openWithEndure(page);
  await setInvincible(page, true);
  await spawnTough(page, 'walker', { x: 0, y: 0 });
  await step(page, 3000);
  const s = await kit(page);
  expect(s.player!.hp).toBe(KNIGHT_HP);
  const buff = await buffOf(page, 'endure');
  expect(buff.active).toBe(false);
  expect(buff.readyAtMs).toBe(0);
});

test('AC-4: a 0-damage contact (walker weakened at strength 1) never starts Endure', async ({
  page,
}) => {
  await openWithEndure(page);
  await spawnTough(page, 'walker', { x: 0, y: 0 });
  expect(await applyStatus(page, 0, 'weakened', { strength: 1, durationMs: 20000 })).toBe(1);
  await step(page, 3000);
  const s = await kit(page);
  expect(s.player!.hp).toBe(KNIGHT_HP);
  const buff = await buffOf(page, 'endure');
  expect(buff.active).toBe(false);
  expect(buff.readyAtMs).toBe(0);
});

test('AC-4: a hit blocked by the invulnerability window never starts Endure (Endure taken right after a hit)', async ({
  page,
}) => {
  await openKit(page, { mortal: true });
  await spawnTough(page, 'walker', { x: 0, y: 0 });
  const hit = await untilHit(page, KNIGHT_HP);
  expect(hpOf(hit)).toBeCloseTo(KNIGHT_HP - WALKER_CONTACT, 6);

  // Endure is taken while the player is still inside the 500 ms window of that hit.
  await takeUpgrade(page, 'endure');
  await setUpgradePool(page, null);
  await step(page, 3 * FRAME_MS);
  const blocked = await kit(page);
  expect(blocked.elapsedMs - hit.elapsedMs).toBeLessThan(400);
  expect(hpOf(blocked)).toBeCloseTo(KNIGHT_HP - WALKER_CONTACT, 6);
  expect((await buffOf(page, 'endure')).active).toBe(false);
  expect((await buffOf(page, 'endure')).readyAtMs).toBe(0);

  // The next hit that lands starts it and takes 3.
  const next = await untilHit(page, hpOf(blocked));
  expect(hpOf(blocked) - hpOf(next)).toBeCloseTo(WALKER_CONTACT / 2, 6);
  expect(next.buffs![0]!.active).toBe(true);
});

test('AC-4: paused time does not run its timers (Esc pause for 5000 ms)', async ({ page }) => {
  await openWithEndure(page);
  await spawnTough(page, 'walker', { x: 0, y: 0 });
  const first = await untilHit(page, KNIGHT_HP);
  const started = first.buffs![0]!;
  const hpBeforePause = hpOf(first);

  await pauseWithEsc(page);
  const pausedAt = (await kit(page)).elapsedMs;
  await step(page, 5000);
  const held = await kit(page);
  expect(held.elapsedMs).toBe(pausedAt);
  expect(held.buffs![0]!.active).toBe(true);
  expect(held.buffs![0]!.untilMs).toBe(started.untilMs);
  expect(held.buffs![0]!.readyAtMs).toBe(started.readyAtMs);
  expect(hpOf(held)).toBe(hpBeforePause);

  await resumeWithEsc(page);
  expect((await buffOf(page, 'endure')).active).toBe(true);
});

test('AC-4: state().buffs is empty until Endure is taken, then one entry per owned buff skill', async ({
  page,
}) => {
  await openKit(page);
  expect((await kit(page)).buffs).toEqual([]);
  await takeUpgrade(page, 'endure');
  const buffs = (await kit(page)).buffs!;
  expect(buffs).toHaveLength(1);
  expect(buffs[0]).toMatchObject({ skill: 'endure', active: false, readyAtMs: 0 });
});

test('AC-4: invulnerabilityMs is 500 at L1 to L4 and 700 at L5, and the longer window spaces hits 700 ms apart', async ({
  page,
}) => {
  await openKit(page, { mortal: true });
  expect((await kit(page)).invulnerabilityMs).toBe(500);
  await takeUpgradeTimes(page, 'endure', 4);
  expect((await kit(page)).invulnerabilityMs).toBe(500);
  await takeUpgrade(page, 'endure');
  await setUpgradePool(page, null);
  const s = await kit(page);
  expect(s.skills.find((skill) => skill.id === 'endure')!.level).toBe(5);
  expect(s.invulnerabilityMs).toBe(700);

  // Two real hits are at least 700 ms apart now (and about that, not 500).
  await spawnTough(page, 'walker', { x: 0, y: 0 });
  const first = await untilHit(page, KNIGHT_HP);
  const second = await untilHit(page, hpOf(first));
  const gap = second.elapsedMs - first.elapsedMs;
  expect(gap).toBeGreaterThanOrEqual(695);
  expect(gap).toBeLessThan(740);
  expect((await kit(page)).invulnerabilityMs).toBe(700);
});

test('AC-4: without Endure the window is 500 ms, and a Wizard stays at 500', async ({ page }) => {
  await openKit(page);
  expect((await kit(page)).invulnerabilityMs).toBe(500);
  await page.goto('/?test=1&seed=1&class=wizard');
  await page.waitForFunction(() => window.__test?.ready === true);
  expect((await kit(page)).invulnerabilityMs).toBe(500);
});

test('Regression (slice 17 review): turning Endure off while it is active keeps the cut and the aura until untilMs; afterwards a hit takes 6 and Endure does not start (disabled)', async ({
  page,
}) => {
  await openWithEndure(page);
  await spawnTough(page, 'walker', { x: 0, y: 0 });
  const first = await untilHit(page, KNIGHT_HP);
  const started = first.buffs![0]!;
  await setSkillOn(page, false, 'endure');

  // After the 500 ms window, still before untilMs: still cut, still active, aura still shown.
  const second = await untilHit(page, hpOf(first));
  expect(second.elapsedMs).toBeLessThan(started.untilMs);
  expect(hpOf(first) - hpOf(second)).toBeCloseTo(WALKER_CONTACT / 2, 6);
  expect(second.buffs![0]!.active).toBe(true);
  expect(second.buffs![0]!.auraVisible).toBe(true);

  // After untilMs: full damage, and the disabled skill does not start again.
  let hp = hpOf(second);
  let late = second;
  while (late.elapsedMs < started.untilMs + 2 * FRAME_MS) {
    late = await untilHit(page, hp);
    hp = hpOf(late);
  }
  const afterEnd = await untilHit(page, hp);
  expect(hp - hpOf(afterEnd)).toBeCloseTo(WALKER_CONTACT, 6);
  expect(afterEnd.buffs![0]!.active).toBe(false);
  expect(afterEnd.buffs![0]!.auraVisible).toBe(false);
  expect(afterEnd.buffs![0]!.untilMs).toBe(started.untilMs);

  // Past the cooldown it would be ready again, but it is disabled: the next hit still takes 6.
  await setInvincible(page, true);
  while ((await kit(page)).elapsedMs < started.readyAtMs + 500) await step(page, 1000);
  await setInvincible(page, false);
  const hpBefore = hpOf(await kit(page));
  const next = await untilHit(page, hpBefore);
  expect(hpBefore - hpOf(next)).toBeCloseTo(WALKER_CONTACT, 6);
  expect(next.buffs![0]!.active).toBe(false);
  expect(next.buffs![0]!.untilMs).toBe(started.untilMs);
});
