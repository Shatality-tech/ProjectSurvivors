/** How many skills and passives a run may own (see `SLOT_CAPS` in `data/upgrades.ts`). */
export interface SlotCaps {
  readonly active: number;
  readonly passive: number;
}

/** Slots in use right now, counted the same way as the caps. */
export interface SlotUsage {
  readonly active: number;
  readonly passive: number;
}

/**
 * Active slots used by `ownedSkillCount` owned skills: the starting skill's slot (or the
 * evolution that took it) is free. A union turns two skills into one, so the count stays right.
 * Never below 0.
 */
export function activeSlotsUsed(ownedSkillCount: number): number {
  return Math.max(0, ownedSkillCount - 1);
}

/**
 * Passive slots used: passives at level >= 1 plus owned passive evolutions (an evolved base
 * reads level 0, its evolution holds the slot).
 */
export function passiveSlotsUsed(
  passiveLevels: Readonly<Record<string, number>>,
  ownedPassiveEvolutions: number,
): number {
  let used = ownedPassiveEvolutions;
  for (const id of Object.keys(passiveLevels)) {
    if ((passiveLevels[id] ?? 0) >= 1) used++;
  }
  return used;
}

/**
 * The catalog without new entries (level 0) of a kind whose slots are full; owned entries and
 * the order are kept. Returns a new array. No RNG.
 */
export function withinSlotCaps<T extends { id: string; kind: 'skill' | 'passive' }>(
  catalog: readonly T[],
  levels: Readonly<Record<string, number>>,
  usage: SlotUsage,
  caps: SlotCaps,
): T[] {
  const activeFull = usage.active >= caps.active;
  const passiveFull = usage.passive >= caps.passive;
  return catalog.filter((entry) => {
    if ((levels[entry.id] ?? 0) >= 1) return true;
    return entry.kind === 'skill' ? !activeFull : !passiveFull;
  });
}
