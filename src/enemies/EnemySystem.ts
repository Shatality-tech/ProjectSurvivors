import Phaser from 'phaser';
import { ENEMY_ART } from '../data/art';
import { ENEMIES, type EnemyDef, type EnemyId } from '../data/enemies';
import { BOSSES } from '../data/bosses';
import { ELITE_TUNING } from '../data/pickups';
import { WORLD } from '../data/world';
import { registerPool } from '../shared/poolRegistry';
import { Enemy } from './Enemy';
import { EnemyFusion } from './EnemyFusion';
import { EnemyMotion } from './EnemyMotion';
import type { Player } from '../player/Player';
import { faceFlipX } from '../player/rules/facing';
import { BreakBar } from './rules/breakBar';
import { BREAK_BAR } from '../data/breakBar';
import { BossBrain, cancelSkill, isArmoured, resetBrain, runningSkill } from './rules/bossMachine';
import { isBeyondRadius, pointOnRing } from './rules/enemyMotion';
import type { Vec2 } from '../shared/vec2';
import { gameRng } from '../shared/rng';

/** Owns the enemy pool: spawning, moving enemies (chase, or the charge cycle, via `EnemyMotion`) and recycling enemies that fall too far behind. */
export class EnemySystem {
  readonly group: Phaser.Physics.Arcade.Group;
  /** Enemies moved back to the spawn ring for being beyond the recycle radius this run. */
  recycledCount = 0;
  /** Crossing swarm members that left past the recycle radius this run (released, no kill, no gem). */
  crossedOutCount = 0;
  /** Times the boss was spawned this run (scheduled or by the test hook). */
  bossSpawns = 0;
  /** Times the boss was moved back to the spawn ring for being beyond the recycle radius. */
  bossRecycledCount = 0;
  /**
   * Enrage multiplier a boss spawned now gets (1, or `STAGE_TIMING.enrageBossFactor` once the stage
   * is enraged). StageSystem keeps it current, so a boss spawned after the enrage is enraged too.
   */
  bossEnrageFactor = 1;
  /** Folds spawns due at the alive cap into existing enemies. */
  readonly fusion: EnemyFusion;
  /** Sets enemy velocities (status motion, chase, charge) and counts charges. */
  readonly motion: EnemyMotion;
  /** The reserved extra pool member only the boss uses (regular spawns never take it). */
  private readonly bossSlot: Enemy;
  /** The reserved pool member after the boss slot, only the stage elite uses it. */
  private readonly eliteSlot: Enemy;
  /** Number of regular slots: pool members 0..regularPoolSize-1. */
  private readonly regularPoolSize: number;
  /** Index of the boss slot in `members()`, computed and verified once in the constructor. */
  private readonly bossSlotIndex: number;
  /** Index of the elite slot in `members()` (right after the boss slot), verified once. */
  private readonly eliteSlotIndex: number;
  /** Per enemy type, its def with the radius scaled for the elite; built once so spawning allocates nothing. */
  private readonly eliteDefs: Record<EnemyId, EnemyDef>;
  /** Life id given to the next spawn (starts at 1; 0 means never spawned). */
  private nextLifeId = 1;
  private readonly scratch: Vec2 = { x: 0, y: 0 };

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    poolSize: number,
    private readonly clock: { readonly elapsedMs: number },
  ) {
    this.regularPoolSize = poolSize;
    this.motion = new EnemyMotion(player);
    const eliteDefs = {} as Record<EnemyId, EnemyDef>;
    for (const id of Object.keys(ENEMIES) as EnemyId[]) {
      eliteDefs[id] = { ...ENEMIES[id], radius: ENEMIES[id].radius * ELITE_TUNING.scale };
    }
    this.eliteDefs = eliteDefs;
    // Two extra members after the regular slots are reserved: the boss, then the stage elite, so
    // neither is limited by (nor takes a slot from) the regular enemy cap.
    this.group = scene.physics.add.group({ classType: Enemy, maxSize: poolSize + 2 });
    // Two loops on purpose: a get-then-release loop would hand back the same member every time.
    for (let i = 0; i < poolSize + 2; i++) {
      this.group.create(0, 0, 'enemy-walker', undefined, false, false);
    }
    const members = this.group.getChildren() as Enemy[];
    for (let i = 0; i < members.length; i++) members[i]!.release();
    this.bossSlot = members[poolSize]!;
    this.bossSlot.brain = new BossBrain();
    this.bossSlot.breakBar = new BreakBar(BREAK_BAR);
    this.bossSlotIndex = members.indexOf(this.bossSlot);
    this.eliteSlot = members[poolSize + 1]!;
    this.eliteSlotIndex = members.indexOf(this.eliteSlot);
    // Catch a reordering of the group's children here, once, instead of silently targeting a walker.
    if (members[this.bossSlotIndex] !== this.bossSlot || this.bossSlotIndex !== poolSize) {
      throw new Error('EnemySystem: boss slot is not the first reserved pool member');
    }
    if (this.eliteSlotIndex !== poolSize + 1) {
      throw new Error('EnemySystem: elite slot is not the last pool member');
    }
    this.fusion = new EnemyFusion(members, poolSize, player);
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
    registerPool({
      name: 'elite',
      active: () => (this.eliteAlive() ? 1 : 0),
      total: () => 1,
    });
  }

  /**
   * Spawns an enemy of type `id` at (x, y) with `hp` (default the type's HP). Any role-`boss` type uses the
   * reserved boss slot (and starts its skill machine) and returns null while the boss is alive; other types take the first inactive regular
   * slot and return null when all are active.
   */
  spawnAt(id: EnemyId, x: number, y: number, hp?: number): Enemy | null {
    let enemy: Enemy | null = null;
    const isBoss = ENEMIES[id].role === 'boss';
    if (isBoss) {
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
    this.place(enemy, id, x, y, hp);
    if (isBoss) {
      enemy.enrageFactor = this.bossEnrageFactor;
      // Eager, so the first-use timers start at the spawn frame exactly.
      resetBrain(this.bossSlot.brain!, BOSSES[id] ?? null, this.clock.elapsedMs);
    }
    return enemy;
  }

  /**
   * Spawns the stage elite on the spawn ring at a seeded angle from the `elites` stream (so the
   * `spawns` sequence is untouched): the roster brute `id` with its HP times `hpFactor`, scaled by
   * `ELITE_TUNING.scale` and tinted `tint`. It uses its reserved slot, so it ignores the regular cap, and
   * returns null while the elite lives.
   */
  spawnElite(id: EnemyId, hpFactor: number, tint: number): Enemy | null {
    if (this.eliteSlot.active) return null;
    const angle = gameRng('elites').float(0, Math.PI * 2);
    const point = pointOnRing(
      this.player.x,
      this.player.y,
      WORLD.spawnRingRadius,
      angle,
      this.scratch,
    );
    const enemy = this.eliteSlot;
    this.place(enemy, id, point.x, point.y, ENEMIES[id].hp * hpFactor);
    enemy.makeElite(this.eliteDefs[id], ELITE_TUNING.scale, tint);
    return enemy;
  }

  /** The RNG stream an enemy's recycle angle comes from. */
  private recycleStream(enemy: Enemy): 'elites' | 'events' | 'spawns' {
    if (enemy === this.eliteSlot) return 'elites';
    return enemy.fromEvent ? 'events' : 'spawns';
  }

  /** Spawns `enemy` as type `id` at (x, y), faces it to the player and gives it a new life id. */
  private place(enemy: Enemy, id: EnemyId, x: number, y: number, hp?: number): void {
    enemy.spawn(ENEMIES[id], x, y, hp);
    // Face the player now: a spawn after this frame's update() would otherwise draw the tile default once.
    enemy.setFlipX(faceFlipX(this.player.x - x, ENEMY_ART[id].facesRight, false));
    enemy.lifeId = this.nextLifeId++;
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
   * from its status motion (pushed, held, wandering) or its behaviour (chasing the player, or the charge cycle via `EnemyMotion`). `nowMs` is the run clock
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
        if (enemy.crossing) {
          // A swarm member leaves for good: no ring angle is drawn, so `spawns` is untouched.
          this.kill(enemy);
          this.crossedOutCount++;
          continue;
        }
        // The elite and event enemies draw from their own streams, so their recycles never shift
        // the spawn sequence.
        const angle = gameRng(this.recycleStream(enemy)).float(0, Math.PI * 2);
        const point = pointOnRing(playerX, playerY, WORLD.spawnRingRadius, angle, this.scratch);
        enemy.body!.reset(point.x, point.y);
        enemy.statuses.clear();
        enemy.charge.reset();
        enemy.passesThrough = false;
        if (enemy === this.bossSlot) {
          this.bossRecycledCount++; // the boss keeps its HP, or kiting would reset the fight
          // Its telegraphed area is gone with its old spot: drop the skill (no hit).
          if (isArmoured(this.bossSlot.brain!)) cancelSkill(this.bossSlot.brain!, nowMs);
        } else if (enemy !== this.eliteSlot) {
          // (The elite keeps its HP like the boss and is not a regular recycle.)
          enemy.hp = enemy.def.hp; // a recycled enemy comes back with full HP
          this.recycledCount++;
        }
      }
      this.motion.setVelocity(enemy, nowMs);
      // A launched enemy stops passing through the others once its push is over.
      if (enemy.passesThrough && !enemy.statuses.isPushed(nowMs)) enemy.passesThrough = false;
      // Immobile enemies are obstacles. Arcade's separateCircle still shoves a body that is only
      // not pushable; it has to be immovable too.
      // A boss mid-skill has super armour: it is no push target for separation either.
      const armoured = enemy.brain !== null && isArmoured(enemy.brain);
      const holds =
        armoured || (enemy.statuses.holdsPlace(nowMs) && !enemy.statuses.isPushed(nowMs));
      const body = enemy.body as Phaser.Physics.Arcade.Body;
      body.immovable = holds;
      body.pushable = !holds;
      // A winding-up or dashing enemy faces its locked direction; everyone else faces the player.
      let faceDx = playerX - enemy.x;
      if (enemy.crossing) faceDx = enemy.crossDirX;
      else if (enemy.charge.phase !== 'chase') faceDx = enemy.charge.dirX;
      else if (armoured && runningSkill(enemy.brain!)?.kind === 'charge')
        faceDx = enemy.brain!.dirX;
      enemy.setFlipX(faceFlipX(faceDx, ENEMY_ART[enemy.def.id].facesRight, enemy.flipX));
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
    // A dead or released boss leaves no skill, phase or timers behind (`state().boss` reads chase).
    if (enemy === this.bossSlot) resetBrain(this.bossSlot.brain!, null, this.clock.elapsedMs);
  }

  /**
   * Releases every active enemy, the boss and the elite included, without XP, gems or kill counts (the stage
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

  /** Active regular enemies that are not wave event members: what the spawner's alive cap counts. */
  streamAliveCount(): number {
    const members = this.group.getChildren() as Enemy[];
    let count = 0;
    for (let i = 0; i < this.regularPoolSize; i++) {
      const enemy = members[i]!;
      if (enemy.active && !enemy.fromEvent) count++;
    }
    return count;
  }

  /** Active crossing swarm members. Scans the pool: tests only. */
  crossingCount(): number {
    const members = this.group.getChildren() as Enemy[];
    let count = 0;
    for (let i = 0; i < this.regularPoolSize; i++) {
      const enemy = members[i]!;
      if (enemy.active && enemy.crossing) count++;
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

  /** True while the stage elite is alive. */
  eliteAlive(): boolean {
    return this.eliteSlot.active;
  }

  /** The elite's reserved pool member (inactive until it spawns). */
  get elite(): Enemy {
    return this.eliteSlot;
  }

  /** Index of the elite slot in `members()`: the regular pool size plus one (the last member). */
  get eliteIndex(): number {
    return this.eliteSlotIndex;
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
