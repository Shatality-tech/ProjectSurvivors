import { STATUS_TUNING } from '../data/statuses';
import type { StatusApplication } from '../enemies/rules/statusTypes';
import type { FeelSystem } from '../feel/FeelSystem';
import type { StatEffects } from '../progression/rules/stats';
import type { SkillHooks } from '../skills/kinds/skillKind';
import type { CombatSystem } from './CombatSystem';
import type { RunClock } from './rules/runClock';
import { scaledApplication } from './rules/statusScaling';

/** What `createSkillHooks` forwards to. Combat and the stat effects are read lazily (see below). */
export interface SkillHookParts {
  /** Combat is created after the skills, so the hooks reach it through this getter. */
  readonly combat: () => CombatSystem;
  /** The current stat effects, read at every use so `setStats` overrides and raises apply at once. */
  readonly statEffects: () => StatEffects;
  readonly feel: FeelSystem;
  readonly clock: RunClock;
  readonly isRunEnded: () => boolean;
}

/**
 * Builds the object the skill modules call back into the run through (built once per run).
 * Statuses a skill applies pass through the stat scaling here, in one place: STR lengthens pushes,
 * INT lengthens timed statuses. The scaled copy goes into one owned scratch application, so the
 * caller's application is never mutated and nothing allocates per hit.
 */
export function createSkillHooks(parts: SkillHookParts): SkillHooks {
  const scratch: StatusApplication = { durationMs: 0, strength: 0, sourceX: 0, sourceY: 0 };
  return {
    hitEnemy: (enemy, amount, sourceId, crit = 'roll') =>
      parts.combat().damageEnemy(enemy, amount, 'hit', null, sourceId, crit),
    applyStatus: (enemy, status, application) => {
      const effects = parts.statEffects();
      scaledApplication(
        application,
        scratch,
        status === 'knockback',
        STATUS_TUNING.defs[status].usesDuration,
        1 + effects.knockbackBonus,
        1 + effects.statusDurationBonus,
      );
      const combat = parts.combat();
      const outcome = combat.applyStatus(enemy, status, scratch);
      // Only an applied status counts: an immune boss took nothing.
      if (outcome === 'applied') combat.recordSkillStatus(status, scratch);
      return outcome;
    },
    pullEnemy: (enemy, application) => parts.combat().applyStatus(enemy, 'knockback', application),
    pushScale: () => 1 + parts.statEffects().knockbackBonus,
    buffDurationScale: () => 1 + parts.statEffects().statusDurationBonus,
    statusFlash: (enemy, color) => parts.feel.flashEnemyStatus(enemy, parts.clock.elapsedMs, color),
    isRunEnded: parts.isRunEnded,
  };
}
