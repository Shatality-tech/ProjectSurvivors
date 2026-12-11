import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';

async function load(page: Page, w: number, h: number) {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: w, height: h });
  await page.goto('/?test=1&seed=1');
  await page.waitForFunction(() => window.__test?.ready === true);
  // No retry: ScaleManager.boot refreshes synchronously, so the box is final.
  const box = await page.evaluate(() => {
    const r = document.querySelector('#game canvas')!.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  });
  return { box, errors };
}

test('AC-6: 1280x720 viewport gives a 1280x720 canvas', async ({ page }) => {
  const { box, errors } = await load(page, 1280, 720);
  expect(Math.abs(box.width - 1280)).toBeLessThanOrEqual(1);
  expect(Math.abs(box.height - 720)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('AC-6: 800x800 viewport gives an 800x450 canvas, vertically centred', async ({ page }) => {
  const { box, errors } = await load(page, 800, 800);
  expect(Math.abs(box.width - 800)).toBeLessThanOrEqual(1);
  expect(Math.abs(box.height - 450)).toBeLessThanOrEqual(1);
  expect(Math.abs(box.top - 175)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('AC-6: a tall narrow viewport keeps the 16:9 aspect ratio', async ({ page }) => {
  const { box } = await load(page, 640, 1000);
  expect(Math.abs(box.width - 640)).toBeLessThanOrEqual(1);
  expect(Math.abs(box.height - 360)).toBeLessThanOrEqual(1);
  expect(Math.abs(box.top - 320)).toBeLessThanOrEqual(1);
});

test('AC-6: no page scrollbars at 1280x720', async ({ page }) => {
  await load(page, 1280, 720);
  const overflow = await page.evaluate(() => ({
    x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    y: document.documentElement.scrollHeight - document.documentElement.clientHeight,
  }));
  expect(overflow).toEqual({ x: 0, y: 0 });
});
