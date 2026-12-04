import type { Page } from '@playwright/test';
import { pickUpgrade, setInvincible, setMove, step } from './runHooks';
import type { BossState, RunSummaryState } from './waves';

// Shared scripted run for slice 09 AC-3 (e2e, 2:30) and AC-4 (soak, 5:00).

const DIRECTION_COUNT = 8;
const DIRECTION_MS = 1500;
const STEP_MS = 250;

/** The state() fields the scripted run reads. */
export interface BalanceRunState {
  elapsedMs: number;
  kills: number;
  level: number;
  overlay: 'levelUp' | 'pause' | null;
  boss: BossState | null;
  gameOver: RunSummaryState | null;
}

/** Result of runScriptedPattern. */
export interface ScriptedRunResult {
  /** Run-clock time when each gained level was observed; a 2-level jump pushes two equal entries. */
  levelUpTimesMs: number[];
  finalState: BalanceRunState;
}

const readState = (page: Page): Promise<BalanceRunState> =>
  page.evaluate(() => window.__test!.state() as unknown as BalanceRunState);

/**
 * Opens `?test=1&seed=1`, turns invincibility on (spawning and skill flags stay at their defaults),
 * then loops: setMove toward direction k = floor(elapsedMs / 1500) mod 8 (angle k * 45 degrees, +x
 * first, y down), step(250), and answer every open level-up with card 0. Stops at
 * elapsedMs >= untilMs or when the run has ended. With `startStage` the run first jumps to that stage. `elapsedMs` is read fresh before each setMove.
 * Call collectErrors(page) before this (it navigates).
 */
export async function runScriptedPattern(
  page: Page,
  options: { untilMs: number; startStage?: number },
): Promise<ScriptedRunResult> {
  await page.goto('/?test=1&seed=1');
  await page.waitForFunction(() => window.__test?.ready === true);
  await setInvincible(page, true);
  // Slice 15: a stage 1 boss kill loads stage 2; callers that want a winning boss kill start in stage 2.
  if (options.startStage !== undefined) {
    await page.evaluate(
      (n) => (window.__test as unknown as { setStage(n: number): void }).setStage(n),
      options.startStage,
    );
  }

  const levelUpTimesMs: number[] = [];
  let current = await readState(page);
  let knownLevel = current.level;

  while (current.elapsedMs < options.untilMs && current.gameOver === null) {
    const direction = Math.floor(current.elapsedMs / DIRECTION_MS) % DIRECTION_COUNT;
    const angle = (direction * 2 * Math.PI) / DIRECTION_COUNT;
    await setMove(page, Math.cos(angle), Math.sin(angle));
    await step(page, STEP_MS);
    current = await readState(page);

    while (current.gameOver === null && current.overlay === 'levelUp') {
      await pickUpgrade(page, 0);
      current = await readState(page);
    }
    while (knownLevel < current.level) {
      knownLevel++;
      levelUpTimesMs.push(current.elapsedMs);
    }
  }
  return { levelUpTimesMs, finalState: current };
}
