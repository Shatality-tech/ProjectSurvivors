import type { UpgradeLabels, SkillStats, SkillUpgrade } from '../skills/rules/skillStats';
import type { KindLimits } from '../skills/rules/kindLimits';
import type {
  SkillEvolution,
  SkillKind,
  SkillSelfBuff,
  SkillStatusOnHit,
  SkillTags,
  SkillTimedBonus,
} from '../skills/rules/skillTypes';
import type { StatusId } from '../enemies/rules/statusTypes';
import { ELEMENT_PALETTE } from './elements';

/** Identifier of a skill; also the key in `SKILLS`. */
export type SkillId = 'bash' | 'fireBolt' | 'sight' | 'magnumBreak' | 'provoke' | 'endure';

/**
 * A skill type (docs/design-numbers.md section 7). Stat meaning per kind: range = projectile travel /
 * orbit radius / nova radius; cooldownMs = fire interval (projectile, nova) / per-blade re-hit
 * interval (orbit); speed = px/s (projectile) / degrees per second (orbit) / unused (nova, strike);
 * count = projectiles per shot / blades / unused; pierce is unused outside projectiles; range for a
 * strike = reach to its target (centre to centre); area = strike splash radius, 0 for other kinds.
 * A buff skill uses only cooldownMs (the cooldown from its activation); its other stats are unused.
 */
export interface SkillDef {
  readonly id: SkillId;
  readonly kind: SkillKind;
  readonly name: string;
  /** Card text when offered as a new skill. */
  readonly description: string;
  readonly color: number;
  /** projectile: body radius px; orbit: blade radius px; nova: ring texture radius px (scaled to the nova radius); strike: flash texture radius px (scaled to the splash area). */
  readonly radius: number;
  /** Nouns for upgrade card text. */
  readonly labels: UpgradeLabels;
  /** Damage type, element and families; stat modifiers pick their targets by these. */
  readonly tags: SkillTags;
  /** Level 1 stats. */
  readonly base: SkillStats;
  /** What levels 2..5 add, in order. */
  readonly upgrades: readonly SkillUpgrade[];
  /** A status each hit may put on the enemy it lands on, from a level on; null for none. */
  readonly statusOnHit: SkillStatusOnHit<StatusId> | null;
  /** px every enemy a nova hits is pushed away from the player (statuses: bosses move less); 0 for none. */
  readonly knockbackPx: number;
  /** What a buff skill does for the player; set exactly for kind `buff`. */
  readonly selfBuff: SkillSelfBuff | null;
  /** A damage bonus this skill grants other skills after each cast; null for none. */
  readonly timedBonus: SkillTimedBonus | null;
  /** How the skill's effect texture is drawn: `plain` is the shape of its kind, `flameBurst` a ring with flame tongues. */
  readonly look: 'plain' | 'flameBurst' | 'filledRing';
  /**
   * Skills that must be owned before this one is offered (genre-research P6). Validated by the data
   * tests; nothing reads it until a class needs it.
   */
  readonly requires: readonly SkillId[];
  /** How this skill evolves, or null. Validated by the data tests; unused until phase 19. */
  readonly evolution: SkillEvolution<SkillId> | null;
  /** Shows the skill name over the player's head when it fires; only for big, slow skills. */
  readonly callOut: boolean;
}

/**
 * Endure's aura: ring stroke and radius in px, pulse period in run-clock ms, the scale range it
 * pulses between, and the gap between the sprite top and the shield icon over the head.
 */
export const BUFF_AURA = {
  strokePx: 4,
  radius: 28,
  pulseMs: 400,
  minScale: 0.9,
  maxScale: 1.1,
  iconGapPx: 6,
} as const;

/** All skills. */
export const SKILLS: Readonly<Record<SkillId, SkillDef>> = {
  bash: {
    id: 'bash',
    kind: 'strike',
    name: 'Bash',
    description: 'Hits the nearest enemy within 70 px for 20, 30 px splash',
    color: 0xffd9a0,
    radius: 32,
    labels: { count: 'hit', range: 'reach', speed: 'speed', area: 'splash' },
    tags: { damageType: 'physical', element: 'neutral', families: ['melee'] },
    base: { damage: 20, cooldownMs: 1000, count: 1, pierce: 0, speed: 0, range: 70, area: 30 },
    upgrades: [{ damageAdd: 6 }, { cooldownPercent: -20 }, { areaAdd: 15 }, { damageAdd: 8 }],
    statusOnHit: { status: 'stun', chancePercent: 25, durationMs: 1000, strength: 0, fromLevel: 5 },
    knockbackPx: 0,
    selfBuff: null,
    timedBonus: null,
    look: 'plain',
    requires: [],
    evolution: null,
    callOut: false,
  },
  fireBolt: {
    id: 'fireBolt',
    kind: 'projectile',
    name: 'Fire Bolt',
    description: 'Fires at the nearest enemy, 10 damage',
    color: 0xff8a2a,
    radius: 4,
    labels: { count: 'fire bolt', range: 'range', speed: 'speed', area: 'area' },
    tags: { damageType: 'magic', element: 'fire', families: ['bolt'] },
    base: { damage: 10, cooldownMs: 800, count: 1, pierce: 1, speed: 400, range: 400, area: 0 },
    upgrades: [
      { countAdd: 1 },
      { damageAdd: 5 },
      { cooldownPercent: -20 },
      { countAdd: 1, pierceAdd: 1 },
    ],
    statusOnHit: null,
    knockbackPx: 0,
    selfBuff: null,
    timedBonus: null,
    look: 'plain',
    requires: [],
    evolution: null,
    callOut: false,
  },
  sight: {
    id: 'sight',
    kind: 'orbit',
    name: 'Sight',
    description: '1 blade circles you, 8 damage',
    color: 0xe0e6f0,
    radius: 8,
    labels: { count: 'blade', range: 'radius', speed: 'turn speed', area: 'area' },
    tags: { damageType: 'magic', element: 'fire', families: [] },
    base: { damage: 8, cooldownMs: 500, count: 1, pierce: 0, speed: 180, range: 70, area: 0 },
    upgrades: [
      { countAdd: 1 },
      { damageAdd: 4 },
      { countAdd: 1 },
      { rangeAdd: 20, speedPercent: 25 },
    ],
    statusOnHit: null,
    knockbackPx: 0,
    selfBuff: null,
    timedBonus: null,
    look: 'plain',
    requires: [],
    evolution: null,
    callOut: false,
  },
  magnumBreak: {
    id: 'magnumBreak',
    kind: 'nova',
    name: 'Magnum Break',
    description:
      'Fire burst within 90 px, 12 damage every 2 s, knocks back, then +20% physical damage',
    color: 0xff9f43,
    radius: 64,
    labels: { count: 'burst', range: 'radius', speed: 'speed', area: 'area' },
    tags: { damageType: 'physical', element: 'fire', families: ['melee'] },
    base: { damage: 12, cooldownMs: 2000, count: 1, pierce: 0, speed: 0, range: 90, area: 0 },
    upgrades: [
      { rangeAdd: 15 },
      { damageAdd: 6 },
      { cooldownPercent: -20 },
      { rangeAdd: 15, damageAdd: 6 },
    ],
    statusOnHit: {
      status: 'burn',
      chancePercent: 100,
      durationMs: 3000,
      strength: 2,
      fromLevel: 5,
    },
    knockbackPx: 40,
    selfBuff: null,
    timedBonus: {
      stat: 'damage',
      filter: { damageType: 'physical' },
      bonus: 0.2,
      cooldownFraction: 0.5,
      glowColor: ELEMENT_PALETTE.fire.main,
    },
    look: 'flameBurst',
    requires: [],
    evolution: null,
    callOut: true,
  },
  provoke: {
    id: 'provoke',
    kind: 'nova',
    name: 'Provoke',
    description: 'Every 6 s, enemies within 150 px take +15% damage',
    color: 0xe02a2a,
    radius: 64,
    labels: { count: 'burst', range: 'radius', speed: 'speed', area: 'area' },
    tags: { damageType: null, element: 'neutral', families: [] },
    base: { damage: 0, cooldownMs: 6000, count: 1, pierce: 0, speed: 0, range: 150, area: 0 },
    upgrades: [
      { rangeAdd: 30 },
      { effectStrengthAdd: 0.05 },
      { effectDurationAdd: 1000 },
      { rangeAdd: 30, effectStrengthAdd: 0.05 },
    ],
    statusOnHit: {
      status: 'vulnerable',
      chancePercent: 100,
      durationMs: 3000,
      strength: 0.15,
      fromLevel: 1,
    },
    knockbackPx: 0,
    selfBuff: null,
    timedBonus: null,
    look: 'filledRing',
    requires: [],
    evolution: null,
    callOut: true,
  },
  endure: {
    id: 'endure',
    kind: 'buff',
    name: 'Endure',
    description: 'When hit: -50% contact damage for 2\u00a0s, every 12\u00a0s',
    color: 0xfff2b0,
    radius: BUFF_AURA.radius,
    labels: { count: 'bolt', range: 'range', speed: 'speed', area: 'area' },
    tags: { damageType: null, element: 'neutral', families: [] },
    base: { damage: 0, cooldownMs: 12000, count: 1, pierce: 0, speed: 0, range: 0, area: 0 },
    upgrades: [
      { effectDurationAdd: 1000 },
      { cooldownPercent: -20 },
      { effectDurationAdd: 1000 },
      {},
    ],
    statusOnHit: null,
    knockbackPx: 0,
    selfBuff: {
      durationMs: 2000,
      contactDamageCut: 0.5,
      invulnerabilityAddMs: 200,
      invulnerabilityFromLevel: 5,
    },
    timedBonus: null,
    look: 'plain',
    requires: [],
    evolution: null,
    callOut: true,
  },
};

/** True if `value` is a skill id (own keys only, so 'toString' is rejected). */
export function isSkillId(value: string): value is SkillId {
  return Object.prototype.hasOwnProperty.call(SKILLS, value);
}

/** Orbit blade pool size; at least Sight's blade count at level 5. */
export const MAX_ORBIT_BLADES = 3;

/** Orbit skills a player can own at once: one blade pool. Sight is the only orbit skill planned. */
export const MAX_ORBIT_SKILLS = 1;

/** Nova skills a player can own at once (one ring each); the active-skill slot cap (classes/README §2). */
export const MAX_NOVA_SKILLS = 6;

/** Strike skills a player can own at once (one impact flash each). */
export const MAX_STRIKE_SKILLS = 6;

/** Buff skills a player can own at once (one aura each). */
export const MAX_BUFF_SKILLS = 6;

/** Skills of one kind a player can own at once; kinds not listed have no limit. */
export const MAX_SKILLS_OF_KIND: KindLimits = {
  orbit: MAX_ORBIT_SKILLS,
  nova: MAX_NOVA_SKILLS,
  strike: MAX_STRIKE_SKILLS,
  buff: MAX_BUFF_SKILLS,
};

/**
 * Skills with a `timedBonus` a player can own at once: the loadout precomputes one boosted stat
 * set, which assumes a single source (the data test checks the table has at most this many).
 */
export const MAX_TIMED_BONUS_SKILLS = 1;

/** How long the nova ring stays visible, in run-clock ms. */
export const NOVA_RING_MS = 250;

/** How long Bash's sword swing shows, in run-clock ms, and the angle it sweeps across the strike direction. */
export const STRIKE_SWING_MS = 150;
export const STRIKE_SWING_SWEEP_DEG = 120;

/** Distance in px from the player centre to the swinging sword. */
export const STRIKE_SWING_OFFSET_PX = 18;

/** How long Bash's slash streaks at the target fade over, in run-clock ms. */
export const STRIKE_SLASH_MS = 250;

/**
 * The fire bonus's look: glow radius in px, the alphas of its three concentric discs (outermost
 * first), and the additive overlay drawn on top of the player while the bonus lasts (its colour
 * and alpha; the player sprite itself is never tinted, a multiply tint turned the knight olive).
 */
export const TIMED_BONUS_LOOK = {
  glowRadius: 36,
  alphas: [0.3, 0.45, 0.6],
  overlayColor: 0xff8a2a,
  overlayAlpha: 0.6,
} as const;

/**
 * The casting circle under the player (magic skills) and the skill name call-out over the head
 * (skills with `callOut`). Times in run-clock ms, sizes in px, depths above the ground.
 */
export const CAST_LOOK = {
  circleDurationMs: 200,
  circleStartScale: 0.6,
  circleStartAlpha: 0.8,
  /** Under the bonus glow (0.9) and the player. */
  circleDepth: 0.85,
  callOutDurationMs: 900,
  callOutFadeStartMs: 600,
  callOutRisePx: 12,
  callOutGapPx: 4,
  /** A skill calls out at most this often. */
  callOutMinGapMs: 5000,
  /** Above the damage numbers (5). */
  callOutDepth: 6,
  callOutFontPx: 14,
  callOutColor: '#ffffff',
  callOutStroke: '#000000',
  callOutStrokePx: 3,
} as const;

/** Provoke's `filledRing` nova: stroke width in px and the alpha of its translucent fill. */
export const PROVOKE_RING = { strokePx: 5, fillAlpha: 0.2 } as const;

/** Share of its full size a nova ring starts at; it grows to full over `NOVA_RING_MS`. */
export const NOVA_RING_START_FRACTION = 0.3;

/** How long a strike's impact flash fades over, in run-clock ms. */
export const STRIKE_FLASH_MS = 150;

/** Upper bounds on a skill's pierce and projectiles per shot (sizes the hit list and exclusion list). */
export const MAX_PIERCE = 8;
export const MAX_PROJECTILE_COUNT = 8;

/** The Wizard's starting skill, at level 1 (design-numbers section 1); see `characters.ts`. */
export const STARTING_SKILL: SkillId = 'fireBolt';

/**
 * Highest total cooldown reduction from all modifiers together (0.75: a cooldown never drops below
 * 25 % of its level value), so stacked AGI, Awakening Potion and masteries can't reach 100 %.
 * First guess, retuned in phase 39. Today's maximum is Haste L5 = 0.40.
 */
export const MAX_COOLDOWN_REDUCTION = 0.75;
