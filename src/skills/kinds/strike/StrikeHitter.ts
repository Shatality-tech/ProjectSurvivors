import Phaser from 'phaser';
import { STRIKE_LOOK_ART } from '../../../data/art';
import { LAUNCH_STRIKE_LOOKS } from '../../../data/skillLooks';
import { MAX_STRIKE_SKILLS, STRIKE_FLASH_MS, STRIKE_MIN_LOOK_PX } from '../../../data/skills';
import type { Enemy } from '../../../enemies/Enemy';
import type { EnemySystem } from '../../../enemies/EnemySystem';
import type { StatusApplication } from '../../../enemies/rules/statusTypes';
import type { Player } from '../../../player/Player';
import { isSkillEnabled } from '../../../run/runOverrides';
import { registerPool } from '../../../shared/poolRegistry';
import { TEXTURE_KEYS } from '../../../shared/textureKeys';
import { swordLookTint, spearLookTint, type HitLookFlags } from '../../rules/passiveLooks';
import { collectSplash, strikeHitCount } from '../../rules/strike';
import {
  findNearestInRange,
  findPriorityOrNearestInRange,
  findToughestInRange,
} from '../../rules/targeting';
import type { OwnedSkill } from '../../SkillLoadout';
import { applyOnHitStatus, type OnHitStatusContext } from '../onHitStatus';
import type { SkillKindBehaviour, StrikeHooks } from '../skillKind';
import { LandingBlasts } from './LandingBlasts';
import { LaunchTrails } from './LaunchTrails';
import { StrikeFinisher } from './StrikeFinisher';
import { StrikeLaunch } from './StrikeLaunch';
import { StrikeLooks, type StrikeAim, type StrikeWeaponLook } from './StrikeLooks';

/**
 * The strike kind (Bash): each owned strike skill, when its cooldown is ready and an enemy is
 * within reach, hits the nearest enemy and every enemy whose edge is within the splash radius of
 * it, all for full damage (a skill with `hitsBySize`, Clashing Spiral, hits only its target, once per hit
 * its size and level give), and flashes an impact image at the target (plus the sword and slash
 * looks of `StrikeLooks`). From the skill's `statusOnHit` level on, every enemy hit rolls the
 * `combat` RNG stream once for its status. A skill with `launch` (Bowling Bash) hands its hits to
 * `StrikeLaunch` instead of splashing. Flashes are preallocated, one per strike slot (the n-th
 * strike skill taken uses flash n).
 */
export class StrikeHitter implements SkillKindBehaviour {
  /** Strikes fired this run by all strike skills together (the hitter is rebuilt per run). */
  firedCount = 0;
  /** Status rolls drawn this run (one per enemy hit once a skill's status level is reached). */
  rolls = 0;
  /** Enemy hits dealt by strike skills this run (one per enemy per hit, splash included). */
  hitCount = 0;
  /** Position of the latest flash, px. */
  lastFlashX = 0;
  lastFlashY = 0;
  /** The sword and slash looks, read by the test API. */
  readonly looks: StrikeLooks;
  /** The dust trails of launch strikes, read by the test API. */
  readonly trails: LaunchTrails;

  private readonly flashes: Phaser.GameObjects.Image[] = [];
  /** Run-clock time until which each flash shows; 0 = hidden. Indexed like `flashes`. */
  private readonly visibleUntilMs = new Float64Array(MAX_STRIKE_SKILLS);
  /** Caller-owned buffer for `collectSplash`, sized to the enemy pool. */
  private readonly splashBuffer: number[];
  /** Built once: the hooks, the reused status application and the player for `applyOnHitStatus`. */
  private readonly statusContext: OnHitStatusContext;
  /** Refilled for every strike and handed to the looks. */
  private readonly aim: StrikeAim = {
    angleDeg: 0,
    targetX: 0,
    targetY: 0,
    splashRadius: 0,
    weapon: 'sword',
    color: 0xffffff,
    flashTint: 0xffffff,
    slashTint: STRIKE_LOOK_ART.slashTint,
    swordTint: 0xffffff,
    jabTint: 0xffffff,
    sizeScale: 1,
  };
  /** The launch half of the strike kind; its counter is read by the test API. */
  readonly launch: StrikeLaunch;
  /** Storm Blast's landing blasts; its counters are read by the test API. */
  readonly landings: LandingBlasts;
  /** The burst and free throws of the spear evolutions; its counters are read by the test API. */
  readonly finisher: StrikeFinisher;
  private visibleCount = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
    private readonly enemies: EnemySystem,
    private readonly hooks: StrikeHooks,
    /** Which passives tint the hit looks; mutated by the skill system, read when a look starts. */
    private readonly lookFlags: HitLookFlags,
  ) {
    const application: StatusApplication = { durationMs: 0, strength: 0, sourceX: 0, sourceY: 0 };
    this.statusContext = { hooks, application, player, result: { rolled: false, outcome: null } };
    for (let slot = 0; slot < MAX_STRIKE_SKILLS; slot++) {
      this.flashes.push(
        scene.add.image(0, 0, TEXTURE_KEYS.strikeFlash).setDepth(1.5).setVisible(false),
      );
    }
    this.looks = new StrikeLooks(scene, player);
    this.trails = new LaunchTrails(scene);
    this.landings = new LandingBlasts(scene, enemies, hooks);
    this.launch = new StrikeLaunch(player, enemies, hooks, this.landings);
    this.finisher = new StrikeFinisher(enemies, hooks, hooks.freeThrower);
    this.splashBuffer = new Array<number>(enemies.members().length).fill(0);
    registerPool({
      name: 'strikeFlashes',
      active: () => this.visibleCount,
      total: () => MAX_STRIKE_SKILLS,
    });
  }

  /** Adds the trail pool to the registry; called by the scene after every other pool exists. */
  registerPools(): void {
    this.trails.registerPools();
  }

  /** Adds the spear evolution looks' pools; called after every other kind module's pools, before the cast looks (which stay the last two). */
  registerEvolutionPools(): void {
    this.looks.registerPools();
    this.landings.registerPools();
  }

  updateBeforePhysics(): void {
    // Strikes land after physics (see updateAfterPhysics).
  }

  /** Runs every owned strike skill in the order taken. Stops once the run has ended. No allocation. */
  updateAfterPhysics(skills: readonly OwnedSkill[], tickedFrames: number, nowMs: number): void {
    let slot = 0;
    for (let i = 0; i < skills.length; i++) {
      const skill = skills[i]!;
      if (skill.def.kind !== 'strike') continue;
      if (this.hooks.isRunEnded()) return;
      this.updateSlot(slot, skill, tickedFrames, nowMs);
      slot++;
    }
    if (!this.hooks.isRunEnded()) this.landings.update(nowMs);
    this.refreshVisibleCount(nowMs);
    this.looks.refreshCounts(nowMs);
    this.trails.update(nowMs);
  }

  onSkillAdded(): void {
    // A new strike skill starts with its flash hidden and its cooldown ready.
  }

  onSkillRemoved(): void {
    // Nothing is kept per skill by id: slots follow the loadout order, and the evolution hides the looks.
  }

  onSkillLevelChanged(): void {
    // Reach, splash and damage are read from the skill's stats on every strike.
  }

  /** Hides every flash and cancels its fade (the run ended). */
  hideEffects(): void {
    for (let slot = 0; slot < MAX_STRIKE_SKILLS; slot++) {
      this.visibleUntilMs[slot] = 0;
      this.flashes[slot]!.setVisible(false);
    }
    this.visibleCount = 0;
    this.looks.hide();
    this.trails.hide();
    this.landings.hideEffects();
  }

  /** Called from the scene's SHUTDOWN (plain images do not destroy themselves). */
  destroy(): void {
    for (let slot = 0; slot < MAX_STRIKE_SKILLS; slot++) this.flashes[slot]!.destroy();
    this.looks.destroy();
    this.trails.destroy();
    this.landings.destroy();
  }

  /** Number of impact flashes currently showing. */
  visibleFlashCount(): number {
    return this.visibleCount;
  }

  /**
   * One strike skill's frame: strikes on a ticked frame when enabled and ready, then fades its
   * flash and animates its looks on the run clock (so they freeze with the pause).
   */
  private updateSlot(slot: number, skill: OwnedSkill, tickedFrames: number, nowMs: number): void {
    if (tickedFrames > 0 && isSkillEnabled(skill.def.id) && skill.cooldown.isReady(nowMs)) {
      this.tryStrike(slot, skill, nowMs);
    }
    const flash = this.flashes[slot]!;
    const visibleUntilMs = this.visibleUntilMs[slot]!;
    if (nowMs < visibleUntilMs) {
      flash.setAlpha((visibleUntilMs - nowMs) / STRIKE_FLASH_MS).setVisible(true);
    } else {
      flash.setVisible(false);
    }
    this.looks.update(slot, nowMs);
  }

  /** Hits the nearest enemy in reach plus its splash. With nothing in reach the cooldown stays ready. */
  private tryStrike(slot: number, skill: OwnedSkill, nowMs: number): void {
    if (skill.def.launch !== null) {
      this.tryLaunchStrike(slot, skill, nowMs);
      return;
    }
    const stats = skill.stats;
    const targets = this.enemies.members();
    const targetIndex = this.pickTarget(skill, targets);
    if (targetIndex < 0) return;
    this.fireCooldown(skill, nowMs);
    const target = targets[targetIndex]!;
    // A strike without splash (Clashing Spiral) still shows a flash and slash at a minimum size.
    this.fillAim(skill, target, this.lookRadiusOf(skill));
    this.applyPassiveTints();
    // Splash is collected before any damage, from the positions at strike time.
    const splashCount =
      stats.area > 0 ? collectSplash(targetIndex, targets, stats.area, this.splashBuffer) : 0;
    this.finisher.plan(skill, targetIndex, target);
    // Each hit is its own damage event; an earlier hit that kills the target drops the rest.
    const hitsOnTarget = strikeHitCount(skill.def.hitsBySize, target.def.size, stats.count);
    for (let hit = 0; hit < hitsOnTarget && target.active && !this.hooks.isRunEnded(); hit++) {
      this.hitAndRoll(target, skill);
      this.finisher.afterHit(skill);
    }
    for (let i = 0; i < splashCount && !this.hooks.isRunEnded(); i++) {
      this.hitAndRoll(targets[this.splashBuffer[i]!]!, skill);
    }
    this.finisher.execute(skill);
    // A boss kill just ended the run: no flash on the frozen end frame.
    if (this.hooks.isRunEnded()) return;
    this.showImpact(slot, skill, nowMs);
  }

  /**
   * A launch strike (Bowling Bash): `StrikeLaunch` plans the targets and paths, the cooldown
   * starts, then the damage, launches and pushes land and the tinted impact and dust trails show.
   */
  private tryLaunchStrike(slot: number, skill: OwnedSkill, nowMs: number): void {
    if (this.launch.plan(skill) === 0) return;
    this.fireCooldown(skill, nowMs);
    // Read before the hits: a kill releases the sprite.
    const look = LAUNCH_STRIKE_LOOKS[skill.def.id] ?? LAUNCH_STRIKE_LOOKS.bowlingBash!;
    this.fillAim(skill, this.launch.targetOf(0), look.baseRadiusPx);
    this.aim.flashTint = look.tint;
    this.aim.slashTint = look.tint;
    this.aim.sizeScale = look.scale;
    this.applyPassiveTints();
    this.launch.execute(skill, nowMs);
    if (this.hooks.isRunEnded()) return;
    this.showImpact(slot, skill, nowMs);
    this.trails.startAll(slot, nowMs, this.launch);
  }

  /** The enemy in reach the skill's target rule picks, or -1 for none. */
  private pickTarget(skill: OwnedSkill, targets: readonly Enemy[]): number {
    const { x, y } = this.player;
    const range = skill.stats.range;
    switch (skill.def.targetRule) {
      case 'toughest':
        return findToughestInRange(x, y, targets, range, this.enemies.bossIndex);
      case 'bossFirst':
        return findPriorityOrNearestInRange(x, y, targets, range, this.enemies.bossIndex);
      case 'nearest':
        return findNearestInRange(x, y, targets, range);
    }
  }

  /**
   * The radius the flash and slash are drawn at: the splash area (at least `STRIKE_MIN_LOOK_PX`, so
   * a strike without splash still shows), or the finisher's burst radius for the drill.
   */
  private lookRadiusOf(skill: OwnedSkill): number {
    if (skill.def.look === 'drill' && skill.def.finisher !== null) {
      return skill.def.finisher.radiusPx;
    }
    return Math.max(skill.stats.area, STRIKE_MIN_LOOK_PX);
  }

  private fireCooldown(skill: OwnedSkill, nowMs: number): void {
    skill.cooldown.tryFire(nowMs);
    this.firedCount++;
    this.hooks.onCast(skill.def, nowMs);
  }

  /** Fills the shared look aim for a strike on `target`, with the plain (untinted, full size) look. */
  private fillAim(skill: OwnedSkill, target: Enemy, splashRadius: number): void {
    const aim = this.aim;
    aim.angleDeg = Phaser.Math.RadToDeg(
      Math.atan2(target.y - this.player.y, target.x - this.player.x),
    );
    aim.targetX = target.x;
    aim.targetY = target.y;
    aim.splashRadius = splashRadius;
    aim.weapon = this.weaponLookOf(skill);
    aim.color = skill.def.color;
    aim.flashTint = 0xffffff;
    aim.slashTint = STRIKE_LOOK_ART.slashTint;
    aim.sizeScale = 1;
  }

  /**
   * Aura Blade tints the sword looks (chop, swing, slash streaks) and Enchant Blade the spear jab
   * and its streaks. Runs once per strike, after the aim is final; drill and flurry keep their own colours.
   */
  private applyPassiveTints(): void {
    const aim = this.aim;
    aim.swordTint = aim.flashTint;
    aim.jabTint = aim.color;
    if (aim.weapon === 'sword' || aim.weapon === 'chop') {
      aim.swordTint = swordLookTint(aim.flashTint, this.lookFlags);
      aim.slashTint = swordLookTint(aim.slashTint, this.lookFlags);
    } else if (aim.weapon === 'jab') {
      aim.jabTint = spearLookTint(aim.color, this.lookFlags);
      aim.slashTint = spearLookTint(aim.slashTint, this.lookFlags);
    }
  }

  /** `chop` for Bash, `drill` / `flurry` for the evolutions, else a jab for a spear strike and a sword swing for the rest. */
  private weaponLookOf(skill: OwnedSkill): StrikeWeaponLook {
    if (skill.def.look === 'chop') return 'chop';
    if (skill.def.look === 'drill' || skill.def.look === 'flurry') return skill.def.look;
    return skill.def.tags.families.includes('spear') ? 'jab' : 'sword';
  }

  /** Shows the impact flash at the aim's target and starts the sword and slash looks. */
  private showImpact(slot: number, skill: OwnedSkill, nowMs: number): void {
    const aim = this.aim;
    this.lastFlashX = aim.targetX;
    this.lastFlashY = aim.targetY;
    // Every strike skill's `radius` is the shared flash texture's (drawn once, for Bash).
    this.flashes[slot]!.setPosition(aim.targetX, aim.targetY)
      .setTint(aim.flashTint)
      .setScale((aim.splashRadius * aim.sizeScale) / skill.def.radius);
    this.visibleUntilMs[slot] = nowMs + STRIKE_FLASH_MS;
    this.looks.start(slot, nowMs, aim);
  }

  /**
   * Damages one enemy, then applies the skill's on-hit status to it (rolling if the status is not
   * certain). The roll is drawn (and counted) even when the hit killed the enemy, so the `combat`
   * sequence depends only on hit order.
   */
  private hitAndRoll(enemy: Enemy, skill: OwnedSkill): void {
    this.hitCount++;
    this.hooks.hitEnemy(enemy, skill.stats.damage, skill.def.id);
    // A boss kill just ended the run: no roll on the frozen end frame.
    if (this.hooks.isRunEnded()) return;
    if (applyOnHitStatus(enemy, skill, this.statusContext).rolled) this.rolls++;
  }

  private refreshVisibleCount(nowMs: number): void {
    let count = 0;
    for (let slot = 0; slot < MAX_STRIKE_SKILLS; slot++) {
      if (nowMs < this.visibleUntilMs[slot]!) count++;
    }
    this.visibleCount = count;
  }
}
