import Phaser from 'phaser';
import { MAX_BUFF_SKILLS, type SkillDef, type SkillId } from '../../../data/skills';
import type { Player } from '../../../player/Player';
import { isSkillEnabled } from '../../../run/runOverrides';
import { BUFF_AURA_TEXTURE_KEYS } from '../../../shared/textureKeys';
import { contactMultiplier } from '../../rules/skillEffects';
import type { OwnedSkill } from '../../SkillLoadout';
import type { SkillKindBehaviour } from '../skillKind';

/**
 * The buff kind (Endure): each owned buff skill starts on the first contact hit that lands while
 * its cooldown is ready, then cuts every contact hit for its duration. Buff skills also lengthen
 * the player's hit window from their `invulnerabilityFromLevel` on. Auras are preallocated, one
 * per buff slot: the n-th buff skill taken uses aura n. Times are run-clock ms.
 */
export class SelfBuffs implements SkillKindBehaviour {
  private readonly auras: Phaser.GameObjects.Image[] = [];
  /** The skill each slot belongs to, in the order taken. */
  private readonly slotSkills: SkillId[] = [];
  /** Run-clock time each buff ends; kept after it ended (0 = never started). */
  private readonly activeUntilMs = new Float64Array(MAX_BUFF_SKILLS);
  /** Ms each slot adds to the player's hit window at its current level. */
  private readonly invulnerabilityAddMs = new Float64Array(MAX_BUFF_SKILLS);

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
  ) {
    for (let slot = 0; slot < MAX_BUFF_SKILLS; slot++) {
      // Any generated aura texture will do: `onSkillAdded` sets the slot's own.
      this.auras.push(
        scene.add.image(0, 0, BUFF_AURA_TEXTURE_KEYS.endure).setDepth(0.9).setVisible(false),
      );
    }
  }

  updateBeforePhysics(): void {
    // Buffs start in the contact callback (see onContactHit).
  }

  /** Keeps each aura on the player, visible while its buff lasts. No allocation. */
  updateAfterPhysics(skills: readonly OwnedSkill[], _tickedFrames: number, nowMs: number): void {
    let slot = 0;
    for (let i = 0; i < skills.length; i++) {
      if (skills[i]!.def.kind !== 'buff') continue;
      const aura = this.auras[slot]!;
      if (nowMs < this.activeUntilMs[slot]!) {
        const center = (this.player.body as Phaser.Physics.Arcade.Body).center;
        aura.setPosition(center.x, center.y).setVisible(true);
      } else {
        aura.setVisible(false);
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
        this.activeUntilMs[slot] = nowMs + skill.effect.durationMs;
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
    this.invulnerabilityAddMs[slot] = windowBonusAt(def, 1);
    this.applyInvulnerability();
  }

  onSkillLevelChanged(skill: OwnedSkill): void {
    const slot = this.slotSkills.indexOf(skill.def.id);
    this.invulnerabilityAddMs[slot] = windowBonusAt(skill.def, skill.level);
    this.applyInvulnerability();
  }

  /** Hides every aura (the run ended). */
  hideEffects(): void {
    for (let slot = 0; slot < MAX_BUFF_SKILLS; slot++) this.auras[slot]!.setVisible(false);
  }

  /** Called from the scene's SHUTDOWN (plain images do not destroy themselves). */
  destroy(): void {
    for (let slot = 0; slot < MAX_BUFF_SKILLS; slot++) this.auras[slot]!.destroy();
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
