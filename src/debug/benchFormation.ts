import type Phaser from 'phaser';
import type { GameScene } from '../run/GameScene';
import type { Vec2 } from '../shared/vec2';
import type { BenchBuild } from './benchBuilds';

// Where the bench's walkers stand: a formation around the player, and the Swordman build's
// habit of putting them back in reach.

const ENEMIES_PER_RING = 30;
const FIRST_RING_RADIUS = 150;
const RING_SPACING = 60;
/** Walkers placed on the inner ring, inside the reach of Magnum Break L5 (120 px) and Sight L5 (112 px). */
const INNER_RING_ENEMIES = 12;
const INNER_RING_RADIUS = 100;
/** The Swordman build's inner ring sits inside Bash's 70 px reach (centre to centre) and still inside Magnum Break's and Provoke's. */
const SWORDMAN_INNER_RING_RADIUS = 50;

/**
 * Offset of formation slot `index` from the formation centre: ring = floor(index / 30),
 * radius 150 + 60 * ring, angle 2 pi * (index mod 30) / 30. No RNG, so every bench run starts
 * identically. `runBench` adds the player position to centre the formation on the player.
 */
export function benchFormationPoint(index: number, out: Vec2): Vec2 {
  const ring = Math.floor(index / ENEMIES_PER_RING);
  const radius = FIRST_RING_RADIUS + RING_SPACING * ring;
  const angle = (2 * Math.PI * (index % ENEMIES_PER_RING)) / ENEMIES_PER_RING;
  out.x = radius * Math.cos(angle);
  out.y = radius * Math.sin(angle);
  return out;
}

/** Inner ring radius in px of a build. */
function innerRingRadius(build: BenchBuild): number {
  return build === 'swordman' ? SWORDMAN_INNER_RING_RADIUS : INNER_RING_RADIUS;
}

/** Offset from the formation centre of pool slot `slot`: the first walkers on the inner ring, the rest in the formation. */
export function walkerPoint(slot: number, build: BenchBuild, out: Vec2): Vec2 {
  if (slot < INNER_RING_ENEMIES) return innerRingPoint(slot, innerRingRadius(build), out);
  return benchFormationPoint(slot - INNER_RING_ENEMIES, out);
}

/** Puts every active walker back on its own point around (centreX, centreY), at rest. Untimed: called between frames. */
export function putWalkersBack(
  scene: GameScene,
  build: BenchBuild,
  point: Vec2,
  centre: Vec2,
): void {
  const members = scene.enemies.members();
  for (let slot = 0; slot < members.length; slot++) {
    const walker = members[slot]!;
    if (!walker.active) continue;
    walkerPoint(slot, build, point);
    (walker.body as Phaser.Physics.Arcade.Body).reset(centre.x + point.x, centre.y + point.y);
  }
}

/** Offset of inner-ring slot `index` (of INNER_RING_ENEMIES) from the formation centre. No RNG. */
function innerRingPoint(index: number, radius: number, out: Vec2): Vec2 {
  const angle = (2 * Math.PI * index) / INNER_RING_ENEMIES;
  out.x = radius * Math.cos(angle);
  out.y = radius * Math.sin(angle);
  return out;
}
