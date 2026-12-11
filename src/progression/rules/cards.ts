import type { StatModifier } from '../../skills/rules/skillStats';

/**
 * What a card does for the rest of the run. Cards feed the same modifier pipeline as passives:
 * bonuses add up, taken factors multiply.
 */
export type CardEffect =
  /** Multiplies the magic damage the player takes (today: Fire Wall burn ticks). */
  | { readonly kind: 'magicDamageTaken'; readonly factor: number }
  /** Fraction of the base move speed added (0.1 = +10 %). */
  | { readonly kind: 'moveSpeed'; readonly bonus: number }
  /** Fraction taken off every skill cooldown (0.08 = -8 %), through the pipeline's cap. */
  | { readonly kind: 'cooldown'; readonly reduction: number }
  /** Fraction added to every skill's damage (0.1 = +10 %). */
  | { readonly kind: 'damage'; readonly bonus: number };

/** The combined effect of the owned cards. Bonuses add, taken factors multiply. */
export interface CardEffects {
  /** Fraction of the base move speed added. */
  readonly moveSpeedBonus: number;
  /** Fraction added to every skill's damage. */
  readonly damageBonus: number;
  /** Fraction taken off every skill cooldown. */
  readonly cooldownReduction: number;
  /** Multiplier on the magic damage the player takes (1 = unchanged). */
  readonly magicDamageTakenFactor: number;
}

/** No cards owned: every bonus 0, the taken factor 1. */
export const NO_CARD_EFFECTS: CardEffects = {
  moveSpeedBonus: 0,
  damageBonus: 0,
  cooldownReduction: 0,
  magicDamageTakenFactor: 1,
};

/** Combines the owned cards (any order) into one effect set. Allocates: pick time only. */
export function cardEffects(owned: readonly { readonly effect: CardEffect }[]): CardEffects {
  let moveSpeedBonus = 0;
  let damageBonus = 0;
  let cooldownReduction = 0;
  let magicDamageTakenFactor = 1;
  for (const card of owned) {
    const { effect } = card;
    switch (effect.kind) {
      case 'moveSpeed':
        moveSpeedBonus += effect.bonus;
        break;
      case 'damage':
        damageBonus += effect.bonus;
        break;
      case 'cooldown':
        cooldownReduction += effect.reduction;
        break;
      case 'magicDamageTaken':
        magicDamageTakenFactor *= effect.factor;
        break;
    }
  }
  return { moveSpeedBonus, damageBonus, cooldownReduction, magicDamageTakenFactor };
}

/**
 * The skill-stat modifiers of the card effects (damage and cooldown on every skill); empty when
 * they change nothing. The cooldown goes through the pipeline, so its cap still applies.
 * Allocates: pick time only.
 */
export function cardSkillModifiers(effects: CardEffects): StatModifier[] {
  const modifiers: StatModifier[] = [];
  if (effects.damageBonus !== 0) {
    modifiers.push({ stat: 'damage', filter: {}, add: 0, bonus: effects.damageBonus });
  }
  if (effects.cooldownReduction !== 0) {
    // `0 - x` rather than `-x`: no reduction would give +0, not -0.
    modifiers.push({
      stat: 'cooldownMs',
      filter: {},
      add: 0,
      bonus: 0 - effects.cooldownReduction,
    });
  }
  return modifiers;
}
