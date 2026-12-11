import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';

// Local shapes (the spec's TestState additions), so this file does not depend on
// debug/testApi/types.ts typing for the new fields.
interface PlayerState {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
}
interface SliceState {
  player: PlayerState | null;
  camera: { centerX: number; centerY: number } | null;
  paused: boolean;
}

async function open(page: Page): Promise<void> {
  await page.goto('/?test=1&seed=1');
  await page.waitForFunction(() => window.__test?.ready === true);
}
const step = (page: Page, ms: number) => page.evaluate((m) => window.__test!.step(m), ms);
const setPickupOff = (page: Page) =>
  page.evaluate(() =>
    (window.__test as unknown as { setPickup(on: boolean): void }).setPickup(false),
  );
const setMove = (page: Page, x: number, y: number) =>
  page.evaluate(({ x, y }) => window.__test!.setMove(x, y), { x, y });
const state = (page: Page): Promise<SliceState> =>
  page.evaluate(() => window.__test!.state() as unknown as SliceState);
async function player(page: Page): Promise<PlayerState> {
  const p = (await state(page)).player;
  expect(p).not.toBeNull();
  return p!;
}

test('AC-2: player starts at the origin with hp 100 and speed 160', async ({ page }) => {
  await open(page);
  expect(await player(page)).toEqual({
    x: 0,
    y: 0,
    hp: 100,
    maxHp: 100,
    speed: 160,
    invulnerable: false,
    statuses: [],
    stunImmuneUntilMs: 0,
  });
});

test('AC-2: setMove(1, 0) for 1000 ms moves 160 px along x', async ({ page }) => {
  await open(page);
  await setMove(page, 1, 0);
  await step(page, 1000);
  const p = await player(page);
  expect(Math.abs(p.x - 160)).toBeLessThanOrEqual(1);
  expect(Math.abs(p.y)).toBeLessThan(1e-6);
});

test('AC-2: diagonal is not faster, and setMove(0, 0) stops the player', async ({ page }) => {
  await open(page);
  await setMove(page, 1, 0);
  await step(page, 1000);
  const a = await player(page);
  await setMove(page, 1, 1);
  await step(page, 1000);
  const b = await player(page);
  expect(Math.abs(b.x - a.x - 113.14)).toBeLessThanOrEqual(1);
  expect(Math.abs(b.y - a.y - 113.14)).toBeLessThanOrEqual(1);
  await setMove(page, 0, 0);
  await step(page, 1000);
  const c = await player(page);
  expect(c.x).toBeCloseTo(b.x, 6);
  expect(c.y).toBeCloseTo(b.y, 6);
});

test('AC-2: same seed and inputs give the same position (deterministic)', async ({
  page,
  context,
}) => {
  await open(page);
  await setMove(page, 1, 1);
  await step(page, 2500);
  const a = await player(page);
  const page2 = await context.newPage();
  await open(page2);
  await setMove(page2, 1, 1);
  await step(page2, 2500);
  // A focus change between the pages would pause one of them (blur): fail clearly, not as a diff.
  expect((await state(page)).paused).toBe(false);
  expect((await state(page2)).paused).toBe(false);
  expect(await player(page2)).toEqual(a);
});

test('AC-2: a shorter override vector moves proportionally slower', async ({ page }) => {
  await open(page);
  await setMove(page, 0.5, 0);
  await step(page, 1000);
  const p = await player(page);
  expect(Math.abs(p.x - 80)).toBeLessThanOrEqual(1);
});

test('AC-2: player does not move with no input', async ({ page }) => {
  await open(page);
  await step(page, 2000);
  const p = await player(page);
  expect(p.x).toBe(0);
  expect(p.y).toBe(0);
});

test('AC-3: holding D for 500 ms moves the player 80 px right', async ({ page }) => {
  await open(page);
  await page.keyboard.down('KeyD');
  await step(page, 500);
  await page.keyboard.up('KeyD');
  const p = await player(page);
  expect(Math.abs(p.x - 80)).toBeLessThanOrEqual(1);
  expect(Math.abs(p.y)).toBeLessThanOrEqual(1);
});

test('AC-3: holding ArrowUp for 500 ms moves the player 80 px up', async ({ page }) => {
  await open(page);
  await page.keyboard.down('ArrowUp');
  await step(page, 500);
  await page.keyboard.up('ArrowUp');
  const p = await player(page);
  expect(Math.abs(p.y + 80)).toBeLessThanOrEqual(1);
  expect(Math.abs(p.x)).toBeLessThanOrEqual(1);
});

test('AC-3: D then ArrowUp in sequence on one page', async ({ page }) => {
  await open(page);
  await page.keyboard.down('KeyD');
  await step(page, 500);
  await page.keyboard.up('KeyD');
  await page.keyboard.down('ArrowUp');
  await step(page, 500);
  await page.keyboard.up('ArrowUp');
  const p = await player(page);
  expect(Math.abs(p.x - 80)).toBeLessThanOrEqual(1);
  expect(Math.abs(p.y + 80)).toBeLessThanOrEqual(1);
});

test('AC-3: W and D together move at speed 160 diagonally (length 160)', async ({ page }) => {
  await open(page);
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyD');
  await step(page, 1000);
  await page.keyboard.up('KeyW');
  await page.keyboard.up('KeyD');
  const p = await player(page);
  expect(Math.abs(Math.hypot(p.x, p.y) - 160)).toBeLessThanOrEqual(1);
  expect(p.x).toBeGreaterThan(0);
  expect(p.y).toBeLessThan(0);
});

test('AC-3: A+D held together cancel out', async ({ page }) => {
  await open(page);
  await page.keyboard.down('KeyA');
  await page.keyboard.down('KeyD');
  await step(page, 500);
  await page.keyboard.up('KeyA');
  await page.keyboard.up('KeyD');
  const p = await player(page);
  expect(Math.abs(p.x)).toBeLessThanOrEqual(1);
});

test('AC-3: after the key is released the player stops', async ({ page }) => {
  await open(page);
  await page.keyboard.down('KeyD');
  await step(page, 500);
  await page.keyboard.up('KeyD');
  const a = await player(page);
  await step(page, 500);
  const b = await player(page);
  expect(b.x).toBeCloseTo(a.x, 6);
});

test('AC-3: S and A move down and left', async ({ page }) => {
  await open(page);
  await page.keyboard.down('KeyS');
  await step(page, 500);
  await page.keyboard.up('KeyS');
  await page.keyboard.down('KeyA');
  await step(page, 500);
  await page.keyboard.up('KeyA');
  const p = await player(page);
  expect(Math.abs(p.y - 80)).toBeLessThanOrEqual(1);
  expect(Math.abs(p.x + 80)).toBeLessThanOrEqual(1);
});

test('AC-4: camera is centred on the player after walking 10 s', async ({ page }) => {
  await open(page);
  expect((await state(page)).camera).not.toBeNull();
  // Slice 05: collected gems would level up and pause the run during the walk.
  await setPickupOff(page);
  await setMove(page, 1, 0);
  await step(page, 10000);
  const s = await state(page);
  expect(s.player!.x).toBeGreaterThan(1500);
  expect(Math.abs(s.camera!.centerX - s.player!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(s.camera!.centerY - s.player!.y)).toBeLessThanOrEqual(1);
});

test('AC-4: camera follows a diagonal walk too (no world bounds)', async ({ page }) => {
  await open(page);
  // Slice 05: collected gems would level up and pause the run during the walk.
  await setPickupOff(page);
  await setMove(page, -1, -1);
  await step(page, 8000);
  const s = await state(page);
  expect(s.player!.x).toBeLessThan(-800);
  expect(s.player!.y).toBeLessThan(-800);
  expect(Math.abs(s.camera!.centerX - s.player!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(s.camera!.centerY - s.player!.y)).toBeLessThanOrEqual(1);
});

test('AC-4: camera starts centred on the origin', async ({ page }) => {
  await open(page);
  const s = await state(page);
  expect(Math.abs(s.camera!.centerX)).toBeLessThanOrEqual(1);
  expect(Math.abs(s.camera!.centerY)).toBeLessThanOrEqual(1);
});
