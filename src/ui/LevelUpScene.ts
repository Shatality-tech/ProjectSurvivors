import Phaser from 'phaser';
import { CARDS } from '../data/cards';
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
import { LevelUpControlsBar, type ControlsBarSnapshot } from './LevelUpControlsBar';
import { BANISH_HEADING, CHEST_HEADING, MVP_HEADING } from './rules/levelUpControlsText';
import { StatRow, type StatRowState } from './StatRow';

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

/** Reroll / banish state for `state()`. */
export interface LevelUpControlsState {
  /** True while the overlay waits for the card to banish. */
  readonly banishArmed: boolean;
  readonly controls: ControlsBarSnapshot;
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
 * Text of the evolution card for the offered recipe (passive or skill evolution), or null when none
 * is offered (then the 4th slot stays hidden and cannot be picked).
 */
function describeOfferedEvolution(recipe: ClassEvolutionRecipe | null): EvolutionCardText | null {
  if (recipe === null) return null;
  const evolution = EVOLUTIONS[recipe.evolvesInto];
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
 * ready, picked with keys 1-4 or a click. The stat row under the bar (keys 5-0) spends points without closing it. R rerolls the 3 normal cards; B arms banish, then a normal
 * card (key or click) is banished instead of picked.
 */
export class LevelUpScene extends Phaser.Scene {
  private cards!: LevelUpCards;
  private heading!: Phaser.GameObjects.Text;
  /** The "Evolved: ..." line under the heading of an MVP chest pick. */
  private subtitle!: Phaser.GameObjects.Text;
  private bar!: LevelUpControlsBar;
  /** The stat row; null for a class without stats. */
  private statRow: StatRow | null = null;
  private banishArmed = false;
  private actedThisFrame = false;

  constructor() {
    super(SCENE_KEYS.levelUp);
  }

  create(): void {
    this.actedThisFrame = false;
    this.banishArmed = false;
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

    this.subtitle = this.add
      .text(centerX, centerY - 112, '', {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#ffd34d',
      })
      .setOrigin(0.5);

    this.cards = new LevelUpCards(this, (index) => this.pick(index));
    this.bar = new LevelUpControlsBar(
      this,
      () => this.reroll(),
      () => this.toggleBanish(),
    );

    this.statRow = this.gameScene().stats.enabled ? new StatRow(this, this.gameScene()) : null;

    const keyboard = this.input.keyboard!;
    keyboard.on('keydown-ONE', this.pickFirst);
    keyboard.on('keydown-TWO', this.pickSecond);
    keyboard.on('keydown-THREE', this.pickThird);
    keyboard.on('keydown-FOUR', this.pickFourth);
    keyboard.on('keydown-R', this.rerollKey);
    keyboard.on('keydown-B', this.banishKey);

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

  /** Armed state and button labels, for `state()`. */
  controlsState(): LevelUpControlsState {
    return { banishArmed: this.banishArmed, controls: this.bar.snapshot() };
  }

  /** The stat row's points, buttons and bounds, for `state()`; null for a class without stats. */
  statRowState(): StatRowState | null {
    return this.statRow === null ? null : this.statRow.snapshot();
  }

  override update(): void {
    this.actedThisFrame = false;
  }

  private gameScene(): GameScene {
    return this.scene.get(SCENE_KEYS.game) as GameScene;
  }

  private readonly redraw = (): void => {
    this.statRow?.refresh();
    const game = this.gameScene();
    const choices = game.progression.choices;
    const isChestPick = game.progression.isChestPick;
    const isMvpPick = game.progression.isMvpPick;
    // A chest pick grants no stat point, so its overlay has no stat row; an MVP pick has neither
    // the stat row nor the reroll / banish bar.
    this.statRow?.setVisible(!isChestPick && !isMvpPick);
    this.bar.setVisible(!isMvpPick);
    if (isMvpPick) {
      this.banishArmed = false;
      this.redrawMvpPick(game);
      return;
    }
    this.subtitle.setText('');
    this.heading.setText(this.headingText(game, isChestPick));
    this.cards.setBanishMarked(this.banishArmed);
    const { controls } = game.progression;
    this.bar.update(controls.rerollsLeft, controls.banishesLeft, this.banishArmed);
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

  /** The MVP chest: its heading, the evolutions it applied and the monster cards. */
  private redrawMvpPick(game: GameScene): void {
    const { cardChoices, mvpEvolved } = game.progression;
    this.heading.setText(MVP_HEADING);
    this.subtitle.setText(
      mvpEvolved.length === 0
        ? ''
        : `Evolved: ${mvpEvolved.map((id) => EVOLUTIONS[id].name).join(', ')}`,
    );
    this.cards.setBanishMarked(false);
    this.cards.show(cardChoices.length);
    cardChoices.forEach((id, index) => {
      const card = CARDS[id];
      this.cards.setText(index, card.name, card.description);
    });
  }

  /** Banish wins over the chest title; a level-up reads its level (the one being resolved). */
  private headingText(game: GameScene, isChestPick: boolean): string {
    if (this.banishArmed) return BANISH_HEADING;
    if (isChestPick) return CHEST_HEADING;
    // With several pending level-ups, game.level is already the final one.
    return `Level ${game.level - game.progression.pendingLevelUps + 1}`;
  }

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

  private readonly rerollKey = (event: KeyboardEvent): void => {
    if (!event.repeat) this.reroll();
  };
  private readonly banishKey = (event: KeyboardEvent): void => {
    if (!event.repeat) this.toggleBanish();
  };

  /** Rerolls the normal cards (same guards as a pick). Does nothing with none left. */
  private reroll(): void {
    const game = this.gameScene();
    if (game.pauseState.reason !== 'levelUp') return;
    if (game.progression.isMvpPick) return;
    if (this.actedThisFrame) return;
    if (game.progression.controls.rerollsLeft <= 0) return;
    this.actedThisFrame = true;
    // A reroll replaces the cards, so an armed banish is cancelled.
    this.banishArmed = false;
    // The choices-changed event this raises redraws the overlay.
    game.rerollUpgrades();
  }

  /**
   * Arms or disarms banish. Arming needs a banish left. Takes no action slot: it changes no game
   * state, and replayed keys B then 2 in one frame must arm and then banish.
   */
  private toggleBanish(): void {
    const game = this.gameScene();
    if (game.pauseState.reason !== 'levelUp') return;
    if (game.progression.isMvpPick) return;
    if (!this.banishArmed && !this.canArmBanish(game)) return;
    this.banishArmed = !this.banishArmed;
    this.redraw();
  }

  /** True with a banish left and at least one normal card that is not Heal. */
  private canArmBanish(game: GameScene): boolean {
    if (game.progression.controls.banishesLeft <= 0) return false;
    return game.progression.choices.some((choice) => choice.id !== HEAL_ID);
  }

  /**
   * Both guards are load-bearing. Phaser replays queued key events while the test loop sleeps and
   * this scene lives until the next step after the last pick, so a replayed key must neither throw
   * (reason is no longer 'levelUp') nor spend a second level-up (one pick per frame). A pick of
   * the 4th slot while it is hidden (no evolution offered) does nothing.
   */
  private pick(index: number): void {
    const game = this.gameScene();
    if (game.pauseState.reason !== 'levelUp') return;
    if (this.actedThisFrame) return;
    if (index >= this.cards.cardCount) return;
    if (this.banishArmed) {
      this.banishCard(game, index);
      return;
    }
    this.actedThisFrame = true;
    game.chooseUpgrade(index);
  }

  /**
   * Armed pick: banishes a normal card and disarms. The evolution card and a Heal card do nothing
   * and stay armed.
   */
  private banishCard(game: GameScene, index: number): void {
    if (index >= NORMAL_CARD_COUNT) return;
    if (game.progression.choices[index]?.id === HEAL_ID) return;
    this.actedThisFrame = true;
    game.banishUpgrade(index);
    this.banishArmed = false;
    this.redraw();
  }
}
