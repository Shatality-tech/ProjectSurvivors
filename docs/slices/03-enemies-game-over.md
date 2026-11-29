# Slice 03: Enemies + game over (Phase 2)

## Goal

Pooled enemies spawn on a ring outside the camera, chase the player, get recycled beyond R and hurt the player on contact (with invulnerability frames). Death opens a GameOver screen (time survived, kills, level) that restarts the run cleanly. A benchmark (`?test=1&bench=1`, `npm run bench`) decides the enemy separation strategy and checks the perf budget.

Numbers from `docs/design-numbers.md`: walker 70 px/s, 8 contact dmg, radius 14; player radius 14, invulnerability 500 ms; spawn ring 600 px; recycle R 900 px; enemy pool 150.

## Acceptance criteria

**AC-1: Enemy logic and data (pure, unit).**
- Chase: enemy at (100, 0), player at (0, 0), speed 70 → velocity (−70, 0); enemy at (3, 4), player (0, 0), speed 10 → (−6, −8); enemy exactly on the player → (0, 0) (no NaN). Writes into a passed `out` and returns it.
- Beyond radius: distance 900.01 from the player → true; exactly 900 → false; 899 → false.
- Ring point: centre (10, 20), radius 600, angle 0 → (610, 20); angle π/2 → (10, 620) ± 1e-9.
- Spawn timer (interval 1000 ms): advancing 16 frames of `1000/60` ms → 0 spawns due; 60 frames total → 1; 300 frames total → 5; one `advance(5000)` → 5. Negative or non-finite delta → `RangeError`.
- Hit gate (500 ms): `tryHit(0)` → true; `tryHit(499)` → false; `tryHit(500)` → true; `isInvulnerable(700)` → true, `isInvulnerable(1000)` → false; `reset()` → `tryHit(0)` true again.
- Data: `ENEMIES` has `walker`, `swarmer`, `brute` with the HP / speed / contact damage / XP / radius from design-numbers §2; ids match their keys; all numbers finite and > 0 (XP ≥ 0).

**AC-2: Contact damage with invulnerability frames.**
Given `/?test=1&seed=1` and `ready`, player idle at (0, 0). When `spawn('walker', 1, { x: 0, y: 0 })` and `step(1000)`, then `player.hp === 84` (hits at run-clock 0 and 500 ms; the next would be at 1000 ms, i.e. frame 61). On a fresh page, 10 walkers spawned at (0, 0) give the same `hp === 84` after `step(1000)` (touching enemies don't stack). On a fresh page with `setInvincible(true)` first, `hp === 100` after `step(1000)`; `state().player.invulnerable` is exposed.

**AC-3: Spawner and pool.**
Given `ready`, `setInvincible(true)`, player idle:
- `step(5000)` → `enemies.active === 5` (one walker per 1000 ms of run clock, first at 1000 ms).
- After `step(1000)` from ready, the one enemy's distance from the player (`enemies.maxDistance`) is in [598, 600.5] (spawned on the 600 px ring, moved at most one frame).
- `step(30000)` from ready → `enemies.active === 20` (max alive in Phase 2).
- `enemies.total === 150` at ready and never changes. On a fresh page, `spawn('walker', 200, { x: 300, y: 0 })` returns 150 and `enemies.active === 150`; a further `spawn('walker', 1)` returns 0. `spawn` with an unknown type throws `TypeError`.
- Two pages with seed 1 give identical `state()` after `step(5000)`.

**AC-4: Recycling beyond R.**
Given `ready` (no auto spawns before 1000 ms): `spawn('walker', 1, { x: 1000, y: 0 })`, `step(17)` (1 frame) → `enemies.recycled === 1`, `enemies.active === 1`, `enemies.maxDistance` in [598, 601]. On a fresh page, `spawn('walker', 1, { x: 890, y: 0 })`, `step(17)` → `recycled === 0`. With `setInvincible(true)` and `setMove(1, 0)`, after each of 20 × `step(1000)`: `enemies.maxDistance ≤ 902` (R + one frame of movement), and at the end `recycled > 0` (the player outruns the walkers).

**AC-5: Death → GameOver.**
Given `ready`, player idle, not invincible: `spawn('walker', 1, { x: 0, y: 0 })`, `step(7000)` → `player.hp === 0`, `state().scene === 'GameOver'`, `state().gameOver` is `{ timeMs, kills: 0, level: 1 }` with `timeMs` in [6000, 6017] (13th hit at 6000 ms) and `timeMs === elapsedMs`. Another `step(1000)` leaves `elapsedMs`, enemy positions and `player.hp` unchanged (run frozen). The screen shows "Game Over", time as `m:ss` (0:06), kills, level and a restart prompt: manual / QA.

**AC-6: Restart leaves no leaks.**
From GameOver, pressing `Enter` then `step(100)` → `scene === 'Game'`, `gameOver === null`, player at (0, 0) with `hp === 100`, `enemies.active === 0`, `enemies.total === 150`, `enemies.recycled === 0`, `pools` has exactly one `enemies` entry `{ active: 0, total: 150 }`. Then the AC-2 check passes again (`hp === 84` after one walker at (0, 0) and `step(1000)`, so no doubled colliders or listeners). The whole die → restart cycle is done twice in one page; the second time restart is by mouse click on the canvas. No console errors on the page. Restart with `Space`: manual / QA.

**AC-7: Benchmark and separation decision.**
`/?test=1&bench=1&seed=1` gives an enemy pool of 300. `__test.bench({ frames: 30 })` (e2e smoke) returns `{ frames: 30, enemies: 300, p50Ms, p95Ms, maxMs, separation }` with finite numbers. `npm run bench` builds, opens headed Chromium on the owner's machine, runs `bench({ frames: 600 })` once with `sep=none` and once with `sep=arcade`, and prints both. Decision rule: use the Arcade self-collider if its p95 ≤ 8 ms (leaves 4 ms of the 12 ms budget for Phase 3/4 projectiles and gems), else no separation. Result and chosen strategy logged in `docs/perf.md` and `docs/decisions.md`, p95 of the chosen strategy ≤ 12 ms: manual (main session runs it).

## Test plan

| AC | Unit (Vitest) | E2E (Playwright, prod build) | Manual / QA |
|---|---|---|---|
| AC-1 | `enemyMotion`, `spawnTimer`, `hitGate`, `enemies` data | | |
| AC-2 | (gate in AC-1) | spawn on player, hp after step | flash/feel of getting hit |
| AC-3 | | spawn counts, ring distance, pool cap, determinism | enemies appear off screen, never pop in on screen |
| AC-4 | (beyond radius in AC-1) | recycle counter, maxDistance | |
| AC-5 | | hp 0, scene, gameOver state, frozen | GameOver text and layout |
| AC-6 | | Enter + click restart, baseline state, pools, console errors | Space restart, restart feel |
| AC-7 | | `bench({frames:30})` smoke | `npm run bench`, perf.md row |

## Out of scope

- Enemy HP, weapons, kills > 0 (Phase 3). XP, levels > 1, shared pause, Esc (Phase 4). Wave table, swarmer/brute in the spawner, boss, HUD, menu (Phase 5). Hit flash, knockback, screen shake (Phase 6; no knockback per design-numbers).
- Projectiles and gems in the benchmark (they don't exist yet; Phases 3/4 extend `bench`, re-run at Phase 5).
- `__test.seed(n)` hook (not needed yet).

## Open questions

1. **Spawner in Phase 2:** a constant spawner using the first row of the wave table (walker only, 1/s, max 20 alive) until Phase 5 adds `waveAt(t)`. OK?
2. **Enemy data:** `data/enemies.ts` gets walker, swarmer and brute now (numbers are approved; each gets a placeholder circle texture), spawner uses only walker; boss in Phase 5. OK, or walker only?
3. **GameOver as an overlay** over the frozen run (Game scene paused, not stopped), restart with Enter, Space or click. The shared pause mechanism (Phase 4) is separate: death is the end of a run, not a pause. OK?
4. **Separation rule:** bench "none" vs the Arcade group self-collider; collider if its enemy-only p95 ≤ 8 ms, else none. A custom grid push-apart only if you dislike how overlapping enemies look. OK?
5. **Bench:** headed Chromium on your machine via Playwright (real GPU), timing each `game.step()` with `performance.now()` in the page (CPU side; async GPU work isn't counted). Pool size 300 only with `bench=1`. OK?

All five answered yes by the owner. Q2 "do all": `data/enemies.ts` gets walker, swarmer, brute **and boss** (data + placeholder texture only; the spawner uses walker, the boss spawns in Phase 5).

## Decisions (owner approved 2026-11-29)

1. Phase 2 spawner = first wave row (walker, 1 per 1000 ms, max 20 alive) until Phase 5 `waveAt(t)`.
2. All four enemy types in data now; only walker spawns.
3. GameOver is an overlay over the paused Game scene; restart with Enter, Space or click. Not the Phase 4 pause mechanism.
4. Separation: Arcade group self-collider if enemy-only bench p95 ≤ 8 ms, else none.
5. Bench: headed Chromium via Playwright, in-page `performance.now()` per `game.step()`; pool 300 only with `test=1&bench=1`.
6. (After critic) RNG is **not** reseeded on restart: runs on one page load continue the stream. Tests stay deterministic because each starts from a fresh page.
7. (After critic) Production seed: without a valid `seed` param **and** without `test=1`, `main.ts` picks a random seed with `crypto.getRandomValues` (boot only, not game code). `?test=1` without `seed` keeps seed 1. Replaces "else 1" for production loads.
8. (After critic) If the bench picks `arcade` and any AC fails under it, stop and ask the owner; no bound is widened.

## Implementation plan

Read the `phaser-patterns` skill first. Phaser 3.90 facts verified in `node_modules/phaser/src`:
- `SceneManager.start(key)` on a RUNNING/PAUSED scene calls `sys.shutdown()` then `sys.start(data)`, so `create()` runs again on the **same scene instance**. Class field initializers do **not** rerun: every per-run field must be reset in `create()`.
- `Systems.shutdown` only emits `SHUTDOWN`; it does **not** remove listeners on `scene.events`. Anything we `on()` there must be `off()`ed on `SHUTDOWN` (existing code already does this for `PRE_UPDATE`).
- `DisplayList.shutdown` destroys every child (pooled enemies included, active or not). A physics group made with `physics.add.group` sits on the scene's UpdateList, and `UpdateList.shutdown` calls `destroy(true)` on it, so the group and its children are already gone when our `SHUTDOWN` handler runs. `group.destroy(false)` there is a harmless no-op (Group.js guards it); keep it for clarity. After shutdown `group.children` is `undefined`, so the `registerPool` closures must not be called between shutdown and the next `create()` (the overlay refresh runs on its own scene's update; safe because restart shutdown + create happen in the same `processQueue`).
- On restart the Arcade **World is destroyed and a new one built** (ArcadePhysics `shutdown`/`start`). Never cache `physics.world` or `physics.add` across runs; colliders/overlaps are recreated in `create()`.
- `KeyboardPlugin.shutdown` removes all keys; it also resets keys on scene `PAUSE`.
- `Systems.step`: `PRE_UPDATE` → `UPDATE` (Arcade `World.update`: body `preUpdate` integrates velocity, then tree rebuild, then colliders/overlaps run, so overlap callbacks fire **during `UPDATE`**, after movement) → `scene.update` → `POST_UPDATE`. There is **no status check inside a step**, and `ScenePlugin.pause()` / `launch()` are **queued** (run in `processQueue` at the start of the next game step). So after the fatal hit, this frame's `scene.update` still runs (guard with a `runEnded` flag), and if death lands on the last frame of a `step()` call, `state()` shows `scene === 'Game'` with a non-null `gameOver` until the next step. Tests for GameOver always step past the death frame (AC-5 does).
- Arcade `useTree` is true by default; `collideGroupVsGroup(g, g)` queries the RTree per body. That is cheap while bodies are spread out, but in a jam each query returns most bodies; the benchmark measures that case. Don't log "O(n log n)" as a fact.
- `ScenePlugin.start(key)` queues `stop(self)` + `start(key)`; they run at the start of the next game step.
- **Keyboard** DOM events are handled **synchronously**: the KeyboardManager pushes the event and emits `MANAGER_PROCESS` right away, so key handlers fire at press time even while the loop sleeps. The queue is only cleared on `POST_STEP`, so while the loop sleeps each new key event replays the whole uncleared queue (the duplicate check only catches the previous event): Enter down, Enter up, Space down fires the Enter handler twice. The GameOver `restarting` guard is load-bearing. **Pointer** DOM events are also handled immediately. The scene switch either triggers is queued, so tests press/click and then `step()`.

### Files

| File | New/changed | Content |
|---|---|---|
| `src/data/enemies.ts` | new | `EnemyId`, `EnemyDef`, `ENEMIES` (4 entries), `isEnemyId` |
| `src/data/world.ts` | new | ring, R, pool sizes, `Separation`, `ENEMY_SEPARATION` |
| `src/data/waves.ts` | new | `EARLY_WAVE` (Phase 2 constant spawner) |
| `src/data/player.ts` | changed | `invulnerabilityMs: 500`; comment: values from design-numbers |
| `src/logic/enemyMotion.ts` | new | `chaseVelocity`, `isBeyondRadius`, `pointOnRing` |
| `src/logic/spawnTimer.ts` | new | fixed-interval spawn timer |
| `src/logic/hitGate.ts` | new | invulnerability window |
| `src/logic/runSummary.ts` | new | `RunSummary` type, `formatRunTime` |
| `src/util/stats.ts` | new | `percentile` (nearest rank) for the bench |
| `src/util/launchParams.ts` | changed | `bench`, `separation` (`sep`) |
| `src/systems/runOptions.ts` | new | enemy pool size + separation for this page load |
| `src/systems/invincibility.ts` | new | module-level invincible flag (like `moveInput.ts`) |
| `src/systems/EnemySystem.ts` | new | pool, spawn, chase, recycle, stats |
| `src/systems/Spawner.ts` | new | spawn timer → `EnemySystem.spawnOnRing` |
| `src/entities/Enemy.ts` | new | pooled arcade sprite |
| `src/entities/Player.ts` | changed | hit gate, `tryDamage`, `isInvulnerable` |
| `src/scenes/BootScene.ts` | changed | `enemy-<id>` textures |
| `src/scenes/GameScene.ts` | changed | enemies, spawner, contact, death, reset in `create` |
| `src/scenes/GameOverScene.ts` | new | overlay + restart |
| `src/debug/debugStats.ts` | changed | `registerPool` replaces an entry with the same name |
| `src/debug/bench.ts` | new | formation + timed loop |
| `src/debug/testHooks.ts` | changed | `spawn`, `setInvincible`, `bench`, new `state()` fields |
| `src/main.ts` | changed | `GameOverScene` in scene list; bench run options |
| `scripts/bench.mjs` | new | serves `dist/`, runs both separations in headed Chromium |
| `package.json` | changed | `"bench": "npm run build && node scripts/bench.mjs"` |

### Interfaces

```ts
// src/data/enemies.ts
export type EnemyId = 'walker' | 'swarmer' | 'brute' | 'boss';
/** Base stats of one enemy type (design-numbers §2). Speeds px/s, radius px. */
export interface EnemyDef {
  readonly id: EnemyId; readonly hp: number; readonly speed: number;
  readonly contactDamage: number; readonly xp: number; readonly radius: number;
  readonly color: number; // placeholder circle fill
}
export const ENEMIES: Readonly<Record<EnemyId, EnemyDef>>;
// hp/speed/contactDamage/xp/radius: walker 10/70/8/1/14, swarmer 6/115/5/1/10, brute 50/50/15/4/22, boss 2000/75/30/0/40
// colours (distinct from the yellow player): walker 0xc0504d red, swarmer 0x9b59b6 purple, brute 0x4f7f4f green, boss 0x8b1a1a dark red
export function isEnemyId(value: string): value is EnemyId;
```

```ts
// src/data/world.ts
export type Separation = 'none' | 'arcade';
export const WORLD = { spawnRingRadius: 600, recycleRadius: 900, enemyPoolSize: 150, benchEnemyPoolSize: 300 } as const;
/** Chosen by `npm run bench` (slice 03). Implementer sets 'none'; main session updates it after the bench. */
export const ENEMY_SEPARATION: Separation = 'none';
```

```ts
// src/data/waves.ts
/** First row of design-numbers §4. Phase 5 replaces it with the full schedule. */
export const EARLY_WAVE: { readonly spawnIntervalMs: number; readonly maxAlive: number; readonly enemy: EnemyId } =
  { spawnIntervalMs: 1000, maxAlive: 20, enemy: 'walker' };
```

```ts
// src/logic/enemyMotion.ts (no Phaser; Vec2 from ./movement)
/** Velocity of length `speed` from (ex,ey) toward (px,py) into `out`; (0,0) if the points coincide. */
export function chaseVelocity(ex: number, ey: number, px: number, py: number, speed: number, out: Vec2): Vec2;
/** True if the distance is strictly greater than `radius`. Squared math, no sqrt. */
export function isBeyondRadius(ex: number, ey: number, px: number, py: number, radius: number): boolean;
/** (cx + r·cos a, cy + r·sin a) into `out`. Angle in radians. */
export function pointOnRing(cx: number, cy: number, radius: number, angle: number, out: Vec2): Vec2;
```

```ts
// src/logic/spawnTimer.ts
export interface SpawnTimer {
  /** Adds deltaMs; returns how many intervals completed (spawns due). RangeError on negative/non-finite. */
  advance(deltaMs: number): number;
}
/** RangeError unless intervalMs finite and > 0. Same 1e-6 tolerance as runClock, so 60 × (1000/60) gives 1 spawn. */
export function createSpawnTimer(intervalMs: number): SpawnTimer;
```

```ts
// src/logic/hitGate.ts
export interface HitGate {
  /** True and starts the window if no hit yet or nowMs ≥ last hit + windowMs; else false. */
  tryHit(nowMs: number): boolean;
  /** True while a hit happened and nowMs < last hit + windowMs. */
  isInvulnerable(nowMs: number): boolean;
  reset(): void;
}
export function createHitGate(windowMs: number): HitGate; // RangeError unless finite and ≥ 0
```

```ts
// src/logic/runSummary.ts
export interface RunSummary { timeMs: number; kills: number; level: number }
/** 'm:ss', seconds floored: 0 → '0:00', 6000 → '0:06', 59999 → '0:59', 65000 → '1:05', 600000 → '10:00'. RangeError on negative/non-finite. */
export function formatRunTime(ms: number): string;
```

```ts
// src/util/stats.ts
/** Nearest-rank percentile of an ascending-sorted array: index ceil(p/100·n) − 1, clamped to [0, n−1]. RangeError on empty array or p outside [0,100]. */
export function percentile(sortedAscending: readonly number[], p: number): number;
```

```ts
// src/util/launchParams.ts — LaunchParams gains:
bench: boolean;                  // bench=1
separation: Separation | null;   // sep=none|arcade, anything else null
seedProvided: boolean;           // true only when a valid seed param was parsed (seed stays 1 otherwise, as now)
```
`main.ts` seed choice (decision 7): `const seed = params.seedProvided || params.test ? params.seed : crypto.getRandomValues(new Uint32Array(1))[0]!` → `setGameSeed(seed)`, and pass `seed` (not `params.seed`) to `installTestHooks`, so `state().seed` reports the seed in use. Comment the why (production runs should differ; tests need seed 1 by default).

```ts
// src/systems/runOptions.ts
export interface RunOptions { enemyPoolSize: number; separation: Separation }
export function setRunOptions(options: RunOptions): void; // RangeError unless pool size is a positive integer
export function getRunOptions(): Readonly<RunOptions>;    // default { WORLD.enemyPoolSize, ENEMY_SEPARATION }
```
`main.ts`: `if (params.test && params.bench) setRunOptions({ enemyPoolSize: WORLD.benchEnemyPoolSize, separation: params.separation ?? ENEMY_SEPARATION })`, before `new Phaser.Game`.

```ts
// src/systems/invincibility.ts
export function setInvincible(on: boolean): void;
export function isInvincible(): boolean; // false by default; survives restarts (module-level, like setMove)
```

```ts
// src/entities/Enemy.ts
export class Enemy extends Phaser.Physics.Arcade.Sprite {
  def: EnemyDef; // type of the current life; ENEMIES.walker until first spawn
  constructor(scene: Phaser.Scene, x: number, y: number); // texture 'enemy-walker'; used as group classType.
  // Only super(...). No scene.add.existing / physics.add.existing / setCircle here (Group.create + PhysicsGroup do that).
  /** setTexture(`enemy-${def.id}`), enableBody(true, x, y, true, true), body.setCircle(def.radius, 0, 0), velocity 0. */
  spawn(def: EnemyDef, x: number, y: number): void;
  /** disableBody(true, true). */
  release(): void;
}
```
Call `setCircle` **after** `setTexture` on every spawn (types differ in size; textures are exactly 2r × 2r, so offset 0 centres the circle).

```ts
// src/systems/EnemySystem.ts
export class EnemySystem {
  readonly group: Phaser.Physics.Arcade.Group;
  /** Enemies moved back to the ring for being beyond R this run. */
  recycledCount: number;
  constructor(scene: Phaser.Scene, player: Player, poolSize: number);
  // group = scene.physics.add.group({ classType: Enemy, maxSize: poolSize });
  // preallocate in TWO loops: first `poolSize` × group.create(0, 0, 'enemy-walker', undefined, false, false),
  // then release() every child. (A get-then-release loop would reuse the same member and build a pool of 1.)
  // The physics group's createCallbackHandler adds the body; the Enemy ctor must NOT call physics.add.existing.
  // registerPool({ name: 'enemies', active: () => group.countActive(true), total: () => group.getLength() })
  /** First inactive member spawned at (x, y); null when the pool is full. */
  spawnAt(id: EnemyId, x: number, y: number): Enemy | null;
  /** spawnAt on the spawn ring around the player, angle = gameRng().float(0, 2π). */
  spawnOnRing(id: EnemyId): Enemy | null;
  /** PRE_UPDATE: for each active enemy: beyond R → move onto the ring (new seeded angle, body.reset), recycledCount++;
   *  then set chase velocity at def.speed. Index loop over group.getChildren(); one reusable Vec2; no allocation. */
  update(): void;
  activeCount(): number;
  totalCount(): number;
  /** Max distance of an active enemy from the player; 0 when none. For state() only. */
  maxDistanceFromPlayer(): number;
  /** group.destroy(false). Called from GameScene SHUTDOWN. */
  destroy(): void;
}
```
Recycling moves the same enemy onto the ring instead of release + get: same outcome as design-numbers §5 ("returned to the pool and respawned on the ring"), no pool churn, and `active` doesn't flicker. Logged in decisions.md.

```ts
// src/systems/Spawner.ts
export class Spawner {
  constructor(enemies: EnemySystem); // createSpawnTimer(EARLY_WAVE.spawnIntervalMs)
  /** Called from GameScene.update with the frames the run clock just ticked.
   *  due = timer.advance(ticked * FRAME_MS); for each due: if enemies.activeCount() < EARLY_WAVE.maxAlive → spawnOnRing(EARLY_WAVE.enemy).
   *  Due spawns at the cap are dropped, not queued. */
  update(tickedFrames: number): void;
}
```
Driving the spawner from the run clock's ticked frames keeps spawn time equal to run-clock time and skips the creation step for free. Spawns happen in `update()` (after physics), so a new enemy first moves on the next frame: the AC-3 ring distance is exactly 600 after `step(1000)`.

```ts
// src/entities/Player.ts — adds
private readonly hitGate: HitGate; // createHitGate(PLAYER.invulnerabilityMs)
/** Applies damage unless invincible (systems/invincibility) or inside the hit window. Returns true if HP changed. */
tryDamage(amount: number, nowMs: number): boolean;
isInvulnerable(nowMs: number): boolean;
```
Feedback: in the PRE_UPDATE handler, `player.setAlpha(player.isInvulnerable(now) ? 0.5 : 1)`. No tween (tweens run on `Date.now()`).

```ts
// src/scenes/GameScene.ts — key 'Game'
export class GameScene extends Phaser.Scene {
  clock!: RunClock; player!: Player; enemies!: EnemySystem;
  kills = 0;            // Phase 3 increments
  level = 1;            // Phase 4 changes
  runSummary: RunSummary | null = null;
  private spawner!: Spawner; private runEnded = false; // + existing fields
  create(): void {
    // RESET every per-run field here: clock, skipNextUpdate = true, kills = 0, level = 1, runSummary = null, runEnded = false
    // background, player, controller, camera as now
    // const options = getRunOptions(); enemies = new EnemySystem(this, player, options.enemyPoolSize); spawner = new Spawner(enemies)
    // physics.add.overlap(player, enemies.group, this.onEnemyContact)
    // if (options.separation === 'arcade') physics.add.collider(enemies.group, enemies.group)
    // events.on(PRE_UPDATE, this.onPreUpdate): one handler: controller.update(); enemies.update(); player alpha
    // SHUTDOWN (once): off PRE_UPDATE, off FOLLOW_UPDATE, enemies.destroy()
  }
  private readonly onEnemyContact = (playerObj, enemyObj): void => {
    // if runEnded return; const enemy = enemyObj as Enemy;
    // player.tryDamage(enemy.def.contactDamage, clock.elapsedMs); if (player.health.dead) endRun()
  };
  private endRun(): void {
    // runEnded = true; runSummary = { timeMs: clock.elapsedMs, kills, level };
    // player body velocity 0; scene.launch('GameOver', runSummary); scene.pause()
  }
  override update(_t, delta): void {
    // skipNextUpdate → clear and return (as now); runEnded → return (pause doesn't stop this frame's update)
    // const ticked = clock.advance(delta); spawner.update(ticked)
  }
}
```
Hit timing (AC-2/AC-5): the overlap callback in frame k sees `elapsedMs` = round((k−1)·1000/60), because the clock ticks later in that frame. Frame 1 → 0 ms, frame 31 → 500 ms, frame 361 → 6000 ms (13th hit, 13 × 8 ≥ 100), so `timeMs` is 6000 and frozen there.

```ts
// src/scenes/GameOverScene.ts — key 'GameOver'
export class GameOverScene extends Phaser.Scene {
  init(data: RunSummary): void;
  create(): void {
    // restarting = false; full-screen rect 0x000000 alpha 0.6 (scrollFactor 0); centred texts:
    // "Game Over" (48px), `Time ${formatRunTime(timeMs)}`, `Kills ${kills}`, `Level ${level}`, "Press Enter or click to restart"
    // input.keyboard.on('keydown-ENTER' / 'keydown-SPACE', restart); input.on('pointerdown', restart)
  }
  private restarting = false; // instance field, reset in create()
  // The guard is load-bearing: while the loop sleeps, Phaser replays queued key events, so one Enter can fire twice.
  private readonly restart = (): void => { if (this.restarting) return; this.restarting = true; this.scene.start('Game'); };
}
```
`main.ts` scene list: `[BootScene, GameScene, GameOverScene, DebugOverlayScene]` (GameOver's backdrop must not cover the overlay).
Listeners on the GameOver scene's own input plugins are removed by their shutdown. Game is paused (not stopped), so `scene.start('Game')` restarts it.

```ts
// src/debug/debugStats.ts
/** Adds a pool, or replaces the one with the same name (scene restarts re-register). */
export function registerPool(stat: PoolStat): void;
```

```ts
// src/debug/bench.ts
export interface BenchOptions { frames?: number; warmup?: number } // defaults 600, 60; positive integers (warmup ≥ 0) else RangeError
export interface BenchResult { frames: number; enemies: number; p50Ms: number; p95Ms: number; maxMs: number; separation: Separation }
/** Fixed formation slot i: ring = floor(i / 30), radius 150 + 60·ring, angle 2π·(i mod 30)/30 around (0,0). No RNG. */
export function benchFormationPoint(index: number, out: Vec2): Vec2;
/** Sleeps the DebugOverlay scene if it is active (its Text.setText every 15 frames would sit right in p95)
 *  and wakes it afterwards. Fills the enemy pool with walkers at formation points, turns invincibility on, runs `warmup` untimed
 *  frames then `frames` timed frames via `stepFrame()` (each a rendering game.step), restores invincibility,
 *  returns percentiles from util/stats. `enemies` = active count after timing. */
export function runBench(scene: GameScene, stepFrame: () => void, options: BenchOptions): BenchResult;
```

```ts
// src/debug/testHooks.ts — TestApi gains
setInvincible(on: boolean): void;
/** Spawns `count` enemies of `type` at `at`, or on the ring (seeded angles) without `at`. Returns how many spawned (pool may be full).
 *  TypeError on unknown type; RangeError unless count is a non-negative integer; Error before ready or once the run
 *  ended (check `scene.runSummary !== null`, not only isActive('GameOver'): launch is queued). */
spawn(type: string, count: number, at?: { x: number; y: number }): number;
/** Error before ready. Same synthetic time `t` as step(): stepFrame = () => { t += FRAME_MS; game.step(t, FRAME_MS) }. */
bench(options?: BenchOptions): BenchResult;
// TestState changes: scene: 'Game' | 'GameOver' (GameOver if game.scene.isActive('GameOver'))
// player gains invulnerable: boolean (hit window only, not the invincible flag)
// enemies: { active; total; recycled; maxDistance } | null
// pools: { name; active; total }[]   (from getPools())
// kills: number; level: number; gameOver: RunSummary | null  (scene.runSummary)
```

### bench script (`scripts/bench.mjs`)

`npm run bench` = `npm run build && node scripts/bench.mjs`. The script: `import { preview } from 'vite'`, serve `dist/` on port 4174 (`strictPort`); `import { chromium } from '@playwright/test'`, `launch({ headless: process.argv.includes('--headless') })`, viewport 1280×720. For `sep` in `['none', 'arcade']`: new page, collect console errors, `goto /?test=1&bench=1&seed=1&sep=<sep>`, wait for `__test.ready`, `evaluate(() => __test.bench({ frames: 600 }))`, print a row (`separation enemies p50 p95 max`). Close the browser and server; exit 1 on console errors or `enemies !== 300`. Print `git rev-parse --short HEAD` and the WebGL `UNMASKED_RENDERER_WEBGL` string (via `WEBGL_debug_renderer_info` on a canvas in the page) for the perf.md row: headed Chromium can silently fall back to SwiftShader, which makes the numbers meaningless.

Workload note for perf.md: all 300 walkers converge on the idle player (inner ring arrives ≈ 2 s, outer ≈ 9.9 s), so the 600 timed frames are mostly the convergence/jam phase. Fixed worst case by design.

Boss slot: design-numbers §6 says "150 + 1 boss slot". The boss will be a separate sprite outside the enemy pool (Phase 5), so `enemies.total === 150` stays true.

### Test notes (for test-author)
- Unit: `enemyMotion.test.ts`, `spawnTimer.test.ts`, `hitGate.test.ts`, `enemies.test.ts` (AC-1); `runSummary.test.ts` (AC-5, `formatRunTime` cases above); `stats.test.ts` (AC-7: [1..100] p50 → 50, p95 → 95, p100 → 100, single element, empty throws); `debugStats.test.ts` (AC-6: registering the same name twice keeps one entry, the newer); `launchParams.test.ts` extended (AC-7: `bench=1&sep=arcade` → true, 'arcade'; `sep=foo` → null; default false / null. AC-3: `seed=42` → `seedProvided` true; no seed, `seed=abc`, `seed=4294967296` → `seedProvided` false and seed 1). Random production seed itself: manual / QA (two dev-server loads without `?test=1` show different `state().seed`).
- E2E: `tests/e2e/enemies.spec.ts` (AC-2, 3, 4), `tests/e2e/gameover.spec.ts` (AC-5, 6), `tests/e2e/bench.spec.ts` (AC-7 smoke: `?test=1&bench=1&seed=1`, `bench({ frames: 30 })`, `enemies === 300`, `separation` is 'none' or 'arcade'). Fresh page per test where the spec says "fresh page". `setInvincible` is module-level and survives restarts within a page.
- No auto spawn before run-clock 1000 ms, so `spawn` + small steps right after ready see only the enemies the test made.
- AC-6 click: `page.mouse.click` at the canvas box centre, then `step(100)`. Collect `console` errors and `pageerror` for the whole test.
- AC-7 smoke also asserts `state().overlayVisible === true` after `bench()` (overlay woken again).
- **Existing e2e must stay green, and some now need a precondition.** With the spawner on, an idle player is touched at ≈ 9.2 s and dies ≈ 6 s later, and the run clock freezes at death. So `harness.spec.ts` AC-7 (`step(60000)` → 3600 frames) and the `step(600000)` → 36000 test, plus any other test that steps an idle or slow player past ≈ 9 s, call `setInvincible(true)` right after ready. dev-plan §4.2: "always `setInvincible` when a test isn't about damage". This adds a precondition; it doesn't change any assertion. Check `player.spec.ts` (AC-4 `step(10000)` moves the player at 160 px/s, faster than walkers, so hp isn't asserted there; leave it unless it fails). Note the runtime of the 36000-frame test with 20 enemies in the report.
- The determinism tests (harness AC-3, player) compare two pages with the same seed; spawns are seeded, so they stay equal.

### Pitfalls to add to phaser-patterns (main session, docs step)
Reset per-run fields in `create()` (scene instances are reused on restart); `off()` every `scene.events` listener on `SHUTDOWN`; physics groups are destroyed by UpdateList on shutdown, and the Arcade World is rebuilt (don't cache either); `ScenePlugin.pause/launch` are queued and the current frame's `update()` still runs; keyboard events replay while the loop sleeps (guard one-shot handlers); preallocate pools with `create` × n then release (not get/release); `setCircle` after `setTexture` on pooled sprites.

Docs step also updates: CLAUDE.md (`bench` command no longer "planned"; status line), `code-overview.md` (new modules, enemy/GameOver mechanisms), perf.md, decisions.md, roadmap.

### Critic (2026-11-29)
Verdict: sound with changes; all AC numbers re-derived and achievable with `sep=none`. Accepted: BLOCKER harness tests die idle (→ `setInvincible` precondition in test notes); MAJOR overlay in bench p95 (→ sleep overlay); MAJOR wrong Phaser facts (group destroyed by UpdateList, keyboard synchronous with replay, pause/launch queued, World rebuilt, RTree not O(n log n) in a jam; all corrected above); MAJOR separation switch after QA (→ bench before QA + re-verify); MINOR pool preallocation wording, boss outside pool, scene order, bench renderer string and workload note, docs list. Owner questions answered: decisions 6–8. None rejected.

### Order of work
1. Data (`enemies`, `world`, `waves`, `player`), `logic/` (`enemyMotion`, `spawnTimer`, `hitGate`, `runSummary`), `util/stats`, `launchParams` → unit tests green.
2. BootScene textures, `Enemy`, `EnemySystem`, `invincibility`, `runOptions`, `debugStats` replace → `spawn` hook; AC-3/AC-4 e2e.
3. `Player.tryDamage`, overlap, `Spawner` → AC-2.
4. `endRun`, `GameOverScene`, restart resets → AC-5/AC-6.
5. `bench.ts`, `bench` hook, `scripts/bench.mjs`, npm script → AC-7 smoke; `npm run verify` green.
6. Main session runs `npm run bench` **right after step 5, before QA**, sets `ENEMY_SEPARATION`, and re-runs the full `npm run verify`. If `arcade` is chosen and any AC fails under it (e.g. enemy pushes during `UPDATE` breaking AC-4's 902 bound, or AC-2/AC-3 with stacked walkers), stop and ask the owner; don't loosen the bound. Then log perf.md + decisions.md.

## Report
**Status:** DONE · **Date:** 2026-11-29

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/{enemyMotion,spawnTimer,hitGate,enemies}.test.ts "AC-1: …" (28) | pass |
| AC-2 | tests/e2e/enemies.spec.ts "AC-2: …" (4); unit invincibility/player data (3) | pass; hit feel: QA checked hp/i-frames, flash not watched live |
| AC-3 | tests/e2e/enemies.spec.ts "AC-3: …" (12); unit world/waves/runOptions/seed (8) | pass; off-screen spawns: QA by arithmetic + maxDistance; random prod seed: QA pass (2 dev loads differ) |
| AC-4 | tests/e2e/enemies.spec.ts "AC-4: …" (4) | pass (also under arcade separation) |
| AC-5 | tests/e2e/gameover.spec.ts "AC-5: …" (4); unit runSummary (2) | pass; GameOver text/layout: QA pass (1280×720, 640×400) |
| AC-6 | tests/e2e/gameover.spec.ts "AC-6: …" (5); unit debugStats (2) | pass; Space restart: QA pass (4 cycles, pools back to 0/150) |
| AC-7 | tests/e2e/bench.spec.ts "AC-7: …" (7); unit stats/launchParams/runOptions (17) | pass; `npm run bench`: p95 none 0.40 ms, arcade 0.80–1.00 ms (RTX 4070 Ti) → arcade chosen, logged in perf.md |

`npm run verify` (main session, final): 116 unit, 72 e2e green. `npm run bench` exits 0.

**Done vs plan:** as planned. Overlap callback typed as `ArcadePhysicsCallback` (narrower types didn't typecheck); `bench.mjs` has JSDoc types (tsc checks .mjs). Review fixes added: `spawn` validates `at`, bench centres on the player and refuses after run end, try/finally restore.

**Problems:**
- Critic: 1 BLOCKER (harness tests would die idle → `setInvincible` precondition), 3 MAJOR (overlay in bench p95; five wrong Phaser facts; separation switch after QA), 6 MINOR. All fixed in the plan; owner answered RNG/seed/arcade questions (decisions 6–8).
- Existing tests: two `launchParams` `toEqual` and one `player.spec` `toEqual` gained the new fields (stricter, main session); harness long tests got `setInvincible(true)` (precondition only).
- Bench first exited 1 on the known favicon 404 → script ignores only `/favicon.ico`.
- Code review: 5 nits. Fixed 3 behind regression tests (spawn non-finite `at`; bench after run end; bench formation centred on player) + try/finally; docs nit done in docs step; `isInvincible` in `tryDamage` dismissed (state flag, not a test-mode branch; decisions.md).
- test-author's first formation regression test asserted absolute `recycled === 0`, which the walk itself breaks; changed to a delta.

**Open:**
- MINOR (QA): frozen player sprite sits behind the GameOver "Time" line (roadmap Ideas). 150 enemies stacked on one exact point (hook-only) spread to ~440 px before converging. Favicon 404 (known).
- Not verified: 1–2 min hand keyboard play, tab blur / resize during a live run, invulnerability flash watched live. Bench timing is CPU-side only. CI on GitHub / Pages URL still pending from Phase 1.
