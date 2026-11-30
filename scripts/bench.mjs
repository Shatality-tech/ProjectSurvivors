// Runs the enemy benchmark twice (sep=none, sep=arcade) in headed Chromium against the built dist/.
// Usage: npm run bench   (add --headless for a CI-style run; numbers then mean little)
import { execSync } from 'node:child_process';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const PORT = 4174;
const FRAMES = 600;
const EXPECTED_ENEMIES = 300;
const MIN_PROJECTILES = 180;
const EXPECTED_GEMS = 200;
const EXPECTED_BLADES = 3;
const MIN_DAMAGE_NUMBERS = 50;
const SEPARATIONS = ['none', 'arcade'];

/** @param {import('@playwright/test').Page} page */
async function readRenderer(page) {
  return page.evaluate(() => {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'unknown';
  });
}

/**
 * @param {import('@playwright/test').Browser} browser
 * @param {string} separation
 */
async function runOne(browser, separation) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  /** @type {string[]} */
  const errors = [];
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    // The known missing favicon is a harmless 404; every other console error fails the run.
    if (message.location().url.endsWith('/favicon.ico')) return;
    errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto(`http://localhost:${PORT}/?test=1&bench=1&seed=1&sep=${separation}`);
  await page.waitForFunction(() => window.__test?.ready === true);
  const renderer = await readRenderer(page);
  const result = await page.evaluate((frames) => {
    if (!window.__test) throw new Error('__test hooks missing');
    return window.__test.bench({ frames });
  }, FRAMES);
  await page.close();
  return { result, errors, renderer };
}

const server = await preview({
  preview: { port: PORT, strictPort: true },
  logLevel: 'error',
});
const browser = await chromium.launch({
  headless: process.argv.includes('--headless'),
  // Real audio playback during the measurement (no click to unlock it).
  args: ['--autoplay-policy=no-user-gesture-required'],
});
let failed = false;
try {
  const commit = execSync('git rev-parse --short HEAD').toString().trim();
  console.log(`commit ${commit}, ${FRAMES} timed frames, pool ${EXPECTED_ENEMIES}`);
  console.log(
    'separation  enemies  projectiles  gems  blades  numbers  pulses  orbitHits  p50(ms)  p95(ms)  max(ms)',
  );
  let renderer = 'unknown';
  for (const separation of SEPARATIONS) {
    const run = await runOne(browser, separation);
    renderer = run.renderer;
    const { result } = run;
    console.log(
      [
        result.separation.padEnd(11),
        String(result.enemies).padEnd(8),
        String(result.projectiles).padEnd(12),
        String(result.gems).padEnd(5),
        String(result.orbitBlades).padEnd(7),
        String(result.damageNumbers).padEnd(8),
        String(result.pulses).padEnd(7),
        String(result.orbitHits).padEnd(10),
        result.p50Ms.toFixed(2).padEnd(8),
        result.p95Ms.toFixed(2).padEnd(8),
        result.maxMs.toFixed(2),
      ].join(' '),
    );
    if (run.errors.length > 0) {
      console.error(`console errors (sep=${separation}):`, run.errors);
      failed = true;
    }
    if (result.enemies !== EXPECTED_ENEMIES) {
      console.error(`expected ${EXPECTED_ENEMIES} enemies, got ${result.enemies}`);
      failed = true;
    }
    if (result.projectiles < MIN_PROJECTILES) {
      console.error(`expected at least ${MIN_PROJECTILES} projectiles, got ${result.projectiles}`);
      failed = true;
    }
    if (result.gems !== EXPECTED_GEMS) {
      console.error(`expected ${EXPECTED_GEMS} gems, got ${result.gems}`);
      failed = true;
    }
    if (result.orbitBlades !== EXPECTED_BLADES) {
      console.error(`expected ${EXPECTED_BLADES} orbit blades, got ${result.orbitBlades}`);
      failed = true;
    }
    if (result.damageNumbers < MIN_DAMAGE_NUMBERS) {
      console.error(
        `expected at least ${MIN_DAMAGE_NUMBERS} damage numbers, got ${result.damageNumbers}`,
      );
      failed = true;
    }
    if (result.pulses < 1) {
      console.error(`expected at least 1 pulse, got ${result.pulses}`);
      failed = true;
    }
    if (result.orbitHits < 1) {
      console.error(`expected at least 1 orbit hit, got ${result.orbitHits}`);
      failed = true;
    }
  }
  // Headed Chromium can silently fall back to SwiftShader, which makes the numbers meaningless.
  console.log(`WebGL renderer: ${renderer}`);
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
process.exit(failed ? 1 : 0);
