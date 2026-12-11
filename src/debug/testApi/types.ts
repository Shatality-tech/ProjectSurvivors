import type { AudioSnapshot } from '../../audio/AudioDirector';
import type { CardId } from '../../data/cards';
import type { CharacterId } from '../../data/characters';
import type { EnemyId } from '../../data/enemies';
import type { SkillId, SkillLook } from '../../data/skills';
import type { EvolutionId } from '../../data/evolutions';
import type { PassiveId } from '../../progression/rules/passives';
import type { NewestDamageNumber } from '../../feel/DamageNumberSystem';
import type { HeadIcon } from '../../feel/rules/statusLooks';
import type { StatusId } from '../../enemies/rules/statusTypes';
import type { UpgradeChoice } from '../../progression/rules/upgradePicks';
import type { PickupKind } from '../../data/pickups';
import type { RunSummary } from '../../run/rules/runSummary';
import type { PassiveLookState } from '../../skills/PassiveLooks';
import type { HudSnapshot } from '../../ui/Hud';
import type { LevelUpControlsState, LevelUpLayout } from '../../ui/LevelUpScene';
import type { SkillDescription } from '../../skills/SkillLoadout';
import type { BuffTrigger } from '../../skills/rules/skillTypes';
import type { StatEffects, StatId, StatValues } from '../../progression/rules/stats';
import type { StatRowState } from '../../ui/StatRow';
import type { BenchOptions, BenchResult } from '../bench';

/** What `window.__test.state()` returns: plain JSON describing the game right now. */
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
    /** Active player statuses (slow, stun, burn, curse order) with their end run ms and strength. */
    statuses: { id: 'slow' | 'stun' | 'burn' | 'curse'; endMs: number; strength: number }[];
    /** Run ms until which a stun is refused (0 = never stunned). */
    stunImmuneUntilMs: number;
  } | null;
  /** The player's current hit window in ms (base plus Endure's bonus); the base before a run exists. */
  invulnerabilityMs: number;
  /**
   * One entry per owned skill that grants a timed damage bonus after its cast (Magnum Break), in
   * the order taken: the bonus is on, when it ends (its last end once over), the glow shows.
   * Null before a run exists.
   */
  timedBonuses:
    | {
        skill: SkillId;
        active: boolean;
        untilMs: number;
        glowVisible: boolean;
        /** The player sprite has any tint (read off the sprite): a guard, the bonus never tints it. */
        playerTinted: boolean;
        /** The additive fire overlay on top of the player shows. */
        overlayVisible: boolean;
      }[]
    | null;
  /**
   * The casting circle under the player (magic skills): shows, centre x and y (y = `feetY`, the
   * player body's bottom), element tint, scale, alpha, casts that showed it. Null before a run exists.
   */
  castCircle: {
    visible: boolean;
    x: number;
    y: number;
    feetY: number;
    tint: number;
    scale: number;
    alpha: number;
    shownCount: number;
  } | null;
  /**
   * The skill name over the player's head (Magnum Break, Provoke, Endure): shows, text, centre x,
   * y of its bottom edge, y of the player sprite's top, alpha, call-outs shown. Null before a run exists.
   */
  callOut: {
    visible: boolean;
    text: string;
    x: number;
    bottomY: number;
    playerTop: number;
    alpha: number;
    shownCount: number;
  } | null;
  /**
   * One entry per owned buff skill (Endure, Frenzy), in slot order (an evolved skill takes the next free slot): active, when it ends, when its
   * cooldown is over (0 if never used), the aura shows. Null before a run exists.
   */
  buffs:
    | {
        skill: SkillId;
        /** What starts the buff: a landed contact hit (Endure) or its own cooldown (Frenzy). */
        trigger: BuffTrigger;
        active: boolean;
        untilMs: number;
        readyAtMs: number;
        /** Pulses the buff has fired this run (Frenzy's marks). */
        pulses: number;
        auraVisible: boolean;
        iconVisible: boolean;
        /** Bottom edge of the shield icon in px (a fixed gap above the sprite top). */
        iconBottomY: number;
        auraScale: number;
      }[]
    | null;
  /** True while the loadout's active bonus (Frenzy's +damage, -cooldown) is on. */
  activeBonusOn: boolean;
  /** Nova bursts fired on a proc block (Ignition Break) this run; null before a run exists. */
  nova: { blockBursts: number; hits: number } | null;
  /**
   * One entry per owned nova skill, in slot order (an evolved skill takes the next free slot): its ring texture, whether the ring shows
   * and its current scale. Null before a run exists.
   */
  novas:
    | {
        skill: SkillId;
        textureKey: string;
        ringVisible: boolean;
        ringScale: number;
        look: SkillLook;
      }[]
    | null;
  enemies: { active: number; total: number; recycled: number; maxDistance: number } | null;
  /** Gem magnet radius in px (Magnet passive); null before ready. */
  pickupRadius: number | null;
  /** The run's class; null before a run exists. */
  character: CharacterId | null;
  /** The start menu's cards and highlighted index; null outside the Menu scene. */
  menu: {
    cards: { name: string; character: CharacterId | null; locked: boolean }[];
    selected: number;
  } | null;
  /**
   * Strike skills this run: strikes fired, Fatal Blow rolls drawn, impact flashes showing, and the
   * position of the latest flash. Null before a run exists.
   */
  strikes: {
    fired: number;
    rolls: number;
    /** Enemy hits dealt by strike skills this run (one per enemy per hit, splash included). */
    hits: number;
    flashVisible: number;
    flashX: number;
    flashY: number;
    /** The latest strike's sword and slash (angles in degrees, slash alpha 0..1). */
    swingVisible: boolean;
    swingAngle: number;
    slashVisible: boolean;
    slashX: number;
    slashY: number;
    slashAngle: number;
    slashAlpha: number;
    /** Tint colour of the slash streaks. */
    slashTint: number;
    /** Tint colour of the latest strike's sword image (Aura Blade: 0x9fd8ff); null before the first strike. */
    swordTint: number | null;
    /** Bash's chop sword (latest strike): visible, position in px, angle in degrees (180 = blade down). */
    chopVisible: boolean;
    chopX: number;
    chopY: number;
    chopAngle: number;
    /** Texture key of the launch dust trail images. */
    launchTrailTexture: string;
    /** Launch dust trails showing (Bowling Bash). */
    launchTrailsVisible: number;
    /** Free spears thrown by Hundred Spears this run. */
    freeThrows: number;
    /** `procs` rolls drawn by the free-throw chance this run (one per landed stab). */
    freeRolls: number;
    /** Enemies launched by launch strikes this run. */
    launched: number;
    /** Planned path length (px) of the last launch carried out, after STR's push scale and boss scale; null before one. */
    lastLaunchPathPx: number | null;
    /** Landing blasts that went off, and the enemies they hit, this run (Storm Blast). */
    landingBlasts: number;
    landingBlastHits: number;
    /** Landing burst rings showing. */
    landingBurstsVisible: number;
  } | null;
  /**
   * Line skills this run: casts, enemy hits, status rolls drawn, and line looks showing. Null
   * before a run exists.
   */
  lines: {
    fired: number;
    rolls: number;
    hits: number;
    looksVisible: number;
    /** Tint of the latest spear streak started (Pierce, Enchant Blade: 0xb48cff; or Phantom Thrust); null before the first. */
    lastThrustTint: number | null;
  } | null;
  /** Cone skills this run: casts, enemy hits and cone looks showing. Null before a run exists. */
  cones: { fired: number; hits: number; looksVisible: number; lastAimDeg: number | null } | null;
  /**
   * Bounce skills this run: spears thrown (not casts), enemy hits and spears in the air. Null
   * before a run exists.
   */
  bounces: {
    thrown: number;
    hits: number;
    active: number;
    /** Tint of the latest spear thrown; null before the first. */
    lastTint: number | null;
  } | null;
  /**
   * Proc skills this run: rolls drawn, contact hits blocked, counter flashes showing, and Death
   * Bound's reflect window and bursts. Null before a run exists.
   */
  procs: {
    rolls: number;
    blocks: number;
    flashesVisible: number;
    /** Any reflect window (Death Bound) is open now. */
    windowOpen: boolean;
    /** Reflect bursts this run (one per landed contact hit inside an open window). */
    reflects: number;
    /** Enemies hit by reflect bursts this run (one per enemy per burst). */
    reflectHits: number;
  } | null;
  /** The player's aim: unit vector of the last movement direction (1, 0 at run start); null before a run exists. */
  aim: { x: number; y: number } | null;
  /** Active regular enemies in slot order; empty before ready. */
  enemyList: {
    type: string;
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    fuses: number;
    scale: number;
    /** Charge cycle phase; chasers are always 'chase'. */
    phase: 'chase' | 'windup' | 'dash';
    /** Body velocity in px/s. */
    vx: number;
    vy: number;
    /** True for a crossing swarm member. */
    crossing: boolean;
    /** True for a wave event member (outside the spawner's alive cap). */
    fromEvent: boolean;
  }[];
  /** Charges this run: dashes started, wind-ups and dashes cancelled by a status, enemies in wind-up and in dash now. */
  behaviours: { charges: number; cancels: number; winding: number; dashing: number };
  /**
   * Wave events: run totals (`fired`, `rings`, `swarms`, event enemies `spawned` / `skipped` for
   * lack of a free slot, crossing members that `left`), crossing members alive now, the stage's
   * schedule cursor and the last event's kind and stage ms (null / -1 before any).
   */
  waveEvents: {
    fired: number;
    rings: number;
    swarms: number;
    spawned: number;
    skipped: number;
    left: number;
    crossing: number;
    nextIndex: number;
    lastKind: 'ring' | 'swarm' | null;
    lastAtMs: number;
  };
  /** Fusions this run, fused regular enemies alive, and the largest fuse count alive; zeros before ready. */
  fusions: { total: number; alive: number; maxFuses: number };
  /** Visible Orbit blades in blade order (empty when not owned or off). */
  orbitBlades: { x: number; y: number }[];
  /** Levels of the passives the run's class can be offered (4 shared, plus its class passives); null before ready. */
  passives: Partial<Record<PassiveId, number>> | null;
  /** Evolutions owned this run, in the order taken (empty before ready). */
  evolutions: EvolutionId[];
  /** Monster cards owned this run (MVP chest picks), in pick order. */
  cards: { owned: CardId[] };
  /** Current HP regeneration per second, rest bonus included; 0 with no regeneration or before ready. */
  regenPerSecond: number;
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
    /** 1, or 1.3 once the stage is enraged: the boss's speed and contact damage multiplier. */
    enrageFactor: number;
    /** Enemy id of the live boss, or null while none is alive. */
    type: string | null;
    /** Skill machine state: 'chase' for a boss without skills. */
    state: 'chase' | 'telegraph' | 'act' | 'recover';
    /** Id of the skill in telegraph or act, else null. */
    skill: string | null;
    /** True while the Golden Shell is up. */
    shell: boolean;
    /** Boss phase: 2 once HP fell to half. */
    phase: 1 | 2;
    /** Walking speed in px/s: the def's speed times Power Up's factor (no enrage or status), 0 while not alive. */
    speed: number;
    /** Run ms the skill machine was reset at (the boss spawn). */
    startedAtMs: number;
    /** Run ms the last skill act started. */
    actStartedAtMs: number;
    /** Run ms each skill is ready again, by skill id; empty for a boss without skills. */
    readyAtMs: Record<string, number>;
    /** The "Break!" text is visible now. */
    breakText: boolean;
    /** Break bar of the boss slot: fill now, size of the next break, breaks so far, end of the current break (0 = never). */
    breakBar: { value: number; size: number; breaks: number; brokenUntilMs: number };
  } | null;
  /** The ground telegraphs shown now (boss skill warnings); empty before ready. */
  telegraphs: {
    shape: 'line';
    x: number;
    y: number;
    angle: number;
    length: number;
    width: number;
    radius: number;
  }[];
  /** The Fire Walls standing now: centre, long-axis angle (radians), sizes in px and end run ms. */
  fireWalls: {
    x: number;
    y: number;
    angle: number;
    length: number;
    width: number;
    endMs: number;
  }[];
  /** Thief Bugs summoned by boss skills: alive now, spawned this run, skipped for lack of room. */
  bossSummons: { alive: number; spawned: number; skipped: number };
  /**
   * The stage elite (reserved slot, not counted in `enemies` or `enemyList`): `spawned` latches
   * for the stage, `alive` while it lives. hp, x, y and radius (its hit radius, scale included)
   * are 0 while it is not alive (hp 0 after its death), maxHp stays that of its last life.
   */
  elite: {
    spawned: boolean;
    alive: boolean;
    hp: number;
    maxHp: number;
    x: number;
    y: number;
    radius: number;
    /** Charge cycle phase; 'chase' while it is not alive. */
    phase: 'chase' | 'windup' | 'dash';
  };
  /** Treasure chests on the floor, in pool order. */
  chests: { x: number; y: number }[];
  /** Pickups on the floor, in pool order (drop order while none was collected between). */
  pickups: { kind: PickupKind; x: number; y: number }[];
  /** Ms left on the Awakening Potion and the Battle Manual (0 when off). */
  pickupBuffs: { awakeningMs: number; battleManualMs: number };
  /** The Awakening Potion's cooldown factor in force: 0.75 while it lasts, else 1. */
  pickupCooldownScale: number;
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
  levelUp: {
    choices: UpgradeChoice[];
    /** The evolution offered as the extra 4th card, or null (3 cards). */
    evolution: EvolutionId | null;
    layout: LevelUpLayout | null;
    /** Rerolls left this run. */
    rerolls: number;
    /** Banishes left this run. */
    banishes: number;
    /** Entries banished this run, in banish order. */
    banished: string[];
    /** True while the open pick is a treasure-chest pick (title "Treasure chest", no stat row). */
    chest: boolean;
    /** True while the open pick is an MVP chest's monster card pick (`choices` is then empty, `stats` and `controls` null). */
    mvp: boolean;
    /** The monster card ids of the open MVP pick, in display order; empty otherwise. */
    cards: CardId[];
    /** Evolution ids the open MVP pick applied when it opened; empty otherwise. */
    mvpEvolved: EvolutionId[];
    /** True while the overlay waits for the card to banish. */
    banishArmed: boolean;
    /** Button labels and enabled flags; null until the LevelUp scene is active. */
    controls: LevelUpControlsState['controls'] | null;
    /** The stat row (points, buttons, bounds in 960x540 game px, top-left rects); null for a class without stats. */
    stats: StatRowState | null;
  } | null;
  /** The open pause overlay; null while it is not open. `stats`: `Points: N`, then one line per stat; null for a class without stats. */
  pause: { stats: string[] | null } | null;
  /** Stat points of the run; `enabled` is false for a class without stats (values null, effects 0). */
  stats: {
    enabled: boolean;
    values: StatValues | null;
    points: number;
    /** Cost of the next raise per stat; null at 99 or without stats. */
    nextCost: Record<StatId, number | null>;
    /** `enchantBladeAdd`: Enchant Blade's flat damage add now (0 while not owned). */
    effects: StatEffects & { enchantBladeAdd: number };
  };
  /**
   * Combat records of the run: crits dealt, the latest crit, and the latest skill push (px) and
   * non-knockback status after the stat scaling. Null before ready.
   */
  combat: {
    crits: number;
    lastCrit: { sourceId: string; amount: number } | null;
    lastPush: { strengthPx: number } | null;
    lastStatus: { status: string; durationMs: number } | null;
  } | null;
  gems: { active: number; total: number; xpTotal: number } | null;
  skills: SkillDescription[];
  /** Run summary once the run has ended, else null. */
  gameOver: RunSummary | null;
  /** Damage dealt this run per source (skill id, `burn`, `poison`), highest first, live; empty before ready. */
  damage: { source: string; name: string; total: number }[];
  /** The player-following looks of Spear Dynamo, Dragon Training and Tension Relax; null before ready. */
  passiveLooks: {
    spearDynamo: PassiveLookState;
    dragonTraining: PassiveLookState;
    tensionRelax: PassiveLookState;
  } | null;
  camera: { centerX: number; centerY: number } | null;
  /** The stage being played: 1-based index, id, name, stage time, enrage flag and transition; null before ready. */
  stage: {
    index: number;
    id: string;
    name: string;
    stageMs: number;
    enraged: boolean;
    transition: 'clear' | 'name' | null;
    /** Max alive of the current wave row (what the spawner caps the stream at). */
    maxAlive: number;
  } | null;
  /** Text of the stage banner while it shows ("Stage clear", a stage name), else null. */
  stageBanner: string | null;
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
    /**
     * The most recently shown number while still active, else null: position and start position,
     * ms since it appeared (at the last frame), alpha, font scale and tint.
     */
    newest: NewestDamageNumber | null;
    /** Start y of each visible damage number, in the order shown (multi-hit numbers stack 10 px apart). */
    damageNumberYs: number[];
    /** Enemies currently in a status flash (Provoke's red). */
    statusFlashing: number;
    /** Camera shake in progress. */
    shaking: boolean;
  } | null;
  /** Active status ids per `enemyList` entry (same order), on the boss, and how many enemies carry each. */
  statuses: {
    list: StatusId[][];
    boss: StatusId[];
    /** The elite's active status ids; empty while it is not alive. */
    elite: StatusId[];
    counts: Record<StatusId, number>;
    /** What the status looks show, read off the sprites and look images. */
    looks: StatusLooksState;
  };
  /** Sprite art, bodies, filters and camera rounding; null before ready. */
  art: ArtState | null;
  /** True while the browser still blocks audio (no user gesture has unlocked it yet). */
  audioLocked: boolean;
  /**
   * Audio: cache keys loaded, plays per sound this run, music state, volume and the
   * sound button. Null until Boot has created the AudioDirector; available on the menu too.
   */
  audio: AudioState | null;
}

/** One enemy's status looks (see `StatusLookSystem`). Positions are the images' world positions. */
export interface StatusLookEntry {
  head: HeadIcon | null;
  body: 'iceBlock' | null;
  feet: 'snare' | null;
  headX: number;
  /** Bottom edge of the head icon, including the Zzz bob. */
  headY: number;
  bodyX: number;
  bodyY: number;
  /** Width of the ice block; 0 without one. */
  bodyWidth: number;
  /** Frame of the stun stars; -1 unless stars are shown. */
  starFrame: number;
  /** The Zzz bob offset in px; 0 unless Zzz is shown. */
  zOffsetY: number;
}

/**
 * `state().statuses.looks`. `tints` follow `enemyList` order: 'flash' while drawn with the white
 * hit flash, null when untinted, else the tint colour. `overlays` count visible images, boss included.
 */
export interface StatusLooksState {
  tints: (number | 'flash' | null)[];
  bossTint: number | 'flash' | null;
  overlays: {
    iceBlock: number;
    stunStars: number;
    sleepZ: number;
    provokeMark: number;
    snare: number;
  };
  list: StatusLookEntry[];
  boss: StatusLookEntry | null;
  /** The elite's looks and its tint (gold at rest, 'flash' under the hit flash); null while it is not alive. */
  elite: (StatusLookEntry & { tint: number | 'flash' | null }) | null;
}

/** `state().audio`: the director's snapshot plus the sound button (frame 3 = muted). */
export type AudioState = Omit<AudioSnapshot, 'iconFrame'> & {
  button: { x: number; y: number; visible: boolean; frame: number };
};

/** Art snapshot returned in `state().art`. */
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

/** Optional values of `spawn`. */
export interface SpawnOptions {
  /** Starting HP of every spawned enemy. */
  hp?: number;
}

/** What `applyStatus` targets: an `enemyList` index, every regular enemy, or the boss. */
export type StatusHookTarget = number | 'all' | 'boss';

/** Optional values of `applyStatus`; only the ones the status uses are allowed. */
export interface StatusOptions {
  durationMs?: number;
  /** Fraction for slow / vulnerable / weakened. */
  strength?: number;
  damagePerTick?: number;
  /** Knockback distance in px. */
  distance?: number;
  sourceX?: number;
  sourceY?: number;
}

/**
 * `window.__test`: hooks that drive and inspect the game in dev builds and with `?test=1` only.
 * Deterministic stepping rules: docs/dev-plan.md section 3.1.
 */
export interface TestApi {
  ready: boolean;
  step(ms: number): void;
  setMove(x: number, y: number): void;
  /**
   * Frames the test stepper has rendered so far. Real-time dependent (renders inside a fast burst
   * of steps are skipped), so it is kept out of `state()`, which same-seed tests compare whole.
   */
  renderedFrames(): number;
  setInvincible(on: boolean): void;
  /**
   * Puts the running run in stage `n` (1..2) at stage time 0: every enemy (boss too) and gem is
   * released without XP or kills, the stage's ground and music show, no banner, not enraged, no
   * transition. The run clock keeps running. RangeError unless an integer in range; Error after
   * the run ended.
   */
  setStage(n: number): void;
  /**
   * Fires event `index` of the current stage's wave schedule now, ignoring the spawning switch and
   * leaving the schedule cursor alone. RangeError unless an integer inside the schedule; Error
   * while a stage banner is showing or after the run ended.
   */
  startWaveEvent(index: number): void;
  /** Turns the enemy Spawner on or off (default on; survives restarts). */
  setSpawning(on: boolean): void;
  /**
   * Turns skills on or off (default on; survives restarts). Without `id` it is the global flag;
   * with `id` it switches that one skill (a skill acts only when both are on). TypeError on an
   * unknown skill id.
   */
  setSkills(on: boolean, id?: string): void;
  /**
   * Restricts which catalog entries level-ups may offer (applied at the next roll; survives
   * restarts). null restores the full catalog; [] leaves only Heal cards. TypeError unless null or
   * an array of catalog ids.
   */
  setUpgradePool(ids: string[] | null): void;
  /**
   * Restricts which boss skills may be chosen, from the next choice (survives restarts): only the
   * listed skill ids. null = every skill, [] = none. TypeError unless null or an array of strings.
   */
  setBossSkills(ids: string[] | null): void;
  /**
   * Spends a stat point on `id` as the level-up overlay button does. Error before ready or when no
   * level-up is open; RangeError for an unknown id; false when unaffordable or the class has no stats.
   */
  spendStat(id: string): boolean;
  /**
   * Replaces the class base stats for this run (null = the class's own); applied at once and kept
   * across restarts. Ignored by a class without stats. RangeError unless six integers in 1..99.
   */
  setStats(values: StatValues | null): void;
  /** Turns gem magnet and collection on or off (default on; survives restarts). */
  setPickup(on: boolean): void;
  /**
   * Grants XP as if collected (may open the level-up overlay on the next step). Error before ready
   * or after the run ended; RangeError unless a non-negative integer.
   */
  grantXp(amount: number): void;
  /**
   * Picks card `index` of the open level-up. Error before ready or when no level-up is open;
   * RangeError unless an integer in 0..2, or 3 for the evolution card while one is offered; on an
   * MVP chest pick (`levelUp.mvp`) it takes monster card `index` of `levelUp.cards` and
   * RangeError is thrown for an index outside them.
   */
  pickUpgrade(index: number): void;
  /**
   * Rerolls the 3 normal cards of the open level-up. Error before ready or when no level-up is
   * open; false (no RNG draw) when no reroll is left.
   */
  rerollUpgrades(): boolean;
  /**
   * Banishes the entry on card `index` and replaces only that card. Error before ready or when no
   * level-up is open; RangeError unless an integer in 0..3; false (nothing changes) for index 3, a
   * Heal card or when no banish is left.
   */
  banishUpgrade(index: number): boolean;
  /**
   * Drops an XP gem at (x, y) worth `xp`, through the same path as a kill. Error before ready or
   * after the run ended; TypeError unless x and y are finite; RangeError unless xp is a positive integer.
   */
  dropGem(x: number, y: number, xp: number): void;
  /**
   * Drops a floor pickup (`redPotion`, `yggdrasilBerry`, `awakeningPotion`, `battleManual`,
   * `gemVacuum`) or a treasure chest (`chest`) at (x, y), through the same path as a real drop (a
   * full pool skips it). Error before ready or after the run ended; TypeError unless x and y are
   * finite; RangeError for an unknown kind.
   */
  dropPickup(kind: string, x: number, y: number): void;
  /**
   * Spawns `count` enemies of `type` at `at`, or on the ring (seeded angles) without `at`. `options.hp` sets their starting HP (default: the type's).
   * Returns how many spawned (the pool may be full; a second boss while one lives returns 0, and a hook-spawned boss counts in `boss.spawns` and wins when killed). TypeError on an unknown type, RangeError unless
   * count is a non-negative integer and TypeError for an unknown option key or an hp that is not a positive finite number, TypeError unless `at.x` and `at.y` are finite numbers, Error before ready or once the run has ended.
   */
  spawn(type: string, count: number, at?: { x: number; y: number }, options?: SpawnOptions): number;
  /**
   * Applies a status to `target` (an index into `state().enemyList`, 'all' regular enemies, or
   * 'boss'). Missing options take the status defaults. Returns how many enemies it took effect on
   * (immune ones are not counted). TypeError: unknown status or target type, options that are not
   * a plain object, an unknown option key, an option the status does not use. RangeError: no such enemy or no boss, a value out of range. Error before ready or
   * after the run ended.
   */
  applyStatus(target: StatusHookTarget, status: string, options?: StatusOptions): number;
  /**
   * Puts a status ('slow', 'stun', 'burn' or 'curse') on the player; missing options take the
   * defaults. Returns 'immune' for a stun the stun rules refuse. TypeError for an unknown id,
   * RangeError for a duration that is not a positive finite number or a strength outside the
   * status's range, Error before ready or after the run ended.
   */
  applyPlayerStatus(id: string, durationMs?: number, strength?: number): 'applied' | 'immune';
  /** Runs the benchmark with synthetic stepping (same clock as step()). Error before ready or once the run has ended. */
  bench(options?: BenchOptions): BenchResult;
  state(): TestState;
}

declare global {
  interface Window {
    __test?: TestApi;
  }
}
