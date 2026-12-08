import { describe, expect, it } from 'vitest';
import { FUSION_TUNING } from '../../../src/data/enemies';

// Slice 15d: design-numbers section 4 (fusion rule).
describe('FUSION_TUNING', () => {
  it('AC-2: is { maxFuses: 4, scalePerFuse: 0.08, hpPerFuse: 0.5 }', () => {
    expect(FUSION_TUNING).toEqual({ maxFuses: 4, scalePerFuse: 0.08, hpPerFuse: 0.5 });
  });
});
