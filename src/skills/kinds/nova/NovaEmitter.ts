import Phaser from 'phaser';
import {
  MAX_NOVA_SKILLS,
  NOVA_RING_MS,
  NOVA_RING_START_FRACTION,
  SKILLS,
  type SkillDef,
  type SkillId,
} from '../../../data/skills';
import type { Enemy } from '../../../enemies/Enemy';
import type { EnemySystem } from '../../../enemies/EnemySystem';
import type { StatusApplication } from '../../../enemies/rules/statusTypes';
import type { Player } from '../../../player/Player';
import { isSkillEnabled } from '../../../run/runOverrides';
import { NOVA_TEXTURE_KEYS } from '../../../shared/textureKeys';
import { blockBurstDue, innerBurstDamage } from '../../rules/novaBurst';
import { novaRingScale } from '../../rules/novaLook';
import { removeSlot } from '../../rules/slotArrays';
import type { OwnedSkill } from '../../SkillLoadout';
import { applyOnHitStatus, type OnHitStatusContext } from '../onHitStatus';
import { TauntPuller } from '../tauntPull';
import type { SkillHooks, SkillKindBehaviour } from '../skillKind';

/**
 * The nova kind (Magnum Break, Provoke): each owned nova skill, on its own cooldown, affects every
 * enemy within its radius: damage (if it has any, `hitsPerCast` times), knockback away from the player and its on-hit
 * status. Its ring is an Image that grows over `NOVA_RING_MS`. Rings are preallocated, one per nova
 * slot; a skill finds its slot by id (`slotSkills`), so an evolution that removes a skill frees its
 * slot and shifts the later ones down. A nova with a `blockBurst` (Ignition Break) also fires, free,
 * when a proc skill blocks a hit (`fireOnBlock`).
 */
export class NovaEmitter implements SkillKindBehaviour {
  private readonly rings: Phaser.GameObjects.Image[] = [];
  /** Run-clock time until which each ring shows; 0 = hidden. Indexed like `rings`. */
  private readonly visibleUntilMs = new Float64Array(MAX_NOVA_SKILLS);
  /** Run-clock time each ring's blast happened, for its growth. */
  private readonly ringStartMs = new Float64Array(MAX_NOVA_SKILLS);
  /** Scale of each ring at full size (nova radius / texture radius), fixed at the blast. */
  private readonly ringFullScale = new Float64Array(MAX_NOVA_SKILLS);
  /** Run-clock time of each slot's last block-fired burst; NaN = none yet. */
  private readonly lastBlockBurstMs = new Float64Array(MAX_NOVA_SKILLS).fill(Number.NaN);
  /** The skill whose ring each slot shows, in the order its slot was given out. */
  private readonly slotSkills: SkillId[] = [];
  /** Novas fired this run by all nova skills together (the emitter is rebuilt per run). */
  firedCount = 0;
  /** Novas fired this run that deal damage (Provoke does not count): the `pulse` sound reads it. */
  damagingFiredCount = 0;
  /** Block-fired bursts this run (Ignition Break on a proc block); not part of `firedCount`. */
  blockBurstCount = 0;
  /** Nova hits dealt this run: one per enemy per `hitsPerCast`, so Wind Cutter counts two per enemy. */
  hitCount = 0;

  private readonly statusContext: OnHitStatusContext;
  private readonly taunt: TauntPuller;

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    private readonly enemies: EnemySystem,
    private readonly hooks: SkillHooks,
    private readonly onCast: (skill: OwnedSkill, nowMs: number) => void,
  ) {
    const application: StatusApplication = { durationMs: 0, strength: 0, sourceX: 0, sourceY: 0 };
    this.statusContext = { hooks, application, player, result: { rolled: false, outcome: null } };
    this.taunt = new TauntPuller(hooks, player);
    for (let slot = 0; slot < MAX_NOVA_SKILLS; slot++) {
      // Any generated nova texture will do: `onSkillAdded` sets the slot's own.
      this.rings.push(
        scene.add.image(0, 0, NOVA_TEXTURE_KEYS.magnumBreak).setDepth(0.6).setVisible(false),
      );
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
    for (let i = 0; i < skills.length; i++) {
      const skill = skills[i]!;
      if (skill.def.kind !== 'nova') continue;
      if (this.hooks.isRunEnded()) return;
      const slot = this.slotSkills.indexOf(skill.def.id);
      this.updateSlot(slot, skill, tickedFrames, nowMs, isSkillEnabled(skill.def.id));
    }
  }

  /**
   * A proc skill just blocked a contact hit at `nowMs`: every enabled nova skill with a
   * `blockBurst` fires one burst around the player, unless it fired one less than its minimum gap
   * ago. A block burst has no in-range check, leaves the cooldown alone and starts no timed bonus or
   * call-out. Nothing happens after the run ended. No allocation, no RNG.
   */
  fireOnBlock(skills: readonly OwnedSkill[], nowMs: number): void {
    for (let i = 0; i < skills.length; i++) {
      const skill = skills[i]!;
      const blockBurst = skill.def.blockBurst;
      if (skill.def.kind !== 'nova' || blockBurst === null) continue;
      if (this.hooks.isRunEnded()) return;
      if (!isSkillEnabled(skill.def.id)) continue;
      const slot = this.slotSkills.indexOf(skill.def.id);
      if (!blockBurstDue(this.lastBlockBurstMs[slot]!, nowMs, blockBurst.minGapMs)) continue;
      this.lastBlockBurstMs[slot] = nowMs;
      this.blockBurstCount++;
      this.blast(slot, skill, nowMs);
    }
  }

  /** The skill takes the next free ring and its own texture. */
  onSkillAdded(def: SkillDef): void {
    const slot = this.slotSkills.length;
    this.slotSkills.push(def.id);
    this.rings[slot]!.setTexture(NOVA_TEXTURE_KEYS[def.id]);
    this.visibleUntilMs[slot] = 0;
    this.lastBlockBurstMs[slot] = Number.NaN;
  }

  /** Frees the skill's slot: later skills move down one slot, ring texture and timing with them. */
  onSkillRemoved(def: SkillDef): void {
    const slot = this.slotSkills.indexOf(def.id);
    if (slot < 0) return;
    const usedCount = this.slotSkills.length;
    this.slotSkills.splice(slot, 1);
    removeSlot(this.visibleUntilMs, slot, usedCount, 0);
    removeSlot(this.ringStartMs, slot, usedCount, 0);
    removeSlot(this.ringFullScale, slot, usedCount, 0);
    removeSlot(this.lastBlockBurstMs, slot, usedCount, Number.NaN);
    for (let index = slot; index < this.slotSkills.length; index++) {
      this.rings[index]!.setTexture(NOVA_TEXTURE_KEYS[this.slotSkills[index]!]);
    }
    this.rings[usedCount - 1]!.setVisible(false);
  }

  onSkillLevelChanged(): void {
    // Radius, damage and effect are read from the skill on every blast.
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

  /** Number of nova skills taken (rings in use). */
  slotCount(): number {
    return this.slotSkills.length;
  }

  /** The skill whose ring is slot `slot`. */
  skillAt(slot: number): SkillId {
    return this.slotSkills[slot]!;
  }

  /** Texture key of the ring in slot `slot`. */
  textureKeyAt(slot: number): string {
    return NOVA_TEXTURE_KEYS[this.slotSkills[slot]!];
  }

  /** True while the ring in slot `slot` shows. */
  isRingVisible(slot: number): boolean {
    return this.rings[slot]!.visible;
  }

  /** How the ring in slot `slot` is drawn (`plain`, `filledRing` or `flameBurst`). */
  lookAt(slot: number): SkillDef['look'] {
    return SKILLS[this.slotSkills[slot]!].look;
  }

  /** Current scale of the ring in slot `slot` (its last scale once hidden). */
  ringScaleAt(slot: number): number {
    return this.rings[slot]!.scaleX;
  }

  /**
   * One nova skill's frame. Keeps its ring on the player and growing while it is showing. On a
   * ticked frame with the skill enabled, ready, and at least one enemy centre within its range, it
   * fires. With no enemy in range the cooldown stays ready.
   */
  private updateSlot(
    slot: number,
    skill: OwnedSkill,
    tickedFrames: number,
    nowMs: number,
    isEnabled: boolean,
  ): void {
    if (
      tickedFrames > 0 &&
      isEnabled &&
      skill.cooldown.isReady(nowMs) &&
      !this.hooks.isRunEnded()
    ) {
      this.tryFire(slot, skill, nowMs);
    }
    const ring = this.rings[slot]!;
    const visibleUntilMs = this.visibleUntilMs[slot]!;
    if (nowMs >= visibleUntilMs) {
      ring.setVisible(false);
      return;
    }
    const center = (this.player.body as Phaser.Physics.Arcade.Body).center;
    const scale = novaRingScale(
      this.ringFullScale[slot]!,
      nowMs - this.ringStartMs[slot]!,
      NOVA_RING_MS,
      NOVA_RING_START_FRACTION,
    );
    // Only the wind spin turns (one full turn over the ring's life); others stay upright, also
    // when a removal shifted a spinning ring's image to another skill.
    const turns = skill.def.look === 'windSpin';
    ring.setRotation(turns ? (2 * Math.PI * (nowMs - this.ringStartMs[slot]!)) / NOVA_RING_MS : 0);
    ring
      .setPosition(center.x, center.y)
      .setScale(scale)
      .setAlpha((visibleUntilMs - nowMs) / NOVA_RING_MS)
      .setVisible(true);
  }

  private tryFire(slot: number, skill: OwnedSkill, nowMs: number): void {
    const stats = skill.stats;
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
    if (stats.damage > 0) this.damagingFiredCount++;
    if (this.blast(slot, skill, nowMs)) this.onCast(skill, nowMs);
  }

  /**
   * Affects every enemy within the skill's range and shows its ring. Returns false when the run
   * ended during the blast (an orbit or nova kill of the boss), so the caller reports no cast and
   * no ring stays on the frozen end frame.
   */
  private blast(slot: number, skill: OwnedSkill, nowMs: number): boolean {
    const stats = skill.stats;
    const rangeSquared = stats.range * stats.range;
    const targets = this.enemies.members();
    for (let i = 0; i < targets.length; i++) {
      if (this.hooks.isRunEnded()) break;
      const enemy = targets[i]!;
      if (!enemy.active) continue;
      const dx = enemy.x - this.player.x;
      const dy = enemy.y - this.player.y;
      const distanceSquared = dx * dx + dy * dy;
      if (distanceSquared <= rangeSquared)
        this.affect(enemy, skill, Math.sqrt(distanceSquared), nowMs);
    }
    if (this.hooks.isRunEnded()) return false;
    this.ringStartMs[slot] = nowMs;
    this.ringFullScale[slot] = stats.range / skill.def.radius;
    this.visibleUntilMs[slot] = nowMs + NOVA_RING_MS;
    return true;
  }

  /**
   * Damage (more inside the inner burst), then knockback, then the on-hit status of one enemy in
   * range, `distancePx` from the player (centre to centre).
   */
  private affect(enemy: Enemy, skill: OwnedSkill, distancePx: number, nowMs: number): void {
    if (skill.stats.damage > 0) {
      const damage = innerBurstDamage(skill.stats.damage, distancePx, skill.def.innerBurst);
      // Each hit is separate (own number); an enemy the first one kills takes no second.
      for (let hit = 0; hit < skill.def.hitsPerCast; hit++) {
        if (!enemy.active || this.hooks.isRunEnded()) break;
        this.hooks.hitEnemy(enemy, damage, skill.def.id);
        this.hitCount++;
      }
    }
    if (this.hooks.isRunEnded()) return;
    if (skill.def.knockbackPx > 0) this.knockBack(enemy, skill.def.knockbackPx);
    const result = applyOnHitStatus(enemy, skill, this.statusContext);
    // A nova that only marks (Provoke) flashes what it marked in its colour.
    if (skill.stats.damage <= 0 && result.outcome === 'applied') {
      this.hooks.statusFlash(enemy, skill.def.color);
    }
    if (skill.def.taunt !== null)
      this.taunt.pull(enemy, this.player.x, this.player.y, skill.def.taunt, nowMs);
  }

  /** Pushes `enemy` `distancePx` away from the player through the shared status path. */
  private knockBack(enemy: Enemy, distancePx: number): void {
    const application = this.statusContext.application;
    application.durationMs = 0;
    application.strength = distancePx;
    application.sourceX = this.player.x;
    application.sourceY = this.player.y;
    this.hooks.applyStatus(enemy, 'knockback', application);
  }
}
