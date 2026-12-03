import { describe, expect, it } from 'vitest';
import { describeLevelStep } from '../../../src/skills/rules/skillEffects';
import { SKILLS } from '../../../src/data/skills';

// Slice 17 AC-1: card texts come from one pure function, so they are unit-tested here.

const textsOf = (id: keyof typeof SKILLS): string[] => {
  const def = SKILLS[id];
  return Array.from({ length: def.upgrades.length + 1 }, (_unused, index) =>
    describeLevelStep(def, index + 1),
  );
};

describe('describeLevelStep: Provoke', () => {
  it('AC-1: the new card reads "Every 6 s, marks and pulls enemies within 150 px: +15% damage taken, vulnerable 3 s"', () => {
    expect(describeLevelStep(SKILLS.provoke, 1)).toBe(
      'Every 6 s, marks and pulls enemies within 150 px: +15% damage taken, vulnerable 3 s',
    );
  });

  it('AC-1: L2 adds radius, L3 "+5% vulnerable", L4 "+1 s duration", L5 radius plus vulnerable', () => {
    const texts = textsOf('provoke');
    expect(texts[1]).toBe('+30 px radius');
    expect(texts[2]).toBe('+5% vulnerable');
    expect(texts[3]).toBe('+1 s duration');
    expect(texts[4]).toBe('+30 px radius, +5% vulnerable');
  });
});

describe('describeLevelStep: Magnum Break', () => {
  it('AC-1: L5 reads "+15 px radius, +6 damage, burn 3 s"', () => {
    expect(describeLevelStep(SKILLS.magnumBreak, 5)).toBe('+15 px radius, +6 damage, burn 3 s');
  });

  it('AC-1: L2 to L4 have no status part (the burn starts at L5)', () => {
    const texts = textsOf('magnumBreak');
    expect(texts[1]).toBe('+15 px radius');
    expect(texts[2]).toBe('+6 damage');
    expect(texts[3]).toBe('-20% cooldown');
  });
});

describe('describeLevelStep: Endure', () => {
  it('AC-1: L1 is the card description', () => {
    expect(describeLevelStep(SKILLS.endure, 1)).toBe(SKILLS.endure.description);
  });

  it('AC-1: L2 "+1 s duration", L3 "-20% cooldown", L4 "+1 s duration", L5 "+200 ms invulnerability"', () => {
    const texts = textsOf('endure');
    expect(texts[1]).toBe('+1 s duration');
    expect(texts[2]).toBe('-20% cooldown');
    expect(texts[3]).toBe('+1 s duration');
    expect(texts[4]).toBe('+200 ms invulnerability');
  });
});

describe('describeLevelStep: unchanged skills', () => {
  it('AC-1: Bash keeps its step texts and gains its Fatal Blow text at L5 only', () => {
    const texts = textsOf('bash');
    expect(texts[0]).toBe(SKILLS.bash.description);
    expect(texts[1]).toBe('+6 damage');
    expect(texts[2]).toBe('-20% cooldown');
    expect(texts[3]).toBe('+15 px splash');
    expect(texts[4]).toBe('+8 damage, 25% stun 1 s');
  });

  it('AC-1: Fire Bolt and Sight read as their upgrade steps', () => {
    expect(textsOf('fireBolt').slice(1)).toEqual([
      '+1 fire bolt',
      '+5 damage',
      '-20% cooldown',
      '+1 fire bolt, +1 pierce',
    ]);
    expect(textsOf('sight').slice(1)).toEqual([
      '+1 blade',
      '+4 damage',
      '+1 blade',
      '+20 px radius, +25% turn speed',
    ]);
  });

  it('AC-1: every skill has non-empty text at every level', () => {
    for (const def of Object.values(SKILLS)) {
      for (let level = 1; level <= def.upgrades.length + 1; level++) {
        expect(describeLevelStep(def, level).length, `${def.id} L${level}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('describeLevelStep: shape rules on small fixtures', () => {
  const labels = { count: 'hit', range: 'reach', speed: 'speed', area: 'area' };

  it('AC-1: level 1 is the description alone when the status starts later', () => {
    const def = {
      description: 'Hits hard',
      upgrades: [{ damageAdd: 5 }],
      labels,
      statusOnHit: {
        status: 'stun',
        chancePercent: 50,
        durationMs: 1000,
        strength: 0,
        fromLevel: 2,
      },
      selfBuff: null,
    };
    expect(describeLevelStep(def, 1)).toBe('Hits hard');
    expect(describeLevelStep(def, 2)).toBe('+5 damage, 50% stun 1 s');
  });

  it('AC-1: level 1 appends the status text when the status starts at level 1', () => {
    const def = {
      description: 'Marks enemies',
      upgrades: [],
      labels,
      statusOnHit: {
        status: 'vulnerable',
        chancePercent: 100,
        durationMs: 2500,
        strength: 0.1,
        fromLevel: 1,
      },
      selfBuff: null,
    };
    expect(describeLevelStep(def, 1)).toBe('Marks enemies, vulnerable 2.5 s');
  });

  it('AC-1: parts are joined with ", " and empty parts leave no stray separators', () => {
    const def = {
      description: 'x',
      upgrades: [{}, { cooldownPercent: -10 }],
      labels,
      statusOnHit: null,
      selfBuff: null,
    };
    expect(describeLevelStep(def, 3)).toBe('-10% cooldown');
    expect(describeLevelStep(def, 3)).not.toMatch(/^,|,$|, ,/);
  });
});

describe('Regression (slice 17 review): self buff text at level 1', () => {
  it('AC-1: describeLevelStep(def, 1) includes the invulnerability text when invulnerabilityFromLevel is 1', () => {
    const def = {
      description: 'Guards you',
      upgrades: [],
      labels: { count: 'hit', range: 'reach', speed: 'speed', area: 'area' },
      statusOnHit: null,
      selfBuff: {
        durationMs: 2000,
        contactDamageCut: 0.5,
        invulnerabilityAddMs: 200,
        invulnerabilityFromLevel: 1,
      },
    };
    const text = describeLevelStep(def, 1);
    expect(text.startsWith('Guards you')).toBe(true);
    expect(text).toContain('+200 ms invulnerability');
  });
});
