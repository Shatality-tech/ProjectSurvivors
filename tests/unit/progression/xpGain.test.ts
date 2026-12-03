import { describe, expect, it } from 'vitest';
import { XpGain } from '../../../src/progression/rules/xpGain';

// Slice 43 AC-3 (INT): each gem's XP x (1 + 0.02 x points); the fraction carries to the next gem
// and XP stays an integer (amendment 5: integer maths).

describe('AC-3: XpGain', () => {
  it('AC-3: no bonus passes amounts through unchanged', () => {
    const gain = new XpGain();
    for (const amount of [1, 5, 10, 123]) expect(gain.apply(amount)).toBe(amount);
  });

  it('AC-3: a 10-XP gem at INT 2 (1 point, +2 %) gives 10 and carries 0.2', () => {
    const gain = new XpGain();
    gain.setBonus(0.02);
    expect(gain.apply(10)).toBe(10);
    // five such gems: 5 x 10.2 = 51 in total
    let total = 10;
    for (let i = 0; i < 4; i++) total += gain.apply(10);
    expect(total).toBe(51);
  });

  it('AC-3: INT 6 (5 points, +10 %): two 5-XP gems give 5 then 6, total 11', () => {
    const gain = new XpGain();
    gain.setBonus(0.1);
    expect(gain.apply(5)).toBe(5);
    expect(gain.apply(5)).toBe(6);
  });

  it('AC-3: a 10-XP gem at +10 % gives exactly 11', () => {
    const gain = new XpGain();
    gain.setBonus(0.1);
    expect(gain.apply(10)).toBe(11);
  });

  it('AC-3: results are integers for every input and the carry never loses XP over many gems', () => {
    const gain = new XpGain();
    gain.setBonus(0.12); // 6 points
    let total = 0;
    for (let i = 0; i < 100; i++) {
      const gained = gain.apply(3);
      expect(Number.isInteger(gained)).toBe(true);
      total += gained;
    }
    // 100 x 3 x 1.12 = 336 exactly
    expect(total).toBe(336);
  });

  it('AC-3: applying the per-frame sum equals applying per gem (integer maths, same total and carry)', () => {
    const amounts = [1, 3, 5, 2, 10, 7, 1, 1, 4, 9];
    for (const bonus of [0.02, 0.1, 0.12, 0.38, 1.96]) {
      const perGem = new XpGain();
      perGem.setBonus(bonus);
      let perGemTotal = 0;
      for (const amount of amounts) perGemTotal += perGem.apply(amount);

      const perFrame = new XpGain();
      perFrame.setBonus(bonus);
      const frameTotal = perFrame.apply(amounts.reduce((sum, amount) => sum + amount, 0));

      expect(frameTotal, `bonus ${bonus}`).toBe(perGemTotal);
      // the carries match too: the next gem gives the same
      expect(perFrame.apply(1)).toBe(perGem.apply(1));
    }
  });

  it('AC-3: zero XP gives zero and keeps the carry', () => {
    const gain = new XpGain();
    gain.setBonus(0.1);
    gain.apply(5); // carry 0.5
    expect(gain.apply(0)).toBe(0);
    expect(gain.apply(5)).toBe(6);
  });

  it('AC-3: reset clears the carry', () => {
    const gain = new XpGain();
    gain.setBonus(0.1);
    gain.apply(5); // carry 0.5
    gain.reset();
    expect(gain.apply(5)).toBe(5);
  });
});
