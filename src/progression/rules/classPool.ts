/**
 * The catalog entries a class may be offered: its own skills plus every passive, narrowed to the
 * test pool when one is set (the test pool narrows everything, passives included). Catalog order is
 * kept and no RNG is touched. Allocates: roll time only.
 */
export function classCatalog<T extends { id: string; kind: 'skill' | 'passive' }>(
  catalog: readonly T[],
  classSkills: ReadonlySet<string>,
  testPool: ReadonlySet<string> | null,
): T[] {
  return catalog.filter((entry) => {
    if (testPool !== null && !testPool.has(entry.id)) return false;
    return entry.kind === 'passive' || classSkills.has(entry.id);
  });
}
