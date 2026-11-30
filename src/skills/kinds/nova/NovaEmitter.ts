import Phaser from 'phaser';
import { MAX_NOVA_SKILLS, NOVA_RING_MS } from '../../../data/skills';
import type { Enemy } from '../../../enemies/Enemy';
import type { EnemySystem } from '../../../enemies/EnemySystem';
import type { Player } from '../../../player/Player';
import { isSkillEnabled } from '../../../run/runOverrides';
import { TEXTURE_KEYS } from '../../../shared/textureKeys';
import type { SkillStats } from '../../rules/skillStats';
import type { OwnedSkill } from '../../SkillLoadout';
import type { SkillKindBehaviour } from '../skillKind';

/**
 * The nova kind (Magnum Break): each owned nova skill damages every enemy within its radius on its
 * own cooldown and flashes its own ring Image. Rings are preallocated, one per nova slot: the n-th
 * nova skill taken uses ring n (skills are never removed, so a skill keeps its ring).
 */
export class NovaEmitter implements SkillKindBehaviour {
  private readonly rings: Phaser.GameObjects.Image[] = [];
  /** Run-clock time until which each ring shows; 0 = hidden. Indexed like `rings`. */
  private readonly visibleUntilMs = new Float64Array(MAX_NOVA_SKILLS);
  /** Novas fired this run by all nova skills together (the emitter is rebuilt per run). */
  firedCount = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    private readonly enemies: EnemySystem,
    private readonly hitEnemy: (enemy: Enemy, damage: number) => void,
    private readonly isRunEnded: () => boolean,
  ) {
    for (let slot = 0; slot < MAX_NOVA_SKILLS; slot++) {
      this.rings.push(scene.add.image(0, 0, TEXTURE_KEYS.novaRing).setDepth(0.6).setVisible(false));
    }
  }

  updateBeforePhysics(): void {
    // Novas fire after physics (see updateAfterPhysics).
  }

  /**
   * Runs every owned nova skill, in the order taken. Stops as soon as the run has ended, so an
   * orbit or nova kill of the boss earlier in the frame stops the novas after it. No allocation.
   */
  updateAfterPhysics(skills: readonly OwnedSkill[], tickedFrames: number, nowMs: number): void {
    let slot = 0;
    for (let i = 0; i < skills.length; i++) {
      const skill = skills[i]!;
      if (skill.def.kind !== 'nova') continue;
      if (this.isRunEnded()) return;
      this.updateSlot(slot, skill, tickedFrames, nowMs, isSkillEnabled(skill.def.id));
      slot++;
    }
  }

  onSkillAdded(): void {
    // A new nova skill starts with its ring hidden and its cooldown ready.
  }

  /** Hides every ring and cancels its fade (the run ended; a fading ring would stay frozen). */
  hideEffects(): void {
    for (let slot = 0; slot < MAX_NOVA_SKILLS; slot++) {
      this.visibleUntilMs[slot] = 0;
      this.rings[slot]!.setVisible(false);
    }
  }

  /** Called from the scene's SHUTDOWN (plain images do not destroy themselves). */
  destroy(): void {
    for (let slot = 0; slot < MAX_NOVA_SKILLS; slot++) this.rings[slot]!.destroy();
  }

  /**
   * One nova skill's frame. Keeps its ring on the player while it is showing. On a ticked frame
   * with the skill enabled, ready, and at least one enemy centre within its range, it fires: every
   * enemy in range takes its damage and the ring flashes. With no enemy in range the cooldown stays
   * ready.
   */
  private updateSlot(
    slot: number,
    skill: OwnedSkill,
    tickedFrames: number,
    nowMs: number,
    isEnabled: boolean,
  ): void {
    if (tickedFrames > 0 && isEnabled && skill.cooldown.isReady(nowMs) && !this.isRunEnded()) {
      this.tryFire(slot, skill, nowMs);
    }
    const ring = this.rings[slot]!;
    const visibleUntilMs = this.visibleUntilMs[slot]!;
    if (nowMs < visibleUntilMs) {
      const center = (this.player.body as Phaser.Physics.Arcade.Body).center;
      ring
        .setPosition(center.x, center.y)
        .setAlpha((visibleUntilMs - nowMs) / NOVA_RING_MS)
        .setVisible(true);
    } else {
      ring.setVisible(false);
    }
  }

  private tryFire(slot: number, skill: OwnedSkill, nowMs: number): void {
    const stats: SkillStats = skill.stats;
    const rangeSquared = stats.range * stats.range;
    const targets = this.enemies.members();
    let anyInRange = false;
    for (let i = 0; i < targets.length && !anyInRange; i++) {
      const enemy = targets[i]!;
      if (!enemy.active) continue;
      const dx = enemy.x - this.player.x;
      const dy = enemy.y - this.player.y;
      anyInRange = dx * dx + dy * dy <= rangeSquared;
    }
    if (!anyInRange) return;
    skill.cooldown.tryFire(nowMs);
    this.firedCount++;
    for (let i = 0; i < targets.length; i++) {
      if (this.isRunEnded()) break;
      const enemy = targets[i]!;
      if (!enemy.active) continue;
      const dx = enemy.x - this.player.x;
      const dy = enemy.y - this.player.y;
      if (dx * dx + dy * dy <= rangeSquared) this.hitEnemy(enemy, stats.damage);
    }
    // An orbit or nova kill of the boss just ended the run: no ring on the frozen end frame.
    if (this.isRunEnded()) return;
    this.rings[slot]!.setScale(stats.range / skill.def.radius);
    this.visibleUntilMs[slot] = nowMs + NOVA_RING_MS;
  }
}
