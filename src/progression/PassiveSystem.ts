import { PASSIVE_MAX_LEVEL, PASSIVE_PER_LEVEL, PECO_SPEAR_RANGE_PER_LEVEL } from '../data/passives';
import type { Player } from '../player/Player';
import {
  passiveSkillModifiers,
  statModifiers,
  withKeptLevels,
  type PassiveId,
  type PassiveLevels,
} from './rules/passives';
import type { GemSystem } from './GemSystem';
import type { SkillLoadout } from '../skills/SkillLoadout';
import type { EvolutionTracker } from './EvolutionTracker';
import { NO_CARD_EFFECTS, cardSkillModifiers, type CardEffects } from './rules/cards';
import { NO_STAT_EFFECTS, statSkillModifiers, type StatEffects } from './rules/stats';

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

  /** Effects of the stat points (STR, AGI, VIT, DEX, LUK); none for a class without stats. */
  private statEffects: StatEffects = NO_STAT_EFFECTS;

  /** Effects of the owned MVP cards. */
  private cardEffects: CardEffects = NO_CARD_EFFECTS;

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

  /** Stores the stat effects and re-applies every modifier (called when a stat point is spent). */
  setStatEffects(effects: StatEffects): void {
    this.statEffects = effects;
    this.apply();
  }

  /** Stores the card effects and re-applies every modifier (called when a card is taken). */
  setCardEffects(effects: CardEffects): void {
    this.cardEffects = effects;
    this.apply();
  }

  private apply(): void {
    const effects = this.evolutions.passiveEffects(this.statEffects.intPoints);
    // An evolved passive reads 0 but its evolution keeps the Lv 5 effect.
    const levels: PassiveLevels = withKeptLevels(this.current, effects.keptLevels);
    const modifiers = statModifiers(
      levels,
      PASSIVE_PER_LEVEL,
      PASSIVE_MAX_LEVEL,
      PECO_SPEAR_RANGE_PER_LEVEL,
    );
    const stats = this.player.character.stats;
    // The stat bonus is a fraction of the base speed added to the scaled speed (not inside the
    // multiplier sum): base x (1 + 0.015) is a float off 152.25, base x 1 + base x 0.015 is exact.
    this.player.setMoveSpeed(
      stats.speed * (modifiers.moveSpeedMultiplier + effects.moveSpeedBonus) +
        stats.speed * this.statEffects.moveSpeedBonus +
        stats.speed * this.cardEffects.moveSpeedBonus,
    );
    this.loadout.setModifiers([
      ...passiveSkillModifiers(modifiers),
      ...effects.skillModifiers,
      ...statSkillModifiers(this.statEffects),
      ...cardSkillModifiers(this.cardEffects),
    ]);
    this.gems.setPickupRadius(
      stats.gemPickupRadius *
        (modifiers.pickupRadiusMultiplier + this.statEffects.pickupRadiusBonus),
    );
    this.player.setHpRegen(modifiers.hpRegenPerSecond + this.statEffects.hpRegenAdd);
    this.player.setMaxHp(stats.maxHp + this.statEffects.maxHpAdd);
    this.player.setRestRegen(this.evolutions.restRegen());
    this.player.setMagicDamageTaken(this.cardEffects.magicDamageTakenFactor);
  }
}
