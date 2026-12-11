import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';

/** Waits (real time, background loading) until all music tracks are cached, so state().audio matches across pages. */
const waitMusicLoaded = (p: Page) =>
  p.waitForFunction(() => {
    const loaded = window.__test?.state().audio?.loaded ?? [];
    return ['menu', 'battle', 'boss', 'forest'].every((key) => loaded.includes(key));
  });
import type { TestState } from '../../src/debug/testApi/types';

async function open(page: Page, query = '?test=1&seed=1'): Promise<void> {
  await page.goto('/' + query);
  await page.waitForFunction(() => window.__test?.ready === true);
}
const step = (page: Page, ms: number) => page.evaluate((m) => window.__test!.step(m), ms);
const state = (page: Page): Promise<TestState> => page.evaluate(() => window.__test!.state());

/** Slice 05 hook: gems stop being collected, so long runs cannot be paused by a level-up. */
const setPickupOff = (page: Page) =>
  page.evaluate(() =>
    (window.__test as unknown as { setPickup(on: boolean): void }).setPickup(false),
  );

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

test('AC-1: whole-frame stepping', async ({ page }) => {
  await open(page);
  let s = await state(page);
  expect(s.frames).toBe(0);
  expect(s.elapsedMs).toBe(0);
  await step(page, 1000);
  s = await state(page);
  expect([s.frames, s.elapsedMs]).toEqual([60, 1000]);
  await step(page, 500);
  s = await state(page);
  expect([s.frames, s.elapsedMs]).toEqual([90, 1500]);
  await step(page, 10);
  s = await state(page);
  expect([s.frames, s.elapsedMs]).toEqual([91, 1517]);
});

test('AC-1: step(0) advances nothing; invalid step input throws', async ({ page }) => {
  await open(page);
  await step(page, 0);
  expect((await state(page)).frames).toBe(0);
  for (const bad of [-1, NaN, Infinity]) {
    const threw = await page.evaluate((b) => {
      try {
        window.__test!.step(b);
        return false;
      } catch {
        return true;
      }
    }, bad);
    expect(threw).toBe(true);
  }
  expect((await state(page)).frames).toBe(0);
});

test('AC-1: ready state reports scene Game and ready true', async ({ page }) => {
  await open(page);
  const s = await state(page);
  expect(s.scene).toBe('Game');
  expect(s.ready).toBe(true);
});

test('AC-2: same seed, same run', async ({ page, context }) => {
  await open(page, '?test=1&seed=7');
  await waitMusicLoaded(page);
  await step(page, 5000);
  const a = await state(page);
  const page2 = await context.newPage();
  await open(page2, '?test=1&seed=7');
  await waitMusicLoaded(page2);
  await step(page2, 5000);
  const b = await state(page2);
  // A focus change between the pages would pause one of them (blur): fail clearly, not as a diff.
  expect((a as unknown as { paused: boolean }).paused).toBe(false);
  expect((b as unknown as { paused: boolean }).paused).toBe(false);
  expect(a).toEqual(b);
  expect(a.seed).toBe(7);
  expect(a.frames).toBe(300);
});

test('AC-2: invalid seed in URL falls back to 1', async ({ page }) => {
  await open(page, '?test=1&seed=abc');
  expect((await state(page)).seed).toBe(1);
});

test('AC-3: focus and visibility changes do not move time', async ({ page }) => {
  await open(page);
  await step(page, 1000);
  expect((await state(page)).frames).toBe(60);
  await page.evaluate(async () => {
    const setHidden = (h: boolean) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => (h ? 'hidden' : 'visible'),
      });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(new Event('focus'));
    setHidden(true);
    setHidden(false);
    await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  });
  // The events alone do not wake the sleeping loop.
  expect((await state(page)).frames).toBe(60);
  // Slice 05 (Decision 2): blur / hidden now pause the run, so the next step opens the pause
  // overlay instead of advancing; Escape resumes and the following step runs exactly 60 frames.
  await step(page, 100);
  const paused = await state(page);
  expect((paused as unknown as { overlay: string | null }).overlay).toBe('pause');
  expect(paused.frames).toBe(60);
  await page.keyboard.press('Escape');
  await step(page, 1000);
  expect((await state(page)).frames).toBe(120);
});

test('AC-4: no hooks without ?test=1 and no console errors', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await expect(page.locator('#game canvas')).toBeVisible();
  expect(await page.evaluate(() => window.__test)).toBeUndefined();
  expect(errors).toEqual([]);
});

test('AC-4: ?test=1 defines hooks, becomes ready, no console errors', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?test=1');
  await page.waitForFunction(() => window.__test?.ready === true);
  expect(await page.evaluate(() => typeof window.__test)).toBe('object');
  expect(errors).toEqual([]);
});

test('AC-4: test=0 and test=true do not expose hooks', async ({ page }) => {
  for (const q of ['?test=0', '?test=true']) {
    await page.goto('/' + q);
    await expect(page.locator('#game canvas')).toBeVisible();
    expect(await page.evaluate(() => window.__test)).toBeUndefined();
  }
});

test('AC-5: setMove sets and clears the move override', async ({ page }) => {
  await open(page);
  expect((await state(page)).move).toEqual({ x: 0, y: 0 });
  await page.evaluate(() => window.__test!.setMove(1, 0));
  expect((await state(page)).move).toEqual({ x: 1, y: 0 });
  await page.evaluate(() => window.__test!.setMove(0, 0));
  expect((await state(page)).move).toEqual({ x: 0, y: 0 });
});

test('AC-5: setMove(NaN, 0) throws and leaves move unchanged', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.__test!.setMove(1, 0));
  const threw = await page.evaluate(() => {
    try {
      window.__test!.setMove(NaN, 0);
      return false;
    } catch {
      return true;
    }
  });
  expect(threw).toBe(true);
  expect((await state(page)).move).toEqual({ x: 1, y: 0 });
});

test('AC-6: backtick toggles the debug overlay', async ({ page }) => {
  await open(page);
  expect((await state(page)).overlayVisible).toBe(true);
  await page.keyboard.press('Backquote');
  await step(page, 17);
  expect((await state(page)).overlayVisible).toBe(false);
  await page.keyboard.press('Backquote');
  await step(page, 17);
  expect((await state(page)).overlayVisible).toBe(true);
});

test('AC-7: step(60000) completes 3600 frames; time and renderer printed', async ({
  page,
}, testInfo) => {
  await open(page);
  // Precondition (slice 03): enemies now kill an idle player; this test is not about damage.
  await page.evaluate(() => window.__test!.setInvincible(true));
  // Slice 05: gems collected by the idle player would level up and pause the run.
  await setPickupOff(page);
  const renderer = await page.evaluate(() => {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') ?? c.getContext('webgl');
    if (!gl) return 'canvas';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'webgl (unknown)';
  });
  // Wall time in the test process: in-page performance.now() only sees command
  // submission, the GPU drain shows up in the following evaluate.
  const t0 = Date.now();
  await page.evaluate(() => window.__test!.step(60000));
  const finalState = await state(page);
  const ms = Date.now() - t0;
  expect(finalState.frames).toBe(3600);
  const line = `AC-7 step(60000) took ${ms.toFixed(0)} ms; renderer: ${renderer}`;
  console.log(line);
  testInfo.annotations.push({ type: 'perf', description: line });
});

test('AC-1: step() rejects ms above 600000', async ({ page }) => {
  await open(page);
  const threw = await page.evaluate(() => {
    try {
      window.__test!.step(600001);
      return false;
    } catch (e) {
      return e instanceof RangeError;
    }
  });
  expect(threw).toBe(true);
  expect((await state(page)).frames).toBe(0);
  // Precondition (slice 03): enemies now kill an idle player; this test is not about damage.
  await page.evaluate(() => window.__test!.setInvincible(true));
  // Slice 05: gems collected by the idle player would level up and pause the run.
  await setPickupOff(page);
  // Slice 06: spawning off. Slice 15: there is no time-up any more, so the clock runs on past 5:00
  // (the full 36000 frames) and the stage is enraged.
  await page.evaluate(() =>
    (window.__test as unknown as { setSpawning(on: boolean): void }).setSpawning(false),
  );
  // Slice 09: the boss spawns at 4:00 and idle Bolt L1 would kill it (stage 1: a clear); skills off keeps it alive.
  await page.evaluate(() =>
    (window.__test as unknown as { setSkills(on: boolean): void }).setSkills(false),
  );
  await step(page, 600000);
  const after = await state(page);
  expect(after.frames).toBe(36000);
  expect(after.gameOver).toBeNull();
});

test('AC-1: state() before ready does not throw', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    let held: unknown;
    Object.defineProperty(window, '__test', {
      configurable: true,
      get: () => held,
      set: (v: { state: () => unknown }) => {
        held = v;
        try {
          w.__early = v.state();
        } catch (e) {
          w.__earlyError = String(e);
        }
      },
    });
  });
  await open(page);
  const early = await page.evaluate(() => {
    const w = window as unknown as Record<string, unknown>;
    return { state: w.__early as TestState | undefined, error: w.__earlyError };
  });
  expect(early.error).toBeUndefined();
  expect(early.state?.ready).toBe(false);
  expect(early.state?.frames).toBe(0);
  expect(early.state?.elapsedMs).toBe(0);
  expect((await state(page)).ready).toBe(true);
  await step(page, 1000);
  expect((await state(page)).frames).toBe(60);
});

// Regression (CI, 2026-12-04): thousands of single-frame step() calls in one evaluate each rendered
// a frame; software WebGL queued them all and the next page action timed out (36 s backlog).
test('Regression: 1920 single-frame steps render only a few frames and keep the camera on the player', async ({
  page,
}) => {
  await open(page);
  await setPickupOff(page);
  await page.evaluate(() => window.__test!.setMove(1, 0));
  const before = await page.evaluate(() => window.__test!.renderedFrames());
  await page.evaluate(() => {
    for (let frame = 0; frame < 1920; frame++) window.__test!.step(17);
  });
  const s = await state(page);
  expect(s.frames).toBe(1920);
  const rendered = await page.evaluate(() => window.__test!.renderedFrames());
  expect(rendered - before).toBeLessThan(100);
  expect(Math.abs(s.camera!.centerX - s.player!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(s.camera!.centerY - s.player!.y)).toBeLessThanOrEqual(1);
});
