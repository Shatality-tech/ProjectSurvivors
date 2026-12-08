import { describe, expect, it } from 'vitest';
import { pickupTimersText, secondsLeft } from '../../../src/ui/rules/hudText';

// Slice 15c AC-6: the HUD timer line `Awakening 7s · Manual 24s`.

describe('AC-6: secondsLeft (rounded up)', () => {
  it('AC-6: whole seconds stay, a fraction rounds up, 0 stays 0', () => {
    expect(secondsLeft(10000)).toBe(10);
    expect(secondsLeft(9999)).toBe(10);
    expect(secondsLeft(6001)).toBe(7);
    expect(secondsLeft(1)).toBe(1);
    expect(secondsLeft(0)).toBe(0);
  });

  it('AC-6: negative ms never show below 0', () => {
    expect(secondsLeft(-50)).toBe(0);
  });
});

describe('AC-6: pickupTimersText', () => {
  it('AC-6: both active reads "Awakening 7s · Manual 24s"', () => {
    expect(pickupTimersText(7, 24)).toBe('Awakening 7s · Manual 24s');
  });

  it('AC-6: only one active shows only its part', () => {
    expect(pickupTimersText(7, 0)).toBe('Awakening 7s');
    expect(pickupTimersText(0, 24)).toBe('Manual 24s');
  });

  it('AC-6: none active is the empty string (the line is hidden)', () => {
    expect(pickupTimersText(0, 0)).toBe('');
  });

  it('AC-6: full lengths read 10s and 30s', () => {
    expect(pickupTimersText(10, 30)).toBe('Awakening 10s · Manual 30s');
  });
});
