import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { setInvincible, setMove, step } from './helpers/runHooks';
import { openQuiet, spawnEnemy } from './helpers/pickups';
import { applyStatus } from './helpers/statuses';
import { stepFrames } from './helpers/waves';
import { spawnWithHp } from './helpers/bash';
import { openSpearRun } from './helpers/spear';
import { setSkillOn } from './helpers/loadout';
import { BOSSES } from '../../src/data/bosses';

// Slice 16c (docs/slices/16c-break-bar.md) AC-2..AC-5 and the AC-6 determinism check: the boss
// break bar. AC-1 (rules, data) is unit. Looks (layout, colours, "Break!" text, stun stars) are
// manual / QA. Setup: quiet Knight run on neutral stats, stage 1, seed 1, spawning off, the GTB
// spawned by the hook, `setBossSkills` masks its skills. Times are run-clock ms, positions px.

const FRAME_MS = 1000 / 60;
const GTB = 'goldenThiefBug';
const BREAK_MS = 3000;
const RUSH_COOLDOWN_MS = BOSSES[GTB]!.skills.find((skill) => skill.id === 'goldenRush')!.cooldownMs;

interface BreakBarState {
  value: number;
  size: number;
  breaks: number;
  brokenUntilMs: number;
}

interface BossBarHud {
  visible: boolean;
  name: string;
  hpFraction: number;
  breakFraction: number;
}

interface BreakState {
  elapsedMs: number;
  player: { x: number; y: number; hp: number; maxHp: number };
  boss: {
    alive: boolean;
    hp: number;
    x: number;
    y: number;
    state: 'chase' | 'telegraph' | 'act' | 'recover';
    skill: string | null;
    readyAtMs: Record<string, number>;
    breakBar: BreakBarState;
    breakText: boolean;
  };
  telegraphs: { shape: string }[];
  hud: { bossBar: BossBarHud } | null;
}

const read = (page: Page): Promise<BreakState> =>
  page.evaluate(() => window.__test!.state() as unknown as BreakState);

const setBossSkills = (page: Page, ids: string[] | null) =>
  page.evaluate(
    (value) =>
      (window.__test as unknown as { setBossSkills(ids: string[] | null): void }).setBossSkills(
        value,
      ),
    ids,
  );

const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

/** Quiet Knight run, boss skills masked to `skills`, GTB spawned at (x, 0). */
async function openBossRun(
  page: Page,
  options: { skills?: string[]; x?: number; hp?: number; vulnerable?: boolean } = {},
): Promise<void> {
  await openQuiet(page);
  if (options.vulnerable === true) await setInvincible(page, false);
  await setBossSkills(page, options.skills ?? []);
  expect(await spawnEnemy(page, GTB, 1, { x: options.x ?? 200, y: 0 }, options.hp)).toBe(1);
}

/** Freezes the boss `times` times through the hook; returns how many applied each time. */
async function freezeBoss(page: Page, times: number): Promise<number[]> {
  const applied: number[] = [];
  for (let i = 0; i < times; i++) applied.push(await applyStatus(page, 'boss', 'freeze'));
  return applied;
}

/** Breaks the boss (4 freezes of 25 on a fresh bar) and returns the state right after. */
async function breakBoss(page: Page): Promise<BreakState> {
  await freezeBoss(page, 4);
  return read(page);
}

test.describe('AC-2: fill and break', () => {
  test('AC-2: 3 freezes on the boss apply 0 (immune) but fill the bar to 75 of 100, not broken', async ({
    page,
  }) => {
    await openBossRun(page);
    expect(await freezeBoss(page, 3)).toEqual([0, 0, 0]);
    const s = await read(page);
    expect(s.boss.breakBar.value).toBeCloseTo(75, 6);
    expect(s.boss.breakBar.size).toBe(100);
    expect(s.boss.breakBar.breaks).toBe(0);
    expect(s.boss.breakBar.brokenUntilMs).toBeLessThanOrEqual(s.elapsedMs);
  });

  test('AC-2: the 4th freeze breaks the boss until now + 3000: value 0, size 150, breaks 1', async ({
    page,
  }) => {
    await openBossRun(page);
    await freezeBoss(page, 3);
    const before = await read(page);
    expect(await applyStatus(page, 'boss', 'freeze')).toBe(0);
    const s = await read(page);
    expect(s.boss.breakBar.breaks).toBe(1);
    expect(s.boss.breakBar.value).toBe(0);
    expect(s.boss.breakBar.size).toBe(150);
    expect(s.boss.breakBar.brokenUntilMs).toBeCloseTo(before.elapsedMs + BREAK_MS, 6);
  });

  test('AC-2: the boss stands still for 2900 ms of the break and walks toward the player again after 3000 ms', async ({
    page,
  }) => {
    await openBossRun(page);
    const broken = await breakBoss(page);
    const start = { x: broken.boss.x, y: broken.boss.y };
    await step(page, 2900);
    const during = await read(page);
    expect(Math.abs(during.boss.x - start.x)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(during.boss.y - start.y)).toBeLessThanOrEqual(0.5);
    await step(page, BREAK_MS - 2900 + 2 * FRAME_MS + 100);
    const after = await read(page);
    expect(distance(after.boss, after.player)).toBeLessThan(distance(start, after.player) - 1);
  });

  test('AC-2: a fill while broken is ignored (a stun mid-break changes nothing in the bar)', async ({
    page,
  }) => {
    await openBossRun(page);
    await breakBoss(page);
    await step(page, 500);
    await freezeBoss(page, 2);
    const s = await read(page);
    expect(s.boss.breakBar.breaks).toBe(1);
    expect(s.boss.breakBar.value).toBe(0);
    expect(s.boss.breakBar.size).toBe(150);
  });

  test('AC-2: a second break needs the new size 150 and the size grows to 225', async ({
    page,
  }) => {
    await openBossRun(page);
    await breakBoss(page);
    await step(page, BREAK_MS + 100);
    // 6 freezes = 150 exactly
    await freezeBoss(page, 5);
    expect((await read(page)).boss.breakBar.breaks).toBe(1);
    expect((await read(page)).boss.breakBar.value).toBeCloseTo(125, 6);
    await freezeBoss(page, 1);
    const s = await read(page);
    expect(s.boss.breakBar.breaks).toBe(2);
    expect(s.boss.breakBar.size).toBe(225);
  });

  test('AC-2: drain: 5 slows (50 points) read 50 at +2000 ms and 40 at +4500 ms', async ({
    page,
  }) => {
    await openBossRun(page);
    for (let i = 0; i < 5; i++) await applyStatus(page, 'boss', 'slow');
    const filled = await read(page);
    expect(filled.boss.breakBar.value).toBeCloseTo(50, 6);
    await step(page, 2000);
    const first = await read(page);
    const firstDt = first.elapsedMs - filled.elapsedMs;
    expect(firstDt).toBeGreaterThanOrEqual(2000 - 1e-6);
    expect(first.boss.breakBar.value).toBeCloseTo(50 - (4 * (firstDt - 2000)) / 1000, 1);
    await step(page, 2500);
    const second = await read(page);
    const secondDt = second.elapsedMs - filled.elapsedMs;
    expect(second.boss.breakBar.value).toBeCloseTo(50 - (4 * (secondDt - 2000)) / 1000, 1);
    expect(second.boss.breakBar.value).toBeCloseTo(40, 0);
    expect(Math.abs(second.boss.breakBar.value - 40)).toBeLessThanOrEqual(0.1);
  });

  test('AC-2: the bar never drains below 0', async ({ page }) => {
    await openBossRun(page);
    await applyStatus(page, 'boss', 'slow');
    await step(page, 20000);
    expect((await read(page)).boss.breakBar.value).toBe(0);
  });

  test('AC-2: a new boss starts with a fresh bar (value 0, size 100, breaks 0)', async ({
    page,
  }) => {
    await openBossRun(page);
    await breakBoss(page);
    await openBossRun(page);
    const s = await read(page);
    expect(s.boss.breakBar).toMatchObject({ value: 0, size: 100, breaks: 0 });
    expect(s.boss.breakBar.brokenUntilMs).toBeLessThanOrEqual(s.elapsedMs);
  });
});

test.describe('AC-3: cancel and no hits', () => {
  test('AC-3: a break during the rush telegraph cancels it: no band, recover (then chase), skill null, cooldown kept', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openBossRun(page, { skills: ['goldenRush'], x: 525 });
    await step(page, 2800);
    let telegraph = await read(page);
    for (let i = 0; i < 60 && telegraph.boss.state !== 'telegraph'; i++) {
      await stepFrames(page, 1);
      telegraph = await read(page);
    }
    expect(telegraph.boss.state).toBe('telegraph');
    expect(telegraph.telegraphs.length).toBeGreaterThan(0);

    const broken = await breakBoss(page);
    const breakTime = telegraph.elapsedMs;
    expect(broken.boss.breakBar.breaks).toBe(1);
    expect(broken.boss.readyAtMs['goldenRush']!).toBeCloseTo(breakTime + RUSH_COOLDOWN_MS, 3);

    await stepFrames(page, 1);
    const next = await read(page);
    expect(next.telegraphs).toHaveLength(0);
    expect(['recover', 'chase']).toContain(next.boss.state);
    expect(next.boss.skill).toBeNull();
    const standStill = { x: next.boss.x, y: next.boss.y };

    // During the whole break: never telegraph or act, never moves.
    for (let elapsed = 0; elapsed < 2800; elapsed += 200) {
      await step(page, 200);
      const s = await read(page);
      expect(['telegraph', 'act']).not.toContain(s.boss.state);
      expect(s.telegraphs).toHaveLength(0);
      expect(distance(s.boss, standStill)).toBeLessThanOrEqual(0.5);
    }
    const end = await read(page);
    expect(end.boss.readyAtMs['goldenRush']!).toBeGreaterThanOrEqual(
      end.boss.breakBar.brokenUntilMs,
    );
  });

  test('AC-3: a broken boss in contact with a vulnerable player deals no damage for the 3000 ms of the break, and hurts again after it', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openBossRun(page, { x: 20, vulnerable: true });
    const broken = await breakBoss(page);
    const maxHp = broken.player.maxHp;
    expect(broken.player.hp).toBe(maxHp);
    for (let elapsed = 0; elapsed < 2900; elapsed += 100) {
      await step(page, 100);
      expect((await read(page)).player.hp).toBe(maxHp);
    }
    // Control: after the break the same contact hurts (so the check above could have failed).
    await step(page, 100 + 3 * FRAME_MS);
    await step(page, 1500);
    expect((await read(page)).player.hp).toBeLessThan(maxHp);
  });

  test('AC-3: a player walking into a broken boss is not hurt during the break', async ({
    page,
  }) => {
    await openBossRun(page, { x: 60, vulnerable: true });
    const broken = await breakBoss(page);
    await setMove(page, 1, 0);
    await step(page, 1500);
    await setMove(page, 0, 0);
    expect((await read(page)).player.hp).toBe(broken.player.maxHp);
  });
});

/** Opens a Knight run with exactly one hitting skill (or none for the burn case) and a roomy GTB. */
async function openDamageRun(page: Page, source: 'bash' | 'pierce' | 'burn'): Promise<void> {
  if (source === 'pierce') await openSpearRun(page, [['pierce', 1]]);
  else await openSpearRun(page, [], { bashOn: source === 'bash' });
  await setBossSkills(page, []);
  expect(await spawnWithHp(page, GTB, 1, { x: 40, y: 0 }, 1_000_000)).toBe(1);
  if (source === 'burn') {
    expect(await applyStatus(page, 'boss', 'burn', { durationMs: 30000, damagePerTick: 10 })).toBe(
      1,
    );
  }
}

/** Steps frame by frame until the boss HP drops; returns the HP lost in that frame. */
async function nextHpLoss(page: Page): Promise<number> {
  const before = (await read(page)).boss.hp;
  for (let i = 0; i < 900; i++) {
    await stepFrames(page, 1);
    const after = (await read(page)).boss.hp;
    if (after < before) return before - after;
  }
  throw new Error('the boss never lost HP');
}

for (const [source, factor] of [
  ['bash', 1.3],
  ['pierce', 2.6],
  ['burn', 1.3],
] as const) {
  test(`AC-4: a ${source} ${source === 'burn' ? 'tick' : 'hit'} takes ${factor}x its unbroken HP loss from a broken boss, and normal damage after the break`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openDamageRun(page, source);
    const unbroken = await nextHpLoss(page);
    expect(unbroken).toBeGreaterThan(0);

    await openDamageRun(page, source);
    const broken = await breakBoss(page);
    const brokenLoss = await nextHpLoss(page);
    expect(brokenLoss / unbroken).toBeCloseTo(factor, 5);

    // Wait out the break, then the same hit deals its normal damage.
    const until = broken.boss.breakBar.brokenUntilMs;
    const now = (await read(page)).elapsedMs;
    await step(page, Math.max(0, until - now) + 2 * FRAME_MS);
    const afterLoss = await nextHpLoss(page);
    expect(afterLoss / unbroken).toBeCloseTo(1, 5);
  });
}

test.describe('AC-5: boss HUD bar state', () => {
  test('AC-5: the boss bar is hidden before the boss spawns', async ({ page }) => {
    await openQuiet(page);
    await step(page, 100);
    const hud = (await read(page)).hud;
    expect(hud!.bossBar.visible).toBe(false);
  });

  test('AC-5: with the GTB alive it shows its name, full HP fraction and an empty break bar', async ({
    page,
  }) => {
    await openBossRun(page);
    await stepFrames(page, 1);
    const bar = (await read(page)).hud!.bossBar;
    expect(bar.visible).toBe(true);
    expect(bar.name).toBe('Golden Thief Bug');
    expect(bar.hpFraction).toBeCloseTo(1, 6);
    expect(bar.breakFraction).toBeCloseTo(0, 6);
  });

  test('AC-5: breakFraction is value / size while filling and about 1 at the break start', async ({
    page,
  }) => {
    await openBossRun(page);
    await freezeBoss(page, 2);
    await stepFrames(page, 1);
    const filling = await read(page);
    expect(filling.hud!.bossBar.breakFraction).toBeCloseTo(
      filling.boss.breakBar.value / filling.boss.breakBar.size,
      6,
    );
    await freezeBoss(page, 2);
    await stepFrames(page, 1);
    const broken = (await read(page)).hud!.bossBar;
    expect(broken.breakFraction).toBeGreaterThan(0.98);
    expect(broken.breakFraction).toBeLessThanOrEqual(1);
    await step(page, 1500);
    expect((await read(page)).hud!.bossBar.breakFraction).toBeCloseTo(0.5, 1);
  });

  test('AC-5: hpFraction follows hp / maxHp as the boss is hurt', async ({ page }) => {
    await openSpearRun(page, [], { bashOn: true });
    await setBossSkills(page, []);
    expect(await spawnWithHp(page, GTB, 1, { x: 40, y: 0 })).toBe(1);
    const full = (await read(page)).boss.hp;
    await nextHpLoss(page);
    await stepFrames(page, 1);
    const s = await read(page);
    expect(s.boss.hp).toBeLessThan(full);
    expect(s.hud!.bossBar.hpFraction).toBeCloseTo(s.boss.hp / full, 6);
  });

  test('AC-5: the bar is hidden again after the boss dies', async ({ page }) => {
    test.setTimeout(120_000);
    await openSpearRun(page, []); // Bash off: the boss survives until it is switched on
    await setBossSkills(page, []);
    expect(await spawnWithHp(page, GTB, 1, { x: 40, y: 0 }, 1)).toBe(1);
    await stepFrames(page, 1);
    expect((await read(page)).hud!.bossBar.visible).toBe(true);
    await setSkillOn(page, true, 'bash');
    for (let i = 0; i < 60 && (await read(page)).boss.alive; i++) await step(page, 100);
    expect((await read(page)).boss.alive).toBe(false);
    await step(page, 200);
    expect((await read(page)).hud!.bossBar.visible).toBe(false);
  });
});

test('AC-5: Break! text shows for 1000 ms after a break (QA regression)', async ({ page }) => {
  await openBossRun(page);
  await stepFrames(page, 1);
  expect((await read(page)).boss.breakText).toBe(false);
  await freezeBoss(page, 4);
  await step(page, 300);
  expect((await read(page)).boss.breakText).toBe(true);
  await step(page, 600);
  expect((await read(page)).boss.breakText).toBe(true);
  await step(page, 200);
  expect((await read(page)).boss.breakText).toBe(false);
});

test('AC-5: a new boss starts with an empty drawn break bar (review regression)', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openSpearRun(page, []); // Bash off until the first boss should die
  await setBossSkills(page, []);
  expect(await spawnWithHp(page, GTB, 1, { x: 40, y: 0 }, 1)).toBe(1);
  for (let i = 0; i < 3; i++) await applyStatus(page, 'boss', 'slow');
  await stepFrames(page, 1);
  expect((await read(page)).hud!.bossBar.breakFraction).toBeCloseTo(0.3, 2);
  await setSkillOn(page, true, 'bash');
  for (let i = 0; i < 60 && (await read(page)).boss.alive; i++) await step(page, 100);
  expect((await read(page)).boss.alive).toBe(false);
  await step(page, 200);
  await setSkillOn(page, false, 'bash');
  expect(await spawnWithHp(page, GTB, 1, { x: 400, y: 0 }, 100000)).toBe(1);
  await stepFrames(page, 1);
  const bar = (await read(page)).hud!.bossBar;
  expect(bar.visible).toBe(true);
  expect(bar.breakFraction).toBe(0);
});

test.describe('AC-6: determinism', () => {
  test('AC-6: the same seed and hook calls give an identical state() with break bar fields', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const script = async (p: Page): Promise<BreakState> => {
      await openBossRun(p);
      for (let i = 0; i < 3; i++) await applyStatus(p, 'boss', 'slow');
      await step(p, 1000);
      await freezeBoss(p, 4);
      await step(p, 1200);
      await applyStatus(p, 'boss', 'slow');
      await step(p, 3000);
      return read(p);
    };
    const first = await script(page);
    const second = await script(page); // each run re-opens the game: a fresh run on the same page
    expect(first.boss.breakBar.breaks).toBe(1);
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
  });
});
