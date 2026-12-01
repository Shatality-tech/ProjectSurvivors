import type { StatusApplication, StatusOutcome } from '../../enemies/rules/statusTypes';
import type { Enemy } from '../../enemies/Enemy';
import { gameRng } from '../../shared/rng';
import { rollsNeeded } from '../rules/skillEffects';
import { rollsStatus } from '../rules/strike';
import type { OwnedSkill } from '../SkillLoadout';
import type { SkillHooks } from './skillKind';

/** What `applyOnHitStatus` did; one object per context, overwritten by every call. */
export interface OnHitStatusResult {
  /** True if a roll was drawn from the `combat` stream. */
  rolled: boolean;
  /** What the status did to the enemy; null if none was applied (no status yet, or a missed roll). */
  outcome: StatusOutcome | null;
}

/**
 * What a kind module builds once to apply on-hit statuses: the combat hooks, one reused
 * `StatusApplication` (refilled for every enemy), the player whose position is the source, and the
 * reused result.
 */
export interface OnHitStatusContext {
  readonly hooks: SkillHooks;
  readonly application: StatusApplication;
  readonly player: { readonly x: number; readonly y: number };
  readonly result: OnHitStatusResult;
}

/**
 * Puts the skill's on-hit status on `enemy`, if it has one at its current level. A status below
 * 100 % draws the `combat` stream once and applies only on a success; a certain status draws
 * nothing, so it never shifts seeded rolls. Returns the context's result (rolled or not, and the
 * outcome). No allocation: the application and the result are the caller's.
 */
export function applyOnHitStatus(
  enemy: Enemy,
  skill: OwnedSkill,
  context: OnHitStatusContext,
): OnHitStatusResult {
  const result = context.result;
  result.rolled = false;
  result.outcome = null;
  const onHit = skill.def.statusOnHit;
  if (onHit === null || skill.level < onHit.fromLevel) return result;
  if (rollsNeeded(onHit.chancePercent)) {
    result.rolled = true;
    if (!rollsStatus(onHit.chancePercent, gameRng('combat').next())) return result;
  }
  const application = context.application;
  application.durationMs = skill.effect.durationMs;
  application.strength = skill.effect.strength;
  application.sourceX = context.player.x;
  application.sourceY = context.player.y;
  result.outcome = context.hooks.applyStatus(enemy, onHit.status, application);
  return result;
}
