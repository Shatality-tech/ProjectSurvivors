import { describe, expect, it } from 'vitest';
import { novaRingScale } from '../../../src/skills/rules/novaLook';
import { NOVA_RING_MS, NOVA_RING_START_FRACTION } from '../../../src/data/skills';

// Slice 17 AC-2: the Magnum Break ring grows linearly from 30 % to the full radius over the 250 ms
// it shows: scale = fullScale x (start + (1 - start) x clamp(elapsed / duration, 0, 1)).

describe('novaRingScale', () => {
  it('AC-2: the data says 30% start and a 250 ms ring', () => {
    expect(NOVA_RING_START_FRACTION).toBe(0.3);
    expect(NOVA_RING_MS).toBe(250);
  });

  it('AC-2: at the blast it is 0.3 of full scale, at the end it is full scale', () => {
    expect(novaRingScale(1, 0, 250, 0.3)).toBeCloseTo(0.3, 9);
    expect(novaRingScale(1, 250, 250, 0.3)).toBeCloseTo(1, 9);
  });

  it('AC-2: halfway is 0.65 of full scale (linear)', () => {
    expect(novaRingScale(1, 125, 250, 0.3)).toBeCloseTo(0.65, 9);
  });

  it('AC-2: at +117 ms about 0.63 and at +233 ms about 0.95 of full (the e2e sample points)', () => {
    expect(novaRingScale(1, 117, 250, 0.3)).toBeCloseTo(0.63, 1);
    expect(novaRingScale(1, 233, 250, 0.3)).toBeCloseTo(0.95, 1);
  });

  it('AC-2: it scales with the full scale (radius / texture radius)', () => {
    const full = 120 / 64;
    expect(novaRingScale(full, 0, 250, 0.3)).toBeCloseTo(full * 0.3, 9);
    expect(novaRingScale(full, 250, 250, 0.3)).toBeCloseTo(full, 9);
    expect(novaRingScale(full, 125, 250, 0.3)).toBeCloseTo(full * 0.65, 9);
  });

  it('AC-2: elapsed time outside 0..duration is clamped', () => {
    expect(novaRingScale(2, -50, 250, 0.3)).toBeCloseTo(0.6, 9);
    expect(novaRingScale(2, 1000, 250, 0.3)).toBeCloseTo(2, 9);
  });

  it('AC-2: it never shrinks as time passes', () => {
    let previous = 0;
    for (let elapsed = 0; elapsed <= 300; elapsed += 10) {
      const scale = novaRingScale(1.5, elapsed, 250, 0.3);
      expect(scale).toBeGreaterThanOrEqual(previous);
      previous = scale;
    }
  });

  it('AC-2: a start fraction of 0 grows from nothing, a start fraction of 1 never grows', () => {
    expect(novaRingScale(1, 0, 250, 0)).toBeCloseTo(0, 9);
    expect(novaRingScale(1, 125, 250, 0)).toBeCloseTo(0.5, 9);
    expect(novaRingScale(1, 0, 250, 1)).toBeCloseTo(1, 9);
    expect(novaRingScale(1, 125, 250, 1)).toBeCloseTo(1, 9);
  });
});
