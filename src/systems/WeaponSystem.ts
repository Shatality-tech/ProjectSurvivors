import Phaser from 'phaser';
import {
  MAX_PROJECTILE_COUNT,
  STARTING_WEAPON,
  WEAPONS,
  type WeaponDef,
  type WeaponId,
} from '../data/weapons';
import { registerPool } from '../debug/debugStats';
import { Projectile } from '../entities/Projectile';
import type { Player } from '../entities/Player';
import { createCooldown, type Cooldown } from '../logic/cooldown';
import { isBeyondRadius } from '../logic/enemyMotion';
import type { Vec2 } from '../logic/movement';
import { aimVelocity, findNearestInRange } from '../logic/targeting';
import { weaponStatsAt, type WeaponStats } from '../logic/weaponStats';
import type { EnemySystem } from './EnemySystem';
import { areWeaponsEnabled } from './weaponControl';

/** One weapon the player owns, with its current level and fire gate. */
interface OwnedWeapon {
  readonly def: WeaponDef;
  level: number;
  stats: WeaponStats;
  readonly cooldown: Cooldown;
}

/** What `state()` reports about one owned weapon. */
export interface WeaponDescription {
  id: WeaponId;
  level: number;
  damage: number;
  cooldownMs: number;
  count: number;
  pierce: number;
}

/** Owns the projectile pool and the player's weapons (Phase 4: Bolt, levels 1..5). */
export class WeaponSystem {
  readonly group: Phaser.Physics.Arcade.Group;
  private readonly owned: OwnedWeapon[] = [];
  private readonly scratch: Vec2 = { x: 0, y: 0 };
  /** Target indices already used by the shot being fired (reused every frame, no allocation). */
  private readonly excludedIndices = new Array<number>(MAX_PROJECTILE_COUNT).fill(-1);

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    private readonly enemies: EnemySystem,
    poolSize: number,
  ) {
    this.group = scene.physics.add.group({ classType: Projectile, maxSize: poolSize });
    // Two loops on purpose: a get-then-release loop would hand back the same member every time.
    for (let i = 0; i < poolSize; i++) {
      this.group.create(0, 0, 'projectile-bolt', undefined, false, false);
    }
    const members = this.group.getChildren() as Projectile[];
    for (let i = 0; i < members.length; i++) members[i]!.release();
    registerPool({
      name: 'projectiles',
      active: () => this.group.countActive(true),
      total: () => this.group.getLength(),
    });

    const def = WEAPONS[STARTING_WEAPON];
    const stats = weaponStatsAt(def.base, def.upgrades, 1);
    this.owned.push({ def, level: 1, stats, cooldown: createCooldown(stats.cooldownMs) });
  }

  /**
   * Runs on PRE_UPDATE after EnemySystem.update; `nowMs` is run-clock time.
   * 1) Releases projectiles that travelled further than their range.
   * 2) If weapons are enabled, each weapon whose cooldown is ready fires at the nearest enemy in
   *    range. A full pool skips the shot without consuming the cooldown.
   * A shot fires `count` bolts: the k-th at the k-th nearest enemy in range, extra bolts (fewer
   * enemies than bolts) at the nearest. The cooldown is consumed if at least one bolt flew.
   */
  update(nowMs: number): void {
    const projectiles = this.group.getChildren() as Projectile[];
    for (let i = 0; i < projectiles.length; i++) {
      const projectile = projectiles[i]!;
      if (!projectile.active) continue;
      if (
        isBeyondRadius(
          projectile.x,
          projectile.y,
          projectile.startX,
          projectile.startY,
          projectile.range,
        )
      ) {
        projectile.release();
      }
    }

    if (!areWeaponsEnabled()) return;
    const targets = this.enemies.members();
    for (let i = 0; i < this.owned.length; i++) {
      const weapon = this.owned[i]!;
      if (!weapon.cooldown.isReady(nowMs)) continue;
      const nearestIndex = findNearestInRange(
        this.player.x,
        this.player.y,
        targets,
        weapon.stats.range,
      );
      if (nearestIndex === -1) continue;
      let firedAny = false;
      for (let boltNumber = 0; boltNumber < weapon.stats.count; boltNumber++) {
        let targetIndex = nearestIndex;
        if (boltNumber > 0) {
          targetIndex = findNearestInRange(
            this.player.x,
            this.player.y,
            targets,
            weapon.stats.range,
            this.excludedIndices,
            boltNumber,
          );
          if (targetIndex === -1) targetIndex = nearestIndex;
        }
        this.excludedIndices[boltNumber] = targetIndex;
        const target = targets[targetIndex]!;
        const fired = this.fireAt(weapon.def.id, this.player.x, this.player.y, target.x, target.y);
        if (fired === null) break; // pool full
        firedAny = true;
      }
      if (firedAny) weapon.cooldown.tryFire(nowMs);
    }
  }

  /**
   * Fires one projectile of weapon `id` at its current level from (fromX, fromY) toward (toX, toY),
   * ignoring cooldown and the enabled flag. Returns it, or null if the pool is full. Throws Error if
   * the player does not own the weapon. Used by update() and the bench.
   */
  fireAt(id: WeaponId, fromX: number, fromY: number, toX: number, toY: number): Projectile | null {
    const weapon = this.findOwned(id);
    if (weapon === null) throw new Error(`Weapon not owned: ${id}`);
    const projectile = this.group.getFirstDead(false) as Projectile | null;
    if (projectile === null) return null;
    aimVelocity(fromX, fromY, toX, toY, weapon.stats.speed, this.scratch);
    projectile.launch(weapon.def, weapon.stats, fromX, fromY, this.scratch.x, this.scratch.y);
    return projectile;
  }

  /**
   * Sets an owned weapon to `level` (stats and cooldown length follow). Error if not owned;
   * RangeError for a level outside the weapon's range.
   */
  setLevel(id: WeaponId, level: number): void {
    const weapon = this.findOwned(id);
    if (weapon === null) throw new Error(`Weapon not owned: ${id}`);
    weapon.stats = weaponStatsAt(weapon.def.base, weapon.def.upgrades, level);
    weapon.level = level;
    weapon.cooldown.setDuration(weapon.stats.cooldownMs);
  }

  /** Level of an owned weapon; 0 if not owned. */
  levelOf(id: WeaponId): number {
    return this.findOwned(id)?.level ?? 0;
  }

  /** Levels of all owned weapons by id. Allocates: level-up time only. */
  ownedLevels(): Record<string, number> {
    const levels: Record<string, number> = {};
    for (let i = 0; i < this.owned.length; i++) {
      levels[this.owned[i]!.def.id] = this.owned[i]!.level;
    }
    return levels;
  }

  /** Current stats of every owned weapon. Allocates: `state()` only. */
  describe(): WeaponDescription[] {
    return this.owned.map((weapon) => ({
      id: weapon.def.id,
      level: weapon.level,
      damage: weapon.stats.damage,
      cooldownMs: weapon.stats.cooldownMs,
      count: weapon.stats.count,
      pierce: weapon.stats.pierce,
    }));
  }

  /** Projectiles in flight. */
  activeCount(): number {
    return this.group.countActive(true);
  }

  /** Pool size. */
  totalCount(): number {
    return this.group.getLength();
  }

  /** Called from the scene's SHUTDOWN. Phaser already destroys the group; this is a harmless no-op guard. */
  destroy(): void {
    this.group.destroy(false);
  }

  private findOwned(id: WeaponId): OwnedWeapon | null {
    for (let i = 0; i < this.owned.length; i++) {
      if (this.owned[i]!.def.id === id) return this.owned[i]!;
    }
    return null;
  }
}
