import { expect, test, type Page } from '@playwright/test';
import { grantXp, pickUpgrade, setUpgradePool, step } from './helpers/runHooks';
import { openClass } from './helpers/bash';
import { kit } from './helpers/swordmanKit';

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
  await openClass(page, 'swordman');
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
  await openClass(page, 'swordman');
  await setUpgradePool(page, ['magnumBreak']);
  for (let round = 0; round < 2; round++) {
    expectCardsFit(await openLevelUp(page));
    await pickUpgrade(page, 0);
    await step(page, 100);
  }
});

test('Regression (slice 17 QA): the full Swordman catalog fits its cards over 12 level-ups', async ({
  page,
}) => {
  await openClass(page, 'swordman');
  for (let round = 0; round < 12; round++) {
    expectCardsFit(await openLevelUp(page));
    await pickUpgrade(page, 0);
    await step(page, 100);
  }
});
