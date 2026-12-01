import { describe, expect, it } from 'vitest';
import { describeEvolutionCard } from '../../../src/ui/rules/evolutionCard';

// Slice 19 AC-4: the text of the highlighted 4th card.

describe('describeEvolutionCard', () => {
  it('AC-4: the title is the evolution name', () => {
    const card = describeEvolutionCard(
      'Tension Relax',
      '+3 HP/s, x3 after 2 s unhurt',
      'Increase HP Recovery',
      'Sword Mastery',
    );
    expect(card.title).toBe('Tension Relax');
  });

  it('AC-4: the effect shows the effect text, then a second line "Base + Partner"', () => {
    const card = describeEvolutionCard(
      'Tension Relax',
      '+3 HP/s, x3 after 2 s unhurt',
      'Increase HP Recovery',
      'Sword Mastery',
    );
    expect(card.effect.split('\n')).toEqual([
      '+3 HP/s, x3 after 2 s unhurt',
      'Increase HP Recovery + Sword Mastery',
    ]);
  });

  it('AC-4: it uses whatever names it is given (no hard-coded Knight text)', () => {
    const card = describeEvolutionCard('Sonic Wave', 'A wave of blades', 'Bash', 'Sword Mastery');
    expect(card.title).toBe('Sonic Wave');
    expect(card.effect).toContain('A wave of blades');
    expect(card.effect).toContain('Bash + Sword Mastery');
  });
});
