/** Damage dealt by one source (a skill id, or a status such as `burn`), in the order of `rows()`. */
export interface DamageRow {
  source: string;
  total: number;
}

/** What `formatDamageRows` needs to print a source: its display name and whether it is an evolution. */
export interface DamageSourceName {
  name: string;
  evolved: boolean;
}

/** Running total of one source; mutated by later hits so a hit allocates nothing. */
interface TallyEntry {
  source: string;
  total: number;
  /** Position of the source's first hit: the tie-break when totals are equal. */
  order: number;
}

/**
 * Damage dealt in one run, summed per source. Created fresh with each run (no reset). `add` is
 * called on every hit, so it allocates only on a source's first hit.
 */
export class DamageTally {
  private readonly entries = new Map<string, TallyEntry>();
  private total = 0;

  /** Adds `amount` damage (as shown to the player, overkill included) to `sourceId`; ignores 0 or less. */
  add(sourceId: string, amount: number): void {
    // A zero hit (a weakened or fully cut amount) creates no row: the table lists damage above 0 only.
    if (amount <= 0) return;
    // A zero hit (a weakened or fully cut amount) creates no row: the table lists damage above 0 only.
    if (amount <= 0) return;
    this.total += amount;
    const entry = this.entries.get(sourceId);
    if (entry === undefined) {
      this.entries.set(sourceId, { source: sourceId, total: amount, order: this.entries.size });
      return;
    }
    entry.total += amount;
  }

  /** Damage of every source together. */
  get grandTotal(): number {
    return this.total;
  }

  /**
   * A snapshot of the rows, highest total first, ties by first hit. Allocates: for `state()` and
   * the run end only, never for a hit.
   */
  rows(): DamageRow[] {
    return [...this.entries.values()]
      .sort((a, b) => b.total - a.total || a.order - b.order)
      .map((entry) => ({ source: entry.source, total: entry.total }));
  }
}

/** `12345` -> `'12,345'`, done by hand so the text does not depend on the locale. */
function withThousandsSeparators(value: number): string {
  const digits = String(Math.round(value));
  let text = '';
  for (let i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0) text += ',';
    text += digits[i];
  }
  return text;
}

/**
 * The end-screen damage table as text rows: `Name  12,345  41%` (name padded to one column, number
 * right-aligned, share of the total of all rows rounded to an integer). Evolutions read `Name ★`.
 * Rows past `maxRows` are summed into one `Other` row. No rows gives `['No damage dealt']`.
 * Shares are rounded one by one, so they may sum to 100 give or take a point per row.
 */
export function formatDamageRows(
  rows: readonly DamageRow[],
  nameOf: (source: string) => DamageSourceName,
  maxRows: number,
): string[] {
  if (rows.length === 0) return ['No damage dealt'];
  let grandTotal = 0;
  for (const row of rows) grandTotal += row.total;

  const cells: { label: string; total: number }[] = [];
  let otherTotal = 0;
  rows.forEach((row, index) => {
    if (index >= maxRows) {
      otherTotal += row.total;
      return;
    }
    const { name, evolved } = nameOf(row.source);
    cells.push({ label: evolved ? `${name} ★` : name, total: row.total });
  });
  if (rows.length > maxRows) cells.push({ label: 'Other', total: otherTotal });

  const numbers = cells.map((cell) => withThousandsSeparators(cell.total));
  const labelWidth = Math.max(...cells.map((cell) => cell.label.length));
  const numberWidth = Math.max(...numbers.map((text) => text.length));
  return cells.map((cell, index) => {
    const share = grandTotal > 0 ? Math.round((cell.total / grandTotal) * 100) : 0;
    return `${cell.label.padEnd(labelWidth)}  ${numbers[index]!.padStart(numberWidth)}  ${share}%`;
  });
}
