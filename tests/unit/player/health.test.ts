import { describe, expect, it } from 'vitest';
import { createHealth } from '../../../src/player/rules/health';

describe('createHealth', () => {
  it('AC-5: starts at full hp and not dead', () => {
    const h = createHealth(100);
    expect(h.hp).toBe(100);
    expect(h.maxHp).toBe(100);
    expect(h.dead).toBe(false);
  });

  it('AC-5: damage(30) leaves 70', () => {
    const h = createHealth(100);
    h.damage(30);
    expect(h.hp).toBe(70);
    expect(h.dead).toBe(false);
  });

  it('AC-5: damage(80) after 30 floors at 0 and is dead', () => {
    const h = createHealth(100);
    h.damage(30);
    h.damage(80);
    expect(h.hp).toBe(0);
    expect(h.dead).toBe(true);
  });

  it('AC-5: damage of exactly the remaining hp kills (boundary)', () => {
    const h = createHealth(100);
    h.damage(100);
    expect(h.hp).toBe(0);
    expect(h.dead).toBe(true);
  });

  it('AC-5: damage(0) is a no-op', () => {
    const h = createHealth(100);
    h.damage(0);
    expect(h.hp).toBe(100);
    expect(h.dead).toBe(false);
  });

  it('AC-5: heal while dead stays 0', () => {
    const h = createHealth(100);
    h.damage(100);
    h.heal(50);
    expect(h.hp).toBe(0);
    expect(h.dead).toBe(true);
  });

  it('AC-5: damage(30) then heal(50) caps at max (100)', () => {
    const h = createHealth(100);
    h.damage(30);
    h.heal(50);
    expect(h.hp).toBe(100);
  });

  it('AC-5: heal partially restores without exceeding max', () => {
    const h = createHealth(100);
    h.damage(30);
    h.heal(10);
    expect(h.hp).toBe(80);
  });

  it('AC-5: heal(0) is a no-op', () => {
    const h = createHealth(100);
    h.damage(30);
    h.heal(0);
    expect(h.hp).toBe(70);
  });

  it('AC-5: invalid amounts throw RangeError and leave hp unchanged', () => {
    const h = createHealth(100);
    expect(() => h.damage(-5)).toThrow(RangeError);
    expect(() => h.damage(NaN)).toThrow(RangeError);
    expect(() => h.damage(Infinity)).toThrow(RangeError);
    expect(() => h.heal(-1)).toThrow(RangeError);
    expect(() => h.heal(NaN)).toThrow(RangeError);
    expect(h.hp).toBe(100);
  });

  it('AC-5: createHealth(0) throws RangeError', () => {
    expect(() => createHealth(0)).toThrow(RangeError);
  });

  it('AC-5: createHealth rejects negative, NaN and infinite max hp', () => {
    expect(() => createHealth(-10)).toThrow(RangeError);
    expect(() => createHealth(NaN)).toThrow(RangeError);
    expect(() => createHealth(Infinity)).toThrow(RangeError);
  });

  it('AC-5: instances are independent', () => {
    const a = createHealth(100);
    const b = createHealth(50);
    a.damage(10);
    expect(a.hp).toBe(90);
    expect(b.hp).toBe(50);
    expect(b.maxHp).toBe(50);
  });
});
