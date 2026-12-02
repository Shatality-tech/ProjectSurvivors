import { PASSIVE_MAX_LEVEL, PASSIVE_PER_LEVEL, PECO_SPEAR_RANGE_PER_LEVEL } from '../data/passives';
import type { Player } from '../player/Player';
import {
  passiveSkillModifiers,
  statModifiers,
  type PassiveId,
  type PassiveLevels,
} from './rules/passives';
import type { GemSystem } from './GemSystem';
import type { SkillLoadout } from '../skills/SkillLoadout';
import type { EvolutionTracker } from './EvolutionTracker';

/**
 * Passive levels for the run (all of them, also the ones the class is never offered), and the
 * code that applies their combined modifiers.
 */
export class PassiveSystem {
  private readonly current: Record<PassiveId, number> = {
    swiftness: 0,
    might: 0,
    haste: 0,
    magnet: 0,
    swordMastery: 0,
    hpRecovery: 0,
    spearMastery: 0,
    pecoPecoRide: 0,
    twoHandQuicken: 0,
  };

  constructor(
    private readonly player: Player,
    private readonly loadout: SkillLoadout,
    private readonly gems: GemSystem,
    private readonly evolutions: EvolutionTracker,
  ) {}

  /** Level of a passive (0 = not taken). */
  levelOf(id: PassiveId): number {
    return this.current[id];
  }

  /** Levels of all passives by id. Allocates: level-up and `state()` time only. */
  levels(): Record<PassiveId, number> {
    const copy = { ...this.current };
    return copy;
  }

  /** Sets a passive's level and re-applies all modifiers. RangeError unless an integer in 0..5. */
  setLevel(id: PassiveId, level: number): void {
    if (!Number.isInteger(level) || level < 0 || level > PASSIVE_MAX_LEVEL) {
      throw new RangeError(`Invalid ${id} level: ${level}`);
    }
    this.current[id] = level;
    this.apply();
  }

  /** The passive `base` evolved: its level drops to 0 (the tracker keeps it from being offered). */
  evolve(base: PassiveId): void {
    this.current[base] = 0;
    this.apply();
  }

  private apply(): void {
    const levels: PassiveLevels = this.current;
    const modifiers = statModifiers(
      levels,
      PASSIVE_PER_LEVEL,
      PASSIVE_MAX_LEVEL,
      PECO_SPEAR_RANGE_PER_LEVEL,
    );
    const stats = this.player.character.stats;
    this.player.setMoveSpeed(stats.speed * modifiers.moveSpeedMultiplier);
    this.loadout.setModifiers(passiveSkillModifiers(modifiers));
    this.gems.setPickupRadius(stats.gemPickupRadius * modifiers.pickupRadiusMultiplier);
    this.player.setHpRegen(modifiers.hpRegenPerSecond);
    this.player.setRestRegen(this.evolutions.restRegen());
  }
}
