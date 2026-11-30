import Phaser from 'phaser';
import { PASSIVES } from '../data/passives';
import { HEAL, findUpgrade } from '../data/upgrades';
import { SKILLS } from '../data/skills';
import { describeSkillUpgrade } from '../skills/rules/skillStats';
import { describeStatusOnHit } from '../skills/rules/strike';
import { HEAL_ID, type UpgradeChoice } from '../progression/rules/upgradePicks';
import type { GameScene } from '../run/GameScene';
import { SCENE_KEYS } from '../shared/sceneKeys';

const CARD_COUNT = 3;
const CARD_WIDTH = 240;
const CARD_HEIGHT = 160;
const CARD_GAP = 30;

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
  if (choice.level === 1) {
    const newStatusText = describeStatusOnHit(def.statusOnHit, 1);
    return {
      title: `${def.name} (new)`,
      effect: newStatusText === '' ? def.description : `${def.description}, ${newStatusText}`,
    };
  }
  const stepText = describeSkillUpgrade(def.upgrades[choice.level - 2]!, def.labels);
  const statusText = describeStatusOnHit(def.statusOnHit, choice.level);
  return {
    title: `${def.name} Lv ${choice.level}`,
    effect: statusText === '' ? stepText : `${stepText}, ${statusText}`,
  };
}

/** Overlay over the paused run: three upgrade cards, picked with keys 1/2/3 or a click. */
export class LevelUpScene extends Phaser.Scene {
  private cardTitles: Phaser.GameObjects.Text[] = [];
  private cardEffects: Phaser.GameObjects.Text[] = [];
  private heading!: Phaser.GameObjects.Text;
  private pickedThisFrame = false;

  constructor() {
    super(SCENE_KEYS.levelUp);
  }

  create(): void {
    this.cardTitles = [];
    this.cardEffects = [];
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

    const firstCardX = centerX - (CARD_WIDTH + CARD_GAP);
    for (let index = 0; index < CARD_COUNT; index++) {
      const cardX = firstCardX + index * (CARD_WIDTH + CARD_GAP);
      const card = this.add
        .rectangle(cardX, centerY, CARD_WIDTH, CARD_HEIGHT, 0x2b2f3a, 1)
        .setStrokeStyle(2, 0x5cff8a)
        .setInteractive({ useHandCursor: true });
      card.on('pointerdown', () => this.pick(index));
      this.add
        .text(cardX, centerY - CARD_HEIGHT / 2 + 12, `${index + 1}`, {
          fontFamily: 'monospace',
          fontSize: '16px',
          color: '#9aa0b0',
        })
        .setOrigin(0.5, 0);
      this.cardTitles.push(
        this.add
          .text(cardX, centerY - 20, '', {
            fontFamily: 'monospace',
            fontSize: '24px',
            color: '#ffffff',
          })
          .setOrigin(0.5),
      );
      this.cardEffects.push(
        this.add
          .text(cardX, centerY + 30, '', {
            fontFamily: 'monospace',
            fontSize: '18px',
            color: '#5cff8a',
            align: 'center',
            wordWrap: { width: CARD_WIDTH - 20 },
          })
          .setOrigin(0.5),
      );
    }

    const keyboard = this.input.keyboard!;
    keyboard.on('keydown-ONE', this.pickFirst);
    keyboard.on('keydown-TWO', this.pickSecond);
    keyboard.on('keydown-THREE', this.pickThird);

    const gameEvents = this.gameScene().events;
    gameEvents.on('choices-changed', this.redraw);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      gameEvents.off('choices-changed', this.redraw);
    });
    this.redraw();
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
    for (let index = 0; index < CARD_COUNT; index++) {
      const choice = choices[index];
      if (choice === undefined) continue;
      const { title, effect } = describeChoice(choice);
      this.cardTitles[index]!.setText(title);
      this.cardEffects[index]!.setText(effect);
    }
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

  /**
   * Both guards are load-bearing. Phaser replays queued key events while the test loop sleeps and
   * this scene lives until the next step after the last pick, so a replayed key must neither throw
   * (reason is no longer 'levelUp') nor spend a second level-up (one pick per frame).
   */
  private pick(index: number): void {
    const game = this.gameScene();
    if (game.pauseState.reason !== 'levelUp') return;
    if (this.pickedThisFrame) return;
    this.pickedThisFrame = true;
    game.chooseUpgrade(index);
  }
}
