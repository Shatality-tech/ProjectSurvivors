import { describe, expect, it } from 'vitest';
import { classCatalog } from '../../../src/progression/rules/classPool';
import { CHARACTERS } from '../../../src/data/characters';
import { UPGRADES } from '../../../src/data/upgrades';

// Slice 16 AC-6: class pool filter. Pure, no RNG.

type Entry = { id: string; kind: 'skill' | 'passive' };

const CATALOG: readonly Entry[] = [
  { id: 'bash', kind: 'skill' },
  { id: 'fireBolt', kind: 'skill' },
  { id: 'sight', kind: 'skill' },
  { id: 'magnumBreak', kind: 'skill' },
  { id: 'swiftness', kind: 'passive' },
  { id: 'might', kind: 'passive' },
];

const idsOf = (entries: readonly Entry[]): string[] => entries.map((entry) => entry.id);

describe('AC-6: classCatalog', () => {
  it('AC-6: a class gets its skills plus every passive, in catalog order', () => {
    const result = classCatalog(CATALOG, new Set(['magnumBreak', 'bash']), null);
    expect(idsOf(result)).toEqual(['bash', 'magnumBreak', 'swiftness', 'might']);
  });

  it('AC-6: skills outside the class are never offered', () => {
    const result = classCatalog(CATALOG, new Set(['bash']), null);
    expect(idsOf(result)).not.toContain('fireBolt');
    expect(idsOf(result)).not.toContain('sight');
  });

  it('AC-6: an empty class skill set still offers every passive', () => {
    expect(idsOf(classCatalog(CATALOG, new Set(), null))).toEqual(['swiftness', 'might']);
  });

  it('AC-6: the test pool narrows the class pool (intersection)', () => {
    const result = classCatalog(
      CATALOG,
      new Set(['bash', 'magnumBreak']),
      new Set(['bash', 'might']),
    );
    expect(idsOf(result)).toEqual(['bash', 'might']);
  });

  it('AC-6: a test pool entry the class does not own does not add it back', () => {
    const result = classCatalog(CATALOG, new Set(['bash']), new Set(['fireBolt']));
    expect(result).toEqual([]);
  });

  it('AC-6: a test pool of one skill leaves only that skill', () => {
    const result = classCatalog(CATALOG, new Set(['bash', 'magnumBreak']), new Set(['bash']));
    expect(idsOf(result)).toEqual(['bash']);
  });

  it('AC-6: an empty test pool leaves nothing', () => {
    expect(classCatalog(CATALOG, new Set(['bash']), new Set())).toEqual([]);
  });

  it('AC-6: catalog order is kept whatever the set insertion order', () => {
    const result = classCatalog(
      CATALOG,
      new Set(['magnumBreak', 'bash']),
      new Set(['might', 'magnumBreak', 'bash']),
    );
    expect(idsOf(result)).toEqual(['bash', 'magnumBreak', 'might']);
  });

  it('AC-6: returns a new array and leaves catalog and sets untouched', () => {
    const skills = new Set(['bash']);
    const pool = new Set(['bash']);
    const result = classCatalog(CATALOG, skills, pool);
    expect(result).not.toBe(CATALOG);
    expect(CATALOG).toHaveLength(6);
    expect([...skills]).toEqual(['bash']);
    expect([...pool]).toEqual(['bash']);
  });

  it('AC-6: returns the same entry objects, not copies', () => {
    const result = classCatalog(CATALOG, new Set(['bash']), null);
    expect(result[0]).toBe(CATALOG[0]);
  });
});

describe('AC-6: the real catalog per class', () => {
  it('AC-6: the Wizard catalog is unchanged: Fire Bolt, Sight, Magnum Break, 4 passives, in that order', () => {
    const pool = new Set<string>(CHARACTERS.wizard.skillPool);
    expect(idsOf(classCatalog(UPGRADES, pool, null))).toEqual([
      'fireBolt',
      'sight',
      'magnumBreak',
      'swiftness',
      'might',
      'haste',
      'magnet',
    ]);
  });

  it('AC-6: the Swordman catalog is Bash, Magnum Break and the 4 passives', () => {
    const pool = new Set<string>(CHARACTERS.swordman.skillPool);
    expect(idsOf(classCatalog(UPGRADES, pool, null))).toEqual([
      'bash',
      'magnumBreak',
      'swiftness',
      'might',
      'haste',
      'magnet',
    ]);
  });
});
