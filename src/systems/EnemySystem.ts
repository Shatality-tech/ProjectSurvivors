import Phaser from 'phaser';
import { ENEMIES, type EnemyId } from '../data/enemies';
import { WORLD } from '../data/world';
import { registerPool } from '../debug/debugStats';
import { Enemy } from '../entities/Enemy';
import type { Player } from '../entities/Player';
import { chaseVelocity, isBeyondRadius, pointOnRing } from '../logic/enemyMotion';
import type { Vec2 } from '../logic/movement';
import { gameRng } from '../util/rng';

/** Owns the enemy pool: spawning, chasing the player and recycling enemies that fall too far behind. */
export class EnemySystem {
  readonly group: Phaser.Physics.Arcade.Group;
  /** Enemies moved back to the spawn ring for being beyond the recycle radius this run. */
  recycledCount = 0;
  /** Life id given to the next spawn (starts at 1; 0 means never spawned). */
  private nextLifeId = 1;
  private readonly scratch: Vec2 = { x: 0, y: 0 };

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    poolSize: number,
  ) {
    this.group = scene.physics.add.group({ classType: Enemy, maxSize: poolSize });
    // Two loops on purpose: a get-then-release loop would hand back the same member every time.
    for (let i = 0; i < poolSize; i++) {
      this.group.create(0, 0, 'enemy-walker', undefined, false, false);
    }
    const members = this.group.getChildren() as Enemy[];
    for (let i = 0; i < members.length; i++) members[i]!.release();
    registerPool({
      name: 'enemies',
      active: () => this.group.countActive(true),
      total: () => this.group.getLength(),
    });
  }

  /** First inactive member spawned at (x, y) with `hp` (default the type's HP); null when the pool is full. */
  spawnAt(id: EnemyId, x: number, y: number, hp?: number): Enemy | null {
    const enemy = this.group.getFirstDead(false) as Enemy | null;
    if (enemy === null) return null;
    enemy.spawn(ENEMIES[id], x, y, hp);
    enemy.lifeId = this.nextLifeId++;
    return enemy;
  }

  /** spawnAt on the spawn ring around the player, at a seeded random angle. */
  spawnOnRing(id: EnemyId): Enemy | null {
    const angle = gameRng().float(0, Math.PI * 2);
    const point = pointOnRing(
      this.player.x,
      this.player.y,
      WORLD.spawnRingRadius,
      angle,
      this.scratch,
    );
    return this.spawnAt(id, point.x, point.y);
  }

  /**
   * Runs on PRE_UPDATE (Arcade integrates velocity right after). For each active enemy: beyond the
   * recycle radius moves it onto the ring first, then points its velocity at the player.
   */
  update(): void {
    const playerX = this.player.x;
    const playerY = this.player.y;
    const members = this.group.getChildren() as Enemy[];
    for (let i = 0; i < members.length; i++) {
      const enemy = members[i]!;
      if (!enemy.active) continue;
      if (isBeyondRadius(enemy.x, enemy.y, playerX, playerY, WORLD.recycleRadius)) {
        const angle = gameRng().float(0, Math.PI * 2);
        const point = pointOnRing(playerX, playerY, WORLD.spawnRingRadius, angle, this.scratch);
        enemy.body!.reset(point.x, point.y);
        enemy.hp = enemy.def.hp; // a recycled enemy comes back with full HP
        this.recycledCount++;
      }
      chaseVelocity(enemy.x, enemy.y, playerX, playerY, enemy.def.speed, this.scratch);
      enemy.setVelocity(this.scratch.x, this.scratch.y);
    }
  }

  /** Removes a killed enemy from play. */
  kill(enemy: Enemy): void {
    enemy.release();
  }

  /** The pool members (live array, no copy): targeting reads it every frame. */
  members(): readonly Enemy[] {
    return this.group.getChildren() as Enemy[];
  }

  /** Number of enemies alive. */
  activeCount(): number {
    return this.group.countActive(true);
  }

  /** Pool size. */
  totalCount(): number {
    return this.group.getLength();
  }

  /** Largest distance of an active enemy from the player; 0 when none. For `state()` only. */
  maxDistanceFromPlayer(): number {
    let maxDistance = 0;
    const members = this.group.getChildren() as Enemy[];
    for (let i = 0; i < members.length; i++) {
      const enemy = members[i]!;
      if (!enemy.active) continue;
      const distance = Math.hypot(enemy.x - this.player.x, enemy.y - this.player.y);
      if (distance > maxDistance) maxDistance = distance;
    }
    return maxDistance;
  }

  /** Called from the scene's SHUTDOWN. Phaser already destroys the group; this is a harmless no-op guard. */
  destroy(): void {
    this.group.destroy(false);
  }
}
