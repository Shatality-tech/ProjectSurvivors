import Phaser from 'phaser';
import { EVOLUTIONS } from '../data/evolutions';
import { PASSIVES } from '../data/passives';
import { LEVEL_UP_CARDS } from '../data/ui';
import { HEAL, findUpgrade } from '../data/upgrades';
import { SKILLS } from '../data/skills';
import { describeLevelStep } from '../skills/rules/skillEffects';
import { HEAL_ID, type UpgradeChoice } from '../progression/rules/upgradePicks';
import type { GameScene } from '../run/GameScene';
import { SCENE_KEYS } from '../shared/sceneKeys';
import type { ClassEvolutionRecipe } from '../data/characters';
import { describeEvolutionCard, type EvolutionCardText } from './rules/evolutionCard';
import { EVOLUTION_INDEX, LevelUpCards, NORMAL_CARD_COUNT } from './LevelUpCards';

/** Display sizes of the card texts, for `state()` (px). */
export interface LevelUpLayout {
  /** Cards on screen: 3, or 4 with an evolution card. */
  readonly cardCount: number;
  /** Centre x of each card in game px (cards are centred vertically on the canvas). */
  readonly cardCenters: number[];
  readonly cardWidth: number;
  readonly cardHeight: number;
  readonly padding: number;
  readonly titleWidths: number[];
  readonly effectHeights: number[];
}

/**
 * Title and effect text for one card. A skill at level 1 is a new skill ("Sight (new)" + what it
 * does); higher levels and passives read "Name Lv N" + the effect of that step.
 */
function describeChoice(choice: UpgradeChoice): { title: string; effect: string } {
  if (choice.id === HEAL_ID) return { title: HEAL.name, effect: `+${HEAL.amount} HP` };
  const upgrade = findUpgrade(choice.id);
  if (upgrade === undefined) return { title: choice.id, effect: '' };
  if (upgrade.kind === 'passive') {
    return {
      title: `${upgrade.name} Lv ${choice.level}`,
      effect: PASSIVES[upgrade.id].effect,
    };
  }
  const def = SKILLS[upgrade.id];
  const title = choice.level === 1 ? `${def.name} (new)` : `${def.name} Lv ${choice.level}`;
  return { title, effect: describeLevelStep(def, choice.level) };
}

/**
 * Text of the evolution card for the offered recipe, or null when none is offered or its kind has
 * no card yet (then the 4th slot stays hidden and cannot be picked).
 */
function describeOfferedEvolution(recipe: ClassEvolutionRecipe | null): EvolutionCardText | null {
  if (recipe === null) return null;
  const evolution = EVOLUTIONS[recipe.evolvesInto];
  if (evolution.kind !== 'passive') return null;
  return describeEvolutionCard(
    evolution.name,
    evolution.effect,
    entryName(recipe.base),
    entryName(recipe.partner),
  );
}

/** Display name of a skill or passive entry id (the recipe line of the evolution card). */
function entryName(id: string): string {
  return findUpgrade(id)?.name ?? id;
}

/**
 * Overlay over the paused run: three upgrade cards, plus a gold evolution card when a recipe is
 * ready, picked with keys 1-4 or a click.
 */
export class LevelUpScene extends Phaser.Scene {
  private cards!: LevelUpCards;
  private heading!: Phaser.GameObjects.Text;
  private pickedThisFrame = false;

  constructor() {
    super(SCENE_KEYS.levelUp);
  }

  create(): void {
    this.pickedThisFrame = false;
    const centerX = this.scale.width / 2;
    const centerY = this.scale.height / 2;
    this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, 0x000000, 0.6)
      .setOrigin(0)
      .setScrollFactor(0);
    this.heading = this.add
      .text(centerX, centerY - 150, '', {
        fontFamily: 'monospace',
        fontSize: '40px',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    this.cards = new LevelUpCards(this, (index) => this.pick(index));

    const keyboard = this.input.keyboard!;
    keyboard.on('keydown-ONE', this.pickFirst);
    keyboard.on('keydown-TWO', this.pickSecond);
    keyboard.on('keydown-THREE', this.pickThird);
    keyboard.on('keydown-FOUR', this.pickFourth);

    const gameEvents = this.gameScene().events;
    gameEvents.on('choices-changed', this.redraw);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      gameEvents.off('choices-changed', this.redraw);
    });
    this.redraw();
  }

  /**
   * Display sizes of the card texts (what the player sees), for the cards on screen. Allocates:
   * `state()` only. Read by the test API while the overlay is open.
   */
  layout(): LevelUpLayout {
    return {
      ...this.cards.placement(),
      cardHeight: LEVEL_UP_CARDS.height,
      padding: LEVEL_UP_CARDS.padding,
    };
  }

  override update(): void {
    this.pickedThisFrame = false;
  }

  private gameScene(): GameScene {
    return this.scene.get(SCENE_KEYS.game) as GameScene;
  }

  private readonly redraw = (): void => {
    const game = this.gameScene();
    const choices = game.progression.choices;
    // The level being resolved: with several pending level-ups, game.level is already the final one.
    this.heading.setText(`Level ${game.level - game.progression.pendingLevelUps + 1}`);
    const evolutionCard = describeOfferedEvolution(game.progression.evolutionChoice);
    this.cards.show(evolutionCard === null ? NORMAL_CARD_COUNT : EVOLUTION_INDEX + 1);
    for (let index = 0; index < NORMAL_CARD_COUNT; index++) {
      const choice = choices[index];
      if (choice === undefined) continue;
      const { title, effect } = describeChoice(choice);
      this.cards.setText(index, title, effect);
    }
    if (evolutionCard !== null)
      this.cards.setText(EVOLUTION_INDEX, evolutionCard.title, evolutionCard.effect);
  };

  // Holding a key auto-repeats keydown; a repeat must not spend the next level-up's pick.
  private readonly pickFirst = (event: KeyboardEvent): void => {
    if (!event.repeat) this.pick(0);
  };
  private readonly pickSecond = (event: KeyboardEvent): void => {
    if (!event.repeat) this.pick(1);
  };
  private readonly pickThird = (event: KeyboardEvent): void => {
    if (!event.repeat) this.pick(2);
  };
  private readonly pickFourth = (event: KeyboardEvent): void => {
    if (!event.repeat) this.pick(EVOLUTION_INDEX);
  };

  /**
   * Both guards are load-bearing. Phaser replays queued key events while the test loop sleeps and
   * this scene lives until the next step after the last pick, so a replayed key must neither throw
   * (reason is no longer 'levelUp') nor spend a second level-up (one pick per frame). A pick of
   * the 4th slot while it is hidden (no evolution offered) does nothing.
   */
  private pick(index: number): void {
    const game = this.gameScene();
    if (game.pauseState.reason !== 'levelUp') return;
    if (this.pickedThisFrame) return;
    if (index >= this.cards.cardCount) return;
    this.pickedThisFrame = true;
    game.chooseUpgrade(index);
  }
}
