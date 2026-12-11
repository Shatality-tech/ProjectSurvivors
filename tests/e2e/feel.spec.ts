import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import {
  collectErrors,
  grantXp,
  open,
  setInvincible,
  setPickup,
  setSkills,
  spawn,
  step,
  type ProgressionState,
} from './helpers/runHooks';
import { setSkillOn, takeUpgrade } from './helpers/loadout';
import { applyStatus } from './helpers/statuses';

// Slice 10 (docs/slices/10-game-feel.md). Assumes state().feel and the 'damageNumbers' pool.

interface FeelState {
  flashing: number;
  damageNumbers: number;
  lastDamageText: string;
  newest: { y: number; alpha: number; fontScale: number } | null;
  shaking: boolean;
}
type FeelFullState = ProgressionState & {
  feel: FeelState | null;
  camera: { centerX: number; centerY: number } | null;
};

const read = (page: Page): Promise<FeelFullState> =>
  page.evaluate(() => window.__test!.state() as unknown as FeelFullState);

interface EnemyEntry {
  type: string;
  hp: number;
}
const readWithEnemies = (page: Page): Promise<FeelFullState & { enemyList: EnemyEntry[] }> =>
  page.evaluate(
    () => window.__test!.state() as unknown as FeelFullState & { enemyList: EnemyEntry[] },
  );

const feelOf = async (page: Page): Promise<FeelState> => {
  const s = await read(page);
  expect(s.feel).not.toBeNull();
  return s.feel!;
};

/** Common setup: seed 1, quiet (invincible, no spawner), no gem pickup, player idle at (0, 0). */
async function setup(page: Page, query = '?test=1&seed=1'): Promise<void> {
  await open(page, query);
  await setPickup(page, false);
}

type WithEnemies = FeelFullState & { enemyList: EnemyEntry[] };

/** One frame (17 ms rounds to one 16.67 ms frame) at a time until `done` holds; returns that state. */
async function stepUntil(
  page: Page,
  done: (s: WithEnemies) => boolean,
  maxFrames = 300,
): Promise<WithEnemies> {
  for (let i = 0; i < maxFrames; i++) {
    await step(page, 17);
    const s = await readWithEnemies(page);
    if (done(s)) return s;
  }
  throw new Error('condition not reached within ' + maxFrames + ' frames');
}

const bruteHp = (s: WithEnemies): number =>
  s.enemyList.find((enemy) => enemy.type === 'brute')?.hp ?? Infinity;
/** The first 10-damage hit on a fresh brute (50 HP). */
const bruteHit = (s: WithEnemies): boolean => bruteHp(s) < 50;
/** A second hit (Sight 8 damage after Bolt 10) takes the brute below 40 HP. */
const bruteHitTwice = (s: WithEnemies): boolean => bruteHp(s) < 40;

/** Spawns one brute at (x, 0), steps frame by frame until a hit lands on it. */
async function hitBruteWithBolt(page: Page, x = 100): Promise<WithEnemies> {
  await spawn(page, 'brute', 1, { x, y: 0 });
  return stepUntil(page, bruteHit);
}

const pressEsc = (page: Page) => page.keyboard.press('Escape');

/** Non-invincible, skills off, a walker spawned on the player; used by the shake cases. */
async function walkerOnPlayer(page: Page): Promise<void> {
  await setInvincible(page, false);
  await setSkills(page, false);
  await spawn(page, 'walker', 1, { x: 0, y: 0 });
}

test.describe('AC-2: enemy hit flash', () => {
  test('AC-2: state().feel exists after ready with nothing flashing', async ({ page }) => {
    await setup(page);
    const feel = await feelOf(page);
    expect(feel.flashing).toBe(0);
    expect(feel.damageNumbers).toBe(0);
    expect(feel.lastDamageText).toBe('');
    expect(feel.newest).toBeNull();
    expect(feel.shaking).toBe(false);
  });

  test('AC-2: a Bolt hit flashes the enemy on the hit frame and the flash is over 100 ms later', async ({
    page,
  }) => {
    await setup(page);
    const hit = await hitBruteWithBolt(page);
    expect(hit.feel!.flashing).toBe(1);
    await step(page, 100);
    expect((await feelOf(page)).flashing).toBe(0);
  });

  test('AC-2: a new hit restarts the 80 ms window (Bolt, then Sight)', async ({ page }) => {
    await setup(page);
    const boltHit = await hitBruteWithBolt(page, 60);
    const boltTime = boltHit.elapsedMs;
    await takeUpgrade(page, 'sight');
    const pulseHit = await stepUntil(page, bruteHitTwice, 60);
    const pulseTime = pulseHit.elapsedMs;
    // Without the restart the Bolt flash would be over by boltTime + 80, so flashing === 1 here proves the Pulse hit restarted it.
    const reading = await stepUntil(page, (s) => s.elapsedMs >= boltTime + 80, 20);
    expect(reading.elapsedMs).toBeLessThan(pulseTime + 80);
    expect(reading.feel!.flashing).toBe(1);
    const after = await stepUntil(page, (s) => s.elapsedMs >= pulseTime + 100, 20);
    expect(after.feel!.flashing).toBe(0);
  });

  test('AC-2: a flashing enemy that dies and is respawned from the pool does not flash', async ({
    page,
  }) => {
    await setup(page);
    await spawn(page, 'walker', 1, { x: 100, y: 0 });
    await stepUntil(page, (s) => s.kills === 1);
    await setSkills(page, false);
    expect(await spawn(page, 'walker', 1, { x: 300, y: 0 })).toBe(1);
    expect((await feelOf(page)).flashing).toBe(0);
  });

  test('AC-2: while paused (Esc) flashing is frozen, after resume the window finishes', async ({
    page,
  }) => {
    await setup(page);
    await hitBruteWithBolt(page);
    await pressEsc(page);
    await step(page, 17);
    const paused = await read(page);
    expect(paused.overlay).toBe('pause');
    expect(paused.feel!.flashing).toBe(1);
    await step(page, 500);
    const stillPaused = await read(page);
    expect(stillPaused.elapsedMs).toBe(paused.elapsedMs);
    expect(stillPaused.feel!.flashing).toBe(1);
    await pressEsc(page);
    await step(page, 100);
    expect((await feelOf(page)).flashing).toBe(0);
  });
});

test.describe('AC-3: damage numbers', () => {
  test('AC-3: the pool has 60 slots, all free at the start', async ({ page }) => {
    await setup(page);
    const pool = (await read(page)).pools.find((p) => p.name === 'damageNumbers');
    expect(pool).toBeDefined();
    expect(pool!.total).toBe(60);
    expect(pool!.active).toBe(0);
  });

  test('AC-3: one Bolt hit shows one "10", released after 600 ms of run clock', async ({
    page,
  }) => {
    await setup(page);
    const hit = await hitBruteWithBolt(page);
    expect(hit.feel!.damageNumbers).toBe(1);
    expect(hit.feel!.lastDamageText).toBe('10');
    expect(hit.feel!.newest).not.toBeNull();
    await step(page, 500);
    expect((await feelOf(page)).damageNumbers).toBe(1);
    await step(page, 150);
    const gone = await feelOf(page);
    expect(gone.damageNumbers).toBe(0);
    expect(gone.newest).toBeNull();
  });

  test('AC-3: the number rises and fades while it lives', async ({ page }) => {
    await setup(page);
    const hit = await hitBruteWithBolt(page);
    const start = hit.feel!.newest!;
    expect(start.alpha).toBe(1);
    await step(page, 450);
    const later = (await feelOf(page)).newest!;
    expect(later.y).toBeLessThan(start.y);
    expect(later.alpha).toBeLessThan(1);
    expect(later.alpha).toBeGreaterThan(0);
  });

  test('AC-3: damage numbers are drawn at 1:1 font scale (regression, code review)', async ({
    page,
  }) => {
    await setup(page);
    const hit = await hitBruteWithBolt(page);
    expect(hit.feel!.newest).not.toBeNull();
    // fontScale = fontSize / fontData.size; anything but 1 draws the bitmap glyphs blurred.
    expect(hit.feel!.newest!.fontScale).toBe(1);
  });

  test('AC-3: Pulse L1 hitting 5 walkers at once shows 5 numbers', async ({ page }) => {
    await setup(page, '?test=1&seed=1&class=knight');
    await setSkillOn(page, false, 'bash');
    await takeUpgrade(page, 'magnumBreak');
    for (const at of [
      { x: 30, y: 0 },
      { x: 0, y: 30 },
      { x: -30, y: 0 },
      { x: 0, y: -30 },
      { x: 25, y: 25 },
    ]) {
      await spawn(page, 'walker', 1, at);
    }
    await step(page, 34);
    const s = await read(page);
    expect(s.feel!.damageNumbers).toBe(5);
    expect(s.feel!.lastDamageText).toBe('12');
  });

  test('AC-3: more than 60 hits in one frame reuse the oldest slots (60 active, pool stays 60)', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await setup(page, '?test=1&seed=1&class=knight');
    await setSkillOn(page, false, 'bash');
    await takeUpgrade(page, 'magnumBreak');
    await setInvincible(page, true);
    for (let i = 0; i < 70; i++) {
      const angle = (i / 70) * Math.PI * 2;
      await spawn(page, 'walker', 1, {
        x: Math.round(Math.cos(angle) * 60),
        y: Math.round(Math.sin(angle) * 60),
      });
    }
    const before = await read(page);
    await step(page, 17);
    const after = await read(page);
    expect(after.kills - before.kills).toBeGreaterThanOrEqual(61);
    expect(after.feel!.damageNumbers).toBe(60);
    expect(after.pools.find((p) => p.name === 'damageNumbers')!.total).toBe(60);
    expect(errors).toEqual([]);
  });

  test('AC-3: while paused numbers do not move or fade; after resume they do', async ({ page }) => {
    await setup(page);
    await hitBruteWithBolt(page);
    await pressEsc(page);
    await step(page, 17);
    const frozenAt = (await feelOf(page)).newest!;
    await step(page, 500);
    expect((await feelOf(page)).newest).toEqual(frozenAt);
    await pressEsc(page);
    await step(page, 400);
    const resumed = (await feelOf(page)).newest!;
    expect(resumed.y).toBeLessThan(frozenAt.y);
    expect(resumed.alpha).toBeLessThan(1);
  });

  test('AC-3: after a restart following GameOver no number is active and the pool is 60', async ({
    page,
  }) => {
    await setup(page);
    await setInvincible(page, false);
    await spawn(page, 'brute', 1, { x: 0, y: 0 });
    let maxActive = 0;
    let s = await read(page);
    for (let i = 0; i < 100 && s.gameOver === null; i++) {
      await step(page, 100);
      s = await read(page);
      maxActive = Math.max(maxActive, s.feel!.damageNumbers);
    }
    expect(s.gameOver).not.toBeNull();
    expect(maxActive).toBeGreaterThan(0);
    await page.keyboard.press('Enter');
    await step(page, 100);
    s = await read(page);
    expect(s.gameOver).toBeNull();
    expect(s.feel!.damageNumbers).toBe(0);
    expect(s.pools.find((p) => p.name === 'damageNumbers')!.total).toBe(60);
  });
});

test.describe('AC-4: screen shake', () => {
  test('AC-4: contact damage shakes the camera for about 200 ms', async ({ page }) => {
    await setup(page);
    await walkerOnPlayer(page);
    const before = await read(page);
    await step(page, 17);
    const hurt = await read(page);
    expect(hurt.player!.hp).toBeLessThan(before.player!.hp);
    expect(hurt.feel!.shaking).toBe(true);
    await step(page, 250);
    expect((await feelOf(page)).shaking).toBe(false);
  });

  test('AC-4: no damage, no shake (invincible player)', async ({ page }) => {
    await setup(page);
    await setSkills(page, false);
    await spawn(page, 'walker', 1, { x: 0, y: 0 });
    await step(page, 100);
    const s = await read(page);
    expect(s.player!.hp).toBe(s.player!.maxHp);
    expect(s.feel!.shaking).toBe(false);
  });

  test('AC-4: the run ending stops the shake', async ({ page }) => {
    await setup(page);
    await setInvincible(page, false);
    await setSkills(page, false);
    await spawn(page, 'brute', 1, { x: 0, y: 0 });
    let s = await read(page);
    for (let i = 0; i < 100 && s.gameOver === null; i++) {
      await step(page, 100);
      s = await read(page);
    }
    expect(s.gameOver).not.toBeNull();
    expect(s.feel!.shaking).toBe(false);
  });

  test('AC-4: the shake moves neither the camera scroll nor the player', async ({ page }) => {
    await setup(page);
    await setInvincible(page, false);
    await setSkills(page, false);
    const before = await read(page);
    await spawn(page, 'walker', 1, { x: 0, y: 0 });
    await step(page, 17);
    const during = await read(page);
    expect(during.feel!.shaking).toBe(true);
    expect(during.camera).toEqual(before.camera);
    expect(during.player!.x).toBe(before.player!.x);
    expect(during.player!.y).toBe(before.player!.y);
  });

  test('AC-4: a level-up right after a hit stops the shake', async ({ page }) => {
    await setup(page);
    await walkerOnPlayer(page);
    await step(page, 17);
    expect((await feelOf(page)).shaking).toBe(true);
    const hit = await read(page);
    await grantXp(page, hit.xpToNext - hit.xp);
    await step(page, 17);
    const s = await read(page);
    expect(s.overlay).toBe('levelUp');
    expect(s.feel!.shaking).toBe(false);
  });

  test('AC-4: an Esc pause right after a hit stops the shake', async ({ page }) => {
    await setup(page);
    await walkerOnPlayer(page);
    await step(page, 17);
    expect((await feelOf(page)).shaking).toBe(true);
    await pressEsc(page);
    await step(page, 17);
    const s = await read(page);
    expect(s.overlay).toBe('pause');
    expect(s.feel!.shaking).toBe(false);
  });
});

// Slice 15 (docs/slices/15-status-looks.md), AC-4: RO hop. Readings are picked by newest.ageMs,
// never by counting steps (projectile-hit numbers start one frame older than tick / nova ones).
interface HopNumber {
  x: number;
  y: number;
  startX: number;
  startY: number;
  ageMs: number;
  alpha: number;
  fontScale: number;
}
const newestOf = async (page: Page): Promise<HopNumber | null> =>
  page.evaluate(() => window.__test!.state().feel!.newest);

/** One frame at a time until the newest number has aged to at least `ageMs`; returns that reading. */
async function stepToAge(page: Page, ageMs: number, maxFrames = 120): Promise<HopNumber> {
  for (let frame = 0; frame < maxFrames; frame++) {
    const newest = await newestOf(page);
    if (newest !== null && newest.ageMs >= ageMs) return newest;
    await step(page, 17);
  }
  throw new Error('no number reached age ' + ageMs);
}

/**
 * A brute poisoned (2 per tick, survives): one number every 500 ms, no other source. With
 * `durationMs` 700 only the tick at 500 ms lands, so exactly one number exists.
 */
async function poisonedBruteQuiet(page: Page, durationMs = 3000): Promise<void> {
  await setup(page);
  await setSkillOn(page, false, 'fireBolt');
  await spawn(page, 'brute', 1, { x: 300, y: 0 });
  await applyStatus(page, 0, 'poison', { damagePerTick: 2, durationMs });
}

test.describe('AC-4: RO hop (slice 15)', () => {
  test('AC-4: at ageMs 300 a poison-tick number is 28 px above and 7 px sideways from its start', async ({
    page,
  }) => {
    await poisonedBruteQuiet(page);
    const at = await stepToAge(page, 292);
    expect(at.ageMs).toBeLessThan(310);
    expect(Math.abs(at.startY - at.y - 28)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(Math.abs(at.x - at.startX) - 7)).toBeLessThanOrEqual(0.5);
  });

  test('AC-4: at ageMs 300 a Bolt-hit number (starts a frame older) is 28 px above and 7 px sideways', async ({
    page,
  }) => {
    await setup(page);
    await spawn(page, 'brute', 1, { x: 100, y: 0 });
    await stepUntil(page, bruteHit);
    const at = await stepToAge(page, 292);
    expect(at.ageMs).toBeLessThan(310);
    expect(Math.abs(at.startY - at.y - 28)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(Math.abs(at.x - at.startX) - 7)).toBeLessThanOrEqual(0.5);
  });

  test('AC-4: the position follows the hop and drift formulas at every frame of its life', async ({
    page,
  }) => {
    await poisonedBruteQuiet(page, 700);
    await stepToAge(page, 1); // the only tick lands at 500 ms: start reading when the number exists
    let readings = 0;
    for (let frame = 0; frame < 60; frame++) {
      const n = await newestOf(page);
      if (n === null) break;
      {
        const p = n.ageMs / 600;
        expect(Math.abs(n.y - (n.startY - 28 * 4 * p * (1 - p)))).toBeLessThanOrEqual(0.05);
        expect(Math.abs(Math.abs(n.x - n.startX) - 14 * p)).toBeLessThanOrEqual(0.05);
        expect(n.fontScale).toBe(1);
        readings++;
      }
      await step(page, 17);
    }
    expect(readings).toBeGreaterThan(20);
  });

  test('AC-4: on its last visible frame the number is at most 3.1 px above its start; it is released at 600 ms', async ({
    page,
  }) => {
    await poisonedBruteQuiet(page, 700);
    await stepToAge(page, 1);
    let last: HopNumber | null = null;
    for (let frame = 0; frame < 60; frame++) {
      const n = await newestOf(page);
      if (n === null) break;
      last = n;
      await step(page, 17);
    }
    expect(last).not.toBeNull();
    expect(last!.ageMs).toBeLessThan(600);
    expect(last!.ageMs).toBeGreaterThan(560);
    expect(last!.startY - last!.y).toBeLessThanOrEqual(3.1);
    expect(last!.startY - last!.y).toBeGreaterThanOrEqual(-0.5);
    expect(await newestOf(page)).toBeNull(); // released: the next reading has no number
  });

  test('AC-4: two numbers in a row drift opposite ways', async ({ page }) => {
    await poisonedBruteQuiet(page);
    const first = await stepToAge(page, 60);
    const firstSide = Math.sign(first.x - first.startX);
    expect(firstSide).not.toBe(0);
    // The next tick (500 ms later) shows a younger newest number than the one just read.
    let second: HopNumber | null = null;
    for (let frame = 0; frame < 60 && second === null; frame++) {
      await step(page, 17);
      const n = await newestOf(page);
      if (n !== null && n.ageMs < first.ageMs) second = n;
    }
    expect(second).not.toBeNull();
    const later = await stepToAge(page, 60);
    expect(Math.sign(later.x - later.startX)).toBe(-firstSide);
  });

  test('AC-4: a single number is released after 600 ms and drawn at font scale 1', async ({
    page,
  }) => {
    await poisonedBruteQuiet(page, 700);
    const early = await stepToAge(page, 100);
    expect(early.fontScale).toBe(1);
    await step(page, 450); // age about 550: still shown
    expect((await feelOf(page)).damageNumbers).toBe(1);
    await step(page, 120); // age about 670: released
    const s = await feelOf(page);
    expect(s.damageNumbers).toBe(0);
    expect(s.newest).toBeNull();
  });
});
