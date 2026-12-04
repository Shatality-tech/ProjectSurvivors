import { expect, test } from '@playwright/test';
import { runScriptedPattern } from '../e2e/helpers/balanceRun';
import { collectErrors } from '../e2e/helpers/runHooks';

// Slice 09 AC-4: the AC-3 loop until the run ends or 5:00 (boss at 4:00, enrage at 5:00, started in stage 2 so a boss kill wins). Level, gaps, kills and
// boss HP are logged for the Report, not asserted (owner decision 2026-11-29).

const RUN_LENGTH_MS = 300000;

test('AC-4: scripted run to the end damages the boss, ends won or is still running at the limit, and logs the balance numbers', async ({
  page,
}) => {
  test.setTimeout(420_000);
  const errors = collectErrors(page);
  const { levelUpTimesMs, finalState } = await runScriptedPattern(page, {
    untilMs: RUN_LENGTH_MS + 1000,
    startStage: 2,
  });

  let previous = 0;
  const gapsSeconds: number[] = [];
  for (const time of levelUpTimesMs) {
    gapsSeconds.push(Math.round((time - previous) / 100) / 10);
    previous = time;
  }
  console.log(
    `balance soak: level=${finalState.level} kills=${finalState.kills} ` +
      `bossHp=${finalState.boss?.hp} outcome=${finalState.gameOver?.outcome ?? 'running'} ` +
      `longestGapS=${gapsSeconds.length > 0 ? Math.max(...gapsSeconds) : 0}gapsS=${gapsSeconds.join(',')}`,
  );

  // Slice 15: no time-up. The run is won (stage 2 boss killed) or still going at the limit, with
  // the enraged boss alive and damaged.
  const outcome = finalState.gameOver?.outcome ?? null;
  expect(['won', null]).toContain(outcome);
  expect(outcome === 'won' || finalState.boss!.hp < 800, 'boss took damage or run was won').toBe(
    true,
  );
  expect(errors).toEqual([]);
});
