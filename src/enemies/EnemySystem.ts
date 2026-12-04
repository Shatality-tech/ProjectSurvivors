import Phaser from 'phaser';
import { ENEMY_ART } from '../data/art';
import { ENEMIES, type EnemyId } from '../data/enemies';
import { STATUS_TUNING } from '../data/statuses';
import { WORLD } from '../data/world';
import { registerPool } from '../shared/poolRegistry';
import { Enemy } from './Enemy';
import type { Player } from '../player/Player';
import { faceFlipX } from '../player/rules/facing';
import { chaseVelocity, isBeyondRadius, pointOnRing } from './rules/enemyMotion';
import { motionMode, wanderVelocity } from './rules/statusMotion';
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
  /**
   * Enrage multiplier a boss spawned now gets (1, or `STAGE_TIMING.enrageBossFactor` once the stage
   * is enraged). StageSystem keeps it current, so a boss spawned after the enrage is enraged too.
   */
  bossEnrageFactor = 1;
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
    if (id === 'boss') enemy.enrageFactor = this.bossEnrageFactor;
    return enemy;
  }

  /** spawnAt on the spawn ring around the player, at a seeded random angle. `hp` overrides the start HP. */
  spawnOnRing(id: EnemyId, hp?: number): Enemy | null {
    const angle = gameRng('spawns').float(0, Math.PI * 2);
    const point = pointOnRing(
      this.player.x,
      this.player.y,
      WORLD.spawnRingRadius,
      angle,
      this.scratch,
    );
    return this.spawnAt(id, point.x, point.y, hp);
  }

  /**
   * Runs on PRE_UPDATE (Arcade integrates velocity right after). For each active enemy: beyond the
   * recycle radius moves it onto the ring first (and loses its statuses), then sets its velocity
   * from its status motion: pushed, held, wandering or chasing the player. `nowMs` is the run clock
   * as the previous frame left it (the clock advances in `GameScene.update`, after physics).
   */
  update(nowMs: number): void {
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
        enemy.statuses.clear();
        enemy.passesThrough = false;
        if (enemy === this.bossSlot) {
          this.bossRecycledCount++; // the boss keeps its HP, or kiting would reset the fight
        } else {
          enemy.hp = enemy.def.hp; // a recycled enemy comes back with full HP
          this.recycledCount++;
        }
      }
      this.setStatusVelocity(enemy, playerX, playerY, nowMs);
      // A launched enemy stops passing through the others once its push is over.
      if (enemy.passesThrough && !enemy.statuses.isPushed(nowMs)) enemy.passesThrough = false;
      // Immobile enemies are obstacles. Arcade's separateCircle still shoves a body that is only
      // not pushable; it has to be immovable too.
      const holds = enemy.statuses.holdsPlace(nowMs) && !enemy.statuses.isPushed(nowMs);
      const body = enemy.body as Phaser.Physics.Arcade.Body;
      body.immovable = holds;
      body.pushable = !holds;
      enemy.setFlipX(faceFlipX(playerX - enemy.x, ENEMY_ART[enemy.def.id].facesRight, enemy.flipX));
    }
  }

  /** Sets the enemy's velocity for this frame from its status motion mode. */
  private setStatusVelocity(enemy: Enemy, playerX: number, playerY: number, nowMs: number): void {
    const statuses = enemy.statuses;
    switch (motionMode(statuses, nowMs)) {
      case 'pushed':
        enemy.setVelocity(statuses.pushVelocityX, statuses.pushVelocityY);
        break;
      case 'held':
        enemy.setVelocity(0, 0);
        break;
      case 'wander':
        wanderVelocity(
          statuses,
          nowMs,
          enemy.def.speed * enemy.enrageFactor,
          STATUS_TUNING.blindSpeedFactor,
          this.scratch,
        );
        enemy.setVelocity(this.scratch.x, this.scratch.y);
        break;
      case 'chase':
        chaseVelocity(
          enemy.x,
          enemy.y,
          playerX,
          playerY,
          enemy.def.speed * enemy.enrageFactor * statuses.speedMultiplier(nowMs),
          this.scratch,
        );
        enemy.setVelocity(this.scratch.x, this.scratch.y);
        break;
    }
  }

  /**
   * Process callback of the enemy-vs-enemy collider: false (no separation) for a pair that
   * includes an enemy flying from a launch. A boolean read per pair, no allocation.
   */
  readonly shouldSeparate: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback = (
    first,
    second,
  ): boolean => !(first as Enemy).passesThrough && !(second as Enemy).passesThrough;

  /** Removes a killed enemy from play. */
  kill(enemy: Enemy): void {
    enemy.release();
  }

  /**
   * Releases every active enemy, the boss included, without XP, gems or kill counts (the stage
   * clear and the `setStage` hook). Not a kill: nothing is credited.
   */
  releaseAll(): void {
    const members = this.group.getChildren() as Enemy[];
    for (let i = 0; i < members.length; i++) {
      const enemy = members[i]!;
      if (enemy.active) this.kill(enemy);
    }
  }

  /** The index-th active regular enemy in slot order (the order of `state().enemyList`), or null. */
  activeRegularAt(index: number): Enemy | null {
    const members = this.group.getChildren() as Enemy[];
    let seen = 0;
    for (let i = 0; i < this.regularPoolSize; i++) {
      const enemy = members[i]!;
      if (!enemy.active) continue;
      if (seen === index) return enemy;
      seen++;
    }
    return null;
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

  /** Called from the scene's SHUTDOWN. Phaser already destroys the group; this is a harmless no-op guard. */
  destroy(): void {
    this.group.destroy(false);
  }
}
