import type Phaser from 'phaser';
import {
  activeEnemyList,
  countEnemiesByType,
  maxEnemyDistance,
} from '../../../enemies/enemyQueries';
import { CHARACTERS, DEFAULT_CHARACTER } from '../../../data/characters';
import type { GameScene } from '../../../run/GameScene';
import { damageSourceName } from '../../../run/damageSources';
import { getMoveOverride } from '../../../run/runOverrides';
import { getPools } from '../../../shared/poolRegistry';
import { SCENE_KEYS } from '../../../shared/sceneKeys';
import type { LevelUpControlsState, LevelUpLayout, LevelUpScene } from '../../../ui/LevelUpScene';
import type { DebugOverlayScene } from '../../DebugOverlayScene';
import type { TestState } from '../types';
import { buildArtState } from './artState';
import { buildAudioState, isAudioLocked } from './audioState';
import { buildCallOutState, buildCastCircleState } from './castLookState';
import { buildMenuState } from './menuState';
import { buildPlayerStatusList } from '../playerStatusCommands';
import { buildBossSkillFields, buildBossSummonsState, buildTelegraphsState } from './bossState';
import { buildEliteState, buildPickupBuffsState } from './pickupState';
import {
  buildBuffsState,
  buildNovasState,
  buildPassivesState,
  buildTimedBonusesState,
} from './skillEffectsState';
import {
  buildCombatState,
  buildPauseState,
  buildStatsState,
  levelUpStatsState,
} from './statsState';
import { buildStatusState, emptyStatusState } from './statusState';

/** `state().elite` before any run exists. */
const EMPTY_ELITE: TestState['elite'] = {
  spawned: false,
  alive: false,
  hp: 0,
  maxHp: 0,
  x: 0,
  y: 0,
  radius: 0,
  phase: 'chase',
};

/** XP needed for level 2; what `state().xpToNext` reports before the first run exists. */
const XP_TO_LEVEL_2 = 5;

/**
 * Builds `window.__test.state()`. Before `ready` (no run created yet, e.g. on the menu) every
 * run field has its empty value. Allocates: tests only.
 */
export function buildState(game: Phaser.Game, ready: boolean, seed: number): TestState {
  // `ready` turns true when Game's create() first ran. Game only ever restarts within one step
  // (shutdown and create in the same queue pass), so between steps every run part exists. A path
  // that stops Game without restarting it would need `ready` reset on SHUTDOWN.
  const run = ready ? (game.scene.getScene(SCENE_KEYS.game) as GameScene) : null;
  const pauseReason = run?.pauseState.reason ?? null;
  const move = getMoveOverride();
  return {
    scene: activeSceneName(game),
    ready,
    seed,
    frames: run?.clock.frames ?? 0,
    elapsedMs: run?.clock.elapsedMs ?? 0,
    move: { x: move.x, y: move.y },
    overlayVisible: isDebugOverlayVisible(game),
    player: run ? playerState(run) : null,
    invulnerabilityMs:
      run?.player.invulnerabilityMs ?? CHARACTERS[DEFAULT_CHARACTER].stats.invulnerabilityMs,
    timedBonuses: run ? buildTimedBonusesState(run) : null,
    castCircle: run ? buildCastCircleState(run) : null,
    callOut: run ? buildCallOutState(run) : null,
    buffs: run ? buildBuffsState(run) : null,
    activeBonusOn: run?.skills.loadout.activeBonusOn ?? false,
    nova: run
      ? { blockBursts: run.skills.nova.blockBurstCount, hits: run.skills.nova.hitCount }
      : null,
    novas: run ? buildNovasState(run) : null,
    enemies: run ? enemiesState(run) : null,
    pickupRadius: run?.gems.pickupRadius ?? null,
    character: run?.player.character.id ?? null,
    menu: buildMenuState(game),
    strikes: run ? strikesState(run) : null,
    lines: run ? linesState(run) : null,
    cones: run ? conesState(run) : null,
    bounces: run ? bouncesState(run) : null,
    procs: run ? procsState(run) : null,
    aim: run ? { x: run.player.aimX, y: run.player.aimY } : null,
    enemyList: (run ? activeEnemyList(run.enemies) : undefined) ?? [],
    orbitBlades: run?.skills.orbit.positions() ?? [],
    passives: run ? buildPassivesState(run) : null,
    evolutions: run ? run.evolutions.owned().map((evolution) => evolution.id) : [],
    cards: { owned: run ? [...run.progression.cards.owned] : [] },
    regenPerSecond: run ? run.player.regenPerSecondAt(run.clock.elapsedMs) : 0,
    enemyTypes: (run ? countEnemiesByType(run.enemies) : undefined) ?? null,
    boss: run ? bossState(run) : null,
    elite: run ? buildEliteState(run) : EMPTY_ELITE,
    behaviours: run
      ? {
          charges: run.enemies.motion.charges,
          cancels: run.enemies.motion.cancels,
          winding: run.enemies.motion.windingCount(run.enemies.members()),
          dashing: run.enemies.motion.dashingCount(run.enemies.members()),
        }
      : { charges: 0, cancels: 0, winding: 0, dashing: 0 },
    fusions: run
      ? {
          total: run.enemies.fusion.total,
          alive: run.enemies.fusion.aliveCount(),
          maxFuses: run.enemies.fusion.maxFusesAlive(),
        }
      : { total: 0, alive: 0, maxFuses: 0 },
    waveEvents: run
      ? {
          fired: run.waveEvents.fired,
          rings: run.waveEvents.rings,
          swarms: run.waveEvents.swarms,
          spawned: run.waveEvents.spawned,
          skipped: run.waveEvents.skipped,
          left: run.enemies.crossedOutCount,
          crossing: run.enemies.crossingCount(),
          nextIndex: run.waveEvents.nextIndex,
          lastKind: run.waveEvents.lastKind,
          lastAtMs: run.waveEvents.lastAtMs,
        }
      : {
          fired: 0,
          rings: 0,
          swarms: 0,
          spawned: 0,
          skipped: 0,
          left: 0,
          crossing: 0,
          nextIndex: 0,
          lastKind: null,
          lastAtMs: -1,
        },
    chests: run ? run.pickups.listChests() : [],
    pickups: run ? run.pickups.listPickups() : [],
    pickupBuffs: run ? buildPickupBuffsState(run) : { awakeningMs: 0, battleManualMs: 0 },
    pickupCooldownScale: run?.skills.loadout.pickupCooldownScale ?? 1,
    telegraphs: run ? buildTelegraphsState(run) : [],
    fireWalls: run ? run.fireWalls.activeList() : [],
    bossSummons: run ? buildBossSummonsState(run) : { alive: 0, spawned: 0, skipped: 0 },
    stage: run
      ? {
          index: run.stages.index,
          id: run.stages.def.id,
          name: run.stages.def.name,
          stageMs: run.stages.stageMs,
          enraged: run.stages.enraged,
          transition: run.stages.transition,
          maxAlive: run.stages.currentMaxAlive(1),
        }
      : null,
    stageBanner: run?.stageBanner.text ?? null,
    projectiles: run
      ? { active: run.skills.projectiles.activeCount(), total: run.skills.projectiles.totalCount() }
      : null,
    pools: getPools().map((pool) => ({
      name: pool.name,
      active: pool.active(),
      total: pool.total(),
    })),
    kills: run?.kills ?? 0,
    level: run?.level ?? 1,
    xp: run?.progression.progression.xp ?? 0,
    xpToNext: run?.progression.progression.xpToNext ?? XP_TO_LEVEL_2,
    paused: pauseReason !== null,
    overlay: pauseReason === 'levelUp' ? 'levelUp' : pauseReason === 'menu' ? 'pause' : null,
    levelUp:
      run && pauseReason === 'levelUp'
        ? {
            choices: [...run.progression.choices],
            evolution: run.progression.evolutionChoice?.evolvesInto ?? null,
            chest: run.progression.isChestPick,
            mvp: run.progression.isMvpPick,
            cards: [...run.progression.cardChoices],
            mvpEvolved: [...run.progression.mvpEvolved],
            layout: levelUpLayout(game),
            rerolls: run.progression.controls.rerollsLeft,
            banishes: run.progression.controls.banishesLeft,
            banished: [...run.progression.controls.banished],
            banishArmed: levelUpControls(game)?.banishArmed ?? false,
            // An MVP pick has no reroll / banish bar and no stat row.
            controls: run.progression.isMvpPick ? null : (levelUpControls(game)?.controls ?? null),
            stats: run.progression.isMvpPick ? null : levelUpStatsState(game),
          }
        : null,
    pause: buildPauseState(game, pauseReason === 'menu'),
    stats: buildStatsState(run),
    combat: buildCombatState(run),
    gems: run
      ? {
          active: run.gems.activeCount(),
          total: run.gems.totalCount(),
          xpTotal: run.gems.xpTotal(),
        }
      : null,
    skills: run?.skills.loadout.describe() ?? [],
    gameOver: run?.runSummary ?? null,
    damage: run ? damageState(run) : [],
    passiveLooks: run
      ? {
          spearDynamo: run.passiveLooks.ringState,
          dragonTraining: run.passiveLooks.mountState,
          tensionRelax: run.passiveLooks.glowState,
        }
      : null,
    camera: run ? cameraState(run) : null,
    hud: run
      ? {
          ...run.hud.shown,
          skills: [...run.hud.shown.skills],
          passives: [...run.hud.shown.passives],
          activeSlots: { ...run.hud.shown.activeSlots },
          passiveSlots: { ...run.hud.shown.passiveSlots },
          bossBar: { ...run.hud.shown.bossBar },
        }
      : null,
    feel: run ? feelState(run) : null,
    statuses: run ? buildStatusState(run) : emptyStatusState(),
    art: run ? buildArtState(game, run) : null,
    audioLocked: isAudioLocked(game),
    audio: buildAudioState(game),
  };
}

/** The topmost screen that matters to tests (Game also covers its paused overlays). */
function activeSceneName(game: Phaser.Game): TestState['scene'] {
  if (game.scene.isActive(SCENE_KEYS.begin)) return SCENE_KEYS.begin;
  if (game.scene.isActive(SCENE_KEYS.menu)) return SCENE_KEYS.menu;
  if (game.scene.isActive(SCENE_KEYS.gameOver)) return SCENE_KEYS.gameOver;
  return SCENE_KEYS.game;
}

/** Card text sizes of the open level-up overlay; null if its scene is not running. */
function levelUpLayout(game: Phaser.Game): LevelUpLayout | null {
  if (!game.scene.isActive(SCENE_KEYS.levelUp)) return null;
  return (game.scene.getScene(SCENE_KEYS.levelUp) as LevelUpScene).layout();
}

function levelUpControls(game: Phaser.Game): LevelUpControlsState | null {
  if (!game.scene.isActive(SCENE_KEYS.levelUp)) return null;
  return (game.scene.getScene(SCENE_KEYS.levelUp) as LevelUpScene).controlsState();
}

function isDebugOverlayVisible(game: Phaser.Game): boolean {
  if (!game.scene.isActive(SCENE_KEYS.debugOverlay)) return false;
  return (game.scene.getScene(SCENE_KEYS.debugOverlay) as DebugOverlayScene).overlayVisible;
}

function playerState(run: GameScene): TestState['player'] {
  const player = run.player;
  return {
    x: player.x,
    y: player.y,
    hp: player.health.hp,
    maxHp: player.health.maxHp,
    speed: player.speed,
    invulnerable: player.isInvulnerable(run.clock.elapsedMs),
    statuses: buildPlayerStatusList(run),
    stunImmuneUntilMs: player.statuses.stunImmuneUntilMs,
  };
}

function enemiesState(run: GameScene): TestState['enemies'] {
  const enemies = run.enemies;
  return {
    active: enemies.activeCount(),
    total: enemies.totalCount(),
    recycled: enemies.recycledCount,
    maxDistance: maxEnemyDistance(enemies, run.player.x, run.player.y),
  };
}

/** The boss slot; position and HP are 0 while it is not alive. */
function bossState(run: GameScene): TestState['boss'] {
  const enemies = run.enemies;
  const alive = enemies.bossAlive();
  return {
    alive,
    hp: alive ? enemies.boss.hp : 0,
    x: alive ? enemies.boss.x : 0,
    y: alive ? enemies.boss.y : 0,
    spawns: enemies.bossSpawns,
    recycled: enemies.bossRecycledCount,
    enrageFactor: enemies.bossAlive() ? enemies.boss.enrageFactor : enemies.bossEnrageFactor,
    ...buildBossSkillFields(run),
  };
}

function cameraState(run: GameScene): TestState['camera'] {
  const middle = run.cameras.main.midPoint;
  return { centerX: middle.x, centerY: middle.y };
}

function feelState(run: GameScene): TestState['feel'] {
  return {
    flashing: run.feel.flashingCount(),
    damageNumbers: run.damageNumbers.activeCount(),
    lastDamageText: run.damageNumbers.lastText,
    newest: run.damageNumbers.newest(),
    damageNumberYs: run.damageNumbers.startYs(),
    statusFlashing: run.feel.statusFlashingCount(),
    shaking: run.feel.shaking,
  };
}

function linesState(run: GameScene): TestState['lines'] {
  const line = run.skills.line;
  return {
    fired: line.firedCount,
    rolls: line.rolls,
    hits: line.hitCount,
    looksVisible: line.looks.visibleLooks(),
    lastThrustTint: line.looks.lastThrustTint,
  };
}

function conesState(run: GameScene): TestState['cones'] {
  const cone = run.skills.cone;
  return {
    fired: cone.firedCount,
    hits: cone.hitCount,
    looksVisible: cone.looks.visibleLooks(),
    lastAimDeg: cone.lastAimDeg,
  };
}

function bouncesState(run: GameScene): TestState['bounces'] {
  const bounce = run.skills.bounce;
  return {
    thrown: bounce.thrownCount,
    hits: bounce.hitCount,
    active: bounce.activeCount(),
    lastTint: bounce.lastTint,
  };
}

/** The live damage tally with display names (rows sorted as the run-end table). */
function damageState(run: GameScene): TestState['damage'] {
  return run.damageTally.rows().map((row) => ({
    source: row.source,
    name: damageSourceName(row.source).name,
    total: row.total,
  }));
}

function procsState(run: GameScene): TestState['procs'] {
  const proc = run.skills.proc;
  return {
    rolls: proc.rollCount,
    blocks: proc.blockCount,
    flashesVisible: proc.visibleFlashCount(),
    windowOpen: proc.isAnyWindowOpen(run.skills.loadout.skills, run.clock.elapsedMs),
    reflects: proc.reflectCount,
    reflectHits: proc.reflectHitCount,
  };
}

function strikesState(run: GameScene): TestState['strikes'] {
  const strike = run.skills.strike;
  return {
    fired: strike.firedCount,
    rolls: strike.rolls,
    hits: strike.hitCount,
    flashVisible: strike.visibleFlashCount(),
    flashX: strike.lastFlashX,
    flashY: strike.lastFlashY,
    swingVisible: strike.looks.swingVisible,
    swingAngle: strike.looks.swingAngle,
    slashVisible: strike.looks.slashVisible,
    slashX: strike.looks.slashX,
    slashY: strike.looks.slashY,
    slashAngle: strike.looks.slashAngle,
    slashAlpha: strike.looks.slashAlpha,
    slashTint: strike.looks.slashTint,
    swordTint: strike.looks.swordTint,
    launchTrailsVisible: strike.trails.visibleTrails(),
    chopVisible: strike.looks.chopVisible,
    chopX: strike.looks.chopX,
    chopY: strike.looks.chopY,
    chopAngle: strike.looks.chopAngle,
    launchTrailTexture: strike.trails.textureKey(),
    freeThrows: strike.finisher.freeThrows,
    freeRolls: strike.finisher.freeRolls,
    launched: strike.launch.launchedCount,
    lastLaunchPathPx: strike.launch.lastLaunchPathPx,
    landingBlasts: strike.landings.blastCount,
    landingBlastHits: strike.landings.hitCount,
    landingBurstsVisible: strike.landings.visibleBursts(),
  };
}
