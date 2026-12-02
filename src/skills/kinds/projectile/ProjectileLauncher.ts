import type Phaser from 'phaser';
import { MAX_PROJECTILE_COUNT } from '../../../data/skills';
import { isBeyondRadius } from '../../../enemies/rules/enemyMotion';
import type { EnemySystem } from '../../../enemies/EnemySystem';
import type { Player } from '../../../player/Player';
import type { Vec2 } from '../../../shared/vec2';
import { registerPool } from '../../../shared/poolRegistry';
import { PROJECTILE_TEXTURE_KEYS } from '../../../shared/textureKeys';
import { Projectile } from './Projectile';
import {
  aimVelocity,
  findNearestInRange,
  findPriorityOrNearestInRange,
} from '../../rules/targeting';
import { isSkillEnabled } from '../../../run/runOverrides';
import type { OwnedSkill } from '../../SkillLoadout';
import type { ProjectileLauncherOptions, SkillKindBehaviour } from '../skillKind';

/**
 * The projectile kind (Fire Bolt): owns the pooled projectiles, shared by every projectile skill,
 * aims and fires each skill's shots, and releases projectiles that flew past their range. The
 * projectile–enemy hit is resolved by CombatSystem.
 */
export class ProjectileLauncher implements SkillKindBehaviour {
  /** The projectile pool; also the physics group the hit overlap is created on. */
  readonly group: Phaser.Physics.Arcade.Group;
  /** Shots fired this run (one per shot, however many projectiles it has). */
  shotCount = 0;
  private readonly scratch: Vec2 = { x: 0, y: 0 };
  /** Target indices already used by the shot being fired (reused every frame, no allocation). */
  private readonly onCast: ProjectileLauncherOptions['onCast'];
  private readonly excludedIndices = new Array<number>(MAX_PROJECTILE_COUNT).fill(-1);

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    private readonly enemies: EnemySystem,
    options: ProjectileLauncherOptions,
  ) {
    this.onCast = options.onCast;
    const poolSize = options.poolSize;
    this.group = scene.physics.add.group({ classType: Projectile, maxSize: poolSize });
    // Two loops on purpose: a get-then-release loop would hand back the same member every time.
    for (let i = 0; i < poolSize; i++) {
      this.group.create(0, 0, PROJECTILE_TEXTURE_KEYS.fireBolt, undefined, false, false);
    }
    const members = this.allProjectiles();
    for (let i = 0; i < members.length; i++) members[i]!.release();
    registerPool({
      name: 'projectiles',
      active: () => this.activeCount(),
      total: () => this.totalCount(),
    });
  }

  /**
   * Releases projectiles past their range (even when no projectile skill is owned, e.g. bench
   * shots), then lets each enabled projectile skill fire, in the order taken.
   */
  updateBeforePhysics(skills: readonly OwnedSkill[], nowMs: number): void {
    this.releaseOutOfRange();
    for (let i = 0; i < skills.length; i++) {
      const skill = skills[i]!;
      if (skill.def.kind !== 'projectile' || !isSkillEnabled(skill.def.id)) continue;
      this.fireIfReady(skill, nowMs);
    }
  }

  updateAfterPhysics(): void {
    // Projectiles move with physics; their hits are resolved by CombatSystem's overlap.
  }

  onSkillAdded(): void {
    // Nothing to reset: the pool is shared and each skill has its own cooldown.
  }

  onSkillRemoved(): void {
    // Nothing is kept per skill by id: slots follow the loadout order, and the evolution hides the looks.
  }

  onSkillLevelChanged(): void {
    // Stats are read from the skill on every shot.
  }

  hideEffects(): void {
    // Projectiles in flight stay as they are on the frozen end frame.
  }

  /** Every pooled projectile, active or not, in pool order. No allocation. */
  allProjectiles(): Projectile[] {
    return this.group.getChildren() as Projectile[];
  }

  /**
   * Fires one projectile of `skill` at its current stats from (fromX, fromY) toward (toX, toY),
   * ignoring the cooldown. Returns it, or null if the pool is full. `bossOnly` makes it hit only
   * the boss (it flies through regular enemies). Error unless `skill` is a projectile skill.
   */
  fireAt(
    skill: OwnedSkill,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    bossOnly = false,
  ): Projectile | null {
    if (skill.def.kind !== 'projectile') {
      throw new Error(`Skill is not a projectile skill: ${skill.def.id}`);
    }
    const projectile = this.group.getFirstDead(false) as Projectile | null;
    if (projectile === null) return null;
    aimVelocity(fromX, fromY, toX, toY, skill.stats.speed, this.scratch);
    projectile.launch(
      skill.def,
      skill.stats,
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

  /** Releases projectiles that travelled further than their range. */
  private releaseOutOfRange(): void {
    const projectiles = this.allProjectiles();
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
   * Fires one shot of `skill` from the player if its cooldown is ready and an enemy is in range.
   * The shot has `stats.count` projectiles: the first at the boss if it is alive and in range, else
   * the nearest enemy; the k-th after it at the k-th nearest remaining enemy in range. Extra
   * projectiles (fewer enemies than projectiles) go to the first one's target. A full pool skips the
   * rest of the shot; the cooldown is consumed if at least one projectile flew. `nowMs` is run time.
   */
  private fireIfReady(skill: OwnedSkill, nowMs: number): void {
    if (!skill.cooldown.isReady(nowMs)) return;
    const targets = this.enemies.members();
    const range = skill.stats.range;
    const firstIndex = findPriorityOrNearestInRange(
      this.player.x,
      this.player.y,
      targets,
      range,
      this.enemies.bossIndex,
    );
    if (firstIndex === -1) return;
    let firedAny = false;
    for (let shotNumber = 0; shotNumber < skill.stats.count; shotNumber++) {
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
        skill,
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
      skill.cooldown.tryFire(nowMs);
      this.shotCount++;
      this.onCast(skill.def, nowMs);
    }
  }
}
