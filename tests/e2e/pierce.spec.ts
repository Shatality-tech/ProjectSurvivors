import { expect, test } from '@playwright/test';
import { step } from './helpers/runHooks';
import { spawnWithHp } from './helpers/bash';
import {
  FRAME_MS,
  HUGE_HP,
  openSpearRun,
  rootEnemies,
  spawnRooted,
  spearState,
} from './helpers/spear';

// Slice 19b AC-2 (Pierce), rewritten by slice 42b: Pierce is a line skill (3 thrusts, no hits by
// size), so it no longer counts as a strike. The hits-by-size strike mechanism and the stacking of
// same-frame damage numbers stay covered through Clashing Spiral in knightEvolutions.spec.ts.
// Setup: ?test=1&seed=1&class=knight, Bash off, spawning off, pickup off, invincible, rooted enemies.

const SEQUENCE_DONE_MS = 150;

test.describe('AC-1 (slice 42b): Pierce is a line, not a strike', () => {
  test('AC-1: a Pierce cast counts as a line cast (lines.fired 1) and not as a strike (strikes.fired 0, no strike flash)', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [{ type: 'brute', x: 50, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    await step(page, SEQUENCE_DONE_MS);
    const s = await spearState(page);
    expect(s.lines!.fired).toBe(1);
    expect(s.strikes!.fired).toBe(0);
    expect(s.strikes!.flashVisible).toBe(0);
  });

  test('AC-1: hits do not depend on enemy size: walker, swarmer, brute and boss each take 3 hits of 7', async ({
    page,
  }) => {
    for (const [type, hp] of [
      ['walker', 100],
      ['swarmer', 100],
      ['brute', 1000],
    ] as const) {
      await openSpearRun(page, [['pierce', 1]]);
      await spawnRooted(page, [{ type, x: 50, y: 0, hp }]);
      await step(page, FRAME_MS);
      await step(page, SEQUENCE_DONE_MS);
      expect((await spearState(page)).enemyList[0]!.hp, type).toBe(hp - 21);
    }
    await openSpearRun(page, [['pierce', 1]]);
    expect(await spawnWithHp(page, 'boss', 1, { x: 80, y: 0 })).toBe(1);
    await rootEnemies(page, true);
    await step(page, FRAME_MS);
    await step(page, SEQUENCE_DONE_MS);
    expect((await spearState(page)).boss!.hp).toBe(800 - 21);
  });

  test('AC-1: each thrust shows its own damage number: three numbers on a brute after the sequence', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [{ type: 'brute', x: 50, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    await step(page, SEQUENCE_DONE_MS);
    expect((await spearState(page)).feel!.damageNumbers).toBe(3);
  });

  test('AC-1: Pierce rolls no status (no Fatal Blow) over several casts', async ({ page }) => {
    await openSpearRun(page, [['pierce', 5]]);
    await spawnRooted(page, [{ type: 'brute', x: 50, y: 0, hp: HUGE_HP }]);
    await step(page, 3000);
    const s = await spearState(page);
    expect(s.lines!.fired).toBeGreaterThanOrEqual(3);
    expect(s.lines!.rolls).toBe(0);
  });

  test('AC-1: a thrust that kills its enemy leaves the later thrusts to the others on the line (kill count 1, no error)', async ({
    page,
  }) => {
    await openSpearRun(page, [['pierce', 1]]);
    await spawnRooted(page, [
      { type: 'brute', x: 50, y: 0, hp: 5 },
      { type: 'brute', x: 110, y: 0, hp: 100 },
    ]);
    await step(page, FRAME_MS);
    await step(page, SEQUENCE_DONE_MS);
    const s = await spearState(page);
    expect(s.kills).toBe(1);
    expect(s.enemyList.map((enemy) => enemy.hp)).toEqual([79]);
  });
});

test.describe('AC-1 (slice 42b): damage number position of a single hit', () => {
  test('AC-1: a single-hit Bash keeps its number position (no stack offset)', async ({ page }) => {
    await openSpearRun(page, [], { bashOn: true });
    await spawnRooted(page, [{ type: 'walker', x: 60, y: 0, hp: HUGE_HP }]);
    await step(page, FRAME_MS);
    const feel = await page.evaluate(
      () =>
        (
          window.__test!.state() as unknown as {
            feel: {
              damageNumbers: number;
              damageNumberYs: number[];
              newest: { startY: number } | null;
            };
          }
        ).feel,
    );
    expect(feel.damageNumbers).toBe(1);
    expect(feel.damageNumberYs).toHaveLength(1);
    expect(feel.damageNumberYs[0]).toBe(feel.newest!.startY);
  });
});
