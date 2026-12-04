import type { SkillFilter } from './skillStats';

/**
 * How a skill attacks: flying projectiles, blades circling the player, a burst around the player,
 * a melee strike on the nearest enemy with splash (or hits by enemy size, or a launch), an instant
 * line toward the nearest enemy, an instant fan in the movement direction (`cone`), a thrown
 * weapon that flies out and back (`bounce`), a chance to answer a hit on the player (`proc`), or a
 * buff on the player that deals no damage.
 */
export type SkillKind =
  'projectile' | 'orbit' | 'nova' | 'strike' | 'line' | 'cone' | 'bounce' | 'proc' | 'buff';

/**
 * What makes a strike a launch (Bowling Bash): its target flies `distancePx` straight away from
 * the player and every enemy on that path is hit and pushed `pathPushPx` the same way.
 */
export interface SkillLaunch {
  /** px the target is launched at level 1 (`launchAdd` upgrades lengthen it), > 0. */
  readonly distancePx: number;
  /** px every enemy on the path is pushed along it, >= 0. */
  readonly pathPushPx: number;
  /** What each launched target does where it lands (Storm Blast); null for none (Bowling Bash). */
  readonly landingBlast: SkillLandingBlast | null;
}

/**
 * A blast where a launched target lands, once its push ends: every other enemy whose centre is
 * within `radiusPx` of that point takes `damageFraction` of the cast's hit damage and is pushed
 * `pushPx` away from it.
 */
export interface SkillLandingBlast {
  /** Blast radius in px (centre distance), > 0. */
  readonly radiusPx: number;
  /** Fraction of the cast's hit damage each enemy takes, in (0, 1]. */
  readonly damageFraction: number;
  /** px each enemy is pushed away from the landing point, > 0. */
  readonly pushPx: number;
}

/** Where a cone aims: along the player's move direction, or at the densest group in range. */
export type ConeAim = 'move' | 'densest';

/** Which enemy a strike picks as its target: the nearest, the boss else the nearest, or the toughest. */
export type TargetRule = 'nearest' | 'bossFirst' | 'toughest';

/**
 * What a strike does after the hits on its target (Clashing Spiral, Hundred Spears): every other
 * enemy whose edge is within `radiusPx` of the target's cast-time position takes one hit of
 * `damageScale` times the skill's final damage and is pushed `pushPx` away from that point.
 */
export interface SkillFinisher {
  /** Burst radius in px, > 0. */
  readonly radiusPx: number;
  /** Multiple of the skill's final damage, > 0. */
  readonly damageScale: number;
  /** px each burst enemy is pushed away from the target, >= 0 (0 = no push at all). */
  readonly pushPx: number;
}

/**
 * A chance for each landed hit of a strike to throw one free weapon (Hundred Spears throws a Spear
 * Boomerang): a `bounce` skill at a fixed level, with the owner's current modifiers.
 */
export interface SkillFreeThrow<Id extends string = string> {
  /** The thrown skill's id (kind `bounce`). */
  readonly skill: Id;
  /** Level whose stats the thrown weapon has, 1..that skill's max level. */
  readonly level: number;
  /** Chance per landed hit, 0 < x <= 100. */
  readonly chancePercent: number;
}

/** When a `proc` skill rolls: when an enemy's contact hit is about to land on the player. */
export type ProcTrigger = 'contactHit';

/** What a `proc` skill answers (Counter Attack): the trigger and its chance at level 1. */
export interface SkillProc {
  readonly trigger: ProcTrigger;
  /** Chance per trigger at level 1, in (0, 1]; `effectStrengthAdd` upgrades raise it. */
  readonly chance: number;
  /** True when the answer hit is a sure crit (Counter Attack, as in RO); false rolls the crit chance. */
  readonly sureCrit: boolean;
}

/**
 * What makes a nova hit harder in its middle (Ignition Break): enemies whose centre is within
 * `radiusPx` of the player take `damageMultiplier` times the damage.
 */
export interface SkillInnerBurst {
  /** Inner radius in px, > 0 and below the nova's range. */
  readonly radiusPx: number;
  /** Multiple of the nova's damage inside the inner radius, > 1. */
  readonly damageMultiplier: number;
}

/**
 * A nova that also fires, free, on every block of a proc skill (Ignition Break on Counter
 * Attack's blocks), at most once per `minGapMs`.
 */
export interface SkillBlockBurst {
  /** Least ms between two block-fired bursts, > 0. */
  readonly minGapMs: number;
}

/**
 * A timed window of a proc skill (Death Bound): open `openMs` out of every `periodMs`, it cuts
 * contact damage and deals each landed contact hit back to the enemies around the player.
 */
export interface SkillReflectWindow {
  /** Ms from one opening to the next; the first opening is as soon as the skill is owned. */
  readonly periodMs: number;
  /** Ms the window stays open, in (0, periodMs]. */
  readonly openMs: number;
  /** Fraction of contact damage removed while open, in (0, 1). */
  readonly contactDamageCut: number;
  /** Multiple of the hit's raw contact damage dealt back, > 0. */
  readonly reflectMultiplier: number;
  /** Enemies whose centre is within this many px of the player take the reflect, > 0. */
  readonly radiusPx: number;
}

/** How big an enemy is for skills that hit a different number of times by size (Clashing Spiral). */
export type TargetSize = 'small' | 'medium' | 'large';

/** Hits a strike lands on a target of each size (an integer >= 1 each). */
export type HitsBySize = Readonly<Record<TargetSize, number>>;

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

/** What starts a buff: the first contact hit that lands (Endure) or its own cooldown (Frenzy). */
export type BuffTrigger = 'contactHit' | 'timer';

/**
 * Bonuses every other skill gets while a timer buff is active (Frenzy). The damage bonus joins the
 * skills' damage bonus sum; the cooldown reduction joins the cooldown-reduction sum, but only for
 * cooldowns that start while the buff is active (a running cooldown is never shortened).
 */
export interface SkillActiveBonus {
  /** Fraction added to the damage bonuses (0.4 = +40 %), > 0. */
  readonly damageBonus: number;
  /** Fraction added to the cooldown reductions (0.3 = -30 %), in (0, 1). */
  readonly cooldownReduction: number;
}

/**
 * A status a timer buff puts on the enemies near the player at its start and every `everyMs`
 * while it is active (Frenzy: Provoke's vulnerable mark).
 */
export interface SkillBuffPulse<Status extends string = string> {
  readonly status: Status;
  /** What the status's strength means, as in `SkillStatusOnHit`. */
  readonly strength: number;
  readonly durationMs: number;
  /** Enemies whose centre is within this many px of the player are marked, > 0. */
  readonly rangePx: number;
  /** Ms between pulses while the buff is active, > 0. */
  readonly everyMs: number;
  /** Each pulse also pulls every enemy in range toward the player; null for no pull. */
  readonly taunt: SkillTaunt | null;
}

/**
 * A pull toward the player that a nova or buff pulse applies to every enemy in range: the enemy
 * moves `pullPx` closer, but never closer than `stopAtPx` centre to centre (an enemy already that
 * close is not moved).
 */
export interface SkillTaunt {
  /** Distance an enemy is pulled per pulse, > 0 (a boss moves a quarter of it). */
  readonly pullPx: number;
  /** Closest an enemy may be pulled to the player's centre, >= 0. */
  readonly stopAtPx: number;
}

/**
 * What a `buff` skill does for the player while it is active (Endure, Frenzy): contact hits are
 * cut, and from `invulnerabilityFromLevel` on the hit window after every hit is longer. A
 * `timer` buff also starts on its own, may grant an active bonus to the other skills and pulse a status.
 */
export interface SkillSelfBuff<Status extends string = string> {
  /** What starts the buff. */
  readonly trigger: BuffTrigger;
  /** How long the buff lasts once started, in run-clock ms, > 0. */
  readonly durationMs: number;
  /** Fraction of contact damage removed while active, in (0, 1]. */
  readonly contactDamageCut: number;
  /** Ms added to the player's hit window for the rest of the run, >= 0. */
  readonly invulnerabilityAddMs: number;
  /** First skill level that adds `invulnerabilityAddMs`, 1..max level. */
  readonly invulnerabilityFromLevel: number;
  /** Bonuses to the other skills while active; `timer` buffs only, else null. */
  readonly activeBonus: SkillActiveBonus | null;
  /** A status pulsed on nearby enemies while active; `timer` buffs only, else null. */
  readonly pulse: SkillBuffPulse<Status> | null;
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
