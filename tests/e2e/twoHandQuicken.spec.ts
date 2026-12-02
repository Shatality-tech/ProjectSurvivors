import { expect, test } from '@playwright/test';
import { openSpearRun } from './helpers/spear';
import { skillOf } from './helpers/knightPool';

// Slice 19c AC-5: Two-Hand Quicken, -5% cooldown per level on `melee` skills only. Setup:
// ?test=1&seed=1&class=knight, spawning off, pickup off, invincible, Bash kept (it is the start skill).

test.describe('AC-5: Two-Hand Quicken', () => {
  test('AC-5: at L5 Bash 1000 -> 750 ms and Bowling Bash 1600 -> 1200 ms; Spear Stab stays 1500 ms', async ({
    page,
  }) => {
    await openSpearRun(
      page,
      [
        ['bowlingBash', 1],
        ['spearStab', 1],
        ['twoHandQuicken', 5],
      ],
      { bashOn: true },
    );
    expect((await skillOf(page, 'bash')).cooldownMs).toBeCloseTo(750, 3);
    expect((await skillOf(page, 'bowlingBash')).cooldownMs).toBeCloseTo(1200, 3);
    expect((await skillOf(page, 'spearStab')).cooldownMs).toBe(1500);
  });

  test('AC-5: each level cuts 5 %: L1 Bash 950 ms, L3 850 ms', async ({ page }) => {
    await openSpearRun(page, [['twoHandQuicken', 1]], { bashOn: true });
    expect((await skillOf(page, 'bash')).cooldownMs).toBeCloseTo(950, 3);
    await openSpearRun(page, [['twoHandQuicken', 3]], { bashOn: true });
    expect((await skillOf(page, 'bash')).cooldownMs).toBeCloseTo(850, 3);
  });

  test('AC-5: state().passives reports its level', async ({ page }) => {
    await openSpearRun(page, [['twoHandQuicken', 2]], { bashOn: true });
    const s = (await page.evaluate(() => window.__test!.state())) as unknown as {
      passives: Record<string, number>;
    };
    expect(s.passives.twoHandQuicken).toBe(2);
  });
});
