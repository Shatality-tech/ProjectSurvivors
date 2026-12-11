// Balance probe: plays one scripted run against the built dist/ and prints a JSON summary line.
// Usage: npm run balance -- <policy: circle|roam|kite|idle> <seed> [smart|first] [inv] [--chunk <ms>] [--class <id>] [--stats <order>] [--stage <n>] [--level <n>]
//   smart (default) picks level-up cards by a fixed priority list, first picks card 0,
//   inv turns on invincibility, --chunk sets the step size in ms (default 100), --class plays
//   that character (e.g. knight; default: the game's default class), --stats spends the banked
//   stat points at each level-up overlay, round-robin in the given order (e.g. str,vit,str,dex),
//   stopping at the first stat it cannot afford, before the card pick (default: no spending),
//   --stage starts the run in stage n (1..2, via setStage after ready), --level starts at level n (2..100).
// Exit code 1 if the page logged a console error. Not part of `verify`.
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const PORT = 4175;
const DEFAULT_CHUNK_MS = 100;
/**
 * Run time at which the probe stops (default 5:00 enrage time plus 1 s; env BALANCE_MAX_RUN_MS
 * overrides). There is no time-up: a run still going at the limit is a normal result
 * (`outcome` undefined); only death or the last stage's boss kill ends a run. The step limit is
 * this divided by the chunk size.
 */
const MAX_RUN_MS = Number(process.env.BALANCE_MAX_RUN_MS ?? 301000);
if (!Number.isFinite(MAX_RUN_MS) || MAX_RUN_MS <= 0) {
  console.error(`Invalid BALANCE_MAX_RUN_MS: ${process.env.BALANCE_MAX_RUN_MS}`);
  process.exit(1);
}
const USAGE =
  'Usage: npm run balance -- <circle|roam|kite|idle> <integer seed> [smart|first] [inv] [--chunk <ms>] [--class <id>] [--stats <order>] [--stage <n>] [--level <n>]';
const MAX_PLAYER_HP = 100;
const PRIORITY = [
  'sight',
  'magnumBreak',
  'fireBolt',
  'might',
  'haste',
  'swiftness',
  'magnet',
  'heal',
];
const POLICIES = ['circle', 'roam', 'kite', 'idle'];
const STAT_IDS = ['str', 'agi', 'vit', 'int', 'dex', 'luk'];

/**
 * @typedef {{ policy: string, seed: number, pickMode: string, invincible: boolean, chunkMs: number, className: string | null, statOrder: string[], startStage: number, startLevel: number | null }} ProbeOptions
 */

/**
 * Reads the command line: positional policy, seed, pick mode, `inv`, and `--chunk <ms>`, `--class <id>`, `--stats <order>`, `--stage <n>` and `--level <n>`.
 * @returns {ProbeOptions}
 */
function parseArguments() {
  const args = process.argv.slice(2);
  let chunkMs = DEFAULT_CHUNK_MS;
  const chunkFlag = args.indexOf('--chunk');
  if (chunkFlag !== -1) {
    chunkMs = Number(args[chunkFlag + 1]);
    args.splice(chunkFlag, 2);
  }
  let className = null;
  const classFlag = args.indexOf('--class');
  if (classFlag !== -1) {
    className = args[classFlag + 1] ?? '';
    if (className === '' || className.startsWith('--')) {
      throw new Error(`--class needs a class id. ${USAGE}`);
    }
    args.splice(classFlag, 2);
  }
  /** @type {string[]} */
  let statOrder = [];
  const statsFlag = args.indexOf('--stats');
  if (statsFlag !== -1) {
    const order = args[statsFlag + 1] ?? '';
    statOrder = order.split(',').filter((id) => id !== '');
    const unknown = statOrder.find((id) => !STAT_IDS.includes(id));
    if (statOrder.length === 0 || unknown !== undefined) {
      throw new Error(`--stats needs a list of ${STAT_IDS.join('|')}, e.g. str,vit. ${USAGE}`);
    }
    args.splice(statsFlag, 2);
  }
  let startStage = 1;
  const stageFlag = args.indexOf('--stage');
  if (stageFlag !== -1) {
    startStage = Number(args[stageFlag + 1]);
    if (!Number.isInteger(startStage) || startStage < 1 || startStage > 2) {
      throw new Error(`--stage needs an integer 1..2. ${USAGE}`);
    }
    args.splice(stageFlag, 2);
  }
  /** @type {number | null} */
  let startLevel = null;
  const levelFlag = args.indexOf('--level');
  if (levelFlag !== -1) {
    startLevel = Number(args[levelFlag + 1]);
    if (!Number.isInteger(startLevel) || startLevel < 2 || startLevel > 100) {
      throw new Error(`--level needs an integer 2..100. ${USAGE}`);
    }
    args.splice(levelFlag, 2);
  }
  const policy = args[0] ?? 'kite';
  if (!POLICIES.includes(policy)) {
    throw new Error(`Unknown policy "${policy}", expected one of ${POLICIES.join(', ')}`);
  }
  if (!Number.isFinite(chunkMs) || chunkMs <= 0) {
    throw new Error(`--chunk needs a positive number. ${USAGE}`);
  }
  const seed = Number(args[1] ?? 1);
  if (!Number.isInteger(seed)) {
    throw new Error(`Invalid seed "${args[1]}". ${USAGE}`);
  }
  return {
    policy,
    seed,
    pickMode: args[2] === 'first' ? 'first' : 'smart',
    invincible: args.includes('inv'),
    chunkMs,
    className,
    statOrder,
    startStage,
    startLevel,
  };
}

/**
 * Sets the player's movement for the next step according to the policy and returns the state it
 * read. Runs inside the page, so it must not use anything from this module.
 * @param {{ policy: string, elapsedMs: number }} input
 */
function applyPolicy({ policy, elapsedMs }) {
  const api = window.__test;
  if (!api) throw new Error('__test hooks missing');
  const state = api.state();
  const player = state.player;
  if (state.gameOver || !player) return state;
  let moveX = 0;
  let moveY = 0;

  /** Regular enemies plus the boss (if alive) as plain points. */
  /** @type {{ x: number, y: number, type: string, hp: number }[]} */
  const threats = state.enemyList.slice();
  if (state.boss && state.boss.alive) {
    threats.push({
      x: state.boss.x,
      y: state.boss.y,
      type: 'boss',
      hp: state.boss.hp,
    });
  }

  if (policy === 'kite') {
    // Flee everything near, weighted by 1/d^2 (the boss counts 6x and is feared from further away).
    for (const threat of threats) {
      const dx = player.x - threat.x;
      const dy = player.y - threat.y;
      const distanceSquared = dx * dx + dy * dy;
      const isBoss = threat.type === 'boss';
      const fearRange = isBoss ? 400 : 220;
      if (distanceSquared < fearRange * fearRange && distanceSquared > 0.01) {
        const weight = (isBoss ? 6 : 1) / distanceSquared;
        moveX += dx * weight;
        moveY += dy * weight;
      }
    }
    const length = Math.hypot(moveX, moveY);
    if (length < 1e-6) {
      // Nothing near: wander in a big circle so gems get collected.
      const angle = elapsedMs / 4000;
      moveX = Math.cos(angle);
      moveY = Math.sin(angle);
    } else {
      moveX /= length;
      moveY /= length;
      // Add a tangent so the player circles instead of running in a straight line.
      const tangentX = -moveY;
      const tangentY = moveX;
      moveX = moveX * 0.8 + tangentX * 0.6;
      moveY = moveY * 0.8 + tangentY * 0.6;
    }
  } else if (policy === 'roam') {
    // Slow 16 s loop, pushed away from enemies inside 130 px (boss 200 px).
    const angle = (elapsedMs / 16000) * 2 * Math.PI;
    let repelX = 0;
    let repelY = 0;
    for (const threat of threats) {
      const dx = player.x - threat.x;
      const dy = player.y - threat.y;
      const distance = Math.hypot(dx, dy);
      const dodgeRange = threat.type === 'boss' ? 200 : 130;
      if (distance < dodgeRange && distance > 0.1) {
        const weight = (dodgeRange - distance) / dodgeRange;
        repelX += (dx / distance) * weight;
        repelY += (dy / distance) * weight;
      }
    }
    moveX = Math.cos(angle) + 2.5 * repelX;
    moveY = Math.sin(angle) + 2.5 * repelY;
  } else if (policy === 'circle') {
    // Fixed pattern: 8 directions, 1.5 s each, clockwise on screen, no dodging.
    const direction = Math.floor(elapsedMs / 1500) % 8;
    const angle = (direction * Math.PI) / 4;
    moveX = Math.cos(angle);
    moveY = Math.sin(angle);
  }
  api.setMove(moveX, moveY);
  return state;
}

/**
 * Reads the game state from the page; throws if the test hooks are missing.
 * @param {import('@playwright/test').Page} page
 */
async function readState(page) {
  const state = await page.evaluate(() => window.__test?.state());
  if (!state) throw new Error('__test hooks missing');
  return state;
}

/**
 * Index of the card to take: card 0 in `first` mode, else the choice highest in PRIORITY.
 * @param {{ id: string }[]} choices
 * @param {string} pickMode
 */
function chooseCard(choices, pickMode) {
  if (pickMode === 'first') return 0;
  let bestIndex = 0;
  let bestRank = Infinity;
  choices.forEach((choice, index) => {
    const rank = PRIORITY.indexOf(choice.id);
    if (rank !== -1 && rank < bestRank) {
      bestRank = rank;
      bestIndex = index;
    }
  });
  return bestIndex;
}

/**
 * Plays the run and collects the numbers the summary needs.
 * @param {import('@playwright/test').Page} page
 * @param {ProbeOptions} options
 */
async function playRun(page, options) {
  /** @type {number[]} */
  const levelTimesMs = [];
  /** @type {string[]} */
  const picks = [];
  let lastLevel = 1;
  let minHp = MAX_PLAYER_HP;
  let elapsedMs = 0;
  /** @type {Awaited<ReturnType<typeof readState>>} */
  let state;
  /** Next position in `options.statOrder`; kept across overlays so the order continues. */
  let statCursor = 0;

  // Loops until the run clock reaches the limit or the run ends. The cap (3x the nominal step
  // count) and the no-progress counter only catch a stuck run; they are not the normal exit.
  const stepCap = 3 * Math.ceil(MAX_RUN_MS / options.chunkMs);
  const STUCK_STEPS = 50;
  let stuck = false;
  let stepsWithoutProgress = 0;
  let lastClockMs = -1;
  for (let step = 0; ; step++) {
    state = await page.evaluate(applyPolicy, { policy: options.policy, elapsedMs });
    if (state.gameOver || state.elapsedMs >= MAX_RUN_MS) break;
    if (step >= stepCap) {
      stuck = true;
      break;
    }
    if (state.player) minHp = Math.min(minHp, state.player.hp);
    while (state.overlay === 'levelUp') {
      statCursor = await spendStatPoints(page, options.statOrder, statCursor);
      state = await readState(page);
      let index;
      if (state.levelUp?.mvp) {
        // MVP chest: monster cards, no upgrade choices; take the first (the boss's card).
        index = 0;
        picks.push(`${(state.elapsedMs / 1000).toFixed(0)}s:${state.levelUp.cards[0]}`);
      } else {
        const choices = state.levelUp?.choices ?? [];
        index = chooseCard(choices, options.pickMode);
        const card = choices[index];
        if (!card) throw new Error('level-up overlay is open but has no choices');
        picks.push(`${(state.elapsedMs / 1000).toFixed(0)}s:${card.id}${card.level}`);
      }
      await page.evaluate((cardIndex) => window.__test?.pickUpgrade(cardIndex), index);
      state = await readState(page);
    }
    if (state.level > lastLevel) {
      // One entry per level gained; a jump of two levels records the same time twice.
      for (let level = lastLevel + 1; level <= state.level; level++) {
        levelTimesMs.push(state.elapsedMs);
      }
      lastLevel = state.level;
    }
    await page.evaluate((ms) => window.__test?.step(ms), options.chunkMs);
    elapsedMs += options.chunkMs;
    // Overlays are answered above, so a clock that does not move for many steps is stuck.
    const clockNowMs = await page.evaluate(() => window.__test?.state().elapsedMs ?? 0);
    stepsWithoutProgress = clockNowMs === lastClockMs ? stepsWithoutProgress + 1 : 0;
    lastClockMs = clockNowMs;
    if (stepsWithoutProgress >= STUCK_STEPS) {
      stuck = true;
      break;
    }
  }
  // The last chunk may have ended the run (death or win): read it so the summary reports it.
  state = await readState(page);
  return { state, levelTimesMs, picks, minHp, stuck };
}

/**
 * Spends banked stat points on the open level-up overlay, round-robin from `cursor` in `order`,
 * until the next stat in the order is unaffordable. Returns the new cursor. No-op for an empty order.
 * @param {import('@playwright/test').Page} page
 * @param {string[]} order
 * @param {number} cursor
 * @returns {Promise<number>}
 */
async function spendStatPoints(page, order, cursor) {
  if (order.length === 0) return cursor;
  let next = cursor;
  for (;;) {
    const id = order[next % order.length] ?? '';
    const spent = await page.evaluate((statId) => window.__test?.spendStat(statId), id);
    if (!spent) return next;
    next++;
  }
}

/**
 * @param {number[]} levelTimesMs
 * @returns {number[]} seconds between run start / previous level-up and each level-up
 */
function computeGapsSeconds(levelTimesMs) {
  const gaps = [];
  let previousMs = 0;
  for (const levelTimeMs of levelTimesMs) {
    gaps.push(Math.round((levelTimeMs - previousMs) / 1000));
    previousMs = levelTimeMs;
  }
  return gaps;
}

/**
 * Builds the one-line summary object printed at the end.
 * @param {ProbeOptions} options
 * @param {Awaited<ReturnType<typeof playRun>>} run
 */
function summarize(options, run) {
  const { state, levelTimesMs, picks, minHp } = run;
  /** @type {{ outcome?: string, timeMs?: number, kills?: number, level?: number }} */
  const end = state.gameOver ?? {};
  const gaps = computeGapsSeconds(levelTimesMs);
  /** @param {number} ms */
  const levelAt = (ms) => 1 + levelTimesMs.filter((time) => time <= ms).length;
  return {
    policy: options.policy,
    seed: options.seed,
    pickMode: options.pickMode,
    invincible: options.invincible,
    chunkMs: options.chunkMs,
    statOrder: options.statOrder.join(','),
    startStage: options.startStage,
    startLevel: options.startLevel ?? 1,
    statValues: state.stats?.values ?? undefined,
    class: state.character,
    outcome: end.outcome,
    // Stage reached (1-based) and stage bosses killed: every stage left behind, plus the last one on a win.
    stage: state.stage?.index,
    stageBossKills:
      (state.stage?.index ?? options.startStage) -
      options.startStage +
      (state.stage?.transition === 'clear' || end.outcome === 'won' ? 1 : 0),
    timeS: Math.round((end.timeMs ?? state.elapsedMs) / 1000),
    kills: end.kills ?? state.kills,
    fusions: state.fusions?.total ?? 0,
    charges: state.behaviours?.charges ?? 0,
    waveEvents: {
      spawned: state.waveEvents?.spawned ?? 0,
      skipped: state.waveEvents?.skipped ?? 0,
      left: state.waveEvents?.left ?? 0,
    },
    level: end.level ?? state.level,
    levelAt: { '1:00': levelAt(60000), '2:30': levelAt(150000), '4:00': levelAt(240000) },
    bossHp: state.boss?.hp,
    gemsLeft: state.gems?.active,
    xpLeft: state.gems?.xpTotal,
    hpEnd: Math.round(state.player?.hp ?? 0),
    minHp: Math.round(minHp),
    maxGapS: Math.max(0, ...gaps),
    gaps: gaps.join(','),
    picks: picks.join(' '),
  };
}

const options = parseArguments();
const server = await preview({
  preview: { port: PORT, strictPort: true },
  logLevel: 'error',
});
const browser = await chromium.launch({
  args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
});
let failed = false;
try {
  const page = await browser.newPage();
  /** @type {string[]} */
  const errors = [];
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    // The known missing favicon is a harmless 404; every other console error fails the run.
    if (message.location().url.endsWith('/favicon.ico')) return;
    errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(String(error)));
  const classQuery = options.className === null ? '' : `&class=${options.className}`;
  const levelQuery = options.startLevel === null ? '' : `&level=${options.startLevel}`;
  await page.goto(
    `http://localhost:${PORT}/?test=1&seed=${options.seed}${classQuery}${levelQuery}`,
  );
  await page.waitForFunction(() => window.__test?.ready === true);
  // The game falls back to its default class for an unknown or locked one.
  const character = await page.evaluate(() => window.__test?.state().character);
  if (options.className !== null && character !== options.className) {
    console.error(
      `Unknown or locked class "${options.className}" (the game started "${character}")`,
    );
    failed = true;
  } else {
    if (options.startStage > 1) {
      await page.evaluate((stage) => window.__test?.setStage(stage), options.startStage);
    }
    if (options.invincible) await page.evaluate(() => window.__test?.setInvincible(true));
    const run = await playRun(page, options);
    console.log(JSON.stringify(summarize(options, run)));
    // The step cap or the no-progress check fired: the run is stuck, not a normal result.
    if (run.stuck) {
      console.error(`error: the run is stuck at ${run.state.elapsedMs} ms`);
      failed = true;
    }
    if (errors.length > 0) {
      console.error('console errors:', errors);
      failed = true;
    }
  }
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
process.exit(failed ? 1 : 0);
