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
  /** What ProgressionSystem builds: the class's skills plus its class passives. */
  const classEntriesOf = (id: 'wizard' | 'swordman'): Set<string> =>
    new Set<string>([...CHARACTERS[id].skillPool, ...CHARACTERS[id].classPassives]);

  it('AC-1: the Wizard catalog is Fire Bolt, Sight, then the 4 shared passives, in that order', () => {
    expect(idsOf(classCatalog(UPGRADES, classEntriesOf('wizard'), null))).toEqual([
      'fireBolt',
      'sight',
      'swiftness',
      'might',
      'haste',
      'magnet',
    ]);
  });

  it('AC-1: the Swordman catalog is Bash, Magnum Break, Provoke, Endure, the 4 shared passives, Sword Mastery and Increase HP Recovery', () => {
    expect(idsOf(classCatalog(UPGRADES, classEntriesOf('swordman'), null))).toEqual([
      'bash',
      'magnumBreak',
      'provoke',
      'endure',
      'swiftness',
      'might',
      'haste',
      'magnet',
      'swordMastery',
      'hpRecovery',
    ]);
  });

  it('AC-5: the Wizard never gets a class passive, the Swordman gets both', () => {
    const wizard = idsOf(classCatalog(UPGRADES, classEntriesOf('wizard'), null));
    expect(wizard).not.toContain('swordMastery');
    expect(wizard).not.toContain('hpRecovery');
    const swordman = idsOf(classCatalog(UPGRADES, classEntriesOf('swordman'), null));
    expect(swordman).toContain('swordMastery');
    expect(swordman).toContain('hpRecovery');
  });

  it('AC-6: a test pool of a class passive the class does not list leaves nothing (Wizard)', () => {
    const result = classCatalog(UPGRADES, classEntriesOf('wizard'), new Set(['swordMastery']));
    expect(result).toEqual([]);
  });
});

describe('AC-6: class-only passives (slice 17)', () => {
  type ClassEntry = Entry & { classOnly?: boolean };
  const CATALOG_WITH_CLASS_PASSIVES: readonly ClassEntry[] = [
    { id: 'bash', kind: 'skill' },
    { id: 'fireBolt', kind: 'skill' },
    { id: 'swiftness', kind: 'passive', classOnly: false },
    { id: 'swordMastery', kind: 'passive', classOnly: true },
    { id: 'hpRecovery', kind: 'passive', classOnly: true },
    { id: 'might', kind: 'passive' },
  ];

  it('AC-6: a classOnly passive is dropped unless the class lists it', () => {
    const result = classCatalog(CATALOG_WITH_CLASS_PASSIVES, new Set(['bash']), null);
    expect(idsOf(result)).toEqual(['bash', 'swiftness', 'might']);
  });

  it('AC-6: a class that lists a classOnly passive gets it, in catalog order', () => {
    const result = classCatalog(
      CATALOG_WITH_CLASS_PASSIVES,
      new Set(['bash', 'hpRecovery', 'swordMastery']),
      null,
    );
    expect(idsOf(result)).toEqual(['bash', 'swiftness', 'swordMastery', 'hpRecovery', 'might']);
  });

  it('AC-6: listing only one of two classOnly passives gives only that one', () => {
    const result = classCatalog(CATALOG_WITH_CLASS_PASSIVES, new Set(['hpRecovery']), null);
    expect(idsOf(result)).toEqual(['swiftness', 'hpRecovery', 'might']);
  });

  it('AC-6: the test pool still narrows a listed class passive (intersection)', () => {
    const result = classCatalog(
      CATALOG_WITH_CLASS_PASSIVES,
      new Set(['bash', 'swordMastery']),
      new Set(['swordMastery', 'swiftness']),
    );
    expect(idsOf(result)).toEqual(['swiftness', 'swordMastery']);
  });

  it('AC-6: a classOnly flag set to false keeps the passive for every class', () => {
    const result = classCatalog(CATALOG_WITH_CLASS_PASSIVES, new Set(), null);
    expect(idsOf(result)).toContain('swiftness');
    expect(idsOf(result)).toContain('might');
  });

  it('AC-6: a class listing a skill id that is only a class passive name does not make skills appear', () => {
    const result = classCatalog(CATALOG_WITH_CLASS_PASSIVES, new Set(['hpRecovery']), null);
    expect(idsOf(result)).not.toContain('bash');
    expect(idsOf(result)).not.toContain('fireBolt');
  });
});
