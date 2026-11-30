import Phaser from 'phaser';
import { ENEMY_ART } from '../data/art';
import { ENEMIES, type EnemyId } from '../data/enemies';
import { WORLD } from '../data/world';
import { registerPool } from '../shared/poolRegistry';
import { Enemy } from './Enemy';
import type { Player } from '../player/Player';
import { faceFlipX } from '../player/rules/facing';
import { chaseVelocity, isBeyondRadius, pointOnRing } from './rules/enemyMotion';
import type { Vec2 } from '../shared/vec2';
import { gameRng } from '../shared/rng';

/** Owns the enemy pool: spawning, chasing the player and recycling enemies that fall too far behind. */
export class EnemySystem {
  readonly group: Phaser.Physics.Arcade.Group;
  /** Enemies moved back to the spawn ring for being beyond the recycle radius this run. */
  recycledCount = 0;
  /** Times the boss was spawned this run (scheduled or by the test hook). */
  bossSpawns = 0;
  /** Times the boss was moved back to the spawn ring for being beyond the recycle radius. */
  bossRecycledCount = 0;
  /** The reserved extra pool member only the boss uses (regular spawns never take it). */
  private readonly bossSlot: Enemy;
  /** Number of regular slots: pool members 0..regularPoolSize-1. */
  private readonly regularPoolSize: number;
  /** Index of the boss slot in `members()`, computed and verified once in the constructor. */
  private readonly bossSlotIndex: number;
  /** Life id given to the next spawn (starts at 1; 0 means never spawned). */
  private nextLifeId = 1;
  private readonly scratch: Vec2 = { x: 0, y: 0 };

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    poolSize: number,
  ) {
    this.regularPoolSize = poolSize;
    // One extra member after the regular slots is reserved for the boss, so the boss is never
    // limited by (nor takes a slot from) the regular enemy cap.
    this.group = scene.physics.add.group({ classType: Enemy, maxSize: poolSize + 1 });
    // Two loops on purpose: a get-then-release loop would hand back the same member every time.
    for (let i = 0; i < poolSize + 1; i++) {
      this.group.create(0, 0, 'enemy-walker', undefined, false, false);
    }
    const members = this.group.getChildren() as Enemy[];
    for (let i = 0; i < members.length; i++) members[i]!.release();
    this.bossSlot = members[poolSize]!;
    this.bossSlotIndex = members.indexOf(this.bossSlot);
    // Catch a reordering of the group's children here, once, instead of silently targeting a walker.
    if (members[this.bossSlotIndex] !== this.bossSlot || this.bossSlotIndex !== poolSize) {
      throw new Error('EnemySystem: boss slot is not the last pool member');
    }
    registerPool({
      name: 'enemies',
      active: () => this.activeCount(),
      total: () => this.totalCount(),
    });
    registerPool({
      name: 'boss',
      active: () => (this.bossAlive() ? 1 : 0),
      total: () => 1,
    });
  }

  /**
   * Spawns an enemy of type `id` at (x, y) with `hp` (default the type's HP). The boss uses its
   * reserved slot and returns null while it is alive; other types take the first inactive regular
   * slot and return null when all are active.
   */
  spawnAt(id: EnemyId, x: number, y: number, hp?: number): Enemy | null {
    let enemy: Enemy | null = null;
    if (id === 'boss') {
      if (this.bossSlot.active) return null;
      enemy = this.bossSlot;
      this.bossSpawns++;
    } else {
      // Own loop, not getFirstDead: that could hand out the boss slot.
      const members = this.group.getChildren() as Enemy[];
      for (let i = 0; i < this.regularPoolSize; i++) {
        if (!members[i]!.active) {
          enemy = members[i]!;
          break;
        }
      }
    }
    if (enemy === null) return null;
    enemy.spawn(ENEMIES[id], x, y, hp);
    // Face the player now: a spawn after this frame's update() would otherwise draw the tile default once.
    enemy.setFlipX(faceFlipX(this.player.x - x, ENEMY_ART[id].facesRight, false));
    enemy.lifeId = this.nextLifeId++;
    return enemy;
  }

  /** spawnAt on the spawn ring around the player, at a seeded random angle. */
  spawnOnRing(id: EnemyId): Enemy | null {
    const angle = gameRng('spawns').float(0, Math.PI * 2);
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
        const angle = gameRng('spawns').float(0, Math.PI * 2);
        const point = pointOnRing(playerX, playerY, WORLD.spawnRingRadius, angle, this.scratch);
        enemy.body!.reset(point.x, point.y);
        if (enemy === this.bossSlot) {
          this.bossRecycledCount++; // the boss keeps its HP, or kiting would reset the fight
        } else {
          enemy.hp = enemy.def.hp; // a recycled enemy comes back with full HP
          this.recycledCount++;
        }
      }
      chaseVelocity(enemy.x, enemy.y, playerX, playerY, enemy.def.speed, this.scratch);
      enemy.setVelocity(this.scratch.x, this.scratch.y);
      enemy.setFlipX(faceFlipX(playerX - enemy.x, ENEMY_ART[enemy.def.id].facesRight, enemy.flipX));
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

  /** Number of regular enemies alive (the boss slot is not counted). */
  activeCount(): number {
    const members = this.group.getChildren() as Enemy[];
    let count = 0;
    for (let i = 0; i < this.regularPoolSize; i++) {
      if (members[i]!.active) count++;
    }
    return count;
  }

  /** Number of regular slots (the boss slot is not counted). */
  totalCount(): number {
    return this.regularPoolSize;
  }

  /** Active regular enemies in slot order. Allocates: for `state()` only. */
  activeList(): { type: string; x: number; y: number; hp: number }[] {
    const list: { type: string; x: number; y: number; hp: number }[] = [];
    const members = this.group.getChildren() as Enemy[];
    for (let i = 0; i < this.regularPoolSize; i++) {
      const enemy = members[i]!;
      if (enemy.active) list.push({ type: enemy.def.id, x: enemy.x, y: enemy.y, hp: enemy.hp });
    }
    return list;
  }

  /**
   * Art and body data of every active enemy (regular and boss) for `state().art`. Allocates:
   * `state()` only. `radius` is the body's halfWidth (what Arcade uses for circle overlap).
   */
  artList(): {
    kind: EnemyId;
    x: number;
    y: number;
    texture: string;
    displayWidth: number;
    rotation: number;
    flipX: boolean;
    radius: number;
    centreOffset: number;
  }[] {
    const list = [];
    const members = this.group.getChildren() as Enemy[];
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

  /** Regular enemies alive by type. Allocates: for `state()` only. */
  countByType(): { walker: number; swarmer: number; brute: number } {
    const counts = { walker: 0, swarmer: 0, brute: 0 };
    const members = this.group.getChildren() as Enemy[];
    for (let i = 0; i < this.regularPoolSize; i++) {
      const enemy = members[i]!;
      if (!enemy.active) continue;
      const id = enemy.def.id;
      if (id === 'walker' || id === 'swarmer' || id === 'brute') counts[id]++;
    }
    return counts;
  }

  /** True while the boss is alive. */
  bossAlive(): boolean {
    return this.bossSlot.active;
  }

  /** The boss's reserved pool member (inactive until it spawns). */
  get boss(): Enemy {
    return this.bossSlot;
  }

  /**
   * Index of the boss slot in `members()`: the regular pool size, i.e. the last member. Verified
   * once at construction; the group's child order never changes afterwards.
   */
  get bossIndex(): number {
    return this.bossSlotIndex;
  }

  /** Largest distance of an active enemy from the player; 0 when none. For `state()` only. */
  maxDistanceFromPlayer(): number {
    let maxDistance = 0;
    const members = this.group.getChildren() as Enemy[];
    for (let i = 0; i < this.regularPoolSize; i++) {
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
