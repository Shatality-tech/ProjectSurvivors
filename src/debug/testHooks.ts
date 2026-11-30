import Phaser from 'phaser';
import { FRAME_MS } from '../run/rules/runClock';
import { isEnemyId, type EnemyId } from '../data/enemies';
import { ENEMY_ART, SHEET } from '../data/art';
import { REGISTRY_KEYS } from '../shared/registryKeys';
import { facingOf } from '../player/rules/facing';
import type { RunSummary } from '../run/rules/runSummary';
import { isUpgradeId } from '../data/upgrades';
import { isWeaponId } from '../data/weapons';
import type { UpgradeChoice } from '../progression/rules/upgradePicks';
import type { WeaponDescription } from '../weapons/WeaponLoadout';
import {
  getMoveOverride,
  setInvincible,
  setMoveOverride,
  setPickupEnabled,
  setSpawningEnabled,
  setUpgradePool,
  setWeaponEnabled,
  setWeaponsEnabled,
} from '../run/runOverrides';
import { runBench, type BenchOptions, type BenchResult } from './bench';
import { getPools } from '../shared/poolRegistry';
import type { GameScene } from '../run/GameScene';
import type { HudSnapshot } from '../ui/Hud';
import type { SoundButtonScene } from '../ui/SoundButtonScene';
import { getAudio, type AudioSnapshot } from '../audio/AudioDirector';
import type { DebugOverlayScene } from './DebugOverlayScene';
import { SCENE_KEYS } from '../shared/sceneKeys';
import {
  TEXTURE_KEYS,
  ENEMY_TEXTURE_KEYS,
  PROJECTILE_TEXTURE_KEYS,
  CHARACTER_TEXTURE_KEYS,
} from '../shared/textureKeys';

export interface TestState {
  scene: 'Begin' | 'Menu' | 'Game' | 'GameOver';
  ready: boolean;
  seed: number;
  frames: number;
  elapsedMs: number;
  move: { x: number; y: number };
  overlayVisible: boolean;
  player: {
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    speed: number;
    /** Inside the hit window (not the setInvincible flag). */
    invulnerable: boolean;
  } | null;
  enemies: { active: number; total: number; recycled: number; maxDistance: number } | null;
  /** Gem magnet radius in px (Magnet passive); null before ready. */
  pickupRadius: number | null;
  /** Active regular enemies in slot order; empty before ready. */
  enemyList: { type: string; x: number; y: number; hp: number }[];
  /** Visible Orbit blades in blade order (empty when not owned or off). */
  orbitBlades: { x: number; y: number }[];
  /** Passive levels; null before ready. */
  passives: { swiftness: number; might: number; haste: number; magnet: number } | null;
  /** Active regular enemies by type; null before ready. */
  enemyTypes: { walker: number; swarmer: number; brute: number } | null;
  /**
   * The boss (reserved slot, not counted in `enemies`); null before ready. hp, x, y are 0 while it
   * is not alive. `spawns` counts hook spawns too, and killing ANY boss (also a hook-spawned one
   * before 4:00) wins the run.
   */
  boss: {
    alive: boolean;
    hp: number;
    x: number;
    y: number;
    spawns: number;
    recycled: number;
  } | null;
  projectiles: { active: number; total: number } | null;
  pools: { name: string; active: number; total: number }[];
  kills: number;
  level: number;
  /** XP into the current level. */
  xp: number;
  /** XP needed to finish the current level. */
  xpToNext: number;
  /** True while any overlay pauses the run (level-up or Esc/blur). */
  paused: boolean;
  /** Which pause overlay is open, if any. */
  overlay: 'levelUp' | 'pause' | null;
  /** The open level-up cards; null unless the level-up overlay is open. */
  levelUp: { choices: UpgradeChoice[] } | null;
  gems: { active: number; total: number; xpTotal: number } | null;
  weapons: WeaponDescription[];
  /** Run summary once the run has ended, else null. */
  gameOver: RunSummary | null;
  camera: { centerX: number; centerY: number } | null;
  /** Copy of what the HUD shows; null before ready. */
  hud: HudSnapshot | null;
  /** Game-feel effects; null before ready. */
  feel: {
    /** Active enemies currently drawn with the white tint fill. */
    flashing: number;
    /** Damage numbers currently shown. */
    damageNumbers: number;
    /** Text of the newest damage number ('' at run start). */
    lastDamageText: string;
    /** y and alpha of the most recently shown number while still active, else null. */
    newest: { y: number; alpha: number; fontScale: number } | null;
    /** Camera shake in progress. */
    shaking: boolean;
  } | null;
  /** Sprite art, bodies, filters and camera rounding (slice 11); null before ready. */
  art: ArtState | null;
  /** True while the browser still blocks audio (no user gesture has unlocked it yet). */
  audioLocked: boolean;
  /**
   * Audio (slice 12): cache keys loaded, plays per sound this run, music state, volume and the
   * sound button. Null until Boot has created the AudioDirector; available on the menu too.
   */
  audio: AudioState | null;
}

/** `state().audio`: the director's snapshot plus the sound button (frame 3 = muted). */
export type AudioState = Omit<AudioSnapshot, 'iconFrame'> & {
  button: { x: number; y: number; visible: boolean; frame: number };
};

/** Art snapshot returned in `state().art` (slice 11). */
export interface ArtState {
  /** Frames of the loaded sheet (without Phaser's __BASE frame). */
  sheetFrames: number;
  /** Every art texture is uploaded with the NEAREST filter. */
  nearest: boolean;
  /** The Game camera rounds to whole pixels. */
  cameraRoundPixels: boolean;
  /** RGB int of the ground texture's pixel (0, 0). */
  groundSample: number;
  sprites: {
    kind: 'player' | EnemyId | 'orbitBlade';
    x: number;
    y: number;
    texture: string;
    /** Sheet frame the texture was drawn from. */
    sourceFrame: number;
    displayWidth: number;
    rotation: number;
    flipX: boolean;
    /** Null for blades. */
    facing: 'left' | 'right' | null;
  }[];
  /** Active projectiles: texture, size, rotation, body velocity and body radius/centring. */
  projectiles: {
    texture: string;
    displayWidth: number;
    displayHeight: number;
    rotation: number;
    vx: number;
    vy: number;
    bodyRadius: number;
    centreOffset: number;
  }[];
  /** Arcade body radius (halfWidth) and distance from body centre to sprite position. */
  bodies: { kind: 'player' | EnemyId; radius: number; centreOffset: number }[];
}

/** Texture keys whose NEAREST filter `state().art.nearest` checks. */
const ART_TEXTURE_KEYS = [
  ...Object.values(CHARACTER_TEXTURE_KEYS),
  ...Object.values(ENEMY_TEXTURE_KEYS),
  TEXTURE_KEYS.orbitBlade,
  PROJECTILE_TEXTURE_KEYS.bolt,
  TEXTURE_KEYS.ground,
  TEXTURE_KEYS.gem,
];

/** True if every art texture uses NEAREST (the WebGL texture's magFilter, or scaleMode on Canvas). */
function allArtTexturesNearest(game: Phaser.Game): boolean {
  const renderer = game.renderer;
  const gl = (renderer as Phaser.Renderer.WebGL.WebGLRenderer).gl as
    WebGLRenderingContext | undefined;
  for (const key of ART_TEXTURE_KEYS) {
    const source = game.textures.get(key).source[0]!;
    const isNearest =
      gl !== undefined
        ? source.glTexture !== null && source.glTexture.magFilter === gl.NEAREST
        : source.scaleMode === Phaser.ScaleModes.NEAREST;
    if (!isNearest) return false;
  }
  return true;
}

/** RGB int of the ground canvas texture's pixel (0, 0). */
function readGroundSample(game: Phaser.Game): number {
  const texture = game.textures.get(TEXTURE_KEYS.ground) as Phaser.Textures.CanvasTexture;
  const [red, green, blue] = texture.getContext().getImageData(0, 0, 1, 1).data;
  return (red! << 16) | (green! << 8) | blue!;
}

/** Builds `state().art`. Allocates: state only. */
function buildArtState(game: Phaser.Game, scene: GameScene): ArtState {
  const sourceFrames = game.registry.get(REGISTRY_KEYS.artSourceFrames) as Record<string, number>;
  const sprites: ArtState['sprites'] = [];
  const bodies: ArtState['bodies'] = [];
  const player = scene.player;
  const playerBody = player.body as Phaser.Physics.Arcade.Body;
  sprites.push({
    kind: 'player',
    x: player.x,
    y: player.y,
    texture: player.texture.key,
    sourceFrame: sourceFrames[player.texture.key] ?? -1,
    displayWidth: player.displayWidth,
    rotation: player.rotation,
    flipX: player.flipX,
    facing: facingOf(player.flipX, player.character.art.facesRight),
  });
  bodies.push({
    kind: 'player',
    radius: playerBody.halfWidth,
    centreOffset: Math.hypot(playerBody.center.x - player.x, playerBody.center.y - player.y),
  });
  for (const enemy of scene.enemies.artList()) {
    sprites.push({
      kind: enemy.kind,
      x: enemy.x,
      y: enemy.y,
      texture: enemy.texture,
      sourceFrame: sourceFrames[enemy.texture] ?? -1,
      displayWidth: enemy.displayWidth,
      rotation: enemy.rotation,
      flipX: enemy.flipX,
      facing: facingOf(enemy.flipX, ENEMY_ART[enemy.kind].facesRight),
    });
    bodies.push({ kind: enemy.kind, radius: enemy.radius, centreOffset: enemy.centreOffset });
  }
  for (const blade of scene.weapons.orbit.artList()) {
    sprites.push({
      kind: 'orbitBlade',
      x: blade.x,
      y: blade.y,
      texture: blade.texture,
      sourceFrame: sourceFrames[blade.texture] ?? -1,
      displayWidth: blade.displayWidth,
      rotation: blade.rotation,
      flipX: false,
      facing: null,
    });
  }
  return {
    sheetFrames: game.textures.get(SHEET.key).frameTotal - 1,
    nearest: allArtTexturesNearest(game),
    cameraRoundPixels: scene.cameras.main.roundPixels,
    groundSample: readGroundSample(game),
    projectiles: projectileArt(scene),
    sprites,
    bodies,
  };
}

/** Art and body data of the active projectiles, for `state().art`. Allocates: state only. */
function projectileArt(scene: GameScene): ArtState['projectiles'] {
  const list: ArtState['projectiles'] = [];
  const projectiles = scene.weapons.bolts.projectiles();
  for (let i = 0; i < projectiles.length; i++) {
    const projectile = projectiles[i]!;
    if (!projectile.active) continue;
    const body = projectile.body as Phaser.Physics.Arcade.Body;
    list.push({
      texture: projectile.texture.key,
      displayWidth: projectile.displayWidth,
      displayHeight: projectile.displayHeight,
      rotation: projectile.rotation,
      vx: body.velocity.x,
      vy: body.velocity.y,
      bodyRadius: body.halfWidth,
      centreOffset: Math.hypot(body.center.x - projectile.x, body.center.y - projectile.y),
    });
  }
  return list;
}

/** Builds `state().audio`; null before the AudioDirector exists. Allocates: state only. */
function buildAudioState(game: Phaser.Game): AudioState | null {
  const audio = getAudio();
  if (audio === null) return null;
  const { iconFrame, ...snapshot } = audio.snapshot();
  const buttonScene = game.scene.getScene(SCENE_KEYS.soundButton) as SoundButtonScene;
  return { ...snapshot, button: { ...buttonScene.buttonState(), frame: iconFrame } };
}

export interface TestApi {
  ready: boolean;
  step(ms: number): void;
  setMove(x: number, y: number): void;
  setInvincible(on: boolean): void;
  /** Turns the enemy Spawner on or off (default on; survives restarts). */
  setSpawning(on: boolean): void;
  /**
   * Turns weapons on or off (default on; survives restarts). Without `id` it is the global flag;
   * with `id` it switches that one weapon (a weapon acts only when both are on). TypeError on an
   * unknown weapon id.
   */
  setWeapons(on: boolean, id?: string): void;
  /**
   * Restricts which catalog entries level-ups may offer (applied at the next roll; survives
   * restarts). null restores the full catalog; [] leaves only Heal cards. TypeError unless null or
   * an array of catalog ids.
   */
  setUpgradePool(ids: string[] | null): void;
  /** Turns gem magnet and collection on or off (default on; survives restarts). */
  setPickup(on: boolean): void;
  /**
   * Grants XP as if collected (may open the level-up overlay on the next step). Error before ready
   * or after the run ended; RangeError unless a non-negative integer.
   */
  grantXp(amount: number): void;
  /**
   * Picks card `index` of the open level-up. Error before ready or when no level-up is open;
   * RangeError unless an integer in 0..2.
   */
  pickUpgrade(index: number): void;
  /**
   * Drops an XP gem at (x, y) worth `xp`, through the same path as a kill. Error before ready or
   * after the run ended; TypeError unless x and y are finite; RangeError unless xp is a positive integer.
   */
  dropGem(x: number, y: number, xp: number): void;
  /**
   * Spawns `count` enemies of `type` at `at`, or on the ring (seeded angles) without `at`.
   * Returns how many spawned (the pool may be full; a second boss while one lives returns 0, and a hook-spawned boss counts in `boss.spawns` and wins when killed). TypeError on an unknown type, RangeError unless
   * count is a non-negative integer, TypeError unless `at.x` and `at.y` are finite numbers, Error before ready or once the run has ended.
   */
  spawn(type: string, count: number, at?: { x: number; y: number }): number;
  /** Runs the benchmark with synthetic stepping (same clock as step()). Error before ready or once the run has ended. */
  bench(options?: BenchOptions): BenchResult;
  state(): TestState;
}

declare global {
  interface Window {
    __test?: TestApi;
  }
}

const MAX_STEP_MS = 600000;

/**
 * True until a user gesture has unlocked audio. `sound.locked` alone only flips on the next
 * PRE_STEP (BaseSoundManager.update), which never comes while the test loop sleeps, so `unlocked`
 * (set as soon as AudioContext.resume() resolves; missing from phaser.d.ts) is checked too.
 */
function isAudioLocked(game: Phaser.Game): boolean {
  const sound = game.sound as Phaser.Sound.BaseSoundManager & { unlocked?: boolean };
  return sound.locked && !sound.unlocked;
}

export function installTestHooks(
  game: Phaser.Game,
  opts: { seed: number; sleepOnReady: boolean },
): void {
  let t = 0;
  const api: TestApi = {
    ready: false,
    step(ms: number): void {
      if (!api.ready) throw new Error('__test.step called before ready');
      if (ms < 0) throw new RangeError(`Invalid step ms: ${ms}`);
      if (!Number.isFinite(ms) || ms > MAX_STEP_MS) throw new RangeError(`Step too large: ${ms}`);
      if (game.loop.running) {
        game.loop.sleep();
        t = game.loop.time;
      }
      const n = Math.round(ms / FRAME_MS);
      for (let i = 0; i < n; i++) {
        t += FRAME_MS;
        if (i < n - 1) game.headlessStep(t, FRAME_MS);
        else game.step(t, FRAME_MS);
      }
    },
    setMove(x: number, y: number): void {
      setMoveOverride(x, y);
    },
    setInvincible(on: boolean): void {
      setInvincible(on);
    },
    setSpawning(on: boolean): void {
      setSpawningEnabled(on);
    },
    setWeapons(on: boolean, id?: string): void {
      if (id === undefined) {
        setWeaponsEnabled(on);
        return;
      }
      if (typeof id !== 'string' || !isWeaponId(id)) {
        throw new TypeError(`Unknown weapon id: ${String(id)}`);
      }
      setWeaponEnabled(id, on);
    },
    setUpgradePool(ids: string[] | null): void {
      if (ids === null) {
        setUpgradePool(null);
        return;
      }
      if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string' && isUpgradeId(id))) {
        throw new TypeError(`Invalid upgrade pool: ${String(ids)}`);
      }
      setUpgradePool(ids);
    },
    setPickup(on: boolean): void {
      setPickupEnabled(on);
    },
    grantXp(amount: number): void {
      if (!api.ready) throw new Error('__test.grantXp called before ready');
      if (!Number.isInteger(amount) || amount < 0) throw new RangeError(`Invalid XP: ${amount}`);
      const scene = game.scene.getScene(SCENE_KEYS.game) as GameScene;
      if (scene.runSummary !== null) throw new Error('__test.grantXp called after the run ended');
      scene.grantXp(amount);
    },
    pickUpgrade(index: number): void {
      if (!api.ready) throw new Error('__test.pickUpgrade called before ready');
      const scene = game.scene.getScene(SCENE_KEYS.game) as GameScene;
      if (scene.pauseState.reason !== 'levelUp') throw new Error('No level-up is open');
      if (!Number.isInteger(index) || index < 0 || index > 2) {
        throw new RangeError(`Invalid choice index: ${index}`);
      }
      scene.chooseUpgrade(index);
    },
    dropGem(x: number, y: number, xp: number): void {
      if (!api.ready) throw new Error('__test.dropGem called before ready');
      if (!(Number.isFinite(x) && Number.isFinite(y))) {
        throw new TypeError(`Invalid gem position: ${String(x)}, ${String(y)}`);
      }
      if (!Number.isInteger(xp) || xp <= 0) throw new RangeError(`Invalid gem XP: ${xp}`);
      const scene = game.scene.getScene(SCENE_KEYS.game) as GameScene;
      if (scene.runSummary !== null) throw new Error('__test.dropGem called after the run ended');
      scene.gems.drop(x, y, xp);
    },
    spawn(type: string, count: number, at?: { x: number; y: number }): number {
      if (!api.ready) throw new Error('__test.spawn called before ready');
      if (!isEnemyId(type)) throw new TypeError(`Unknown enemy type: ${type}`);
      if (!Number.isInteger(count) || count < 0) throw new RangeError(`Invalid count: ${count}`);
      if (at !== undefined && !(Number.isFinite(at.x) && Number.isFinite(at.y))) {
        throw new TypeError(`Invalid spawn position: ${String(at.x)}, ${String(at.y)}`);
      }
      const scene = game.scene.getScene(SCENE_KEYS.game) as GameScene;
      // Check runSummary, not isActive('GameOver'): the overlay launch is queued until the next step.
      if (scene.runSummary !== null) throw new Error('__test.spawn called after the run ended');
      let spawned = 0;
      for (let i = 0; i < count; i++) {
        const enemy = at
          ? scene.enemies.spawnAt(type, at.x, at.y)
          : scene.enemies.spawnOnRing(type);
        if (enemy === null) break;
        spawned++;
      }
      return spawned;
    },
    bench(options: BenchOptions = {}): BenchResult {
      if (!api.ready) throw new Error('__test.bench called before ready');
      if (game.loop.running) {
        game.loop.sleep();
        t = game.loop.time;
      }
      const scene = game.scene.getScene(SCENE_KEYS.game) as GameScene;
      return runBench(
        scene,
        () => {
          t += FRAME_MS;
          game.step(t, FRAME_MS);
        },
        options,
      );
    },
    state(): TestState {
      const scene = game.scene.getScene(SCENE_KEYS.game) as GameScene;
      const clock = scene.clock as GameScene['clock'] | undefined;
      const m = getMoveOverride();
      const overlay =
        game.scene.isActive(SCENE_KEYS.debugOverlay) &&
        (game.scene.getScene(SCENE_KEYS.debugOverlay) as DebugOverlayScene).overlayVisible;
      const p = api.ready ? (scene.player as GameScene['player'] | undefined) : undefined;
      const enemies = api.ready ? (scene.enemies as GameScene['enemies'] | undefined) : undefined;
      const weapons = api.ready ? (scene.weapons as GameScene['weapons'] | undefined) : undefined;
      const passives = api.ready
        ? (scene.passives as GameScene['passives'] | undefined)
        : undefined;
      const gems = api.ready ? (scene.gems as GameScene['gems'] | undefined) : undefined;
      const progression = api.ready
        ? (scene.progression as GameScene['progression'] | undefined)
        : undefined;
      const pauseReason = api.ready
        ? ((scene.pauseState as GameScene['pauseState'] | undefined)?.reason ?? null)
        : null;
      const mid = p ? scene.cameras.main.midPoint : undefined;
      return {
        scene: game.scene.isActive(SCENE_KEYS.begin)
          ? SCENE_KEYS.begin
          : game.scene.isActive(SCENE_KEYS.menu)
            ? SCENE_KEYS.menu
            : game.scene.isActive(SCENE_KEYS.gameOver)
              ? SCENE_KEYS.gameOver
              : SCENE_KEYS.game,
        ready: api.ready && clock !== undefined,
        seed: opts.seed,
        frames: clock ? clock.frames : 0,
        elapsedMs: clock ? clock.elapsedMs : 0,
        move: { x: m.x, y: m.y },
        overlayVisible: overlay,
        player: p
          ? {
              x: p.x,
              y: p.y,
              hp: p.health.hp,
              maxHp: p.health.maxHp,
              speed: p.speed,
              invulnerable: p.isInvulnerable(clock ? clock.elapsedMs : 0),
            }
          : null,
        enemies: enemies
          ? {
              active: enemies.activeCount(),
              total: enemies.totalCount(),
              recycled: enemies.recycledCount,
              maxDistance: enemies.maxDistanceFromPlayer(),
            }
          : null,
        pickupRadius: gems ? gems.pickupRadius : null,
        enemyList: enemies ? enemies.activeList() : [],
        orbitBlades: weapons ? weapons.orbit.positions() : [],
        passives: passives ? passives.levels() : null,
        enemyTypes: enemies ? enemies.countByType() : null,
        boss: enemies
          ? {
              alive: enemies.bossAlive(),
              hp: enemies.bossAlive() ? enemies.boss.hp : 0,
              x: enemies.bossAlive() ? enemies.boss.x : 0,
              y: enemies.bossAlive() ? enemies.boss.y : 0,
              spawns: enemies.bossSpawns,
              recycled: enemies.bossRecycledCount,
            }
          : null,
        projectiles: weapons
          ? { active: weapons.bolts.activeCount(), total: weapons.bolts.totalCount() }
          : null,
        pools: getPools().map((pool) => ({
          name: pool.name,
          active: pool.active(),
          total: pool.total(),
        })),
        kills: api.ready ? scene.kills : 0,
        level: progression ? scene.level : 1,
        xp: progression ? progression.progression.xp : 0,
        xpToNext: progression ? progression.progression.xpToNext : 5,
        paused: pauseReason !== null,
        overlay: pauseReason === 'levelUp' ? 'levelUp' : pauseReason === 'menu' ? 'pause' : null,
        levelUp:
          pauseReason === 'levelUp' && progression ? { choices: [...progression.choices] } : null,
        gems: gems
          ? { active: gems.activeCount(), total: gems.totalCount(), xpTotal: gems.xpTotal() }
          : null,
        weapons: weapons ? weapons.loadout.describe() : [],
        gameOver: api.ready ? scene.runSummary : null,
        camera: mid ? { centerX: mid.x, centerY: mid.y } : null,
        hud: api.ready && scene.hud ? { ...scene.hud.shown } : null,
        feel:
          api.ready && scene.feel && scene.damageNumbers
            ? {
                flashing: scene.feel.flashingCount(),
                damageNumbers: scene.damageNumbers.activeCount(),
                lastDamageText: scene.damageNumbers.lastText,
                newest: scene.damageNumbers.newest(),
                shaking: scene.feel.shaking,
              }
            : null,
        art: api.ready && p && enemies && weapons ? buildArtState(game, scene) : null,
        audioLocked: isAudioLocked(game),
        audio: buildAudioState(game),
      };
    },
  };
  window.__test = api;
  if (opts.sleepOnReady) {
    const drive = (): void => {
      if (api.ready) return;
      t += FRAME_MS;
      game.step(t, FRAME_MS);
      setTimeout(drive, 0);
    };
    game.events.once(Phaser.Core.Events.PRE_STEP, () => {
      game.loop.sleep();
      t = game.loop.time;
      setTimeout(drive, 0);
    });
  }
  game.scene.getScene(SCENE_KEYS.game).events.on(Phaser.Scenes.Events.CREATE, () => {
    if (opts.sleepOnReady && game.loop.running) game.loop.sleep();
    api.ready = true;
  });
}
