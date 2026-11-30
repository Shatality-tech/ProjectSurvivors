import type { SkillDef } from '../../data/skills';
import type { OwnedSkill } from '../SkillLoadout';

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
  /** The run ended: hide anything that would otherwise stay frozen on screen. */
  hideEffects(): void;
  /** Scene shutdown: destroy plain game objects (they don't destroy themselves). */
  destroy(): void;
}
