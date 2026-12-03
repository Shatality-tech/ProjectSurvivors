import { describe, expect, it } from 'vitest';
import { tauntPullDistance } from '../../../src/skills/rules/taunt';
import { skillDataProblems, type SkillShape } from '../../../src/skills/rules/skillValidation';
import { SKILLS } from '../../../src/data/skills';

// Slice 42 AC-2..AC-5 data and rules: the taunt pull (Provoke, Frenzy pulse), Bash reach and
// Brandish Spear's densest aim.

const TAUNT = { pullPx: 60, stopAtPx: 40 };
/** Player radius 14 + walker radius 14: below stopAtPx, so the stop distance stays 40. */
const WALKER_GAP = 28;
/** Player radius 14 + boss radius 40. */
const BOSS_GAP = 54;

describe('AC-3: tauntPullDistance = max(0, min(pullPx, distance - max(stopAtPx, contactGapPx)))', () => {
  it('AC-3: far enemy (140 px) is pulled the full 60', () => {
    expect(tauntPullDistance(140, TAUNT, WALKER_GAP)).toBe(60);
  });

  it('AC-3: an enemy 90 px away is pulled 50 (stops at 40 px)', () => {
    expect(tauntPullDistance(90, TAUNT, WALKER_GAP)).toBe(50);
  });

  it('AC-3: an enemy 30 px away (inside the stop distance) is not moved', () => {
    expect(tauntPullDistance(30, TAUNT, WALKER_GAP)).toBe(0);
  });

  it('AC-3: an enemy exactly at the stop distance (40 px) is not moved', () => {
    expect(tauntPullDistance(40, TAUNT, WALKER_GAP)).toBe(0);
  });

  it('AC-3: an enemy exactly pullPx beyond the stop distance (100 px) is pulled the full 60', () => {
    expect(tauntPullDistance(100, TAUNT, WALKER_GAP)).toBe(60);
  });

  it('AC-3: an enemy on the player (0 px) is never pulled and the result is never negative', () => {
    expect(tauntPullDistance(0, TAUNT, WALKER_GAP)).toBe(0);
    for (const distance of [0, 1, 10, 39.9, 40, 40.1, 55, 100, 5000]) {
      expect(tauntPullDistance(distance, TAUNT, WALKER_GAP)).toBeGreaterThanOrEqual(0);
    }
  });

  it('AC-3: the pull never leaves the enemy closer than stopAtPx', () => {
    for (const distance of [41, 60, 99, 100, 101, 300]) {
      expect(distance - tauntPullDistance(distance, TAUNT, WALKER_GAP)).toBeGreaterThanOrEqual(
        40 - 1e-9,
      );
    }
  });

  it('AC-3: other numbers: pull 20 stop 0 pulls 20 from 25 px and 10 from 10 px', () => {
    expect(tauntPullDistance(25, { pullPx: 20, stopAtPx: 0 }, 0)).toBe(20);
    expect(tauntPullDistance(10, { pullPx: 20, stopAtPx: 0 }, 0)).toBe(10);
  });

  it('AC-3: a big body (gap 54) stops at its contact gap: 70 -> 16, 54 -> 0, 140 -> 60', () => {
    expect(tauntPullDistance(70, TAUNT, BOSS_GAP)).toBe(16);
    expect(tauntPullDistance(54, TAUNT, BOSS_GAP)).toBe(0);
    expect(tauntPullDistance(140, TAUNT, BOSS_GAP)).toBe(60);
  });

  it('AC-3: inside the contact gap (50 px, gap 54) nothing is pulled and the result is never negative', () => {
    expect(tauntPullDistance(50, TAUNT, BOSS_GAP)).toBe(0);
  });

  it('AC-3: stopAtPx wins over a smaller gap and the gap wins over a smaller stopAtPx', () => {
    expect(tauntPullDistance(60, TAUNT, 10)).toBe(20);
    expect(tauntPullDistance(60, { pullPx: 60, stopAtPx: 0 }, 30)).toBe(30);
  });
});

describe('AC-3 and AC-4: taunt data', () => {
  it('AC-3: Provoke has taunt { pullPx 60, stopAtPx 40 } and no knockback', () => {
    expect((SKILLS.provoke as unknown as { taunt: unknown }).taunt).toEqual(TAUNT);
    expect(SKILLS.provoke.knockbackPx).toBe(0);
  });

  it('AC-4: the Frenzy pulse has taunt { pullPx 60, stopAtPx 40 }', () => {
    const pulse = SKILLS.frenzy.selfBuff?.pulse as unknown as { taunt: unknown; rangePx: number };
    expect(pulse.taunt).toEqual(TAUNT);
    expect(pulse.rangePx).toBe(150);
  });

  it('AC-3: only Provoke has a skill taunt; every other skill has null', () => {
    for (const def of Object.values(SKILLS)) {
      const taunt = (def as unknown as { taunt: unknown }).taunt;
      if (def.id === 'provoke') expect(taunt, def.id).not.toBeNull();
      else expect(taunt, def.id).toBeNull();
    }
  });

  it('AC-4: only the Frenzy pulse has a pulse taunt', () => {
    for (const def of Object.values(SKILLS)) {
      const pulse = def.selfBuff?.pulse as unknown as { taunt?: unknown } | null | undefined;
      if (pulse === null || pulse === undefined) continue;
      if (def.id === 'frenzy') expect(pulse.taunt, def.id).not.toBeNull();
      else expect(pulse.taunt ?? null, def.id).toBeNull();
    }
  });

  it('AC-3: the whole real skill table still validates', () => {
    expect(skillDataProblems(Object.values(SKILLS))).toEqual([]);
  });
});

describe('AC-3: skill validation of a taunt', () => {
  const provokeWith = (overrides: Record<string, unknown>): SkillShape => ({
    ...SKILLS.provoke,
    ...overrides,
  });
  const problemsOf = (def: SkillShape): string[] =>
    skillDataProblems([def]).filter((problem) => problem.startsWith(`${def.id}:`));

  it('AC-3: a sound taunt on a nova passes', () => {
    expect(problemsOf(provokeWith({ taunt: TAUNT }))).toEqual([]);
  });

  it('AC-3: a taunt on a non-nova, non-buff skill is a problem', () => {
    const bash = { ...SKILLS.bash, taunt: TAUNT } as unknown as SkillShape;
    expect(problemsOf(bash).length).toBeGreaterThan(0);
    const cone = { ...SKILLS.brandishSpear, taunt: TAUNT } as unknown as SkillShape;
    expect(problemsOf(cone).length).toBeGreaterThan(0);
  });

  it('AC-3: pullPx must be above 0', () => {
    for (const pullPx of [0, -5]) {
      expect(problemsOf(provokeWith({ taunt: { pullPx, stopAtPx: 40 } })).length).toBeGreaterThan(
        0,
      );
    }
  });

  it('AC-3: stopAtPx must be 0 or more (0 is fine, -1 is not)', () => {
    expect(problemsOf(provokeWith({ taunt: { pullPx: 60, stopAtPx: 0 } }))).toEqual([]);
    expect(problemsOf(provokeWith({ taunt: { pullPx: 60, stopAtPx: -1 } })).length).toBeGreaterThan(
      0,
    );
  });

  it('AC-3: a nova with a taunt must have knockbackPx 0', () => {
    expect(problemsOf(provokeWith({ taunt: TAUNT, knockbackPx: 20 })).length).toBeGreaterThan(0);
    expect(problemsOf(provokeWith({ taunt: TAUNT, knockbackPx: 0 }))).toEqual([]);
  });

  it('AC-4: a taunt on a buff pulse passes; a bad pulse taunt is a problem', () => {
    const withPulseTaunt = (taunt: unknown): SkillShape =>
      ({
        ...SKILLS.frenzy,
        selfBuff: { ...SKILLS.frenzy.selfBuff, pulse: { ...SKILLS.frenzy.selfBuff!.pulse, taunt } },
      }) as unknown as SkillShape;
    expect(problemsOf(withPulseTaunt(TAUNT))).toEqual([]);
    expect(problemsOf(withPulseTaunt({ pullPx: 0, stopAtPx: 40 })).length).toBeGreaterThan(0);
    expect(problemsOf(withPulseTaunt({ pullPx: 60, stopAtPx: -1 })).length).toBeGreaterThan(0);
  });
});

describe('AC-2 and AC-5: Bash reach and Brandish aim data', () => {
  it('AC-2: Bash base reach is 110 px; splash, damage and cooldown unchanged', () => {
    expect(SKILLS.bash.base.range).toBe(110);
    expect(SKILLS.bash.base.area).toBe(30);
    expect(SKILLS.bash.base.damage).toBe(20);
    expect(SKILLS.bash.base.cooldownMs).toBe(1000);
  });

  it('AC-5: Brandish Spear coneAim is densest; range 110, angle 120, damage 18 unchanged', () => {
    expect((SKILLS.brandishSpear as unknown as { coneAim: string }).coneAim).toBe('densest');
    expect(SKILLS.brandishSpear.base.range).toBe(110);
    expect(SKILLS.brandishSpear.base.area).toBe(120);
    expect(SKILLS.brandishSpear.base.damage).toBe(18);
  });
});
