import { describe, expect, it } from 'vitest';
import { BANISH_HEADING, controlLabel } from '../../../src/ui/rules/levelUpControlsText';

describe('levelUpControlsText', () => {
  it('AC-3: reroll label shows key and live count', () => {
    expect(controlLabel('reroll', 3)).toBe('[R] Reroll (3)');
  });
  it('AC-3: banish label shows key and live count, also at 0', () => {
    expect(controlLabel('banish', 2)).toBe('[B] Banish (2)');
    expect(controlLabel('banish', 0)).toBe('[B] Banish (0)');
    expect(controlLabel('reroll', 0)).toBe('[R] Reroll (0)');
  });
  it('AC-3: the armed heading', () => {
    expect(BANISH_HEADING).toBe('Banish which card?');
  });
});
