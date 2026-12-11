import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { open, setInvincible, setMove, setPickup, setSkills } from './helpers/runHooks';
import { setSpawning, setStage, stepFrames } from './helpers/waves';
import { spawnEnemy } from './helpers/pickups';

// Slice 15d (docs/slices/15d-fused-spawns-phase-close.md): a spawn due at the alive cap fuses into
// the farthest same-kind regular enemy. AC-6 is manual (bench, soak, balance). Stage 1 walker is
// the `tarou` (cap 20, walkers only, at stage time 0:00-0:30).

const WALKER = 'tarou';
const WALKER_HP = 10;
const HP_PER_FUSE = 0.5; // each fuse adds half the base HP (owner amendment)
const WALKER_XP = 1; // stage 1 gemXpScale is 1
const CAP = 20;
const RECYCLE_RADIUS = 900;
const LONG_RUN_FRAMES = 9000; // 2:30 (elite at 2:00)
const DETERMINISM_FRAMES = 5400; // 1:30

interface FusionEnemy {
  type: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  fuses: number;
  scale: number;
}

interface FusionState {
  kills: number;
  player: { x: number; y: number } | null;
  enemies: { active: number } | null;
  enemyList: FusionEnemy[];
  gems: { active: number; total: number; xpTotal: number } | null;
  fusions: { total: number; alive: number; maxFuses: number };
  elite: { spawned: boolean; alive: boolean; maxHp: number; radius: number };
}

const read = (page: Page): Promise<FusionState> =>
  page.evaluate(() => window.__test!.state() as unknown as FusionState);

const distanceToPlayer = (s: FusionState, e: FusionEnemy): number =>
  Math.hypot(e.x - s.player!.x, e.y - s.player!.y);

/** Quiet Knight run: skills and gem pickup off, spawning off, invincible, idle at (0, 0). */
async function openQuiet(page: Page): Promise<void> {
  await open(page, '?test=1&seed=1&class=knight', true);
  await setSkills(page, false);
  await setPickup(page, false);
  await setSpawning(page, false);
  await setInvincible(page, true);
  await setMove(page, 0, 0);
}

/**
 * Fills the stage 1 cap with walkers at distinct distances from the player, nearest first:
 * x = near, near + gap, ... (index order in the list may differ from spawn order).
 */
async function fillCap(page: Page, near = 300, gap = 25): Promise<void> {
  for (let i = 0; i < CAP; i++) {
    expect(await spawnEnemy(page, WALKER, 1, { x: near + gap * i, y: 0 })).toBe(1);
  }
  expect((await read(page)).enemies!.active).toBe(CAP);
}

/**
 * Turns spawning on and steps frame by frame (bounded) until `fusions.total` reaches `target`.
 * Returns the snapshot of the frame just before the last change, and the one after.
 */
async function stepToFusion(page: Page, target: number) {
  await setSpawning(page, true);
  let before = await read(page);
  for (let i = 0; i < 400; i++) {
    await stepFrames(page, 1);
    const after = await read(page);
    if (after.fusions.total >= target) return { before, after };
    before = after;
  }
  throw new Error('no fusion within 400 frames');
}

/** Index of the farthest enemy from the player (ties: lowest index). */
function farthestIndex(s: FusionState): number {
  let best = -1;
  let bestDistance = -1;
  s.enemyList.forEach((enemy, index) => {
    const d = distanceToPlayer(s, enemy);
    if (d > bestDistance) {
      bestDistance = d;
      best = index;
    }
  });
  return best;
}

/** Steps `frames` of a seeded, quiet, spawning-on run on a fresh page load. */
async function runQuietSpawning(page: Page, frames: number): Promise<FusionState> {
  await openQuiet(page);
  await setSpawning(page, true);
  for (let done = 0; done < frames; done += 600) await stepFrames(page, 600);
  return read(page);
}

test.describe('AC-1: fuse at the cap', () => {
  test('AC-1: a due spawn at the cap keeps 20 enemies and fuses the farthest walker once', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    await fillCap(page);
    const initial = await read(page);
    expect(initial.fusions).toEqual({ total: 0, alive: 0, maxFuses: 0 });
    expect(initial.enemyList.every((e) => e.fuses === 0 && e.scale === 1)).toBe(true);

    const { before, after } = await stepToFusion(page, 1);
    const target = farthestIndex(before);
    const expected = before.enemyList[target]!;

    expect(after.enemies!.active).toBe(CAP);
    expect(after.fusions).toEqual({ total: 1, alive: 1, maxFuses: 1 });
    const fused = after.enemyList[target]!;
    expect(fused.fuses).toBe(1);
    expect(fused.hp).toBe(expected.hp + WALKER_HP * HP_PER_FUSE);
    expect(fused.maxHp).toBe(expected.maxHp + WALKER_HP * HP_PER_FUSE);
    expect(fused.scale).toBeCloseTo(1.08, 5);
    // Nobody else fused.
    expect(after.enemyList.filter((_, index) => index !== target).every((e) => e.fuses === 0)).toBe(
      true,
    );
  });

  test('AC-1: a second due spawn fuses again (the same walker is still the farthest): 2 fuses, x1.16', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    await fillCap(page);
    const { before, after } = await stepToFusion(page, 2);
    expect(after.enemies!.active).toBe(CAP);
    const fusedEntries = after.enemyList.filter((e) => e.fuses > 0);
    expect(after.fusions.total).toBe(2);
    expect(fusedEntries.reduce((sum, e) => sum + e.fuses, 0)).toBe(2);
    for (const entry of fusedEntries) {
      expect(entry.maxHp).toBe(WALKER_HP * (1 + HP_PER_FUSE * entry.fuses));
      expect(entry.scale).toBeCloseTo(1 + 0.08 * entry.fuses, 5);
    }
    expect(before.fusions.total).toBe(1);
  });
});

test.describe('AC-2: limit and drop', () => {
  test('AC-2: after a seeded 2:30 Knight run, no enemy has more than 4 fuses; AC-5: the elite (2:00) never fuses', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const s = await runQuietSpawning(page, LONG_RUN_FRAMES);
    expect(s.fusions.total).toBeGreaterThan(0);
    expect(s.fusions.maxFuses).toBeLessThanOrEqual(4);
    expect(s.enemyList.length).toBeGreaterThan(0);
    for (const enemy of s.enemyList) {
      expect(enemy.fuses).toBeLessThanOrEqual(4);
      expect(enemy.scale).toBeLessThanOrEqual(1.32 + 1e-6);
    }
    expect(s.fusions.alive).toBe(s.enemyList.filter((e) => e.fuses > 0).length);
    // AC-5: the elite spawned, kept its own HP and size, and is not in the regular list.
    expect(s.elite).toMatchObject({ spawned: true, maxHp: 400 });
    expect(s.elite.radius).toBeCloseTo(33, 5);
    expect(s.enemyList.every((e) => e.maxHp !== 400)).toBe(true);
  });

  test('AC-2: with every walker at 4 fuses the due spawn is dropped (enemies and total stay)', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    // Stage 1 at 0:00-0:30 spawns walkers only, so only the 2 walkers can be fuse targets.
    // The other 18 slots hold swarmer and brute roster ids to keep the cap at 20.
    expect(await spawnEnemy(page, WALKER, 1, { x: 700, y: 0 })).toBe(1);
    expect(await spawnEnemy(page, WALKER, 1, { x: 0, y: 700 })).toBe(1);
    for (let i = 0; i < 9; i++) {
      expect(await spawnEnemy(page, 'thiefBug', 1, { x: 300 + 20 * i, y: 100 })).toBe(1);
      expect(await spawnEnemy(page, 'thiefBugMale', 1, { x: -300 - 20 * i, y: -100 })).toBe(1);
    }
    expect((await read(page)).enemies!.active).toBe(CAP);

    await setSpawning(page, true);
    let s = await read(page);
    // 2 walkers x 4 fuses = 8 fuses at about one per second; stay under 25 s of stage time.
    for (let i = 0; i < 25 && s.fusions.total < 8; i++) {
      await stepFrames(page, 60);
      s = await read(page);
    }
    expect(s.fusions.total).toBe(8);
    expect(s.enemyList.filter((e) => e.type === WALKER).map((e) => e.fuses)).toEqual([4, 4]);

    await stepFrames(page, 200); // about 3 more due spawns, all dropped
    s = await read(page);
    expect(s.fusions.total).toBe(8);
    expect(s.fusions.maxFuses).toBe(4);
    expect(s.enemies!.active).toBe(CAP);
    expect(s.enemyList.filter((e) => e.type === WALKER).map((e) => e.fuses)).toEqual([4, 4]);
  });
});

test.describe('AC-3: determinism', () => {
  test('AC-3: two fresh 1:30 loads of seed 1 fuse the same amount (> 0) and end with equal enemy lists', async ({
    browser,
  }) => {
    test.setTimeout(300_000);
    const first = await (await browser.newContext()).newPage();
    const second = await (await browser.newContext()).newPage();
    const a = await runQuietSpawning(first, DETERMINISM_FRAMES);
    const b = await runQuietSpawning(second, DETERMINISM_FRAMES);
    expect(a.fusions.total).toBeGreaterThan(0);
    expect(b.fusions.total).toBe(a.fusions.total);
    expect(b.fusions).toEqual(a.fusions);
    expect(b.enemyList).toEqual(a.enemyList);
  });
});

test.describe('AC-4: kill reward and recycle', () => {
  test('AC-4: a walker with 2 fuses drops one gem worth 3x the walker XP and counts one kill', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    // 19 walkers ahead on +x and one far on -x: the far one is the farthest, so it takes the fuses.
    for (let i = 0; i < CAP - 1; i++) {
      expect(await spawnEnemy(page, WALKER, 1, { x: 300 + 25 * i, y: 0 })).toBe(1);
    }
    expect(await spawnEnemy(page, WALKER, 1, { x: -800, y: 0 })).toBe(1);
    await stepToFusion(page, 2);
    await setSpawning(page, false);
    let s = await read(page);
    const fusedBefore = s.enemyList.filter((e) => e.fuses === 2);
    expect(fusedBefore).toHaveLength(1);
    const target = fusedBefore[0]!;
    const killsBefore = s.kills;
    const xpBefore = s.gems!.xpTotal;
    const alivePlain = s.enemyList.filter((e) => e.fuses === 0).length;

    // Walk toward it (160 px/s beats the 70 px/s chasers) with skills on until it is gone.
    await setSkills(page, true);
    for (let i = 0; i < 300 && s.enemyList.some((e) => e.fuses === 2); i++) {
      const fused = s.enemyList.find((e) => e.fuses === 2)!;
      const dx = fused.x - s.player!.x;
      const dy = fused.y - s.player!.y;
      const distance = Math.hypot(dx, dy) || 1;
      await setMove(page, dx / distance, dy / distance);
      await stepFrames(page, 6);
      s = await read(page);
    }
    await setMove(page, 0, 0);
    expect(s.enemyList.some((e) => e.fuses === 2)).toBe(false);
    expect(target.maxHp).toBe(WALKER_HP * (1 + HP_PER_FUSE * 2));

    // Other walkers may have died on the way; each is a plain kill worth one walker's XP.
    const killed = s.kills - killsBefore;
    expect(killed).toBeGreaterThanOrEqual(1);
    expect(killed - 1).toBeLessThanOrEqual(alivePlain);
    expect(s.gems!.xpTotal - xpBefore).toBe(3 * WALKER_XP + (killed - 1) * WALKER_XP);
  });

  test('AC-4: a fused walker moved beyond 900 px is recycled at its fused full HP, keeping fuses and scale', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    for (let i = 0; i < CAP - 1; i++) {
      expect(await spawnEnemy(page, WALKER, 1, { x: 300 + 25 * i, y: 0 })).toBe(1);
    }
    expect(await spawnEnemy(page, WALKER, 1, { x: -800, y: 0 })).toBe(1);
    await stepToFusion(page, 1);
    await setSpawning(page, false);

    // Walk away on +x (160 px/s) until the fused walker is beyond 900 px and gets recycled
    // onto the 600 px ring: its distance to the player drops by a few hundred px in one sample.
    let s = await read(page);
    let fused = s.enemyList.find((e) => e.fuses === 1)!;
    let previousDistance = distanceToPlayer(s, fused);
    let recycled = false;
    for (let i = 0; i < 200 && !recycled; i++) {
      await setMove(page, 1, 0);
      await stepFrames(page, 6);
      s = await read(page);
      fused = s.enemyList.find((e) => e.fuses === 1)!;
      const distance = distanceToPlayer(s, fused);
      recycled = previousDistance > RECYCLE_RADIUS - 100 && distance < previousDistance - 200;
      previousDistance = distance;
    }
    await setMove(page, 0, 0);
    expect(recycled).toBe(true);
    expect(fused.fuses).toBe(1);
    expect(fused.hp).toBe(WALKER_HP * (1 + HP_PER_FUSE));
    expect(fused.maxHp).toBe(WALKER_HP * (1 + HP_PER_FUSE));
    expect(fused.scale).toBeCloseTo(1.08, 5);
    expect(s.fusions.total).toBe(1);
  });
});

test.describe('AC-5: who never fuses', () => {
  test('AC-5: with spawning off at the cap, no fuse happens', async ({ page }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    await fillCap(page, 300, 10);
    await stepFrames(page, 600); // 10 s, would be ~10 due spawns
    const s = await read(page);
    expect(s.fusions).toEqual({ total: 0, alive: 0, maxFuses: 0 });
    expect(s.enemyList.every((e) => e.fuses === 0 && e.scale === 1)).toBe(true);
  });

  test('AC-5: a pool slot that dies and respawns starts with 0 fuses and scale 1', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    await fillCap(page);
    await stepToFusion(page, 1);
    await setSpawning(page, false);
    expect((await read(page)).fusions.alive).toBe(1);

    await setStage(page, 1); // empties the field (pool slots released)
    expect((await read(page)).enemies!.active).toBe(0);
    expect(await spawnEnemy(page, WALKER, CAP)).toBe(CAP);
    const s = await read(page);
    expect(s.enemyList).toHaveLength(CAP);
    for (const enemy of s.enemyList) {
      expect(enemy).toMatchObject({ fuses: 0, scale: 1, hp: WALKER_HP, maxHp: WALKER_HP });
    }
    expect(s.fusions.alive).toBe(0);
    expect(s.fusions.maxFuses).toBe(0);
  });
});
