/** How a skill attacks: flying projectiles, blades circling the player, or a burst around the player. */
export type SkillKind = 'projectile' | 'orbit' | 'nova';

/** Physical skills scale with STR, magic skills with INT (from phase 39). */
export type DamageType = 'physical' | 'magic';

/** RO elements. For now an element only picks colour, effect and status (classes/README §5). */
export type Element =
  'neutral' | 'fire' | 'water' | 'wind' | 'earth' | 'holy' | 'shadow' | 'ghost' | 'poison';

/** Family tags that masteries and cards target, e.g. every `bolt` or every `arrow` skill. */
export type SkillFamily =
  'bolt' | 'arrow' | 'melee' | 'spear' | 'shield' | 'song' | 'trap' | 'poison' | 'beast';

/**
 * What a skill is, for stat modifiers: they pick their targets by these tags, never by skill id.
 * Separate fields rather than one tag list, so a skill has at most one damage type and exactly one
 * element, and the `poison` element can't be mistaken for the `poison` family.
 */
export interface SkillTags {
  /** null for skills that deal no damage (debuff novas such as Provoke). */
  readonly damageType: DamageType | null;
  readonly element: Element;
  readonly families: readonly SkillFamily[];
}

/**
 * How a skill evolves (classes/README §10). `Id` is the skill id type (plain strings in rules).
 * - partner: this skill at max level plus `partner` owned at any level.
 * - union: this skill and `unionWith` both at max level merge into one, freeing a slot; both
 *   entries name each other and the same `evolvesInto`.
 */
export type SkillEvolution<Id extends string = string> =
  | { readonly type: 'partner'; readonly partner: Id; readonly evolvesInto: Id }
  | { readonly type: 'union'; readonly unionWith: Id; readonly evolvesInto: Id };
