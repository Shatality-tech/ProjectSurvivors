import type Phaser from 'phaser';
import { MAX_PROJECTILE_COUNT } from '../data/weapons';
import { isBeyondRadius } from '../enemies/rules/enemyMotion';
import type { EnemySystem } from '../enemies/EnemySystem';
import type { Player } from '../player/Player';
import type { Vec2 } from '../player/rules/movement';
import { registerPool } from '../shared/poolRegistry';
import { PROJECTILE_TEXTURE_KEYS } from '../shared/textureKeys';
import { Projectile } from './Projectile';
import { aimVelocity, findNearestInRange, findPriorityOrNearestInRange } from './rules/targeting';
import type { OwnedWeapon } from './WeaponLoadout';

/**
 * Projectile weapons (Bolt): owns the pooled projectiles, aims and fires shots, and releases
 * projectiles that flew past their range. The projectile–enemy hit is resolved by CombatSystem.
 */
export class BoltLauncher {
  /** The projectile pool; also the physics group the hit overlap is created on. */
  readonly group: Phaser.Physics.Arcade.Group;
  /** Shots fired this run (one per shot, however many projectiles it has). */
  shotCount = 0;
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
      this.group.create(0, 0, PROJECTILE_TEXTURE_KEYS.bolt, undefined, false, false);
    }
    const members = this.projectiles();
    for (let i = 0; i < members.length; i++) members[i]!.release();
    registerPool({
      name: 'projectiles',
      active: () => this.activeCount(),
      total: () => this.totalCount(),
    });
  }

  /** Every pooled projectile, active or not, in pool order. No allocation. */
  projectiles(): Projectile[] {
    return this.group.getChildren() as Projectile[];
  }

  /** Releases projectiles that travelled further than their range. Runs on PRE_UPDATE. */
  releaseOutOfRange(): void {
    const projectiles = this.projectiles();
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
  }

  /**
   * Fires one shot of `weapon` from the player if its cooldown is ready and an enemy is in range.
   * The shot has `stats.count` projectiles: the first at the boss if it is alive and in range, else
   * the nearest enemy; the k-th after it at the k-th nearest remaining enemy in range. Extra
   * projectiles (fewer enemies than projectiles) go to the first one's target. A full pool skips the
   * rest of the shot; the cooldown is consumed if at least one projectile flew. `nowMs` is run time.
   */
  fireIfReady(weapon: OwnedWeapon, nowMs: number): void {
    if (!weapon.cooldown.isReady(nowMs)) return;
    const targets = this.enemies.members();
    const range = weapon.stats.range;
    const firstIndex = findPriorityOrNearestInRange(
      this.player.x,
      this.player.y,
      targets,
      range,
      this.enemies.bossIndex,
    );
    if (firstIndex === -1) return;
    let firedAny = false;
    for (let shotNumber = 0; shotNumber < weapon.stats.count; shotNumber++) {
      let targetIndex = firstIndex;
      if (shotNumber > 0) {
        targetIndex = findNearestInRange(
          this.player.x,
          this.player.y,
          targets,
          range,
          this.excludedIndices,
          shotNumber,
        );
        if (targetIndex === -1) targetIndex = firstIndex;
      }
      this.excludedIndices[shotNumber] = targetIndex;
      const target = targets[targetIndex]!;
      const isBossTarget = targetIndex === this.enemies.bossIndex;
      const fired = this.fireAt(
        weapon,
        this.player.x,
        this.player.y,
        target.x,
        target.y,
        isBossTarget,
      );
      if (fired === null) break; // pool full
      firedAny = true;
    }
    if (firedAny) {
      weapon.cooldown.tryFire(nowMs);
      this.shotCount++;
    }
  }

  /**
   * Fires one projectile of `weapon` at its current stats from (fromX, fromY) toward (toX, toY),
   * ignoring the cooldown. Returns it, or null if the pool is full. `bossOnly` makes it hit only
   * the boss (it flies through regular enemies). Error unless `weapon` is a projectile weapon.
   */
  fireAt(
    weapon: OwnedWeapon,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    bossOnly = false,
  ): Projectile | null {
    if (weapon.def.kind !== 'projectile') {
      throw new Error(`Weapon is not a projectile weapon: ${weapon.def.id}`);
    }
    const projectile = this.group.getFirstDead(false) as Projectile | null;
    if (projectile === null) return null;
    aimVelocity(fromX, fromY, toX, toY, weapon.stats.speed, this.scratch);
    projectile.launch(
      weapon.def,
      weapon.stats,
      fromX,
      fromY,
      this.scratch.x,
      this.scratch.y,
      bossOnly,
    );
    return projectile;
  }

  /** Projectiles in flight. */
  activeCount(): number {
    return this.group.countActive(true);
  }

  /** Pool size. */
  totalCount(): number {
    return this.group.getLength();
  }

  /** Called on scene shutdown. */
  destroy(): void {
    this.group.destroy(false);
  }
}
