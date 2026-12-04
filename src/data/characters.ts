import type { PassiveId } from '../progression/rules/passives';
import type { EvolutionRecipe } from '../progression/rules/evolution';
import type { EvolutionId } from './evolutions';
import { PLAYER_ART, KNIGHT_ART, type SpriteArt } from './art';
import { PLAYER, KNIGHT } from './player';
import { STARTING_SKILL, type SkillId } from './skills';
import { KNIGHT_BASE_STATS, KNIGHT_STAT_BONUS, NO_CLASS_BONUS } from './stats';
import type { ClassStatBonus, StatValues } from '../progression/rules/stats';

/** A recipe as the Knight and other classes list it, with typed entry and evolution ids. */
export type ClassEvolutionRecipe = EvolutionRecipe<SkillId | PassiveId, EvolutionId>;

/** Identifier of a playable character; also the key in `CHARACTERS`. */
export type CharacterId = 'wizard' | 'knight';

/** Base numbers of a character. Speed px/s, radius px (body), times in ms. */
export interface CharacterStats {
  readonly speed: number;
  readonly maxHp: number;
  readonly radius: number;
  /** Window after a hit during which no further damage lands. */
  readonly invulnerabilityMs: number;
  /** px within which XP gems start flying to the player. */
  readonly gemPickupRadius: number;
  /** Multiplier on every contact hit, in (0, 1]; 1 = no cut. Stacks with Endure, Frenzy and Death Bound. */
  readonly contactDamageTaken: number;
}

/**
 * A playable character: everything that differs between characters. Runtime code never imports
 * one character's numbers: the Player is built from a definition and carries it.
 */
export interface CharacterDef {
  readonly id: CharacterId;
  readonly name: string;
  readonly stats: CharacterStats;
  readonly art: SpriteArt;
  /** Starting stat values, or null for a class without stats (no points, row or effects). */
  readonly baseStats: StatValues | null;
  /** The class's own extras on top of the shared per-point stat effects. */
  readonly statBonus: ClassStatBonus;
  /** Skill the run starts with, at level 1. */
  readonly startingSkill: SkillId;
  /**
   * Skills its level-ups may offer; shared passives only if `sharedPassives`, class passives only
   * if listed in `classPassives`.
   */
  readonly skillPool: readonly SkillId[];
  /**
   * True if its level-ups offer the shared passives (Swiftness, Might, Haste, Magnet). A class
   * whose Ragnarok kit is built offers only its own entries (owner, 2026-12-01).
   */
  readonly sharedPassives: boolean;
  /** Class-only passives its level-ups may offer (the ones flagged `classOnly` in data/passives). */
  readonly classPassives: readonly PassiveId[];
  /** Evolution recipes of this class, in offer priority order (the first ready one is offered). */
  readonly evolutions: readonly ClassEvolutionRecipe[];
}

/**
 * All playable characters. Adding one: an entry here, its key in `CHARACTER_TEXTURE_KEYS`
 * (shared/textureKeys.ts; Boot draws a texture per entry), and a card in `CHARACTER_PICKS`.
 */
export const CHARACTERS: Readonly<Record<CharacterId, CharacterDef>> = {
  wizard: {
    id: 'wizard',
    name: 'Wizard',
    stats: PLAYER,
    art: PLAYER_ART,
    // No stats until the Wizard's phase (21): it keeps Swiftness, Might, Haste and Magnet.
    baseStats: null,
    statBonus: NO_CLASS_BONUS,
    startingSkill: STARTING_SKILL,
    skillPool: ['fireBolt', 'sight'],
    // Keeps the shared passives until its class slice gives it Ragnarok passives.
    sharedPassives: true,
    classPassives: [],
    evolutions: [],
  },
  knight: {
    id: 'knight',
    name: 'Knight',
    stats: KNIGHT,
    art: KNIGHT_ART,
    baseStats: KNIGHT_BASE_STATS,
    statBonus: KNIGHT_STAT_BONUS,
    startingSkill: 'bash',
    skillPool: [
      'bash',
      'magnumBreak',
      'provoke',
      'endure',
      'pierce',
      'bowlingBash',
      'brandishSpear',
      'spearBoomerang',
      'counterAttack',
    ],
    sharedPassives: false,
    classPassives: ['swordMastery', 'hpRecovery', 'spearMastery', 'pecoPecoRide', 'twoHandQuicken'],
    evolutions: [
      { base: 'hpRecovery', partner: 'swordMastery', evolvesInto: 'tensionRelax', union: false },
      { base: 'bash', partner: 'swordMastery', evolvesInto: 'sonicWave', union: false },
      { base: 'pierce', partner: 'spearMastery', evolvesInto: 'clashingSpiral', union: false },
      {
        base: 'spearBoomerang',
        partner: 'spearMastery',
        evolvesInto: 'hundredSpears',
        union: false,
      },
      { base: 'pierce', partner: 'pecoPecoRide', evolvesInto: 'phantomThrust', union: false },
      { base: 'twoHandQuicken', partner: 'spearMastery', evolvesInto: 'spearDynamo', union: false },
      { base: 'swordMastery', partner: 'twoHandQuicken', evolvesInto: 'auraBlade', union: false },
      { base: 'spearMastery', partner: 'swordMastery', evolvesInto: 'enchantBlade', union: false },
      {
        base: 'pecoPecoRide',
        partner: 'spearMastery',
        evolvesInto: 'dragonTraining',
        union: false,
      },
      { base: 'magnumBreak', partner: 'counterAttack', evolvesInto: 'ignitionBreak', union: false },
      { base: 'provoke', partner: 'endure', evolvesInto: 'frenzy', union: true },
      { base: 'counterAttack', partner: 'hpRecovery', evolvesInto: 'deathBound', union: false },
      { base: 'brandishSpear', partner: 'pecoPecoRide', evolvesInto: 'dragonBreath', union: false },
      { base: 'bowlingBash', partner: 'twoHandQuicken', evolvesInto: 'windCutter', union: false },
      { base: 'bowlingBash', partner: 'swordMastery', evolvesInto: 'stormBlast', union: false },
    ],
  },
};

/**
 * Classes whose every pool entry must be able to evolve (classes/README section 10); the data
 * tests check them with `unevolvableEntryProblems`. Each class phase adds its id once its recipes
 * are all in (the Wizard joins in phase 21).
 */
export const COMPLETE_EVOLUTION_CLASSES: readonly CharacterId[] = ['knight'];

/** The character of a run that never passes the menu (test mode without `class=`). */
export const DEFAULT_CHARACTER: CharacterId = 'wizard';

/** True if `value` is a character id (own keys only, so 'toString' is rejected). */
export function isCharacterId(value: string): value is CharacterId {
  return Object.prototype.hasOwnProperty.call(CHARACTERS, value);
}

/** One card on the start menu. `character` null = locked ("Coming soon"). */
export interface CharacterPick {
  readonly name: string;
  readonly character: CharacterId | null;
}

/**
 * The menu cards, left to right (Ragnarok Online class order). The Wizard card is locked while the
 * work is Knight-only (owner, 2026-12-04); its class still runs through `class=wizard` in test mode.
 */
export const CHARACTER_PICKS: readonly CharacterPick[] = [
  { name: 'Knight', character: 'knight' },
  { name: 'Wizard', character: null },
  { name: 'Archer', character: null },
  { name: 'Thief', character: null },
];

/** Index of the card highlighted when the menu opens. */
export const DEFAULT_PICK_INDEX = 0;
