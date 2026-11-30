import { describe, expect, it } from 'vitest';
import { OUTCOME_TITLES, RESTART_HINT } from '../../../src/ui/rules/endScreenText';

describe('AC-3: end screen text', () => {
  it('AC-3: the restart hint mentions Enter, Space and click', () => {
    expect(RESTART_HINT).toContain('Enter');
    expect(RESTART_HINT).toContain('Space');
    expect(RESTART_HINT).toContain('click');
  });

  it('AC-3: the restart hint reads exactly "Press Enter, Space or click to restart"', () => {
    expect(RESTART_HINT).toBe('Press Enter, Space or click to restart');
  });

  it("AC-3: outcome titles are Victory / Time's up / Game Over", () => {
    expect(OUTCOME_TITLES.won).toBe('Victory');
    expect(OUTCOME_TITLES.timeUp).toBe("Time's up");
    expect(OUTCOME_TITLES.died).toBe('Game Over');
  });

  it('AC-3: outcome titles cover exactly the three outcomes', () => {
    expect(Object.keys(OUTCOME_TITLES).sort()).toEqual(['died', 'timeUp', 'won']);
  });
});
