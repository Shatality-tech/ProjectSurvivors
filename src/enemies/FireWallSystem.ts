import type Phaser from 'phaser';
import type { Player } from '../player/Player';
import type { EnemySystem } from './EnemySystem';
import { circleTouchesWall, type WallPlacement, type WallRect } from './rules/fireWall';
import type { WallSkill } from './rules/bossTypes';

/** Walls a run can have at once (one boss uses at most one). */
export const FIRE_WALL_CAPACITY = 2;

/** One wall slot: a preallocated record reused for every wall. */
export interface FireWallRecord {
  active: boolean;
  /** Run ms the wall disappears. */
  endMs: number;
  /** Position, axis and half sizes for the touch test. */
  readonly rect: WallRect;
  /** The burn a touch gives the player: length in ms and damage per tick. */
  burnMs: number;
  burnPerTick: number;
}

/** One live wall as `state().fireWalls` lists it. */
export interface FireWallInfo {
  x: number;
  y: number;
  angle: number;
  length: number;
  width: number;
  endMs: number;
}

/**
 * The Fire Walls on the field: places them when a boss's wall skill acts, expires them, and burns
 * the player while the player's body touches one. Logic only (the look is `FireWallLooks`). No pool
 * of game objects, no RNG; the records are preallocated.
 */
export class FireWallSystem {
  /** Walls that could not be placed because both slots were in use. */
  skipped = 0;
  private readonly walls: FireWallRecord[] = [];

  constructor(
    private readonly player: Player,
    private readonly enemies: EnemySystem,
  ) {
    for (let slot = 0; slot < FIRE_WALL_CAPACITY; slot++) {
      this.walls.push({
        active: false,
        endMs: 0,
        rect: { centerX: 0, centerY: 0, axisX: 0, axisY: 0, halfLength: 0, halfThickness: 0 },
        burnMs: 0,
        burnPerTick: 0,
      });
    }
  }

  /** The wall slots, for the looks (read only). */
  get records(): readonly FireWallRecord[] {
    return this.walls;
  }

  /** Puts a wall of `skill`'s size at `placement`, standing until `nowMs + lifetimeMs`. A full pool skips it. */
  place(placement: WallPlacement, skill: WallSkill, nowMs: number): void {
    for (let slot = 0; slot < this.walls.length; slot++) {
      const wall = this.walls[slot]!;
      if (wall.active) continue;
      wall.active = true;
      wall.endMs = nowMs + skill.lifetimeMs;
      wall.rect.centerX = placement.centerX;
      wall.rect.centerY = placement.centerY;
      wall.rect.axisX = placement.axisX;
      wall.rect.axisY = placement.axisY;
      wall.rect.halfLength = skill.lengthPx / 2;
      wall.rect.halfThickness = skill.thicknessPx / 2;
      wall.burnMs = skill.burnMs;
      wall.burnPerTick = skill.burnPerTick;
      return;
    }
    this.skipped++;
  }

  /**
   * Once per frame after the boss machine: clears every wall when the boss is gone, expires the
   * ones whose time is up and burns the player for each wall its body circle touches. No allocation.
   */
  update(nowMs: number): void {
    if (!this.enemies.boss.active) {
      this.releaseAll();
      return;
    }
    const center = (this.player.body as Phaser.Physics.Arcade.Body).center;
    const radius = this.player.character.stats.radius;
    for (let slot = 0; slot < this.walls.length; slot++) {
      const wall = this.walls[slot]!;
      if (!wall.active) continue;
      if (nowMs >= wall.endMs) {
        wall.active = false;
        continue;
      }
      if (circleTouchesWall(center.x, center.y, radius, wall.rect)) {
        this.player.statuses.apply('burn', wall.burnMs, wall.burnPerTick, nowMs);
      }
    }
  }

  /** Removes every wall (boss death, stage clear, stage jump). */
  releaseAll(): void {
    for (let slot = 0; slot < this.walls.length; slot++) this.walls[slot]!.active = false;
  }

  /** The live walls. Allocates: tests only. */
  activeList(): FireWallInfo[] {
    const list: FireWallInfo[] = [];
    for (let slot = 0; slot < this.walls.length; slot++) {
      const wall = this.walls[slot]!;
      if (!wall.active) continue;
      const { rect } = wall;
      list.push({
        x: rect.centerX,
        y: rect.centerY,
        angle: Math.atan2(rect.axisY, rect.axisX),
        length: rect.halfLength * 2,
        width: rect.halfThickness * 2,
        endMs: wall.endMs,
      });
    }
    return list;
  }
}
