import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../../../src/data/characters';
import type { SkillDef } from '../../../src/data/skills';
import { SkillLoadout } from '../../../src/skills/SkillLoadout';
import { EvolutionTracker } from '../../../src/progression/EvolutionTracker';
import {
  readyEvolution,
  type EvolutionRecipe,
  type OwnedEvolution,
} from '../../../src/progression/rules/evolution';
import type { StatModifier } from '../../../src/skills/rules/skillStats';

// Slice 19e: the union in the loadout (mergeSkills / canMerge), the Frenzy active bonus in the
// stat sets and the gates, evolving while the timed bonus is on, and the ready rule with the
// real Knight recipes.

type Log = string[];

/** A loadout whose callbacks log "added:id" and "removed:a+b->evolved" in call order. */
function loggedLoadout(log: Log): SkillLoadout {
  return new SkillLoadout(
    (def: SkillDef) => log.push(`added:${def.id}`),
    undefined,
    (removed: readonly SkillDef[], evolved: SkillDef) =>
      log.push(`removed:${removed.map((def) => def.id).join('+')}->${evolved.id}`),
  );
}

const ids = (loadout: SkillLoadout): string[] => loadout.skills.map((skill) => skill.def.id);

describe('AC-1: SkillLoadout.mergeSkills (the union)', () => {
  it('AC-1: the evolved skill takes the base index, the partner is removed, the list is one shorter', () => {
    const loadout = new SkillLoadout(() => undefined);
    for (const id of ['bash', 'provoke', 'magnumBreak', 'endure'] as const) loadout.addSkill(id);
    loadout.mergeSkills('provoke', 'endure', 'frenzy');
    expect(ids(loadout)).toEqual(['bash', 'frenzy', 'magnumBreak']);
    expect(loadout.skills).toHaveLength(3);
  });

  it('AC-1: base and partner both read level 0 afterwards; the evolved skill is level 1 and flagged evolved', () => {
    const loadout = new SkillLoadout(() => undefined);
    loadout.addSkill('provoke');
    loadout.addSkill('endure');
    loadout.setLevel('provoke', 5);
    loadout.setLevel('endure', 5);
    loadout.mergeSkills('provoke', 'endure', 'frenzy');
    expect(loadout.levelOf('provoke')).toBe(0);
    expect(loadout.levelOf('endure')).toBe(0);
    expect(loadout.find('provoke')).toBeNull();
    expect(loadout.find('endure')).toBeNull();
    expect(loadout.levelOf('frenzy')).toBe(1);
    expect(loadout.require('frenzy').evolved).toBe(true);
    expect(loadout.ownedLevels()).toEqual({ frenzy: 1 });
  });

  it('AC-1: the partner may come before or after the base in the list; both are gone either way', () => {
    const partnerFirst = new SkillLoadout(() => undefined);
    for (const id of ['endure', 'bash', 'provoke'] as const) partnerFirst.addSkill(id);
    partnerFirst.mergeSkills('provoke', 'endure', 'frenzy');
    expect(ids(partnerFirst).sort()).toEqual(['bash', 'frenzy']);
  });

  it('AC-1: the callback reports both removed skills before the evolved one is added', () => {
    const log: Log = [];
    const loadout = loggedLoadout(log);
    loadout.addSkill('provoke');
    loadout.addSkill('endure');
    log.length = 0;
    loadout.mergeSkills('provoke', 'endure', 'frenzy');
    expect(log).toHaveLength(2);
    expect(log[0]).toBe('removed:provoke+endure->frenzy');
    expect(log[1]).toBe('added:frenzy');
  });

  it('AC-1: a single replaceSkill reports one removed skill before the added one (same callback)', () => {
    const log: Log = [];
    const loadout = loggedLoadout(log);
    loadout.addSkill('bash');
    log.length = 0;
    loadout.replaceSkill('bash', 'sonicWave');
    expect(log).toEqual(['removed:bash->sonicWave', 'added:sonicWave']);
  });

  it('AC-1: the evolved skill has fresh stats and a ready gate', () => {
    const loadout = new SkillLoadout(() => undefined);
    loadout.addSkill('provoke');
    loadout.addSkill('endure');
    loadout.mergeSkills('provoke', 'endure', 'frenzy');
    const frenzy = loadout.require('frenzy');
    expect(frenzy.stats.cooldownMs).toBe(15000);
    expect(frenzy.cooldown.isReady(0)).toBe(true);
  });

  it('AC-1: an unowned partner throws and nothing changes (list, levels, callbacks)', () => {
    const log: Log = [];
    const loadout = loggedLoadout(log);
    loadout.addSkill('bash');
    loadout.addSkill('provoke');
    loadout.setLevel('provoke', 3);
    log.length = 0;
    expect(() => loadout.mergeSkills('provoke', 'endure', 'frenzy')).toThrow();
    expect(ids(loadout)).toEqual(['bash', 'provoke']);
    expect(loadout.levelOf('provoke')).toBe(3);
    expect(loadout.levelOf('frenzy')).toBe(0);
    expect(log).toEqual([]);
  });

  it('AC-1: an unowned base throws and nothing changes', () => {
    const log: Log = [];
    const loadout = loggedLoadout(log);
    loadout.addSkill('endure');
    log.length = 0;
    expect(() => loadout.mergeSkills('provoke', 'endure', 'frenzy')).toThrow();
    expect(ids(loadout)).toEqual(['endure']);
    expect(log).toEqual([]);
  });

  it('AC-1: canMerge is true with both owned, false when either is missing', () => {
    const loadout = new SkillLoadout(() => undefined);
    expect(loadout.canMerge('provoke', 'endure', 'frenzy')).toBe(false);
    loadout.addSkill('provoke');
    expect(loadout.canMerge('provoke', 'endure', 'frenzy')).toBe(false);
    loadout.addSkill('endure');
    expect(loadout.canMerge('provoke', 'endure', 'frenzy')).toBe(true);
    expect(loadout.canMerge('endure', 'bash', 'frenzy')).toBe(false);
  });

  it('AC-1: after the union the kind has room again (a union frees a slot; retiring entries is the tracker job)', () => {
    const loadout = new SkillLoadout(() => undefined);
    loadout.addSkill('provoke');
    loadout.addSkill('endure');
    loadout.mergeSkills('provoke', 'endure', 'frenzy');
    expect(loadout.hasRoomFor('endure')).toBe(true);
  });
});

describe('AC-2: Frenzy active bonus in the stat sets and the gates', () => {
  /** A loadout with Bash and Frenzy (built through the union) and optional extra modifiers. */
  function frenzyLoadout(modifiers: StatModifier[] = []): SkillLoadout {
    const loadout = new SkillLoadout(() => undefined);
    loadout.addSkill('bash');
    loadout.addSkill('provoke');
    loadout.addSkill('endure');
    loadout.mergeSkills('provoke', 'endure', 'frenzy');
    if (modifiers.length > 0) loadout.setModifiers(modifiers);
    return loadout;
  }

  it('AC-2: off by default: stats are the plain stats (20 damage, 1000 ms)', () => {
    const bash = frenzyLoadout().require('bash');
    expect(bash.stats).toBe(bash.plainStats);
    expect(bash.stats.damage).toBeCloseTo(20, 9);
    expect(bash.stats.cooldownMs).toBe(1000);
  });

  it('AC-2: on: damage x(1 + 0.40) = 28 and cooldown x(1 - 0.30) = 700; plainStats keeps its meaning', () => {
    const loadout = frenzyLoadout();
    loadout.setActiveBonus(true);
    const bash = loadout.require('bash');
    expect(bash.stats).toBe(bash.buffedStats);
    expect(bash.stats.damage).toBeCloseTo(28, 9);
    expect(bash.stats.cooldownMs).toBeCloseTo(700, 9);
    expect(bash.plainStats.damage).toBeCloseTo(20, 9);
    expect(bash.plainStats.cooldownMs).toBe(1000);
    loadout.setActiveBonus(false);
    expect(bash.stats).toBe(bash.plainStats);
    expect(bash.stats.damage).toBeCloseTo(20, 9);
  });

  it('AC-2: setActiveBonus twice in a row is harmless', () => {
    const loadout = frenzyLoadout();
    loadout.setActiveBonus(true);
    loadout.setActiveBonus(true);
    expect(loadout.require('bash').stats.damage).toBeCloseTo(28, 9);
    loadout.setActiveBonus(false);
    loadout.setActiveBonus(false);
    expect(loadout.require('bash').stats.damage).toBeCloseTo(20, 9);
  });

  it('AC-2: the skill that grants the bonus never gets it (Frenzy keeps 15000 ms)', () => {
    const loadout = frenzyLoadout();
    loadout.setActiveBonus(true);
    const frenzy = loadout.require('frenzy');
    expect(frenzy.stats.cooldownMs).toBe(15000);
    expect(frenzy.stats).toEqual(frenzy.plainStats);
  });

  it('AC-2: with the timed bonus on as well the bonuses add up: 20 x (1 + 0.20 + 0.40) = 32', () => {
    const loadout = frenzyLoadout();
    loadout.addSkill('magnumBreak');
    loadout.setBoosted(true);
    loadout.setActiveBonus(true);
    const bash = loadout.require('bash');
    expect(bash.stats).toBe(bash.buffedBoostedStats);
    expect(bash.stats.damage).toBeCloseTo(32, 9);
    expect(bash.stats.cooldownMs).toBeCloseTo(700, 9);
    loadout.setBoosted(false);
    expect(bash.stats.damage).toBeCloseTo(28, 9);
    loadout.setActiveBonus(false);
    expect(bash.stats.damage).toBeCloseTo(20, 9);
  });

  it('AC-2: the gate of a skill fired before the bonus keeps its length; the next fire during the bonus is 30 % shorter', () => {
    const loadout = frenzyLoadout();
    const bash = loadout.require('bash');
    expect(bash.cooldown.tryFire(0)).toBe(true);
    loadout.setActiveBonus(true);
    // Started before Frenzy: not shortened.
    expect(bash.cooldown.isReady(999)).toBe(false);
    expect(bash.cooldown.isReady(1000)).toBe(true);
    // Started during Frenzy: 700 ms.
    expect(bash.cooldown.tryFire(1000)).toBe(true);
    expect(bash.cooldown.isReady(1699)).toBe(false);
    expect(bash.cooldown.isReady(1700)).toBe(true);
  });

  it('AC-2: after the bonus ends, the next fire is plain again (1000 ms)', () => {
    const loadout = frenzyLoadout();
    const bash = loadout.require('bash');
    loadout.setActiveBonus(true);
    bash.cooldown.tryFire(0);
    loadout.setActiveBonus(false);
    // Started during Frenzy and stays 700 ms.
    expect(bash.cooldown.isReady(700)).toBe(true);
    bash.cooldown.tryFire(700);
    expect(bash.cooldown.isReady(1699)).toBe(false);
    expect(bash.cooldown.isReady(1700)).toBe(true);
  });

  it('AC-2: the gate duration stays the plain value (no double cut) while the bonus is on', () => {
    const loadout = frenzyLoadout();
    loadout.setActiveBonus(true);
    const bash = loadout.require('bash');
    bash.cooldown.tryFire(0);
    // 1000 x 0.7 = 700, not 700 x 0.7 = 490.
    expect(bash.cooldown.readyAtMs()).toBeCloseTo(700, 9);
  });

  it('AC-2: setLevel during the bonus keeps the gate duration plain and the scale right', () => {
    const loadout = frenzyLoadout();
    loadout.setActiveBonus(true);
    loadout.setLevel('bash', 2);
    const bash = loadout.require('bash');
    const plain = bash.plainStats.cooldownMs;
    bash.cooldown.tryFire(10000);
    expect(bash.cooldown.readyAtMs()).toBeCloseTo(10000 + plain * 0.7, 6);
    expect(bash.stats.cooldownMs).toBeCloseTo(plain * 0.7, 6);
  });

  it('AC-2: a skill taken during the bonus gets the bonus and a scaled gate', () => {
    const loadout = frenzyLoadout();
    loadout.setActiveBonus(true);
    loadout.addSkill('magnumBreak');
    const magnum = loadout.require('magnumBreak');
    expect(magnum.stats.damage).toBeCloseTo(12 * 1.4, 9);
    magnum.cooldown.tryFire(0);
    expect(magnum.cooldown.readyAtMs()).toBeCloseTo(magnum.plainStats.cooldownMs * 0.7, 6);
  });

  it('AC-2: a skill evolved during the bonus (Magnum Break -> Ignition Break) gets a scaled gate too', () => {
    const loadout = frenzyLoadout();
    loadout.addSkill('magnumBreak');
    loadout.setActiveBonus(true);
    loadout.replaceSkill('magnumBreak', 'ignitionBreak');
    const ignition = loadout.require('ignitionBreak');
    ignition.cooldown.tryFire(0);
    expect(ignition.cooldown.readyAtMs()).toBeCloseTo(1600 * 0.7, 6);
  });

  it('AC-2: the cooldown cut combines with Haste: -25 % plain (750 ms), -55 % in Frenzy, gate 750 x 0.6 = 450 ms', () => {
    const haste: StatModifier[] = [{ stat: 'cooldownMs', filter: {}, add: 0, bonus: -0.25 }];
    const loadout = frenzyLoadout(haste);
    const bash = loadout.require('bash');
    expect(bash.plainStats.cooldownMs).toBeCloseTo(750, 9);
    loadout.setActiveBonus(true);
    expect(bash.stats.cooldownMs).toBeCloseTo(450, 9);
    bash.cooldown.tryFire(0);
    expect(bash.cooldown.readyAtMs()).toBeCloseTo(450, 6);
  });

  it('AC-2: the cooldown-reduction cap still applies (Haste -60 % plus Frenzy -30 % stops at the cap)', () => {
    const haste: StatModifier[] = [{ stat: 'cooldownMs', filter: {}, add: 0, bonus: -0.6 }];
    const loadout = frenzyLoadout(haste);
    const bash = loadout.require('bash');
    loadout.setActiveBonus(true);
    // MAX_COOLDOWN_REDUCTION is 0.75: 1000 ms never goes below 250 ms.
    expect(bash.stats.cooldownMs).toBeGreaterThanOrEqual(250 - 1e-9);
    expect(bash.stats.cooldownMs).toBeCloseTo(250, 9);
  });

  it('AC-2: free throws get the active bonus', () => {
    // Hundred Spears throws a free Spear Boomerang: its stats are a separate set that must follow
    // the Frenzy bonus too ("+0.40 to every skill's damage bonus sum").
    const mightBonus = 0.5;
    const loadout = frenzyLoadout([{ stat: 'damage', filter: {}, add: 0, bonus: mightBonus }]);
    loadout.addSkill('hundredSpears');
    const spears = loadout.require('hundredSpears');
    const plain = spears.freeThrowStats!.damage;
    expect(plain).toBeGreaterThan(0);
    loadout.setActiveBonus(true);
    expect(spears.freeThrowStats!.damage).toBeCloseTo(
      (plain * (1 + mightBonus + 0.4)) / (1 + mightBonus),
      9,
    );
    loadout.setActiveBonus(false);
    expect(spears.freeThrowStats!.damage).toBeCloseTo(plain, 9);
  });

  it('AC-2: a 0 ms cooldown skill (Counter Attack) keeps a scale of 1 and does not throw', () => {
    const loadout = frenzyLoadout();
    loadout.addSkill('counterAttack');
    expect(() => loadout.setActiveBonus(true)).not.toThrow();
    expect(loadout.require('counterAttack').stats.cooldownMs).toBe(0);
  });
});

describe('AC-3: evolving Magnum Break while its timed bonus is on', () => {
  it('AC-3: the evolved Ignition Break is never boosted itself; the others stay boosted until the bonus is turned off, then are plain', () => {
    const loadout = new SkillLoadout(() => undefined);
    loadout.addSkill('bash');
    loadout.addSkill('magnumBreak');
    loadout.setBoosted(true);
    loadout.replaceSkill('magnumBreak', 'ignitionBreak');
    const ignition = loadout.require('ignitionBreak');
    expect(ignition.stats.damage).toBeCloseTo(36, 9);
    // The slot owner (TimedBonuses.onSkillRemoved) ends the bonus on evolving: simulated here.
    loadout.setBoosted(false);
    expect(loadout.require('bash').stats.damage).toBeCloseTo(20, 9);
    expect(loadout.require('bash').stats).toBe(loadout.require('bash').plainStats);
    expect(loadout.require('ignitionBreak').stats.damage).toBeCloseTo(36, 9);
  });

  it('AC-3: Ignition Break grants the same +20 % physical bonus once boosted (24 on Bash)', () => {
    const loadout = new SkillLoadout(() => undefined);
    loadout.addSkill('bash');
    loadout.addSkill('magnumBreak');
    loadout.replaceSkill('magnumBreak', 'ignitionBreak');
    loadout.setBoosted(true);
    expect(loadout.require('bash').stats.damage).toBeCloseTo(24, 9);
  });
});

describe('AC-1 / AC-5: the ready rule with the real Knight recipes after a union or an evolved Counter Attack', () => {
  const recipes = CHARACTERS.knight.evolutions;
  const maxLevelOf = (): number => 5;

  it('AC-1: Frenzy retires Provoke and Endure: a recipe with either as base is never ready afterwards', () => {
    const tracker = new EvolutionTracker(recipes);
    const frenzy = recipes.find((recipe) => recipe.evolvesInto === 'frenzy')!;
    tracker.take(frenzy);
    expect([...tracker.retired()].sort()).toEqual(['endure', 'provoke']);
    const hypothetical: EvolutionRecipe[] = [
      { base: 'provoke', partner: 'magnumBreak', evolvesInto: 'evoA', union: false },
      { base: 'endure', partner: 'magnumBreak', evolvesInto: 'evoB', union: false },
    ];
    const levels = { provoke: 0, endure: 0, magnumBreak: 5 };
    expect(readyEvolution(hypothetical, levels, maxLevelOf, [...tracker.owned()])).toBeNull();
  });

  it('AC-1: Frenzy stands behind both originals as a partner (a recipe asking for Endure as partner is ready)', () => {
    const tracker = new EvolutionTracker(recipes);
    tracker.take(recipes.find((recipe) => recipe.evolvesInto === 'frenzy')!);
    const asPartner: EvolutionRecipe = {
      base: 'magnumBreak',
      partner: 'endure',
      evolvesInto: 'evoC',
      union: false,
    };
    expect(readyEvolution([asPartner], { magnumBreak: 5 }, maxLevelOf, [...tracker.owned()])).toBe(
      asPartner,
    );
  });

  it('AC-5: Death Bound still counts as Counter Attack: with Magnum Break Lv 5 the Ignition Break recipe is ready', () => {
    const tracker = new EvolutionTracker(recipes);
    tracker.take(recipes.find((recipe) => recipe.evolvesInto === 'deathBound')!);
    const levels = { magnumBreak: 5, counterAttack: 0, hpRecovery: 5 };
    const ready = tracker.ready(levels, maxLevelOf);
    expect(ready?.evolvesInto).toBe('ignitionBreak');
  });

  it('AC-5: without Death Bound and Counter Attack below Lv 5 the Ignition Break recipe is not ready', () => {
    const tracker = new EvolutionTracker(recipes);
    expect(tracker.ready({ magnumBreak: 5, counterAttack: 4 }, maxLevelOf)).toBeNull();
  });

  it('AC-1: with both Counter Attack and Hp Recovery at Lv 5 and Magnum Break at Lv 5, Ignition Break comes first (data order)', () => {
    const tracker = new EvolutionTracker(recipes);
    const levels = { magnumBreak: 5, counterAttack: 5, hpRecovery: 5 };
    expect(tracker.ready(levels, maxLevelOf)?.evolvesInto).toBe('ignitionBreak');
  });

  it('AC-1: taking Ignition Break retires Magnum Break only; Death Bound is still ready (Counter Attack stays a base)', () => {
    const tracker = new EvolutionTracker(recipes);
    tracker.take(recipes.find((recipe) => recipe.evolvesInto === 'ignitionBreak')!);
    const levels = { magnumBreak: 0, counterAttack: 5, hpRecovery: 5 };
    expect(tracker.ready(levels, maxLevelOf)?.evolvesInto).toBe('deathBound');
  });

  it('AC-1: the owned evolution of a union lists both originals', () => {
    const tracker = new EvolutionTracker(recipes);
    tracker.take(recipes.find((recipe) => recipe.evolvesInto === 'frenzy')!);
    const owned: readonly OwnedEvolution[] = tracker.owned();
    expect(owned[0]).toEqual({ id: 'frenzy', originals: ['provoke', 'endure'] });
  });
});
