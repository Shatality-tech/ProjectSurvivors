/** Pure text and fraction helpers for the HUD (no Phaser). The timer reuses `formatRunTime`. */

/** One owned skill or passive for the bottom-left loadout line. */
export interface LoadoutEntry {
  readonly name: string;
  readonly level: number;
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

/** `line` followed by the evolution names, two spaces apart (no levels); `line` itself when there are none. */
export function formatEvolutionLine(line: string, evolutionNames: readonly string[]): string {
  return [...(line === '' ? [] : [line]), ...evolutionNames].join('  ');
}

/** Entries with level >= 1, in the given order, as 'Name L' joined by two spaces; '' if none. */
export function formatLoadout(entries: readonly LoadoutEntry[]): string {
  return entries
    .filter((entry) => entry.level >= 1)
    .map((entry) => `${entry.name} ${entry.level}`)
    .join('  ');
}
