import type { SkillFilter } from './skillStats';

/**
 * How a skill attacks: flying projectiles, blades circling the player, a burst around the player,
 * a melee strike on the nearest enemy with splash, or a buff on the player that deals no damage.
 */
export type SkillKind = 'projectile' | 'orbit' | 'nova' | 'strike' | 'buff';

/** A status a skill may put on each enemy it hits, from `fromLevel` on (Bash Lv 5: Fatal Blow). */
export interface SkillStatusOnHit<Status extends string = string> {
  readonly status: Status;
  /** Chance per enemy hit, 0 < x <= 100. */
  readonly chancePercent: number;
  /** Status duration in ms, > 0. */
  readonly durationMs: number;
  /**
   * What the status's strength means (as in `StatusTuning`): a fraction for vulnerable, damage per
   * tick for burn, 0 for statuses that use none (stun).
   */
  readonly strength: number;
  /** First skill level that rolls the status, 1..max level. */
  readonly fromLevel: number;
}

/**
 * What a `buff` skill does for the player while it is active (Endure): contact hits are cut, and
 * from `invulnerabilityFromLevel` on the hit window after every hit is longer.
 */
export interface SkillSelfBuff {
  /** How long the buff lasts once started, in run-clock ms, > 0. */
  readonly durationMs: number;
  /** Fraction of contact damage removed while active, in (0, 1]. */
  readonly contactDamageCut: number;
  /** Ms added to the player's hit window for the rest of the run, >= 0. */
  readonly invulnerabilityAddMs: number;
  /** First skill level that adds `invulnerabilityAddMs`, 1..max level. */
  readonly invulnerabilityFromLevel: number;
}

/**
 * A damage bonus a skill grants to the skills its filter matches after each cast. It lasts
 * `cooldownFraction` of the granting skill's current cooldown, so it always ends before the next
 * cast. Damage only, so applying or ending it never touches a cooldown.
 */
export interface SkillTimedBonus {
  readonly stat: 'damage';
  readonly filter: SkillFilter;
  /** Fraction added to the damage bonuses (0.2 = +20 %), > 0. */
  readonly bonus: number;
  /** Share of the granting skill's cooldown the bonus lasts, in (0, 1). */
  readonly cooldownFraction: number;
  /** Colour of the glow shown on the player while the bonus lasts (24-bit RGB). */
  readonly glowColor: number;
}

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
