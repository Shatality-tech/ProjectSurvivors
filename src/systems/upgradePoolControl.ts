let pool: ReadonlySet<string> | null = null;

/**
 * Restricts which catalog entries level-ups may offer (test hook). null = the full catalog; an
 * empty list leaves only Heal cards. Applied at the next roll; survives restarts.
 */
export function setUpgradePool(ids: readonly string[] | null): void {
  pool = ids === null ? null : new Set(ids);
}

/** The allowed upgrade ids, or null for the full catalog. */
export function getUpgradePool(): ReadonlySet<string> | null {
  return pool;
}
