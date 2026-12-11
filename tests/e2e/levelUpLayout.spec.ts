import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { grantXp, pickUpgrade, setUpgradePool, step } from './helpers/runHooks';
import { openClass } from './helpers/bash';
import { kit } from './helpers/knightKit';

// Regression (slice 17 QA): level-up card texts must fit inside their card. Reads the new debug
// field state().levelUp.layout = { cardWidth, cardHeight, padding, titleWidths[], effectHeights[] }
// (display sizes in px of the Text objects, one entry per card).

/** Smallest height one title line needs (the title font is 24 px), used to bound the effect text. */
const MIN_TITLE_BLOCK = 24;

interface Layout {
  cardWidth: number;
  cardHeight: number;
  padding: number;
  titleWidths: number[];
  effectHeights: number[];
}

/** Opens one level-up with the current pool and returns its layout; leaves the overlay open. */
async function openLevelUp(page: Page): Promise<Layout> {
  const state = await kit(page);
  const progress = await page.evaluate(
    () => window.__test!.state() as unknown as { xp: number; xpToNext: number },
  );
  expect(state.overlay).toBeNull();
  await grantXp(page, progress.xpToNext - progress.xp);
  await step(page, 100);
  const open = (await kit(page)) as unknown as { levelUp: { layout?: Layout } | null };
  expect(open.levelUp, 'level-up open').not.toBeNull();
  expect(open.levelUp!.layout, 'state().levelUp.layout').toBeDefined();
  return open.levelUp!.layout!;
}

function expectCardsFit(layout: Layout): void {
  expect(layout.padding).toBeGreaterThan(0);
  expect(layout.titleWidths).toHaveLength(3);
  expect(layout.effectHeights).toHaveLength(3);
  for (const width of layout.titleWidths) {
    expect(width, 'title width').toBeLessThanOrEqual(layout.cardWidth - 2 * layout.padding);
  }
  for (const height of layout.effectHeights) {
    expect(
      height + MIN_TITLE_BLOCK + 2 * layout.padding,
      'effect text under the title',
    ).toBeLessThanOrEqual(layout.cardHeight);
  }
}

test('Regression (slice 17 QA): class passive, Endure and Provoke cards fit their card at every level (8 level-ups)', async ({
  page,
}) => {
  await openClass(page, 'knight');
  await setUpgradePool(page, ['swordMastery', 'hpRecovery', 'endure', 'provoke']);
  for (let round = 0; round < 8; round++) {
    expectCardsFit(await openLevelUp(page));
    await pickUpgrade(page, 0);
    await step(page, 100);
  }
});

test('Regression (slice 17 QA): the new Magnum Break card ("Magnum Break (new)") fits its card, and so does its Lv 2 card', async ({
  page,
}) => {
  await openClass(page, 'knight');
  await setUpgradePool(page, ['magnumBreak']);
  for (let round = 0; round < 2; round++) {
    expectCardsFit(await openLevelUp(page));
    await pickUpgrade(page, 0);
    await step(page, 100);
  }
});

test('Regression (slice 17 QA): the full Knight catalog fits its cards over 12 level-ups', async ({
  page,
}) => {
  await openClass(page, 'knight');
  for (let round = 0; round < 12; round++) {
    expectCardsFit(await openLevelUp(page));
    await pickUpgrade(page, 0);
    await step(page, 100);
  }
});

// Slice 43 (plan amendment 11): the stat row sits under the cards and the reroll/banish bar
// (cards y 180-360, bar about 388-410) and stays inside the 960 x 540 canvas.
test('Slice 43 AC-2: the stat row bounds are inside the canvas and below the reroll/banish bar', async ({
  page,
}) => {
  await openClass(page, 'knight');
  await openLevelUp(page);
  const open = (await kit(page)) as unknown as {
    levelUp: {
      stats: {
        bounds: { x: number; y: number; width: number; height: number };
        buttons: { x: number; y: number; width: number; height: number }[];
      } | null;
    } | null;
  };
  const stats = open.levelUp!.stats;
  expect(stats, 'state().levelUp.stats').not.toBeNull();
  const { bounds, buttons } = stats!;
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(960);
  expect(bounds.y).toBeGreaterThanOrEqual(410);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(540);
  expect(buttons).toHaveLength(6);
  for (const button of buttons) {
    expect(button.x).toBeGreaterThanOrEqual(bounds.x);
    expect(button.x + button.width).toBeLessThanOrEqual(bounds.x + bounds.width);
    expect(button.y).toBeGreaterThanOrEqual(bounds.y);
    expect(button.y + button.height).toBeLessThanOrEqual(bounds.y + bounds.height);
  }
});
