import type { Page } from '@playwright/test';
import { stepFrames } from './waves';

// Slice 16d (docs/slices/16d-mvp-reward.md): the MVP chest opens after the 2000 ms "MVP!" clear
// phase of a non-last stage; the run stays paused until a card is picked.

/** Shape of `state().cards` and the MVP fields of `state().levelUp`. */
export interface MvpState {
  cards: { owned: string[] };
  levelUp: {
    mvp: boolean;
    cards: string[];
    mvpEvolved: string[];
    choices: unknown[];
    chest: boolean;
    controls: unknown;
    stats: unknown;
  } | null;
}

/** Reads `state()` as the MVP fields (`cards.owned`, `levelUp.mvp`, `levelUp.cards`, `levelUp.mvpEvolved`). */
export const mvpState = (page: Page): Promise<MvpState> =>
  page.evaluate(() => window.__test!.state() as unknown as MvpState);

/**
 * Picks card `index` of the open MVP pick, then steps one frame so the held clear phase loads
 * the next stage ('loadNext' comes on the first frame after the pick closes).
 */
export async function pickMvpCard(page: Page, index = 0): Promise<void> {
  await page.evaluate((i) => window.__test!.pickUpgrade(i), index);
  await stepFrames(page, 1);
}
