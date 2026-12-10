// Runs the enemy benchmark for both separations (sep=none, sep=arcade): standard, with statuses, and the
// Knight build (7 evolved skills at max level), in headed Chromium against the built dist/.
// Usage: npm run bench   (add --headless for a CI-style run; numbers then mean little)
import { execSync } from 'node:child_process';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const PORT = 4174;
const FRAMES = 600;
const EXPECTED_ENEMIES = 300;
const EVENT_FORMATION_ENEMIES = 256;
/**
 * Ring 24 + first swarm 20. The second swarm (timed frame 420) spawns only into slots the first
 * left: with arcade separation the crowd slows the band, so it may find none.
 */
const MIN_EVENT_SPAWNED = 44;
const MIN_PROJECTILES = 180;
const EXPECTED_GEMS = 200;
const EXPECTED_BLADES = 3;
const MIN_DAMAGE_NUMBERS = 50;
const SEPARATIONS = ['none', 'arcade'];
/** Knight scenario floors over warm-up + timed frames (measured counts in the comment). */
// First run (same in both separations): strikes 32, novas 9, line casts 17, cone casts 4, landing blasts 27,
// boomerang throws 12 (printed only), Provoke marks 35, call-outs 7. Floors are about half.
const MIN_KNIGHT_STRIKES = 16;
const MIN_KNIGHT_NOVAS = 4;
const MIN_KNIGHT_LINE_CASTS = 8;
const MIN_KNIGHT_CONE_CASTS = 2;
const MIN_KNIGHT_LANDING_BLASTS = 13;
/**
 * Scenarios: the standard bench, the one with statuses (and every status look) on half the enemies,
 * the Knight build (its own class and skills, walkers kept in reach), and the same Knight build
 * with LUK 31 (36 % crit: crit rolls, crit numbers and bursts active).
 */
/** @type {{ name: string, statuses: boolean, build: 'wizard' | 'knight', luk?: number, events?: boolean, boss?: boolean, bossPhase2?: boolean }[]} */
const SCENARIOS = [
  { name: 'standard', statuses: false, build: 'wizard' },
  { name: 'statuses', statuses: true, build: 'wizard' },
  { name: 'knight', statuses: false, build: 'knight' },
  { name: 'knightCrit', statuses: false, build: 'knight', luk: 31 },
  // 256 regular enemies plus a ring of 24 and a swarm of 20 fired inside the timed part.
  { name: 'events', statuses: false, build: 'wizard', events: true },
  // The standard field plus the Golden Thief Bug at 300 px (its brood finds no room on a full pool).
  { name: 'goldenThiefBug', statuses: false, build: 'wizard', boss: true },
  // The same field with the boss spawned at phase 2 HP, so Power Up and Fire Wall run.
  { name: 'goldenThiefBugPhase2', statuses: false, build: 'wizard', boss: true, bossPhase2: true },
];

/** Every scenario with every separation, in print order. */
function* runs() {
  for (const scenario of SCENARIOS) {
    for (const separation of SEPARATIONS) yield { scenario, separation };
  }
}

/**
 * Checks the Knight build's activity floors; prints each miss and returns true if any failed.
 * @param {{ strikes: number, novas: number, lineCasts: number, coneCasts: number, landingBlasts: number, provokeMarksMax: number, callOuts: number }} result
 */
function checkKnight(result) {
  let failed = false;
  if (result.strikes < MIN_KNIGHT_STRIKES) {
    console.error(`expected at least ${MIN_KNIGHT_STRIKES} strikes, got ${result.strikes}`);
    failed = true;
  }
  if (result.novas < MIN_KNIGHT_NOVAS) {
    console.error(`expected at least ${MIN_KNIGHT_NOVAS} novas, got ${result.novas}`);
    failed = true;
  }
  if (result.lineCasts < MIN_KNIGHT_LINE_CASTS) {
    console.error(`expected at least ${MIN_KNIGHT_LINE_CASTS} line casts, got ${result.lineCasts}`);
    failed = true;
  }
  if (result.coneCasts < MIN_KNIGHT_CONE_CASTS) {
    console.error(`expected at least ${MIN_KNIGHT_CONE_CASTS} cone casts, got ${result.coneCasts}`);
    failed = true;
  }
  if (result.landingBlasts < MIN_KNIGHT_LANDING_BLASTS) {
    console.error(
      `expected at least ${MIN_KNIGHT_LANDING_BLASTS} landing blasts, got ${result.landingBlasts}`,
    );
    failed = true;
  }
  if (result.provokeMarksMax < 1) {
    console.error('expected a visible Provoke mark at some point, got none');
    failed = true;
  }
  if (result.callOuts < 1) {
    console.error('expected at least 1 skill call-out, got none');
    failed = true;
  }
  return failed;
}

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
 * @param {{ statuses: boolean, build: 'wizard' | 'knight', luk?: number, events?: boolean, boss?: boolean, bossPhase2?: boolean }} scenario
 */
async function runOne(browser, separation, scenario) {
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
  const classQuery = scenario.build === 'knight' ? '&class=knight' : '';
  await page.goto(`http://localhost:${PORT}/?test=1&bench=1&seed=1&sep=${separation}${classQuery}`);
  await page.waitForFunction(() => window.__test?.ready === true);
  const renderer = await readRenderer(page);
  if (scenario.luk !== undefined) {
    // The Knight's base stats with LUK raised (setStats takes all six values).
    await page.evaluate((luk) => {
      window.__test?.setStats({ str: 5, agi: 2, vit: 5, int: 1, dex: 2, luk });
    }, scenario.luk);
  }
  const result = await page.evaluate(
    ({ frames, statuses, build, events, boss, bossPhase2 }) => {
      if (!window.__test) throw new Error('__test hooks missing');
      return window.__test.bench({ frames, statuses, build, events, boss, bossPhase2 });
    },
    {
      frames: FRAMES,
      statuses: scenario.statuses,
      build: scenario.build,
      events: scenario.events ?? false,
      boss: scenario.boss ?? false,
      bossPhase2: scenario.bossPhase2 ?? false,
    },
  );
  await page.close();
  return { result, errors, renderer };
}

const server = await preview({
  preview: { port: PORT, strictPort: true },
  logLevel: 'error',
});
const browser = await chromium.launch({
  headless: process.argv.includes('--headless'),
  // Real audio playback during the measurement (no click to unlock it), silent on the speakers.
  args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
});
let failed = false;
try {
  const commit = execSync('git rev-parse --short HEAD').toString().trim();
  console.log(`commit ${commit}, ${FRAMES} timed frames, pool ${EXPECTED_ENEMIES}`);
  console.log(
    'scenario  separation  enemies  projectiles  gems  blades  numbers  novas  orbitHits  strikes  lines  cones  blasts  throws  marks  callouts  statusTicks  evts  left  ice  stars  zzz  mark  snare  p50(ms)  p95(ms)  max(ms)',
  );
  let renderer = 'unknown';
  for (const { scenario, separation } of runs()) {
    const run = await runOne(browser, separation, scenario);
    renderer = run.renderer;
    const { result } = run;
    console.log(
      [
        scenario.name.padEnd(10),
        result.separation.padEnd(11),
        String(result.enemies).padEnd(8),
        String(result.projectiles).padEnd(12),
        String(result.gems).padEnd(5),
        String(result.orbitBlades).padEnd(7),
        String(result.damageNumbers).padEnd(8),
        String(result.novas).padEnd(7),
        String(result.orbitHits).padEnd(10),
        String(result.strikes).padEnd(8),
        String(result.lineCasts).padEnd(6),
        String(result.coneCasts).padEnd(6),
        String(result.landingBlasts).padEnd(7),
        String(result.boomerangThrows).padEnd(7),
        String(result.provokeMarksMax).padEnd(6),
        String(result.callOuts).padEnd(9),
        String(result.statusTicks).padEnd(12),
        String(result.eventSpawned).padEnd(5),
        String(result.eventLeft).padEnd(5),
        String(result.overlayMin.iceBlock).padEnd(5),
        String(result.overlayMin.stunStars).padEnd(7),
        String(result.overlayMin.sleepZ).padEnd(5),
        String(result.overlayMin.provokeMark).padEnd(6),
        String(result.overlayMin.snare).padEnd(7),
        result.p50Ms.toFixed(2).padEnd(8),
        result.p95Ms.toFixed(2).padEnd(8),
        result.maxMs.toFixed(2),
      ].join(' '),
    );
    if (run.errors.length > 0) {
      console.error(`console errors (sep=${separation}):`, run.errors);
      failed = true;
    }
    if (scenario.events) {
      if (
        result.enemies < EVENT_FORMATION_ENEMIES ||
        result.eventSpawned < MIN_EVENT_SPAWNED ||
        result.eventLeft < 1
      ) {
        console.error(
          `expected at least ${EVENT_FORMATION_ENEMIES} enemies and ${MIN_EVENT_SPAWNED} event enemies (some leaving), got ${result.enemies}, ${result.eventSpawned} and ${result.eventLeft} left`,
        );
        failed = true;
      }
    } else if (result.enemies !== EXPECTED_ENEMIES) {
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
    if (scenario.build === 'wizard' && result.orbitBlades !== EXPECTED_BLADES) {
      console.error(`expected ${EXPECTED_BLADES} orbit blades, got ${result.orbitBlades}`);
      failed = true;
    }
    if (result.damageNumbers < MIN_DAMAGE_NUMBERS) {
      console.error(
        `expected at least ${MIN_DAMAGE_NUMBERS} damage numbers, got ${result.damageNumbers}`,
      );
      failed = true;
    }
    if (result.novas < 1) {
      console.error(`expected at least 1 nova, got ${result.novas}`);
      failed = true;
    }
    if (scenario.statuses && result.statusTicks < 1) {
      console.error('expected status ticks in the status scenario, got none');
      failed = true;
    }
    if (scenario.statuses) {
      // Provoke marks are on all 150 slots and would hide a missing overlay, so they are not checked.
      for (const name of /** @type {const} */ (['iceBlock', 'stunStars', 'sleepZ', 'snare'])) {
        if (result.overlayMin[name] < 1) {
          console.error(`expected every ${name} overlay to stay visible, minimum was 0`);
          failed = true;
        }
      }
    }
    if (scenario.build === 'wizard' && result.orbitHits < 1) {
      console.error(`expected at least 1 orbit hit, got ${result.orbitHits}`);
      failed = true;
    }
    if (scenario.build === 'knight') failed = checkKnight(result) || failed;
  }
  // Headed Chromium can silently fall back to SwiftShader, which makes the numbers meaningless.
  console.log(`WebGL renderer: ${renderer}`);
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
process.exit(failed ? 1 : 0);
