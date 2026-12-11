import Phaser from 'phaser';
import { LEVEL_UP_CARDS, LEVEL_UP_CONTROLS_BAR } from '../data/ui';
import { controlLabel } from './rules/levelUpControlsText';

/** One button as `state()` reports it. */
export interface ControlButtonState {
  readonly label: string;
  readonly enabled: boolean;
}

/** Both buttons as `state()` reports them. */
export interface ControlsBarSnapshot {
  readonly reroll: ControlButtonState;
  readonly banish: ControlButtonState;
}

/**
 * The "[R] Reroll (n)  [B] Banish (n)" line under the level-up cards. Two texts created once; a
 * button at 0 is grey and stops taking clicks, an armed banish button is red. Presentation only:
 * the scene decides what a press does.
 */
export class LevelUpControlsBar {
  private readonly rerollButton: Phaser.GameObjects.Text;
  private readonly banishButton: Phaser.GameObjects.Text;
  private rerollEnabled = true;
  private banishEnabled = true;

  constructor(scene: Phaser.Scene, onReroll: () => void, onBanish: () => void) {
    const y =
      scene.scale.height / 2 + LEVEL_UP_CARDS.height / 2 + LEVEL_UP_CONTROLS_BAR.yBelowCards;
    this.rerollButton = this.createButton(scene, y, onReroll);
    this.banishButton = this.createButton(scene, y, onBanish);
  }

  /** Writes labels and colours, enables or disables the buttons and centres the pair. */
  update(rerollsLeft: number, banishesLeft: number, banishArmed: boolean): void {
    this.rerollEnabled = rerollsLeft > 0;
    this.banishEnabled = banishesLeft > 0;
    this.rerollButton.setText(controlLabel('reroll', rerollsLeft));
    this.banishButton.setText(controlLabel('banish', banishesLeft));
    this.applyState(this.rerollButton, this.rerollEnabled, LEVEL_UP_CONTROLS_BAR.enabledColor);
    const banishColor = banishArmed
      ? LEVEL_UP_CONTROLS_BAR.armedColor
      : LEVEL_UP_CONTROLS_BAR.enabledColor;
    this.applyState(this.banishButton, this.banishEnabled, banishColor);
    const scene = this.rerollButton.scene;
    const totalWidth =
      this.rerollButton.width + LEVEL_UP_CONTROLS_BAR.gapPx + this.banishButton.width;
    const left = scene.scale.width / 2 - totalWidth / 2;
    this.rerollButton.setX(left);
    this.banishButton.setX(left + this.rerollButton.width + LEVEL_UP_CONTROLS_BAR.gapPx);
  }

  /** Shows or hides both buttons (hidden on an MVP chest pick, which has no reroll or banish). */
  setVisible(visible: boolean): void {
    this.rerollButton.setVisible(visible);
    this.banishButton.setVisible(visible);
  }

  /** Labels and enabled flags, for `state()`. Allocates: `state()` only. */
  snapshot(): ControlsBarSnapshot {
    return {
      reroll: { label: this.rerollButton.text, enabled: this.rerollEnabled },
      banish: { label: this.banishButton.text, enabled: this.banishEnabled },
    };
  }

  private createButton(
    scene: Phaser.Scene,
    y: number,
    onPress: () => void,
  ): Phaser.GameObjects.Text {
    const button = scene.add
      .text(0, y, '', {
        fontFamily: 'monospace',
        fontSize: `${LEVEL_UP_CONTROLS_BAR.fontPx}px`,
        color: LEVEL_UP_CONTROLS_BAR.enabledColor,
      })
      .setOrigin(0, 0.5)
      .setInteractive({ useHandCursor: true });
    button.on('pointerdown', onPress);
    return button;
  }

  /** Colour, and whether the button takes clicks (grey and inert when `enabled` is false). */
  private applyState(button: Phaser.GameObjects.Text, enabled: boolean, color: string): void {
    button.setColor(enabled ? color : LEVEL_UP_CONTROLS_BAR.disabledColor);
    if (enabled) button.setInteractive({ useHandCursor: true });
    else button.disableInteractive();
    // The input hit area was built from the first (empty) text size and does not follow it.
    const hitArea = button.input?.hitArea as Phaser.Geom.Rectangle | undefined;
    hitArea?.setSize(button.width, button.height);
  }
}
