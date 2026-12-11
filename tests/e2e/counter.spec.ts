import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { openClass } from './helpers/bash';
import { applyStatus } from './helpers/statuses';
import { setInvincible, step } from './helpers/runHooks';
import { openSpearRun, spawnRooted } from './helpers/spear';
import { FRAME_MS, HUGE_HP, poolState, stepUntil, skillOf } from './helpers/knightPool';

// Slice 19c AC-4 (Counter Attack, kind `proc`) and the AC-6 counter-flash counter. Setup:
// ?test=1&seed=1&class=knight, Bash off, spawning off, pickup off, player idle at (0, 0), and NOT
// invincible (except where noted). A rooted walker standing on the player makes one contact
// attempt per hit window (the player's window is 500 ms). A walker's contact hit is 8 damage.

const WALKER_CONTACT_DAMAGE = 8;
// Knight DEF (slice 42): contact hits on the Knight are multiplied by 0.75.
const KNIGHT_CONTACT_DAMAGE = WALKER_CONTACT_DAMAGE * 0.75;
// Counter Attack's answer is a sure crit (slice 43b AC-2): 40 x 1.5 at neutral stats.
const COUNTER_DAMAGE = 40 * 1.5;

/** Opens the Knight with Counter Attack at `level`, vulnerable (not invincible), one rooted walker on the player. */
async function openCounterRun(page: Page, level: number, withWalker = true): Promise<void> {
  await openSpearRun(page, [['counterAttack', level]]);
  await setInvincible(page, false);
  if (withWalker) await spawnRooted(page, [{ type: 'walker', x: 0, y: 0, hp: HUGE_HP }]);
}

test.describe('AC-4: Counter Attack', () => {
  test('AC-4: L1 and L5 stats in state(): 40 damage, no cooldown (0 ms)', async ({ page }) => {
    await openSpearRun(page, [['counterAttack', 1]]);
    const l1 = await skillOf(page, 'counterAttack');
    expect(l1.damage).toBe(40);
    expect(l1.cooldownMs).toBe(0);
    await openSpearRun(page, [['counterAttack', 5]]);
    expect((await skillOf(page, 'counterAttack')).level).toBe(5);
  });

  test('AC-4: before any contact nothing has rolled (rolls 0, blocks 0)', async ({ page }) => {
    await openCounterRun(page, 5, false);
    const s = await poolState(page);
    expect(s.procs).not.toBeNull();
    expect(s.procs!.rolls).toBe(0);
    expect(s.procs!.blocks).toBe(0);
  });

  test('AC-4: over many contacts at L5 (40 %): blocks > 0, a blocked hit leaves HP unchanged, the touching enemy takes 60 per block (40 x 1.5 sure crit)', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await openCounterRun(page, 5);
    const end = await stepUntil(page, (s) => (s.procs?.rolls ?? 0) >= 10, 900);
    expect(end.gameOver).toBeNull();
    const { rolls, blocks } = end.procs!;
    expect(rolls).toBeGreaterThanOrEqual(10);
    expect(blocks).toBeGreaterThan(0);
    expect(blocks).toBeLessThanOrEqual(rolls);
    // Only unblocked rolls hurt: 6 each (8 x Knight DEF 0.75). Blocked ones cost 0.
    const player = end.player!;
    expect(player.maxHp - player.hp).toBe(KNIGHT_CONTACT_DAMAGE * (rolls - blocks));
    // Only blocks hurt the walker: 40 each (Sword Mastery is not owned, Bash is off).
    expect(end.enemyList[0]!.hp).toBe(HUGE_HP - COUNTER_DAMAGE * blocks);
  });

  test('AC-4: one roll per hit window: a walker standing on the player rolls once in the first 400 ms and at most 3 times in 1.1 s (the window is 500 ms, a block starts it too)', async ({
    page,
  }) => {
    await openCounterRun(page, 5);
    await step(page, 400);
    expect((await poolState(page)).procs!.rolls).toBe(1);
    await step(page, 700);
    const rolls = (await poolState(page)).procs!.rolls;
    expect(rolls).toBeGreaterThanOrEqual(2);
    expect(rolls).toBeLessThanOrEqual(3);
  });

  test('AC-4: on the frame of a block the player takes 0 damage, the hit window is running, no hurt sound plays, the camera does not shake, and the counter flash shows; none remain 300 ms later', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await openCounterRun(page, 5);
    let previous = await poolState(page);
    let blockFrame = null as Awaited<ReturnType<typeof poolState>> | null;
    let before = previous;
    for (let frame = 0; frame < 900 && blockFrame === null; frame++) {
      await step(page, FRAME_MS);
      const current = await poolState(page);
      if (current.procs!.blocks > previous.procs!.blocks) {
        blockFrame = current;
        before = previous;
      }
      previous = current;
    }
    expect(blockFrame, 'a block within 900 frames').not.toBeNull();
    const block = blockFrame!;
    expect(block.player!.hp).toBe(before.player!.hp);
    expect(block.player!.invulnerable).toBe(true);
    expect(block.feel!.shaking).toBe(false);
    expect(block.audio!.played.hurt ?? 0).toBe(before.audio!.played.hurt ?? 0);
    expect(block.procs!.flashesVisible).toBeGreaterThanOrEqual(1);
    await step(page, 300);
    const later = await poolState(page);
    expect(later.procs!.flashesVisible).toBe(0);
  });

  test('AC-4: an unblocked hit hurts as before: HP drops by 6 (8 x Knight DEF 0.75) and the hurt sound plays (every roll is a block or a hit)', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await openCounterRun(page, 1); // 8 %: almost every contact lands
    const end = await stepUntil(page, (s) => (s.procs?.rolls ?? 0) >= 4, 600);
    const { rolls, blocks } = end.procs!;
    expect(end.player!.maxHp - end.player!.hp).toBe(KNIGHT_CONTACT_DAMAGE * (rolls - blocks));
    expect(end.audio!.played.hurt ?? 0).toBe(rolls - blocks);
  });

  test('AC-4: a block never starts Endure: with Endure owned, the buff stays off across every blocked hit that is not followed by a landed one', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await openSpearRun(page, [
      ['counterAttack', 5],
      ['endure', 1],
    ]);
    await setInvincible(page, false);
    await spawnRooted(page, [{ type: 'walker', x: 0, y: 0, hp: HUGE_HP }]);
    let previous = await poolState(page);
    let checkedBlocks = 0;
    for (let frame = 0; frame < 900 && checkedBlocks < 3; frame++) {
      await step(page, FRAME_MS);
      const current = await poolState(page);
      const blocked = current.procs!.blocks > previous.procs!.blocks;
      const buffBefore = previous.buffs!.find((buff) => buff.skill === 'endure')!;
      const buffNow = current.buffs!.find((buff) => buff.skill === 'endure')!;
      if (blocked && !buffBefore.active) {
        expect(buffNow.active, `frame ${current.frames}`).toBe(false);
        checkedBlocks++;
      }
      previous = current;
    }
    expect(checkedBlocks).toBeGreaterThan(0);
  });

  test('AC-4: with the test invincibility flag on, no roll happens (rolls stay 0 with a walker on the player)', async ({
    page,
  }) => {
    await openCounterRun(page, 5);
    await setInvincible(page, true);
    await step(page, 2000);
    const s = await poolState(page);
    expect(s.procs!.rolls).toBe(0);
    expect(s.procs!.blocks).toBe(0);
    expect(s.player!.hp).toBe(s.player!.maxHp);
  });

  test('AC-4: a stunned walker cannot touch the player: no contact, no roll', async ({ page }) => {
    await openCounterRun(page, 5);
    await applyStatus(page, 0, 'stun', { durationMs: 5000 });
    await step(page, 2000);
    const s = await poolState(page);
    expect(s.procs!.rolls).toBe(0);
    expect(s.player!.hp).toBe(s.player!.maxHp);
  });

  test('AC-4: a frozen walker cannot touch the player: no roll', async ({ page }) => {
    await openCounterRun(page, 5);
    await applyStatus(page, 0, 'freeze', { durationMs: 5000 });
    await step(page, 2000);
    expect((await poolState(page)).procs!.rolls).toBe(0);
  });

  test('AC-4: a sleeping walker cannot touch the player: no roll', async ({ page }) => {
    await openCounterRun(page, 5);
    await applyStatus(page, 0, 'sleep', { durationMs: 5000 });
    await step(page, 2000);
    expect((await poolState(page)).procs!.rolls).toBe(0);
  });

  test('AC-4: Counter Attack has no cooldown: blocks can come on consecutive hit windows (a rolled L5 run reaches 2 blocks within 30 rolls)', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await openCounterRun(page, 5);
    const end = await stepUntil(page, (s) => (s.procs?.blocks ?? 0) >= 2, 1500);
    expect(end.procs!.blocks).toBeGreaterThanOrEqual(2);
  });

  test('AC-4: a Knight run without Counter Attack draws nothing from procs: no rolls even with a walker on the player', async ({
    page,
  }) => {
    await openClass(page, 'knight', false);
    await spawnRooted(page, [{ type: 'walker', x: 0, y: 0, hp: HUGE_HP }]);
    await step(page, 2000);
    const s = await poolState(page);
    expect(s.procs?.rolls ?? 0).toBe(0);
    expect(s.procs?.blocks ?? 0).toBe(0);
    expect(s.player!.hp).toBeLessThan(s.player!.maxHp); // contact damage lands as always
  });

  test('AC-4: a Wizard run draws nothing from procs (no proc state activity)', async ({ page }) => {
    await openClass(page, 'wizard', false);
    await spawnRooted(page, [{ type: 'walker', x: 0, y: 0, hp: HUGE_HP }]);
    await step(page, 2000);
    const s = await poolState(page);
    expect(s.procs?.rolls ?? 0).toBe(0);
  });
});

test.describe('AC-6: Counter Attack look counter', () => {
  test('AC-6: no counter flash shows before any block', async ({ page }) => {
    await openCounterRun(page, 5, false);
    expect((await poolState(page)).procs!.flashesVisible).toBe(0);
  });
});
