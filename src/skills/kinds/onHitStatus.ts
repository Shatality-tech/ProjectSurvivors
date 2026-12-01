import type { StatusApplication } from '../../enemies/rules/statusTypes';
import type { Enemy } from '../../enemies/Enemy';
import { gameRng } from '../../shared/rng';
import { rollsNeeded } from '../rules/skillEffects';
import { rollsStatus } from '../rules/strike';
import type { OwnedSkill } from '../SkillLoadout';
import type { SkillHooks } from './skillKind';

/**
 * What a kind module builds once to apply on-hit statuses: the combat hooks, one reused
 * `StatusApplication` (refilled for every enemy) and the player whose position is the source.
 */
export interface OnHitStatusContext {
  readonly hooks: SkillHooks;
  readonly application: StatusApplication;
  readonly player: { readonly x: number; readonly y: number };
}

/**
 * Puts the skill's on-hit status on `enemy`, if it has one at its current level. A status below
 * 100 % draws the `combat` stream once and applies only on a success; a certain status draws
 * nothing, so it never shifts seeded rolls. Returns true if a roll was drawn (the strike counts
 * them). No allocation: the application is the caller's.
 */
export function applyOnHitStatus(
  enemy: Enemy,
  skill: OwnedSkill,
  context: OnHitStatusContext,
): boolean {
  const onHit = skill.def.statusOnHit;
  if (onHit === null || skill.level < onHit.fromLevel) return false;
  const needsRoll = rollsNeeded(onHit.chancePercent);
  if (needsRoll && !rollsStatus(onHit.chancePercent, gameRng('combat').next())) return true;
  const application = context.application;
  application.durationMs = skill.effect.durationMs;
  application.strength = skill.effect.strength;
  application.sourceX = context.player.x;
  application.sourceY = context.player.y;
  context.hooks.applyStatus(enemy, onHit.status, application);
  return needsRoll;
}
