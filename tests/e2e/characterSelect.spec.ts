import { expect, test, type Page } from '@playwright/test';
import { step } from './helpers/runHooks';
import { read, spawnWithHp } from './helpers/bash';

// Slice 16 AC-2 (character select) and AC-3 (test launch with class=).
// Real-time waits are allowed here only BEFORE ready (stated exception: the menu runs on the
// real-time drive() loop before Game is created), as in menu.spec.ts.

const MENU_URL = '/?test=1&seed=1&menu=1';
const GAME_SIZE = { width: 960, height: 540 };
const START_BUTTON_CENTRE = { x: 480, y: 300 };
/** Card centres (slice 16 data/ui.ts MENU_CARDS: y 190, spacing 190, first centre x 195). */
const CARD_CENTRES = [
  { x: 195, y: 190 },
  { x: 385, y: 190 },
  { x: 575, y: 190 },
  { x: 765, y: 190 },
];

async function openMenu(page: Page): Promise<void> {
  await page.goto(MENU_URL);
  await page.waitForFunction(
    () => (window.__test?.state() as unknown as { scene?: string } | undefined)?.scene === 'Menu',
  );
}

/** Maps a point in 960x540 game coordinates to page coordinates via the canvas bounding box. */
async function canvasPoint(
  page: Page,
  gameX: number,
  gameY: number,
): Promise<{ x: number; y: number }> {
  const box = await page.locator('canvas').boundingBox();
  expect(box).not.toBeNull();
  return {
    x: box!.x + (gameX * box!.width) / GAME_SIZE.width,
    y: box!.y + (gameY * box!.height) / GAME_SIZE.height,
  };
}

async function clickGame(page: Page, point: { x: number; y: number }): Promise<void> {
  const target = await canvasPoint(page, point.x, point.y);
  await page.mouse.click(target.x, target.y);
}

const selectedCard = async (page: Page): Promise<number> => (await read(page)).menu!.selected;

async function waitForSelected(page: Page, index: number): Promise<void> {
  await page.waitForFunction(
    (expected) =>
      (window.__test?.state() as unknown as { menu: { selected: number } | null }).menu
        ?.selected === expected,
    index,
  );
}

async function waitForRun(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__test?.ready === true);
}

/** Opens a run with `?test=1&seed=1` plus `extra` and waits for ready. */
async function openRun(page: Page, extra: string): Promise<void> {
  await page.goto(`/?test=1&seed=1${extra}`);
  await waitForRun(page);
}

test.describe('AC-2: character select', () => {
  test('AC-2: the menu shows 4 cards in order with Knight highlighted, Archer and Thief locked', async ({
    page,
  }) => {
    await openMenu(page);
    const s = await read(page);
    expect(s.menu).not.toBeNull();
    expect(s.menu!.cards).toEqual([
      { name: 'Knight', character: 'knight', locked: false },
      { name: 'Wizard', character: 'wizard', locked: false },
      { name: 'Archer', character: null, locked: true },
      { name: 'Thief', character: null, locked: true },
    ]);
    expect(s.menu!.selected).toBe(0);
  });

  test('AC-2: on the menu there is no run yet (character null, no strikes) and state().menu is null in a run', async ({
    page,
  }) => {
    await openMenu(page);
    const onMenu = await read(page);
    expect(onMenu.character).toBeNull();
    expect(onMenu.strikes).toBeNull();

    await page.keyboard.press('Enter');
    await waitForRun(page);
    expect((await read(page)).menu).toBeNull();
  });

  test('AC-2: clicking a locked card (Archer, Thief) changes nothing', async ({ page }) => {
    await openMenu(page);
    await clickGame(page, CARD_CENTRES[2]!);
    await page.waitForTimeout(300);
    let s = await read(page);
    expect(s.scene).toBe('Menu');
    expect(s.menu!.selected).toBe(0);

    await clickGame(page, CARD_CENTRES[3]!);
    await page.waitForTimeout(300);
    s = await read(page);
    expect(s.scene).toBe('Menu');
    expect(s.menu!.selected).toBe(0);
  });

  test('AC-2: clicking a locked card while Wizard is highlighted keeps Wizard', async ({
    page,
  }) => {
    await openMenu(page);
    await clickGame(page, CARD_CENTRES[1]!);
    await waitForSelected(page, 1);
    await clickGame(page, CARD_CENTRES[2]!);
    await page.waitForTimeout(300);
    expect(await selectedCard(page)).toBe(1);
  });

  test('AC-2: clicking the Wizard card highlights it, clicking Knight goes back', async ({
    page,
  }) => {
    await openMenu(page);
    await clickGame(page, CARD_CENTRES[1]!);
    await waitForSelected(page, 1);
    await clickGame(page, CARD_CENTRES[0]!);
    await waitForSelected(page, 0);
    expect((await read(page)).scene).toBe('Menu');
  });

  test('AC-2: Right, Right, Left ends on Knight (the locked cards are skipped and the end stops)', async ({
    page,
  }) => {
    await openMenu(page);
    await page.keyboard.press('ArrowRight');
    await waitForSelected(page, 1);
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(300);
    expect(await selectedCard(page)).toBe(1);
    await page.keyboard.press('ArrowLeft');
    await waitForSelected(page, 0);
  });

  test('AC-2: Left at the first card stays on Knight', async ({ page }) => {
    await openMenu(page);
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(300);
    expect(await selectedCard(page)).toBe(0);
  });

  test('AC-2: D and A move the highlight like Right and Left', async ({ page }) => {
    await openMenu(page);
    await page.keyboard.press('d');
    await waitForSelected(page, 1);
    await page.keyboard.press('a');
    await waitForSelected(page, 0);
  });

  test('AC-2: Enter with Knight highlighted starts a Knight run (140 HP, speed 150, Bash L1)', async ({
    page,
  }) => {
    await openMenu(page);
    await page.keyboard.press('Enter');
    await waitForRun(page);
    const s = await read(page);
    expect(s.scene).toBe('Game');
    expect(s.character).toBe('knight');
    expect(s.player!.maxHp).toBe(164);
    expect(s.player!.speed).toBe(152.25);
    expect(s.skills.map((skill) => `${skill.id}:${skill.level}`)).toEqual(['bash:1']);
  });

  test('AC-2: Space starts the highlighted class too', async ({ page }) => {
    await openMenu(page);
    await page.keyboard.press('Space');
    await waitForRun(page);
    expect((await read(page)).character).toBe('knight');
  });

  test('AC-2: the Start button at (480, 300) starts the highlighted class', async ({ page }) => {
    await openMenu(page);
    await clickGame(page, START_BUTTON_CENTRE);
    await waitForRun(page);
    expect((await read(page)).character).toBe('knight');
  });

  test('AC-2: Wizard clicked then Start (button) gives a Wizard run (100 HP, speed 160, Fire Bolt L1)', async ({
    page,
  }) => {
    await openMenu(page);
    await clickGame(page, CARD_CENTRES[1]!);
    await waitForSelected(page, 1);
    await clickGame(page, START_BUTTON_CENTRE);
    await waitForRun(page);
    const s = await read(page);
    expect(s.character).toBe('wizard');
    expect(s.player!.maxHp).toBe(100);
    expect(s.player!.speed).toBe(160);
    expect(s.skills.map((skill) => `${skill.id}:${skill.level}`)).toEqual(['fireBolt:1']);
  });

  test('AC-2: Wizard picked with the keyboard then Enter gives a Wizard run', async ({ page }) => {
    await openMenu(page);
    await page.keyboard.press('ArrowRight');
    await waitForSelected(page, 1);
    await page.keyboard.press('Enter');
    await waitForRun(page);
    expect((await read(page)).character).toBe('wizard');
  });

  test('AC-2: a fresh run from the menu starts at frame 0, elapsed 0', async ({ page }) => {
    await openMenu(page);
    await page.keyboard.press('Enter');
    await waitForRun(page);
    const s = await read(page);
    expect(s.frames).toBe(0);
    expect(s.elapsedMs).toBe(0);
  });

  for (const pick of [
    { name: 'Knight', index: 0, character: 'knight' },
    { name: 'Wizard', index: 1, character: 'wizard' },
  ]) {
    test(`AC-2: after a death the GameOver restart keeps the same class (${pick.name})`, async ({
      page,
    }) => {
      await openMenu(page);
      if (pick.index > 0) {
        await page.keyboard.press('ArrowRight');
        await waitForSelected(page, pick.index);
      }
      await page.keyboard.press('Enter');
      await waitForRun(page);
      await page.evaluate(() =>
        (window.__test as unknown as { setSpawning(on: boolean): void }).setSpawning(false),
      );
      // A brute with huge HP on top of the idle player: contact damage ends the run.
      await spawnWithHp(page, 'brute', 1, { x: 0, y: 0 }, 1000000);
      // Slice 43: the Knight has base stats (164 HP, contact cut), so it dies later than 8 s.
      await step(page, 12000);
      expect((await read(page)).scene).toBe('GameOver');

      await page.keyboard.press('Enter');
      await step(page, 100);
      const s = await read(page);
      expect(s.scene).toBe('Game');
      expect(s.character).toBe(pick.character);
      expect(s.player!.maxHp).toBe(pick.character === 'knight' ? 164 : 100);
      expect(s.skills.map((skill) => skill.id)).toEqual([
        pick.character === 'knight' ? 'bash' : 'fireBolt',
      ]);
    });
  }
});

test.describe('AC-3: test launch with class=', () => {
  test('AC-3: class=knight starts straight into a Knight run', async ({ page }) => {
    await openRun(page, '&class=knight');
    const s = await read(page);
    expect(s.scene).toBe('Game');
    expect(s.character).toBe('knight');
    expect(s.player!.maxHp).toBe(164);
    expect(s.skills.map((skill) => skill.id)).toEqual(['bash']);
  });

  test('AC-3: class=wizard gives the Wizard', async ({ page }) => {
    await openRun(page, '&class=wizard');
    const s = await read(page);
    expect(s.character).toBe('wizard');
    expect(s.skills.map((skill) => skill.id)).toEqual(['fireBolt']);
  });

  test('AC-3: an absent class param gives the Wizard (runs that never pass the menu)', async ({
    page,
  }) => {
    await openRun(page, '');
    expect((await read(page)).character).toBe('wizard');
  });

  for (const value of ['archer', 'thief', 'toString', 'nope', '']) {
    test(`AC-3: class=${value || '(empty)'} (locked, unknown or empty) gives the Wizard`, async ({
      page,
    }) => {
      await openRun(page, `&class=${value}`);
      const s = await read(page);
      expect(s.character).toBe('wizard');
      expect(s.player!.maxHp).toBe(100);
    });
  }
});
