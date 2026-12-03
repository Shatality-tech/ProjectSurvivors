import { describe, expect, it } from 'vitest';
import { thrustsDue } from '../../../src/skills/rules/line';
import { skillDataProblems, type SkillShape } from '../../../src/skills/rules/skillValidation';
import { LINE_THRUST_GAP_MS, MAX_LINE_TARGETS, MAX_LINE_THRUSTS } from '../../../src/data/skills';

// Slice 42b AC-5 (thrust schedule rule) and AC-4 (validation of lineTargets and the caps).
// Thrust n (0-based) lands on the first frame where now >= castMs + n * gapMs; the first lands on the cast frame.

describe('AC-5: thrustsDue(castMs, gapMs, thrustCount, thrustsDone, nowMs)', () => {
  const GAP = 60;
  const CAST = 1000;

  it('AC-5: on the cast frame the first thrust is due (1), and only that one', () => {
    expect(thrustsDue(CAST, GAP, 3, 0, CAST)).toBe(1);
  });

  it('AC-5: right after the first thrust nothing is due until 60 ms have passed', () => {
    expect(thrustsDue(CAST, GAP, 3, 1, CAST)).toBe(0);
    expect(thrustsDue(CAST, GAP, 3, 1, CAST + 59)).toBe(0);
  });

  it('AC-5: the second thrust is due at exactly cast + 60 (inclusive) and the third at cast + 120', () => {
    expect(thrustsDue(CAST, GAP, 3, 1, CAST + 60)).toBe(1);
    expect(thrustsDue(CAST, GAP, 3, 2, CAST + 119)).toBe(0);
    expect(thrustsDue(CAST, GAP, 3, 2, CAST + 120)).toBe(1);
  });

  it('AC-5: nothing is due once every thrust is done, however late', () => {
    expect(thrustsDue(CAST, GAP, 3, 3, CAST + 120)).toBe(0);
    expect(thrustsDue(CAST, GAP, 3, 3, CAST + 10000)).toBe(0);
  });

  it('AC-5: a long frame returns every thrust that came due (2 after a 130 ms gap), never more than remain', () => {
    expect(thrustsDue(CAST, GAP, 3, 1, CAST + 130)).toBe(2);
    expect(thrustsDue(CAST, GAP, 3, 1, CAST + 5000)).toBe(2);
    expect(thrustsDue(CAST, GAP, 4, 0, CAST + 5000)).toBe(4);
  });

  it('AC-5: before the cast time nothing is due', () => {
    expect(thrustsDue(CAST, GAP, 3, 0, CAST - 1)).toBe(0);
  });

  it('AC-5: one thrust (Sonic Wave) is due on the cast frame and then never again', () => {
    expect(thrustsDue(CAST, GAP, 1, 0, CAST)).toBe(1);
    expect(thrustsDue(CAST, GAP, 1, 1, CAST + 1000)).toBe(0);
  });

  it('AC-5: Pierce L5 has four thrusts: the fourth lands at cast + 180', () => {
    expect(thrustsDue(CAST, GAP, 4, 3, CAST + 179)).toBe(0);
    expect(thrustsDue(CAST, GAP, 4, 3, CAST + 180)).toBe(1);
  });

  it('AC-5: the gap constant is 60 ms and the caps are 4 thrusts and 2 lines', () => {
    expect(LINE_THRUST_GAP_MS).toBe(60);
    expect(MAX_LINE_THRUSTS).toBe(4);
    expect(MAX_LINE_TARGETS).toBe(2);
  });

  it('AC-5: a full sequence over 17 ms frames lands each thrust exactly once, 3 in total', () => {
    let done = 0;
    const landedAt: number[] = [];
    for (let now = CAST; now <= CAST + 400; now += 17) {
      const due = thrustsDue(CAST, GAP, 3, done, now);
      for (let i = 0; i < due; i++) landedAt.push(now);
      done += due;
    }
    expect(done).toBe(3);
    expect(landedAt[0]).toBe(CAST);
    // 60 ms on a 17 ms grid: the first frame >= 60 is 68 (4 frames); 120 -> 136 (8 frames).
    expect(landedAt[1]).toBe(CAST + 68);
    expect(landedAt[2]).toBe(CAST + 136);
  });
});

describe('AC-4: skillDataProblems for lineTargets and the line caps', () => {
  const TAGS = { damageType: 'physical', element: 'neutral', families: ['spear'] } as const;

  /**
   * A sound line skill; overrides break one rule at a time. Cast because `lineTargets` is a new
   * field of the shape (slice 42b). ASSUMPTION: the caps come in as a second argument
   * `{ maxLineTargets, maxLineThrusts }`, like other kind limits (spec: "pass the limits in").
   */
  function skill(overrides: Record<string, unknown> = {}): SkillShape {
    return {
      id: 'testSkill',
      tags: TAGS,
      requires: [],
      kind: 'line',
      base: { damage: 7, area: 30, range: 160, count: 3 },
      upgrades: [],
      statusOnHit: null,
      selfBuff: null,
      knockbackPx: 0,
      timedBonus: null,
      hitsBySize: null,
      lineTargets: 1,
      ...overrides,
    } as unknown as SkillShape;
  }
  const limits = { maxLineTargets: MAX_LINE_TARGETS, maxLineThrusts: MAX_LINE_THRUSTS };
  const problems = (shapes: SkillShape[]): string[] =>
    (skillDataProblems as unknown as (s: SkillShape[], l: unknown) => string[])(shapes, limits);

  it('AC-4: a sound line (1 line, 3 thrusts) has no problems', () => {
    expect(problems([skill()])).toEqual([]);
  });

  it('AC-4: two lines are allowed (Phantom Thrust)', () => {
    expect(problems([skill({ lineTargets: 2 })])).toEqual([]);
  });

  it('AC-4: a line with lineTargets null is a problem naming the skill', () => {
    const found = problems([skill({ lineTargets: null })]);
    expect(found.length).toBeGreaterThan(0);
    expect(found.join('\n')).toContain('testSkill');
  });

  it('AC-4: lineTargets 0, 3 (above the cap) or 1.5 is a problem on a line', () => {
    for (const bad of [0, -1, 3, 1.5]) {
      expect(problems([skill({ lineTargets: bad })]).length, `lineTargets ${bad}`).toBeGreaterThan(
        0,
      );
    }
  });

  it('AC-4: a non-line skill with a lineTargets number is a problem; null is fine', () => {
    const strike = {
      kind: 'strike',
      base: { damage: 8, area: 40, range: 90 },
      knockbackPx: 0,
    };
    expect(problems([skill({ ...strike, lineTargets: 1 })]).length).toBeGreaterThan(0);
    expect(problems([skill({ ...strike, lineTargets: null })])).toEqual([]);
  });

  it('AC-4: a line base count of 0, 5 (above MAX_LINE_THRUSTS) or 1.5 is a problem; 1 and 4 are fine', () => {
    for (const bad of [0, 5, 1.5]) {
      const base = { damage: 7, area: 30, range: 160, count: bad };
      expect(problems([skill({ base })]).length, `count ${bad}`).toBeGreaterThan(0);
    }
    for (const good of [1, 4]) {
      const base = { damage: 7, area: 30, range: 160, count: good };
      expect(problems([skill({ base })]), `count ${good}`).toEqual([]);
    }
  });
});
