import { describe, expect, it } from 'vitest';
import { SKILLS } from '../../../src/data/skills';
import { SkillLoadout } from '../../../src/skills/SkillLoadout';
import { effectAtLevel, describeLevelStep } from '../../../src/skills/rules/skillEffects';
import { rollsBlock } from '../../../src/skills/rules/proc';
import { skillDataProblems, type SkillShape } from '../../../src/skills/rules/skillValidation';
import type { SkillTags } from '../../../src/skills/rules/skillTypes';
import { createRng, deriveSeed, gameRng, setGameSeed } from '../../../src/shared/rng';

// Slice 19c AC-4 (Counter Attack, kind `proc`): the roll rule, the chance per level, the procs
// stream, and the three places that must learn about `proc` (validation, loadout, card text).

const MELEE: SkillTags = { damageType: 'physical', element: 'neutral', families: ['melee'] };

describe('AC-4: rollsBlock (roll < chance)', () => {
  it('AC-4: a roll under the chance blocks, a roll at or over it does not', () => {
    expect(rollsBlock(0.08, 0.0799)).toBe(true);
    expect(rollsBlock(0.08, 0.08)).toBe(false);
    expect(rollsBlock(0.08, 0.5)).toBe(false);
  });

  it('AC-4: a roll of 0 always blocks while the chance is positive', () => {
    expect(rollsBlock(0.08, 0)).toBe(true);
    expect(rollsBlock(0.000001, 0)).toBe(true);
  });

  it('AC-4: a chance of 0 never blocks and a chance of 1 always blocks (rolls are in [0, 1))', () => {
    expect(rollsBlock(0, 0)).toBe(false);
    expect(rollsBlock(1, 0.999999)).toBe(true);
  });

  it('AC-4: with a fake RNG sequence the blocks are exactly the rolls under 0.40 (L5)', () => {
    const rolls = [0.39, 0.4, 0.0, 0.41, 0.99, 0.2];
    expect(rolls.map((roll) => rollsBlock(0.4, roll))).toEqual([
      true,
      false,
      true,
      false,
      false,
      true,
    ]);
  });
});

describe('AC-4: Counter Attack data', () => {
  const def = SKILLS.counterAttack;

  it('AC-4: kind proc, melee physical neutral, 40 damage, no cooldown, trigger contactHit, 8 percent', () => {
    expect(def.kind).toBe('proc');
    expect(def.tags).toEqual(MELEE);
    expect(def.base.damage).toBe(40);
    expect(def.base.cooldownMs).toBe(0);
    expect(def.proc).toEqual({
      trigger: 'contactHit',
      chance: 0.08,
      sureCrit: true,
    });
  });

  it('AC-4: the chance per level is 8 / 16 / 24 / 32 / 40 percent (L5: 40 %) through the effect strength', () => {
    const chances = [1, 2, 3, 4, 5].map(
      (level) =>
        effectAtLevel({ durationMs: 0, strength: def.proc!.chance }, def.upgrades, level).strength,
    );
    expect(chances[0]).toBeCloseTo(0.08, 9);
    expect(chances[1]).toBeCloseTo(0.16, 9);
    expect(chances[2]).toBeCloseTo(0.24, 9);
    expect(chances[3]).toBeCloseTo(0.32, 9);
    expect(chances[4]).toBeCloseTo(0.4, 9);
  });

  it('AC-4: every upgrade only adds chance (effectStrengthAdd 0.08, four times)', () => {
    expect(def.upgrades).toHaveLength(4);
    for (const upgrade of def.upgrades) expect(upgrade).toEqual({ effectStrengthAdd: 0.08 });
  });

  it('AC-4: no other skill has a proc, and only Counter Attack has the proc kind (Death Bound, its evolution, is the one allowed exception since slice 19e)', () => {
    for (const other of Object.values(SKILLS)) {
      if (other.id === 'counterAttack' || other.id === 'deathBound') continue;
      expect(other.proc, other.id).toBeNull();
      expect(other.kind, other.id).not.toBe('proc');
    }
  });
});

describe('AC-4: card text says "+8% chance" (describeLevelStep passes the "chance" label for a proc skill)', () => {
  it('AC-4: L2 to L5 read "+8% chance"', () => {
    for (const level of [2, 3, 4, 5]) {
      expect(describeLevelStep(SKILLS.counterAttack, level)).toBe('+8% chance');
    }
  });

  it('AC-4: L1 is the card description', () => {
    expect(describeLevelStep(SKILLS.counterAttack, 1)).toBe(SKILLS.counterAttack.description);
  });

  it('AC-4: a skill without a proc keeps its text (Provoke "+5% vulnerable" is not renamed)', () => {
    expect(describeLevelStep(SKILLS.provoke, 3)).toBe('+5% vulnerable');
  });
});

describe('AC-4: SkillLoadout resolves the proc chance like an effect', () => {
  function loadoutWithCounter(): SkillLoadout {
    const loadout = new SkillLoadout(() => undefined);
    loadout.addSkill('counterAttack');
    return loadout;
  }

  it('AC-4: at L1 the owned skill carries chance 0.08 as its effect strength', () => {
    expect(loadoutWithCounter().require('counterAttack').effect.strength).toBeCloseTo(0.08, 9);
  });

  it('AC-4: setLevel moves the chance: 0.16 at L2, 0.40 at L5', () => {
    const loadout = loadoutWithCounter();
    loadout.setLevel('counterAttack', 2);
    expect(loadout.require('counterAttack').effect.strength).toBeCloseTo(0.16, 9);
    loadout.setLevel('counterAttack', 5);
    expect(loadout.require('counterAttack').effect.strength).toBeCloseTo(0.4, 9);
  });

  it('AC-4: Sword Mastery L5 (+40 % melee) makes the counter hit 56 (40 x 1.4), as for any melee skill', () => {
    const loadout = loadoutWithCounter();
    loadout.setModifiers([{ stat: 'damage', filter: { family: 'melee' }, add: 0, bonus: 0.4 }]);
    expect(loadout.require('counterAttack').stats.damage).toBeCloseTo(56, 9);
  });

  it('AC-4: Two-Hand Quicken does not break a cooldown of 0 (a proc has no cooldown to cut)', () => {
    const loadout = loadoutWithCounter();
    loadout.setModifiers([
      { stat: 'cooldownMs', filter: { family: 'melee' }, add: 0, bonus: -0.25 },
    ]);
    expect(loadout.require('counterAttack').stats.cooldownMs).toBe(0);
  });
});

describe('AC-4: skillDataProblems for a proc skill', () => {
  function procShape(overrides: Record<string, unknown> = {}): SkillShape {
    return {
      id: 'counter',
      tags: MELEE,
      requires: [],
      kind: 'proc',
      base: { damage: 40, range: 0, area: 0, cooldownMs: 0, count: 1, speed: 0 },
      upgrades: [{ effectStrengthAdd: 0.08 }, { effectStrengthAdd: 0.08 }],
      proc: { trigger: 'contactHit', chance: 0.08 },
      ...overrides,
    } as unknown as SkillShape;
  }

  it('AC-4: a sound proc skill has no problems, and effect upgrades are accepted on it (no statusOnHit or selfBuff needed)', () => {
    expect(skillDataProblems([procShape()])).toEqual([]);
  });

  it('AC-4: effect upgrades are still rejected on a skill with no status, buff or proc', () => {
    const problems = skillDataProblems([
      procShape({
        kind: 'strike',
        proc: null,
        base: { damage: 10, range: 70, area: 30, cooldownMs: 1000, count: 1, speed: 0 },
      }),
    ]);
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.join(' ')).toMatch(/effect upgrades/);
  });

  it('AC-4: a proc skill without proc data fails', () => {
    expect(skillDataProblems([procShape({ proc: null })]).length).toBeGreaterThan(0);
  });

  it('AC-4: a chance of 0 or below fails; a chance over 1 at max level fails (0.9 + 2 x 0.08)', () => {
    expect(
      skillDataProblems([procShape({ proc: { trigger: 'contactHit', chance: 0 }, upgrades: [] })])
        .length,
    ).toBeGreaterThan(0);
    expect(
      skillDataProblems([procShape({ proc: { trigger: 'contactHit', chance: 0.9 } })]).length,
    ).toBeGreaterThan(0);
  });

  it('AC-4: a chance of exactly 1 at max level passes (the interval is (0, 1])', () => {
    const shape = procShape({
      proc: { trigger: 'contactHit', chance: 0.5 },
      upgrades: [{ effectStrengthAdd: 0.25 }, { effectStrengthAdd: 0.25 }],
    });
    expect(skillDataProblems([shape])).toEqual([]);
  });

  it('AC-4: damage 0 fails for a proc skill', () => {
    const problems = skillDataProblems([
      procShape({ base: { damage: 0, range: 0, area: 0, cooldownMs: 0, count: 1, speed: 0 } }),
    ]);
    expect(problems.length).toBeGreaterThan(0);
  });

  it('AC-4: proc data on a skill of another kind fails', () => {
    const problems = skillDataProblems([
      procShape({
        kind: 'strike',
        base: { damage: 10, range: 70, area: 30, cooldownMs: 1000, count: 1, speed: 0 },
      }),
    ]);
    expect(problems.length).toBeGreaterThan(0);
  });

  it('AC-4: a cooldown of 0 is allowed only for a proc skill', () => {
    const problems = skillDataProblems([
      procShape({
        kind: 'strike',
        proc: null,
        upgrades: [],
        base: { damage: 10, range: 70, area: 30, cooldownMs: 0, count: 1, speed: 0 },
      }),
    ]);
    expect(problems.length).toBeGreaterThan(0);
  });

  it('AC-4: the real skill table has no problems', () => {
    expect(skillDataProblems(Object.values(SKILLS))).toEqual([]);
  });
});

describe('AC-4: the procs rng stream (index 3, so Counter Attack never shifts Fatal Blow)', () => {
  const draw = (rng: { next(): number }, count: number): number[] =>
    Array.from({ length: count }, () => rng.next());

  it('AC-4: procs is the fourth stream: its seed is deriveSeed(seed, 3)', () => {
    setGameSeed(7);
    expect(gameRng('procs').seed).toBe(deriveSeed(7, 3));
    setGameSeed(1);
  });

  it('AC-4: procs differs from the other three streams', () => {
    setGameSeed(7);
    const seeds = new Set([
      gameRng('spawns').seed,
      gameRng('upgrades').seed,
      gameRng('combat').seed,
      gameRng('procs').seed,
    ]);
    expect(seeds.size).toBe(4);
    setGameSeed(1);
  });

  it('AC-4: drawing from procs does not change the next values of spawns, upgrades or combat', () => {
    setGameSeed(9);
    const spawns = draw(gameRng('spawns'), 10);
    const upgrades = draw(gameRng('upgrades'), 10);
    const combat = draw(gameRng('combat'), 10);
    setGameSeed(9);
    draw(gameRng('procs'), 50);
    expect(draw(gameRng('spawns'), 10)).toEqual(spawns);
    expect(draw(gameRng('upgrades'), 10)).toEqual(upgrades);
    expect(draw(gameRng('combat'), 10)).toEqual(combat);
    setGameSeed(1);
  });

  it('AC-4: the procs sequence is the plain seeded sequence of its derived seed', () => {
    setGameSeed(5);
    const fromGame = draw(gameRng('procs'), 20);
    expect(fromGame).toEqual(draw(createRng(deriveSeed(5, 3)), 20));
    setGameSeed(1);
  });
});
