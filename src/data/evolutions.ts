import type { RestRegen } from '../player/rules/regen';
import type { StatModifier } from '../skills/rules/skillStats';
import type { SkillId } from './skills';

/** Identifier of an evolution; also the key in `EVOLUTIONS`. */
export type EvolutionId =
  | 'tensionRelax'
  | 'sonicWave'
  | 'clashingSpiral'
  | 'hundredSpears'
  | 'phantomThrust'
  | 'spearDynamo'
  | 'auraBlade'
  | 'enchantBlade'
  | 'dragonTraining'
  | 'ignitionBreak'
  | 'frenzy'
  | 'deathBound'
  | 'dragonBreath'
  | 'windCutter'
  | 'stormBlast';

/** An evolution that is a passive: no level, a card text, and the effect it applies. */
export interface PassiveEvolutionDef {
  readonly id: EvolutionId;
  readonly name: string;
  readonly kind: 'passive';
  /** Card text of the evolution card. */
  readonly effect: string;
  /** Regeneration earned by staying unhurt (docs/design-numbers.md section 16); null for none. */
  readonly restRegen: RestRegen | null;
  /**
   * Level of the base passive whose effect the evolution keeps (the retired base reads 0 but still
   * counts at this level); 0 keeps nothing.
   */
  readonly keptBaseLevel: number;
  /** Stat modifiers added to every skill's pipeline, on top of the kept base effect. */
  readonly skillModifiers: readonly StatModifier[];
  /** Fraction added to the move speed multiplier sum (0.2 = +20 %). */
  readonly moveSpeedBonus: number;
  /**
   * Flat damage added per effective INT point to each of `skillModifiers` that already has a flat
   * add (Enchant Blade 0.4: INT 11 turns its +4 into +8); 0 for every other evolution.
   */
  readonly intDamageAddPerPoint: number;
}

/**
 * An evolution that is a skill: it takes its base skill's loadout slot. `skill` is the skill it
 * becomes (in `SKILLS`, in no class pool and no upgrade entry, so never a normal card).
 */
export interface SkillEvolutionDef {
  readonly id: EvolutionId;
  readonly name: string;
  readonly kind: 'skill';
  readonly skill: SkillId;
  /** Card text of the evolution card. */
  readonly effect: string;
}

/** An evolution entry: a passive or a skill. */
export type EvolutionDef = PassiveEvolutionDef | SkillEvolutionDef;

/** All evolutions. They are never normal level-up cards: only a ready recipe offers one. */
export const EVOLUTIONS = {
  tensionRelax: {
    id: 'tensionRelax',
    name: 'Tension Relax',
    kind: 'passive',
    effect: '+3 HP/s, x3 after 2 s unhurt',
    restRegen: { hpPerSecond: 3, multiplier: 3, afterMs: 2000 },
    keptBaseLevel: 0,
    skillModifiers: [],
    moveSpeedBonus: 0,
    intDamageAddPerPoint: 0,
  },
  sonicWave: {
    id: 'sonicWave',
    name: 'Sonic Wave',
    kind: 'skill',
    skill: 'sonicWave',
    effect: 'Blade wave: 260 px line, 40 dmg, 25% stun',
  },
  clashingSpiral: {
    id: 'clashingSpiral',
    name: 'Clashing Spiral',
    kind: 'skill',
    skill: 'clashingSpiral',
    effect: '5 drill hits on the toughest, 60 px burst',
  },
  hundredSpears: {
    id: 'hundredSpears',
    name: 'Hundred Spears',
    kind: 'skill',
    skill: 'hundredSpears',
    effect: '10 stabs, splash, free spears',
  },
  phantomThrust: {
    id: 'phantomThrust',
    name: 'Phantom Thrust',
    kind: 'skill',
    skill: 'phantomThrust',
    effect: '3 thrusts on 2 lines, 260 px, pulls enemies to you',
  },
  spearDynamo: {
    id: 'spearDynamo',
    name: 'Spear Dynamo',
    kind: 'passive',
    effect: 'Quicken kept; +15% dmg, -10% cooldown',
    restRegen: null,
    keptBaseLevel: 5,
    skillModifiers: [
      { stat: 'damage', filter: {}, add: 0, bonus: 0.15 },
      { stat: 'cooldownMs', filter: {}, add: 0, bonus: -0.1 },
    ],
    moveSpeedBonus: 0,
    intDamageAddPerPoint: 0,
  },
  auraBlade: {
    id: 'auraBlade',
    name: 'Aura Blade',
    kind: 'passive',
    effect: 'Sword Mastery kept; +25% and +5 melee',
    restRegen: null,
    keptBaseLevel: 5,
    skillModifiers: [{ stat: 'damage', filter: { family: 'melee' }, add: 5, bonus: 0.25 }],
    moveSpeedBonus: 0,
    intDamageAddPerPoint: 0,
  },
  enchantBlade: {
    id: 'enchantBlade',
    name: 'Enchant Blade',
    kind: 'passive',
    effect: 'Spear Mastery kept; +15%, +4 spear/melee',
    restRegen: null,
    keptBaseLevel: 5,
    skillModifiers: [
      { stat: 'damage', filter: { family: 'spear' }, add: 4, bonus: 0.15 },
      { stat: 'damage', filter: { family: 'melee' }, add: 4, bonus: 0.15 },
    ],
    moveSpeedBonus: 0,
    intDamageAddPerPoint: 0.4,
  },
  dragonTraining: {
    id: 'dragonTraining',
    name: 'Dragon Training',
    kind: 'passive',
    effect: 'Peco kept; +20% speed/range, +15% dmg',
    restRegen: null,
    keptBaseLevel: 5,
    skillModifiers: [
      { stat: 'range', filter: { family: 'spear' }, add: 0, bonus: 0.2 },
      { stat: 'damage', filter: { family: 'spear' }, add: 0, bonus: 0.15 },
    ],
    moveSpeedBonus: 0.2,
    intDamageAddPerPoint: 0,
  },
  ignitionBreak: {
    id: 'ignitionBreak',
    name: 'Ignition Break',
    kind: 'skill',
    skill: 'ignitionBreak',
    effect: '160 px fire burst, double in the middle; also on every block',
  },
  frenzy: {
    id: 'frenzy',
    name: 'Frenzy',
    kind: 'skill',
    skill: 'frenzy',
    effect: 'Every 15 s, 6 s: +40% damage, -30% cooldowns, half contact damage, pulls',
  },
  deathBound: {
    id: 'deathBound',
    name: 'Death Bound',
    kind: 'skill',
    skill: 'deathBound',
    effect: 'Every 10 s, 3 s: half damage taken, dealt back x5 around you',
  },
  dragonBreath: {
    id: 'dragonBreath',
    name: 'Dragon Breath',
    kind: 'skill',
    skill: 'dragonBreath',
    effect: '180 px fire cone at the densest group, 70 dmg, burns',
  },
  windCutter: {
    id: 'windCutter',
    name: 'Wind Cutter',
    kind: 'skill',
    skill: 'windCutter',
    effect: '120 px spin, hits everything twice, pushes out',
  },
  stormBlast: {
    id: 'stormBlast',
    name: 'Storm Blast',
    kind: 'skill',
    skill: 'stormBlast',
    effect: 'Launches 3 enemies; each lands with a wind blast',
  },
} as const satisfies Readonly<Record<EvolutionId, EvolutionDef>>;
