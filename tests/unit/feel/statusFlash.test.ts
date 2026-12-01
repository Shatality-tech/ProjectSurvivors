import { describe, expect, it } from 'vitest';
import { statusFlashAllowed } from '../../../src/feel/rules/feel';

// Slice 17b AC-3: a status flash never replaces a damage flash.

describe('AC-3: statusFlashAllowed(damageFlashActive)', () => {
  it('AC-3: a status flash may start when no damage flash is active', () => {
    expect(statusFlashAllowed(false)).toBe(true);
  });

  it('AC-3: a status flash may not start while a damage flash is active', () => {
    expect(statusFlashAllowed(true)).toBe(false);
  });
});
