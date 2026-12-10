import Phaser from 'phaser';
import {
  MAX_TIMED_BONUS_SKILLS,
  TIMED_BONUS_LOOK,
  type SkillDef,
  type SkillId,
} from '../data/skills';
import { PLAYER_STATUS_LOOK } from '../data/feel';
import type { Player } from '../player/Player';
import { TEXTURE_KEYS } from '../shared/textureKeys';
import { removeSlot } from './rules/slotArrays';
import { timedBonusDurationMs } from './rules/skillEffects';
import type { OwnedSkill } from './SkillLoadout';

/**
 * The damage bonus a skill grants after each cast (Magnum Break's fire bonus), its glow under the
 * player and an additive fire overlay on top of the player sprite (the sprite itself is never
 * tinted). One slot per skill with a `timedBonus`, in the order taken. Starting the bonus swaps the
 * loadout's precomputed boosted stats in (`setBoosted`), ending it swaps the plain ones back, so
 * nothing allocates in a frame. All times are run-clock ms, so a pause freezes the bonus.
 */
export class TimedBonuses {
  private readonly glows: Phaser.GameObjects.Image[] = [];
  /** The skill that owns each slot, in the order taken. */
  private readonly slotSkills: SkillId[] = [];
  /** Run-clock time each bonus ends; kept after it ended (0 = never started). */
  private readonly untilMs = new Float64Array(MAX_TIMED_BONUS_SKILLS);
  private readonly isActive: boolean[] = new Array<boolean>(MAX_TIMED_BONUS_SKILLS).fill(false);
  /**
   * A copy of the player's own frame drawn additively in fire colour on top of the player while
   * any bonus lasts: it brightens the sprite toward fire without the olive cast of a multiply tint.
   */
  private readonly overlay: Phaser.GameObjects.Image;

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    private readonly setBoosted: (on: boolean) => void,
  ) {
    for (let slot = 0; slot < MAX_TIMED_BONUS_SKILLS; slot++) {
      this.glows.push(
        scene.add.image(0, 0, TEXTURE_KEYS.bonusGlow).setDepth(0.9).setVisible(false),
      );
    }
    this.overlay = scene.add
      .image(0, 0, player.texture.key, player.frame.name)
      .setDepth(1.05)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(TIMED_BONUS_LOOK.overlayColor)
      .setVisible(false);
  }

  /** Gives a skill with a timed bonus its slot and glow colour. Other skills are ignored. */
  onSkillAdded(def: SkillDef): void {
    if (def.timedBonus === null) return;
    const slot = this.slotSkills.length;
    if (slot >= MAX_TIMED_BONUS_SKILLS) throw new RangeError(`${def.id}: no free timed bonus slot`);
    this.slotSkills.push(def.id);
    this.untilMs[slot] = 0;
    this.isActive[slot] = false;
    this.glows[slot]!.setTint(def.timedBonus.glowColor).setVisible(false);
  }

  /**
   * A skill with a timed bonus left the loadout (Magnum Break evolved into Ignition Break). If its
   * bonus is on it ends first (the loadout goes back to plain stats, the glow hides), then the slot
   * is freed; otherwise the loadout would stay boosted with nothing left to end the bonus.
   */
  onSkillRemoved(def: SkillDef): void {
    const slot = this.slotSkills.indexOf(def.id);
    if (slot < 0) return;
    if (this.isActive[slot]!) {
      this.isActive[slot] = false;
      this.setBoosted(false);
    }
    this.glows[slot]!.setVisible(false);
    const usedCount = this.slotSkills.length;
    this.slotSkills.splice(slot, 1);
    removeSlot(this.untilMs, slot, usedCount, 0);
    for (let index = slot; index < usedCount - 1; index++) {
      this.isActive[index] = this.isActive[index + 1]!;
    }
    this.isActive[usedCount - 1] = false;
    if (!this.anyActive()) this.overlay.setVisible(false);
  }

  /**
   * Starts (or restarts) the bonus of `skill` after its cast: it lasts a fraction of the skill's
   * current cooldown from `nowMs`, boosts every matching skill's damage and shows the glow at once.
   */
  start(skill: OwnedSkill, nowMs: number): void {
    const bonus = skill.def.timedBonus;
    if (bonus === null) return;
    const slot = this.slotSkills.indexOf(skill.def.id);
    if (slot < 0) throw new Error(`Skill has no timed bonus slot: ${skill.def.id}`);
    this.untilMs[slot] =
      nowMs + timedBonusDurationMs(skill.stats.cooldownMs, bonus.cooldownFraction);
    this.isActive[slot] = true;
    this.setBoosted(true);
    this.showGlow(slot);
    this.showOverlay();
  }

  /**
   * Ends bonuses whose time has come (`nowMs >= untilMs`) and keeps the glows on the player. Runs
   * first in the skills' frame, so a skill acting this frame already sees the bonus gone.
   */
  update(nowMs: number): void {
    for (let slot = 0; slot < this.slotSkills.length; slot++) {
      if (this.isActive[slot]! && nowMs >= this.untilMs[slot]!) {
        this.isActive[slot] = false;
        this.setBoosted(false);
        this.glows[slot]!.setVisible(false);
      }
      if (this.isActive[slot]!) this.showGlow(slot);
    }
    if (this.anyActive()) this.showOverlay();
    else this.overlay.setVisible(false);
  }

  /** The run ended: hide the glows and drop the bonus, so nothing stays frozen on screen. */
  hideEffects(): void {
    for (let slot = 0; slot < MAX_TIMED_BONUS_SKILLS; slot++) {
      this.isActive[slot] = false;
      this.glows[slot]!.setVisible(false);
    }
    this.setBoosted(false);
    this.overlay.setVisible(false);
  }

  /** Called from the scene's SHUTDOWN (plain images do not destroy themselves). */
  destroy(): void {
    for (let slot = 0; slot < MAX_TIMED_BONUS_SKILLS; slot++) this.glows[slot]!.destroy();
    this.overlay.destroy();
  }

  /** Number of skills with a timed bonus taken. */
  slotCount(): number {
    return this.slotSkills.length;
  }

  /** The skill that owns slot `slot`. */
  skillAt(slot: number): SkillId {
    return this.slotSkills[slot]!;
  }

  /** True while the bonus of slot `slot` lasts. */
  isActiveAt(slot: number): boolean {
    return this.isActive[slot]!;
  }

  /** Run-clock time the bonus of slot `slot` ends (its last end once over; 0 if never started). */
  untilMsAt(slot: number): number {
    return this.untilMs[slot]!;
  }

  /** True while the glow of slot `slot` shows. */
  isGlowVisibleAt(slot: number): boolean {
    return this.glows[slot]!.visible;
  }

  /**
   * True if the player sprite has a tint other than the burn tint (read off the sprite); the bonus
   * never sets one.
   */
  isPlayerTinted(): boolean {
    return this.player.isTinted && this.player.tintTopLeft !== PLAYER_STATUS_LOOK.burnTint;
  }

  /** True while the fire overlay shows on top of the player. */
  isOverlayVisible(): boolean {
    return this.overlay.visible;
  }

  private anyActive(): boolean {
    for (let slot = 0; slot < this.slotSkills.length; slot++) {
      if (this.isActive[slot]!) return true;
    }
    return false;
  }

  /**
   * Lays the overlay exactly over the player: same frame, facing and scale, and the player's alpha
   * times the overlay alpha, so the hurt flicker shows through it.
   */
  private showOverlay(): void {
    const player = this.player;
    this.overlay
      .setFrame(player.frame.name)
      .setPosition(player.x, player.y)
      .setFlipX(player.flipX)
      .setScale(player.scaleX, player.scaleY)
      .setAlpha(TIMED_BONUS_LOOK.overlayAlpha * player.alpha)
      .setVisible(true);
  }

  private showGlow(slot: number): void {
    const center = (this.player.body as Phaser.Physics.Arcade.Body).center;
    this.glows[slot]!.setPosition(center.x, center.y).setVisible(true);
  }
}
