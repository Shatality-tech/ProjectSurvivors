import { getAudio } from '../audio/AudioDirector';
import { PICKUPS, PICKUP_TUNING, type PickupKind } from '../data/pickups';
import type { Player } from '../player/Player';
import type { RunClock } from '../run/rules/runClock';
import type { CastLooks } from '../skills/CastLooks';
import type { SkillLoadout } from '../skills/SkillLoadout';
import type { GemSystem } from './GemSystem';
import { PickupTimers, healAmount } from './rules/pickups';
import { XpGain } from './rules/xpGain';

/** The parts of the run a collected pickup acts on. */
export interface PickupEffectParts {
  readonly clock: RunClock;
  readonly player: Player;
  readonly gems: GemSystem;
  readonly loadout: SkillLoadout;
  readonly castLooks: CastLooks;
}

/**
 * What a collected pickup does: heals, runs the Awakening Potion and Battle Manual timers (on the
 * run clock, so a pause stops them), vacuums the gems, and shows the call-out and sound. The
 * timers survive a stage transition; `reset` (the `setStage` jump) turns them off.
 */
export class PickupEffects {
  private readonly timers = new PickupTimers();
  /** Battle Manual's extra gem XP, as integer maths with a carry (like INT's). */
  private readonly manualXpGain = new XpGain();
  private awakeningOn = false;
  private manualOn = false;

  constructor(private readonly parts: PickupEffectParts) {
    this.manualXpGain.setBonus(PICKUP_TUNING.battleManualXpBonus);
  }

  /** Applies `kind` to the run, then calls it out and plays the pickup sound. */
  apply(kind: PickupKind): void {
    const { clock, player, gems, loadout, castLooks } = this.parts;
    const nowMs = clock.elapsedMs;
    const heal = healAmount(
      kind,
      player.health.hp,
      player.health.maxHp,
      PICKUP_TUNING.redPotionHeal,
    );
    if (heal > 0) player.health.heal(heal);
    switch (kind) {
      case 'awakeningPotion':
        this.timers.start(kind, nowMs, PICKUP_TUNING.awakeningMs);
        this.awakeningOn = true;
        loadout.setPickupCooldownScale(PICKUP_TUNING.awakeningCooldownScale);
        break;
      case 'battleManual':
        this.timers.start(kind, nowMs, PICKUP_TUNING.battleManualMs);
        this.manualOn = true;
        break;
      case 'gemVacuum':
        gems.attractAll();
        break;
      case 'redPotion':
      case 'yggdrasilBerry':
        break;
    }
    castLooks.showPickupText(PICKUPS[kind].name, nowMs);
    getAudio().playSfx('pickup', nowMs);
  }

  /** Once per run frame right after the clock advanced (before skills fire and gems are credited): turns a finished timer's effect off. No allocation. */
  update(): void {
    const nowMs = this.parts.clock.elapsedMs;
    if (this.awakeningOn && !this.timers.isActive('awakeningPotion', nowMs)) {
      this.awakeningOn = false;
      this.parts.loadout.setPickupCooldownScale(1);
    }
    if (this.manualOn && !this.timers.isActive('battleManual', nowMs)) {
      this.manualOn = false;
      this.manualXpGain.reset();
    }
  }

  /** Battle Manual's bonus on already INT-scaled gem XP: `xp` itself while the Manual is off. */
  boostGemXp(xp: number): number {
    if (!this.manualOn) return xp;
    return this.manualXpGain.apply(xp);
  }

  /** Ms left on the Awakening Potion (0 when off), for `state()`. */
  get awakeningMs(): number {
    return this.timers.remainingMs('awakeningPotion', this.parts.clock.elapsedMs);
  }

  /** Ms left on the Battle Manual (0 when off), for `state()`. */
  get battleManualMs(): number {
    return this.timers.remainingMs('battleManual', this.parts.clock.elapsedMs);
  }

  /** Turns both timers and their effects off (the `setStage` jump). */
  reset(): void {
    this.timers.reset();
    this.awakeningOn = false;
    this.manualOn = false;
    this.manualXpGain.reset();
    this.parts.loadout.setPickupCooldownScale(1);
  }
}
