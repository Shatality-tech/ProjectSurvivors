/**
 * The catalog entries a class may be offered: its own skills and class passives (`classEntries`),
 * plus every passive that is not `classOnly`, narrowed to the test pool when one is set (the test
 * pool narrows everything, passives included). Catalog order is kept and no RNG is touched.
 * Allocates: roll time only.
 */
export function classCatalog<
  T extends { id: string; kind: 'skill' | 'passive'; classOnly?: boolean },
>(
  catalog: readonly T[],
  classEntries: ReadonlySet<string>,
  testPool: ReadonlySet<string> | null,
): T[] {
  return catalog.filter((entry) => {
    if (testPool !== null && !testPool.has(entry.id)) return false;
    if (entry.kind === 'passive') return entry.classOnly !== true || classEntries.has(entry.id);
    return classEntries.has(entry.id);
  });
}
