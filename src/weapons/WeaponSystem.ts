import Phaser from 'phaser';
import {
  MAX_ORBIT_BLADES,
  MAX_PROJECTILE_COUNT,
  STARTING_WEAPON,
  WEAPONS,
  type WeaponDef,
  type WeaponId,
} from '../data/weapons';
import { registerPool } from '../shared/poolRegistry';
import { Projectile } from './Projectile';
import type { Player } from '../player/Player';
import { createCooldown, type Cooldown } from './rules/cooldown';
import { isBeyondRadius } from '../enemies/rules/enemyMotion';
import type { Vec2 } from '../player/rules/movement';
import { aimVelocity, findNearestInRange, findPriorityOrNearestInRange } from './rules/targeting';
import { scaledCooldown, scaledDamage } from './rules/weaponMath';
import { weaponStatsAt, type WeaponStats } from './rules/weaponStats';
import type { Enemy } from '../enemies/Enemy';
import type { EnemySystem } from '../enemies/EnemySystem';
import { OrbitBlades } from './OrbitBlades';
import { PulseEmitter } from './PulseEmitter';
import { isWeaponEnabled } from '../run/runOverrides';

/** One weapon the player owns, with its current level and fire gate. */
interface OwnedWeapon {
  readonly def: WeaponDef;
  level: number;
  /** Stats of the level as the weapon data defines them (no passives). */
  levelStats: WeaponStats;
  /** `levelStats` with the Might and Haste modifiers applied; what the weapon actually uses. */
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
  range: number;
  speed: number;
}

/** Owns the projectile pool, the Orbit blades, the Pulse ring and the player's weapons (levels 1..5). */
export class WeaponSystem {
  readonly group: Phaser.Physics.Arcade.Group;
  private readonly owned: OwnedWeapon[] = [];
  private readonly orbit: OrbitBlades;
  private readonly pulse: PulseEmitter;
  /** Projectile-weapon shots fired this run (one per shot, however many bolts it has). */
  shotCount = 0;
  private damageBonus = 0;
  private cooldownReduction = 0;
  private readonly scratch: Vec2 = { x: 0, y: 0 };
  /** Target indices already used by the shot being fired (reused every frame, no allocation). */
  private readonly excludedIndices = new Array<number>(MAX_PROJECTILE_COUNT).fill(-1);

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    private readonly enemies: EnemySystem,
    poolSize: number,
    hitEnemy: (enemy: Enemy, damage: number) => void,
    private readonly isRunEnded: () => boolean,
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

    // Always created, so their objects are preallocated per run whether or not the weapons are taken.
    this.orbit = new OrbitBlades(scene, player, enemies, hitEnemy, isRunEnded);
    this.pulse = new PulseEmitter(scene, player, enemies, hitEnemy, isRunEnded);

    this.addWeapon(STARTING_WEAPON);
  }

  /**
   * Gives the player weapon `id` at level 1 with the current passive modifiers. Error if already
   * owned. Owned order is the order taken.
   */
  addWeapon(id: WeaponId): void {
    if (this.findOwned(id) !== null) throw new Error(`Weapon already owned: ${id}`);
    const def = WEAPONS[id];
    const levelStats = weaponStatsAt(def.base, def.upgrades, 1);
    const weapon: OwnedWeapon = {
      def,
      level: 1,
      levelStats,
      stats: levelStats,
      cooldown: createCooldown(levelStats.cooldownMs),
    };
    this.checkBladeCount(weapon);
    this.refreshStats(weapon);
    this.owned.push(weapon);
    if (def.kind === 'orbit') this.orbit.activate();
  }

  /**
   * Stores the passive modifiers (Might damage bonus, Haste cooldown reduction as fractions) and
   * applies them to every owned weapon, and to weapons taken later.
   */
  setModifiers(damageBonus: number, cooldownReduction: number): void {
    this.damageBonus = damageBonus;
    this.cooldownReduction = cooldownReduction;
    for (let i = 0; i < this.owned.length; i++) this.refreshStats(this.owned[i]!);
  }

  /** Recomputes `stats` from `levelStats` and the modifiers, and resizes the cooldown. */
  private refreshStats(weapon: OwnedWeapon): void {
    weapon.stats = {
      ...weapon.levelStats,
      damage: scaledDamage(weapon.levelStats.damage, this.damageBonus),
      cooldownMs: scaledCooldown(weapon.levelStats.cooldownMs, this.cooldownReduction),
    };
    weapon.cooldown.setDuration(weapon.stats.cooldownMs);
  }

  /**
   * Runs from GameScene.update() after physics (not on PRE_UPDATE): moves Orbit's blades and
   * resolves Orbit and Pulse hits. `tickedFrames` = run-clock frames that just ticked. Orbit goes
   * before Pulse; once the run has ended (an Orbit kill of the boss) Pulse does nothing.
   * Dispatches on weapon kind, never on id.
   */
  updateAreaWeapons(tickedFrames: number, nowMs: number): void {
    let orbitOwned = false;
    for (let i = 0; i < this.owned.length; i++) {
      const weapon = this.owned[i]!;
      if (weapon.def.kind === 'orbit') {
        orbitOwned = true;
        this.orbit.update(weapon.stats, tickedFrames, nowMs, isWeaponEnabled(weapon.def.id));
      }
    }
    if (!orbitOwned) this.orbit.hideAll();
    for (let i = 0; i < this.owned.length; i++) {
      const weapon = this.owned[i]!;
      if (weapon.def.kind === 'pulse' && !this.isRunEnded()) {
        this.pulse.update(
          weapon.stats,
          weapon.cooldown,
          tickedFrames,
          nowMs,
          isWeaponEnabled(weapon.def.id),
        );
      }
    }
  }

  /** Pulses fired this run. */
  pulseCount(): number {
    return this.pulse.firedCount;
  }

  /** Orbit blade hits this run. */
  orbitHitCount(): number {
    return this.orbit.hitCount;
  }

  /** Orbit blades currently visible (no allocation). */
  visibleBladeCount(): number {
    return this.orbit.shownCount;
  }

  /** Positions of the visible Orbit blades in blade order. Allocates: `state()` only. */
  orbitBladePositions(): { x: number; y: number }[] {
    return this.orbit.positions();
  }

  /** Art and body data of the active projectiles. Allocates: `state()` only. */
  projectileArt(): {
    texture: string;
    displayWidth: number;
    displayHeight: number;
    rotation: number;
    vx: number;
    vy: number;
    bodyRadius: number;
    centreOffset: number;
  }[] {
    const list = [];
    const members = this.group.getChildren() as Projectile[];
    for (let i = 0; i < members.length; i++) {
      const projectile = members[i]!;
      if (!projectile.active) continue;
      const body = projectile.body as Phaser.Physics.Arcade.Body;
      list.push({
        texture: projectile.texture.key,
        displayWidth: projectile.displayWidth,
        displayHeight: projectile.displayHeight,
        rotation: projectile.rotation,
        vx: body.velocity.x,
        vy: body.velocity.y,
        bodyRadius: body.halfWidth,
        centreOffset: Math.hypot(body.center.x - projectile.x, body.center.y - projectile.y),
      });
    }
    return list;
  }

  /** Art data of the visible Orbit blades. Allocates: `state()` only. */
  orbitBladeArt(): ReturnType<OrbitBlades['artList']> {
    return this.orbit.artList();
  }

  /**
   * Runs on PRE_UPDATE after EnemySystem.update; `nowMs` is run-clock time.
   * 1) Releases projectiles that travelled further than their range.
   * 2) Each enabled projectile weapon whose cooldown is ready fires at the boss if it is
   *    alive and in range, else at the nearest enemy in range. A full pool skips the shot without consuming the cooldown.
   * A shot fires `count` bolts: the first at the boss if it is alive and in range, else the
   * nearest enemy; the k-th after it at the k-th nearest remaining enemy in range. Extra bolts
   * (fewer enemies than bolts) go to the first bolt's target. The cooldown is consumed if at
   * least one bolt flew.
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

    const targets = this.enemies.members();
    for (let i = 0; i < this.owned.length; i++) {
      const weapon = this.owned[i]!;
      if (weapon.def.kind !== 'projectile' || !isWeaponEnabled(weapon.def.id)) continue;
      if (!weapon.cooldown.isReady(nowMs)) continue;
      const firstIndex = findPriorityOrNearestInRange(
        this.player.x,
        this.player.y,
        targets,
        weapon.stats.range,
        this.enemies.bossIndex,
      );
      if (firstIndex === -1) continue;
      let firedAny = false;
      for (let boltNumber = 0; boltNumber < weapon.stats.count; boltNumber++) {
        let targetIndex = firstIndex;
        if (boltNumber > 0) {
          targetIndex = findNearestInRange(
            this.player.x,
            this.player.y,
            targets,
            weapon.stats.range,
            this.excludedIndices,
            boltNumber,
          );
          if (targetIndex === -1) targetIndex = firstIndex;
        }
        this.excludedIndices[boltNumber] = targetIndex;
        const target = targets[targetIndex]!;
        const fired = this.fireAt(
          weapon.def.id,
          this.player.x,
          this.player.y,
          target.x,
          target.y,
          targetIndex === this.enemies.bossIndex,
        );
        if (fired === null) break; // pool full
        firedAny = true;
      }
      if (firedAny) {
        weapon.cooldown.tryFire(nowMs);
        this.shotCount++;
      }
    }
  }

  /**
   * Fires one projectile of weapon `id` at its current level from (fromX, fromY) toward (toX, toY),
   * ignoring cooldown and the enabled flag. Returns it, or null if the pool is full. Throws Error if
   * the player does not own the weapon. `bossOnly` makes the bolt hit only the boss. Used by update() and the bench.
   */
  fireAt(
    id: WeaponId,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    bossOnly = false,
  ): Projectile | null {
    const weapon = this.findOwned(id);
    if (weapon === null) throw new Error(`Weapon not owned: ${id}`);
    if (weapon.def.kind !== 'projectile')
      throw new Error(`Weapon is not a projectile weapon: ${id}`);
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

  /**
   * Sets an owned weapon to `level` (stats and cooldown length follow). Error if not owned;
   * RangeError for a level outside the weapon's range.
   */
  setLevel(id: WeaponId, level: number): void {
    const weapon = this.findOwned(id);
    if (weapon === null) throw new Error(`Weapon not owned: ${id}`);
    const levelStats = weaponStatsAt(weapon.def.base, weapon.def.upgrades, level);
    this.checkBladeCount(weapon, levelStats);
    weapon.levelStats = levelStats;
    weapon.level = level;
    this.refreshStats(weapon);
  }

  /** Hides the Pulse ring (called when the run ends so a fading ring does not stay frozen). */
  hideEffects(): void {
    this.pulse.hideRing();
  }

  /** Fails at pick time, not mid-frame, if an Orbit level needs more blades than the pool has. */
  private checkBladeCount(weapon: OwnedWeapon, stats: WeaponStats = weapon.levelStats): void {
    if (weapon.def.kind === 'orbit' && stats.count > MAX_ORBIT_BLADES) {
      throw new RangeError(
        `${weapon.def.id} needs ${stats.count} blades, pool has ${MAX_ORBIT_BLADES}`,
      );
    }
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
      range: weapon.stats.range,
      speed: weapon.stats.speed,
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

  /** Called from the scene's SHUTDOWN. Phaser already destroys the projectile group; the blades and ring are plain objects that need destroying. */
  destroy(): void {
    this.group.destroy(false);
    this.orbit.destroy();
    this.pulse.destroy();
  }

  private findOwned(id: WeaponId): OwnedWeapon | null {
    for (let i = 0; i < this.owned.length; i++) {
      if (this.owned[i]!.def.id === id) return this.owned[i]!;
    }
    return null;
  }
}
