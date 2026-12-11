import { type Page } from '@playwright/test';
import { expect, test } from './helpers/test';
import {
  collectErrors,
  open,
  setMove,
  setPickup,
  setSkills,
  spawn,
  state,
  step,
} from './helpers/runHooks';
import { setSkillOn, takeUpgrade } from './helpers/loadout';

// Slice 11 (docs/slices/11-art.md). Assumes the top-level state().art described in the plan.

type Kind = 'player' | 'walker' | 'swarmer' | 'brute' | 'boss' | 'orbitBlade';
interface ArtSprite {
  kind: Kind;
  x: number;
  y: number;
  texture: string;
  sourceFrame: number;
  displayWidth: number;
  rotation: number;
  flipX: boolean;
  facing: 'left' | 'right' | null;
}
interface ArtBody {
  kind: Exclude<Kind, 'orbitBlade'>;
  radius: number;
  centreOffset: number;
}
interface ArtState {
  sheetFrames: number;
  nearest: boolean;
  cameraRoundPixels: boolean;
  sprites: ArtSprite[];
  bodies: ArtBody[];
  groundSample: number;
}

const readArt = (page: Page): Promise<ArtState> =>
  page.evaluate(() => {
    const s = window.__test!.state() as unknown as { art: ArtState | null };
    if (s.art === null) throw new Error('state().art is null');
    return s.art;
  });

const RADIUS: Record<string, number> = { player: 14, walker: 14, swarmer: 10, brute: 22, boss: 40 };
const EXPECTED: Record<Kind, { texture: string; frame: number; width: number }> = {
  player: { texture: 'player', frame: 84, width: 32 },
  walker: { texture: 'enemy-walker', frame: 108, width: 32 },
  swarmer: { texture: 'enemy-swarmer', frame: 121, width: 24 },
  brute: { texture: 'enemy-brute', frame: 109, width: 48 },
  boss: { texture: 'enemy-boss', frame: 110, width: 80 },
  orbitBlade: { texture: 'orbit-blade', frame: 104, width: 28 },
};
const ONE_DEGREE = Math.PI / 180;

/** Common setup: seed 1, no spawner, no gem pickup, player idle at (0, 0). */
async function setup(page: Page): Promise<void> {
  await open(page, '?test=1&seed=1');
  await setPickup(page, false);
}

/** AC-3 / AC-4 setup: Bolt and Pulse off, Orbit taken, one of each enemy at 300 px, one step. */
async function setupFullScene(page: Page): Promise<ArtState> {
  await setup(page);
  await setSkillOn(page, false, 'fireBolt');
  await setSkillOn(page, false, 'magnumBreak');
  await takeUpgrade(page, 'sight');
  expect(await spawn(page, 'walker', 1, { x: 300, y: 0 })).toBe(1);
  expect(await spawn(page, 'swarmer', 1, { x: -300, y: 0 })).toBe(1);
  expect(await spawn(page, 'brute', 1, { x: 0, y: 300 })).toBe(1);
  expect(await spawn(page, 'boss', 1, { x: 0, y: -300 })).toBe(1);
  await step(page, 100);
  return readArt(page);
}

const spriteOf = (art: ArtState, kind: Kind): ArtSprite => {
  const found = art.sprites.filter((sprite) => sprite.kind === kind);
  expect(found, `sprites of kind ${kind}`).toHaveLength(1);
  return found[0]!;
};

const bladesOf = (art: ArtState): ArtSprite[] =>
  art.sprites.filter((sprite) => sprite.kind === 'orbitBlade');

const TWO_PI = Math.PI * 2;
/** Smallest absolute difference between two angles in radians, modulo 2 pi. */
const angleDiff = (a: number, b: number): number => {
  const d = (((a - b) % TWO_PI) + TWO_PI) % TWO_PI;
  return Math.min(d, TWO_PI - d);
};

/** Asserts every blade points away from the player: rotation = atan2(dy, dx) + pi/2 (mod 2 pi, 1 degree). */
function expectBladesPointOutward(art: ArtState): void {
  const player = spriteOf(art, 'player');
  for (const blade of bladesOf(art)) {
    const expected = Math.atan2(blade.y - player.y, blade.x - player.x) + Math.PI / 2;
    expect(angleDiff(blade.rotation, expected)).toBeLessThanOrEqual(ONE_DEGREE);
  }
}

/** Steps one frame at a time until `kills` reaches `target`. */
async function stepUntilKills(page: Page, target: number): Promise<number> {
  let kills = (await state(page)).kills;
  for (let frame = 0; frame < 400 && kills < target; frame++) {
    await step(page, 17);
    kills = (await state(page)).kills;
  }
  return kills;
}

test.describe('AC-2: the sheet loads in the built game', () => {
  test('AC-2: 132 sheet frames, NEAREST art textures, roundPixels camera, no console errors', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await setup(page);
    const art = await readArt(page);
    expect(art.sheetFrames).toBe(132);
    expect(art.nearest).toBe(true);
    expect(art.cameraRoundPixels).toBe(true);
    await step(page, 500);
    expect(errors).toEqual([]);
  });
});

test.describe('AC-3: every entity shows its sprite', () => {
  test('AC-3: player, each enemy and the Orbit blade use their sheet frame and drawn size', async ({
    page,
  }) => {
    const art = await setupFullScene(page);
    for (const kind of ['player', 'walker', 'swarmer', 'brute', 'boss'] as const) {
      const sprite = spriteOf(art, kind);
      expect(sprite.texture, kind).toBe(EXPECTED[kind].texture);
      expect(sprite.sourceFrame, kind).toBe(EXPECTED[kind].frame);
      expect(sprite.displayWidth, kind).toBe(EXPECTED[kind].width);
    }
    const blades = bladesOf(art);
    expect(blades.length).toBeGreaterThanOrEqual(1);
    for (const blade of blades) {
      expect(blade.texture).toBe('orbit-blade');
      expect(blade.sourceFrame).toBe(104);
      expect(blade.displayWidth).toBe(28);
    }
    expect(art.sprites).toHaveLength(5 + blades.length);
  });

  test('AC-3: each blade points away from the player (rotation = angle + pi/2, within 1 degree)', async ({
    page,
  }) => {
    const art = await setupFullScene(page);
    expect(bladesOf(art).length).toBeGreaterThanOrEqual(1);
    expectBladesPointOutward(art);
  });

  test('AC-3: blade rotation keeps tracking after the blades have turned', async ({ page }) => {
    await setupFullScene(page);
    await step(page, 700);
    expectBladesPointOutward(await readArt(page));
  });

  test('AC-3: with Orbit L2 both blades use the blade art and point outward', async ({ page }) => {
    await setup(page);
    await setSkillOn(page, false, 'fireBolt');
    await setSkillOn(page, false, 'magnumBreak');
    await takeUpgrade(page, 'sight');
    await takeUpgrade(page, 'sight');
    await step(page, 100);
    const art = await readArt(page);
    expect(bladesOf(art)).toHaveLength(2);
    for (const blade of bladesOf(art)) expect(blade.sourceFrame).toBe(104);
    expectBladesPointOutward(art);
  });

  test('AC-3: pool reuse, a recycled walker slot spawned as a brute shows the brute art and radius 22', async ({
    page,
  }) => {
    await setup(page);
    // Bolt stays on until the walkers are dead (one 10-damage hit each).
    for (const x of [100, 120, 140]) {
      expect(await spawn(page, 'walker', 1, { x, y: 0 })).toBe(1);
    }
    expect(await stepUntilKills(page, 3)).toBe(3);
    await setSkillOn(page, false, 'fireBolt');
    expect(await spawn(page, 'brute', 1, { x: 300, y: 0 })).toBe(1);
    await step(page, 17);
    const art = await readArt(page);
    const brute = spriteOf(art, 'brute');
    expect(brute.texture).toBe('enemy-brute');
    expect(brute.sourceFrame).toBe(109);
    expect(brute.displayWidth).toBe(48);
    const body = art.bodies.find((entry) => entry.kind === 'brute');
    expect(body).toBeDefined();
    expect(body!.radius).toBe(22);
    expect(art.sprites.filter((sprite) => sprite.kind === 'walker')).toHaveLength(0);
  });
});

test.describe('AC-4: hitboxes are unchanged', () => {
  test('AC-4: body radius equals the data radius and the body is centred on the sprite', async ({
    page,
  }) => {
    const art = await setupFullScene(page);
    for (const kind of ['player', 'walker', 'swarmer', 'brute', 'boss'] as const) {
      const body = art.bodies.find((entry) => entry.kind === kind);
      expect(body, kind).toBeDefined();
      expect(body!.radius, kind).toBe(RADIUS[kind]);
      expect(body!.centreOffset, kind).toBeLessThanOrEqual(0.5);
    }
    expect(art.bodies).toHaveLength(5);
  });

  test('AC-4: radii and centring hold while everything moves', async ({ page }) => {
    await setupFullScene(page);
    await setMove(page, 1, 1);
    await step(page, 700);
    const art = await readArt(page);
    expect(art.bodies.length).toBeGreaterThanOrEqual(5);
    for (const body of art.bodies) {
      expect(body.radius, body.kind).toBe(RADIUS[body.kind]);
      expect(body.centreOffset, body.kind).toBeLessThanOrEqual(0.5);
    }
  });

  test('AC-4: an Orbit blade still hits on circle contact (walker on the blade path takes 8 damage)', async ({
    page,
  }) => {
    await setup(page);
    await setSkillOn(page, false, 'fireBolt');
    await takeUpgrade(page, 'sight');
    // Blade starts at +x, 70 px from the player (slice 07 AC-3).
    expect(await spawn(page, 'walker', 1, { x: 70, y: 0 })).toBe(1);
    await step(page, 100);
    const s = (await state(page)) as unknown as { enemyList: { type: string; hp: number }[] };
    const walker = s.enemyList.find((enemy) => enemy.type === 'walker');
    expect(walker).toBeDefined();
    expect(walker!.hp).toBeCloseTo(2, 6);
  });
});

test.describe('AC-5: facing', () => {
  const playerFacing = async (page: Page): Promise<'left' | 'right' | null> =>
    spriteOf(await readArt(page), 'player').facing;

  test('AC-5: the player faces the way it walks and keeps the facing on vertical moves', async ({
    page,
  }) => {
    await setup(page);
    await setSkills(page, false);
    await step(page, 17);

    await setMove(page, -1, 0);
    await step(page, 200);
    expect(await playerFacing(page)).toBe('left');

    await setMove(page, 1, 0);
    await step(page, 200);
    expect(await playerFacing(page)).toBe('right');

    await setMove(page, 0, 1);
    await step(page, 200);
    expect(await playerFacing(page)).toBe('right');

    await setMove(page, -1, 1);
    await step(page, 200);
    expect(await playerFacing(page)).toBe('left');
  });

  test('AC-5: left and right facing differ in flipX', async ({ page }) => {
    await setup(page);
    await setSkills(page, false);
    await step(page, 17);
    await setMove(page, -1, 0);
    await step(page, 200);
    const left = spriteOf(await readArt(page), 'player');
    await setMove(page, 1, 0);
    await step(page, 200);
    const right = spriteOf(await readArt(page), 'player');
    expect(left.facing).toBe('left');
    expect(right.facing).toBe('right');
    expect(left.flipX).not.toBe(right.flipX);
  });

  test('AC-5: a vertical-only move from rest keeps the facing', async ({ page }) => {
    await setup(page);
    await setSkills(page, false);
    await step(page, 17);
    const before = await playerFacing(page);
    expect(before === 'left' || before === 'right').toBe(true);
    await setMove(page, 0, -1);
    await step(page, 200);
    expect(await playerFacing(page)).toBe(before);
  });

  test('AC-5: blades report facing null', async ({ page }) => {
    const art = await setupFullScene(page);
    expect(bladesOf(art).length).toBeGreaterThanOrEqual(1);
    for (const blade of bladesOf(art)) expect(blade.facing).toBeNull();
  });

  test('AC-5: a walker at (200, 0) faces left', async ({ page }) => {
    await setup(page);
    await setSkills(page, false);
    expect(await spawn(page, 'walker', 1, { x: 200, y: 0 })).toBe(1);
    await step(page, 100);
    expect(spriteOf(await readArt(page), 'walker').facing).toBe('left');
  });

  test('AC-5: a walker at (-200, 0) faces right', async ({ page }) => {
    await setup(page);
    await setSkills(page, false);
    expect(await spawn(page, 'walker', 1, { x: -200, y: 0 })).toBe(1);
    await step(page, 100);
    expect(spriteOf(await readArt(page), 'walker').facing).toBe('right');
  });

  test('AC-5: swarmer and brute face the player from either side (facesRight differs per type)', async ({
    page,
  }) => {
    await setup(page);
    await setSkills(page, false);
    await spawn(page, 'swarmer', 1, { x: 200, y: 0 });
    await spawn(page, 'brute', 1, { x: -200, y: 0 });
    await step(page, 100);
    const art = await readArt(page);
    expect(spriteOf(art, 'swarmer').facing).toBe('left');
    expect(spriteOf(art, 'brute').facing).toBe('right');
  });

  test('AC-5: an enemy straight below the player (inside the dead zone) keeps a valid facing', async ({
    page,
  }) => {
    await setup(page);
    await setSkills(page, false);
    await spawn(page, 'boss', 1, { x: 0, y: 250 });
    await step(page, 100);
    const facing = spriteOf(await readArt(page), 'boss').facing;
    expect(facing === 'left' || facing === 'right').toBe(true);
  });

  test('AC-5: a recycled enemy slot faces the player after respawn on the other side', async ({
    page,
  }) => {
    await setup(page);
    // Bolt on: kill a walker on the right, then spawn one on the left.
    await spawn(page, 'walker', 1, { x: 100, y: 0 });
    expect(await stepUntilKills(page, 1)).toBe(1);
    await setSkills(page, false);
    await spawn(page, 'walker', 1, { x: -200, y: 0 });
    await step(page, 100);
    expect(spriteOf(await readArt(page), 'walker').facing).toBe('right');
  });
});

test.describe('AC-7: recoloured ground', () => {
  test('AC-7: the stage 1 ground texture is the culvert floor (pack colour)', async ({ page }) => {
    await setup(page);
    const art = await readArt(page);
    // Slice 15: stage 1 is the culvert, whose floor keeps the pack's own colour (GROUND_RECOLORS.culvert is empty).
    expect(art.groundSample).toBe(0x763b36);
  });
});

interface ArtProjectile {
  texture: string;
  displayWidth: number;
  displayHeight: number;
  rotation: number;
  vx: number;
  vy: number;
  bodyRadius: number;
  centreOffset: number;
}

const readProjectiles = (page: Page): Promise<ArtProjectile[]> =>
  page.evaluate(() => {
    const s = window.__test!.state() as unknown as {
      art: { projectiles: ArtProjectile[] } | null;
    };
    if (s.art === null) throw new Error('state().art is null');
    return s.art.projectiles;
  });

/** Orbit and Pulse off, one walker at `at`, small steps until a projectile is active. */
async function firstShot(page: Page, at: { x: number; y: number }): Promise<ArtProjectile> {
  await setup(page);
  await setSkillOn(page, false, 'sight');
  await setSkillOn(page, false, 'magnumBreak');
  expect(await spawn(page, 'walker', 1, at)).toBe(1);
  let projectiles: ArtProjectile[] = [];
  for (let frame = 0; frame < 200 && projectiles.length === 0; frame++) {
    await step(page, 17);
    projectiles = await readProjectiles(page);
  }
  expect(projectiles.length, 'a projectile became active').toBeGreaterThan(0);
  return projectiles[0]!;
}

test.describe('AC-8: Fireball', () => {
  test('AC-8: the HUD skill line reads Fireball 1 at run start', async ({ page }) => {
    await setup(page);
    const hud = await page.evaluate(
      () => (window.__test!.state() as unknown as { hud: { skills: string[] } | null }).hud,
    );
    expect(hud!.skills).toEqual(['Fire Bolt 1']);
  });

  test('AC-8: first shot at a walker on the right: texture, size, body and rotation', async ({
    page,
  }) => {
    const shot = await firstShot(page, { x: 200, y: 0 });
    expect(shot.texture).toBe('projectile-fireBolt');
    expect(shot.displayWidth).toBe(16);
    expect(shot.displayHeight).toBe(12);
    expect(shot.bodyRadius).toBe(4);
    expect(shot.centreOffset).toBeLessThanOrEqual(0.5);
    expect(angleDiff(shot.rotation, Math.atan2(shot.vy, shot.vx))).toBeLessThanOrEqual(ONE_DEGREE);
  });

  test('AC-8: a walker above (0, -200) gives rotation of about -90 degrees', async ({ page }) => {
    const shot = await firstShot(page, { x: 0, y: -200 });
    expect(shot.texture).toBe('projectile-fireBolt');
    expect(shot.bodyRadius).toBe(4);
    expect(shot.centreOffset).toBeLessThanOrEqual(0.5);
    expect(angleDiff(shot.rotation, -Math.PI / 2)).toBeLessThanOrEqual(ONE_DEGREE);
    expect(angleDiff(shot.rotation, Math.atan2(shot.vy, shot.vx))).toBeLessThanOrEqual(ONE_DEGREE);
  });

  test('AC-8: a walker on the left flies head first (rotation about 180 degrees)', async ({
    page,
  }) => {
    const shot = await firstShot(page, { x: -200, y: 0 });
    expect(angleDiff(shot.rotation, Math.PI)).toBeLessThanOrEqual(ONE_DEGREE);
  });
});
