import type Phaser from 'phaser';
import {
  MAX_BUFF_SKILLS,
  NOVA_RING_MS,
  NOVA_RING_START_FRACTION,
  type SkillDef,
} from '../../../data/skills';
import type { EnemySystem } from '../../../enemies/EnemySystem';
import type { StatusApplication, StatusId } from '../../../enemies/rules/statusTypes';
import type { Player } from '../../../player/Player';
import { NOVA_TEXTURE_KEYS } from '../../../shared/textureKeys';
import { registerPool } from '../../../shared/poolRegistry';
import { nextPulseAtMs } from '../../rules/buffPulse';
import { novaRingScale } from '../../rules/novaLook';
import { removeSlot } from '../../rules/slotArrays';
import type { SkillBuffPulse } from '../../rules/skillTypes';
import type { SkillHooks } from '../skillKind';
import { TauntPuller } from '../tauntPull';

/**
 * The pulses of timer buffs (Frenzy): at its start and every `everyMs` while it is active, a buff
 * marks every enemy whose centre is within `rangePx` of the player with a status, flashes them in
 * the skill's colour and shows a ring around the player. One preallocated ring and one set of
 * counters per buff slot, kept in `SelfBuffs`' slot order. Times are run-clock ms.
 */
export class BuffPulses {
  private readonly rings: Phaser.GameObjects.Image[] = [];
  /** Index of the next pulse due in each slot (0 = the one at the start). */
  private readonly nextPulseIndex = new Float64Array(MAX_BUFF_SKILLS);
  /** Run-clock time each slot's buff started and ends: its pulses are due from `startMs` up to `untilMs`. */
  private readonly startMs = new Float64Array(MAX_BUFF_SKILLS);
  private readonly untilMs = new Float64Array(MAX_BUFF_SKILLS);
  /** Pulses fired this run in each slot. */
  private readonly pulseCounts = new Float64Array(MAX_BUFF_SKILLS);
  /** Run-clock time each slot's ring shows until (0 = hidden), when it started, and its full scale. */
  private readonly ringUntilMs = new Float64Array(MAX_BUFF_SKILLS);
  private readonly ringStartMs = new Float64Array(MAX_BUFF_SKILLS);
  private readonly ringFullScale = new Float64Array(MAX_BUFF_SKILLS);
  private visibleCount = 0;
  private readonly application: StatusApplication = {
    durationMs: 0,
    strength: 0,
    sourceX: 0,
    sourceY: 0,
  };

  private readonly taunt: TauntPuller;

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    private readonly enemies: EnemySystem,
    private readonly hooks: SkillHooks,
  ) {
    this.taunt = new TauntPuller(hooks, player);
    for (let slot = 0; slot < MAX_BUFF_SKILLS; slot++) {
      // Provoke's filled ring, tinted per skill in `setSlotLook`.
      this.rings.push(
        scene.add.image(0, 0, NOVA_TEXTURE_KEYS.provoke).setDepth(0.6).setVisible(false),
      );
    }
  }

  /** Adds the ring pool to the registry; called by the scene after every other pool exists. */
  registerPools(): void {
    registerPool({
      name: 'buffPulseRings',
      active: () => this.visibleCount,
      total: () => MAX_BUFF_SKILLS,
    });
  }

  /** Gives slot `slot` the tint `color` and clears its counters (a buff skill took the slot). */
  resetSlot(slot: number, color: number): void {
    this.rings[slot]!.setTint(color).setVisible(false);
    this.nextPulseIndex[slot] = 0;
    this.pulseCounts[slot] = 0;
    this.ringUntilMs[slot] = 0;
  }

  /** Sets the tint of slot `slot`'s ring (a slot moved down after an evolution). */
  tintSlot(slot: number, color: number): void {
    this.rings[slot]!.setTint(color);
  }

  /**
   * The buff of slot `slot` just started at `startMs` and lasts until `untilMs`: its pulses begin
   * again from the one at the start.
   */
  restart(slot: number, startMs: number, untilMs: number): void {
    this.nextPulseIndex[slot] = 0;
    this.startMs[slot] = startMs;
    this.untilMs[slot] = untilMs;
  }

  /**
   * Fires every pulse of slot `slot` (buff skill `def`) that is due at `nowMs`. Does nothing for
   * a buff without a pulse. No allocation.
   */
  firePulsesDue(slot: number, def: SkillDef, nowMs: number): void {
    const pulse = def.selfBuff?.pulse ?? null;
    if (pulse === null) return;
    while (!this.hooks.isRunEnded()) {
      const dueMs = nextPulseAtMs(
        this.startMs[slot]!,
        this.nextPulseIndex[slot]!,
        pulse.everyMs,
        this.untilMs[slot]!,
      );
      if (nowMs < dueMs) return;
      this.nextPulseIndex[slot] = this.nextPulseIndex[slot]! + 1;
      this.pulseCounts[slot] = this.pulseCounts[slot]! + 1;
      this.mark(def, pulse, nowMs);
      this.showRing(slot, pulse.rangePx, nowMs);
    }
  }

  /** Grows and fades the rings on the run clock; hides the finished ones. No allocation. */
  animate(nowMs: number): void {
    let visible = 0;
    for (let slot = 0; slot < MAX_BUFF_SKILLS; slot++) {
      const untilMs = this.ringUntilMs[slot]!;
      const ring = this.rings[slot]!;
      if (nowMs >= untilMs) {
        ring.setVisible(false);
        continue;
      }
      visible++;
      const center = (this.player.body as Phaser.Physics.Arcade.Body).center;
      const scale = novaRingScale(
        this.ringFullScale[slot]!,
        nowMs - this.ringStartMs[slot]!,
        NOVA_RING_MS,
        NOVA_RING_START_FRACTION,
      );
      ring
        .setPosition(center.x, center.y)
        .setScale(scale)
        .setAlpha((untilMs - nowMs) / NOVA_RING_MS)
        .setVisible(true);
    }
    this.visibleCount = visible;
  }

  /** Pulses fired this run by the buff in slot `slot`. */
  countAt(slot: number): number {
    return this.pulseCounts[slot]!;
  }

  /** Frees slot `slot` of `usedCount` slots: later slots move down one. */
  removeSlot(slot: number, usedCount: number): void {
    removeSlot(this.nextPulseIndex, slot, usedCount, 0);
    removeSlot(this.pulseCounts, slot, usedCount, 0);
    removeSlot(this.startMs, slot, usedCount, 0);
    removeSlot(this.untilMs, slot, usedCount, 0);
    removeSlot(this.ringUntilMs, slot, usedCount, 0);
    removeSlot(this.ringStartMs, slot, usedCount, 0);
    removeSlot(this.ringFullScale, slot, usedCount, 0);
    this.hideRings();
  }

  /** Hides every ring and cancels its fade (the run ended, or an evolution moved the slots). */
  hideRings(): void {
    for (let slot = 0; slot < MAX_BUFF_SKILLS; slot++) {
      this.ringUntilMs[slot] = 0;
      this.rings[slot]!.setVisible(false);
    }
    this.visibleCount = 0;
  }

  /** Called from the scene's SHUTDOWN (plain images do not destroy themselves). */
  destroy(): void {
    for (let slot = 0; slot < MAX_BUFF_SKILLS; slot++) this.rings[slot]!.destroy();
  }

  /**
   * Puts the status on every active enemy within `rangePx` of the player and flashes it; a pulse
   * with a taunt also pulls each of them toward the player.
   */
  private mark(def: SkillDef, pulse: SkillBuffPulse<StatusId>, nowMs: number): void {
    const { rangePx, status } = pulse;
    const application = this.application;
    application.durationMs = pulse.durationMs;
    application.strength = pulse.strength;
    application.sourceX = this.player.x;
    application.sourceY = this.player.y;
    const rangeSquared = rangePx * rangePx;
    const targets = this.enemies.members();
    for (let i = 0; i < targets.length; i++) {
      if (this.hooks.isRunEnded()) return;
      const enemy = targets[i]!;
      if (!enemy.active) continue;
      const dx = enemy.x - this.player.x;
      const dy = enemy.y - this.player.y;
      if (dx * dx + dy * dy > rangeSquared) continue;
      if (this.hooks.applyStatus(enemy, status, application) === 'applied') {
        this.hooks.statusFlash(enemy, def.color);
      }
      if (pulse.taunt !== null)
        this.taunt.pull(enemy, this.player.x, this.player.y, pulse.taunt, nowMs);
    }
  }

  private showRing(slot: number, rangePx: number, nowMs: number): void {
    const ring = this.rings[slot]!;
    this.ringStartMs[slot] = nowMs;
    this.ringUntilMs[slot] = nowMs + NOVA_RING_MS;
    this.ringFullScale[slot] = rangePx / (ring.width / 2);
  }
}
