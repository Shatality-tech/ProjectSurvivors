# Slice 04: Weapons (Phase 3)

## Goal

The player auto-fires the Bolt weapon (data in `src/data/weapons.ts`) at the nearest enemy in range. Bolts are pooled projectiles; enemies have HP, die when it reaches 0 and add to the kill counter. The benchmark gains 200 projectiles in flight.

Numbers from `docs/design-numbers.md`: Bolt L1 10 dmg, 800 ms cooldown, 1 bolt, speed 400 px/s, range 400 px, pierce 1; enemy HP walker 10 / swarmer 6 / brute 50 / boss 2000; projectile pool 100 (bench 200).

## Acceptance criteria

**AC-1: Weapon logic and data (pure, unit).**
- Data: `WEAPONS.bolt` has 5 levels; resolved stats per level (`weaponStatsAt(WEAPONS.bolt.base, WEAPONS.bolt.upgrades, level)`):
  L1 `{ damage: 10, cooldownMs: 800, count: 1, pierce: 1, speed: 400, range: 400 }`, L2 count 2, L3 damage 15, L4 cooldownMs 640, L5 count 3 and pierce 2 (each level keeps the earlier changes). Level 0, 6 or non-integer → `RangeError`.
- Damage math: `scaledDamage(10, 0)` → 10; `scaledDamage(10, 0.5)` → 15; negative base or bonus, or non-finite → `RangeError`.
- Cooldown math: `scaledCooldown(800, 0)` → 800; `scaledCooldown(640, 0.4)` → 384; reduction < 0 or ≥ 1, or non-finite → `RangeError`.
- Cooldown gate (800 ms, run-clock ms): `tryFire(0)` → true (ready at start); `tryFire(799)` → false; `tryFire(800)` → true; `tryFire(1700)` → true, then `tryFire(2499)` → false (next ready = last fire + cooldown, no catch-up burst); `reset()` → `tryFire(0)` true again.
- Colours and sizes (owner request): every weapon def has a `color`; weapon colours are distinct from each other, from every enemy colour and from the player's yellow. Enemy colours are distinct from each other. Enemy radius grows with strength: swarmer (10) < walker (14) < brute (22) < boss (40). The projectile texture is generated per weapon (`projectile-<id>`) from its `color` and radius, as enemy textures are. Orbit and Pulse get their colours when they are added (Phase 5); these tests then cover them.
- Nearest target: among points within `range` of the origin, returns the index of the closest; ties → lowest index; none within range → −1; inactive points are skipped; a point at exactly `range` counts as in range. (No allocation: code review, not a unit test.)

**AC-2: Bolt fires and kills.**
Given `/?test=1&seed=1`, `ready`, `setInvincible(true)`, `setSpawning(false)`, player idle at (0, 0):
- `spawn('walker', 1, { x: 200, y: 0 })`, `step(17)` → `projectiles.active === 1` (fired on the first frame).
- `step(1000)` total → `kills === 1`, `enemies.active === 0`, `projectiles.active === 0`.
- On a fresh page with the same setup, no enemy in range (`spawn('walker', 1, { x: 500, y: 0 })`): `step(1000)` → `projectiles.active === 0` and `kills === 0` (the walker reaches 400 px at ~1.43 s); after `step(3000)` total `kills === 1`.

**AC-3: Enemy HP takes several hits.**
Same setup. `spawn('brute', 1, { x: 300, y: 0 })` (50 HP, 5 bolts, shots at 0, 800, 1600, 2400, 3200 ms): after `step(3000)` → `kills === 0`, `enemies.active === 1`; after `step(4500)` total → `kills === 1`, `enemies.active === 0`. A recycled enemy (moved back to the ring beyond R) comes back with full HP: unit / plan note, not e2e.

**AC-4: Roadmap check: ten enemies.**
Same setup. 10 walkers spawned at the fixed points `(250·cos(k·36°), 250·sin(k·36°))`, k = 0..9. `step(10000)` → all dead: `enemies.active === 0`, `kills === 10`, `projectiles.active === 0`. Two pages with seed 1 give identical `state()` after `step(5000)`.

**AC-5: Pool, restart and GameOver kills.**
- `projectiles.total === 100` at ready and after any steps (pool never grows); `pools` has exactly one `projectiles` entry. With `?test=1&bench=1` it is 200.
- Invincible, spawning off: walkers at (200, 0), (0, 200), (−200, 0), `step(3000)` → `kills === 3`. Then `setInvincible(false)`, `spawn('brute', 1, { x: 0, y: 0 })`, `step(4000)` → `scene === 'GameOver'`, `gameOver.kills === 3` (the brute's 15 dmg every 500 ms kills the player at +3000 ms; bolts land only 4 hits = 40 < 50 HP by then).
- Restart (Enter, `step(100)`) → `kills === 0`, `projectiles` pool `{ active: 0, total: 100 }`, `pools` has exactly one `projectiles` entry, and AC-2's first two checks pass again (`kills === 1` after one walker at (200, 0) and `step(1000)`). No console errors. Doubled overlaps/listeners after restart are not observable through `state()` (a duplicate callback returns early on an inactive projectile; the cooldown masks a duplicate PRE_UPDATE): code review checks SHUTDOWN cleanup. AC-5 is also the only contact-damage e2e with weapons on; the Phase 2 specs run with `setWeapons(false)` (Decision 8). Kill count on the GameOver screen: manual / QA.

**AC-6: Benchmark with projectiles.**
`/?test=1&bench=1&seed=1`: `bench({ frames: 30 })` returns `{ frames: 30, enemies: 300, projectiles, p50Ms, p95Ms, maxMs, separation }` with finite timings and `projectiles >= 190` (`projectiles` = minimum active count *after* each timed step, i.e. bolts that flew through that step). The bench keeps 300 enemies alive (HP override) and ~200 bolts in flight: bench bolts pierce everything (hits override) and are launched with staggered travel so they don't all expire on the same frame. `npm run bench` (600 frames) prints the projectile column and fails below 180 (owner decision after the first run measured 187–188: expiries bunch on some frames); p95 ≤ 12 ms logged in `docs/perf.md`: manual (main session runs it).

## Test plan

| AC | Unit (Vitest) | E2E (Playwright, prod build) | Manual / QA |
|---|---|---|---|
| AC-1 | `weapons` data (incl. colours), `enemies` data (colours distinct, radius order), `weaponMath`, `cooldown`, `targeting` | | bolts and each enemy type are easy to tell apart |
| AC-2 | | fire on frame 1, kill, out-of-range | bolts visibly fly at the nearest enemy |
| AC-3 | | brute takes 5 hits | |
| AC-4 | | 10 walkers dead, kills 10, determinism | |
| AC-5 | | pool size, GameOver kills, restart baseline, console errors | kills shown on GameOver |
| AC-6 | | `bench({frames:30})` smoke | `npm run bench`, perf.md row |

## Out of scope

- Weapon levels above L1 in play, Might/Haste passives, picking upgrades (Phase 4; data and math exist now, bonus 0). Multi-bolt targeting for `count > 1` and pierce > 1 (one bolt never hits the same enemy twice) are Phase 4, when L2 and L5 become reachable.
- Orbit and Pulse (Phase 5). XP gems on kill (Phase 4). Hit flash, damage numbers, death effects, SFX (Phase 6). HUD kill counter (Phase 5; the debug overlay shows pool counts).

## Open questions

1. **Test hook `setSpawning(on)`.** AC-2..5 need the Phase 2 spawner off, or its walkers enter range and change `kills`. Add `__test.setSpawning(on)` (a state flag like `setInvincible`, checked by the Spawner) and list it in CLAUDE.md rule 6. OK?
2. **Pierce meaning.** "pierce 1" = a bolt hits 1 enemy and is released; "pierce 2" = it hits 2. OK?
3. **Firing rules.** The weapon is ready at run start; it fires only when an enemy is within 400 px (it stays ready and fires the frame one enters range); after a shot the next is ≥ 800 ms later. Bolts fly straight at the target's position at fire time (no homing) and are released after 400 px of travel or on their last hit. Target exactly on the player → fire along +x. OK?
4. **Bolt radius and colour.** Design-numbers has none. Body radius 4 px, colour cyan `0x5ad1ff` (the player is yellow and the enemies are red, purple, green and dark red, so cyan stands out against all of them). Added to design-numbers §7. OK?
5. **Recycled enemies** get full HP (design-numbers §5 says beyond-R enemies are "returned to the pool and respawned"). OK?
6. **Bench.** Bench enemies get an HP override (1e9) so the 300 stay alive, and between timed frames (outside the timing) the bench tops the projectile pool up to 200 with bolts fired from the player at formation slots. That measures 300 enemies + 200 projectiles with real overlap and damage work. Gems join in Phase 4. OK?

All six answered yes by the owner (2026-11-29), plus the colour/size request (AC-1).

## Decisions (owner approved 2026-11-29)

1. `__test.setSpawning(on)`: a state flag checked by the Spawner (like `setInvincible`); listed in CLAUDE.md rule 6.
2. Pierce N = a bolt hits N enemies, then is released.
3. Weapon ready at run start; fires only with an enemy within range; straight flight at the target's position at fire time; released after `range` px of travel or on its last hit; target on the player → fire along +x.
4. Bolt: body radius 4 px, colour cyan `0x5ad1ff`; added to design-numbers §7.
5. Recycled enemies come back with full HP.
6. Bench enemies get an HP override (1e9); bench bolts get a hits override (1e9, fly their full range through enemies) and staggered start travel; the bench tops the pool up to 200 between timed frames (untimed). (Pierce override approved by the owner after critic.)
7. Each weapon has its own colour; weapon colours, enemy colours and the player's yellow are all distinct; enemy radius grows with strength (owner request).
8. `__test.setWeapons(on)`: a state flag checked by WeaponSystem before firing (default on, survives restarts). Existing Phase 2 e2e tests (`enemies.spec.ts`, `gameover.spec.ts`) call `setWeapons(false)` in their setup; **no assertion changes**. Reason: they test contact damage, spawning, recycling and death with enemies that must not die; an auto-firing Bolt kills any walker within 400 px (e.g. slice 03 AC-2 expects `hp === 84` from a walker sitting on the player for 1 s; it would die on frame 1).

## Implementation plan

Read the `phaser-patterns` skill first. Phaser 3.90 facts verified in `node_modules/phaser/src/physics/arcade/World.js`:
- `physics.add.overlap(groupA, groupB, cb)` → `collideGroupVsGroup` → for each child of A, `collideSpriteVsGroup` (RTree search). `separate()` returns false when either body has `enable === false`, so **releasing a projectile or enemy (`disableBody`) inside the callback is safe**: later pairs with that body are skipped in the same pass. Still guard the callback with `active` checks.
- Overlap callbacks fire during `UPDATE`, after bodies integrate (as the existing player–enemy overlap). Velocities set on `PRE_UPDATE` apply on that frame.
- Groups and colliders are rebuilt on restart (slice 03 plan): create the projectile group and overlap in `GameScene.create()`, never cache across runs.
- Implementer: confirm in `collideGroupVsGroup` / `collideSpriteVsGroup` that the callback receives (groupA child, groupB child) in that order, and comment it at `onProjectileHit`.

### Files

| File | New/changed | Content |
|---|---|---|
| `src/logic/weaponStats.ts` | new | `WeaponStats`, `WeaponUpgrade`, `weaponStatsAt` |
| `src/logic/weaponMath.ts` | new | `scaledDamage`, `scaledCooldown`, `applyDamage` |
| `src/logic/cooldown.ts` | new | cooldown gate |
| `src/logic/targeting.ts` | new | `findNearestInRange`, `aimVelocity` |
| `src/data/weapons.ts` | new | `WeaponId`, `WeaponDef`, `WEAPONS` (bolt only), `STARTING_WEAPON` |
| `src/data/world.ts` | changed | `projectilePoolSize: 100`, `benchProjectilePoolSize: 200` |
| `src/systems/runOptions.ts` | changed | `projectilePoolSize` (validated like `enemyPoolSize`) |
| `src/systems/spawnControl.ts` | new | `setSpawningEnabled` / `isSpawningEnabled` (default true, survives restarts) |
| `src/systems/weaponControl.ts` | new | `setWeaponsEnabled` / `areWeaponsEnabled` (default true, survives restarts) |
| `src/systems/Spawner.ts` | changed | advances its timer always; drops due spawns while disabled (no burst on re-enable) |
| `src/entities/Enemy.ts` | changed | `hp`; `spawn(def, x, y, hp = def.hp)`; `takeDamage(amount): boolean` |
| `src/entities/Projectile.ts` | new | pooled arcade sprite |
| `src/systems/EnemySystem.ts` | changed | `spawnAt(id, x, y, hp?)`; recycle resets `hp`; `kill(enemy)`; `members()` |
| `src/systems/WeaponSystem.ts` | new | projectile pool, auto-fire, range release, `fireAt` |
| `src/scenes/BootScene.ts` | changed | `projectile-<id>` textures from `WEAPONS` |
| `src/scenes/GameScene.ts` | changed | `weapons`, overlap, `onProjectileHit`, kills |
| `src/debug/testHooks.ts` | changed | `setSpawning`, `setWeapons`, `state().projectiles` |
| `src/debug/bench.ts` | changed | immortal enemies, projectile top-up, `projectiles` in result |
| `src/main.ts` | changed | bench run options include `projectilePoolSize` |
| `scripts/bench.mjs` | changed | projectile column; fail if < 180 |

### Interfaces

`src/logic/weaponStats.ts` (no imports; `data/weapons.ts` imports these types, keeping `logic/` free of `data/` as today):
```ts
/** Resolved stats of a weapon at one level. damage per hit, cooldownMs ms, count projectiles per shot,
 *  pierce = enemies one projectile hits, speed px/s, range px of travel. */
export interface WeaponStats {
  readonly damage: number; readonly cooldownMs: number; readonly count: number;
  readonly pierce: number; readonly speed: number; readonly range: number;
}
/** What one level adds on top of the previous. cooldownPercent -20 = 20% shorter. */
export interface WeaponUpgrade {
  readonly damageAdd?: number; readonly countAdd?: number; readonly pierceAdd?: number;
  readonly cooldownPercent?: number;
}
/** Stats at `level`: 1 = base; level n applies upgrades[0..n-2] in order. Returns a new object
 *  (call at level-up, not per frame). RangeError unless level is an integer in [1, upgrades.length + 1]. */
export function weaponStatsAt(base: WeaponStats, upgrades: readonly WeaponUpgrade[], level: number): WeaponStats;
```
Cooldown step: `cooldownMs * (100 + cooldownPercent) / 100` (800 → 640 exactly).

`src/logic/weaponMath.ts`:
```ts
/** base * (1 + bonus); bonus 0.5 = +50% (Might). RangeError if base < 0, bonus < 0, or either non-finite. */
export function scaledDamage(base: number, bonus: number): number;
/** base * (1 - reduction); reduction 0.4 = 40% shorter (Haste). RangeError if base < 0 or non-finite,
 *  or reduction < 0, >= 1 or non-finite. */
export function scaledCooldown(base: number, reduction: number): number;
/** HP left after a hit, clamped at 0. RangeError if hp or amount is negative or non-finite. */
export function applyDamage(hp: number, amount: number): number;
```

`src/logic/cooldown.ts` (mirrors `hitGate.ts`):
```ts
export interface Cooldown {
  /** True if never fired or nowMs >= lastFire + cooldownMs. */
  isReady(nowMs: number): boolean;
  /** If ready: records nowMs as the last fire, returns true; else false. */
  tryFire(nowMs: number): boolean;
  /** Forgets the last fire. */
  reset(): void;
}
/** RangeError unless cooldownMs is finite and > 0. */
export function createCooldown(cooldownMs: number): Cooldown;
```

`src/logic/targeting.ts`:
```ts
/** Anything with a position and an active flag; Enemy satisfies it structurally. */
export interface TargetCandidate { readonly x: number; readonly y: number; readonly active: boolean }
/** Index of the closest active candidate with distance <= range from the origin; ties → lowest index;
 *  none → -1. Squared distances, no allocation. */
export function findNearestInRange(originX: number, originY: number,
  candidates: readonly TargetCandidate[], range: number): number;
/** Velocity of length `speed` from (fromX, fromY) toward (toX, toY), written into out and returned.
 *  Same point → (speed, 0). */
export function aimVelocity(fromX: number, fromY: number, toX: number, toY: number,
  speed: number, out: Vec2): Vec2;
```
test-author also covers `aimVelocity` ((0,0)→(3,4), speed 10 → (6, 8); same point → (10, 0)) and `applyDamage` (10 − 4 → 6; 3 − 10 → 0; negative → RangeError) under AC-1. Use `toBeCloseTo` for `scaledDamage` / `scaledCooldown`.

`src/data/weapons.ts`:
```ts
export type WeaponId = 'bolt';
/** A weapon type (design-numbers section 7). radius = projectile body radius px; color = projectile fill. */
export interface WeaponDef {
  readonly id: WeaponId; readonly color: number; readonly radius: number;
  readonly base: WeaponStats;                    // L1
  readonly upgrades: readonly WeaponUpgrade[];   // L2..L5, length 4
}
export const WEAPONS: Readonly<Record<WeaponId, WeaponDef>> = {
  bolt: {
    id: 'bolt', color: 0x5ad1ff, radius: 4,
    base: { damage: 10, cooldownMs: 800, count: 1, pierce: 1, speed: 400, range: 400 },
    upgrades: [{ countAdd: 1 }, { damageAdd: 5 }, { cooldownPercent: -20 }, { countAdd: 1, pierceAdd: 1 }],
  },
};
/** Weapon every run starts with, at level 1 (design-numbers section 1). */
export const STARTING_WEAPON: WeaponId = 'bolt';
```
Player colour for the distinctness test: export `PLAYER_COLOR = 0xe8d36a` from `data/player.ts` and use it in BootScene (it is hard-coded there today).

`src/entities/Enemy.ts` additions:
```ts
/** Current HP; set on spawn (def.hp or an override) and on recycle. */
hp = ENEMIES.walker.hp;
spawn(def: EnemyDef, x: number, y: number, hp: number = def.hp): void;
/** Applies damage with logic applyDamage; true if this hit took HP to 0. */
takeDamage(amount: number): boolean;
```

`src/entities/Projectile.ts`:
```ts
/** Pooled projectile: Arcade sprite with a circular body; classType of the projectile group. */
export class Projectile extends Phaser.Physics.Arcade.Sprite {
  damage = 0; hitsLeft = 0; startX = 0; startY = 0; range = 0;
  /** Brings it to life at (x, y) with the weapon's texture, body radius and stats, velocity (vx, vy). */
  launch(def: WeaponDef, stats: WeaponStats, x: number, y: number, vx: number, vy: number): void;
  /** Counts one hit; releases itself when hitsLeft reaches 0. */
  registerHit(): void;
  /** disableBody(true, true). */
  release(): void;
}
```
`launch` order as in `Enemy.spawn`: `setTexture`, `enableBody(true, x, y, true, true)`, `setCircle(def.radius, 0, 0)`, `setVelocity(vx, vy)`. Depth above enemies (e.g. 2; player is 1).

`src/systems/WeaponSystem.ts`:
```ts
/** Owns the projectile pool and the player's weapons (Phase 3: Bolt L1 only). */
export class WeaponSystem {
  readonly group: Phaser.Physics.Arcade.Group;
  constructor(scene: Phaser.Scene, player: Player, enemies: EnemySystem, poolSize: number);
  /** PRE_UPDATE, after EnemySystem.update; nowMs = run clock.
   *  1) release active projectiles further than `range` from their start (logic isBeyondRadius);
   *  2) if weapons are enabled, for each weapon: cooldown ready → nearest enemy in range → fireAt;
   *     fireAt null (pool full) → skip without consuming the cooldown; else cooldown.tryFire(nowMs). */
  update(nowMs: number): void;
  /** Fires one projectile of `id` at its current level from (fromX, fromY) toward (toX, toY), ignoring
   *  cooldown and the enabled flag. Returns the projectile, or null if the pool is full. Error if the
   *  player doesn't own weapon `id`. Used by update() and the bench. */
  fireAt(id: WeaponId, fromX: number, fromY: number, toX: number, toY: number): Projectile | null;
  activeCount(): number;
  totalCount(): number;
  destroy(): void;
}
```
- Pool preallocation as in `EnemySystem` (create all, then release in a second loop). `registerPool({ name: 'projectiles', … })`.
- Owned weapon: one record created in the constructor `{ def, level: 1, stats: weaponStatsAt(def.base, def.upgrades, 1), cooldown: createCooldown(stats.cooldownMs) }` for `STARTING_WEAPON`, kept in a small array (Phase 4 adds more). Might/Haste come in Phase 4; don't call `scaledDamage`/`scaledCooldown` from systems yet.
- Targeting: `EnemySystem.members()` returns `group.getChildren()` (no copy); `findNearestInRange(player.x, player.y, members, stats.range)`.
- `count > 1`: Phase 4. One projectile per shot now; say so in the doc comment.
- No allocation in `update`: one scratch `Vec2` field.

`src/systems/EnemySystem.ts`: `spawnAt(id, x, y, hp?)` passes hp to `Enemy.spawn`; recycle branch sets `enemy.hp = enemy.def.hp`; `kill(enemy)` → `enemy.release()` (separate so Phase 4 drops a gem here); `members()`.

`src/scenes/GameScene.ts`:
- Field `weapons!: WeaponSystem`, created in `create()` after `enemies`, with `getRunOptions().projectilePoolSize`.
- `this.physics.add.overlap(this.weapons.group, this.enemies.group, this.onProjectileHit)` in `create()`, **after** the player–enemy overlap and the enemy self-collider (fixed order for determinism). Consequence: in the frame the player dies, `runEnded` is already set when the projectile overlap runs, so bolt hits that frame are dropped (intended: the run is over).
- `onPreUpdate`: `controller.update(); enemies.update(); weapons.update(this.clock.elapsedMs); …`.
- ```ts
  private readonly onProjectileHit: ArcadePhysicsCallback = (projectileObject, enemyObject) => {
    if (this.runEnded) return;
    const projectile = projectileObject as unknown as Projectile;
    const enemy = enemyObject as unknown as Enemy;
    if (!projectile.active || !enemy.active) return;
    projectile.registerHit();
    if (enemy.takeDamage(projectile.damage)) {
      this.enemies.kill(enemy);
      this.kills++;
    }
  };
  ```
- SHUTDOWN handler also calls `this.weapons.destroy()`.

`src/debug/testHooks.ts`: `setSpawning(on)` → `setSpawningEnabled`; `setWeapons(on)` → `setWeaponsEnabled`; `TestState.projectiles: { active: number; total: number } | null` (null before ready, like `enemies`).

`src/debug/bench.ts`:
- Enemies: `spawnAt('walker', x, y, BENCH_ENEMY_HP)`, `BENCH_ENEMY_HP = 1e9`.
- `topUpProjectiles()` before every warm-up and timed frame, outside the timed region: while `weapons.activeCount() < weapons.totalCount()`, `fireAt('bolt', player.x, player.y, slotX, slotY)` at formation slots in turn (`benchFormationPoint(k++ % poolSize)` + player position); stop when it returns null. On each returned bolt: `hitsLeft = BENCH_PROJECTILE_HITS` (1e9, so it flies through enemies to its full range) and, for staggering, move it along its direction by `(k % 60) / 60 * range` px with `body.reset(x, y)` while keeping `startX/startY` at the player, so expiries spread over ~60 frames instead of all landing on one.
- `BenchResult.projectiles` = minimum `weapons.activeCount()` read *after* each timed step (bolts that were in flight through that step). Expected ≥ 190.

`src/main.ts`: bench mode adds `projectilePoolSize: WORLD.benchProjectilePoolSize`.

`scripts/bench.mjs`: print a `projectiles` column; fail if < 180 (600 frames; the 30-frame e2e keeps ≥ 190).

### Test notes (for test-author)

- New e2e setups: `setInvincible(true)`, `setSpawning(false)` right after `ready` (weapons on by default).
- Existing `enemies.spec.ts` and `gameover.spec.ts`: add `setWeapons(false)` to each test's setup (helper or `beforeEach` after ready). Don't change any assertion. `bench.spec.ts`: add `projectiles >= 190` to the `bench({ frames: 30 })` test; `enemies === 300` stays.
- AC-2/3/4 timings have ≥ 0.3 s margin; AC-5 has 0.2 s (7th brute hit at +3000 ms vs 5th bolt at +3200 ms) and relies on the brute spawning exactly on the player (zero chase velocity, bolt fired along +x, hit the same frame). Deterministic; don't tighten.
- Flags survive restarts (module state); each test starts from a fresh page.

### Critic (2026-11-29)

Verdict: sound with changes. Fixed: bench bolts get a hits override + staggered travel, `projectiles` measured after each step (was 200 by construction); `weaponStatsAt` signature unified to 3 args; AC-5 restart claim about doubled listeners dropped (not observable; code review); AC-5 margin note corrected (0.2 s); AC-2 fresh page; `fireAt` returns the projectile / throws for unowned weapons; overlap creation order fixed. All AC timings recomputed by the critic and hold. Phaser claims (disabled bodies skipped, callback order projectile→enemy, tree rebuilt after integration) confirmed in source.

### Order of work

1. test-author: unit (AC-1), e2e (AC-2..6), `setWeapons(false)` in Phase 2 specs, bench spec update.
2. implementer: logic + data → entities → systems → GameScene/Boot → testHooks/bench/main/bench.mjs → `npm run verify`.
3. Main session: `npm run bench`, log in `docs/perf.md`; docs: design-numbers §7 (bolt radius/colour), CLAUDE.md rule 6 (`setSpawning`, `setWeapons`), code-overview, decisions.

## Report
**Status:** DONE · **Date:** 2026-11-29

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/{weaponStats,weaponMath,cooldown,targeting,weapons}.test.ts "AC-1: ..." | pass (164/164 unit) |
| AC-2 | tests/e2e/weapons.spec.ts "AC-2: ..." (first-frame bolt, kill, out of range) | pass |
| AC-3 | tests/e2e/weapons.spec.ts "AC-3: brute ..." | pass |
| AC-4 | tests/e2e/weapons.spec.ts "AC-4: ten walkers ...", determinism | pass |
| AC-5 | tests/e2e/weapons.spec.ts "AC-5: ..." (pool, GameOver kills 3, restart); GameOver "Kills 3" text | pass; QA checked screen |
| AC-6 | tests/e2e/{weapons,bench}.spec.ts "AC-6: bench ..." (≥ 190 in 30 frames); `npm run bench` | pass; p95 1.10 ms arcade, logged in perf.md |

`npm run verify` green: 87/87 e2e (main session re-run).

**Done vs plan:** as planned, except projectile pool size is a separate `setProjectilePoolSize`/`getProjectilePoolSize` in `runOptions.ts` instead of a `RunOptions` field (keeps the existing runOptions unit test unchanged).
**Problems:**
- Critic: bench measured point-blank hits, not flight, and its metric was 200 by construction → hits override + staggered travel, minimum read after each step (owner approved); `weaponStatsAt` signature mismatch fixed.
- Implementer stopped: `bench.spec.ts` "bench after the run has ended" relied on a surviving walker → test-author added `setWeapons(false)` (Decision 8), no assertion change; Prettier on 4 test files.
- `npm run bench` (600 frames) min projectiles 187–188 < 190 → owner lowered the script bound to 180.
- Code review: pierce > 1 re-hits the same enemy on consecutive frames → unreachable until Phase 4, added to the Phase 4 roadmap item; range overshoot ≤ 1 frame, previous-frame cooldown clock, bench state after `bench()` → accepted; test-only flags → dismissed (as `setInvincible`); docs → updated.
**Open:** QA MINOR: debug overlay text stale while `?test=1` sleeps the loop; GameOver hint omits Space (both in roadmap Ideas). QA saw a stale Vite cache on the user's running dev server (restart it). Not verified: restart with a bolt in flight at death, a real tab switch.
