import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { setInvincible, setSkills, step } from './helpers/runHooks';
import { openClass, spawnWithHp } from './helpers/bash';
import { setSkillOn, takeUpgrade, takeUpgradeTimes } from './helpers/loadout';
import {
  FRAME_MS,
  HUGE_HP,
  openEvolved,
  openKnight,
  pickEvolution,
  spawnRootedAt,
  takeToLevel5,
} from './helpers/union';

// Slice 42d (docs/slices/42d-passive-looks-damage-table-close.md) AC-1 and AC-2: the damage tally
// in state().damage and the run-end rows in state().gameOver.damageRows. Setup:
// ?test=1&seed=1&class=knight, spawning off, pickup off. Targets are rooted with huge HP.

interface DamageRow {
  source: string;
  name: string;
  total: number;
}
interface DamageState {
  scene: string;
  damage: DamageRow[];
  skills: { id: string; damage: number }[];
  strikes: { hits: number } | null;
  lines: { hits: number } | null;
  gameOver: { damageRows: string[] } | null;
}

const read = (page: Page): Promise<DamageState> =>
  page.evaluate(() => window.__test!.state() as unknown as DamageState);
const rowOf = (state: DamageState, source: string): DamageRow | undefined =>
  state.damage.find((row) => row.source === source);
const applyBurn = (page: Page) =>
  page.evaluate(() =>
    (
      window.__test as unknown as {
        applyStatus(t: 'all', s: string, o?: { durationMs: number }): number;
      }
    ).applyStatus('all', 'burn', { durationMs: 3000 }),
  );

/** Steps in 1 s chunks until the scene is GameOver (at most `maxMs`). */
async function stepUntilGameOver(page: Page, maxMs = 60_000): Promise<DamageState> {
  for (let elapsed = 0; elapsed < maxMs; elapsed += 1000) {
    await step(page, 1000);
    const state = await read(page);
    if (state.scene === 'GameOver') return state;
  }
  throw new Error('the run did not end');
}

test.describe('AC-1: damage tally', () => {
  test('AC-1: a fresh run has an empty tally', async ({ page }) => {
    await openClass(page, 'knight');
    expect((await read(page)).damage).toEqual([]);
  });

  test('AC-1: bash and pierce rows equal per-hit damage x hits landed, sorted by total', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await takeUpgrade(page, 'pierce');
    await step(page, 100);
    await spawnRootedAt(page, [
      { type: 'walker', x: 70, y: 0 },
      { type: 'walker', x: 70, y: 25 },
      { type: 'walker', x: 70, y: -25 },
    ]);
    await step(page, 2500);
    const s = await read(page);
    const bash = rowOf(s, 'bash');
    const pierce = rowOf(s, 'pierce');
    expect(bash, 'bash row').toBeDefined();
    expect(pierce, 'pierce row').toBeDefined();
    const bashDamage = s.skills.find((skill) => skill.id === 'bash')!.damage;
    const pierceDamage = s.skills.find((skill) => skill.id === 'pierce')!.damage;
    expect(s.strikes!.hits).toBeGreaterThan(0);
    expect(s.lines!.hits).toBeGreaterThan(0);
    expect(bash!.total).toBeCloseTo(bashDamage * s.strikes!.hits, 4);
    expect(pierce!.total).toBeCloseTo(pierceDamage * s.lines!.hits, 4);
    expect(bash!.name).toBe('Bash');
    expect(pierce!.name).toBe('Pierce');
    const totals = s.damage.map((row) => row.total);
    expect(totals).toEqual([...totals].sort((a, b) => b - a));
  });

  test('AC-1: a burn tick adds a Burn row', async ({ page }) => {
    await openClass(page, 'knight');
    await setSkills(page, false);
    await spawnRootedAt(page, [{ type: 'walker', x: 200, y: 0 }]);
    expect(rowOf(await read(page), 'burn')).toBeUndefined();
    expect(await applyBurn(page)).toBeGreaterThan(0);
    await step(page, 1500);
    const burn = rowOf(await read(page), 'burn');
    expect(burn, 'burn row').toBeDefined();
    expect(burn!.name).toBe('Burn');
    expect(burn!.total).toBeGreaterThan(0);
  });

  test('AC-1: after Bash evolves into Sonic Wave the bash row stays and a sonicWave row grows', async ({
    page,
  }) => {
    await openKnight(page);
    await takeUpgradeTimes(page, 'bash', 4);
    await takeToLevel5(page, ['swordMastery']);
    await spawnRootedAt(page, [{ type: 'walker', x: 80, y: 0 }]);
    await step(page, 1500);
    expect(rowOf(await read(page), 'bash')!.total).toBeGreaterThan(0);

    await pickEvolution(page, 'sonicWave');
    const bashAfterPick = rowOf(await read(page), 'bash')!.total;
    await step(page, 2000);
    const s = await read(page);
    expect(rowOf(s, 'bash')!.total).toBe(bashAfterPick);
    const wave = rowOf(s, 'sonicWave');
    expect(wave, 'sonicWave row').toBeDefined();
    expect(wave!.total).toBeGreaterThan(0);
    const waveBefore = wave!.total;
    await step(page, 1500);
    expect(rowOf(await read(page), 'sonicWave')!.total).toBeGreaterThan(waveBefore);
  });

  test("AC-1: free-spear damage of Hundred Spears lands on the hundredSpears row, not the boomerang's", async ({
    page,
  }) => {
    await openEvolved(page, {
      ids: ['spearBoomerang', 'spearMastery'],
      picks: ['hundredSpears'],
    });
    await spawnRootedAt(page, [{ type: 'walker', x: 150, y: 0 }]);
    await step(page, 3000);
    const s = await read(page);
    expect(s.damage.map((row) => row.source)).toEqual(['hundredSpears']);
    // One cast alone is 10 stabs of 9.8 = 98; the row may also hold the free spears.
    expect(rowOf(s, 'hundredSpears')!.total).toBeGreaterThanOrEqual(98 - 1e-6);
  });

  test('AC-1: the tally never exceeds what the enemy lost plus overkill: it counts the shown amount (huge HP target)', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await spawnRootedAt(page, [{ type: 'walker', x: 70, y: 0 }]);
    await step(page, 2000);
    const s = await read(page);
    const hp = await page.evaluate(
      () => (window.__test!.state() as unknown as { enemyList: { hp: number }[] }).enemyList[0]!.hp,
    );
    expect(rowOf(s, 'bash')!.total).toBeCloseTo(HUGE_HP - hp, 3);
  });
});

test.describe('AC-2: run-end table', () => {
  test('AC-2: after death the rows list the two skills in tally order, shares summing to 100 +- 1', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await takeUpgrade(page, 'pierce');
    await step(page, 100);
    await spawnRootedAt(page, [{ type: 'walker', x: 70, y: 0 }]);
    await step(page, 2500);
    // Stop the skills so the tally is final, then let a walker kill the player.
    await setSkillOn(page, false, 'bash');
    await setSkillOn(page, false, 'pierce');
    const before = await read(page);
    expect(before.damage.map((row) => row.source).sort()).toEqual(['bash', 'pierce']);
    await setInvincible(page, false);
    expect(await spawnWithHp(page, 'walker', 1, { x: 0, y: 0 }, HUGE_HP)).toBe(1);
    const ended = await stepUntilGameOver(page);

    const rows = ended.gameOver!.damageRows;
    expect(rows).toHaveLength(2);
    ended.damage.forEach((row, index) => expect(rows[index]).toContain(row.name));
    const shares = rows.map((row) => Number(/(\d+)%$/.exec(row)![1]));
    expect(Math.abs(shares.reduce((a, b) => a + b, 0) - 100)).toBeLessThanOrEqual(1);
  });

  test('AC-2: a run that ends before any hit shows "No damage dealt"', async ({ page }) => {
    await openClass(page, 'knight', false);
    await setSkills(page, false);
    expect(await spawnWithHp(page, 'walker', 1, { x: 0, y: 0 }, HUGE_HP)).toBe(1);
    const ended = await stepUntilGameOver(page);
    expect(ended.damage).toEqual([]);
    expect(ended.gameOver!.damageRows).toEqual(['No damage dealt']);
  });

  test('AC-2: gameOver is null during the run and damageRows is only set once ended', async ({
    page,
  }) => {
    await openClass(page, 'knight');
    await step(page, FRAME_MS);
    expect((await read(page)).gameOver).toBeNull();
  });
});
