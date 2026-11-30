import type { SkillKind } from './skillTypes';

/** How many skills of a kind one player can own; kinds not listed have no limit. */
export type KindLimits = Readonly<Partial<Record<SkillKind, number>>>;

/**
 * True if a player who owns skills of `ownedKinds` (one entry per owned skill) may take one more
 * skill of `kind`. Some kind modules preallocate per skill (one blade pool, one ring per nova), so
 * the loadout and the level-up offer both respect this. Allocates nothing.
 */
export function hasRoomForKind(
  ownedKinds: readonly SkillKind[],
  kind: SkillKind,
  limits: KindLimits,
): boolean {
  const limit = limits[kind];
  if (limit === undefined) return true;
  let owned = 0;
  for (let i = 0; i < ownedKinds.length; i++) {
    if (ownedKinds[i] === kind) owned++;
  }
  return owned < limit;
}
