import type { UpgradeLabels, SkillStats, SkillUpgrade } from '../skills/rules/skillStats';
import type { KindLimits } from '../skills/rules/kindLimits';
import type {
  HitsBySize,
  SkillBlockBurst,
  SkillFinisher,
  SkillFreeThrow,
  SkillInnerBurst,
  ConeAim,
  SkillKind,
  SkillLaunch,
  SkillProc,
  SkillReflectWindow,
  SkillSelfBuff,
  SkillStatusOnHit,
  SkillTaunt,
  SkillTags,
  SkillTimedBonus,
  TargetRule,
} from '../skills/rules/skillTypes';
import type { StatusId } from '../enemies/rules/statusTypes';
import { ELEMENT_PALETTE } from './elements';

/** Identifier of a skill; also the key in `SKILLS`. */
export type SkillId =
  | 'bash'
  | 'fireBolt'
  | 'sight'
  | 'magnumBreak'
  | 'provoke'
  | 'endure'
  | 'pierce'
  | 'sonicWave'
  | 'bowlingBash'
  | 'brandishSpear'
  | 'spearBoomerang'
  | 'counterAttack'
  | 'clashingSpiral'
  | 'hundredSpears'
  | 'phantomThrust'
  | 'ignitionBreak'
  | 'frenzy'
  | 'deathBound'
  | 'dragonBreath'
  | 'windCutter'
  | 'stormBlast';

/**
 * How a skill's effect is drawn: `plain` is the shape of its kind, `flameBurst` and `filledRing`
 * are nova rings, `chop` an overhead chop onto the target (unused since Bash swings again, owner 2026-12-11), `windSpin` a nova ring with two turning crescents, `wave` a blade wave, `drill`, `flurry` and `phantom` the spear evolutions' looks.
 */
export type SkillLook =
  | 'plain'
  | 'flameBurst'
  | 'filledRing'
  | 'wave'
  | 'drill'
  | 'flurry'
  | 'phantom'
  | 'windSpin'
  | 'chop';

/**
 * A skill type (docs/design-numbers.md section 7). Stat meaning per kind: range = projectile travel /
 * orbit radius / nova radius; cooldownMs = fire interval (projectile, nova) / per-blade re-hit
 * interval (orbit); speed = px/s (projectile) / degrees per second (orbit) / unused (nova, strike);
 * count = projectiles per shot / blades / unused; pierce is unused outside projectiles; range for a
 * strike = reach to its target (centre to centre); area = strike splash radius, 0 for other kinds.
 * A line skill (spear thrust, blade wave) uses range = length px, area = full width px, count = thrusts
 * per cast and knockbackPx = the push along the line. A strike with `hitsBySize` may have area 0.
 * A cone skill (Brandish Spear) uses range = reach px, area = the cone's full angle in degrees,
 * count = unused and knockbackPx = the push away from the player; the angle sits in `area`, so a
 * future `area` modifier must filter by kind. A bounce skill (Spear Boomerang) uses range = how far
 * the spear flies out before it turns, speed = px/s, count = spears per throw and `radius` = the
 * spear's hit radius. A proc skill (Counter Attack) has no cooldown (0) and no range; its chance
 * comes from `proc` plus the `effectStrengthAdd` of its upgrades. A strike with `launch` (Bowling
 * Bash) uses count = enemies launched per cast and may have area 0.
 * A buff skill uses only cooldownMs (the cooldown from its activation); its other stats are unused.
 */
export interface SkillDef {
  readonly id: SkillId;
  readonly kind: SkillKind;
  readonly name: string;
  /** Card text when offered as a new skill. */
  readonly description: string;
  readonly color: number;
  /** projectile: body radius px; orbit: blade radius px; nova: ring texture radius px (scaled to the nova radius); strike: flash texture radius px (scaled to the splash area; every strike skill uses Bash's); line: unused (kept positive). */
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
  readonly selfBuff: SkillSelfBuff<StatusId> | null;
  /** A damage bonus this skill grants other skills after each cast; null for none. */
  readonly timedBonus: SkillTimedBonus | null;
  /** How the skill's effect texture is drawn: `plain` is the shape of its kind, `flameBurst` a ring with flame tongues. */
  readonly look: SkillLook;
  /**
   * Skills that must be owned before this one is offered (genre-research P6). Validated by the data
   * tests; nothing reads it until a class needs it.
   */
  readonly requires: readonly SkillId[];
  /** Shows the skill name over the player's head when it fires (a proc: when it blocks); false only for Sight, an always-on orbit with no cast moment. */
  readonly callOut: boolean;
  /** Hits a strike lands on a target of each size (Clashing Spiral); null for one hit. Strikes only. */
  readonly hitsBySize: HitsBySize | null;
  /**
   * Lines per cast: line k aims at the k-th nearest enemy within the length, direction fixed at the
   * cast. `base.count` is the thrusts per line. Set exactly for the `line` kind, null otherwise.
   */
  readonly lineTargets: number | null;
  /** Launches the strike's target into the enemies behind it (Bowling Bash); null for none. Strikes only. */
  readonly launch: SkillLaunch | null;
  /** What a proc skill answers and how often (Counter Attack); null for every other kind. */
  readonly proc: SkillProc | null;
  /** Which enemy a strike targets; read by strikes only, every other kind says `nearest`. */
  readonly targetRule: TargetRule;
  /** What a strike does around its target after the hits (burst); null for none. Strikes only. */
  readonly finisher: SkillFinisher | null;
  /** A chance per landed hit to throw a free weapon; null for none. Strikes only. */
  readonly freeThrow: SkillFreeThrow<SkillId> | null;
  /** A line pulls every enemy it hits along the thrust to this distance from the player (never outward); null for a push or nothing. Lines only. */
  readonly pullToPx: number | null;
  /** Enemies near the player take extra damage from a nova (Ignition Break); null for none. Novas only. */
  readonly innerBurst: SkillInnerBurst | null;
  /** The nova also fires, free, on every proc block (Ignition Break); null for none. Novas only. */
  readonly blockBurst: SkillBlockBurst | null;
  /** A timed reflect window (Death Bound); null for none. Procs only. */
  readonly reflectWindow: SkillReflectWindow | null;
  /** Where a cone aims; set exactly for kind `cone`, null for every other kind. */
  readonly coneAim: ConeAim | null;
  /** Times a nova hits each enemy inside it per cast (Wind Cutter 2); 1 for every other skill. */
  readonly hitsPerCast: number;
  /** Each cast pulls every enemy in range toward the player (Provoke); null for none. Novas only. */
  readonly taunt: SkillTaunt | null;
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

/** The pull of Provoke and of Frenzy's pulses: 60 px toward the player, stopping 40 px from it. */
const PROVOKE_TAUNT: SkillTaunt = { pullPx: 60, stopAtPx: 40 };

/** All skills. */
export const SKILLS: Readonly<Record<SkillId, SkillDef>> = {
  bash: {
    id: 'bash',
    kind: 'strike',
    name: 'Bash',
    description: 'Hits the nearest enemy within 110 px for 20, 30 px splash',
    color: 0xffd9a0,
    radius: 32,
    labels: { count: 'hit', range: 'reach', speed: 'speed', area: 'splash' },
    tags: { damageType: 'physical', element: 'neutral', families: ['melee'] },
    base: { damage: 20, cooldownMs: 1000, count: 1, pierce: 0, speed: 0, range: 110, area: 30 },
    upgrades: [{ damageAdd: 6 }, { cooldownPercent: -20 }, { areaAdd: 15 }, { damageAdd: 8 }],
    statusOnHit: { status: 'stun', chancePercent: 25, durationMs: 1000, strength: 0, fromLevel: 5 },
    knockbackPx: 0,
    selfBuff: null,
    timedBonus: null,
    look: 'plain',
    requires: [],
    callOut: true,
    hitsBySize: null,
    lineTargets: null,
    launch: null,
    proc: null,
    targetRule: 'nearest',
    finisher: null,
    freeThrow: null,
    pullToPx: null,
    innerBurst: null,
    blockBurst: null,
    reflectWindow: null,
    coneAim: null,
    hitsPerCast: 1,
    taunt: null,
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
    callOut: true,
    hitsBySize: null,
    lineTargets: null,
    launch: null,
    proc: null,
    targetRule: 'nearest',
    finisher: null,
    freeThrow: null,
    pullToPx: null,
    innerBurst: null,
    blockBurst: null,
    reflectWindow: null,
    coneAim: null,
    hitsPerCast: 1,
    taunt: null,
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
    callOut: false,
    hitsBySize: null,
    lineTargets: null,
    launch: null,
    proc: null,
    targetRule: 'nearest',
    finisher: null,
    freeThrow: null,
    pullToPx: null,
    innerBurst: null,
    blockBurst: null,
    reflectWindow: null,
    coneAim: null,
    hitsPerCast: 1,
    taunt: null,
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
    callOut: true,
    hitsBySize: null,
    lineTargets: null,
    launch: null,
    proc: null,
    targetRule: 'nearest',
    finisher: null,
    freeThrow: null,
    pullToPx: null,
    innerBurst: null,
    blockBurst: null,
    reflectWindow: null,
    coneAim: null,
    hitsPerCast: 1,
    taunt: null,
  },
  provoke: {
    id: 'provoke',
    kind: 'nova',
    name: 'Provoke',
    description: 'Every 6 s, marks and pulls enemies within 150 px: +15% damage taken',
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
    callOut: true,
    hitsBySize: null,
    lineTargets: null,
    launch: null,
    proc: null,
    targetRule: 'nearest',
    finisher: null,
    freeThrow: null,
    pullToPx: null,
    innerBurst: null,
    blockBurst: null,
    reflectWindow: null,
    coneAim: null,
    hitsPerCast: 1,
    taunt: PROVOKE_TAUNT,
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
      trigger: 'contactHit',
      durationMs: 2000,
      contactDamageCut: 0.5,
      invulnerabilityAddMs: 200,
      invulnerabilityFromLevel: 5,
      activeBonus: null,
      pulse: null,
    },
    timedBonus: null,
    look: 'plain',
    requires: [],
    callOut: true,
    hitsBySize: null,
    lineTargets: null,
    launch: null,
    proc: null,
    targetRule: 'nearest',
    finisher: null,
    freeThrow: null,
    pullToPx: null,
    innerBurst: null,
    blockBurst: null,
    reflectWindow: null,
    coneAim: null,
    hitsPerCast: 1,
    taunt: null,
  },
  pierce: {
    id: 'pierce',
    kind: 'line',
    name: 'Pierce',
    description:
      'Thrusts 3 times along a 160 px line at the nearest enemy for 7 each, piercing all',
    color: 0xc8d4e6,
    radius: 4,
    labels: { count: 'thrust', range: 'length', speed: 'speed', area: 'width' },
    tags: { damageType: 'physical', element: 'neutral', families: ['spear'] },
    base: { damage: 7, cooldownMs: 1200, count: 3, pierce: 0, speed: 0, range: 160, area: 30 },
    upgrades: [{ damageAdd: 3 }, { rangeAdd: 40 }, { cooldownPercent: -20 }, { countAdd: 1 }],
    statusOnHit: null,
    knockbackPx: 0,
    selfBuff: null,
    timedBonus: null,
    look: 'plain',
    requires: [],
    callOut: true,
    hitsBySize: null,
    lineTargets: 1,
    launch: null,
    proc: null,
    targetRule: 'nearest',
    finisher: null,
    freeThrow: null,
    pullToPx: null,
    innerBurst: null,
    blockBurst: null,
    reflectWindow: null,
    coneAim: null,
    hitsPerCast: 1,
    taunt: null,
  },
  sonicWave: {
    id: 'sonicWave',
    kind: 'line',
    name: 'Sonic Wave',
    description: 'A blade wave: 260 px line at the nearest enemy for 40, 25% stun',
    color: 0x9fd8ff,
    radius: 24,
    labels: { count: 'wave', range: 'length', speed: 'speed', area: 'width' },
    tags: { damageType: 'physical', element: 'neutral', families: ['melee'] },
    base: { damage: 40, cooldownMs: 800, count: 1, pierce: 0, speed: 0, range: 260, area: 40 },
    upgrades: [],
    statusOnHit: { status: 'stun', chancePercent: 25, durationMs: 1000, strength: 0, fromLevel: 1 },
    knockbackPx: 0,
    selfBuff: null,
    timedBonus: null,
    look: 'wave',
    requires: [],
    callOut: true,
    hitsBySize: null,
    lineTargets: 1,
    launch: null,
    proc: null,
    targetRule: 'nearest',
    finisher: null,
    freeThrow: null,
    pullToPx: null,
    innerBurst: null,
    blockBurst: null,
    reflectWindow: null,
    coneAim: null,
    hitsPerCast: 1,
    taunt: null,
  },
  bowlingBash: {
    id: 'bowlingBash',
    kind: 'strike',
    name: 'Bowling Bash',
    description: 'Hits the nearest enemy within 80 px for 25 and launches it 160 px into others',
    color: 0xffa040,
    radius: 32,
    labels: { count: 'target', range: 'reach', speed: 'speed', area: 'splash' },
    tags: { damageType: 'physical', element: 'neutral', families: ['melee'] },
    base: { damage: 25, cooldownMs: 1600, count: 1, pierce: 0, speed: 0, range: 80, area: 0 },
    upgrades: [{ damageAdd: 8 }, { launchAdd: 40 }, { cooldownPercent: -20 }, { countAdd: 1 }],
    statusOnHit: null,
    knockbackPx: 0,
    selfBuff: null,
    timedBonus: null,
    look: 'plain',
    requires: [],
    callOut: true,
    hitsBySize: null,
    lineTargets: null,
    launch: { distancePx: 160, pathPushPx: 40, landingBlast: null },
    proc: null,
    targetRule: 'nearest',
    finisher: null,
    freeThrow: null,
    pullToPx: null,
    innerBurst: null,
    blockBurst: null,
    reflectWindow: null,
    coneAim: null,
    hitsPerCast: 1,
    taunt: null,
  },
  brandishSpear: {
    id: 'brandishSpear',
    kind: 'cone',
    name: 'Brandish Spear',
    description: 'Sweeps a spear 110 px in a 120° cone at the densest group for 18, pushes back',
    color: 0xdfe6ee,
    radius: 4,
    labels: { count: 'sweep', range: 'range', speed: 'speed', area: 'angle' },
    tags: { damageType: 'physical', element: 'neutral', families: ['spear'] },
    base: { damage: 18, cooldownMs: 1800, count: 1, pierce: 0, speed: 0, range: 110, area: 120 },
    upgrades: [
      { rangeAdd: 20 },
      { damageAdd: 6 },
      { cooldownPercent: -20 },
      { damageAdd: 6, rangeAdd: 20 },
    ],
    statusOnHit: null,
    knockbackPx: 40,
    selfBuff: null,
    timedBonus: null,
    look: 'plain',
    requires: [],
    callOut: true,
    hitsBySize: null,
    lineTargets: null,
    launch: null,
    proc: null,
    targetRule: 'nearest',
    finisher: null,
    freeThrow: null,
    pullToPx: null,
    innerBurst: null,
    blockBurst: null,
    reflectWindow: null,
    coneAim: 'densest',
    hitsPerCast: 1,
    taunt: null,
  },
  spearBoomerang: {
    id: 'spearBoomerang',
    kind: 'bounce',
    name: 'Spear Boomerang',
    description:
      'Throws a spear 300 px at the nearest enemy for 14; it hits on the way out and back',
    color: 0xb8c4d0,
    radius: 10,
    labels: { count: 'spear', range: 'range', speed: 'speed', area: 'area' },
    tags: { damageType: 'physical', element: 'neutral', families: ['spear'] },
    base: { damage: 14, cooldownMs: 2000, count: 1, pierce: 0, speed: 500, range: 300, area: 0 },
    upgrades: [{ damageAdd: 5 }, { countAdd: 1 }, { rangeAdd: 60 }, { countAdd: 1, damageAdd: 5 }],
    statusOnHit: null,
    knockbackPx: 0,
    selfBuff: null,
    timedBonus: null,
    look: 'plain',
    requires: [],
    callOut: true,
    hitsBySize: null,
    lineTargets: null,
    launch: null,
    proc: null,
    targetRule: 'nearest',
    finisher: null,
    freeThrow: null,
    pullToPx: null,
    innerBurst: null,
    blockBurst: null,
    reflectWindow: null,
    coneAim: null,
    hitsPerCast: 1,
    taunt: null,
  },
  counterAttack: {
    id: 'counterAttack',
    kind: 'proc',
    name: 'Counter Attack',
    description: '8% chance to block an enemy touching you and strike it for 40',
    color: 0xffe14d,
    radius: 4,
    labels: { count: 'strike', range: 'range', speed: 'speed', area: 'area' },
    tags: { damageType: 'physical', element: 'neutral', families: ['melee'] },
    base: { damage: 40, cooldownMs: 0, count: 1, pierce: 0, speed: 0, range: 0, area: 0 },
    upgrades: [
      { effectStrengthAdd: 0.08 },
      { effectStrengthAdd: 0.08 },
      { effectStrengthAdd: 0.08 },
      { effectStrengthAdd: 0.08 },
    ],
    statusOnHit: null,
    knockbackPx: 0,
    selfBuff: null,
    timedBonus: null,
    look: 'plain',
    requires: [],
    callOut: true,
    hitsBySize: null,
    lineTargets: null,
    launch: null,
    proc: { trigger: 'contactHit', chance: 0.08, sureCrit: true },
    targetRule: 'nearest',
    finisher: null,
    freeThrow: null,
    pullToPx: null,
    innerBurst: null,
    blockBurst: null,
    reflectWindow: null,
    coneAim: null,
    hitsPerCast: 1,
    taunt: null,
  },
  clashingSpiral: {
    id: 'clashingSpiral',
    kind: 'strike',
    name: 'Clashing Spiral',
    description: '5 drill hits of 18 on the toughest enemy within 150 px, then a 60 px burst',
    color: 0xffd34d,
    radius: 32,
    labels: { count: 'hit', range: 'reach', speed: 'speed', area: 'splash' },
    tags: { damageType: 'physical', element: 'neutral', families: ['spear'] },
    base: { damage: 18, cooldownMs: 1000, count: 1, pierce: 0, speed: 0, range: 150, area: 0 },
    upgrades: [],
    statusOnHit: null,
    knockbackPx: 0,
    selfBuff: null,
    timedBonus: null,
    look: 'drill',
    requires: [],
    callOut: true,
    hitsBySize: { small: 5, medium: 5, large: 5 },
    lineTargets: null,
    launch: null,
    proc: null,
    targetRule: 'toughest',
    finisher: { radiusPx: 60, damageScale: 30 / 18, pushPx: 30 },
    freeThrow: null,
    pullToPx: null,
    innerBurst: null,
    blockBurst: null,
    reflectWindow: null,
    coneAim: null,
    hitsPerCast: 1,
    taunt: null,
  },
  hundredSpears: {
    id: 'hundredSpears',
    kind: 'strike',
    name: 'Hundred Spears',
    description: '10 stabs of 7 on the boss or nearest within 200 px, splash 35, free spears',
    color: 0xaecbff,
    radius: 32,
    labels: { count: 'hit', range: 'reach', speed: 'speed', area: 'splash' },
    tags: { damageType: 'physical', element: 'neutral', families: ['spear'] },
    base: { damage: 7, cooldownMs: 1600, count: 1, pierce: 0, speed: 0, range: 200, area: 0 },
    upgrades: [],
    statusOnHit: null,
    knockbackPx: 0,
    selfBuff: null,
    timedBonus: null,
    look: 'flurry',
    requires: [],
    callOut: true,
    hitsBySize: { small: 10, medium: 10, large: 10 },
    lineTargets: null,
    launch: null,
    proc: null,
    targetRule: 'bossFirst',
    finisher: { radiusPx: 50, damageScale: 5, pushPx: 0 },
    freeThrow: { skill: 'spearBoomerang', level: 5, chancePercent: 10 },
    pullToPx: null,
    innerBurst: null,
    blockBurst: null,
    reflectWindow: null,
    coneAim: null,
    hitsPerCast: 1,
    taunt: null,
  },
  phantomThrust: {
    id: 'phantomThrust',
    kind: 'line',
    name: 'Phantom Thrust',
    description:
      'Thrusts 3 times 260 px at the 2 nearest enemies for 14 each and pulls them to you',
    color: 0xc8a8ff,
    radius: 4,
    labels: { count: 'thrust', range: 'length', speed: 'speed', area: 'width' },
    tags: { damageType: 'physical', element: 'neutral', families: ['spear'] },
    base: { damage: 14, cooldownMs: 1000, count: 3, pierce: 0, speed: 0, range: 260, area: 40 },
    upgrades: [],
    statusOnHit: null,
    knockbackPx: 0,
    selfBuff: null,
    timedBonus: null,
    look: 'phantom',
    requires: [],
    callOut: true,
    hitsBySize: null,
    lineTargets: 2,
    launch: null,
    proc: null,
    targetRule: 'nearest',
    finisher: null,
    freeThrow: null,
    pullToPx: 30,
    innerBurst: null,
    blockBurst: null,
    reflectWindow: null,
    coneAim: null,
    hitsPerCast: 1,
    taunt: null,
  },
  ignitionBreak: {
    id: 'ignitionBreak',
    kind: 'nova',
    name: 'Ignition Break',
    description:
      'Fire burst within 160 px, 36 damage (double in the middle) every 1.6 s, burns, also on every block',
    color: 0xff6a1a,
    radius: 80,
    labels: { count: 'burst', range: 'radius', speed: 'speed', area: 'area' },
    tags: { damageType: 'physical', element: 'fire', families: ['melee'] },
    base: { damage: 36, cooldownMs: 1600, count: 1, pierce: 0, speed: 0, range: 160, area: 0 },
    upgrades: [],
    statusOnHit: {
      status: 'burn',
      chancePercent: 100,
      durationMs: 3000,
      strength: 3,
      fromLevel: 1,
    },
    knockbackPx: 50,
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
    callOut: true,
    hitsBySize: null,
    lineTargets: null,
    launch: null,
    proc: null,
    targetRule: 'nearest',
    finisher: null,
    freeThrow: null,
    pullToPx: null,
    innerBurst: { radiusPx: 60, damageMultiplier: 2 },
    blockBurst: { minGapMs: 500 },
    reflectWindow: null,
    coneAim: null,
    hitsPerCast: 1,
    taunt: null,
  },
  frenzy: {
    id: 'frenzy',
    kind: 'buff',
    name: 'Frenzy',
    description:
      'Every 15 s, for 6 s: +40% damage, -30% cooldowns, -50% contact damage, enemies near you are marked and pulled',
    color: 0xff3b3b,
    radius: BUFF_AURA.radius,
    labels: { count: 'bolt', range: 'range', speed: 'speed', area: 'area' },
    tags: { damageType: null, element: 'neutral', families: [] },
    base: { damage: 0, cooldownMs: 15000, count: 1, pierce: 0, speed: 0, range: 0, area: 0 },
    upgrades: [],
    statusOnHit: null,
    knockbackPx: 0,
    selfBuff: {
      trigger: 'timer',
      durationMs: 6000,
      contactDamageCut: 0.5,
      invulnerabilityAddMs: 0,
      invulnerabilityFromLevel: 1,
      activeBonus: { damageBonus: 0.4, cooldownReduction: 0.3 },
      pulse: {
        status: 'vulnerable',
        strength: 0.25,
        durationMs: 3000,
        rangePx: 150,
        everyMs: 2000,
        taunt: PROVOKE_TAUNT,
      },
    },
    timedBonus: null,
    look: 'plain',
    requires: [],
    callOut: true,
    hitsBySize: null,
    lineTargets: null,
    launch: null,
    proc: null,
    targetRule: 'nearest',
    finisher: null,
    freeThrow: null,
    pullToPx: null,
    innerBurst: null,
    blockBurst: null,
    reflectWindow: null,
    coneAim: null,
    hitsPerCast: 1,
    taunt: null,
  },
  deathBound: {
    id: 'deathBound',
    kind: 'proc',
    name: 'Death Bound',
    description:
      '40% chance to block a touch and strike for 40; every 10 s, for 3 s, damage taken is halved and dealt back x5 around you',
    color: 0x7a3dd1,
    radius: 4,
    labels: { count: 'strike', range: 'range', speed: 'speed', area: 'area' },
    tags: { damageType: 'physical', element: 'neutral', families: ['melee'] },
    base: { damage: 40, cooldownMs: 0, count: 1, pierce: 0, speed: 0, range: 0, area: 0 },
    upgrades: [],
    statusOnHit: null,
    knockbackPx: 0,
    selfBuff: null,
    timedBonus: null,
    look: 'plain',
    requires: [],
    callOut: true,
    hitsBySize: null,
    lineTargets: null,
    launch: null,
    proc: { trigger: 'contactHit', chance: 0.4, sureCrit: false },
    targetRule: 'nearest',
    finisher: null,
    freeThrow: null,
    pullToPx: null,
    innerBurst: null,
    blockBurst: null,
    reflectWindow: {
      periodMs: 10000,
      openMs: 3000,
      contactDamageCut: 0.5,
      reflectMultiplier: 5,
      radiusPx: 100,
    },
    coneAim: null,
    hitsPerCast: 1,
    taunt: null,
  },
  dragonBreath: {
    id: 'dragonBreath',
    kind: 'cone',
    name: 'Dragon Breath',
    description: 'Fire breath 180 px in a 60° cone at the densest group for 70, burns',
    color: 0xff4d1a,
    radius: 4,
    labels: { count: 'sweep', range: 'range', speed: 'speed', area: 'angle' },
    tags: { damageType: 'physical', element: 'neutral', families: ['spear'] },
    base: { damage: 70, cooldownMs: 4000, count: 1, pierce: 0, speed: 0, range: 180, area: 60 },
    upgrades: [],
    statusOnHit: {
      status: 'burn',
      chancePercent: 100,
      durationMs: 3000,
      strength: 4,
      fromLevel: 1,
    },
    knockbackPx: 0,
    selfBuff: null,
    timedBonus: null,
    look: 'plain',
    requires: [],
    callOut: true,
    hitsBySize: null,
    lineTargets: null,
    launch: null,
    proc: null,
    targetRule: 'nearest',
    finisher: null,
    freeThrow: null,
    pullToPx: null,
    innerBurst: null,
    blockBurst: null,
    reflectWindow: null,
    coneAim: 'densest',
    hitsPerCast: 1,
    taunt: null,
  },
  windCutter: {
    id: 'windCutter',
    kind: 'nova',
    name: 'Wind Cutter',
    description: 'Spins twice around you within 120 px for 28 each, pushes out',
    color: 0xbff5d0,
    radius: 64,
    labels: { count: 'burst', range: 'radius', speed: 'speed', area: 'area' },
    tags: { damageType: 'physical', element: 'neutral', families: ['melee'] },
    base: { damage: 28, cooldownMs: 1400, count: 1, pierce: 0, speed: 0, range: 120, area: 0 },
    upgrades: [],
    statusOnHit: null,
    knockbackPx: 80,
    selfBuff: null,
    timedBonus: null,
    look: 'windSpin',
    requires: [],
    callOut: true,
    hitsBySize: null,
    lineTargets: null,
    launch: null,
    proc: null,
    targetRule: 'nearest',
    finisher: null,
    freeThrow: null,
    pullToPx: null,
    innerBurst: null,
    blockBurst: null,
    reflectWindow: null,
    coneAim: null,
    hitsPerCast: 2,
    taunt: null,
  },
  stormBlast: {
    id: 'stormBlast',
    kind: 'strike',
    name: 'Storm Blast',
    description: 'Launches the 3 nearest 200 px; each lands with an 80 px wind blast',
    color: 0xa6edc0,
    radius: 32,
    labels: { count: 'target', range: 'reach', speed: 'speed', area: 'splash' },
    tags: { damageType: 'physical', element: 'neutral', families: ['melee'] },
    base: { damage: 40, cooldownMs: 1600, count: 3, pierce: 0, speed: 0, range: 100, area: 0 },
    upgrades: [],
    statusOnHit: null,
    knockbackPx: 0,
    selfBuff: null,
    timedBonus: null,
    look: 'plain',
    requires: [],
    callOut: true,
    hitsBySize: null,
    lineTargets: null,
    launch: {
      distancePx: 200,
      pathPushPx: 40,
      landingBlast: { radiusPx: 80, damageFraction: 0.6, pushPx: 40 },
    },
    proc: null,
    targetRule: 'nearest',
    finisher: null,
    freeThrow: null,
    pullToPx: null,
    innerBurst: null,
    blockBurst: null,
    reflectWindow: null,
    coneAim: null,
    hitsPerCast: 1,
    taunt: null,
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

/** Line skills a player can own at once (two preallocated look images each). */
export const MAX_LINE_SKILLS = 6;

/** Buff skills a player can own at once (one aura each). */
export const MAX_BUFF_SKILLS = 6;

/** Cone skills a player can own at once (one fan look each). */
export const MAX_CONE_SKILLS = 6;

/** Bounce skills a player can own at once; their spears share the `MAX_BOOMERANGS` pool. */
export const MAX_BOUNCE_SKILLS = 2;

/** Proc skills a player can own at once (one counter flash each). */
export const MAX_PROC_SKILLS = 2;

/** Thrown spears in the pool, all bounce skills together (two skills at 3 spears use 6). */
export const MAX_BOOMERANGS = 8;

/** Enemies one launch strike may launch per cast (Bowling Bash L5 = 2, Storm Blast = 3); sizes the path buffers. */
export const MAX_LAUNCH_TARGETS = 3;

/** Landing blasts waiting for their target's push to end: 3 targets of up to 3 casts in flight. */
export const MAX_PENDING_LANDINGS = 9;

/** Skills of one kind a player can own at once; kinds not listed have no limit. */
export const MAX_SKILLS_OF_KIND: KindLimits = {
  orbit: MAX_ORBIT_SKILLS,
  nova: MAX_NOVA_SKILLS,
  strike: MAX_STRIKE_SKILLS,
  line: MAX_LINE_SKILLS,
  buff: MAX_BUFF_SKILLS,
  cone: MAX_CONE_SKILLS,
  bounce: MAX_BOUNCE_SKILLS,
  proc: MAX_PROC_SKILLS,
};

/**
 * Skills with a `timedBonus` a player can own at once: the loadout precomputes one boosted stat
 * set, which assumes a single source. The table has two such skills (Magnum Break and its
 * evolution Ignition Break), which never coexist because the evolution replaces its base.
 */
export const MAX_TIMED_BONUS_SKILLS = 1;

/** How long the nova ring stays visible, in run-clock ms. */
export const NOVA_RING_MS = 250;

/** How long Bash's sword swing shows, in run-clock ms, and the angle it sweeps across the strike direction. */
export const STRIKE_SWING_MS = 150;
export const STRIKE_SWING_SWEEP_DEG = 120;

/** How long Bash's overhead chop sword takes to come down onto the target, in run-clock ms. */
export const STRIKE_CHOP_MS = 100;

/** Height in px above the target centre where Bash's chop sword starts. */
export const STRIKE_CHOP_START_RISE_PX = 40;

/** Height in px above the target centre where Bash's chop sword lands. */
export const STRIKE_CHOP_END_RISE_PX = 8;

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
  /** Least run-clock ms between two skill call-outs, any skills (owner, 2026-12-11: every cast calls out). */
  callOutMinGapMs: 100,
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

/**
 * The line kind's looks, in run-clock ms: a spear thrust streak grows to full length over
 * `thrustGrowMs` and is gone by `thrustGoneMs`; a blade wave travels over `waveTravelMs` and is gone
 * by `waveGoneMs`.
 */
export const LINE_LOOK = {
  thrustGrowMs: 40,
  thrustGoneMs: 90,
  waveTravelMs: 150,
  waveGoneMs: 250,
  /** The blade wave crescent is drawn this many times as tall as the line is wide (80 px at 40 px). */
  waveHeightPerWidth: 2,
} as const;

/** Most lines one line cast may have (Phantom Thrust = 2); sizes the preallocated look images. */
export const MAX_LINE_TARGETS = 2;

/** Most thrusts per line one cast may have (Pierce L5 = 4); sizes the preallocated look images. */
export const MAX_LINE_THRUSTS = 4;

/** Run-clock gap in ms between the thrusts of one line cast; the first lands on the cast frame. */
export const LINE_THRUST_GAP_MS = 60;

/** Smallest splash diameter basis in px for a strike's flash and slash, so a no-splash strike (Clashing Spiral) still shows. */
export const STRIKE_MIN_LOOK_PX = 16;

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

/**
 * The temporary looks of the passive evolutions that show on the player (art replaces them in
 * phase 40): Spear Dynamo's red ring under the player (pulsing between `ringMinScale` and
 * `ringMaxScale` over `ringPeriodMs` of run clock), Dragon Training's dark-green mount oval at the
 * feet (drawn below the ring) and Tension Relax's additive green glow while its rest regen is on
 * (pulsing over `glowPeriodMs`). Sizes in px; ring and mount depths sit above the ground (-10) and below enemies (0) and gems; the Y offsets are from the player's centre.
 */
export const PASSIVE_LOOKS = {
  ringColor: 0xff5a4a,
  ringAlpha: 0.35,
  ringSizePx: 56,
  ringStrokePx: 4,
  ringMinScale: 0.9,
  ringMaxScale: 1.0,
  ringPeriodMs: 1200,
  ringOffsetY: 10,
  ringDepth: -4,
  mountColor: 0x3f6e4a,
  mountWidthPx: 44,
  mountHeightPx: 18,
  mountOffsetY: 12,
  mountDepth: -5,
  glowColor: 0x7dff9a,
  glowAlpha: 0.4,
  glowSizePx: 64,
  glowPeriodMs: 800,
  glowDepth: 1.06,
} as const;

/**
 * Ids of every skill with `damageType: 'magic'`, built once at load. A boss shell checks a hit's
 * damage source against it (status ticks are keyed by status id, so they never match).
 */
export const MAGIC_SKILL_IDS: ReadonlySet<string> = new Set(
  Object.values(SKILLS)
    .filter((skill) => skill.tags.damageType === 'magic')
    .map((skill) => skill.id),
);

/**
 * True when `skill` can apply a status or push at some level: a status on hit, a knockback, a
 * launch, a finisher push, a pull, a taunt or a status pulse.
 */
export function appliesStatus(skill: SkillDef): boolean {
  return (
    skill.statusOnHit !== null ||
    skill.knockbackPx > 0 ||
    skill.launch !== null ||
    (skill.finisher !== null && skill.finisher.pushPx > 0) ||
    skill.pullToPx !== null ||
    skill.taunt !== null ||
    (skill.selfBuff !== null && skill.selfBuff.pulse !== null)
  );
}

/**
 * Ids of the Punish skills, built once at load: skills that hit and can apply no status at any
 * level. A broken boss takes extra damage from them.
 */
export const PUNISH_SKILL_IDS: ReadonlySet<string> = new Set(
  Object.values(SKILLS)
    .filter((skill) => skill.kind !== 'buff' && !appliesStatus(skill))
    .map((skill) => skill.id),
);
