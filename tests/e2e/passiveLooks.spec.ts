import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import { setInvincible, setMove, step } from './helpers/runHooks';
import { spawnWithHp } from './helpers/bash';
import { setSkillOn, takeUpgrade } from './helpers/loadout';
import {
  FRAME_MS,
  HUGE_HP,
  openKnight,
  pickEvolution,
  spawnRootedAt,
  takeToLevel5,
} from './helpers/union';

// Slice 42d (docs/slices/42d-passive-looks-damage-table-close.md) AC-3 (player looks) and AC-4
// (Aura Blade / Enchant Blade tints). Setup: ?test=1&seed=1&class=knight, spawning off, pickup off.

interface LookState {
  visible: boolean;
  x: number;
  y: number;
}
interface LooksState {
  scene: string;
  player: { x: number; y: number; hp: number; maxHp: number } | null;
  passiveLooks: {
    spearDynamo: LookState;
    dragonTraining: LookState;
    tensionRelax: LookState;
  } | null;
  strikes: { swordTint: number | null } | null;
  lines: { lastThrustTint: number | null } | null;
  bounces: { lastTint: number | null } | null;
}

const AURA_TINT = 0x9fd8ff;
const ENCHANT_TINT = 0xb48cff;

const read = (page: Page): Promise<LooksState> =>
  page.evaluate(() => window.__test!.state() as unknown as LooksState);
const looksOf = async (page: Page) => (await read(page)).passiveLooks!;

/** Distance of a look from the player along each axis. */
const offsetOf = (state: LooksState, look: LookState) => ({
  dx: look.x - state.player!.x,
  dy: look.y - state.player!.y,
});

test.describe('AC-3: Spear Dynamo, Dragon Training and Tension Relax looks', () => {
  test('AC-3: without the evolutions all three looks are hidden', async ({ page }) => {
    await openKnight(page);
    await step(page, 500);
    const looks = await looksOf(page);
    expect(looks.spearDynamo.visible).toBe(false);
    expect(looks.dragonTraining.visible).toBe(false);
    expect(looks.tensionRelax.visible).toBe(false);
  });

  test('AC-3: Spear Dynamo and Dragon Training are visible after their evolutions and follow the player', async ({
    page,
  }) => {
    await openKnight(page);
    await setSkillOn(page, false, 'bash');
    await takeToLevel5(page, ['twoHandQuicken', 'spearMastery', 'pecoPecoRide']);
    await pickEvolution(page, 'dragonTraining');
    let looks = await looksOf(page);
    expect(looks.spearDynamo.visible).toBe(false);
    expect(looks.dragonTraining.visible).toBe(true);
    await pickEvolution(page, 'spearDynamo');
    await step(page, FRAME_MS);
    looks = await looksOf(page);
    expect(looks.spearDynamo.visible).toBe(true);
    expect(looks.dragonTraining.visible).toBe(true);
    expect(looks.tensionRelax.visible).toBe(false);

    const standing = await read(page);
    const dynamoOffset = offsetOf(standing, standing.passiveLooks!.spearDynamo);
    const mountOffset = offsetOf(standing, standing.passiveLooks!.dragonTraining);
    // The ring is under the player and the mount at its feet: close to the player's x.
    expect(Math.abs(dynamoOffset.dx)).toBeLessThanOrEqual(1);
    expect(Math.abs(mountOffset.dx)).toBeLessThanOrEqual(1);

    await setMove(page, 1, 0);
    await step(page, 500);
    const moved = await read(page);
    expect(moved.player!.x).toBeGreaterThan(standing.player!.x + 20);
    const dynamoAfter = offsetOf(moved, moved.passiveLooks!.spearDynamo);
    const mountAfter = offsetOf(moved, moved.passiveLooks!.dragonTraining);
    expect(Math.abs(dynamoAfter.dx - dynamoOffset.dx)).toBeLessThanOrEqual(1);
    expect(Math.abs(dynamoAfter.dy - dynamoOffset.dy)).toBeLessThanOrEqual(1);
    expect(Math.abs(mountAfter.dx - mountOffset.dx)).toBeLessThanOrEqual(1);
    expect(Math.abs(mountAfter.dy - mountOffset.dy)).toBeLessThanOrEqual(1);
  });

  test('AC-3: Tension Relax is visible after 2 s unhurt, follows the player, and hides on a contact hit', async ({
    page,
  }) => {
    await openKnight(page);
    await setSkillOn(page, false, 'bash');
    await takeToLevel5(page, ['hpRecovery', 'swordMastery']);
    await pickEvolution(page, 'tensionRelax');
    await step(page, 2100);
    let state = await read(page);
    expect(state.passiveLooks!.tensionRelax.visible).toBe(true);
    const offset = offsetOf(state, state.passiveLooks!.tensionRelax);

    await setMove(page, 0, 1);
    await step(page, 300);
    state = await read(page);
    const after = offsetOf(state, state.passiveLooks!.tensionRelax);
    expect(Math.abs(after.dx - offset.dx)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.dy - offset.dy)).toBeLessThanOrEqual(1);
    await setMove(page, 0, 0);

    await setInvincible(page, false);
    const maxHp = state.player!.maxHp;
    expect(
      await spawnWithHp(page, 'walker', 1, { x: state.player!.x, y: state.player!.y }, 50),
    ).toBe(1);
    // Step frame by frame until the hit lands; the glow must be hidden on that very frame.
    let hurt: LooksState | null = null;
    for (let frame = 0; frame < 120 && hurt === null; frame++) {
      await step(page, FRAME_MS);
      const sample = await read(page);
      if (sample.player!.hp < maxHp - 5) hurt = sample;
    }
    expect(hurt, 'a contact hit landed').not.toBeNull();
    expect(hurt!.passiveLooks!.tensionRelax.visible).toBe(false);
  });

  test('AC-3: all looks are hidden after the run ends', async ({ page }) => {
    await openKnight(page);
    await setSkillOn(page, false, 'bash');
    await takeToLevel5(page, ['twoHandQuicken', 'spearMastery', 'pecoPecoRide']);
    await pickEvolution(page, 'dragonTraining');
    await pickEvolution(page, 'spearDynamo');
    await setInvincible(page, false);
    expect(await spawnWithHp(page, 'walker', 1, { x: 0, y: 0 }, HUGE_HP)).toBe(1);
    for (let elapsed = 0; elapsed < 60_000; elapsed += 1000) {
      await step(page, 1000);
      if ((await read(page)).scene === 'GameOver') break;
    }
    const ended = await read(page);
    expect(ended.scene).toBe('GameOver');
    expect(ended.passiveLooks!.spearDynamo.visible).toBe(false);
    expect(ended.passiveLooks!.dragonTraining.visible).toBe(false);
    expect(ended.passiveLooks!.tensionRelax.visible).toBe(false);
  });

  test('AC-3: Tension Relax glow is hidden after the run ends', async ({ page }) => {
    await openKnight(page);
    await setSkillOn(page, false, 'bash');
    await takeToLevel5(page, ['hpRecovery', 'swordMastery']);
    await pickEvolution(page, 'tensionRelax');
    await setInvincible(page, false);
    expect(await spawnWithHp(page, 'walker', 1, { x: 0, y: 0 }, HUGE_HP)).toBe(1);
    for (let elapsed = 0; elapsed < 90_000; elapsed += 1000) {
      await step(page, 1000);
      if ((await read(page)).scene === 'GameOver') break;
    }
    const ended = await read(page);
    expect(ended.scene).toBe('GameOver');
    expect(ended.passiveLooks!.tensionRelax.visible).toBe(false);
  });
});

/** Opens the Knight with Bash on and a rooted target at 60 px, optionally with Aura Blade. */
async function bashTint(page: Page, withAura: boolean): Promise<number | null> {
  await openKnight(page);
  if (withAura) {
    await takeToLevel5(page, ['swordMastery', 'twoHandQuicken']);
    await pickEvolution(page, 'auraBlade');
  }
  await spawnRootedAt(page, [{ type: 'walker', x: 60, y: 0 }]);
  await step(page, 1500);
  return (await read(page)).strikes!.swordTint;
}

/** Pierce Lv 1 (Bash off), optionally with Enchant Blade; returns the last thrust streak tint. */
async function pierceTint(page: Page, withEnchant: boolean): Promise<number | null> {
  await openKnight(page);
  await setSkillOn(page, false, 'bash');
  await takeUpgrade(page, 'pierce');
  if (withEnchant) {
    await takeToLevel5(page, ['spearMastery', 'swordMastery']);
    await pickEvolution(page, 'enchantBlade');
  }
  await spawnRootedAt(page, [{ type: 'walker', x: 120, y: 0 }]);
  await step(page, 2000);
  return (await read(page)).lines!.lastThrustTint;
}

/** Phantom Thrust (Pierce + Peco Peco Ride), optionally with Enchant Blade; last thrust tint. */
async function phantomTint(page: Page, withEnchant: boolean): Promise<number | null> {
  await openKnight(page);
  await setSkillOn(page, false, 'bash');
  await takeToLevel5(page, ['pierce', 'pecoPecoRide']);
  await pickEvolution(page, 'phantomThrust');
  if (withEnchant) {
    await takeToLevel5(page, ['swordMastery', 'spearMastery']);
    await pickEvolution(page, 'enchantBlade');
  }
  await spawnRootedAt(page, [{ type: 'walker', x: 120, y: 0 }]);
  await step(page, 2500);
  return (await read(page)).lines!.lastThrustTint;
}

test.describe('AC-4: Aura Blade and Enchant Blade tints', () => {
  test('AC-4: with Aura Blade a Bash hit reports the pale blue sword tint', async ({ page }) => {
    expect(await bashTint(page, true)).toBe(AURA_TINT);
  });

  test('AC-4: without Aura Blade the Bash look keeps its normal tint', async ({ page }) => {
    const tint = await bashTint(page, false);
    expect(tint).not.toBeNull();
    expect(tint).not.toBe(AURA_TINT);
  });

  test('AC-4: Aura Blade alone does not tint spear looks', async ({ page }) => {
    await openKnight(page);
    await setSkillOn(page, false, 'bash');
    await takeUpgrade(page, 'pierce');
    await takeToLevel5(page, ['swordMastery', 'twoHandQuicken']);
    await pickEvolution(page, 'auraBlade');
    await spawnRootedAt(page, [{ type: 'walker', x: 120, y: 0 }]);
    await step(page, 2000);
    const tint = (await read(page)).lines!.lastThrustTint;
    expect(tint).not.toBeNull();
    expect(tint).not.toBe(ENCHANT_TINT);
    expect(tint).not.toBe(AURA_TINT);
  });

  test('AC-4: with Enchant Blade a Pierce thrust streak reports violet', async ({ page }) => {
    expect(await pierceTint(page, true)).toBe(ENCHANT_TINT);
  });

  test('AC-4: without Enchant Blade a Pierce thrust streak keeps its normal tint', async ({
    page,
  }) => {
    const tint = await pierceTint(page, false);
    expect(tint).not.toBeNull();
    expect(tint).not.toBe(ENCHANT_TINT);
  });

  test('AC-4: with Enchant Blade a thrown Spear Boomerang reports violet, without it the normal tint', async ({
    page,
  }) => {
    const throwTint = async (withEnchant: boolean): Promise<number | null> => {
      await openKnight(page);
      await setSkillOn(page, false, 'bash');
      await takeUpgrade(page, 'spearBoomerang');
      if (withEnchant) {
        await takeToLevel5(page, ['spearMastery', 'swordMastery']);
        await pickEvolution(page, 'enchantBlade');
      }
      await spawnRootedAt(page, [{ type: 'walker', x: 150, y: 0 }]);
      await step(page, 2500);
      return (await read(page)).bounces!.lastTint;
    };
    const plain = await throwTint(false);
    expect(plain).not.toBeNull();
    expect(plain).not.toBe(ENCHANT_TINT);
    expect(await throwTint(true)).toBe(ENCHANT_TINT);
  });

  test('AC-4: Phantom Thrust keeps its own pale violet with Enchant Blade', async ({ page }) => {
    const plain = await phantomTint(page, false);
    expect(plain).not.toBeNull();
    expect(plain).not.toBe(ENCHANT_TINT);
    expect(await phantomTint(page, true)).toBe(plain);
  });
});
