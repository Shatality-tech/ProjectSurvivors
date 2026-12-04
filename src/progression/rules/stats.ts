import type { StatModifier } from '../../skills/rules/skillStats';

/** The six stats, in the order the UI lists them (and the keys 5 6 7 8 9 0 raise them). */
export const STAT_IDS = ['str', 'agi', 'vit', 'int', 'dex', 'luk'] as const;

/** Identifier of one stat. */
export type StatId = (typeof STAT_IDS)[number];

/** A value for every stat. Integers 1..max in a `StatSheet`. */
export type StatValues = Readonly<Record<StatId, number>>;

/**
 * What raising a stat costs: `costs[i]` applies while the value is below `thresholds[i]`, and the
 * last cost applies from the last threshold on (so `costs` is one longer than `thresholds`).
 * No raise at `maxValue`.
 */
export interface StatCostTable {
  readonly thresholds: readonly number[];
  readonly costs: readonly number[];
  readonly maxValue: number;
}

/**
 * Cost in points of raising a stat from `value` by one, or null when it is at the maximum.
 * Cheap and allocation free.
 */
export function statRaiseCost(value: number, table: StatCostTable): number | null {
  if (value >= table.maxValue) return null;
  for (let index = 0; index < table.thresholds.length; index++) {
    if (value < table.thresholds[index]!) return table.costs[index]!;
  }
  return table.costs[table.costs.length - 1]!;
}

/** True for an integer in 1..maxValue. */
function isValidStatValue(value: number, table: StatCostTable): boolean {
  return Number.isInteger(value) && value >= 1 && value <= table.maxValue;
}

/** Throws RangeError unless every stat is an integer in 1..maxValue. */
function checkStatValues(values: StatValues, table: StatCostTable): void {
  for (const id of STAT_IDS) {
    if (!isValidStatValue(values[id], table)) {
      throw new RangeError(`Invalid ${id} value: ${values[id]}`);
    }
  }
}

/**
 * A run's stat values and the points banked to spend on them. Points are banked at the level
 * gain and stay banked until spent.
 */
export class StatSheet {
  private current: Record<StatId, number>;
  private banked = 0;

  /** RangeError unless every base value is an integer in 1..`table.maxValue`. */
  constructor(
    base: StatValues,
    private readonly table: StatCostTable,
  ) {
    checkStatValues(base, table);
    this.current = { ...base };
  }

  /** Current values (read-only view; do not keep it across a `raise`). */
  get values(): StatValues {
    return this.current;
  }

  /** Banked, unspent points. */
  get points(): number {
    return this.banked;
  }

  /** Adds one point per level gained. RangeError unless an integer >= 0. */
  bank(levels: number): void {
    if (!Number.isInteger(levels) || levels < 0) {
      throw new RangeError(`Invalid level count: ${levels}`);
    }
    this.banked += levels;
  }

  /** Points the next raise of `id` costs, or null at the maximum. */
  nextCost(id: StatId): number | null {
    return statRaiseCost(this.current[id], this.table);
  }

  /** Raises `id` by one if the points cover it. False, changing nothing, when unaffordable or at the maximum. */
  raise(id: StatId): boolean {
    const cost = this.nextCost(id);
    if (cost === null || cost > this.banked) return false;
    this.banked -= cost;
    this.current[id]++;
    return true;
  }

  /** Replaces the values (test override), keeping the banked points. RangeError changes nothing. */
  setValues(values: StatValues): void {
    checkStatValues(values, this.table);
    this.current = { ...values };
  }
}

/** Per effective stat point (value - 1), the same for every class. Fractions: 0.015 = 1.5 %. */
export interface StatPerPoint {
  readonly strDamage: number;
  readonly agiSpeed: number;
  readonly vitMaxHp: number;
  readonly vitRegenPerSecond: number;
  readonly intXpGain: number;
  readonly dexCooldown: number;
  readonly lukPickupRadius: number;
  /** Fraction added to every skill push distance per STR point. */
  readonly strKnockback: number;
  /** Fraction added to on-hit status and buff durations per INT point. */
  readonly intDuration: number;
  /** Crit chance fraction per LUK point. */
  readonly lukCrit: number;
}

/**
 * The every-10 bonus: each full `every` of a stat's value adds one step of that stat's amount.
 * Fractions (0.04 = 4 %) except `vit`, which is flat max HP.
 */
export interface StatStepTable {
  readonly every: number;
  readonly str: number;
  readonly agi: number;
  readonly vit: number;
  readonly int: number;
  readonly dex: number;
  readonly luk: number;
}

/** Per effective stat point, the extra a class gets on top of `StatPerPoint`. */
export interface ClassStatBonus {
  /** Extra damage fraction for `physical` skills per STR point. */
  readonly strPhysicalDamage: number;
  /** Flat contact damage cut per VIT point. */
  readonly vitContactCut: number;
  /** Extra range and area fraction for melee skills per STR point. */
  readonly strMeleeArea: number;
}

/** What a set of stat values does to the run. Fractions are 0.015 = 1.5 %. */
export interface StatEffects {
  /** All-class damage bonus (every skill). */
  readonly damageBonus: number;
  /** Class-only damage bonus for physical skills, added on top of `damageBonus`. */
  readonly physicalDamageBonus: number;
  readonly moveSpeedBonus: number;
  /** Max HP added to the class's base. */
  readonly maxHpAdd: number;
  /** HP per second added to the regeneration. */
  readonly hpRegenAdd: number;
  readonly xpGainBonus: number;
  /** Fraction of every cooldown removed. */
  readonly cooldownReduction: number;
  readonly pickupRadiusBonus: number;
  /** Flat contact damage cut, applied after the multipliers. */
  readonly contactDamageCut: number;
  /** Fraction added to every skill push distance (not pulls). */
  readonly knockbackBonus: number;
  /** Fraction added to on-hit status durations and buff active times. */
  readonly statusDurationBonus: number;
  /** Chance (0..1+) that a skill hit crits. */
  readonly critChance: number;
  /** Fraction added to `range` and `area` of melee skills. */
  readonly meleeAreaBonus: number;
  /** Effective INT points (value - 1), for Enchant Blade's flat damage. */
  readonly intPoints: number;
  /** Every-10 steps reached per stat (floor(value / every)). */
  readonly steps: Readonly<Record<StatId, number>>;
}

/** The effects of a class without stats: every field 0, so the pipeline adds nothing. */
export const NO_STAT_EFFECTS: StatEffects = {
  damageBonus: 0,
  physicalDamageBonus: 0,
  moveSpeedBonus: 0,
  maxHpAdd: 0,
  hpRegenAdd: 0,
  xpGainBonus: 0,
  cooldownReduction: 0,
  pickupRadiusBonus: 0,
  contactDamageCut: 0,
  knockbackBonus: 0,
  statusDurationBonus: 0,
  critChance: 0,
  meleeAreaBonus: 0,
  intPoints: 0,
  steps: { str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0 },
};

/**
 * Effects of `values`. A stat counts `value - 1` points (RO's minimum 1 is "nothing"), so a class
 * at all 1s plays as it did before stats. Each full `step.every` of a value adds that stat's step
 * on top. Allocates: pick time only.
 */
export function statEffects(
  values: StatValues,
  perPoint: StatPerPoint,
  classBonus: ClassStatBonus,
  step: StatStepTable,
): StatEffects {
  const str = values.str - 1;
  const agi = values.agi - 1;
  const vit = values.vit - 1;
  const int = values.int - 1;
  const dex = values.dex - 1;
  const luk = values.luk - 1;
  const steps = {
    str: Math.floor(values.str / step.every),
    agi: Math.floor(values.agi / step.every),
    vit: Math.floor(values.vit / step.every),
    int: Math.floor(values.int / step.every),
    dex: Math.floor(values.dex / step.every),
    luk: Math.floor(values.luk / step.every),
  };
  return {
    damageBonus: perPoint.strDamage * str + step.str * steps.str,
    physicalDamageBonus: classBonus.strPhysicalDamage * str,
    moveSpeedBonus: perPoint.agiSpeed * agi + step.agi * steps.agi,
    maxHpAdd: perPoint.vitMaxHp * vit + step.vit * steps.vit,
    hpRegenAdd: perPoint.vitRegenPerSecond * vit,
    xpGainBonus: perPoint.intXpGain * int + step.int * steps.int,
    cooldownReduction: perPoint.dexCooldown * dex + step.dex * steps.dex,
    pickupRadiusBonus: perPoint.lukPickupRadius * luk,
    contactDamageCut: classBonus.vitContactCut * vit,
    knockbackBonus: perPoint.strKnockback * str,
    statusDurationBonus: perPoint.intDuration * int,
    critChance: perPoint.lukCrit * luk + step.luk * steps.luk,
    meleeAreaBonus: classBonus.strMeleeArea * str,
    intPoints: int,
    steps,
  };
}

/**
 * The effects that go through the skill stat pipeline: damage for every skill, damage for physical
 * skills (the class bonus), a cooldown cut for every skill and range/area for melee skills. Allocates: pick time only.
 */
export function statSkillModifiers(effects: StatEffects): StatModifier[] {
  // `0 - x` rather than `-x`: no cut gives +0, not -0.
  return [
    { stat: 'damage', filter: {}, add: 0, bonus: effects.damageBonus },
    {
      stat: 'damage',
      filter: { damageType: 'physical' },
      add: 0,
      bonus: effects.physicalDamageBonus,
    },
    { stat: 'cooldownMs', filter: {}, add: 0, bonus: 0 - effects.cooldownReduction },
    { stat: 'range', filter: { family: 'melee' }, add: 0, bonus: effects.meleeAreaBonus },
    { stat: 'area', filter: { family: 'melee' }, add: 0, bonus: effects.meleeAreaBonus },
  ];
}
