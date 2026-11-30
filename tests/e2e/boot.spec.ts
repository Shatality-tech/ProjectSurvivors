import { expect, test } from '@playwright/test';

test('boot: the page shows the Phaser canvas with no console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  await expect(page.locator('#game canvas')).toBeVisible();

  expect(errors).toEqual([]);
});

test('AC-2: production boot makes no failed or >= 400 requests', async ({ page }) => {
  const failedRequests: string[] = [];
  const badResponses: string[] = [];
  page.on('requestfailed', (request) => failedRequests.push(request.url()));
  page.on('response', (response) => {
    if (response.status() >= 400) badResponses.push(`${response.status()} ${response.url()}`);
  });

  await page.goto('/');
  await expect(page.locator('#game canvas')).toBeVisible();
  await page.waitForLoadState('networkidle');

  expect(failedRequests).toEqual([]);
  expect(badResponses).toEqual([]);
});
