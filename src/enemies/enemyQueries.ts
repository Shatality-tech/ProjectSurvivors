import type Phaser from 'phaser';
import type { EnemyId } from '../data/enemies';
import type { Enemy } from './Enemy';
import type { ChargePhase } from './rules/chargeBehaviour';
import type { EnemySystem } from './EnemySystem';

/**
 * Read-only snapshots of the enemy pool for `window.__test.state()`. They allocate, so game code
 * never calls them from `update()`. Regular enemies are the first `totalCount()` pool members; the
 * boss slot follows them.
 */

/** One entry of `state().enemyList`. */
export interface EnemyListEntry {
  type: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  fuses: number;
  scale: number;
  /** Charge cycle phase; chasers are always `chase`. */
  phase: ChargePhase;
  /** Body velocity in px/s. */
  vx: number;
  vy: number;
  /** True for a crossing swarm member. */
  crossing: boolean;
  /** True for a wave event member. */
  fromEvent: boolean;
}

/** Active regular enemies in slot order (the order `EnemySystem.activeRegularAt` uses). */
export function activeEnemyList(enemies: EnemySystem): EnemyListEntry[] {
  const list: EnemyListEntry[] = [];
  const members = enemies.members();
  for (let i = 0; i < enemies.totalCount(); i++) {
    const enemy = members[i]!;
    if (!enemy.active) continue;
    const body = enemy.body as Phaser.Physics.Arcade.Body;
    list.push({
      type: enemy.def.id,
      x: enemy.x,
      y: enemy.y,
      hp: enemy.hp,
      maxHp: enemy.maxHp,
      fuses: enemy.fuses,
      scale: enemy.scaleX,
      phase: enemy.charge.phase,
      vx: body.velocity.x,
      vy: body.velocity.y,
      crossing: enemy.crossing,
      fromEvent: enemy.fromEvent,
    });
  }
  return list;
}

/** Art and body data of one active enemy, for `state().art`. */
export interface EnemyArtInfo {
  kind: EnemyId;
  x: number;
  y: number;
  texture: string;
  displayWidth: number;
  rotation: number;
  flipX: boolean;
  /** The body's halfWidth (what Arcade uses for circle overlap). */
  radius: number;
  centreOffset: number;
}

/** Art and body data of every active enemy, regular and boss. */
export function enemyArtList(enemies: EnemySystem): EnemyArtInfo[] {
  const list: EnemyArtInfo[] = [];
  const members: readonly Enemy[] = enemies.members();
  for (let i = 0; i < members.length; i++) {
    const enemy = members[i]!;
    if (!enemy.active) continue;
    const body = enemy.body as Phaser.Physics.Arcade.Body;
    list.push({
      kind: enemy.def.id,
      x: enemy.x,
      y: enemy.y,
      texture: enemy.texture.key,
      displayWidth: enemy.displayWidth,
      rotation: enemy.rotation,
      flipX: enemy.flipX,
      radius: body.halfWidth,
      centreOffset: Math.hypot(body.center.x - enemy.x, body.center.y - enemy.y),
    });
  }
  return list;
}

/** Regular enemies alive by role (a stage's tarou counts as walker, thiefBug as swarmer). */
export function countEnemiesByType(enemies: EnemySystem): {
  walker: number;
  swarmer: number;
  brute: number;
} {
  const counts = { walker: 0, swarmer: 0, brute: 0 };
  const members = enemies.members();
  for (let i = 0; i < enemies.totalCount(); i++) {
    const enemy = members[i]!;
    if (!enemy.active) continue;
    const role = enemy.def.role;
    if (role !== 'boss') counts[role]++;
  }
  return counts;
}

/** Largest distance of an active regular enemy from (playerX, playerY); 0 when none. */
export function maxEnemyDistance(enemies: EnemySystem, playerX: number, playerY: number): number {
  let maxDistance = 0;
  const members = enemies.members();
  for (let i = 0; i < enemies.totalCount(); i++) {
    const enemy = members[i]!;
    if (!enemy.active) continue;
    const distance = Math.hypot(enemy.x - playerX, enemy.y - playerY);
    if (distance > maxDistance) maxDistance = distance;
  }
  return maxDistance;
}
