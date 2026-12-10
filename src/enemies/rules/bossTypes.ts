/** Identifier of a boss skill; also the key of `state().boss.readyAtMs`. */
export type BossSkillId = 'powerUp' | 'goldenShell' | 'fireWall' | 'summonBrood' | 'goldenRush';

/** Fields every boss skill has. Times in run-clock ms. */
export interface BossSkillBase {
  readonly id: BossSkillId;
  /** Warning time before the act; every damaging skill is at least 700 ms. */
  readonly telegraphMs: number;
  /** Standing time after the act (0 = straight back to chase). */
  readonly recoverMs: number;
  /** Time from the act start until the skill is ready again (before the phase 2 factor). */
  readonly cooldownMs: number;
  /** Delay after the boss spawned before the skill can first be chosen. */
  readonly firstUseMs: number;
  /** Lowest boss phase the skill can be chosen in. */
  readonly minPhase: 1 | 2;
  /** True for a skill usable once per fight. */
  readonly once: boolean;
  /** True if the act can hurt the player (needs a telegraph of at least 700 ms). */
  readonly damaging: boolean;
  /** True if the boss keeps chasing during the telegraph. */
  readonly walksDuringTelegraph: boolean;
}

/** A straight dash toward the player, with a ground line as telegraph. */
export interface ChargeSkill extends BossSkillBase {
  readonly kind: 'charge';
  /** The skill is chosen only while the player is this far (centre to centre) or farther, px. */
  readonly minRangePx: number;
  /** ... and at most this far, px. */
  readonly maxRangePx: number;
  readonly dashPx: number;
  readonly dashMs: number;
  /** Width of the telegraph line (the boss's diameter), px. */
  readonly widthPx: number;
  /** Damage of the hit, before the enrage factor and the player's cuts. */
  readonly damage: number;
}

/** Spawns enemies evenly on a circle around the boss. */
export interface SummonSkill extends BossSkillBase {
  readonly kind: 'summon';
  /** Enemy id (narrowed to `EnemyId` in `data/bosses.ts`). */
  readonly enemyId: string;
  readonly count: number;
  readonly circleRadiusPx: number;
  /** Summoned enemies alive at once never exceed this. */
  readonly maxSummonedAlive: number;
}

/** A skill that acts on the boss itself. */
export interface SelfSkill extends BossSkillBase {
  readonly kind: 'self';
  readonly effect: 'shell' | 'powerUp';
  /** Shell length in ms; 0 for an effect that lasts the rest of the fight. */
  readonly durationMs: number;
  /** Shell: damage factor against magic skills. */
  readonly magicDamageFactor: number;
  /** Power Up: speed factor for the rest of the fight. */
  readonly speedFactor: number;
}

/** A wall of fire placed ahead of the player; it burns whoever touches it. */
export interface WallSkill extends BossSkillBase {
  readonly kind: 'wall';
  /** The wall's centre is this far ahead of the player along its last move direction, px. */
  readonly aheadPx: number;
  /** Long side, px. */
  readonly lengthPx: number;
  /** Short side, px. */
  readonly thicknessPx: number;
  /** How long the wall stands after the act, ms. */
  readonly lifetimeMs: number;
  /** Burn the player gets while touching it: length (ms) and damage per tick. */
  readonly burnMs: number;
  readonly burnPerTick: number;
}

/** Any boss skill. */
export type BossSkillDef = ChargeSkill | SummonSkill | SelfSkill | WallSkill;

/** A boss's skills in priority order and its phase 2 rules. */
export interface BossDef {
  /** At most 8 (the brain's typed arrays). The first ready skill wins. */
  readonly skills: readonly BossSkillDef[];
  /** Phase 2 starts when HP / def HP is at or below this. */
  readonly phase2HpFraction: number;
  /** Cooldowns are multiplied by this in phase 2 (rounded to whole ms). */
  readonly phase2CooldownFactor: number;
}

/** Camera view the on-screen rule uses, px. */
export interface BossView {
  readonly widthPx: number;
  readonly heightPx: number;
}

/** What the caller fills per frame for `stepBoss` (one reused object). */
export interface BossInput {
  /** Player centre minus boss centre, px. */
  dx: number;
  dy: number;
  /** Boss fully inside the camera view. */
  onScreen: boolean;
  /** Boss HP over the def's HP (not the spawn HP). */
  hpFraction: number;
  /** Boss body centre, px (for the swept rush hit test). */
  bossX: number;
  bossY: number;
  bossRadius: number;
  /** A push or pull is moving the boss. */
  pushed: boolean;
  /** A status holds the boss in place (stun). */
  held: boolean;
  /** Unit vector of the player's last move; (0, 0) if it has not moved this run. */
  aimX: number;
  aimY: number;
}
