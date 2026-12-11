import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { setInvincible, setMove, setSkills, step } from './helpers/runHooks';
import { openQuiet, spawnEnemy, wound } from './helpers/pickups';
import { setStage, stepFrames } from './helpers/waves';
import { rootAll } from './helpers/bash';
import {
  FRAME_MS,
  applyPlayerStatus,
  readPlayerState,
  stepToElapsed,
  type PlayerStatusesState,
} from './helpers/playerStatuses';

// Slice 16b (docs/slices/16b-player-statuses-fire-wall.md) AC-2, AC-3, AC-4 and the AC-6
// determinism check: player statuses through the hook `__test.applyPlayerStatus`.
// Setup: quiet Knight run on neutral stats (openQuiet: skills off, pickup off, spawning off,
// invincible, idle at the origin), seed 1. Frame = 1000/60 ms; all times are run-clock ms.
// Icons, the burn tint and looks are manual / QA.

/** Distance walked east over `frames` frames from the current position. */
async function walkEast(page: Page, frames: number): Promise<number> {
  const before = (await readPlayerState(page)).player.x;
  await setMove(page, 1, 0);
  await stepFrames(page, frames);
  await setMove(page, 0, 0);
  return (await readPlayerState(page)).player.x - before;
}

test.describe('AC-2: hook and state', () => {
  test('AC-2: applyPlayerStatus returns applied; state().player.statuses lists only the active ones in the fixed order slow, stun, burn, curse', async ({
    page,
  }) => {
    await openQuiet(page);
    expect((await readPlayerState(page)).player.statuses).toEqual([]);
    expect(await applyPlayerStatus(page, 'curse')).toBe('applied');
    expect(await applyPlayerStatus(page, 'burn')).toBe('applied');
    expect(await applyPlayerStatus(page, 'stun')).toBe('applied');
    expect(await applyPlayerStatus(page, 'slow')).toBe('applied');
    const s = await readPlayerState(page);
    expect(s.player.statuses.map((entry) => entry.id)).toEqual(['slow', 'stun', 'burn', 'curse']);
    const byId = Object.fromEntries(s.player.statuses.map((entry) => [entry.id, entry]));
    // Hook defaults: slow 2000 ms / 0.4, stun 500 ms, burn 3000 ms / 4, curse 4000 ms / 0.3.
    expect(byId.slow!.endMs - s.elapsedMs).toBeCloseTo(2000, 6);
    expect(byId.slow!.strength).toBeCloseTo(0.4, 9);
    expect(byId.stun!.endMs - s.elapsedMs).toBeCloseTo(500, 6);
    expect(byId.burn!.endMs - s.elapsedMs).toBeCloseTo(3000, 6);
    expect(byId.burn!.strength).toBeCloseTo(4, 9);
    expect(byId.curse!.endMs - s.elapsedMs).toBeCloseTo(4000, 6);
    expect(byId.curse!.strength).toBeCloseTo(0.3, 9);
  });

  test('AC-2: an expired status leaves the list; the others stay', async ({ page }) => {
    await openQuiet(page);
    await applyPlayerStatus(page, 'slow', 500, 0.4);
    await applyPlayerStatus(page, 'curse', 4000, 0.3);
    await step(page, 700);
    expect((await readPlayerState(page)).player.statuses.map((entry) => entry.id)).toEqual([
      'curse',
    ]);
  });

  test('AC-2: a reapply ends at the later end time with the larger strength; a smaller one changes nothing', async ({
    page,
  }) => {
    await openQuiet(page);
    await applyPlayerStatus(page, 'slow', 3000, 0.5);
    const first = (await readPlayerState(page)).player.statuses[0]!;
    await step(page, 500);
    await applyPlayerStatus(page, 'slow', 1000, 0.2);
    const kept = (await readPlayerState(page)).player.statuses[0]!;
    expect(kept.endMs).toBeCloseTo(first.endMs, 6);
    expect(kept.strength).toBeCloseTo(0.5, 9);
    await applyPlayerStatus(page, 'slow', 3000, 0.8);
    const extended = (await readPlayerState(page)).player.statuses[0]!;
    expect(extended.endMs).toBeGreaterThan(first.endMs + 400);
    expect(extended.strength).toBeCloseTo(0.8, 9);
  });

  test('AC-2: the hook throws on an unknown id and on a strength or duration out of range, and changes nothing', async ({
    page,
  }) => {
    await openQuiet(page);
    expect(await applyPlayerStatus(page, 'freeze')).toMatch(/^error:/);
    expect(await applyPlayerStatus(page, 42)).toMatch(/^error:/);
    expect(await applyPlayerStatus(page, 'slow', 1000, 0)).toMatch(/^error:/);
    expect(await applyPlayerStatus(page, 'slow', 1000, 0.95)).toMatch(/^error:/);
    expect(await applyPlayerStatus(page, 'curse', 1000, 0)).toMatch(/^error:/);
    expect(await applyPlayerStatus(page, 'curse', 1000, 0.91)).toMatch(/^error:/);
    expect(await applyPlayerStatus(page, 'burn', 1000, 0)).toMatch(/^error:/);
    expect(await applyPlayerStatus(page, 'burn', 1000, 1001)).toMatch(/^error:/);
    expect(await applyPlayerStatus(page, 'burn', 0, 4)).toMatch(/^error:/);
    expect(await applyPlayerStatus(page, 'burn', -5, 4)).toMatch(/^error:/);
    expect(await applyPlayerStatus(page, 'burn', Number.NaN, 4)).toMatch(/^error:/);
    expect((await readPlayerState(page)).player.statuses).toEqual([]);
  });

  test('AC-2: strengths on the range edges are accepted (slow 0.9, curse 0.9, burn 1000)', async ({
    page,
  }) => {
    await openQuiet(page);
    expect(await applyPlayerStatus(page, 'slow', 1000, 0.9)).toBe('applied');
    expect(await applyPlayerStatus(page, 'curse', 1000, 0.9)).toBe('applied');
    expect(await applyPlayerStatus(page, 'burn', 1000, 1000)).toBe('applied');
  });

  test('AC-2: a stage jump clears every player status', async ({ page }) => {
    await openQuiet(page);
    for (const id of ['slow', 'stun', 'burn', 'curse']) await applyPlayerStatus(page, id);
    await setStage(page, 2);
    expect((await readPlayerState(page)).player.statuses).toEqual([]);
  });
});

test.describe('AC-2: slow', () => {
  test('AC-2: slow 0.4 makes the player move 0.6 x the unslowed distance over 1000 ms (+-1 px)', async ({
    page,
  }) => {
    await openQuiet(page);
    const normal = await walkEast(page, 60); // 1000 ms unslowed
    expect(normal).toBeGreaterThan(50);
    expect(await applyPlayerStatus(page, 'slow', 2000, 0.4)).toBe('applied');
    const slowed = await walkEast(page, 60); // 1000 ms inside the 2000 ms slow
    expect(Math.abs(slowed - 0.6 * normal)).toBeLessThanOrEqual(1);
  });

  test('AC-2: after 2000 ms the speed is normal again', async ({ page }) => {
    await openQuiet(page);
    const normal = await walkEast(page, 60);
    await applyPlayerStatus(page, 'slow', 2000, 0.4);
    await stepToElapsed(page, (await readPlayerState(page)).elapsedMs + 2100);
    expect((await readPlayerState(page)).player.statuses).toEqual([]);
    const after = await walkEast(page, 60);
    expect(Math.abs(after - normal)).toBeLessThanOrEqual(1);
  });

  test('AC-2: the strongest slow 0.9 leaves a tenth of the speed', async ({ page }) => {
    await openQuiet(page);
    const normal = await walkEast(page, 60);
    await applyPlayerStatus(page, 'slow', 2000, 0.9);
    const slowed = await walkEast(page, 60);
    expect(Math.abs(slowed - 0.1 * normal)).toBeLessThanOrEqual(1);
  });
});

test.describe('AC-2: stun', () => {
  test('AC-2: a 2000 ms stun holds the player for 500 ms (+-1 frame), then the player moves', async ({
    page,
  }) => {
    await openQuiet(page);
    await setMove(page, 1, 0);
    await stepFrames(page, 10);
    expect(await applyPlayerStatus(page, 'stun', 2000)).toBe('applied');
    const applied = await readPlayerState(page);
    expect(applied.player.statuses.find((entry) => entry.id === 'stun')!.endMs).toBeCloseTo(
      applied.elapsedMs + 500,
      6,
    );
    const startX = applied.player.x;
    let stillFrames = 0;
    let movedAtFrame = -1;
    for (let frame = 1; frame <= 60; frame++) {
      await stepFrames(page, 1);
      const s = await readPlayerState(page);
      if (Math.abs(s.player.x - startX) < 1e-9) stillFrames = frame;
      else {
        movedAtFrame = frame;
        break;
      }
    }
    expect(movedAtFrame).toBeGreaterThan(0);
    expect(Math.abs(stillFrames * FRAME_MS - 500)).toBeLessThanOrEqual(FRAME_MS + 1e-6);
  });

  test('AC-2: a stunned player keeps velocity 0 and the move input is ignored (also when it changes mid-stun)', async ({
    page,
  }) => {
    await openQuiet(page);
    await applyPlayerStatus(page, 'stun', 500);
    const before = await readPlayerState(page);
    await setMove(page, 0, 1);
    await stepFrames(page, 20); // 333 ms, inside the 500 ms stun
    const after = await readPlayerState(page);
    expect(after.player.x).toBeCloseTo(before.player.x, 9);
    expect(after.player.y).toBeCloseTo(before.player.y, 9);
  });

  test('AC-2: a stun applied while stunned is ignored (immune) and does not extend the stun', async ({
    page,
  }) => {
    await openQuiet(page);
    expect(await applyPlayerStatus(page, 'stun', 500)).toBe('applied');
    const endMs = (await readPlayerState(page)).player.statuses[0]!.endMs;
    await step(page, 200);
    expect(await applyPlayerStatus(page, 'stun', 500)).toBe('immune');
    const after = await readPlayerState(page);
    expect(after.player.statuses[0]!.endMs).toBeCloseTo(endMs, 6);
  });

  test('AC-2: a second stun 1000 ms after the first ended is ignored; one 1600 ms after works', async ({
    page,
  }) => {
    await openQuiet(page);
    expect(await applyPlayerStatus(page, 'stun', 2000)).toBe('applied');
    const firstEndMs = (await readPlayerState(page)).player.statuses[0]!.endMs;
    expect((await readPlayerState(page)).player.stunImmuneUntilMs).toBeCloseTo(
      firstEndMs + 1500,
      6,
    );

    await stepToElapsed(page, firstEndMs + 1000);
    expect(await applyPlayerStatus(page, 'stun', 2000)).toBe('immune');
    expect((await readPlayerState(page)).player.statuses).toEqual([]);

    await stepToElapsed(page, firstEndMs + 1600);
    expect(await applyPlayerStatus(page, 'stun', 2000)).toBe('applied');
    const second = (await readPlayerState(page)).player.statuses[0]!;
    expect(second.id).toBe('stun');
  });

  test('AC-2: after a stun the player walks at normal speed again', async ({ page }) => {
    await openQuiet(page);
    const normal = await walkEast(page, 60);
    await applyPlayerStatus(page, 'stun', 500);
    await stepToElapsed(page, (await readPlayerState(page)).elapsedMs + 600);
    const after = await walkEast(page, 60);
    expect(Math.abs(after - normal)).toBeLessThanOrEqual(1);
  });

  test('AC-2: skills keep firing while stunned (stun stops movement only)', async ({ page }) => {
    await openQuiet(page);
    await setSkills(page, true);
    expect(await spawnEnemy(page, 'brute', 1, { x: 60, y: 0 }, 100000)).toBe(1);
    await rootAll(page);
    await applyPlayerStatus(page, 'stun', 500);
    await stepFrames(page, 20); // inside the stun
    const s = await readPlayerState(page);
    expect(s.enemyList[0]!.hp).toBeLessThan(100000);
  });
});

test.describe('AC-3: burn', () => {
  async function openBurnRun(page: Page): Promise<PlayerStatusesState> {
    await openQuiet(page); // skills off: no regen passive
    await setInvincible(page, false);
    return readPlayerState(page);
  }

  test('AC-3: burn 3000 ms / 4 drops HP by exactly 4 at +500 ms and 24 in total after 3000 ms', async ({
    page,
  }) => {
    const start = await openBurnRun(page);
    const hp0 = start.player.hp;
    expect(await applyPlayerStatus(page, 'burn', 3000, 4)).toBe('applied');
    const appliedAt = (await readPlayerState(page)).elapsedMs;

    // Just before the first tick: nothing yet.
    let s = await stepToElapsed(page, appliedAt + 500 - FRAME_MS - 1);
    expect(s.player.hp).toBe(hp0);
    // Within one frame after +500 ms: exactly one tick of 4 (no DEF or VIT cut).
    s = await stepToElapsed(page, appliedAt + 500 + FRAME_MS);
    expect(s.player.hp).toBe(hp0 - 4);
    // Ticks at 1000 .. 3000 ms: six in total.
    s = await stepToElapsed(page, appliedAt + 3000 + 2 * FRAME_MS);
    expect(s.player.hp).toBe(hp0 - 24);
    expect(s.player.statuses.find((entry) => entry.id === 'burn')).toBeUndefined();
    // No more ticks after the burn ended.
    s = await stepToElapsed(page, appliedAt + 5000);
    expect(s.player.hp).toBe(hp0 - 24);
  });

  test('AC-3: one tick every 500 ms (4 HP each)', async ({ page }) => {
    const start = await openBurnRun(page);
    const hp0 = start.player.hp;
    await applyPlayerStatus(page, 'burn', 3000, 4);
    const appliedAt = (await readPlayerState(page)).elapsedMs;
    for (let tick = 1; tick <= 6; tick++) {
      const s = await stepToElapsed(page, appliedAt + tick * 500 + FRAME_MS);
      expect(s.player.hp, `after tick ${tick}`).toBe(hp0 - 4 * tick);
    }
  });

  test('AC-3: burn ticks never start the hit window or the hurt shake', async ({ page }) => {
    await openBurnRun(page);
    await applyPlayerStatus(page, 'burn', 3000, 4);
    for (let frame = 0; frame < 200; frame++) {
      await stepFrames(page, 1);
      const s = await readPlayerState(page);
      expect(s.feel!.shaking, `frame ${frame}`).toBe(false);
      expect(s.player.invulnerable, `frame ${frame}`).toBe(false);
    }
  });

  test('AC-3: with setInvincible(true) a burn does not change HP', async ({ page }) => {
    await openQuiet(page);
    await setInvincible(page, true);
    const hp0 = (await readPlayerState(page)).player.hp;
    await applyPlayerStatus(page, 'burn', 3000, 4);
    const s = await stepToElapsed(page, (await readPlayerState(page)).elapsedMs + 3500);
    expect(s.player.hp).toBe(hp0);
  });

  test('AC-3: a burn reapply only extends it: ticks stay on the 500 ms schedule and end 3000 ms after the reapply', async ({
    page,
  }) => {
    const start = await openBurnRun(page);
    const hp0 = start.player.hp;
    await applyPlayerStatus(page, 'burn', 3000, 4);
    const appliedAt = (await readPlayerState(page)).elapsedMs;
    await stepToElapsed(page, appliedAt + 1200);
    await applyPlayerStatus(page, 'burn', 3000, 4); // ends at about +4200
    const s = await stepToElapsed(page, appliedAt + 4200 + 2 * FRAME_MS);
    expect(s.player.hp).toBe(hp0 - 4 * 8); // ticks at 500 .. 4000
  });

  test('AC-3: a burn tick can kill: the run ends', async ({ page }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    const hpLeft = await wound(page, 120);
    expect(hpLeft).toBeGreaterThan(0);
    expect(hpLeft).toBeLessThan(60);
    await setInvincible(page, false);
    await applyPlayerStatus(page, 'burn', 3000, 10); // 60 in total
    await step(page, 3500);
    const s = await readPlayerState(page);
    expect(s.gameOver).not.toBeNull();
  });
});

test.describe('AC-4: curse', () => {
  /** Steps frame by frame for `durationMs`; returns each HP loss of the tarou as { atMs, loss }. */
  async function recordLosses(
    page: Page,
    durationMs: number,
  ): Promise<{ atMs: number; loss: number }[]> {
    return page.evaluate((ms) => {
      const api = window.__test!;
      const read = () =>
        api.state() as unknown as { elapsedMs: number; enemyList: { hp: number }[] };
      const losses: { atMs: number; loss: number }[] = [];
      let last = read().enemyList[0]!.hp;
      const startMs = read().elapsedMs;
      for (let frame = 0; frame < 2000; frame++) {
        api.step(1000 / 60);
        const s = read();
        const hp = s.enemyList[0]!.hp;
        if (hp < last) losses.push({ atMs: s.elapsedMs, loss: last - hp });
        last = hp;
        if (s.elapsedMs - startMs >= ms) break;
      }
      return losses;
    }, durationMs);
  }

  test('AC-4: a Bash hit while cursed 0.3 takes 0.7 x the uncursed loss (no rounding); after the curse ends Bash deals full damage again', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    await setSkills(page, true);
    expect(await spawnEnemy(page, 'tarou', 1, { x: 60, y: 0 }, 100000)).toBe(1);
    await rootAll(page);

    // First Bash, uncursed.
    const first = await recordLosses(page, 100);
    expect(first.length).toBeGreaterThanOrEqual(1);
    const fullLoss = first[0]!.loss;
    expect(fullLoss).toBeGreaterThan(0);

    // Curse for 2500 ms: the next two hits (about +1000 and +2000) are cursed, the later ones are not.
    expect(await applyPlayerStatus(page, 'curse', 2500, 0.3)).toBe('applied');
    const during = await recordLosses(page, 2300);
    expect(during.length).toBeGreaterThanOrEqual(2);
    for (const hit of during.slice(0, 2)) {
      expect(Math.abs(hit.loss - 0.7 * fullLoss)).toBeLessThan(1e-6);
    }
    await stepToElapsed(page, (await readPlayerState(page)).elapsedMs + 400); // the curse is over
    expect((await readPlayerState(page)).player.statuses).toEqual([]);
    const after = await recordLosses(page, 2100);
    expect(after.length).toBeGreaterThanOrEqual(1);
    for (const hit of after) expect(Math.abs(hit.loss - fullLoss)).toBeLessThan(1e-6);
    // Guard: a crit would break the ratio, the seed must not roll one in this window.
    expect((await readPlayerState(page)).combat!.crits).toBe(0);
  });

  test('AC-4: a curse of 0.9 leaves a tenth of the damage', async ({ page }) => {
    test.setTimeout(120_000);
    await openQuiet(page);
    await setSkills(page, true);
    expect(await spawnEnemy(page, 'tarou', 1, { x: 60, y: 0 }, 100000)).toBe(1);
    await rootAll(page);
    const first = await recordLosses(page, 100);
    const fullLoss = first[0]!.loss;
    await applyPlayerStatus(page, 'curse', 4000, 0.9);
    const during = await recordLosses(page, 1300);
    expect(during.length).toBeGreaterThanOrEqual(1);
    expect(Math.abs(during[0]!.loss - 0.1 * fullLoss)).toBeLessThan(1e-6);
  });
});

test.describe('AC-6: determinism and pools', () => {
  async function scenario(page: Page) {
    await openQuiet(page);
    await setInvincible(page, false);
    await applyPlayerStatus(page, 'slow', 2000, 0.4);
    await applyPlayerStatus(page, 'burn', 3000, 4);
    await applyPlayerStatus(page, 'curse', 4000, 0.3);
    await applyPlayerStatus(page, 'stun', 800);
    await setMove(page, 1, 0);
    await stepFrames(page, 45);
    await applyPlayerStatus(page, 'stun', 800);
    await stepFrames(page, 75);
    const s = await readPlayerState(page);
    return {
      elapsedMs: s.elapsedMs,
      frames: s.frames,
      player: s.player,
      fireWalls: s.fireWalls,
    };
  }

  test('AC-6: the same seed and hook calls give identical state() twice', async ({ page }) => {
    const a = await scenario(page);
    const b = await scenario(page); // goto reloads: a fresh run with the same seed
    expect(b).toEqual(a);
    expect(a.player.statuses.length).toBeGreaterThan(0);
  });

  test('AC-6: state() has fireWalls (empty) and the pools fireWalls (6) and playerStatusIcons (4) sit after telegraphs and before castCircle and callOut', async ({
    page,
  }) => {
    await openQuiet(page);
    const s = await readPlayerState(page);
    expect(s.fireWalls).toEqual([]);
    const names = s.pools.map((pool) => pool.name);
    expect(s.pools.find((pool) => pool.name === 'fireWalls')).toEqual({
      name: 'fireWalls',
      active: 0,
      total: 6,
    });
    expect(s.pools.find((pool) => pool.name === 'playerStatusIcons')).toEqual({
      name: 'playerStatusIcons',
      active: 0,
      total: 4,
    });
    expect(names.indexOf('fireWalls')).toBeGreaterThan(names.indexOf('telegraphs'));
    expect(names.indexOf('playerStatusIcons')).toBeGreaterThan(names.indexOf('telegraphs'));
    expect(names.indexOf('fireWalls')).toBeLessThan(names.indexOf('castCircle'));
    expect(names.indexOf('playerStatusIcons')).toBeLessThan(names.indexOf('castCircle'));
    expect(names.indexOf('castCircle')).toBe(names.length - 2);
    expect(names.indexOf('callOut')).toBe(names.length - 1);
  });

  test('AC-6: the status icon pool shows one icon per active status', async ({ page }) => {
    await openQuiet(page);
    await applyPlayerStatus(page, 'slow');
    await applyPlayerStatus(page, 'burn');
    await stepFrames(page, 2);
    const s = await readPlayerState(page);
    expect(s.pools.find((pool) => pool.name === 'playerStatusIcons')!.active).toBe(2);
  });
});
