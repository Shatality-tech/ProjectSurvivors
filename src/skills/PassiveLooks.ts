import Phaser from 'phaser';
import { PASSIVE_LOOKS } from '../data/skills';
import type { Player } from '../player/Player';
import { TEXTURE_KEYS } from '../shared/textureKeys';
import { dynamoRingScale, relaxGlowAlpha } from './rules/passiveLooks';

/** Which passive evolutions the player owns, as far as their player looks are concerned. */
export interface OwnedPassiveLooks {
  spearDynamo: boolean;
  dragonTraining: boolean;
  tensionRelax: boolean;
}

/** Where and whether one look is drawn, for the test API. */
export interface PassiveLookState {
  visible: boolean;
  x: number;
  y: number;
}

/**
 * The temporary looks of three passive evolutions, three images created once per run: Spear Dynamo's
 * red ring under the player, Dragon Training's dark-green mount oval at the feet (below the ring)
 * and Tension Relax's green glow while its x3 rest regen is on. Looks only: no physics, no RNG, run
 * clock only. The textures are drawn once per game at boot (never here: a restart would redraw an
 * existing key).
 */
export class PassiveLooks {
  private readonly ring: Phaser.GameObjects.Image;
  private readonly mount: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Image;
  private ringOwned = false;
  private mountOwned = false;
  private glowOwned = false;

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
  ) {
    const look = PASSIVE_LOOKS;
    this.mount = scene.add
      .image(0, 0, TEXTURE_KEYS.passiveMount)
      .setTint(look.mountColor)
      .setDepth(look.mountDepth)
      .setVisible(false);
    this.ring = scene.add
      .image(0, 0, TEXTURE_KEYS.passiveRing)
      .setTint(look.ringColor)
      .setAlpha(look.ringAlpha)
      .setDepth(look.ringDepth)
      .setVisible(false);
    this.glow = scene.add
      .image(0, 0, TEXTURE_KEYS.passiveGlow)
      .setTint(look.glowColor)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(look.glowDepth)
      .setVisible(false);
  }

  /** Sets which looks are owned (run start and after each pick). The mount and ring show at once. */
  setOwned(owned: OwnedPassiveLooks): void {
    this.ringOwned = owned.spearDynamo;
    this.mountOwned = owned.dragonTraining;
    this.glowOwned = owned.tensionRelax;
    this.place();
    this.mount.setVisible(this.mountOwned);
    this.ring.setVisible(this.ringOwned);
    if (!this.glowOwned) this.glow.setVisible(false);
  }

  /**
   * Moves the looks onto the player and pulses them. Call from POST_UPDATE, after Arcade copied
   * the body onto the sprite (an earlier hook would lag a frame), and not after the run ended.
   * No allocation.
   */
  update(nowMs: number): void {
    this.place();
    const look = PASSIVE_LOOKS;
    if (this.ringOwned) {
      this.ring.setScale(
        dynamoRingScale(nowMs, look.ringPeriodMs, look.ringMinScale, look.ringMaxScale),
      );
    }
    const glowOn = this.glowOwned && this.player.isRestRegenActive(nowMs);
    this.glow.setVisible(glowOn);
    if (glowOn) this.glow.setAlpha(relaxGlowAlpha(nowMs, look.glowPeriodMs, look.glowAlpha));
  }

  /** Hides all three (the run ended). */
  hide(): void {
    this.ringOwned = false;
    this.mountOwned = false;
    this.glowOwned = false;
    this.ring.setVisible(false);
    this.mount.setVisible(false);
    this.glow.setVisible(false);
  }

  /** Spear Dynamo ring, read by the test API. */
  get ringState(): PassiveLookState {
    return stateOf(this.ring);
  }

  /** Dragon Training mount, read by the test API. */
  get mountState(): PassiveLookState {
    return stateOf(this.mount);
  }

  /** Tension Relax glow, read by the test API. */
  get glowState(): PassiveLookState {
    return stateOf(this.glow);
  }

  /** Called from the scene's SHUTDOWN (plain images do not destroy themselves). */
  destroy(): void {
    this.ring.destroy();
    this.mount.destroy();
    this.glow.destroy();
  }

  private place(): void {
    const { x, y } = this.player;
    this.mount.setPosition(x, y + PASSIVE_LOOKS.mountOffsetY);
    this.ring.setPosition(x, y + PASSIVE_LOOKS.ringOffsetY);
    this.glow.setPosition(x, y);
  }
}

/** Reads a look's state; one small object per call, for `state()` only. */
function stateOf(image: Phaser.GameObjects.Image): PassiveLookState {
  return { visible: image.visible, x: image.x, y: image.y };
}
