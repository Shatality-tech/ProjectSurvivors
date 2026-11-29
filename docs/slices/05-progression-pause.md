# Slice 05: Progression + pause (Phase 4)

## Goal

Kills drop pooled XP gems that the player collects (magnet within the pickup radius); XP levels the player up along the design curve, and each level opens a level-up overlay with 3 seeded choices that apply real Bolt upgrades. One pause mechanism serves the level-up overlay, Esc and tab blur. Bolt `count > 1` and `pierce > 1` work correctly.

Numbers from `docs/design-numbers.md`: `xpToNext(L) = 5 + 4(L−1) + (L−1)²`; one gem per kill worth the enemy's XP (walker 1, swarmer 1, brute 4, boss 0 = no gem); pickup radius 48 px, attracted gems fly at 300 px/s; gem pool 200, full pool → the new gem's XP goes to the oldest active gem; gems beyond R are kept; Heal = +30 HP capped at max; Bolt L2 +1 bolt, L3 +5 dmg, L4 −20% cooldown, L5 +1 bolt +1 pierce.

## Acceptance criteria

Common e2e setup unless stated: `/?test=1&seed=1`, `ready`, `setInvincible(true)`, `setSpawning(false)`, player idle at (0, 0).

**AC-1: XP and pause logic (pure, unit).**
- `xpToNext(L)`: 1 → 5, 2 → 10, 3 → 17, 4 → 26, 5 → 37, 6 → 50, 8 → 82, 10 → 122, 12 → 170, 13 → 197. Cumulative XP to reach level 5 / 10 / 13 = 58 / 393 / 830. Level 0, negative or non-integer → `RangeError`.
- Progression (starts level 1, xp 0): `addXp(4)` → 0 levels gained, xp 4; `addXp(1)` → 1 gained, level 2, xp 0; from fresh, `addXp(15)` → 2 gained, level 3, xp 0; from fresh, `addXp(16)` → level 3, xp 1 (carry-over). `addXp(0)` → 0. Negative, non-finite or non-integer → `RangeError`.
- Pause state: starts running (reason `null`). `pause('levelUp')` → true, reason `levelUp`; a second `pause('menu')` → false (reason stays `levelUp`); `resume('menu')` → false; `resume('levelUp')` → true, running. `pause('menu')` then `resume('menu')` → running. `end()` → every later `pause` returns false.

**AC-2: Upgrade picks and weapon levels (pure, unit).**
- `pickUpgrades(options, levels, rng, 3)` with a 5-option test catalog (max levels 5): returns 3 choices, ids distinct, each `level` = current + 1; an option at its max level is never offered; with 2 available → those 2 plus 1 Heal; with 0 available → 3 Heals; same seed and inputs → identical result; over seeds 1..200 every available option appears at least once in slot 0 (no positional bias).
- Real catalog (`data/upgrades.ts`): Bolt at L1 → choices are exactly `{ id: 'bolt', level: 2 }` once plus 2 Heals (order seeded); Bolt at L5 → 3 Heals. Data check: every upgrade id refers to an existing weapon, max level = `upgrades.length + 1`.
- Cooldown duration change: a 800 ms cooldown fired at 0, then `setDuration(640)` → `tryFire(639)` false, `tryFire(640)` true (last fire kept).
- Hit list (pierce): capacity 2; `add(7)`, `has(7)` true, `has(8)` false; `clear()` → `has(7)` false. Over-capacity `add` → `RangeError`.
- Nearest N: `findNearestInRange` with an exclusion list returns the 2nd and 3rd nearest in order when the nearest (and 2nd) are excluded; with all in-range targets excluded → −1. No allocation (code review).
- Oldest gem: among active items with a `spawnOrder`, returns the index of the lowest; none active → −1.

**AC-3: Gems and magnet.** Weapons off (`setWeapons(false)`) unless stated.
- `dropGem(100, 0, 1)` → `gems.active === 1`; `step(1000)` → still 1, `xp === 0` (outside the 48 px pickup radius, it stays put).
- Then `dropGem(40, 0, 1)`, `step(500)` → `gems.active === 1` (only the far gem), `xp === 1` (attracted and collected).
- Fresh page, weapons on: `spawn('walker', 1, { x: 200, y: 0 })`, `step(1000)` → `kills === 1`, `gems.active === 1`, `gems.xpTotal === 1`, `xp === 0`. Then `setMove(1, 0)`, `step(1500)` → `gems.active === 0`, `xp === 1`.
- Fresh page: 201 × `dropGem(300, 0, 1)` → `gems.active === 200`, `gems.total === 200`, `gems.xpTotal === 201` (the 201st gem's XP went to the oldest).

**AC-4: Level-up overlay pauses the run.**
- `grantXp(4)`, `step(100)` → `level === 1`, `xp === 4`, `xpToNext === 5`, `overlay === null`, `elapsedMs === 100`.
- `grantXp(1)`, `step(1000)` → `level === 2`, `xp === 0`, `xpToNext === 10`, `overlay === 'levelUp'`, `paused === true`, `elapsedMs === 100` (not one frame more). `levelUp.choices` has 3 entries: `{ id: 'bolt', level: 2 }` exactly once, the other two `{ id: 'heal', level: 0 }`.
- `pickUpgrade(i)` with `i` = index of the Bolt choice → `weapons[0]` is `{ id: 'bolt', level: 2, count: 2, … }`; `step(1000)` → `overlay === null`, `paused === false`, `elapsedMs === 1100`.
- Fresh page: `grantXp(15)` → `level === 3`; `step(100)` → `overlay === 'levelUp'`; pick Bolt → overlay still `levelUp`, choices now offer `{ id: 'bolt', level: 3 }`; pick Bolt → `step(100)` → `overlay === null`, bolt level 3, damage 15.
- Heal: weapons off, `setInvincible(false)`, `spawn('walker', 1, { x: 0, y: 0 })`, `step(100)` → `hp === 92`; `grantXp(5)`, `step(100)`, pick a Heal → `hp === 100` (capped).
- `pickUpgrade` with no overlay open → `Error`; index outside 0..2 or non-integer → `RangeError`. Two pages with seed 1 after `grantXp(58)` give identical `levelUp.choices`.
- Overlay look and input by keys 1/2/3 and mouse click: manual / QA.

**AC-5: One pause for Esc and tab blur.**
- `setMove(1, 0)`. Press Escape, `step(100)` → `overlay === 'pause'`, `paused === true`; read `elapsedMs` = E and `player.x` = X; `step(1000)` → `elapsedMs === E`, `player.x === X`. Press Escape, `step(100)`, read E2; `step(1000)` → `elapsedMs === E2 + 1000`, `overlay === null`.
- Dispatch `window` `blur`, `step(100)` → `overlay === 'pause'`. Dispatch `focus`, `step(1000)` → still paused, `elapsedMs` unchanged. Escape resumes. Same for `visibilitychange` to hidden.
- With the level-up overlay open: Escape and blur do nothing (`overlay` stays `levelUp`); after the pick the run resumes with no pause overlay.
- After GameOver: Escape and blur do nothing (`scene === 'GameOver'`, `overlay === null`).
- Pause overlay look ("Paused, press Esc to resume"): manual / QA. A real tab switch / alt-tab in the browser: manual / QA.

**AC-6: Bolt upgrades in play.**
- `count` 2 hits distinct targets: Bolt at L2 (via `grantXp(5)` + pick, then `step(100)`), walkers at (200, 0) and (−200, 0), `step(600)` → `kills === 2` (one bolt each; before the 2nd volley at 800 ms).
- Pierce 2 hits each enemy once per bolt: Bolt at L5 (via `grantXp(58)` + 4 Bolt picks, `step(100)`), `spawn('brute', 1, { x: 300, y: 0 })`. The first volley (3 bolts × 15 dmg, all at the only target) lands at ~0.61 s: `step(1000)` → `kills === 0`, `enemies.active === 1` (45 dmg < 50 HP; a bolt hitting twice would deal 90). The 2nd volley (640 ms cooldown) lands at ~1.18 s: `step(1500)` total → `kills === 1`.

**AC-7: Restart, pools and bench.**
- `gems.total === 200` at ready and after any steps; `pools` has exactly one `gems` entry.
- Run to level 2 (`grantXp(5)`, pick Bolt), then die (weapons off, `setInvincible(false)`, `spawn('brute', 1, { x: 0, y: 0 })`, step until GameOver) → `gameOver.level === 2`. Restart (Enter, `step(100)`) → `level === 1`, `xp === 0`, `weapons[0].level === 1`, `gems` `{ active: 0, total: 200 }`, one `gems` pool entry, `overlay === null`, `paused === false`. Read `elapsedMs` = E0 (≈ 83: the restart frame runs `create()` and the skipped first `update()`); `grantXp(4)`, `step(100)` → `elapsedMs === E0 + 100`, `level === 1`; `grantXp(1)`, `step(1000)` → `level === 2`, `overlay === 'levelUp'`, `elapsedMs === E0 + 100`. No console errors.
- `/?test=1&bench=1&seed=1`: `bench({ frames: 30 })` also returns `gems === 200` (minimum active after each timed step; 200 stationary gems outside the pickup radius, so no level-up). `npm run bench` prints a gems column; p95 ≤ 12 ms logged in `docs/perf.md`: manual (main session).

## Test plan

| AC | Unit (Vitest) | E2E (Playwright, prod build) | Manual / QA |
|---|---|---|---|
| AC-1 | `xpCurve`, `progression`, `pauseState` | | |
| AC-2 | `pickUpgrades`, `upgrades` data, `cooldown` (setDuration), `hitList`, `targeting` (exclusion), `oldest` | | |
| AC-3 | | gem stays / attracted / kill drops gem / pool full | gems visible, fly to the player |
| AC-4 | | level-up pause, pick, multi-level, heal, errors, determinism | overlay look, keys 1/2/3, click |
| AC-5 | | Esc pause/resume, blur/hidden, ignored during level-up and GameOver | pause overlay look, real tab switch |
| AC-6 | | L2 distinct targets, L5 pierce once per enemy | 2–3 bolts visibly fan out |
| AC-7 | | pool size, restart baseline, `bench` smoke | `npm run bench`, perf.md row; XP bar + level text |

## Out of scope

- Passives (Swiftness, Might, Haste, Magnet), Orbit, Pulse: Phase 5. The Phase 4 upgrade pool is Bolt L2–L5 only (see Q5).
- HUD beyond a minimal XP bar + "Lv N" text (timer, HP, kills: Phase 5). Menu, audio, pause menu buttons (Esc only).
- Gem art, pickup effects, SFX (Phase 6). Boss XP (boss drops no gem; Phase 5).

## Open questions

1. **New test hook `__test.dropGem(x, y, xp)`.** Drops a gem through the same GemSystem path as a kill. Makes AC-3 exact (positions, pool-full rule) instead of relying on where an enemy happens to die. Listed in CLAUDE.md rule 6 like `spawn`. OK?
2. **Changing a Phase 0b test.** `harness.spec.ts` "AC-3" dispatches blur/focus/hidden/visible and then expects `step(1000)` to advance 60 frames. With tab-blur pause the run now pauses, so that step would advance 0. Proposal: keep its first assertion (`frames === 60` right after the events: the sleeping loop didn't wake), then assert `overlay === 'pause'` after a step, press Escape, and expect the following `step(1000)` to advance exactly 60 frames. This changes the test's contract (on purpose), it doesn't weaken it. OK?
3. **Blur behaviour.** Window blur or tab hidden opens the same Pause overlay as Esc; the game stays paused when focus returns, until Esc (auto-resume would drop the player into a fight unprepared; a click to refocus must not resume either). Esc and blur are ignored while the level-up overlay is open and after GameOver. OK?
4. **Multi-bolt targeting and pierce.** With `count` N, the k-th bolt flies at the k-th nearest enemy in range; if fewer enemies than N are in range, the extra bolts go to the nearest. A bolt hits each enemy at most once (it remembers the life ids it hit; a pooled enemy gets a new life id on every spawn). OK?
5. **Passives stay in Phase 5.** So in Phase 4 most level-ups offer Bolt + 2 Heals, and after Bolt L5 only 3 Heals. Alternative: pull the 4 passives (small: speed, damage, cooldown, pickup radius; math exists) forward into this slice, which makes Phase 5 smaller but this slice bigger. I recommend keeping the roadmap split. OK?
6. **Gem and HUD details.** Gem body radius 5 px, colour green `0x5cff8a` (distinct from the player, enemies and Bolt; added to design-numbers §1). Collected when its centre is within player radius + gem radius (19 px); once inside 48 px a gem keeps flying until collected. Level goes up as soon as XP crosses the threshold; the overlay opens once per gained level. A minimal XP bar + "Lv N" at the top of the screen now. OK?
7. **Level-up input.** Keys 1/2/3 or a click on a card. Each card shows the name and what it does ("Bolt Lv 2: +1 bolt", "Heal: +30 HP"). OK?


All seven answered yes by the owner (2026-11-29).

## Decisions (owner approved 2026-11-29)

1. `__test.dropGem(x, y, xp)`: drops a gem through `GemSystem.drop` (same path as a kill); listed in CLAUDE.md rule 6.
2. `harness.spec.ts` "AC-3" (Phase 0b) is changed: keeps `frames === 60` right after the focus/visibility events, then expects `overlay === 'pause'` after a step, Escape, and exactly 60 more frames from the next `step(1000)`.
3. Blur / tab hidden opens the Esc Pause overlay; stays paused until Esc. Esc and blur are ignored during level-up and after GameOver.
4. k-th bolt at the k-th nearest enemy in range, extras at the nearest; a bolt hits each enemy life once (life id per spawn).
5. Passives stay in Phase 5; Phase 4 upgrade pool = Bolt L2–L5 (+ Heal fillers).
6. Gem radius 5 px, colour `0x5cff8a`; collected within 19 px (player radius + gem radius); attracted gems keep flying; level rises as XP crosses the threshold, one overlay per gained level; minimal XP bar + "Lv N".
7. Level-up input: keys 1/2/3 or click a card; cards show name + effect.

## Implementation plan

Read the `phaser-patterns` skill first. Phaser 3.90 facts verified in source:
- `ScenePlugin.pause/resume/launch/stop` only queue ops; `SceneManager.update` runs `processQueue()` **before** stepping scenes. So a pause requested between steps (test hook) or during a frame takes effect at the start of the next step: no extra Game frame runs. A resume likewise: the next step runs Game. (AC-4 relies on this: `elapsedMs` exactly unchanged.)
- A paused scene emits no PRE_UPDATE/UPDATE, so Arcade physics, our PRE_UPDATE handler and `update()` (run clock) all stop. It still renders.
- Keyboard: `KeyboardManager.onKeyDown` queues the DOM event and emits `MANAGER_PROCESS` synchronously; every active scene's `KeyboardPlugin` then re-reads the **whole** queue, skipping only an exact repeat of the previous event; the queue is cleared only on `POST_STEP`. So while the test loop sleeps, a second key event before the next step replays earlier keydowns (`GameOverScene` already guards this). The plugin only dispatches while its scene is RUNNING, resets keys on PAUSE and removes all its listeners on SHUTDOWN. Consequences: overlay input handlers must be idempotent and quiet: they check `pauseState.reason` and return without throwing when it doesn't match; LevelUp accepts one pick per frame (load-bearing, not cosmetic).
- `VisibilityHandler`: `window.onblur` → `game.events` `BLUR`; `visibilitychange` with hidden → `HIDDEN`.

### Files

| File | New/changed | Content |
|---|---|---|
| `src/logic/xpCurve.ts` | new | `xpToNext(level)` |
| `src/logic/progression.ts` | new | `Progression`, `createProgression()` |
| `src/logic/pauseState.ts` | new | `PauseReason`, `PauseState`, `createPauseState()` |
| `src/logic/upgradePicks.ts` | new | `UpgradeOption`, `UpgradeChoice`, `HEAL_ID`, `pickUpgrades` |
| `src/logic/hitList.ts` | new | `HitList`, `createHitList(capacity)` |
| `src/logic/pooling.ts` | new | `findOldestActive` |
| `src/logic/targeting.ts` | changed | optional exclusion list on `findNearestInRange` |
| `src/logic/cooldown.ts` | changed | `setDuration(ms)` |
| `src/logic/weaponStats.ts` | changed | `describeWeaponUpgrade(upgrade)` (card text) |
| `src/data/player.ts` | changed | `PLAYER.gemPickupRadius: 48` |
| `src/data/gems.ts` | new | `GEM = { radius: 5, color: 0x5cff8a, speed: 300 }` |
| `src/data/upgrades.ts` | new | `UpgradeDef`, `UPGRADES`, `HEAL` |
| `src/data/weapons.ts` | changed | `MAX_PIERCE = 8`, `MAX_PROJECTILE_COUNT = 8` |
| `src/data/world.ts` | changed | `gemPoolSize: 200` |
| `src/entities/Gem.ts` | new | pooled `Phaser.GameObjects.Image` (no physics body) |
| `src/entities/Enemy.ts` | changed | `lifeId` |
| `src/entities/Projectile.ts` | changed | hit list; `hasHit(lifeId)`, `registerHit(lifeId)` |
| `src/systems/pickupControl.ts` | new | `setPickupEnabled` / `isPickupEnabled` (test flag, default true, survives restarts) |
| `src/systems/GemSystem.ts` | new | gem pool, magnet, collection |
| `src/systems/ProgressionSystem.ts` | new | XP, pending level-ups, current choices, applying a choice |
| `src/systems/WeaponSystem.ts` | changed | multi-bolt fire, `setLevel`, `levelOf`, `ownedLevels`, `describe` |
| `src/systems/EnemySystem.ts` | changed | life ids |
| `src/scenes/Hud.ts` | new | XP bar + "Lv N" (plain class owned by GameScene, not a scene) |
| `src/scenes/LevelUpScene.ts` | new | level-up overlay |
| `src/scenes/PauseScene.ts` | new | Esc/blur pause overlay |
| `src/scenes/GameScene.ts` | changed | gems, progression, pause, Esc/blur, HUD |
| `src/scenes/BootScene.ts` | changed | `gem` texture |
| `src/main.ts` | changed | scene list `[Boot, Game, LevelUp, Pause, GameOver, DebugOverlay]` |
| `src/debug/testHooks.ts` | changed | `grantXp`, `pickUpgrade`, `dropGem`, `setPickup`; new state fields |
| `src/debug/bench.ts` | changed | 200 gems, `gems` in result |
| `scripts/bench.mjs` | changed | gems column; fail unless 200 |

### Interfaces (logic)

```ts
// xpCurve.ts
/** XP needed to go from `level` to level + 1: 5 + 4(L-1) + (L-1)^2. RangeError unless an integer >= 1. */
export function xpToNext(level: number): number;

// progression.ts
export interface Progression {
  readonly level: number;      // starts 1
  readonly xp: number;         // XP into the current level, < xpToNext(level)
  readonly xpToNext: number;
  /** Adds XP, levelling up as often as it reaches the threshold (carry-over). Returns levels gained.
   *  RangeError unless a non-negative integer. */
  addXp(amount: number): number;
}
export function createProgression(): Progression;

// pauseState.ts
/** Why the run is paused: the level-up overlay or the Esc/blur pause overlay. */
export type PauseReason = 'levelUp' | 'menu';
export interface PauseState {
  readonly reason: PauseReason | null;   // null = running (or ended)
  readonly ended: boolean;
  /** Running and not ended → pauses with `reason`, true. Otherwise false, nothing changes. */
  pause(reason: PauseReason): boolean;
  /** Paused with exactly `reason` → running, true. Otherwise false. */
  resume(reason: PauseReason): boolean;
  /** Run over: clears the reason; all later pause() calls return false. */
  end(): void;
}
export function createPauseState(): PauseState;

// upgradePicks.ts (no imports from util/: takes a structural RNG)
export const HEAL_ID = 'heal';
export interface UpgradeOption { readonly id: string; readonly maxLevel: number }
/** One card: the upgrade id and the level it gives (0 for Heal). */
export interface UpgradeChoice { readonly id: string; readonly level: number }
export interface IntSource { int(min: number, max: number): number }
/** `count` choices: distinct options whose current level (`levels[id] ?? 0`) is below maxLevel,
 *  chosen by partial Fisher-Yates with rng.int, each at current + 1; remaining slots are Heal
 *  `{ id: HEAL_ID, level: 0 }`. Allocates (level-up time only). RangeError unless count is a positive integer. */
export function pickUpgrades(options: readonly UpgradeOption[], levels: Readonly<Record<string, number>>,
  rng: IntSource, count: number): UpgradeChoice[];

// hitList.ts
/** Fixed-capacity set of numeric ids, no allocation after creation. */
export interface HitList {
  has(id: number): boolean;
  /** RangeError when full. */
  add(id: number): void;
  isFull(): boolean;
  clear(): void;
}
export function createHitList(capacity: number): HitList;   // RangeError unless integer >= 1

// pooling.ts
export interface OrderedPoolItem { readonly active: boolean; readonly spawnOrder: number }
/** Index of the active item with the lowest spawnOrder; -1 if none active. No allocation. */
export function findOldestActive(items: readonly OrderedPoolItem[]): number;

// targeting.ts (existing callers and tests unchanged)
export function findNearestInRange(originX, originY, candidates, range,
  excluded?: readonly number[], excludedCount = 0): number;   // skips candidate indices in excluded[0..excludedCount)

// cooldown.ts: Cooldown gains
/** Changes the cooldown length, keeping the last fire time. RangeError unless finite and > 0. */
setDuration(cooldownMs: number): void;

// weaponStats.ts
/** Card text for one level step, e.g. "+1 bolt", "+5 damage", "-20% cooldown", "+1 bolt, +1 pierce". */
export function describeWeaponUpgrade(upgrade: WeaponUpgrade): string;
```

### Data

```ts
// data/upgrades.ts
/** An upgrade offered on level-up. Phase 4: weapons only (passives join in Phase 5 as another kind). */
export interface UpgradeDef { readonly id: WeaponId; readonly kind: 'weapon'; readonly name: string; readonly maxLevel: number }
export const UPGRADES: readonly UpgradeDef[] = [
  { id: 'bolt', kind: 'weapon', name: 'Bolt', maxLevel: WEAPONS.bolt.upgrades.length + 1 },
];
export const HEAL = { name: 'Heal', amount: 30 } as const;
```
`MAX_PIERCE`/`MAX_PROJECTILE_COUNT` (8) in `data/weapons.ts`; the data test checks every weapon's max-level pierce and count stay ≤ 8. test-author: also add the gem colour to the colour-distinctness test.

### Entities

- `Enemy`: `lifeId = 0`; set by `EnemySystem.spawnAt` from a per-run counter (`nextLifeId++`, starts 1). Recycling keeps it.
- `Projectile`: `private readonly hits = createHitList(MAX_PIERCE)`; `launch` clears it. `hasHit(lifeId)`; `registerHit(lifeId)`: records the id unless the list is full (only bench bolts, with 1e9 hits, can fill it; comment that), decrements `hitsLeft`, releases at 0.
- `Gem` extends `Phaser.GameObjects.Image` (critic: Arcade bulk-loads **every** body, disabled ones included, into its RTree each step, so 200 body-carrying gems would cost every frame for nothing; gems have no colliders). `classType` of a plain (non-physics) `scene.add.group({ classType: Gem, maxSize })`. Fields `xp`, `spawnOrder`, `attracted`; `drop(x, y, xp, spawnOrder)`: `setPosition`, `setActive(true).setVisible(true)`, `attracted = false`, depth 0.5 (under enemies, above ground); `release()` = `setActive(false).setVisible(false)` (rule 3's `disableBody` is about physics bodies; a body-less image has none: log in decisions.md).

### Systems

`GemSystem` (constructor `(scene, player, poolSize)`; preallocate like EnemySystem; `registerPool({ name: 'gems', … })`):
- `drop(x, y, xp)`: xp ≤ 0 → nothing. First dead gem → `gem.drop(x, y, xp, nextSpawnOrder++)`. Pool full → `findOldestActive(members)`; that gem's `xp += xp`.
- `update()` (PRE_UPDATE, after weapons): if pickup disabled → return (gems stand still; no bodies, so nothing drifts). For each active gem: if not attracted and within `PLAYER.gemPickupRadius` of the player (inclusive) → `attracted = true`; if attracted → `chaseVelocity(gem.x, gem.y, player.x, player.y, GEM.speed, scratch)` (signature in `logic/enemyMotion.ts`) and move it by `scratch * FRAME_MS / 1000` (fixed frame step, deterministic). Uses the player position from the previous physics step; fine.
- `collect(): number` (from `GameScene.update`, after physics): if pickup disabled → 0. Sums and releases every active gem within `PLAYER.radius + GEM.radius` (19 px) of the player; returns the XP. No allocation.
- `activeCount()`, `totalCount()`, `xpTotal()` (sum over active, for `state()`), `destroy()`.
- No physics on gems (collection is a distance check, so no overlap order to worry about).

`ProgressionSystem` (constructor `(weapons: WeaponSystem, player: Player)`):
- `readonly progression = createProgression()`; `pendingLevelUps = 0`; `choices: readonly UpgradeChoice[] = []`.
- `addXp(amount): boolean`: `gained = progression.addXp(amount)`; `pendingLevelUps += gained`; if pending > 0 and `choices` is empty → `roll()`. Returns `pendingLevelUps > 0`.
- `choose(index): boolean`: RangeError unless integer in `[0, choices.length)`; Error if none pending. Applies: Heal → `player.health.heal(HEAL.amount)`; else `weapons.setLevel(id, level)`. `pendingLevelUps--`; pending > 0 → `roll()` and return true; else `choices = []`, return false.
- `roll()`: `choices = pickUpgrades(UPGRADES, weapons.ownedLevels(), gameRng(), 3)`.

`WeaponSystem` changes:
- `setLevel(id, level)`: Error if not owned; updates `OwnedWeapon.level` and `.stats` (`weaponStatsAt(...)`) and calls `cooldown.setDuration(stats.cooldownMs)`.
- `levelOf(id)`, `ownedLevels(): Record<string, number>` (allocates; level-up only), `describe(): { id, level, damage, cooldownMs, count, pierce }[]` (allocates; `state()` only).
- Firing in `update`: preallocated `excludedIndices = new Array<number>(MAX_PROJECTILE_COUNT).fill(-1)`. For a ready weapon: `first = findNearestInRange(...)`; −1 → skip. For k in 0..count−1: k = 0 → `first`; else `findNearestInRange(..., excludedIndices, k)`, −1 → `first`. Record each found index in `excludedIndices[k]`. `fireAt` each; stop on null (pool full). If at least one fired → `cooldown.tryFire(nowMs)`.

`EnemySystem`: `nextLifeId` reset per run (new instance per run already).

### Scenes

`GameScene`:
- New fields: `gems`, `progression`, `pauseState`, `hud`. `get level()` returns `progression.progression.level` (replaces the field: delete `this.level = 1` from `create()`; GameOver summary and `state()` read it).
- `create()`: after weapons: `gems = new GemSystem(this, player, WORLD.gemPoolSize)`, `progression = new ProgressionSystem(weapons, player)`, `pauseState = createPauseState()`, `hud = new Hud(this)`. Listeners: `this.input.keyboard!.on('keydown-ESC', onEscape)`; `this.game.events.on(Phaser.Core.Events.BLUR, onBlur)` and `HIDDEN` → `onBlur`. SHUTDOWN removes both `game.events` listeners (game-level emitter: not cleaned by Phaser; handlers must be stable arrow-function fields so `off()` matches). The keyboard listener is removed by `KeyboardPlugin.shutdown` itself.
- `onProjectileHit`: after the active checks, `if (projectile.hasHit(enemy.lifeId)) return; projectile.registerHit(enemy.lifeId);` On kill: read `enemy.x/y/def.xp`, `enemies.kill(enemy)`, `gems.drop(x, y, xp)`, `kills++`.
- `onPreUpdate`: `controller, enemies, weapons, gems.update()`, alpha.
- `update()`: after the `runEnded` return and `clock.advance` / `spawner.update`: `const xp = gems.collect(); if (xp > 0) this.grantXp(xp); hud.update(...)`. Collecting after physics and after the runEnded check means a death in the same frame wins over a level-up.
- `grantXp(amount)`: `if (progression.addXp(amount)) pauseRun('levelUp')` (pauseRun ignores it if already paused for level-up; LevelUp reads the pending count when it redraws).
- `pauseRun(reason)`: `if (runEnded || !pauseState.pause(reason)) return;` `scene.launch(reason === 'levelUp' ? 'LevelUp' : 'Pause')`; `scene.pause()`. **The only pause path** (dev-plan rule 9).
- `resumeRun(reason)`: `if (!pauseState.resume(reason)) return;` `scene.stop(overlayKey)`; `scene.resume()`; then if `progression.pendingLevelUps > 0` → `pauseRun('levelUp')` (XP granted while Esc-paused must not leave level-ups stranded; the queued ops run in order: stop Pause, resume, launch LevelUp, pause).
- `chooseUpgrade(index)`: Error unless `pauseState.reason === 'levelUp'` (reaches only the `__test` hook; the LevelUp scene checks `pauseState.reason` itself and returns quietly); `more = progression.choose(index)`; `more` → `this.events.emit('choices-changed')`; else `resumeRun('levelUp')`. `hud.update` right after (Game is paused, its update doesn't run).
- `onEscape` → `pauseRun('menu')`. `onBlur` → `pauseRun('menu')` (no-op while paused or ended).
- `endRun()`: `pauseState.end()` first.
- `hud.update(level, xp, xpToNext)` sets bar scale and level text only when changed (no per-frame allocation; the string is built only on change).

`LevelUpScene` (key `LevelUp`): dim backdrop, "Level N", 3 cards (rectangle + text): Bolt → `"Bolt Lv 2"` + `describeWeaponUpgrade(WEAPONS.bolt.upgrades[level - 2])`; Heal → `"Heal"` + `"+30 HP"`. Reads choices from the Game scene in `create()` and on Game `choices-changed` (redraw; listener removed on SHUTDOWN). Input: `keydown-ONE/TWO/THREE` and `pointerdown` on each card → `game.chooseUpgrade(i)`. Guards: return quietly unless `game.pauseState.reason === 'levelUp'` (after the last pick LevelUp lives until the next step and a replayed key must not throw); at most one pick per frame (flag cleared in `update()`), so a replayed key can't spend two level-ups. Both are load-bearing; comment them.

`PauseScene` (key `Pause`): dim backdrop, "Paused", "Press Esc to resume". `keydown-ESC` → `game.resumeRun('menu')`, ignored until the scene's first `update()` has run, and quietly ignored unless `game.pauseState.reason === 'menu'` (replayed Esc).

`BootScene`: `gem` texture, 2r × 2r circle in `GEM.color`.

### Test hooks (`src/debug/testHooks.ts`)

- `grantXp(n)`: Error before ready or after the run ended; RangeError unless a non-negative integer; → `scene.grantXp(n)`.
- `pickUpgrade(index)`: Error before ready or when no level-up is open; RangeError unless an integer in 0..2; → `scene.chooseUpgrade(index)`.
- `dropGem(x, y, xp)`: Error before ready / after run end; TypeError unless x, y finite; RangeError unless xp is a positive integer; → `scene.gems.drop`.
- `setPickup(on)`: → `setPickupEnabled` (see "Existing tests").
- `TestState` gains: `xp`, `xpToNext`, `paused: boolean` (`pauseState.reason !== null`), `overlay: 'levelUp' | 'pause' | null` (`menu` → `'pause'`), `levelUp: { choices: UpgradeChoice[] } | null` (non-null while reason is `levelUp`), `gems: { active, total, xpTotal } | null`, `weapons: { id, level, damage, cooldownMs, count, pierce }[]` (`[]` before ready). `level` reads the getter.

### Bench

`runBench`: throws Error if `scene.pauseState.reason !== null` (a blur or level-up would otherwise bench a paused scene and pass with a near-zero p95). After spawning enemies, `scene.gems.drop(centreX + p.x, centreY + p.y, 1)` for formation slots 0..199 (`benchFormationPoint`, radius ≥ 150 px, so outside the 48 px pickup radius; player is idle, so none move or get collected and no level-up happens). `BenchResult.gems` = minimum `gems.activeCount()` after each timed step. `scripts/bench.mjs`: `gems` column; fail unless 200.

### Existing tests

- `harness.spec.ts` "AC-3": changed as Decision 2.
- **New finding (owner approved 2026-11-29):** kills now drop gems; when enemies die near the idle player (e.g. `weapons.spec.ts` AC-4, ten walkers at 250 px: the later ones reach the player before dying), 5 collected gems level the player up and the level-up **pauses the run mid-test**, so `kills === 10` after `step(10000)` would fail. Proposal, same pattern as Decision 8 of slice 04: a test-only flag `__test.setPickup(on)` (module state checked by GemSystem, default on, survives restarts; listed in CLAUDE.md rule 6). Up front, `setPickup(false)` goes into the setup of: every test in `weapons.spec.ts`; the `harness.spec.ts` long runs with spawning + weapons on (step(60000) / step(600000) cost tests, ~lines 162-203); the `player.spec.ts` 10 s walk (x > 1500, ~line 182); the `bench.spec.ts` test that walks 10 s before `bench()` (~line 116). Any other pre-existing test that fails only because a level-up paused it gets the same line, **no assertion changes**. New AC-3/AC-4 tests leave pickup on.
- `bench.spec.ts`: add `gems === 200` to the `bench({ frames: 30 })` check.
- Determinism specs that open a second page (`context.newPage()`): test-author adds a check that both pages report `paused === false` before comparing, so a focus change between pages (blur → pause) fails clearly instead of as a confusing state diff.

### Test notes (for test-author)

- Choice order is seeded: find the Bolt choice with `choices.findIndex(c => c.id === 'bolt')`. Picks may follow each other without a step; the resume lands on the next step.
- AC-4 `elapsedMs === 100` after `grantXp(1)` + `step(1000)` relies on queued pause ops being processed before scenes step (verified above). Don't loosen it.
- AC-6 L5 timings: first volley meets the brute at ~0.61 s, second at ~1.18 s (≥ 0.18 s margin on both checks). L2: walkers die at ~0.39 s; second volley at 0.8 s.
- AC-5 blur: `window.dispatchEvent(new Event('blur'))` reaches Phaser via `window.onblur`. Hidden: as in `harness.spec.ts` (redefine `document.hidden`/`visibilityState`, dispatch `visibilitychange`).

### Order of work

1. test-author: unit (AC-1, AC-2), e2e (AC-3..7), harness AC-3 change, `setPickup(false)` in `weapons.spec.ts`, bench spec update.
2. implementer: logic + data → entities → GemSystem/ProgressionSystem/WeaponSystem → scenes (Game, LevelUp, Pause, Hud, Boot, main) → testHooks/bench/bench.mjs → `npm run verify`.
3. Main session: `npm run bench` + perf.md; docs: design-numbers §1 (gem radius/colour), CLAUDE.md rule 6 (`grantXp`/`pickUpgrade` exist now, plus `dropGem`, `setPickup`), code-overview, decisions, roadmap.

### Critic (2026-11-29)

Verdict: sound with changes. All AC timings recomputed and hold (AC-6 L5 hits ~0.61 / ~1.19 s). Fixed: AC-7 restart check made relative to E0 (the restart frame gives ≈ 83 ms, so the absolute `elapsedMs === 100` could never pass); `runBench` throws when paused, and `setPickup(false)` in the walking bench test; gems are body-less Images (Arcade loads every body, disabled included, into its RTree each step); keyboard replay note corrected and overlay handlers made quiet and idempotent; `resumeRun('menu')` re-opens pending level-ups; `setPickup(false)` added up front to long-running harness/player/bench tests; second-page determinism tests check `paused === false`; plan details aligned with the code (`chaseVelocity` signature, `this.level` removal, `setLevel` updates level + stats, stable blur handlers). Rejected: none.

## Report
**Status:** DONE · **Date:** 2026-11-29

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/{xpCurve,progression,pauseState}.test.ts "AC-1: ..." | pass |
| AC-2 | tests/unit/{upgradePicks,hitList,pooling,describeWeaponUpgrade,cooldown,targeting,weapons}.test.ts "AC-2: ..." | pass (227/227 unit) |
| AC-3 | tests/e2e/progression.spec.ts "AC-3: ..." (7 tests) | pass; QA saw gems fly in |
| AC-4 | tests/e2e/progression.spec.ts "AC-4: ..." (12 tests) | pass; QA checked overlay, keys 1/2/3, click |
| AC-5 | tests/e2e/pause.spec.ts "AC-5: ..." (11) + "Review: holding key 1 / Escape" | pass; real tab switch: manual, not checked |
| AC-6 | tests/e2e/progression.spec.ts "AC-6: ..." (3 tests) | pass; QA saw the L5 3-bolt fan |
| AC-7 | tests/e2e/progression.spec.ts "AC-7: ..."; bench.spec.ts `gems === 200`; `npm run bench` | pass; p95 1.20 ms arcade, logged in perf.md |

`npm run verify` green: 227 unit, 125/125 e2e (main session run after the review fixes).

**Done vs plan:** as planned plus critic fixes, except: `pickUpgrades` also shuffles card order (spec says "order seeded"); `UpgradeDef extends UpgradeOption`; gem movement moved from PRE_UPDATE into `GameScene.update()` driven by ticked frames (review fix); `GemSystem.destroy` destroys children (plain group).
**Problems:**
- Critic: AC-7 absolute `elapsedMs === 100` after restart impossible (restart frame ≈ 83 ms) → made relative; bench could time a paused scene → throws; body-carrying gems cost RTree time → body-less Images (owner approved); stranded level-ups after Esc pause → reopened on resume; keyboard replay note corrected.
- Plan-time finding: level-ups would pause existing kill-heavy tests → `__test.setPickup(on)`, `setPickup(false)` in setups, no assertion changes (owner approved).
- Lint: test helper used `new Function` → test-author rewrote it structurally, same assertions.
- Code review: gem speed tied to refresh rate → moved by ticked frames; held keys repeated picks / toggled pause → regression tests, repeats ignored; level-up heading showed final level → fixed; bench pickup off; unowned-weapon offer crash → deferred to Phase 5 (roadmap Next + code comments); CLAUDE.md hooks → updated.
- QA: 0 BLOCKER, 0 MAJOR. MINOR HUD stale behind the overlay → fixed.
**Open:** QA MINOR: pause title overlaps the player, faint HUD text, cards touch at 400 px width (roadmap Ideas); 48 px pickup leaves many gems behind (Ideas, 5b). Not verified: real tab switch / alt-tab and `visibilitychange` in a real browser (synthetic events only); gem speed at non-60 Hz refresh (no test, code review only).
