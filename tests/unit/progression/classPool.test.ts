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
    const result = classCatalog(CATALOG, new Set(['magnumBreak', 'bash']), null, true);
    expect(idsOf(result)).toEqual(['bash', 'magnumBreak', 'swiftness', 'might']);
  });

  it('AC-6: skills outside the class are never offered', () => {
    const result = classCatalog(CATALOG, new Set(['bash']), null, true);
    expect(idsOf(result)).not.toContain('fireBolt');
    expect(idsOf(result)).not.toContain('sight');
  });

  it('AC-6: an empty class skill set still offers every passive', () => {
    expect(idsOf(classCatalog(CATALOG, new Set(), null, true))).toEqual(['swiftness', 'might']);
  });

  it('AC-6: the test pool narrows the class pool (intersection)', () => {
    const result = classCatalog(
      CATALOG,
      new Set(['bash', 'magnumBreak']),
      new Set(['bash', 'might']),
      true,
    );
    expect(idsOf(result)).toEqual(['bash', 'might']);
  });

  it('AC-6: a test pool entry the class does not own does not add it back', () => {
    const result = classCatalog(CATALOG, new Set(['bash']), new Set(['fireBolt']), true);
    expect(result).toEqual([]);
  });

  it('AC-6: a test pool of one skill leaves only that skill', () => {
    const result = classCatalog(CATALOG, new Set(['bash', 'magnumBreak']), new Set(['bash']), true);
    expect(idsOf(result)).toEqual(['bash']);
  });

  it('AC-6: an empty test pool leaves nothing', () => {
    expect(classCatalog(CATALOG, new Set(['bash']), new Set(), true)).toEqual([]);
  });

  it('AC-6: catalog order is kept whatever the set insertion order', () => {
    const result = classCatalog(
      CATALOG,
      new Set(['magnumBreak', 'bash']),
      new Set(['might', 'magnumBreak', 'bash']),
      true,
    );
    expect(idsOf(result)).toEqual(['bash', 'magnumBreak', 'might']);
  });

  it('AC-6: returns a new array and leaves catalog and sets untouched', () => {
    const skills = new Set(['bash']);
    const pool = new Set(['bash']);
    const result = classCatalog(CATALOG, skills, pool, true);
    expect(result).not.toBe(CATALOG);
    expect(CATALOG).toHaveLength(6);
    expect([...skills]).toEqual(['bash']);
    expect([...pool]).toEqual(['bash']);
  });

  it('AC-6: returns the same entry objects, not copies', () => {
    const result = classCatalog(CATALOG, new Set(['bash']), null, true);
    expect(result[0]).toBe(CATALOG[0]);
  });
});

describe('AC-6: the real catalog per class', () => {
  /** What ProgressionSystem builds: the class's skills plus its class passives. */
  const classEntriesOf = (id: 'wizard' | 'knight'): Set<string> =>
    new Set<string>([...CHARACTERS[id].skillPool, ...CHARACTERS[id].classPassives]);

  it('AC-1: the Wizard catalog is Fire Bolt, Sight, then the 4 shared passives, in that order', () => {
    expect(
      idsOf(
        classCatalog(UPGRADES, classEntriesOf('wizard'), null, CHARACTERS.wizard.sharedPassives),
      ),
    ).toEqual(['fireBolt', 'sight', 'swiftness', 'might', 'haste', 'magnet']);
  });

  it('AC-1: the Knight catalog holds only its Ragnarok entries: Bash, Magnum Break, Provoke, Endure, Sword Mastery and Increase HP Recovery (no shared passives, owner 2026-12-01)', () => {
    expect(
      idsOf(
        classCatalog(UPGRADES, classEntriesOf('knight'), null, CHARACTERS.knight.sharedPassives),
      ),
    ).toEqual([
      'bash',
      'magnumBreak',
      'provoke',
      'endure',
      'pierce',
      'spearStab',
      'bowlingBash',
      'brandishSpear',
      'spearBoomerang',
      'counterAttack',
      'swordMastery',
      'hpRecovery',
      'spearMastery',
      'pecoPecoRide',
      'twoHandQuicken',
    ]);
  });

  it('AC-1: the Wizard keeps the shared passives until its class slice, the Knight does not', () => {
    expect(CHARACTERS.wizard.sharedPassives).toBe(true);
    expect(CHARACTERS.knight.sharedPassives).toBe(false);
  });

  it('AC-5: the Wizard never gets a class passive, the Knight gets both', () => {
    const wizard = idsOf(
      classCatalog(UPGRADES, classEntriesOf('wizard'), null, CHARACTERS.wizard.sharedPassives),
    );
    expect(wizard).not.toContain('swordMastery');
    expect(wizard).not.toContain('hpRecovery');
    const knight = idsOf(
      classCatalog(UPGRADES, classEntriesOf('knight'), null, CHARACTERS.knight.sharedPassives),
    );
    expect(knight).toContain('swordMastery');
    expect(knight).toContain('hpRecovery');
  });

  it('AC-6: a test pool of a class passive the class does not list leaves nothing (Wizard)', () => {
    const result = classCatalog(
      UPGRADES,
      classEntriesOf('wizard'),
      new Set(['swordMastery']),
      CHARACTERS.wizard.sharedPassives,
    );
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
    const result = classCatalog(CATALOG_WITH_CLASS_PASSIVES, new Set(['bash']), null, true);
    expect(idsOf(result)).toEqual(['bash', 'swiftness', 'might']);
  });

  it('AC-6: a class that lists a classOnly passive gets it, in catalog order', () => {
    const result = classCatalog(
      CATALOG_WITH_CLASS_PASSIVES,
      new Set(['bash', 'hpRecovery', 'swordMastery']),
      null,
      true,
    );
    expect(idsOf(result)).toEqual(['bash', 'swiftness', 'swordMastery', 'hpRecovery', 'might']);
  });

  it('AC-6: listing only one of two classOnly passives gives only that one', () => {
    const result = classCatalog(CATALOG_WITH_CLASS_PASSIVES, new Set(['hpRecovery']), null, true);
    expect(idsOf(result)).toEqual(['swiftness', 'hpRecovery', 'might']);
  });

  it('AC-6: the test pool still narrows a listed class passive (intersection)', () => {
    const result = classCatalog(
      CATALOG_WITH_CLASS_PASSIVES,
      new Set(['bash', 'swordMastery']),
      new Set(['swordMastery', 'swiftness']),
      true,
    );
    expect(idsOf(result)).toEqual(['swiftness', 'swordMastery']);
  });

  it('AC-6: a classOnly flag set to false keeps the passive for every class', () => {
    const result = classCatalog(CATALOG_WITH_CLASS_PASSIVES, new Set(), null, true);
    expect(idsOf(result)).toContain('swiftness');
    expect(idsOf(result)).toContain('might');
  });

  it('AC-6: a class listing a skill id that is only a class passive name does not make skills appear', () => {
    const result = classCatalog(CATALOG_WITH_CLASS_PASSIVES, new Set(['hpRecovery']), null, true);
    expect(idsOf(result)).not.toContain('bash');
    expect(idsOf(result)).not.toContain('fireBolt');
  });
});

describe('AC-6: classes without shared passives (owner 2026-12-01)', () => {
  type ClassEntry = Entry & { classOnly?: boolean };
  const MIXED: readonly ClassEntry[] = [
    { id: 'bash', kind: 'skill' },
    { id: 'swiftness', kind: 'passive', classOnly: false },
    { id: 'swordMastery', kind: 'passive', classOnly: true },
    { id: 'might', kind: 'passive' },
  ];

  it('AC-6: sharedPassives false drops every passive that is not classOnly', () => {
    const result = classCatalog(MIXED, new Set(['bash', 'swordMastery']), null, false);
    expect(idsOf(result)).toEqual(['bash', 'swordMastery']);
  });

  it('AC-6: sharedPassives false keeps skills and listed class passives only', () => {
    expect(idsOf(classCatalog(MIXED, new Set(['bash']), null, false))).toEqual(['bash']);
  });

  it('AC-6: a test pool cannot add a shared passive back when the class has none', () => {
    const result = classCatalog(MIXED, new Set(['bash']), new Set(['might', 'bash']), false);
    expect(idsOf(result)).toEqual(['bash']);
  });
});
