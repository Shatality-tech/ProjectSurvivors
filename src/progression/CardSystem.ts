import { CARDS, MVP_CARD_CHOICES, type CardId } from '../data/cards';
import { gameRng } from '../shared/rng';
import type { PassiveSystem } from './PassiveSystem';
import { offerCards } from './rules/cardOffer';
import { cardEffects } from './rules/cards';

/** Every card id, in catalog order. */
const CARD_IDS = Object.keys(CARDS) as CardId[];

/** The monster cards the player owns this run (a new system per run resets them). */
export class CardSystem {
  private readonly ownedIds: CardId[] = [];

  constructor(private readonly passives: PassiveSystem) {}

  /** Owned card ids in pick order. */
  get owned(): readonly CardId[] {
    return this.ownedIds;
  }

  /**
   * The cards of an MVP chest: `bossCard` first, then others drawn on the `cards` stream (see
   * `offerCards`). Allocates: pick time only.
   */
  offer(bossCard: CardId | null): CardId[] {
    return offerCards(
      CARD_IDS,
      new Set(this.ownedIds),
      bossCard,
      MVP_CARD_CHOICES,
      gameRng('cards'),
    );
  }

  /** Takes a card and re-applies every modifier. Error if unknown or already owned. */
  take(id: CardId): void {
    if (!Object.hasOwn(CARDS, id)) throw new Error(`Unknown card: ${String(id)}`);
    if (this.ownedIds.includes(id)) throw new Error(`Card already owned: ${id}`);
    this.ownedIds.push(id);
    this.passives.setCardEffects(cardEffects(this.ownedIds.map((ownedId) => CARDS[ownedId])));
  }
}
