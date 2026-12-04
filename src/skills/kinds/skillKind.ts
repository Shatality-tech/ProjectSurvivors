import type { SkillDef, SkillId } from '../../data/skills';
import type { CritMode } from '../../run/rules/crit';
import type { Enemy } from '../../enemies/Enemy';
import type { StatusApplication, StatusId, StatusOutcome } from '../../enemies/rules/statusTypes';
import type { OwnedSkill } from '../SkillLoadout';
import type { SkillStats } from '../rules/skillStats';

/**
 * What the skill modules call back into the run for. One object built once by GameScene (combat
 * does not exist yet when the skills are created, so these forward to it lazily).
 */
export interface SkillHooks {
  /**
   * Deals skill damage to an enemy through the one damage and kill path; `sourceId` is the skill
   * credited in the damage tally. `crit` defaults to `'roll'` (see `CritMode`).
   */
  readonly hitEnemy: (enemy: Enemy, damage: number, sourceId: SkillId, crit?: CritMode) => void;
  /**
   * Puts a status on an enemy; null after the run ended or for an inactive enemy. The run scales
   * a skill's knockback distance by STR and its timed statuses by INT; the caller's application
   * is not changed.
   */
  readonly applyStatus: (
    enemy: Enemy,
    status: StatusId,
    application: StatusApplication,
  ) => StatusOutcome | null;
  /**
   * Pulls an enemy (Provoke, Frenzy, Phantom Thrust): the knockback status at its own distance,
   * not scaled by STR (a pull is not a push). Null after the run ended or for an inactive enemy.
   */
  readonly pullEnemy: (enemy: Enemy, application: StatusApplication) => StatusOutcome | null;
  /** Factor STR puts on every push distance (1 + knockback bonus), for planned launch paths. */
  readonly pushScale: () => number;
  /** Factor INT puts on a self buff's active time (1 + duration bonus). */
  readonly buffDurationScale: () => number;
  /** Flashes an enemy a skill just marked in `color` (a look only). */
  readonly statusFlash: (enemy: Enemy, color: number) => void;
  /** True once the run has ended; modules stop acting. */
  readonly isRunEnded: () => boolean;
}

/** Reported by a kind module each time one of its skills fires, with the run-clock time in ms (drives the cast looks). */
export type SkillCastCallback = (def: SkillDef, nowMs: number) => void;

/** `SkillHooks` plus the cast report: what a module that also drives the cast looks is given. */
export interface SkillModuleHooks extends SkillHooks {
  /** A skill of this module just fired. */
  readonly onCast: SkillCastCallback;
}

/**
 * Throws a bounce skill's weapon outside that skill's own cast (Hundred Spears' free spear). The
 * bounce module implements it; strikes get it through `StrikeHooks`.
 */
export interface FreeThrower {
  /**
   * Throws one weapon of `def` with `stats` from the player toward (targetX, targetY), without
   * touching any cooldown. False when no weapon is free (nothing is thrown). `sourceId` is the skill
   * credited with the spear's damage in the tally (the striking skill, not `def`).
   */
  throwFree(
    def: SkillDef,
    stats: SkillStats,
    targetX: number,
    targetY: number,
    sourceId: SkillId,
  ): boolean;
}

/** `SkillModuleHooks` plus the free thrower: what the strike module is given. */
export interface StrikeHooks extends SkillModuleHooks {
  readonly freeThrower: FreeThrower;
}

/** Pool size and cast report of the projectile module. */
export interface ProjectileLauncherOptions {
  /** Projectiles preallocated for the run. */
  readonly poolSize: number;
  /** A shot was fired. */
  readonly onCast: SkillCastCallback;
}

/**
 * The behaviour of one skill kind (projectile, orbit, nova…). Each module acts only on the owned
 * skills of its own kind: it gets every owned skill, in the order taken, and skips the others
 * (no allocation). `SkillSystem` calls the modules in a fixed kind order every frame. Adding a kind
 * = one module implementing this, plus its entry in `SkillSystem`.
 */
export interface SkillKindBehaviour {
  /** PRE_UPDATE, after EnemySystem.update, before physics. `nowMs` is run-clock time. */
  updateBeforePhysics(skills: readonly OwnedSkill[], nowMs: number): void;
  /** From GameScene.update(), after physics. `tickedFrames` = run-clock frames that just ticked. */
  updateAfterPhysics(skills: readonly OwnedSkill[], tickedFrames: number, nowMs: number): void;
  /** Right after a skill of this kind is taken. */
  onSkillAdded(def: SkillDef): void;
  /**
   * Right after a skill of this kind left the loadout (an evolution replaced it, or a union
   * merged it), before the evolved skill is added: a module that keeps per-skill slots frees its
   * slot and shifts the later ones down.
   */
  onSkillRemoved(def: SkillDef): void;
  /** Right after a skill of this kind changed level (stats and effect are already updated). */
  onSkillLevelChanged(skill: OwnedSkill): void;
  /** The run ended: hide anything that would otherwise stay frozen on screen. */
  hideEffects(): void;
  /** Scene shutdown: destroy plain game objects (they don't destroy themselves). */
  destroy(): void;
}
