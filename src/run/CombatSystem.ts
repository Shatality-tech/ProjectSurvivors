import type Phaser from 'phaser';
import { CRIT } from '../data/stats';
import { STATUS_TUNING, TICK_ELEMENTS } from '../data/statuses';
import { MAGIC_SKILL_IDS, PUNISH_SKILL_IDS } from '../data/skills';
import { gameRng } from '../shared/rng';
import type { Element } from '../skills/rules/skillTypes';
import { getAudio } from '../audio/AudioDirector';
import type { Enemy } from '../enemies/Enemy';
import type { EnemySystem } from '../enemies/EnemySystem';
import { bossDamageTakenFactor, cancelSkill, isDashing } from '../enemies/rules/bossMachine';
import type {
  StatusApplication,
  StatusId,
  StatusOutcome,
  StatusTarget,
} from '../enemies/rules/statusTypes';
import type { DamageNumberSystem } from '../feel/DamageNumberSystem';
import type { FeelSystem } from '../feel/FeelSystem';
import type { Player } from '../player/Player';
import type { GemSystem } from '../progression/GemSystem';
import { projectileMayHit } from '../skills/rules/targeting';
import type { Projectile } from '../skills/kinds/projectile/Projectile';
import { critAmount, rollsCrit, type CritMode } from './rules/crit';
import { DamageTally } from './rules/damageTally';
import type { RunClock } from './rules/runClock';

/** The parts of the run combat works with. Created once per run by GameScene. */
export interface CombatParts {
  readonly clock: RunClock;
  readonly player: Player;
  readonly enemies: EnemySystem;
  readonly gems: GemSystem;
  readonly feel: FeelSystem;
  readonly damageNumbers: DamageNumberSystem;
  /** True once the run has ended; every hit after that is ignored. */
  readonly isRunEnded: () => boolean;
  /** Asks the run to end if the player died. */
  readonly checkOutcome: () => void;
  /**
   * Called when a boss was killed (after it was released and counted). The run decides whether that
   * clears the stage or wins the run; combat does neither.
   */
  readonly onBossKilled: () => void;
  /**
   * Final damage of a contact hit about to land at `nowMs`, from the enemy's `baseDamage`: the
   * class's DEF cut times the skills' cuts (Endure: 0.5 while active), then the flat stat cut.
   * Called only for hits that can land, because it may start a buff.
   */
  readonly contactDamage: (baseDamage: number, nowMs: number) => number;
  /**
   * Asks the player's proc skills (Counter Attack) whether a contact hit that can land at `nowMs`
   * by `enemy` is blocked. Rolls dice, so it is called only for hits that can land.
   */
  readonly tryCounter: (enemy: Enemy, nowMs: number) => boolean;
  /**
   * Tells the player's skills that a contact hit of `rawDamage` (the enemy's damage before the
   * player's cuts) landed at `nowMs` and the run goes on (Death Bound deals it back). Called only
   * for hits that took HP, after the outcome was checked.
   */
  readonly onContactLanded: (rawDamage: number, nowMs: number) => void;
  /** Multiplier on every damage the player deals at `nowMs` (the curse); 1 when not cursed. */
  readonly damageDealtFactor: (nowMs: number) => number;
  /** Current crit chance (a fraction, from LUK). Read lazily at every rolled hit. */
  readonly critChance: () => number;
  /** Current stage's multiplier on a regular enemy's gem XP. Read lazily at every kill. */
  readonly gemXpScale: () => number;
  /** Called when the stage elite died at (x, y), after it was released and counted: its chest lands there. */
  readonly onEliteKilled: (x: number, y: number) => void;
  /** Called when a regular enemy died at (x, y), after its gem dropped: the pickup drop roll. */
  readonly onRegularKilled: (x: number, y: number) => void;
}

/** Where damage comes from: a skill hit (counts toward freeze and sleep) or a poison / burn tick (never does). */
export type DamageSource = 'hit' | 'tick';

/**
 * Resolves every hit in a run: enemy contact damage to the player, projectile hits on enemies, and
 * `damageEnemy`, the one damage and kill path that every skill uses.
 */
export class CombatSystem {
  /** Enemies killed this run. */
  kills = 0;
  /** Poison and burn ticks delivered this run (the bench reads it). */
  statusTicks = 0;
  /** Damage dealt this run per source (skill id, or status for ticks); one tally per run. */
  readonly tally = new DamageTally();
  /** Crits dealt this run (the state hook reads it). */
  crits = 0;
  /** The latest crit (skill credited and amount shown), or null before the first. Reused object. */
  lastCrit: { sourceId: string; amount: number } | null = null;
  /** The latest skill push after the STR scale (px), or null. Reused object (test state only). */
  lastPush: { strengthPx: number } | null = null;
  /** The latest non-knockback skill status after the INT scale, or null. Reused object. */
  lastStatus: { status: StatusId; durationMs: number } | null = null;
  private readonly critRecord = { sourceId: '', amount: 0 };
  private readonly pushRecord = { strengthPx: 0 };
  private readonly statusRecord: { status: StatusId; durationMs: number } = {
    status: 'stun',
    durationMs: 0,
  };
  /** Filled per `applyStatus` call; kept here so applying allocates nothing. */
  private readonly statusTarget: StatusTarget = {
    x: 0,
    y: 0,
    playerX: 0,
    playerY: 0,
    isBoss: false,
    lifeId: 0,
  };

  constructor(private readonly parts: CombatParts) {}

  /** Player–enemy overlap callback (fires during the physics update, after movement). */
  readonly onEnemyContact: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback = (
    _playerObject,
    enemyObject,
  ): void => {
    const { clock, isRunEnded } = this.parts;
    if (isRunEnded()) return;
    const enemy = enemyObject as unknown as Enemy;
    // A rushing boss hurts through its rush hit only (`bossSkillHit`), never by touching.
    if (enemy.brain !== null && isDashing(enemy.brain)) return;
    // Frozen, stunned and asleep enemies deal no damage and do not use up the player's hit window.
    if (enemy.statuses.blocksContact(clock.elapsedMs)) return;
    const baseDamage =
      enemy.def.contactDamage *
      enemy.enrageFactor *
      enemy.statuses.contactDamageMultiplier(clock.elapsedMs);
    // A full-strength weakened enemy deals 0: no contact at all (no shake, sound or hit window).
    if (baseDamage <= 0) return;
    this.landContactHit(enemy, baseDamage);
  };

  /**
   * A boss skill's hit of `baseDamage` (before the player's cuts) on the player, through the same
   * path as touching: hit window, Counter Attack, DEF and VIT cuts, shake, sound, outcome, reflect.
   * A weakened boss deals less. Ignored after the run ended.
   */
  bossSkillHit(enemy: Enemy, baseDamage: number): void {
    if (this.parts.isRunEnded()) return;
    const weakened =
      baseDamage * enemy.statuses.contactDamageMultiplier(this.parts.clock.elapsedMs);
    if (weakened <= 0) return;
    this.landContactHit(enemy, weakened);
  }

  /** The shared tail of a contact hit: everything after the damage amount is known. */
  private landContactHit(enemy: Enemy, baseDamage: number): void {
    const {
      player,
      clock,
      feel,
      isRunEnded,
      checkOutcome,
      contactDamage,
      tryCounter,
      onContactLanded,
    } = this.parts;
    // A blocked hit (hit window or the test flag) changes nothing and must not start Endure.
    if (!player.canTakeHit(clock.elapsedMs)) return;
    // A block takes no damage and starts no Endure, but the hit window still runs, so the same
    // enemy does not roll again every frame it keeps touching the player.
    if (tryCounter(enemy, clock.elapsedMs)) {
      player.blockHit(clock.elapsedMs);
      checkOutcome();
      return;
    }
    const damage = contactDamage(baseDamage, clock.elapsedMs);
    const landed = player.tryDamage(damage, clock.elapsedMs);
    if (landed) {
      feel.hurtShake();
      getAudio().playSfx('hurt', clock.elapsedMs);
    }
    checkOutcome();
    // A lethal hit reflects nothing: no kills, gems or numbers on the death frame.
    if (landed && !isRunEnded()) onContactLanded(baseDamage, clock.elapsedMs);
  }

  /**
   * Projectile–enemy overlap callback. Phaser's collideGroupVsGroup passes the first group's child,
   * then the second's (World.collideSpriteVsGroup: bodyA.gameObject, bodyB.gameObject), so the
   * arguments are (projectile, enemy). Releasing either body here is safe: separate() skips pairs
   * with a disabled body. Hits on the frame the player dies are dropped.
   */
  readonly onProjectileHit: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback = (
    projectileObject,
    enemyObject,
  ): void => {
    if (this.parts.isRunEnded()) return;
    const projectile = projectileObject as unknown as Projectile;
    const enemy = enemyObject as unknown as Enemy;
    if (!projectile.active || !enemy.active) return;
    // A boss-only bolt flies through regular enemies: no hit is registered, so it keeps going.
    if (!projectileMayHit(projectile.bossOnly, enemy === this.parts.enemies.boss)) return;
    // A bolt hits each enemy life once; a pooled enemy gets a new life id on every spawn.
    if (projectile.hasHit(enemy.lifeId)) return;
    projectile.registerHit(enemy.lifeId);
    this.damageEnemy(enemy, projectile.damage, 'hit', null, projectile.sourceId, 'roll');
  };

  /**
   * Damages `enemy` by `amount` (every skill comes through here). Shows the damage number and the
   * hit flash; on a kill releases the enemy, counts it, and either drops its gem (and rolls a
   * pickup drop) or, for the boss, tells the run (`onBossKilled`) or, for the elite, leaves a chest. Vulnerable raises the amount. A surviving enemy counts a skill hit
   * toward freeze and sleep (`source` 'hit'); ticks never do. Ignored after the run ended or for an
   * inactive enemy. `element` colours the damage number (poison and burn ticks pass theirs).
   * `tallyKey` is the skill id (or status id for a tick) the shown amount is credited to in `tally`.
   * `crit` says how the hit crits (see `CritMode`): a `roll` draws once from the `crits` stream, and
   * only when the chance is above 0, so neutral-stat runs consume no RNG. A crit multiplies the
   * amount by `CRIT.multiplier` last, after vulnerable, and is counted and shown larger.
   */
  readonly damageEnemy = (
    enemy: Enemy,
    rawAmount: number,
    source: DamageSource,
    element: Element | null,
    tallyKey: string,
    crit: CritMode,
  ): void => {
    const { clock, enemies, gems, feel, damageNumbers, isRunEnded, onBossKilled } = this.parts;
    const { onEliteKilled, onRegularKilled, damageDealtFactor } = this.parts;
    if (isRunEnded() || !enemy.active) return;
    const nowMs = clock.elapsedMs;
    // The curse comes first: it cuts what the player dealt, before the target's own factors.
    let amount = rawAmount * damageDealtFactor(nowMs) * enemy.statuses.damageTakenMultiplier(nowMs);
    // The Golden Shell cuts magic skills only: a tick is keyed by its status id, never a skill id.
    if (enemy.brain !== null) {
      amount *= bossDamageTakenFactor(enemy.brain, nowMs, MAGIC_SKILL_IDS.has(tallyKey));
      // Ticks are keyed by status id, so they never count as Punish hits.
      amount *= enemy.breakBar!.damageTakenFactor(nowMs, PUNISH_SKILL_IDS.has(tallyKey));
    }
    const isCrit = this.rollCrit(crit);
    if (isCrit) {
      amount = critAmount(amount, CRIT.multiplier);
      this.recordCrit(tallyKey, amount);
    }
    // The shown amount, overkill included; a hot path: this allocates only on a source's first hit.
    this.tally.add(tallyKey, amount);
    // Before takeDamage: a kill releases the sprite. A killed enemy's flash is cleared on respawn.
    const isBoss = enemy === enemies.boss;
    damageNumbers.show(
      enemy.x,
      enemy.y - enemy.def.radius,
      amount,
      damageNumbers.tintFor(isBoss, element),
      nowMs,
      isCrit,
    );
    feel.flashEnemy(enemy, nowMs);
    if (!enemy.takeDamage(amount)) {
      getAudio().playSfx('hit', nowMs);
      if (source === 'hit') enemy.statuses.onSkillHit(nowMs);
      return;
    }
    const deathX = enemy.x;
    const deathY = enemy.y;
    const xp = enemy.def.xp;
    enemies.kill(enemy);
    this.kills++;
    if (isBoss) {
      // The boss drops no gem; the run clears the stage or wins (the win jingle plays when it ends).
      onBossKilled();
    } else if (enemy === enemies.elite) {
      // The elite drops no gem and no pickup roll: it leaves a treasure chest.
      getAudio().playSfx('kill', nowMs);
      onEliteKilled(deathX, deathY);
    } else {
      getAudio().playSfx('kill', nowMs);
      gems.drop(deathX, deathY, xp * this.parts.gemXpScale());
      onRegularKilled(deathX, deathY);
    }
  };

  /** Whether this hit crits: `sure` always, `roll` by chance (no draw at 0 %), `never` no. */
  private rollCrit(mode: CritMode): boolean {
    if (mode === 'never') return false;
    if (mode === 'sure') return true;
    const chance = this.parts.critChance();
    return chance > 0 && rollsCrit(chance, gameRng('crits').next());
  }

  /** Counts a crit and keeps it as `lastCrit` (one reused object). */
  private recordCrit(sourceId: string, amount: number): void {
    this.crits++;
    this.critRecord.sourceId = sourceId;
    this.critRecord.amount = amount;
    this.lastCrit = this.critRecord;
  }

  /**
   * Records what a skill status or push looked like after the stat scaling (`state().combat`
   * reads it). A knockback goes to `lastPush`, every other status to `lastStatus`.
   */
  recordSkillStatus(status: StatusId, application: StatusApplication): void {
    if (status === 'knockback') {
      this.pushRecord.strengthPx = application.strength;
      this.lastPush = this.pushRecord;
      return;
    }
    this.statusRecord.status = status;
    this.statusRecord.durationMs = application.durationMs;
    this.lastStatus = this.statusRecord;
  }

  /**
   * Puts `status` on `enemy` (the one path for every status source). Returns null after the run
   * ended or for an inactive enemy, else whether it took effect or the enemy is immune.
   */
  applyStatus(
    enemy: Enemy,
    status: StatusId,
    application: StatusApplication,
  ): StatusOutcome | null {
    const { clock, player, enemies, isRunEnded } = this.parts;
    if (isRunEnded() || !enemy.active) return null;
    const target = this.statusTarget;
    target.x = enemy.x;
    target.y = enemy.y;
    target.playerX = player.x;
    target.playerY = player.y;
    target.isBoss = enemy === enemies.boss;
    target.lifeId = enemy.lifeId;
    const nowMs = clock.elapsedMs;
    // Before the status itself: an immune status still fills the bar.
    if (
      enemy.breakBar !== null &&
      enemy.breakBar.fill(STATUS_TUNING.defs[status].breakPower, nowMs)
    ) {
      enemy.statuses.holdBroken(enemy.breakBar.brokenUntilMs);
      // Unconditional: a dash would otherwise move the boss one more frame; no-op outside telegraph / act.
      cancelSkill(enemy.brain!, nowMs);
    }
    return enemy.statuses.apply(status, application, target, nowMs);
  }

  /**
   * Delivers the poison and burn ticks due at `nowMs` (the clock after this frame's advance)
   * through `damageEnemy`. Stops once the run has ended.
   */
  tickStatuses(nowMs: number): void {
    const members = this.parts.enemies.members();
    for (let i = 0; i < members.length; i++) {
      const enemy = members[i]!;
      if (!enemy.active) continue;
      this.deliverTicks(enemy, 'poison', nowMs);
      this.deliverTicks(enemy, 'burn', nowMs);
      if (this.parts.isRunEnded()) return;
    }
  }

  /** Delivers every due tick of one status; stops when the enemy dies or the run ends. */
  private deliverTicks(enemy: Enemy, status: 'poison' | 'burn', nowMs: number): void {
    while (enemy.active && !this.parts.isRunEnded()) {
      const damage = enemy.statuses.takeDueTick(status, nowMs);
      if (damage <= 0) return;
      this.statusTicks++;
      this.damageEnemy(enemy, damage, 'tick', TICK_ELEMENTS[status], status, 'never');
    }
  }
}
