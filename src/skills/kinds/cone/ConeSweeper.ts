import type Phaser from 'phaser';
import type { SkillDef } from '../../../data/skills';
import type { Enemy } from '../../../enemies/Enemy';
import type { EnemySystem } from '../../../enemies/EnemySystem';
import type { StatusApplication } from '../../../enemies/rules/statusTypes';
import type { Player } from '../../../player/Player';
import { isSkillEnabled } from '../../../run/runOverrides';
import { coneLookFor } from '../../../data/skillLooks';
import type { HitLookFlags } from '../../rules/passiveLooks';
import { collectInCone, pickDensestAim } from '../../rules/cone';
import type { OwnedSkill } from '../../SkillLoadout';
import { applyOnHitStatus, type OnHitStatusContext } from '../onHitStatus';
import type { SkillKindBehaviour, SkillModuleHooks } from '../skillKind';
import { ConeLooks } from './ConeLooks';

/**
 * The cone kind (Brandish Spear): each owned cone skill, when its cooldown is ready and an enemy
 * is inside its cone, sweeps once. The cone reaches the skill's range and spans its angle; every
 * enemy inside is hit once for full damage and pushed `knockbackPx` away from the player. Enemies
 * are collected before any damage. With nothing inside the cooldown stays ready. A cone with
 * `coneAim: 'densest'` (Brandish Spear, Dragon Breath) points at the densest group within its range
 * and puts its on-hit status on every enemy it hits; one with `coneAim: 'move'` points along the
 * player's aim (the last movement direction). The looks are in `ConeLooks`.
 */
export class ConeSweeper implements SkillKindBehaviour {
  /** Casts this run by all cone skills together (the module is rebuilt per run). */
  firedCount = 0;
  /** Enemy hits this run (one per enemy per cast). */
  hitCount = 0;
  /** Degrees of the last cast's aim; null before the first cast. */
  lastAimDeg: number | null = null;
  readonly looks: ConeLooks;

  /** `collectInCone` output, sized to the enemy pool. */
  private readonly hitBuffer: number[];
  /** Scratch for `pickDensestAim`: indices of the enemies in range, sized to the enemy pool. */
  private readonly candidateBuffer: number[];
  /** The aim `pickDensestAim` writes. */
  private readonly densestAim = { x: 1, y: 0 };
  private readonly statusContext: OnHitStatusContext;
  /** Reused for the push of every enemy hit. */
  private readonly pushApplication: StatusApplication = {
    durationMs: 0,
    strength: 0,
    sourceX: 0,
    sourceY: 0,
  };

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    private readonly enemies: EnemySystem,
    private readonly hooks: SkillModuleHooks,
    lookFlags: HitLookFlags,
  ) {
    this.hitBuffer = new Array<number>(enemies.members().length).fill(0);
    this.candidateBuffer = new Array<number>(enemies.members().length).fill(0);
    this.statusContext = {
      hooks,
      application: { durationMs: 0, strength: 0, sourceX: 0, sourceY: 0 },
      player,
      result: { rolled: false, outcome: null },
    };
    this.looks = new ConeLooks(scene, player, lookFlags);
  }

  /** Adds the look pool to the registry; called by the scene after every other pool exists. */
  registerPools(): void {
    this.looks.registerPools();
  }

  updateBeforePhysics(): void {
    // Sweeps land after physics (see updateAfterPhysics).
  }

  /** Runs every owned cone skill in the order taken; stops once the run has ended. No allocation. */
  updateAfterPhysics(skills: readonly OwnedSkill[], tickedFrames: number, nowMs: number): void {
    let slot = 0;
    for (let i = 0; i < skills.length; i++) {
      const skill = skills[i]!;
      if (skill.def.kind !== 'cone') continue;
      if (this.hooks.isRunEnded()) return;
      if (tickedFrames > 0 && isSkillEnabled(skill.def.id) && skill.cooldown.isReady(nowMs)) {
        this.tryCast(slot, skill, nowMs);
      }
      slot++;
    }
    this.looks.update(nowMs);
  }

  /** Draws the fan texture for the new skill's angle now, so its first cast does not. */
  onSkillAdded(def: SkillDef): void {
    if (def.kind === 'cone') this.looks.prepareFan(def.base.area);
  }

  onSkillRemoved(): void {
    // Nothing is kept per skill by id: slots follow the loadout order, and the evolution hides the looks.
  }

  onSkillLevelChanged(): void {
    // Range, angle and damage are read from the skill's stats on every cast.
  }

  /** Hides every look (the run ended, or an evolution moved the cone slots). */
  hideEffects(): void {
    this.looks.hide();
  }

  /** Called from the scene's SHUTDOWN (plain images do not destroy themselves). */
  destroy(): void {
    this.looks.destroy();
  }

  /** One sweep: collects the enemies in the cone, fires the cooldown, then damages and pushes. */
  private tryCast(slot: number, skill: OwnedSkill, nowMs: number): void {
    const stats = skill.stats;
    const members = this.enemies.members();
    const player = this.player;
    let aimX = player.aimX;
    let aimY = player.aimY;
    if (skill.def.coneAim === 'densest') {
      const found = pickDensestAim(
        player.x,
        player.y,
        stats.range,
        stats.area / 2,
        members,
        this.candidateBuffer,
        this.densestAim,
      );
      if (!found) return;
      aimX = this.densestAim.x;
      aimY = this.densestAim.y;
    }
    const hitTotal = collectInCone(
      player.x,
      player.y,
      aimX,
      aimY,
      stats.range,
      stats.area / 2,
      members,
      this.hitBuffer,
    );
    if (hitTotal === 0) return;
    skill.cooldown.tryFire(nowMs);
    this.firedCount++;
    this.hooks.onCast(skill.def, nowMs);
    const aimDeg = (Math.atan2(aimY, aimX) * 180) / Math.PI;
    this.lastAimDeg = aimDeg;
    this.looks.start(slot, nowMs, aimDeg, stats.range, stats.area, coneLookFor(skill.def.id));
    for (let i = 0; i < hitTotal && !this.hooks.isRunEnded(); i++) {
      this.hitEnemy(members[this.hitBuffer[i]!]!, skill);
    }
  }

  /** Damage, then the on-hit status (if any), then the push away from the player. */
  private hitEnemy(enemy: Enemy, skill: OwnedSkill): void {
    this.hooks.hitEnemy(enemy, skill.stats.damage, skill.def.id);
    this.hitCount++;
    if (this.hooks.isRunEnded()) return;
    applyOnHitStatus(enemy, skill, this.statusContext);
    if (skill.def.knockbackPx <= 0) return;
    const application = this.pushApplication;
    application.strength = skill.def.knockbackPx;
    application.sourceX = this.player.x;
    application.sourceY = this.player.y;
    this.hooks.applyStatus(enemy, 'knockback', application);
  }
}
