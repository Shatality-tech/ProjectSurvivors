/** Pure text and fraction helpers for the HUD (no Phaser). The timer reuses `formatRunTime`. */

/** One owned skill or passive for the bottom-left loadout list. */
export interface LoadoutEntry {
  readonly name: string;
  readonly level: number;
  /** True for an evolution: its row shows a star instead of a level. */
  readonly evolved: boolean;
}

/** 'HP 73/100': hp rounded up (a sliver of health never reads 0) and clamped at 0; maxHp as is. */
export function formatHp(hp: number, maxHp: number): string {
  return `HP ${Math.max(0, Math.ceil(hp))}/${maxHp}`;
}

/** hp / maxHp clamped to [0, 1]. RangeError unless maxHp > 0. */
export function hpFraction(hp: number, maxHp: number): number {
  if (!(maxHp > 0)) throw new RangeError(`Invalid max HP: ${maxHp}`);
  return Math.min(1, Math.max(0, hp / maxHp));
}

/** 'Kills 12'. */
export function formatKills(kills: number): string {
  return `Kills ${kills}`;
}

/** 'Bash 3', or 'Sonic Wave ★' for an evolution (no level). */
export function formatLoadoutRow(entry: LoadoutEntry): string {
  return entry.evolved ? `${entry.name} ★` : `${entry.name} ${entry.level}`;
}

/** Rows for the entries with level >= 1 or evolved, in the given order; [] if none. */
export function formatLoadoutRows(entries: readonly LoadoutEntry[]): string[] {
  return entries
    .filter((entry) => entry.evolved || entry.level >= 1)
    .map((entry) => formatLoadoutRow(entry));
}

/** Column header with the slots used: 'Skills 1/4'. */
export function formatSlotHeader(label: string, used: number, cap: number): string {
  return `${label} ${used}/${cap}`;
}

/**
 * Passive entries in catalog order. A passive whose evolution is owned (`evolvedNameByBase`, keyed
 * by the base passive id) becomes the evolution's name, evolved, in the base's row.
 */
export function passiveEntries(
  passives: readonly { id: string; name: string }[],
  levels: Readonly<Record<string, number>>,
  evolvedNameByBase: Readonly<Record<string, string>>,
): LoadoutEntry[] {
  return passives.map((passive) => {
    const evolutionName = evolvedNameByBase[passive.id];
    if (evolutionName !== undefined) return { name: evolutionName, level: 0, evolved: true };
    return { name: passive.name, level: levels[passive.id] ?? 0, evolved: false };
  });
}
