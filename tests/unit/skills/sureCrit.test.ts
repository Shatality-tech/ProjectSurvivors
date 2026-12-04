import { describe, expect, it } from 'vitest';
import { skillDataProblems, type SkillShape } from '../../../src/skills/rules/skillValidation';
import { SKILLS } from '../../../src/data/skills';
import type { SkillTags } from '../../../src/skills/rules/skillTypes';

// Slice 43b amendment 2: `SkillProc.sureCrit` is data-driven: true on Counter Attack only, and
// valid only on a `contactHit` proc of a `proc` skill.

const MELEE: SkillTags = { damageType: 'physical', element: 'neutral', families: ['melee'] };

function procShape(overrides: Record<string, unknown> = {}): SkillShape {
  return {
    id: 'counter',
    tags: MELEE,
    requires: [],
    kind: 'proc',
    base: { damage: 40, range: 0, area: 0, cooldownMs: 0, count: 1, speed: 0 },
    upgrades: [{ effectStrengthAdd: 0.08 }, { effectStrengthAdd: 0.08 }],
    proc: { trigger: 'contactHit', chance: 0.08, sureCrit: true },
    ...overrides,
  } as unknown as SkillShape;
}

describe('AC-2: SkillProc.sureCrit data', () => {
  it('AC-2: Counter Attack has sureCrit true', () => {
    expect(SKILLS.counterAttack.proc?.sureCrit).toBe(true);
  });

  it('AC-2: every other proc skill has sureCrit false (Death Bound rolls its block answer)', () => {
    for (const skill of Object.values(SKILLS)) {
      if (skill.id === 'counterAttack' || skill.proc === null) continue;
      expect(skill.proc.sureCrit, skill.id).toBe(false);
    }
  });

  it('AC-2: the real skill table still has no validation problems', () => {
    expect(skillDataProblems(Object.values(SKILLS))).toEqual([]);
  });

  it('AC-2: a contactHit proc with sureCrit true or false is valid', () => {
    expect(skillDataProblems([procShape()])).toEqual([]);
    expect(
      skillDataProblems([
        procShape({ proc: { trigger: 'contactHit', chance: 0.08, sureCrit: false } }),
      ]),
    ).toEqual([]);
  });

  it('AC-2: sureCrit on a proc whose trigger is not contactHit is a problem', () => {
    const problems = skillDataProblems([
      procShape({ proc: { trigger: 'timer', chance: 0.08, sureCrit: true } }),
    ]);
    expect(problems.length).toBeGreaterThan(0);
  });

  it('AC-2: sureCrit data on a skill of another kind is a problem (proc data only on proc skills)', () => {
    const problems = skillDataProblems([
      procShape({
        kind: 'strike',
        base: { damage: 10, range: 70, area: 30, cooldownMs: 1000, count: 1, speed: 0 },
      }),
    ]);
    expect(problems.length).toBeGreaterThan(0);
  });
});
