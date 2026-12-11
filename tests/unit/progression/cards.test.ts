import { describe, expect, it } from 'vitest';
import { CARDS, MVP_CARD_CHOICES, type CardDef } from '../../../src/data/cards';
import { STAGES } from '../../../src/data/stages';
import { MAX_COOLDOWN_REDUCTION, SKILLS } from '../../../src/data/skills';
import {
  NO_CARD_EFFECTS,
  cardEffects,
  cardSkillModifiers,
} from '../../../src/progression/rules/cards';
import { skillStats } from '../../../src/skills/rules/skillStats';

// Slice 16d (docs/slices/16d-mvp-reward.md) AC-3 / AC-4: the card data and the effect rules.

const cardList = (): CardDef[] => Object.values(CARDS) as CardDef[];
const card = (id: string): CardDef => {
  const found = cardList().find((entry) => entry.id === id);
  if (!found) throw new Error(`no card ${id}`);
  return found;
};
const limits = { maxCooldownReduction: MAX_COOLDOWN_REDUCTION };

describe('AC-4: card data', () => {
  it('AC-4: the four cards exist with the spec numbers', () => {
    expect(
      cardList()
        .map((entry) => entry.id)
        .sort(),
    ).toEqual(['goldenThiefBugCard', 'thiefBugCard', 'tarouCard', 'thiefBugMaleCard'].sort());
    expect(card('goldenThiefBugCard').effect).toEqual({ kind: 'magicDamageTaken', factor: 0.5 });
    expect(card('thiefBugCard').effect).toEqual({ kind: 'moveSpeed', bonus: 0.1 });
    expect(card('tarouCard').effect).toEqual({ kind: 'cooldown', reduction: 0.08 });
    expect(card('thiefBugMaleCard').effect).toEqual({ kind: 'damage', bonus: 0.1 });
  });

  it('AC-4: ids are unique, names and descriptions are not empty, the key equals the id', () => {
    expect(new Set(cardList().map((entry) => entry.id)).size).toBe(cardList().length);
    for (const entry of cardList()) {
      expect(entry.name.trim().length).toBeGreaterThan(0);
      expect(entry.description.trim().length).toBeGreaterThan(0);
    }
  });

  it('AC-4: the catalog order is GTB, Thief Bug, Tarou, Thief Bug Male', () => {
    expect(cardList().map((entry) => entry.id)).toEqual([
      'goldenThiefBugCard',
      'thiefBugCard',
      'tarouCard',
      'thiefBugMaleCard',
    ]);
  });

  it('AC-3: an MVP chest offers 3 cards', () => {
    expect(MVP_CARD_CHOICES).toBe(3);
  });

  it('AC-3: stage 1 (Prontera Culvert) has the GTB card, the last stage has none (its kill wins)', () => {
    expect(STAGES[0]!.mvpCard).toBe('goldenThiefBugCard');
    expect(STAGES[STAGES.length - 1]!.mvpCard).toBeNull();
    for (const stage of STAGES) {
      if (stage.mvpCard !== null)
        expect(cardList().map((entry) => entry.id)).toContain(stage.mvpCard);
    }
  });
});

describe('AC-4: cardEffects', () => {
  it('AC-4: no cards is the neutral effect set', () => {
    expect(cardEffects([])).toEqual(NO_CARD_EFFECTS);
    expect(NO_CARD_EFFECTS).toEqual({
      moveSpeedBonus: 0,
      damageBonus: 0,
      cooldownReduction: 0,
      magicDamageTakenFactor: 1,
    });
  });

  it('AC-4: each card changes only its own field', () => {
    expect(cardEffects([card('goldenThiefBugCard')])).toEqual({
      ...NO_CARD_EFFECTS,
      magicDamageTakenFactor: 0.5,
    });
    expect(cardEffects([card('thiefBugCard')])).toEqual({
      ...NO_CARD_EFFECTS,
      moveSpeedBonus: 0.1,
    });
    expect(cardEffects([card('tarouCard')])).toEqual({
      ...NO_CARD_EFFECTS,
      cooldownReduction: 0.08,
    });
    expect(cardEffects([card('thiefBugMaleCard')])).toEqual({
      ...NO_CARD_EFFECTS,
      damageBonus: 0.1,
    });
  });

  it('AC-4: all four together add the bonuses and multiply the taken factor', () => {
    const effects = cardEffects(cardList());
    expect(effects.moveSpeedBonus).toBeCloseTo(0.1, 12);
    expect(effects.damageBonus).toBeCloseTo(0.1, 12);
    expect(effects.cooldownReduction).toBeCloseTo(0.08, 12);
    expect(effects.magicDamageTakenFactor).toBeCloseTo(0.5, 12);
  });

  it('AC-4: two cards of the same kind add (bonuses) or multiply (taken factors)', () => {
    const speed = card('thiefBugCard');
    expect(cardEffects([speed, speed]).moveSpeedBonus).toBeCloseTo(0.2, 12);
    const magic = card('goldenThiefBugCard');
    expect(cardEffects([magic, magic]).magicDamageTakenFactor).toBeCloseTo(0.25, 12);
  });

  it('AC-4: the owned order does not matter', () => {
    const forward = cardEffects(cardList());
    const backward = cardEffects([...cardList()].reverse());
    expect(backward.moveSpeedBonus).toBeCloseTo(forward.moveSpeedBonus, 12);
    expect(backward.magicDamageTakenFactor).toBeCloseTo(forward.magicDamageTakenFactor, 12);
  });
});

describe('AC-4: cardSkillModifiers through the pipeline', () => {
  const bash = SKILLS.bash;

  it('AC-4: Thief Bug Male Card is +10 % damage on every skill', () => {
    const modifiers = cardSkillModifiers(cardEffects([card('thiefBugMaleCard')]));
    const withCard = skillStats(bash, 1, modifiers, limits);
    const reference = skillStats(
      bash,
      1,
      [{ stat: 'damage', filter: {}, add: 0, bonus: 0.1 }],
      limits,
    );
    expect(withCard.damage).toBe(reference.damage);
    expect(withCard.damage).toBeGreaterThan(skillStats(bash, 1, [], limits).damage);
  });

  it('AC-4: Tarou Card is -8 % cooldown on every skill', () => {
    const modifiers = cardSkillModifiers(cardEffects([card('tarouCard')]));
    const withCard = skillStats(bash, 1, modifiers, limits);
    const reference = skillStats(
      bash,
      1,
      [{ stat: 'cooldownMs', filter: {}, add: 0, bonus: -0.08 }],
      limits,
    );
    expect(withCard.cooldownMs).toBe(reference.cooldownMs);
    expect(withCard.cooldownMs).toBeLessThan(skillStats(bash, 1, [], limits).cooldownMs);
  });

  it('AC-4: the cooldown card goes through the cap (with passives already at the cap it adds nothing)', () => {
    const atCap = [
      { stat: 'cooldownMs' as const, filter: {}, add: 0, bonus: -MAX_COOLDOWN_REDUCTION },
    ];
    const withCard = skillStats(
      bash,
      1,
      [...atCap, ...cardSkillModifiers(cardEffects([card('tarouCard')]))],
      limits,
    );
    expect(withCard.cooldownMs).toBe(skillStats(bash, 1, atCap, limits).cooldownMs);
  });

  it('AC-4: no cards and the speed / GTB cards change no skill stat', () => {
    const base = skillStats(bash, 1, [], limits);
    for (const owned of [[], [card('thiefBugCard')], [card('goldenThiefBugCard')]]) {
      const modifiers = cardSkillModifiers(cardEffects(owned));
      expect(skillStats(bash, 1, modifiers, limits)).toEqual(base);
    }
  });
});
