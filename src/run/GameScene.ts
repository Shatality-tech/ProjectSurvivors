import Phaser from 'phaser';
import { getAudio } from '../audio/AudioDirector';
import { RunAudioCues } from '../audio/RunAudioCues';
import { BOSS_NAMES } from '../data/bosses';
import type { CardId } from '../data/cards';
import { CHARACTERS } from '../data/characters';
import { STAGES } from '../data/stages';
import { WORLD } from '../data/world';
import type { Enemy } from '../enemies/Enemy';
import { EnemySystem } from '../enemies/EnemySystem';
import type { StatusApplication, StatusId, StatusOutcome } from '../enemies/rules/statusTypes';
import { Spawner } from '../enemies/Spawner';
import { DamageNumberSystem } from '../feel/DamageNumberSystem';
import { FeelSystem } from '../feel/FeelSystem';
import { ChargeLookSystem } from '../feel/ChargeLookSystem';
import { StatusLookSystem } from '../feel/StatusLookSystem';
import { Player } from '../player/Player';
import { PlayerController } from '../player/PlayerController';
import { contactDamageFactor, contactHitDamage } from '../player/rules/defense';
import { GemSystem } from '../progression/GemSystem';
import { PickupEffects } from '../progression/PickupEffects';
import { PickupSystem } from '../progression/PickupSystem';
import { EvolutionTracker } from '../progression/EvolutionTracker';
import { PassiveSystem } from '../progression/PassiveSystem';
import { ProgressionSystem } from '../progression/ProgressionSystem';
import type { StatId } from '../progression/rules/stats';
import { StatSystem } from '../progression/StatSystem';
import { getStatsOverride } from './runOverrides';
import { chosenCharacter } from '../shared/characterChoice';
import { getLaunchOptions } from '../shared/launchOptions';
import { getStartLevel } from '../shared/startLevel';
import { EVOLUTIONS } from '../data/evolutions';
import { END_SCREEN_DAMAGE } from '../data/ui';
import { SLOT_CAPS, UPGRADES } from '../data/upgrades';
import { passiveEntries, secondsLeft } from '../ui/rules/hudText';
import { totalXpToReach } from '../progression/rules/xpCurve';
import { SCENE_KEYS } from '../shared/sceneKeys';
import { Hud, type HudValues } from '../ui/Hud';
import { StageBanner } from '../ui/StageBanner';
import { PassiveLooks } from '../skills/PassiveLooks';
import { SkillSystem } from '../skills/SkillSystem';
import { CombatSystem } from './CombatSystem';
import { createSkillHooks } from './skillHooks';
import { createPauseState, type PauseReason, type PauseState } from './rules/pauseState';
import { damageSourceName } from './damageSources';
import { formatDamageRows, type DamageTally } from './rules/damageTally';
import { createRunClock, FRAME_MS, type RunClock } from './rules/runClock';
import { decideOutcome, type RunOutcome } from './rules/runOutcome';
import type { RunSummary } from './rules/runSummary';
import { ScrollingGround } from './ScrollingGround';
import { BossSkillSystem } from '../enemies/BossSkillSystem';
import { FireWallSystem } from '../enemies/FireWallSystem';
import { WaveEventSystem } from '../enemies/WaveEventSystem';
import { BossLooks } from '../feel/BossLooks';
import { FireWallLooks } from '../feel/FireWallLooks';
import { PlayerStatusLooks } from '../feel/PlayerStatusLooks';
import { TelegraphSystem } from '../feel/TelegraphSystem';
import { StageSystem } from './StageSystem';

/**
 * One run, from the first frame to the GameOver overlay. Builds every part of the run in a fixed
 * order (creation order is part of determinism), runs the frame in a fixed order, and owns the
 * single pause path and the run end. Game rules live in the systems and their `rules/`.
 *
 * Public fields are read by the overlays and by `debug/` (test hooks, bench).
 */
export class GameScene extends Phaser.Scene {
  clock!: RunClock;
  player!: Player;
  enemies!: EnemySystem;
  skills!: SkillSystem;
  gems!: GemSystem;
  feel!: FeelSystem;
  damageNumbers!: DamageNumberSystem;
  statusLooks!: StatusLookSystem;
  chargeLooks!: ChargeLookSystem;
  /** Pooled ground markers of boss skills. */
  telegraphs!: TelegraphSystem;
  /** Runs the boss's skill machine and applies its effects. */
  bossSkills!: BossSkillSystem;
  /** The boss's glow (shell, Power Up). */
  bossLooks!: BossLooks;
  /** The Fire Walls on the field: placement, expiry and the burn on touch. */
  fireWalls!: FireWallSystem;
  /** The flame pillars of the Fire Walls. */
  fireWallLooks!: FireWallLooks;
  /** The icon row above the player and the burn tint. */
  playerStatusLooks!: PlayerStatusLooks;
  /** The temporary looks of Spear Dynamo, Dragon Training and Tension Relax on the player. */
  passiveLooks!: PassiveLooks;
  progression!: ProgressionSystem;
  passives!: PassiveSystem;
  /** Floor pickups and treasure chests (pools, drops, collection). */
  pickups!: PickupSystem;
  /** What collected pickups do, and the Awakening Potion and Battle Manual timers. */
  pickupEffects!: PickupEffects;
  /** Stat points, values and effects (disabled for a class without stats). */
  stats!: StatSystem;
  evolutions!: EvolutionTracker;
  /** The single pause mechanism: level-up, Esc and tab blur all go through it. */
  pauseState!: PauseState;
  hud!: Hud;
  /** Set when the run ends; null while it is running. */
  runSummary: RunSummary | null = null;

  /** Hit resolution; read by `debug/` for the crit and scaled status records. */
  combat!: CombatSystem;
  /** The stage engine: current stage, its boss and enrage, the transition to the next. */
  stages!: StageSystem;
  /** Runs the stage's scripted wave events (closing ring, crossing swarm). */
  waveEvents!: WaveEventSystem;
  /** The "Stage clear" / stage name banner. */
  stageBanner!: StageBanner;
  /** The scrolling floor; read by `debug/` for the ground texture. */
  ground!: ScrollingGround;
  private controller!: PlayerController;
  private spawner!: Spawner;
  private audioCues!: RunAudioCues;
  /** Reused every frame by refreshHud (no allocation in update). */
  private readonly hudValues: HudValues = {
    elapsedMs: 0,
    hp: 0,
    maxHp: 1,
    level: 1,
    xp: 0,
    xpToNext: 1,
    kills: 0,
    stageName: '',
    awakeningSeconds: 0,
    battleManualSeconds: 0,
    boss: { visible: false, name: '', hpFraction: 0, breakFraction: 0, broken: false },
  };
  /** The first update() runs in the same step as create(); it is skipped so frame 1 is a full frame. */
  private skipNextUpdate = true;
  private runEnded = false;

  constructor() {
    super(SCENE_KEYS.game);
  }

  /**
   * Runs on every (re)start. Phaser reuses this instance on restart and does not rerun field
   * initialisers, so every per-run field is reset here.
   */
  create(): void {
    this.clock = createRunClock();
    this.skipNextUpdate = true;
    this.runSummary = null;
    this.runEnded = false;
    const audio = getAudio();
    audio.resetRun();
    audio.playMusic(STAGES[0]!.music);

    const camera = this.cameras.main;
    this.ground = new ScrollingGround(this, camera, STAGES[0]!.ground);
    this.player = new Player(this, 0, 0, CHARACTERS[chosenCharacter()]).setDepth(1);
    this.controller = new PlayerController(this, this.player);
    this.controller.update(this.clock.elapsedMs);
    camera.startFollow(this.player, false, 1, 1);
    // NEAREST sprites at a fractional scroll shimmer against the whole-pixel ground; render only.
    camera.setRoundPixels(true);
    this.ground.followCamera();

    this.createSystems(camera);
    this.createColliders();

    this.hud = new Hud(this);
    // The first update() is skipped and tests read the HUD before any step, so fill it now.
    this.refreshLoadout();
    this.refreshHud();
    this.listenForInputAndShutdown();
    this.applyStartLevel();
  }

  /**
   * Dev start level: grants the XP of levels 1..N-1 at once, so the run opens on level N with N-1
   * level-ups queued (the overlay opens before the first step). Needs the HUD, so it runs last in
   * `create`.
   */
  private applyStartLevel(): void {
    const startLevel = getStartLevel();
    if (startLevel > 1) this.grantXp(totalXpToReach(startLevel));
  }

  /** Enemies killed this run. */
  get kills(): number {
    // Undefined until the first create(); debug readers may ask earlier.
    return (this.combat as CombatSystem | undefined)?.kills ?? 0;
  }

  /** Poison and burn ticks delivered this run. */
  get statusTicks(): number {
    return (this.combat as CombatSystem | undefined)?.statusTicks ?? 0;
  }

  /** Applies a status to an enemy through combat; null after the run ended or for an inactive enemy. */
  applyStatus(
    enemy: Enemy,
    status: StatusId,
    application: StatusApplication,
  ): StatusOutcome | null {
    return this.combat.applyStatus(enemy, status, application);
  }

  /** Current player level. */
  get level(): number {
    return this.progression.progression.level;
  }

  /**
   * Adds XP, banks a stat point per level gained and opens the level-up overlay if that gained a
   * level. Called for collected gems and by the `__test.grantXp` hook.
   */
  grantXp(amount: number): void {
    const levelBefore = this.level;
    const levelUpPending = this.progression.addXp(amount);
    // One stat point per level gained, banked in the same call (a multi-level grant banks several).
    const levelsGained = this.level - levelBefore;
    this.stats.bank(levelsGained);
    // An open stat row or pause view shows the points, so tell it.
    if (levelsGained > 0) this.events.emit('stats-changed');
    // Game may pause before its update() runs again, so refresh the HUD now.
    this.refreshHud();
    if (levelUpPending) this.pauseRun('levelUp');
  }

  /**
   * The only resume path. Called by the overlays. XP granted while the Esc pause was open can
   * leave level-ups pending, so those re-open the level-up overlay straight away.
   */
  resumeRun(reason: PauseReason): void {
    if (!this.pauseState.resume(reason)) return;
    this.scene.stop(reason === 'levelUp' ? SCENE_KEYS.levelUp : SCENE_KEYS.pause);
    this.scene.resume();
    if (this.progression.isPickOpen()) this.pauseRun('levelUp');
  }

  /**
   * Applies level-up card `index` (from the LevelUp scene or `__test.pickUpgrade`). Error unless a
   * level-up (or chest pick) is open; RangeError for a bad index. More pending picks keep the
   * overlay open with new cards; otherwise the run resumes.
   */
  chooseUpgrade(index: number): void {
    if (this.pauseState.reason !== 'levelUp') throw new Error('No level-up is open');
    const moreToPick = this.progression.choose(index);
    getAudio().playSfx('select', this.clock.elapsedMs);
    if (moreToPick) {
      this.events.emit('choices-changed');
      // The overlay switched to an MVP chest pick: same cue as opening a level-up.
      if (this.progression.isMvpPick) getAudio().playSfx('levelUp', this.clock.elapsedMs);
    } else this.resumeRun('levelUp');
    // Game is paused, so its update() will not refresh the HUD.
    this.refreshLoadout();
    this.refreshHud();
  }

  /**
   * Level-up reroll (overlay key/button or `__test.rerollUpgrades`). Error unless a level-up is
   * open. False when no reroll is left; otherwise the cards are redrawn and the overlay refreshes.
   */
  rerollUpgrades(): boolean {
    if (this.pauseState.reason !== 'levelUp') throw new Error('No level-up is open');
    return this.announceChoicesChanged(this.progression.reroll());
  }

  /**
   * Banishes the entry on normal card `index` and replaces that card. Error unless a level-up is
   * open; false when refused (Heal, bad index, none left).
   */
  banishUpgrade(index: number): boolean {
    if (this.pauseState.reason !== 'levelUp') throw new Error('No level-up is open');
    return this.announceChoicesChanged(this.progression.banish(index));
  }

  /**
   * Spends a stat point on `id` (overlay button, keys 5-0 or `__test.spendStat`). Error unless a
   * level-up is open. False, changing nothing, when unaffordable, during a chest pick or when the
   * class has no stats.
   * A raise refreshes the HUD (VIT can change HP) and tells the overlay; one that reaches a
   * stat step (10, 20, ...) calls it out over the player.
   */
  spendStat(id: StatId): boolean {
    if (this.pauseState.reason !== 'levelUp') throw new Error('No level-up is open');
    // A treasure chest and an MVP chest give no stat point and hide the stat row.
    if (this.progression.isChestPick || this.progression.isMvpPick) return false;
    const stepsBefore = this.stats.effects.steps[id];
    if (!this.stats.raise(id)) return false;
    // Reaching a multiple of 10 shows the step over the player (`STR 10!`).
    if (this.stats.effects.steps[id] > stepsBefore) {
      this.skills.castLooks.showText(
        `${id.toUpperCase()} ${this.stats.values![id]}!`,
        this.clock.elapsedMs,
      );
    }
    // Game is paused, so its update() will not refresh the HUD.
    this.refreshHud();
    this.events.emit('stats-changed');
    return true;
  }

  /**
   * Test override of the stat values (null = the class's own); applied at once, kept across
   * restarts by `runOverrides`. Ignored by a class without stats.
   */
  applyStatsOverride(): void {
    this.stats.setBaseOverride(getStatsOverride());
    this.refreshHud();
    this.events.emit('stats-changed');
  }

  /** After a successful reroll or banish: select sound and overlay refresh. Passes `changed` on. */
  private announceChoicesChanged(changed: boolean): boolean {
    if (!changed) return false;
    getAudio().playSfx('select', this.clock.elapsedMs);
    this.events.emit('choices-changed');
    return true;
  }

  /** The run's damage tally, read-only (the test API reads it live). */
  get damageTally(): DamageTally {
    return this.combat.tally;
  }

  /**
   * Rewrites the HUD's skills and passives list and tells the looks which passive evolutions are
   * owned. Allocates: run start and after picks only.
   */
  refreshLoadout(): void {
    const flags = this.skills.hitLookFlags;
    flags.auraBlade = this.evolutions.ownsEvolution('auraBlade');
    flags.enchantBlade = this.evolutions.ownsEvolution('enchantBlade');
    this.passiveLooks.setOwned({
      spearDynamo: this.evolutions.ownsEvolution('spearDynamo'),
      dragonTraining: this.evolutions.ownsEvolution('dragonTraining'),
      tensionRelax: this.evolutions.ownsEvolution('tensionRelax'),
    });
    const usage = this.progression.slotUsage();
    const evolvedPassiveNames: Record<string, string> = {};
    for (const owned of this.evolutions.owned()) {
      const evolution = EVOLUTIONS[owned.id];
      if (evolution.kind === 'passive') {
        const base = owned.originals[0];
        if (base === undefined) throw new Error(`Passive evolution has no base: ${owned.id}`);
        evolvedPassiveNames[base] = evolution.name;
      }
    }
    this.hud.showLoadout({
      skills: this.skills.loadout.ownedEntries(),
      passives: passiveEntries(
        UPGRADES.filter((upgrade) => upgrade.kind === 'passive'),
        this.passives.levels(),
        evolvedPassiveNames,
      ),
      activeSlots: { used: usage.active, cap: SLOT_CAPS.active },
      passiveSlots: { used: usage.passive, cap: SLOT_CAPS.passive },
    });
  }

  /**
   * One frame of the run, after physics. Order: clock → player burn ticks → outcome → skills → regeneration → status
   * ticks → boss skills → fire walls → stages → effects → spawns → sounds → gems/XP → HUD. Each `runEnded` check stops the frame at the point the run ended.
   */
  override update(_time: number, delta: number): void {
    if (this.skipNextUpdate) {
      this.skipNextUpdate = false;
      return;
    }
    if (this.runEnded) return;
    const tickedFrames = this.clock.advance(delta);
    // Right after the clock: an Awakening or Manual that ended must be off before skills fire and gems are credited.
    this.pickupEffects.update();
    // Burn ticks go straight to HP; a burn death ends the run this frame.
    this.player.takeStatusTicks(this.clock.elapsedMs);
    this.checkOutcome();
    // No spawns or pickups on the frame the run ended.
    if (this.runEnded) return;
    this.skills.updateAfterPhysics(tickedFrames, this.clock.elapsedMs);
    // A boss kill by an orbit or nova skill ends the run (last stage) or clears the stage.
    if (this.runEnded) return;
    this.player.regenerate(tickedFrames * FRAME_MS, this.clock.elapsedMs);
    this.combat.tickStatuses(this.clock.elapsedMs);
    // A poison or burn tick can kill the boss.
    if (this.runEnded) return;
    // After the status ticks (a stun this frame cancels before it hits), before the stage flow.
    this.bossSkills.update(this.clock.elapsedMs, tickedFrames);
    if (this.runEnded) return;
    // After the boss machine: a wall placed this frame burns this frame.
    this.fireWalls.update(this.clock.elapsedMs);
    // After the status ticks, so a boss kill by any source this frame clears the stage this frame.
    this.stages.update(this.clock.frames);
    this.feel.update(this.clock.elapsedMs);
    this.damageNumbers.update(this.clock.elapsedMs);
    this.spawner.update(tickedFrames, this.clock.frames, this.stages);
    this.audioCues.update(this.clock.elapsedMs);
    // After physics and the runEnded check: a death in the same frame wins over a level-up.
    this.gems.update(tickedFrames);
    const collectedXp = this.gems.collect();
    if (collectedXp > 0) {
      this.creditGemXp(collectedXp);
    }
    // After the gems: a vacuum collected this frame starts them flying from the next frame on.
    this.pickups.collect();
    this.refreshHud();
  }

  /** Picks up gem XP: the pickup sound, INT's bonus, then the Battle Manual's (both gem XP only), then `grantXp`. */
  private creditGemXp(xp: number): void {
    getAudio().playSfx('pickup', this.clock.elapsedMs);
    // The bonuses apply to gem XP only (grantXp and the start level are not boosted).
    this.grantXp(this.pickupEffects.boostGemXp(this.stats.xpGain.apply(xp)));
  }

  /**
   * A treasure chest opened: queues its pick (after any pending level-ups) and opens the level-up
   * overlay, or refreshes it when it is already open.
   */
  private openChest(): void {
    this.progression.queueChestPick();
    if (this.pauseState.reason === 'levelUp') this.events.emit('choices-changed');
    else this.pauseRun('levelUp');
  }

  /**
   * Puts the run in stage `index` right now (`__test.setStage`): a clean jump, so every pickup and
   * chest goes and the pickup timers end (a stage clear keeps them). RangeError unless
   * 1..STAGES.length. Refreshes the HUD, because the run may be asleep between steps.
   */
  jumpToStage(index: number): void {
    this.stages.jumpTo(index);
    this.bossSkills.reset();
    this.bossLooks.hide();
    this.clearFireWallsAndStatuses();
    this.pickups.releaseAll();
    this.pickupEffects.reset();
    this.refreshHud();
  }

  /**
   * The MVP chest of a stage boss opens (the clear phase ended): queues its card pick and opens
   * the level-up overlay, or refreshes it when it is already open.
   */
  private openMvpChest(bossCard: CardId): void {
    this.progression.openMvpChest(bossCard);
    // The chest may have applied evolutions, so the loadout and HUD change while paused.
    this.refreshLoadout();
    this.refreshHud();
    // An empty offer (every card owned) resolves at once and opens nothing.
    if (!this.progression.isPickOpen()) return;
    if (this.pauseState.reason === 'levelUp') this.events.emit('choices-changed');
    else this.pauseRun('levelUp');
  }

  /** Drops a pending MVP pick (a stage jump): closes the overlay and resumes if nothing else is pending. */
  private dropMvpPick(): void {
    this.progression.dropMvpPicks();
    if (this.pauseState.reason !== 'levelUp') return;
    if (this.progression.isPickOpen()) this.events.emit('choices-changed');
    else this.resumeRun('levelUp');
  }

  /** Removes the Fire Walls and every player status, and hides their looks (stage clear, stage jump). */
  private clearFireWallsAndStatuses(): void {
    this.fireWalls.releaseAll();
    this.player.clearStatuses();
    this.fireWallLooks.hide();
    this.playerStatusLooks.hide();
  }

  /** Builds the run's systems. The order fixes pool registration and RNG use; keep it. */
  private createSystems(camera: Phaser.Cameras.Scene2D.Camera): void {
    const options = getLaunchOptions();
    this.enemies = new EnemySystem(this, this.player, options.enemyPoolSize, this.clock);
    // No pool and no RNG, so creating it here changes nothing else's order.
    this.fireWalls = new FireWallSystem(this.player, this.enemies);
    this.feel = new FeelSystem(camera, this.enemies);
    this.damageNumbers = new DamageNumberSystem(this);
    this.statusLooks = new StatusLookSystem(this, this.enemies);
    this.chargeLooks = new ChargeLookSystem(this, this.enemies);
    // Before the skills' pools: the cast circle and call-out stay the last two registry entries.
    this.telegraphs = new TelegraphSystem(this);
    this.fireWallLooks = new FireWallLooks(this, this.fireWalls);
    this.playerStatusLooks = new PlayerStatusLooks(this, this.player);
    this.bossLooks = new BossLooks(this, this.enemies);
    this.spawner = new Spawner(this.enemies);
    this.skills = new SkillSystem(
      this,
      this.player,
      this.enemies,
      options.projectilePoolSize,
      createSkillHooks({
        combat: () => this.combat,
        statEffects: () => this.stats.effects,
        feel: this.feel,
        clock: this.clock,
        isRunEnded: () => this.runEnded,
      }),
    );
    this.gems = new GemSystem(this, this.player, WORLD.gemPoolSize);
    // No pool and no RNG, so creating the stage parts here leaves everything else's order as is.
    this.stageBanner = new StageBanner(this);
    this.waveEvents = new WaveEventSystem(this.enemies, this.player, this.stageBanner);
    this.stages = new StageSystem({
      clock: this.clock,
      enemies: this.enemies,
      gems: this.gems,
      spawner: this.spawner,
      waveEvents: this.waveEvents,
      ground: this.ground,
      banner: this.stageBanner,
      onFieldCleared: () => this.clearFireWallsAndStatuses(),
      creditGemXp: (xp) => this.creditGemXp(xp),
      openMvpChest: (bossCard) => this.openMvpChest(bossCard),
      isMvpPickPending: () => this.progression.pendingMvpPicks > 0,
      dropMvpPick: () => this.dropMvpPick(),
    });
    this.bossSkills = new BossSkillSystem({
      enemies: this.enemies,
      player: this.player,
      telegraphs: this.telegraphs,
      fireWalls: this.fireWalls,
      currentMaxAlive: (tickedFrames) => this.stages.currentMaxAlive(tickedFrames),
      hitPlayer: (boss, damage) => this.combat.bossSkillHit(boss, damage),
      isRunEnded: () => this.runEnded,
    });
    this.passiveLooks = new PassiveLooks(this, this.player);
    // Before the skills' own pools: those stay the last two entries of the pool registry.
    this.pickups = new PickupSystem(this, this.player, {
      applyPickup: (kind) => this.pickupEffects.apply(kind),
      openChest: () => this.openChest(),
    });
    // After every other pool, so the registry order (and the overlay and state listing) is unchanged.
    this.skills.registerPools();
    this.pickupEffects = new PickupEffects({
      clock: this.clock,
      player: this.player,
      gems: this.gems,
      loadout: this.skills.loadout,
      castLooks: this.skills.castLooks,
    });
    this.combat = new CombatSystem({
      clock: this.clock,
      player: this.player,
      enemies: this.enemies,
      gems: this.gems,
      feel: this.feel,
      damageNumbers: this.damageNumbers,
      isRunEnded: () => this.runEnded,
      checkOutcome: () => this.checkOutcome(),
      onBossKilled: () => {
        this.stages.onBossKilled();
        this.checkOutcome();
      },
      contactDamage: (baseDamage, nowMs) =>
        contactHitDamage(
          baseDamage,
          contactDamageFactor(
            this.player.character.stats.contactDamageTaken,
            this.skills.onContactHit(nowMs),
          ),
          this.stats.effects.contactDamageCut,
        ),
      tryCounter: (enemy, nowMs) => this.skills.onContactAttempt(enemy, nowMs),
      onContactLanded: (rawDamage, nowMs) => this.skills.onContactLanded(rawDamage, nowMs),
      damageDealtFactor: (nowMs) => this.player.statuses.damageDealtFactor(nowMs),
      critChance: () => this.stats.effects.critChance,
      gemXpScale: () => this.stages.def.gemXpScale,
      onEliteKilled: (x, y) => this.pickups.drop('chest', x, y),
      onRegularKilled: (x, y) => this.pickups.rollKillDrop(x, y),
    });
    this.evolutions = new EvolutionTracker(this.player.character.evolutions);
    // No pool and no RNG, so creating it here leaves the creation order of everything else as is.
    this.stats = new StatSystem(this.player.character, getStatsOverride());
    this.passives = new PassiveSystem(this.player, this.skills.loadout, this.gems, this.evolutions);
    this.progression = new ProgressionSystem(
      this.skills.loadout,
      this.passives,
      this.player,
      this.evolutions,
    );
    // First apply only for a class with stats: a Wizard run gets no extra setModifiers at frame 0.
    if (this.stats.enabled) this.passives.setStatEffects(this.stats.effects);
    this.stats.onChange((effects) => this.passives.setStatEffects(effects));
    this.pauseState = createPauseState();
    this.audioCues = new RunAudioCues(this.skills, this.enemies);
  }

  /**
   * The Arcade World is rebuilt on restart, so colliders are created here and never cached.
   * Creation order is fixed for determinism: player–enemy overlap, enemy self-collider, then
   * projectile–enemy overlap. Created after the systems (they need CombatSystem's callbacks);
   * no system constructor adds physics colliders, so nothing is registered before these.
   */
  private createColliders(): void {
    this.physics.add.overlap(this.player, this.enemies.group, this.combat.onEnemyContact);
    if (getLaunchOptions().separation === 'arcade') {
      this.physics.add.collider(
        this.enemies.group,
        this.enemies.group,
        undefined,
        this.enemies.shouldSeparate,
      );
    }
    this.physics.add.overlap(
      this.skills.projectiles.group,
      this.enemies.group,
      this.combat.onProjectileHit,
    );
  }

  private listenForInputAndShutdown(): void {
    this.input.keyboard!.on('keydown-ESC', this.onEscape);
    // The game-level emitter outlives this scene, so these two are removed on SHUTDOWN below.
    this.game.events.on(Phaser.Core.Events.BLUR, this.onBlur);
    this.game.events.on(Phaser.Core.Events.HIDDEN, this.onBlur);
    this.events.on(Phaser.Scenes.Events.PRE_UPDATE, this.onPreUpdate);
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, this.onPostUpdate);
    // Phaser does not clear listeners on scene.events at shutdown, so remove ours.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.ground.stopFollowingCamera();
      this.events.off(Phaser.Scenes.Events.PRE_UPDATE, this.onPreUpdate);
      this.events.off(Phaser.Scenes.Events.POST_UPDATE, this.onPostUpdate);
      this.game.events.off(Phaser.Core.Events.BLUR, this.onBlur);
      this.game.events.off(Phaser.Core.Events.HIDDEN, this.onBlur);
      this.enemies.destroy();
      this.skills.destroy();
      this.gems.destroy();
      this.pickups.destroy();
      this.damageNumbers.destroy();
      this.statusLooks.destroy();
      this.chargeLooks.destroy();
      this.telegraphs.destroy();
      this.bossLooks.destroy();
      this.fireWallLooks.destroy();
      this.playerStatusLooks.destroy();
      this.passiveLooks.destroy();
    });
  }

  /** One PRE_UPDATE handler: velocities must be set before Arcade integrates in UPDATE. */
  private readonly onPreUpdate = (): void => {
    this.controller.update(this.clock.elapsedMs);
    this.enemies.update(this.clock.elapsedMs);
    this.skills.update(this.clock.elapsedMs);
    this.player.setAlpha(this.player.isInvulnerable(this.clock.elapsedMs) ? 0.5 : 1);
  };

  /**
   * Status looks follow the enemies after Arcade has written the bodies back to the sprites (its
   * own POST_UPDATE listener is registered before create, so it runs first). It does not fire
   * while the scene is paused, so looks freeze with the run.
   */
  private readonly onPostUpdate = (): void => {
    this.statusLooks.update(this.clock.elapsedMs);
    if (!this.runEnded) this.chargeLooks.update(this.clock.elapsedMs);
    if (!this.runEnded) this.bossLooks.update(this.clock.elapsedMs);
    if (!this.runEnded) this.fireWallLooks.update(this.clock.elapsedMs);
    if (!this.runEnded) this.playerStatusLooks.update(this.clock.elapsedMs);
    // endRun can fire during physics and POST_UPDATE still runs that frame: without this guard the
    // looks would reappear after hide().
    if (!this.runEnded) this.passiveLooks.update(this.clock.elapsedMs);
  };

  /** Ignores key auto-repeat: holding Esc must not toggle the pause overlay. */
  private readonly onEscape = (event: KeyboardEvent): void => {
    if (event.repeat) return;
    this.pauseRun('menu');
  };

  /** Window blur or tab hidden: same Pause overlay as Esc; stays paused until Esc. */
  private readonly onBlur = (): void => {
    this.pauseRun('menu');
  };

  /**
   * The only pause path (dev-plan rule 9). Ignored after the run ended or while already paused.
   * scene.pause() and launch() are queued, so no extra Game frame runs after the request.
   */
  private pauseRun(reason: PauseReason): void {
    if (this.runEnded || !this.pauseState.pause(reason)) return;
    // A shake running when Game freezes would leave the world offset under the overlay.
    this.feel.stopShake();
    if (reason === 'levelUp') getAudio().playSfx('levelUp', this.clock.elapsedMs);
    this.scene.launch(reason === 'levelUp' ? SCENE_KEYS.levelUp : SCENE_KEYS.pause);
    this.scene.pause();
  }

  /** Ends the run if the player died or the last stage's boss was killed (priority in decideOutcome). */
  private checkOutcome(): void {
    if (this.runEnded) return;
    const outcome = decideOutcome(this.player.health.dead, this.stages.finalBossKilled);
    if (outcome !== null) this.endRun(outcome);
  }

  /**
   * Freezes the run and opens the GameOver overlay. pause() and launch() are queued until the next
   * game step, so this frame's update() still runs: it checks `runEnded`.
   */
  private endRun(outcome: RunOutcome): void {
    this.runEnded = true;
    this.pauseState.end();
    this.runSummary = {
      timeMs: this.clock.elapsedMs,
      kills: this.kills,
      level: this.level,
      outcome,
      damageRows: formatDamageRows(
        this.combat.tally.rows(),
        damageSourceName,
        END_SCREEN_DAMAGE.maxRows,
      ),
    };
    this.feel.stopShake();
    const audio = getAudio();
    audio.stopMusic();
    audio.playSfx(outcome === 'won' ? 'win' : 'lose', this.clock.elapsedMs);
    this.player.setVelocity(0, 0);
    this.skills.hideEffects();
    this.passiveLooks.hide();
    this.chargeLooks.hide();
    this.telegraphs.hideAll();
    this.bossLooks.hide();
    this.fireWallLooks.hide();
    this.playerStatusLooks.hide();
    // update() returns early on the end frame, so refresh the frozen HUD here.
    this.refreshHud();
    this.scene.launch(SCENE_KEYS.gameOver, this.runSummary);
    this.scene.pause();
  }

  private refreshHud(): void {
    const { level, xp, xpToNext } = this.progression.progression;
    const values = this.hudValues;
    values.elapsedMs = this.clock.elapsedMs;
    values.hp = this.player.health.hp;
    values.maxHp = this.player.health.maxHp;
    values.level = level;
    values.xp = xp;
    values.xpToNext = xpToNext;
    values.kills = this.kills;
    values.stageName = this.stages.def.name;
    values.awakeningSeconds = secondsLeft(this.pickupEffects.awakeningMs);
    values.battleManualSeconds = secondsLeft(this.pickupEffects.battleManualMs);
    const boss = this.enemies.boss;
    values.boss.visible = this.enemies.bossAlive();
    if (values.boss.visible) {
      const breakBar = boss.breakBar!;
      const nowMs = this.clock.elapsedMs;
      values.boss.name = BOSS_NAMES[boss.def.id] ?? '';
      values.boss.hpFraction = boss.hp / boss.maxHp;
      values.boss.breakFraction = breakBar.fractionAt(nowMs);
      values.boss.broken = breakBar.isBroken(nowMs);
    }
    this.hud.update(values);
  }
}
