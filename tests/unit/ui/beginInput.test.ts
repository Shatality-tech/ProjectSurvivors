import { describe, expect, it } from 'vitest';
import { startsBegin } from '../../../src/ui/rules/beginInput';

describe('AC-6: click-to-begin key filter', () => {
  it.each([
    ['M', 77],
    ['Escape', 27],
    ['Shift', 16],
    ['Control', 17],
    ['Alt', 18],
    ['Meta (left)', 91],
    ['Meta (right)', 92],
    ['Meta (context)', 93],
  ])('AC-6: %s does not start the run', (_name, keyCode) => {
    expect(startsBegin(keyCode)).toBe(false);
  });

  it.each([
    ['Enter', 13],
    ['Space', 32],
    ['A', 65],
    ['digit 1', 49],
    ['ArrowUp', 38],
  ])('AC-6: %s starts the run', (_name, keyCode) => {
    expect(startsBegin(keyCode)).toBe(true);
  });
});
