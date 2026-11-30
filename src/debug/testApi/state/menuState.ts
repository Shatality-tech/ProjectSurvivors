import type Phaser from 'phaser';
import { CHARACTER_PICKS } from '../../../data/characters';
import { SCENE_KEYS } from '../../../shared/sceneKeys';
import type { MenuScene } from '../../../ui/MenuScene';
import type { TestState } from '../types';

/**
 * `state().menu`: the menu cards and the highlighted index while the Menu scene is active, else
 * null. Allocates: tests only.
 */
export function buildMenuState(game: Phaser.Game): TestState['menu'] {
  if (!game.scene.isActive(SCENE_KEYS.menu)) return null;
  const menu = game.scene.getScene(SCENE_KEYS.menu) as MenuScene;
  return {
    cards: CHARACTER_PICKS.map((pick) => ({
      name: pick.name,
      character: pick.character,
      locked: pick.character === null,
    })),
    selected: menu.selectedIndex,
  };
}
