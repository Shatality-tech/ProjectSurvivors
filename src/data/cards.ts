import type { CardEffect } from '../progression/rules/cards';

/** Identifier of a monster card. */
export type CardId = 'goldenThiefBugCard' | 'thiefBugCard' | 'tarouCard' | 'thiefBugMaleCard';

/** One monster card: its text on the MVP chest overlay and its effect. */
export interface CardDef {
  readonly id: CardId;
  readonly name: string;
  /** One line shown under the name on the card. */
  readonly description: string;
  readonly effect: CardEffect;
}

/**
 * The card table by id. An interface (not a `Record`), so `Object.values(CARDS)` stays loosely
 * typed and callers say what they expect.
 */
export interface CardCatalog {
  readonly goldenThiefBugCard: CardDef;
  readonly thiefBugCard: CardDef;
  readonly tarouCard: CardDef;
  readonly thiefBugMaleCard: CardDef;
}

/** How many cards an MVP chest offers (the boss's card first, then others). */
export const MVP_CARD_CHOICES = 3;

/** Every card, in catalog order (the draw over the non-boss cards walks this order). */
export const CARDS: CardCatalog = {
  goldenThiefBugCard: {
    id: 'goldenThiefBugCard',
    name: 'Golden Thief Bug Card',
    description: '-50% magic damage taken',
    effect: { kind: 'magicDamageTaken', factor: 0.5 },
  },
  thiefBugCard: {
    id: 'thiefBugCard',
    name: 'Thief Bug Card',
    description: '+10% move speed',
    effect: { kind: 'moveSpeed', bonus: 0.1 },
  },
  tarouCard: {
    id: 'tarouCard',
    name: 'Tarou Card',
    description: '-8% skill cooldowns',
    effect: { kind: 'cooldown', reduction: 0.08 },
  },
  thiefBugMaleCard: {
    id: 'thiefBugMaleCard',
    name: 'Thief Bug Male Card',
    description: '+10% damage',
    effect: { kind: 'damage', bonus: 0.1 },
  },
};
