import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { setInvincible, step } from './helpers/runHooks';
import { setSkillOn } from './helpers/loadout';
import {
  FRAME_MS,
  HUGE_HP,
  openEvolved,
  spawnRootedAt,
  statusesAtX,
  stepToMs,
  stepUntilHpAtMost,
  stepUntilState,
  unionState,
} from './helpers/union';

// Slice 19e AC-2 (docs/slices/19e-union-frenzy-ignition-death-bound.md): Frenzy, the buff on a
// timer. Setup: ?test=1&seed=1&class=knight, spawning off, pickup off, Bash off while levelling
// (Provoke and Endure to Lv 5, then the union card). Frenzy fires on the first frame after the pick.

const FRENZY_MS = 6000;
const COOLDOWN_MS = 15000;
const BASH_DAMAGE = 20;
const WALKER_CONTACT = 8;
// Knight DEF (slice 42): every contact hit on the Knight is multiplied by 0.75, on top of buff cuts.
const KNIGHT_DEF = 0.75;

/** The Knight with Frenzy taken. `before` runs just before the pick (enemies for the start pulse). */
const openFrenzy = (page: Page, options: { mortal?: boolean; before?: () => Promise<void> } = {}) =>
  openEvolved(page, {
    ids: ['provoke', 'endure'],
    picks: ['frenzy'],
    mortal: options.mortal,
    before: options.before,
  });

/** The Frenzy entry of state().buffs. */
async function frenzyBuff(page: Page) {
  const buffs = (await unionState(page)).buffs;
  expect(buffs, 'state().buffs').not.toBeNull();
  const entry = buffs!.find((buff) => buff.skill === 'frenzy');
  expect(entry, 'frenzy buff').toBeDefined();
  return entry!;
}

/** Run time at which each new Bash cast was first seen, stepping frame by frame (`strikes.fired`). */
async function bashCastTimes(page: Page, count: number, maxFrames = 300): Promise<number[]> {
  const times: number[] = [];
  let fired = (await unionState(page)).strikes?.fired ?? 0;
  for (let frame = 0; frame < maxFrames && times.length < count; frame++) {
    await step(page, FRAME_MS);
    const state = await unionState(page);
    const now = state.strikes?.fired ?? 0;
    if (now > fired) times.push(state.elapsedMs);
    fired = now;
  }
  return times;
}

test.describe('AC-2: timing', () => {
  test('AC-2: after the pick Frenzy is active at once (timer trigger, aura, bonus on, first pulse), 6000 ms long', async ({
    page,
  }) => {
    await openFrenzy(page);
    const state = await unionState(page);
    const buff = await frenzyBuff(page);
    expect(buff.trigger).toBe('timer');
    expect(buff.active).toBe(true);
    expect(buff.auraVisible).toBe(true);
    expect(buff.pulses).toBe(1);
    expect(state.activeBonusOn).toBe(true);
    // Started within the first frames after the pick; ends 6000 ms after its start.
    const start = buff.untilMs - FRENZY_MS;
    expect(start).toBeGreaterThanOrEqual(0);
    expect(start).toBeLessThanOrEqual(state.elapsedMs);
    expect(state.elapsedMs - start).toBeLessThanOrEqual(2 * FRAME_MS);
  });

  test('AC-2: still active just before 6000 ms, over just after; the bonus flag follows', async ({
    page,
  }) => {
    await openFrenzy(page);
    const { untilMs } = await frenzyBuff(page);
    await stepToMs(page, untilMs - 3 * FRAME_MS);
    expect((await frenzyBuff(page)).active).toBe(true);
    expect((await unionState(page)).activeBonusOn).toBe(true);
    await stepToMs(page, untilMs + 2 * FRAME_MS);
    expect((await frenzyBuff(page)).active).toBe(false);
    const after = await unionState(page);
    expect(after.activeBonusOn).toBe(false);
    expect((await frenzyBuff(page)).auraVisible).toBe(false);
  });

  test('AC-2: fires again 15000 ms after the first start, not before', async ({ page }) => {
    await openFrenzy(page);
    const first = await frenzyBuff(page);
    const start = first.untilMs - FRENZY_MS;
    await stepToMs(page, start + COOLDOWN_MS - 3 * FRAME_MS);
    expect((await frenzyBuff(page)).active).toBe(false);
    const again = await stepUntilState(
      page,
      (state) => state.buffs!.find((buff) => buff.skill === 'frenzy')!.active,
      10,
    );
    const second = again.buffs!.find((buff) => buff.skill === 'frenzy')!;
    expect(second.untilMs - FRENZY_MS - start).toBeGreaterThanOrEqual(COOLDOWN_MS - FRAME_MS);
    expect(second.untilMs - FRENZY_MS - start).toBeLessThanOrEqual(COOLDOWN_MS + 2 * FRAME_MS);
    expect(second.pulses).toBeGreaterThan(first.pulses);
  });

  test('AC-2: needs no enemy: Frenzy fires with nothing around (the pick frame had none)', async ({
    page,
  }) => {
    await openFrenzy(page);
    expect((await unionState(page)).enemyList).toHaveLength(0);
    expect((await frenzyBuff(page)).active).toBe(true);
  });
});

test.describe('AC-2: effects while active', () => {
  test('AC-2: a Bash hit on a rooted walker deals Bash damage x (1 + 0.40) = 28 during Frenzy', async ({
    page,
  }) => {
    await openFrenzy(page);
    // The walker comes after the start pulse, so it carries no vulnerable mark.
    await spawnRootedAt(page, [{ type: 'walker', x: 40, y: 0 }]);
    await setSkillOn(page, true, 'bash');
    await step(page, FRAME_MS);
    const state = await unionState(page);
    expect(state.strikes!.fired).toBe(1);
    expect(HUGE_HP - state.enemyList[0]!.hp).toBeCloseTo(BASH_DAMAGE * 1.4, 6);
    // state().skills reports the current (buffed) stats.
    const bash = state.skills.find((skill) => skill.id === 'bash')!;
    expect(bash.damage).toBeCloseTo(BASH_DAMAGE * 1.4, 6);
    expect(bash.cooldownMs).toBeCloseTo(700, 6);
  });

  test('AC-2: the same Bash hit with Frenzy inactive deals the plain 20 (and Bash reports 20 / 1000 ms)', async ({
    page,
  }) => {
    await openFrenzy(page);
    const { untilMs } = await frenzyBuff(page);
    await stepToMs(page, untilMs + 2 * FRAME_MS);
    await spawnRootedAt(page, [{ type: 'walker', x: 40, y: 0 }]);
    await setSkillOn(page, true, 'bash');
    await step(page, FRAME_MS);
    const state = await unionState(page);
    expect(state.strikes!.fired).toBe(1);
    expect(HUGE_HP - state.enemyList[0]!.hp).toBeCloseTo(BASH_DAMAGE, 6);
    const bash = state.skills.find((skill) => skill.id === 'bash')!;
    expect(bash.damage).toBeCloseTo(BASH_DAMAGE, 6);
    expect(bash.cooldownMs).toBe(1000);
  });

  test('AC-2: a Bash cast during Frenzy is followed by the next cast 700 ms later (1000 ms outside)', async ({
    page,
  }) => {
    await openFrenzy(page);
    await spawnRootedAt(page, [{ type: 'walker', x: 40, y: 0 }]);
    await setSkillOn(page, true, 'bash');
    const during = await bashCastTimes(page, 3);
    expect(during).toHaveLength(3);
    for (let i = 1; i < during.length; i++) {
      const gap = during[i]! - during[i - 1]!;
      expect(gap, `gap ${i}`).toBeGreaterThanOrEqual(700 - 1);
      expect(gap, `gap ${i}`).toBeLessThan(700 + FRAME_MS);
    }
  });

  test('AC-2: after Frenzy the cast gap is the plain 1000 ms again', async ({ page }) => {
    await openFrenzy(page);
    const { untilMs } = await frenzyBuff(page);
    await stepToMs(page, untilMs + 2 * FRAME_MS);
    await spawnRootedAt(page, [{ type: 'walker', x: 40, y: 0 }]);
    await setSkillOn(page, true, 'bash');
    const after = await bashCastTimes(page, 3);
    expect(after).toHaveLength(3);
    for (let i = 1; i < after.length; i++) {
      const gap = after[i]! - after[i - 1]!;
      expect(gap, `gap ${i}`).toBeGreaterThanOrEqual(1000 - 1);
      expect(gap, `gap ${i}`).toBeLessThan(1000 + FRAME_MS);
    }
  });

  test('AC-2: a mortal player touched by a walker takes half the contact damage (3 of 8: DEF 0.75 x Frenzy 0.5) during Frenzy', async ({
    page,
  }) => {
    await openFrenzy(page, { mortal: true });
    await spawnRootedAt(page, [{ type: 'walker', x: 0, y: 0 }]);
    const hpBefore = (await unionState(page)).player!.hp;
    const hit = await stepUntilState(page, (state) => state.player!.hp < hpBefore - 1e-6, 120);
    expect(hpBefore - hit.player!.hp).toBeCloseTo((WALKER_CONTACT * KNIGHT_DEF) / 2, 6);
  });

  test('AC-2: Endure is gone, so a hit during Frenzy does not stretch the hit window (still 700 ms from Endure L5 kept)', async ({
    page,
  }) => {
    await openFrenzy(page);
    expect((await unionState(page)).invulnerabilityMs).toBe(700);
  });
});

test.describe('AC-2: the Provoke pulse', () => {
  test('AC-2: at the start enemies within 150 px get vulnerable, one at 200 px does not', async ({
    page,
  }) => {
    await openFrenzy(page, {
      before: () =>
        spawnRootedAt(page, [
          { type: 'walker', x: 100, y: 0 },
          { type: 'walker', x: 200, y: 0 },
        ]),
    });
    const state = await unionState(page);
    expect(state.enemyList).toHaveLength(2);
    expect(statusesAtX(state, 100)).toContain('vulnerable');
    expect(statusesAtX(state, 200)).not.toContain('vulnerable');
    expect((await frenzyBuff(page)).pulses).toBe(1);
  });

  test('AC-2: pulses come at the start, +2 s and +4 s only: 1, 2, 3 and then no more in the window', async ({
    page,
  }) => {
    await openFrenzy(page);
    const { untilMs } = await frenzyBuff(page);
    const start = untilMs - FRENZY_MS;
    await stepToMs(page, start + 1900);
    expect((await frenzyBuff(page)).pulses).toBe(1);
    await stepToMs(page, start + 2100);
    expect((await frenzyBuff(page)).pulses).toBe(2);
    await stepToMs(page, start + 3900);
    expect((await frenzyBuff(page)).pulses).toBe(2);
    await stepToMs(page, start + 4100);
    expect((await frenzyBuff(page)).pulses).toBe(3);
    await stepToMs(page, start + FRENZY_MS + 500);
    expect((await frenzyBuff(page)).pulses).toBe(3);
  });

  test('AC-2: the +2 s pulse marks an enemy that arrived in range after the start, not one at 200 px', async ({
    page,
  }) => {
    await openFrenzy(page);
    const { untilMs } = await frenzyBuff(page);
    const start = untilMs - FRENZY_MS;
    await stepToMs(page, start + 500);
    await spawnRootedAt(page, [
      { type: 'walker', x: 100, y: 0 },
      { type: 'walker', x: 200, y: 0 },
    ]);
    let state = await unionState(page);
    expect(statusesAtX(state, 100)).not.toContain('vulnerable');
    state = await stepToMs(page, start + 2100);
    expect(statusesAtX(state, 100)).toContain('vulnerable');
    expect(statusesAtX(state, 200)).not.toContain('vulnerable');
    // The +4 s pulse marks it again (the +2 s mark lasts until +5 s anyway); after the last mark
    // (+4 s, 3000 ms) it is gone by +7.2 s.
    state = await stepToMs(page, start + 7200);
    expect(statusesAtX(state, 100)).not.toContain('vulnerable');
  });
});

test.describe('AC-2: after 6000 ms every effect is gone', () => {
  test('AC-2: no bonus, no cut, no pulse, no aura: full contact damage 8 and no new pulse', async ({
    page,
  }) => {
    await openFrenzy(page, { mortal: true });
    const { untilMs } = await frenzyBuff(page);
    await stepToMs(page, untilMs + 2 * FRAME_MS);
    const over = await unionState(page);
    expect(over.activeBonusOn).toBe(false);
    expect((await frenzyBuff(page)).active).toBe(false);
    expect((await frenzyBuff(page)).auraVisible).toBe(false);
    const pulses = (await frenzyBuff(page)).pulses;
    const bash = over.skills.find((skill) => skill.id === 'bash')!;
    expect(bash.damage).toBeCloseTo(BASH_DAMAGE, 6);
    expect(bash.cooldownMs).toBe(1000);

    await spawnRootedAt(page, [{ type: 'walker', x: 0, y: 0 }]);
    const hpBefore = over.player!.hp;
    const hit = await stepUntilState(page, (state) => state.player!.hp < hpBefore - 1e-6, 120);
    expect(hpBefore - hit.player!.hp).toBeCloseTo(WALKER_CONTACT * KNIGHT_DEF, 6);
    expect((await frenzyBuff(page)).pulses).toBe(pulses);
  });
});

test.describe('AC-5: the run ending stops the pulses', () => {
  test('AC-5: after death no new pulse happens and Frenzy does not fire again', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openFrenzy(page, { mortal: true });
    // A brute (contact 15) standing on the player kills the Knight (140 HP) well inside 15 s.
    await spawnRootedAt(page, [{ type: 'brute', x: 0, y: 0 }]);
    await setInvincible(page, false);
    // Wear the player down in chunks (fast), then go frame by frame so the death frame is exact.
    await stepUntilHpAtMost(page, 20);
    const dead = await stepUntilState(page, (state) => state.gameOver !== null, 1500);
    const pulsesAtDeath = dead.buffs?.find((buff) => buff.skill === 'frenzy')?.pulses;
    await step(page, 20000);
    const later = await unionState(page);
    expect(later.gameOver).not.toBeNull();
    if (later.buffs !== null && pulsesAtDeath !== undefined) {
      expect(later.buffs.find((buff) => buff.skill === 'frenzy')!.pulses).toBe(pulsesAtDeath);
    }
  });
});
