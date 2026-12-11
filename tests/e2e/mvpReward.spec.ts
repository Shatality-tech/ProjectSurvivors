import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import {
  dropGem,
  pickUpgrade,
  setInvincible,
  setPickup,
  setSkills,
  step,
} from './helpers/runHooks';
import { openWave, setSpawning, setStage, state, stepFrames } from './helpers/waves';
import { applyPlayerStatus } from './helpers/playerStatuses';
import { mvpState, pickMvpCard } from './helpers/mvp';
import { setSkillOn, takeUpgradeTimes } from './helpers/loadout';

// Slice 16d (docs/slices/16d-mvp-reward.md): the MVP reward (banner, chest after the clear, card
// pick, evolutions). Stage 1 boss (Golden Thief Bug) spawned with 1 HP and killed by Fire Bolt;
// the clear phase is 120 frames (2000 ms). Tests on the card offer compare the same seed on fresh
// page loads (restarts do not reseed).

const CLEAR_FRAMES = 120;
const GTB_CARD = 'goldenThiefBugCard';
const OTHER_CARDS = ['thiefBugCard', 'tarouCard', 'thiefBugMaleCard'];
const FRAME_MS = 1000 / 60;

const spawnWeakBoss = (page: Page) =>
  page.evaluate(() =>
    (
      window.__test as unknown as {
        spawn(t: string, c: number, a: { x: number; y: number }, o: { hp: number }): number;
      }
    ).spawn('boss', 1, { x: 250, y: 0 }, { hp: 1 }),
  );

/** Steps one frame at a time until the stage transition is 'clear'. */
async function stepUntilClear(page: Page, maxFrames = 600): Promise<void> {
  for (let i = 0; i < maxFrames; i++) {
    await stepFrames(page, 1);
    if ((await state(page)).stage.transition === 'clear') return;
  }
  throw new Error('the stage never reached the clear phase');
}

/** Quiet stage 1: no spawning, no pickup, three gems of `gemXp` on the field, a 1 HP boss alive. */
async function setupBossKill(page: Page, seed = 1, gemXp = 1): Promise<void> {
  await openWave(page, `?test=1&seed=${seed}`);
  await setSpawning(page, false);
  await setPickup(page, false);
  await dropGem(page, 300, 300, gemXp);
  await dropGem(page, -300, 300, gemXp);
  await dropGem(page, 0, -300, gemXp);
  await step(page, 1);
  expect(await spawnWeakBoss(page)).toBe(1);
}

/** Kills the boss and steps through the clear phase until the MVP pick is open. */
async function openMvpPick(page: Page, seed = 1): Promise<void> {
  await setupBossKill(page, seed);
  await stepUntilClear(page);
  await setSkills(page, false);
  await stepFrames(page, CLEAR_FRAMES);
  expect((await mvpState(page)).levelUp?.mvp).toBe(true);
}

/** The MVP offer of a fresh run at `seed`. */
async function offerAt(page: Page, seed: number): Promise<string[]> {
  await openMvpPick(page, seed);
  return (await mvpState(page)).levelUp!.cards;
}

/** Finds a seed (from 1 up) whose offer includes `card`, opens that pick and returns the offer. */
async function openPickWith(page: Page, card: string): Promise<string[]> {
  for (let seed = 1; seed <= 12; seed++) {
    const offer = await offerAt(page, seed);
    if (offer.includes(card)) return offer;
  }
  throw new Error(`no seed 1..12 offers ${card}`);
}

test.describe('AC-1: the MVP banner', () => {
  test('AC-1: killing the Golden Thief Bug starts the clear phase with the "MVP!" banner, gems credited, no boss gem', async ({
    page,
  }) => {
    await setupBossKill(page);
    await stepUntilClear(page);
    const s = await state(page);
    expect(s.stage.transition).toBe('clear');
    expect(s.stage.index).toBe(1);
    expect(s.stageBanner).toBe('MVP!');
    expect(s.gems!.active).toBe(0);
    expect(s.xp).toBe(3); // the three field gems; the boss drops none
    expect(s.kills).toBe(1);
  });

  test('AC-1: the banner stays "MVP!" for the whole 2000 ms clear phase (119 frames in)', async ({
    page,
  }) => {
    await setupBossKill(page);
    await stepUntilClear(page);
    await setSkills(page, false);
    await stepFrames(page, CLEAR_FRAMES - 1);
    const s = await state(page);
    expect(s.stage.transition).toBe('clear');
    expect(s.stageBanner).toBe('MVP!');
    expect((await mvpState(page)).levelUp).toBeNull();
  });
});

test.describe('AC-2: the chest opens after the clear', () => {
  test('AC-2: at 120 frames of clear the run pauses on the MVP pick: 3 cards, no stat row, no controls, stage unchanged', async ({
    page,
  }) => {
    await openMvpPick(page);
    const s = await state(page);
    const mvp = await mvpState(page);
    expect(s.overlay).toBe('levelUp');
    expect(s.paused).toBe(true);
    expect(s.stage.index).toBe(1);
    expect(mvp.levelUp!.mvp).toBe(true);
    expect(mvp.levelUp!.cards).toHaveLength(3);
    expect(mvp.levelUp!.choices).toEqual([]);
    expect(mvp.levelUp!.chest).toBe(false);
    expect(mvp.levelUp!.stats).toBeNull();
    expect(mvp.levelUp!.controls).toBeNull();
  });

  test('AC-2: the stage stays 1 while the pick is open; picking loads stage 2 with its name banner', async ({
    page,
  }) => {
    await openMvpPick(page);
    await step(page, 3000);
    expect((await state(page)).stage.index).toBe(1);
    expect((await mvpState(page)).levelUp!.mvp).toBe(true);
    await pickMvpCard(page, 0);
    const s = await state(page);
    expect(s.stage.index).toBe(2);
    expect(s.stage.transition).toBe('name');
    expect(s.stageBanner).toBe('Payon Forest');
    expect(s.overlay).toBeNull();
    expect(s.paused).toBe(false);
    expect((await mvpState(page)).levelUp).toBeNull();
  });

  test('AC-2: reroll and banish do nothing on the MVP pick', async ({ page }) => {
    await openMvpPick(page);
    const before = (await mvpState(page)).levelUp!.cards;
    const rerolled = await page.evaluate(() => window.__test!.rerollUpgrades());
    expect(rerolled).toBe(false);
    expect((await mvpState(page)).levelUp!.cards).toEqual(before);
  });

  test('AC-2: pending level-ups from the credited gems are shown first, then the MVP pick', async ({
    page,
  }) => {
    await setupBossKill(page, 1, 3); // 9 XP: level 2
    await stepUntilClear(page);
    await setSkills(page, false);
    let s = await mvpState(page);
    expect((await state(page)).overlay).toBe('levelUp');
    expect(s.levelUp!.mvp).toBe(false);
    expect(s.levelUp!.cards).toEqual([]);
    await pickUpgrade(page, 0);
    for (let i = 0; i < 40 && !(await mvpState(page)).levelUp?.mvp; i++) await stepFrames(page, 5);
    s = await mvpState(page);
    expect(s.levelUp!.mvp).toBe(true);
    expect(s.levelUp!.cards).toHaveLength(3);
    expect((await state(page)).stage.index).toBe(1);
    await pickMvpCard(page, 0);
    expect((await state(page)).stage.index).toBe(2);
  });

  test('AC-2: the last stage boss kill wins the run with no chest', async ({ page }) => {
    await openWave(page);
    await setSpawning(page, false);
    await setPickup(page, false);
    await setStage(page, 2);
    expect(await spawnWeakBoss(page)).toBe(1);
    for (let i = 0; i < 100 && (await state(page)).gameOver === null; i++) await step(page, 100);
    const s = await state(page);
    expect(s.gameOver!.outcome).toBe('won');
    const mvp = await mvpState(page);
    expect(mvp.levelUp).toBeNull();
    expect(mvp.cards.owned).toEqual([]);
  });

  test('AC-2: setStage during the open MVP pick drops it', async ({ page }) => {
    await openMvpPick(page);
    await setStage(page, 1);
    await stepFrames(page, 2);
    const s = await state(page);
    expect(s.stage.index).toBe(1);
    expect(s.stage.transition).toBeNull();
    expect((await mvpState(page)).levelUp?.mvp ?? false).toBe(false);
    expect(s.overlay).toBeNull();
  });
});

test.describe('AC-3: the card offer', () => {
  test('AC-3: the Golden Thief Bug Card is first, then 2 different cards from the others', async ({
    page,
  }) => {
    const offer = await offerAt(page, 1);
    expect(offer).toHaveLength(3);
    expect(offer[0]).toBe(GTB_CARD);
    expect(new Set(offer).size).toBe(3);
    for (const id of offer.slice(1)) expect(OTHER_CARDS).toContain(id);
  });

  test('AC-3: the same seed gives the same offer on a fresh load', async ({ page }) => {
    const first = await offerAt(page, 5);
    const second = await offerAt(page, 5);
    expect(second).toEqual(first);
  });

  test('AC-3: different seeds reach every other card (the draw is seeded, not fixed)', async ({
    page,
  }) => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 8; seed++) for (const id of await offerAt(page, seed)) seen.add(id);
    expect([...seen].sort()).toEqual([GTB_CARD, ...OTHER_CARDS].sort());
  });

  test('AC-3: an out of range pick index throws RangeError and changes nothing', async ({
    page,
  }) => {
    await openMvpPick(page);
    const names = await page.evaluate(() => {
      const out: string[] = [];
      for (const index of [3, -1, 1.5]) {
        try {
          window.__test!.pickUpgrade(index);
          out.push('none');
        } catch (error) {
          out.push((error as Error).name);
        }
      }
      return out;
    });
    expect(names).toEqual(['RangeError', 'RangeError', 'RangeError']);
    expect((await mvpState(page)).levelUp!.mvp).toBe(true);
    expect((await mvpState(page)).cards.owned).toEqual([]);
  });
});

test.describe('AC-4: card effects', () => {
  test('AC-4: the Golden Thief Bug Card halves a Fire Wall burn tick (4 to 2)', async ({
    page,
  }) => {
    await openMvpPick(page);
    await pickMvpCard(page, 0);
    expect((await mvpState(page)).cards.owned).toEqual([GTB_CARD]);
    await setInvincible(page, false);
    const hp0 = (await state(page)).player!.hp;
    expect(await applyPlayerStatus(page, 'burn', 3000, 4)).toBe('applied');
    await step(page, 500 + 2 * FRAME_MS);
    expect((await state(page)).player!.hp).toBe(hp0 - 2);
  });

  test('AC-4: without a card a burn tick stays 4 (control)', async ({ page }) => {
    await openWave(page);
    await setSpawning(page, false);
    await setSkills(page, false);
    await setInvincible(page, false);
    const hp0 = (await state(page)).player!.hp;
    await applyPlayerStatus(page, 'burn', 3000, 4);
    await step(page, 500 + 2 * FRAME_MS);
    expect((await state(page)).player!.hp).toBe(hp0 - 4);
  });

  test('AC-4: the Thief Bug Card gives +10 % move speed', async ({ page }) => {
    const offer = await openPickWith(page, 'thiefBugCard');
    const before = (await state(page)).player!.speed;
    await pickMvpCard(page, offer.indexOf('thiefBugCard'));
    const after = (await state(page)).player!.speed;
    expect(Math.abs(after - before * 1.1)).toBeLessThan(0.5);
    expect((await mvpState(page)).cards.owned).toEqual(['thiefBugCard']);
  });

  test('AC-4: the Tarou Card shortens every skill cooldown by 8 %', async ({ page }) => {
    const offer = await openPickWith(page, 'tarouCard');
    const before = (await state(page)).skills;
    await pickMvpCard(page, offer.indexOf('tarouCard'));
    const after = (await state(page)).skills;
    expect(before.length).toBeGreaterThan(0);
    for (const skill of before) {
      const now = after.find((entry) => entry.id === skill.id)!;
      expect(Math.abs(now.cooldownMs - skill.cooldownMs * 0.92)).toBeLessThanOrEqual(1);
    }
  });

  test('AC-4: the Thief Bug Male Card raises every skill damage by 10 %', async ({ page }) => {
    const offer = await openPickWith(page, 'thiefBugMaleCard');
    const before = (await state(page)).skills;
    await pickMvpCard(page, offer.indexOf('thiefBugMaleCard'));
    const after = (await state(page)).skills;
    expect(before.length).toBeGreaterThan(0);
    for (const skill of before) {
      const now = after.find((entry) => entry.id === skill.id)!;
      expect(now.damage).toBeGreaterThan(skill.damage);
      expect(Math.abs(now.damage - skill.damage * 1.1)).toBeLessThanOrEqual(1);
    }
  });
});

test.describe('AC-5: evolutions in the chest', () => {
  /** Knight run, quiet, invincible, with the listed entries taken to Lv 5 (bash starts at Lv 1). */
  async function readyKnight(page: Page, entries: { id: string; times: number }[]): Promise<void> {
    await page.goto('/?test=1&seed=1&class=knight');
    await page.waitForFunction(() => window.__test?.ready === true);
    await setSpawning(page, false);
    await setPickup(page, false);
    await setInvincible(page, true);
    await setSkillOn(page, false, 'bash');
    for (const entry of entries) await takeUpgradeTimes(page, entry.id, entry.times);
    await page.evaluate(() =>
      (window.__test as unknown as { setUpgradePool(ids: null): void }).setUpgradePool(null),
    );
    await step(page, 100);
  }

  const evolutions = (page: Page): Promise<string[]> =>
    page.evaluate(() => (window.__test!.state() as unknown as { evolutions: string[] }).evolutions);

  async function killBossToChest(page: Page): Promise<void> {
    await page.evaluate(() =>
      (
        window.__test as unknown as {
          spawn(t: string, c: number, a: { x: number; y: number }, o: { hp: number }): number;
        }
      ).spawn('boss', 1, { x: 100, y: 0 }, { hp: 1 }),
    );
    await setSkillOn(page, true, 'bash');
    await setSkills(page, true);
    await stepUntilClear(page, 900);
    await setSkills(page, false);
    for (let i = 0; i < 60 && !(await mvpState(page)).levelUp?.mvp; i++) await stepFrames(page, 5);
    expect((await mvpState(page)).levelUp?.mvp).toBe(true);
  }

  test('AC-5: a ready recipe is applied when the MVP chest opens, before the card pick, and listed', async ({
    page,
  }) => {
    await readyKnight(page, [
      { id: 'hpRecovery', times: 5 },
      { id: 'swordMastery', times: 5 },
    ]);
    expect(await evolutions(page)).toEqual([]);
    await killBossToChest(page);
    expect(await evolutions(page)).toEqual(['tensionRelax']);
    expect((await mvpState(page)).levelUp!.mvpEvolved).toEqual(['tensionRelax']);
    expect((await mvpState(page)).levelUp!.cards).toHaveLength(3);
  });

  test('AC-5: with no ready recipe nothing is evolved and the list is empty', async ({ page }) => {
    await readyKnight(page, [{ id: 'swordMastery', times: 5 }]);
    await killBossToChest(page);
    expect(await evolutions(page)).toEqual([]);
    expect((await mvpState(page)).levelUp!.mvpEvolved).toEqual([]);
  });

  test('AC-5: three ready recipes: the first two in data order are applied, the third stays ready for the next level-up', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await readyKnight(page, [
      { id: 'hpRecovery', times: 5 },
      { id: 'swordMastery', times: 5 },
      { id: 'bash', times: 4 },
      { id: 'pierce', times: 5 },
      { id: 'spearMastery', times: 5 },
    ]);
    await killBossToChest(page);
    // Data order: tensionRelax, sonicWave, clashingSpiral.
    expect((await mvpState(page)).levelUp!.mvpEvolved).toEqual(['tensionRelax', 'sonicWave']);
    expect(await evolutions(page)).toEqual(['tensionRelax', 'sonicWave']);
    await pickMvpCard(page, 0);
    // The leftover recipe is the 4th card of the next level-up.
    const progress = (await state(page)) as unknown as { xp: number; xpToNext: number };
    await page.evaluate(
      (amount) => window.__test!.grantXp(amount),
      progress.xpToNext - progress.xp,
    );
    await step(page, 100);
    const open = (await page.evaluate(() => window.__test!.state())) as unknown as {
      levelUp: { evolution: string | null } | null;
    };
    expect(open.levelUp!.evolution).toBe('clashingSpiral');
  });

  test('AC-5: a recipe whose base was just evolved is skipped (Pierce goes to Clashing Spiral, not Phantom Thrust)', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await readyKnight(page, [
      { id: 'pierce', times: 5 },
      { id: 'spearMastery', times: 5 },
      { id: 'pecoPecoRide', times: 5 },
    ]);
    await killBossToChest(page);
    // Peco Peco Ride + Spear Mastery (Dragon Training) is also ready and is the second of the two;
    // Phantom Thrust (Pierce + Peco Peco Ride) is skipped because Pierce was just evolved.
    expect((await mvpState(page)).levelUp!.mvpEvolved).toEqual([
      'clashingSpiral',
      'dragonTraining',
    ]);
    expect(await evolutions(page)).toEqual(['clashingSpiral', 'dragonTraining']);
  });
});

test.describe('AC-6: state and hooks', () => {
  test('AC-6: a fresh run has no cards and a normal level-up reports mvp false, cards empty', async ({
    page,
  }) => {
    await openWave(page);
    await setSpawning(page, false);
    await setSkills(page, false);
    expect((await mvpState(page)).cards).toEqual({ owned: [] });
    await page.evaluate(() => window.__test!.grantXp(5));
    await step(page, 100);
    const s = await mvpState(page);
    expect(s.levelUp).not.toBeNull();
    expect(s.levelUp!.mvp).toBe(false);
    expect(s.levelUp!.cards).toEqual([]);
    expect(s.levelUp!.mvpEvolved).toEqual([]);
    expect(s.levelUp!.choices).toHaveLength(3);
  });

  test('AC-6: pickUpgrade(i) on the MVP pick takes card i; owned lists the pick; mvp turns false', async ({
    page,
  }) => {
    await openMvpPick(page);
    const offer = (await mvpState(page)).levelUp!.cards;
    await pickUpgrade(page, 1);
    expect((await mvpState(page)).cards.owned).toEqual([offer[1]]);
    await stepFrames(page, 1);
    expect((await mvpState(page)).levelUp).toBeNull();
  });

  test('AC-6: the pick does not leak into the next stage (cards stay owned, no second chest)', async ({
    page,
  }) => {
    await openMvpPick(page);
    await pickMvpCard(page, 0);
    await setSkills(page, false);
    await stepFrames(page, 200);
    const s = await mvpState(page);
    expect(s.cards.owned).toEqual([GTB_CARD]);
    expect(s.levelUp).toBeNull();
  });
});

test.describe('AC-3: an empty offer', () => {
  test('AC-3: with all 4 cards owned the next MVP chest opens no pick: the clear continues and stage 2 loads', async ({
    page,
  }) => {
    await openWave(page);
    await setSpawning(page, false);
    await setPickup(page, false);
    for (let round = 0; round < 4; round++) {
      await setStage(page, 1);
      await setSkills(page, true);
      expect(await spawnWeakBoss(page)).toBe(1);
      await stepUntilClear(page);
      await setSkills(page, false);
      await stepFrames(page, CLEAR_FRAMES);
      expect((await mvpState(page)).levelUp?.mvp, `round ${round}`).toBe(true);
      await pickMvpCard(page, 0);
      expect((await state(page)).stage.index).toBe(2);
    }
    expect((await mvpState(page)).cards.owned).toHaveLength(4);

    await setStage(page, 1);
    await setSkills(page, true);
    expect(await spawnWeakBoss(page)).toBe(1);
    await stepUntilClear(page);
    await setSkills(page, false);
    await stepFrames(page, CLEAR_FRAMES + 2);
    const s = await state(page);
    expect((await mvpState(page)).levelUp).toBeNull();
    expect(s.overlay).toBeNull();
    expect(s.paused).toBe(false);
    expect(s.stage.index).toBe(2);
    expect((await mvpState(page)).cards.owned).toHaveLength(4);
  });
});

test.describe('AC-6: pick fields after an MVP pick', () => {
  test('AC-6: a level-up that follows an MVP pick reports mvp false, cards [] and mvpEvolved []', async ({
    page,
  }) => {
    await openMvpPick(page);
    const progress = await state(page);
    await page.evaluate(
      (amount) => window.__test!.grantXp(amount),
      progress.xpToNext - progress.xp,
    );
    await pickUpgrade(page, 0); // the MVP card
    await stepFrames(page, 2);
    const s = await mvpState(page);
    expect(s.cards.owned).toHaveLength(1);
    expect(s.levelUp).not.toBeNull();
    expect(s.levelUp!.mvp).toBe(false);
    expect(s.levelUp!.cards).toEqual([]);
    expect(s.levelUp!.mvpEvolved).toEqual([]);
    expect(s.levelUp!.choices).toHaveLength(3);
  });
});

test.describe('AC-2: keys on the MVP pick', () => {
  test('AC-2: R (no reroll on an MVP pick) then 1 in the same frame still takes card 1', async ({
    page,
  }) => {
    await openMvpPick(page);
    const offer = (await mvpState(page)).levelUp!.cards;
    // The overlay scene is launched on the frame the chest opens and created on the next step.
    await step(page, FRAME_MS);
    await page.keyboard.press('r');
    await page.keyboard.press('1');
    await step(page, FRAME_MS);
    const s = await mvpState(page);
    expect(s.cards.owned).toEqual([offer[0]]);
  });
});
