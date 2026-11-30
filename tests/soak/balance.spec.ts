import { expect, test } from '@playwright/test';
import { runScriptedPattern } from '../e2e/helpers/balanceRun';
import { collectErrors } from '../e2e/helpers/runHooks';

// Slice 09 AC-4: the AC-3 loop until the run ends (boss at 4:00, 5:00 time-up). Level, gaps, kills and
// boss HP are logged for the Report, not asserted (owner decision 2026-11-29).

const RUN_LENGTH_MS = 300000;

test('AC-4: scripted run to the end damages the boss, ends won or timeUp, and logs the balance numbers', async ({
  page,
}) => {
  test.setTimeout(420_000);
  const errors = collectErrors(page);
  const { levelUpTimesMs, finalState } = await runScriptedPattern(page, {
    untilMs: RUN_LENGTH_MS + 1000,
  });

  let previous = 0;
  const gapsSeconds: number[] = [];
  for (const time of levelUpTimesMs) {
    gapsSeconds.push(Math.round((time - previous) / 100) / 10);
    previous = time;
  }
  console.log(
    `balance soak: level=${finalState.level} kills=${finalState.kills} ` +
      `bossHp=${finalState.boss?.hp} outcome=${finalState.gameOver?.outcome} ` +
      `longestGapS=${gapsSeconds.length > 0 ? Math.max(...gapsSeconds) : 0}gapsS=${gapsSeconds.join(',')}`,
  );

  expect(finalState.gameOver, 'run ended').not.toBeNull();
  const outcome = finalState.gameOver!.outcome;
  expect(['won', 'timeUp']).toContain(outcome);
  expect(outcome === 'won' || finalState.boss!.hp < 800, 'boss took damage or run was won').toBe(
    true,
  );
  expect(errors).toEqual([]);
});
