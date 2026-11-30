import { describe, expect, it } from 'vitest';
import { chooseCharacter, chosenCharacter } from '../../../src/shared/characterChoice';
import { DEFAULT_CHARACTER } from '../../../src/data/characters';

// Slice 16 (implementation plan section 3): page-load state read by GameScene, so a GameOver
// restart keeps the class. Each Vitest file gets a fresh module, so the default is observable.

describe('character choice', () => {
  it('AC-2: defaults to the default character (Wizard) until a class is chosen', () => {
    expect(chosenCharacter()).toBe(DEFAULT_CHARACTER);
  });

  it('AC-2: the choice sticks and can be changed', () => {
    chooseCharacter('swordman');
    expect(chosenCharacter()).toBe('swordman');
    chooseCharacter('wizard');
    expect(chosenCharacter()).toBe('wizard');
  });
});
