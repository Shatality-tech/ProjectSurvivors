import { expect, test } from '../e2e/helpers/test';
import { runScriptedPattern } from '../e2e/helpers/balanceRun';
import { collectErrors } from '../e2e/helpers/runHooks';

// Slice 09 AC-3: seeded scripted run to 2:30 (clockwise 8-direction loop, card 0 on every level-up).
// In the soak project (test:soak, phase ends and CI), not in verify (owner, 2026-12-10: faster verify).

const RUN_UNTIL_MS = 150000;
// 47 s since slice 44b (owner, 2026-12-09): wave events moved the seeded draws and one gap reads 46.1 s.
const MAX_GAP_MS = 47000;

test('AC-3: scripted run to 2:30 reaches level 5-7 with no level-up gap over 47 s and no errors', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors = collectErrors(page);
  const { levelUpTimesMs, finalState } = await runScriptedPattern(page, { untilMs: RUN_UNTIL_MS });

  expect(finalState.gameOver, 'invincible run is still going').toBeNull();
  expect(finalState.elapsedMs).toBeGreaterThanOrEqual(RUN_UNTIL_MS);
  expect(finalState.level).toBeGreaterThanOrEqual(5);
  expect(finalState.level).toBeLessThanOrEqual(7);

  let previous = 0;
  const gaps: number[] = [];
  for (const time of levelUpTimesMs) {
    gaps.push(time - previous);
    previous = time;
  }
  expect(levelUpTimesMs.length, 'at least one level-up happened').toBeGreaterThan(0);
  // The open gap from the last level-up to the stop time counts too.
  const trailingGap = finalState.elapsedMs - previous;
  gaps.push(trailingGap);
  console.log(`balance AC-3: trailingGapMs=${trailingGap} gapsMs=${gaps.join(',')}`);
  expect(Math.max(...gaps), `gaps ms: ${gaps.join(', ')}`).toBeLessThanOrEqual(MAX_GAP_MS);
  expect(errors).toEqual([]);
});
