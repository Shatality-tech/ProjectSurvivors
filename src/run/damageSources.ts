import { EVOLUTIONS } from '../data/evolutions';
import { SKILLS, type SkillId } from '../data/skills';
import type { DamageSourceName } from './rules/damageTally';

/** Skill ids that are the evolution of another skill (shown with a star in the damage table). */
const EVOLVED_SKILLS: ReadonlySet<string> = new Set(
  Object.values(EVOLUTIONS).flatMap((evolution) =>
    evolution.kind === 'skill' ? [evolution.skill] : [],
  ),
);

/**
 * Display name of a damage tally source: a skill id (evolutions flagged) or a status id (`burn`,
 * `poison`, the keys poison and burn ticks are tallied under).
 */
export function damageSourceName(source: string): DamageSourceName {
  if (source === 'burn') return { name: 'Burn', evolved: false };
  if (source === 'poison') return { name: 'Poison', evolved: false };
  const skill = SKILLS[source as SkillId] as (typeof SKILLS)[SkillId] | undefined;
  // An unknown key (a source added without a name) shows its raw id rather than breaking the end screen.
  if (skill === undefined) return { name: source, evolved: false };
  return { name: skill.name, evolved: EVOLVED_SKILLS.has(source) };
}
