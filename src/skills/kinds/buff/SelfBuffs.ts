import Phaser from 'phaser';
import { BUFF_AURA, MAX_BUFF_SKILLS, type SkillDef, type SkillId } from '../../../data/skills';
import type { Player } from '../../../player/Player';
import { isSkillEnabled } from '../../../run/runOverrides';
import { BUFF_AURA_TEXTURE_KEYS, BUFF_ICON_TEXTURE_KEYS } from '../../../shared/textureKeys';
import { contactMultiplier } from '../../rules/skillEffects';
import { pulseScale } from '../../rules/skillLooks';
import type { OwnedSkill } from '../../SkillLoadout';
import type { SkillCastCallback, SkillKindBehaviour } from '../skillKind';

/**
 * The buff kind (Endure): each owned buff skill starts on the first contact hit that lands while
 * its cooldown is ready, then cuts every contact hit for its duration. Buff skills also lengthen
 * the player's hit window from their `invulnerabilityFromLevel` on. Auras are preallocated, one
 * per buff slot: the n-th buff skill taken uses aura n. Times are run-clock ms.
 */
export class SelfBuffs implements SkillKindBehaviour {
  private readonly auras: Phaser.GameObjects.Image[] = [];
  /** The icon over the player's head while each buff is active (origin at its bottom centre). */
  private readonly icons: Phaser.GameObjects.Image[] = [];
  /** The skill each slot belongs to, in the order taken. */
  private readonly slotSkills: SkillId[] = [];
  /** Run-clock time each buff ends; kept after it ended (0 = never started). */
  private readonly activeUntilMs = new Float64Array(MAX_BUFF_SKILLS);
  /** Run-clock time each buff last started: the pulse runs from it (a level-up mid-buff can't jump it). */
  private readonly activeSinceMs = new Float64Array(MAX_BUFF_SKILLS);
  /** Ms each slot adds to the player's hit window at its current level. */
  private readonly invulnerabilityAddMs = new Float64Array(MAX_BUFF_SKILLS);

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    private readonly onCast: SkillCastCallback,
  ) {
    for (let slot = 0; slot < MAX_BUFF_SKILLS; slot++) {
      // Any generated aura texture will do: `onSkillAdded` sets the slot's own.
      this.auras.push(
        scene.add.image(0, 0, BUFF_AURA_TEXTURE_KEYS.endure).setDepth(0.9).setVisible(false),
      );
      this.icons.push(
        scene.add
          .image(0, 0, BUFF_ICON_TEXTURE_KEYS.endure)
          .setOrigin(0.5, 1)
          .setDepth(1.1)
          .setVisible(false),
      );
    }
  }

  updateBeforePhysics(): void {
    // Buffs start in the contact callback (see onContactHit).
  }

  /**
   * Keeps each aura (pulsing on the run clock) and icon on the player while its buff lasts, hides
   * them otherwise. No allocation.
   */
  updateAfterPhysics(skills: readonly OwnedSkill[], _tickedFrames: number, nowMs: number): void {
    let slot = 0;
    for (let i = 0; i < skills.length; i++) {
      if (skills[i]!.def.kind !== 'buff') continue;
      const aura = this.auras[slot]!;
      const icon = this.icons[slot]!;
      const untilMs = this.activeUntilMs[slot]!;
      if (nowMs < untilMs) {
        const center = (this.player.body as Phaser.Physics.Arcade.Body).center;
        const sinceStartMs = nowMs - this.activeSinceMs[slot]!;
        aura
          .setPosition(center.x, center.y)
          .setScale(
            pulseScale(sinceStartMs, BUFF_AURA.pulseMs, BUFF_AURA.minScale, BUFF_AURA.maxScale),
          )
          .setVisible(true);
        const spriteTop = this.player.y - this.player.displayHeight / 2;
        icon.setPosition(this.player.x, spriteTop - BUFF_AURA.iconGapPx).setVisible(true);
      } else {
        aura.setVisible(false);
        icon.setVisible(false);
      }
      slot++;
    }
  }

  /**
   * A contact hit is about to land at `nowMs`: starts every enabled buff skill that is ready, then
   * returns the product of the buffs' contact multipliers (1 when none is active). The caller has
   * already checked that the hit can land, so a blocked hit never starts a buff. No allocation.
   */
  onContactHit(skills: readonly OwnedSkill[], nowMs: number): number {
    let multiplier = 1;
    let slot = 0;
    for (let i = 0; i < skills.length; i++) {
      const skill = skills[i]!;
      if (skill.def.kind !== 'buff') continue;
      // The enabled flag only stops new activations: an active buff keeps cutting until it ends.
      if (isSkillEnabled(skill.def.id) && skill.cooldown.tryFire(nowMs)) {
        this.activeSinceMs[slot] = nowMs;
        this.activeUntilMs[slot] = nowMs + skill.effect.durationMs;
        this.onCast(skill.def, nowMs);
      }
      multiplier *= contactMultiplier(this.activeUntilMs[slot]!, nowMs, skill.effect.strength);
      slot++;
    }
    return multiplier;
  }

  /** The skill takes the next free aura with its own texture, and its hit window bonus (level 1). */
  onSkillAdded(def: SkillDef): void {
    const slot = this.slotSkills.length;
    this.slotSkills.push(def.id);
    this.auras[slot]!.setTexture(BUFF_AURA_TEXTURE_KEYS[def.id]);
    this.icons[slot]!.setTexture(BUFF_ICON_TEXTURE_KEYS[def.id]);
    this.invulnerabilityAddMs[slot] = windowBonusAt(def, 1);
    this.applyInvulnerability();
  }

  onSkillLevelChanged(skill: OwnedSkill): void {
    const slot = this.slotSkills.indexOf(skill.def.id);
    this.invulnerabilityAddMs[slot] = windowBonusAt(skill.def, skill.level);
    this.applyInvulnerability();
  }

  /** Hides every aura and icon (the run ended). */
  hideEffects(): void {
    for (let slot = 0; slot < MAX_BUFF_SKILLS; slot++) {
      this.auras[slot]!.setVisible(false);
      this.icons[slot]!.setVisible(false);
    }
  }

  /** Called from the scene's SHUTDOWN (plain images do not destroy themselves). */
  destroy(): void {
    for (let slot = 0; slot < MAX_BUFF_SKILLS; slot++) {
      this.auras[slot]!.destroy();
      this.icons[slot]!.destroy();
    }
  }

  /** Number of buff skills taken. */
  slotCount(): number {
    return this.slotSkills.length;
  }

  /** The skill of slot `slot`. */
  skillAt(slot: number): SkillId {
    return this.slotSkills[slot]!;
  }

  /** Run-clock time the buff of slot `slot` ends (its last end once over; 0 if never started). */
  activeUntilMsAt(slot: number): number {
    return this.activeUntilMs[slot]!;
  }

  /** True while the aura of slot `slot` shows. */
  isAuraVisibleAt(slot: number): boolean {
    return this.auras[slot]!.visible;
  }

  /** Current scale of the aura in slot `slot` (its last scale once hidden). */
  auraScaleAt(slot: number): number {
    return this.auras[slot]!.scaleX;
  }

  /** True while the icon of slot `slot` shows. */
  isIconVisibleAt(slot: number): boolean {
    return this.icons[slot]!.visible;
  }

  /** Y in px of the bottom edge of the icon of slot `slot`. */
  iconBottomYAt(slot: number): number {
    return this.icons[slot]!.y;
  }

  /** Y in px of the top edge of the highest icon showing, or NaN if none shows. No allocation. */
  visibleIconTopY(): number {
    let topY = Number.NaN;
    for (let slot = 0; slot < MAX_BUFF_SKILLS; slot++) {
      const icon = this.icons[slot]!;
      if (!icon.visible) continue;
      const iconTopY = icon.y - icon.displayHeight;
      if (Number.isNaN(topY) || iconTopY < topY) topY = iconTopY;
    }
    return topY;
  }

  /** Base hit window of the character plus the bonus of every buff skill at its level. */
  private applyInvulnerability(): void {
    let windowMs = this.player.character.stats.invulnerabilityMs;
    for (let slot = 0; slot < this.slotSkills.length; slot++) {
      windowMs += this.invulnerabilityAddMs[slot]!;
    }
    this.player.setInvulnerabilityMs(windowMs);
  }
}

/** Hit window bonus of buff skill `def` at `level`: its `invulnerabilityAddMs` once the level is reached. */
function windowBonusAt(def: SkillDef, level: number): number {
  const buff = def.selfBuff;
  if (buff === null || level < buff.invulnerabilityFromLevel) return 0;
  return buff.invulnerabilityAddMs;
}
