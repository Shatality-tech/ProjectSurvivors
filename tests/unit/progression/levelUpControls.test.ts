import { describe, expect, it } from 'vitest';
import { LevelUpControls } from '../../../src/progression/rules/levelUpControls';
import { HEAL_ID } from '../../../src/progression/rules/upgradePicks';
import { LEVEL_UP_CONTROLS } from '../../../src/data/upgrades';

describe('LevelUpControls', () => {
  it('AC-1: data: a run starts with 3 rerolls and 2 banishes', () => {
    expect(LEVEL_UP_CONTROLS).toEqual({ rerolls: 3, banishes: 2 });
  });

  it('AC-1: counts start from the given values and nothing is banished', () => {
    const controls = new LevelUpControls({ rerolls: 3, banishes: 2 });
    expect(controls.rerollsLeft).toBe(3);
    expect(controls.banishesLeft).toBe(2);
    expect(controls.banished.size).toBe(0);
  });

  it('AC-1: spendReroll counts down to 0, then returns false and changes nothing', () => {
    const controls = new LevelUpControls({ rerolls: 3, banishes: 2 });
    expect(controls.spendReroll()).toBe(true);
    expect(controls.rerollsLeft).toBe(2);
    expect(controls.spendReroll()).toBe(true);
    expect(controls.spendReroll()).toBe(true);
    expect(controls.rerollsLeft).toBe(0);
    expect(controls.spendReroll()).toBe(false);
    expect(controls.rerollsLeft).toBe(0);
    expect(controls.banishesLeft).toBe(2);
  });

  it('AC-2: banish adds the id to the set and decrements only the banish count', () => {
    const controls = new LevelUpControls({ rerolls: 3, banishes: 2 });
    expect(controls.banish('bash')).toBe(true);
    expect(controls.banished.has('bash')).toBe(true);
    expect(controls.banishesLeft).toBe(1);
    expect(controls.rerollsLeft).toBe(3);
  });

  it('AC-2: banished keeps insertion order', () => {
    const controls = new LevelUpControls({ rerolls: 3, banishes: 2 });
    controls.banish('zeta');
    controls.banish('alpha');
    expect([...controls.banished]).toEqual(['zeta', 'alpha']);
  });

  it('AC-2: banishing the Heal card is refused and spends nothing', () => {
    const controls = new LevelUpControls({ rerolls: 3, banishes: 2 });
    expect(controls.banish(HEAL_ID)).toBe(false);
    expect(controls.banishesLeft).toBe(2);
    expect(controls.banished.size).toBe(0);
  });

  it('AC-2: banishing an already banished id is refused and spends nothing', () => {
    const controls = new LevelUpControls({ rerolls: 3, banishes: 2 });
    controls.banish('bash');
    expect(controls.banish('bash')).toBe(false);
    expect(controls.banishesLeft).toBe(1);
    expect([...controls.banished]).toEqual(['bash']);
  });

  it('AC-2: with 0 banishes left banish returns false and the set is unchanged', () => {
    const controls = new LevelUpControls({ rerolls: 3, banishes: 2 });
    controls.banish('a');
    controls.banish('b');
    expect(controls.banishesLeft).toBe(0);
    expect(controls.banish('c')).toBe(false);
    expect([...controls.banished]).toEqual(['a', 'b']);
    expect(controls.banishesLeft).toBe(0);
  });

  it('AC-1: zero starting counts: everything is a no-op', () => {
    const controls = new LevelUpControls({ rerolls: 0, banishes: 0 });
    expect(controls.spendReroll()).toBe(false);
    expect(controls.banish('a')).toBe(false);
    expect(controls.banished.size).toBe(0);
  });

  it('AC-1: two instances do not share state (a new run starts fresh)', () => {
    const first = new LevelUpControls(LEVEL_UP_CONTROLS);
    first.spendReroll();
    first.banish('a');
    const second = new LevelUpControls(LEVEL_UP_CONTROLS);
    expect(second.rerollsLeft).toBe(3);
    expect(second.banishesLeft).toBe(2);
    expect(second.banished.size).toBe(0);
  });
});
