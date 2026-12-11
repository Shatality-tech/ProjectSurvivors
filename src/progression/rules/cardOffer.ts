import type { Rng } from '../../shared/rng';

/**
 * The cards of an MVP chest: the boss's card first (when it exists and is not owned), then
 * distinct draws from the other unowned cards, at most `count` in all. One `rng.next()` per drawn
 * card (none for the boss card); a drawn card leaves the pool, so there is never a duplicate. The
 * pool is walked in `allIds` (catalog) order. Fewer cards than `count` when the pool runs short.
 * Does not modify its inputs. Allocates: pick time only.
 */
export function offerCards<Id extends string>(
  allIds: readonly Id[],
  owned: ReadonlySet<Id>,
  bossCard: Id | null,
  count: number,
  rng: Rng,
): Id[] {
  const offer: Id[] = [];
  const includeBossCard = bossCard !== null && !owned.has(bossCard);
  if (includeBossCard && count > 0) offer.push(bossCard);
  const pool = allIds.filter((id) => !owned.has(id) && id !== bossCard);
  while (offer.length < count && pool.length > 0) {
    const drawn = Math.floor(rng.next() * pool.length);
    offer.push(pool.splice(drawn, 1)[0]!);
  }
  return offer;
}
