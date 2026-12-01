import type { SkillDef } from '../../data/skills';
import type { Enemy } from '../../enemies/Enemy';
import type { StatusApplication, StatusId, StatusOutcome } from '../../enemies/rules/statusTypes';
import type { OwnedSkill } from '../SkillLoadout';

/**
 * What the skill modules call back into the run for. One object built once by GameScene (combat
 * does not exist yet when the skills are created, so these forward to it lazily).
 */
export interface SkillHooks {
  /** Deals skill damage to an enemy through the one damage and kill path. */
  readonly hitEnemy: (enemy: Enemy, damage: number) => void;
  /** Puts a status on an enemy; null after the run ended or for an inactive enemy. */
  readonly applyStatus: (
    enemy: Enemy,
    status: StatusId,
    application: StatusApplication,
  ) => StatusOutcome | null;
  /** Flashes an enemy a skill just marked in `color` (a look only). */
  readonly statusFlash: (enemy: Enemy, color: number) => void;
  /** True once the run has ended; modules stop acting. */
  readonly isRunEnded: () => boolean;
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
  /** Right after a skill of this kind changed level (stats and effect are already updated). */
  onSkillLevelChanged(skill: OwnedSkill): void;
  /** The run ended: hide anything that would otherwise stay frozen on screen. */
  hideEffects(): void;
  /** Scene shutdown: destroy plain game objects (they don't destroy themselves). */
  destroy(): void;
}
