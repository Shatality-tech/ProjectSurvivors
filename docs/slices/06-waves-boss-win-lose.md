# Slice 06: Waves, boss, win/lose (Phase 5, part 1 of 3)

## Goal

The spawner follows the full wave schedule from `docs/design-numbers.md` §4 (rate, max alive, walker/swarmer/brute mix), the boss spawns once at 4:00, killing it wins, and the run is lost when the timer reaches 5:00 (or the player dies). The end screen shows which outcome happened.

Phase 5 split (proposal, see Q1): **06** waves + boss + win/lose (this spec) · **07** Orbit, Pulse, 4 passives, new-weapon acquisition on level-up · **08** menu (Start, audio unlock), complete HUD (timer, HP, kills), soak spec, bench re-run, phase close.

Numbers (design-numbers §2, §4, §5): run length 300 000 ms; boss at 240 000 ms, 2000 HP, 75 px/s, 30 contact dmg, radius 40, XP 0 (no gem).

| Rows from (ms) | Spawns/s | Max alive | walker / swarmer / brute % |
|---|---|---|---|
| 0 | 1.0 | 20 | 100 / 0 / 0 |
| 30 000 | 1.5 | 35 | 70 / 30 / 0 |
| 60 000 | 3.0 | 70 | 50 / 50 / 0 |
| 120 000 | 3.5 | 100 | 40 / 40 / 20 |
| 180 000 | 5.0 | 150 | 30 / 45 / 25 |
| 240 000 | 5.0 | 150 | 30 / 50 / 20 |

## Acceptance criteria

Common e2e setup unless stated: `/?test=1&seed=1`, `ready`, `setInvincible(true)`, player idle at (0, 0). Long tests raise the Playwright timeout.

**AC-1: Schedule and outcome rules (pure, unit).**
- `waveAt(t)`: 0 → row 0; 29 999 → row 0; 30 000 → row 1; 59 999 → row 1; 60 000 → row 2; 119 999 → row 2; 120 000 → row 3; 180 000 → row 4; 240 000 → row 5; 299 999 and 400 000 → row 5. Negative or non-finite → `RangeError`.
- Spawn accumulator: 60 frames of `FRAME_MS` at 1.0/s → 1 due in total; 120 frames at 1.5/s → 3 in total (first at frame 40); 30 frames at 1.0/s then 30 at 3.0/s → 2 in total (0.5 + 1.5). Negative/non-finite delta or negative rate → `RangeError`.
- `pickWeighted({ walker: 30, swarmer: 50, brute: 20 }, roll)`: roll 0 → walker, 29.99 → walker, 30 → swarmer, 79.99 → swarmer, 80 → brute, 99.99 → brute. Zero weights are never picked. Roll outside [0, total) → `RangeError`.
- `decideOutcome`: dead → `'died'` (even if the boss died the same frame or time is up); boss killed, not dead → `'won'`; neither, `elapsedMs >= 300000` → `'timeUp'`; else `null`.
- Data: rows start at 0, strictly increasing `startMs`, each mix sums to 100, only walker/swarmer/brute in mixes, `maxAlive <= WORLD.enemyPoolSize`, rates > 0; `BOSS_SPAWN_MS` (240 000) < `RUN_LENGTH_MS` (300 000); table matches design-numbers §4 exactly.

**AC-2: Spawner follows the schedule.** `setWeapons(false)`, `setPickup(false)`.
- `step(29000)` → `enemies.active === 20`, `enemyTypes` `{ walker: 20, swarmer: 0, brute: 0 }`.
- Continue to 41 000 ms total → `enemies.active === 35`, `walker + swarmer === 35`, `swarmer >= 1`, `brute === 0`.
- Continue to 130 000 ms total → `enemies.active === 100`, `brute >= 1`.
- Two fresh pages with seed 1 after `step(41000)` have identical `enemyTypes` and enemy count.
- With `setSpawning(false)` no regular enemy spawns (`enemies.active === 0` after `step(60000)`).

**AC-3: Boss.** `setWeapons(false)`, `setSpawning(false)` unless stated.
- `step(239000)` → `boss.alive === false`, `boss.spawns === 0`. `step(1000)` → `boss.alive === true`, `boss.spawns === 1`, `boss.hp === 2000`, boss about 600 px from the player (± 2). `step(10000)` more → `boss.spawns === 1` (once per run).
- The boss spawns even with `setSpawning(false)` (it is the win condition, not ambient spawning) and has its own reserved slot outside the 150 regular slots: spawning on, `step(240000)` → `enemies.active === 150` and `boss.alive === true` (one test, so the heavy 240 s run happens once).
- Never recycled with fresh HP: weapons on, `spawn('boss', 1, { x: 300, y: 0 })` → returns 1; a second `spawn('boss', 1)` while it lives → returns 0. Step until `boss.hp < 2000` (≈ 0.55 s), `setWeapons(false)`, step until `projectiles.active === 0` (bolts in flight still land), read HP = H; `setMove(-1, 0)`, `step(12000)` → `boss.hp === H`, `boss.alive === true`, boss distance from the player ≤ 902 (R plus one frame of separation; moved back onto the ring at least once: `boss.recycled >= 1`).
- `pools` still has exactly one `enemies` entry with `total === 150`; `enemies.total === 150`.

**AC-4: Killing the boss wins.** `setSpawning(false)`, `setPickup(false)`; Bolt to L5 (`grantXp(58)` + 4 Bolt picks).
- `step(240000)` → boss alive; `step(40000)` → `gameOver.outcome === 'won'`, `gameOver.timeMs < 300000`, `gameOver.kills === 1`, `boss.alive === false`, `gems.active === 0` (boss drops no gem); `step(100)` → `scene === 'GameOver'`.
- End-screen title "Victory" and its lines: manual / QA.

**AC-5: Time running out loses; death still loses.** `setWeapons(false)`, `setSpawning(false)`.
- `step(299000)` → `gameOver === null`, boss alive. `step(1000)` → `elapsedMs === 300000`, `gameOver` `{ outcome: 'timeUp', timeMs: 300000, kills: 0, level: 1 }`; `step(100)` → `scene === 'GameOver'`, `elapsedMs === 300000`.
- Death (fresh page; hooks throw after the run ended): `setInvincible(false)`, `spawn('brute', 1, { x: 0, y: 0 })`, step until GameOver → `gameOver.outcome === 'died'`.
- End-screen titles "Time's up" / "Game Over": manual / QA.

**AC-6: Restart resets the schedule and boss.**
- After the AC-5 time-up: restart (Enter, `step(100)`) → `gameOver === null`, `boss` `{ alive: false, spawns: 0 }`, `enemies.active === 0`, `enemyTypes` all 0, one `enemies` pool entry `total === 150`. `step(240000)` → `elapsedMs >= 240000`, `boss.spawns === 1` (spawns again at 4:00 of the new run clock). No console errors.

## Test plan

| AC | Unit (Vitest) | E2E (Playwright, prod build) | Manual / QA |
|---|---|---|---|
| AC-1 | `waveSchedule` (waveAt, pickWeighted), `spawnAccumulator`, `runOutcome`, `waves` data | | |
| AC-2 | | counts and mix over time, determinism, spawning off | swarmers and brutes visible from 0:30 / 2:00 |
| AC-3 | | boss at 4:00 once, outside max alive, recycle keeps HP, hook limits, pool entry | boss looks big and dark red |
| AC-4 | | Bolt L5 kills the boss → won | Victory screen |
| AC-5 | | time-up at exactly 300 000, death → died | end-screen titles |
| AC-6 | | restart baseline + boss respawns next run | |

## Out of scope

- Orbit, Pulse, passives, new-weapon acquisition (slice 07). Menu, HUD timer/HP/kills, soak, bench (slice 08).
- Boss attacks, boss HP bar, boss music, warning before the boss (5b/6 if wanted).
- Balance changes: numbers are design-numbers as approved.

## Open questions

1. **Split Phase 5 into slices 06 / 07 / 08** as above, roadmap item 5 stays one item, checked after 08. OK?
2. **Boss slot.** One extra member in the same enemy physics group (pool 150 + 1 reserved boss slot), so existing colliders and Bolt targeting cover the boss with no new code. `enemies.active/total` and the `enemies` pool entry count only the 150 regular slots (existing tests assert `total === 150` and an exact `enemies` pool entry); the boss is reported in a new `state().boss` field and a `boss` debug pool entry. Regular spawns never take the boss slot. OK?
3. **Boss and `setSpawning(false)`.** The boss's 4:00 spawn ignores the flag (it's the win condition). Without that, every boss test would need ambient spawns. OK?
4. **Boss recycling keeps HP.** Beyond R the boss is moved onto the ring with its current HP (regular enemies come back with full HP). Otherwise kiting would reset the fight. OK?
5. **RNG use.** A spawn rolls its type only when its row has more than one type with weight > 0, then rolls the angle. The first 30 s use the same RNG stream as today, so existing seeded tests keep their spawn positions. OK?
6. **Replacing a unit test assertion.** `tests/unit/enemies.test.ts` asserts `EARLY_WAVE` equals `{ 1000 ms, 20, walker }`. `EARLY_WAVE` is replaced by `WAVES`; the assertion becomes `WAVES[0]` = `{ startMs: 0, spawnsPerSecond: 1, maxAlive: 20, mix: { walker: 100, swarmer: 0, brute: 0 } }` (same rule, new shape). OK?
7. **Outcome rules.** Death beats a same-frame boss kill (the player–enemy overlap runs first, as today). A boss kill on the frame the clock reaches 5:00 wins (physics runs before the clock advances). The boss kill counts in `kills`. One end overlay for all three outcomes (the existing `GameOver` scene with a title per outcome; `state().scene` stays `'GameOver'`). OK?

All seven answered yes by the owner (2026-11-29).

## Decisions (owner approved 2026-11-29)

1. Phase 5 = slices 06 (waves, boss, win/lose), 07 (Orbit, Pulse, passives, new-weapon acquisition), 08 (menu, HUD, soak, bench); roadmap item 5 checked after 08.
2. Boss = one reserved extra slot in the enemy physics group (150 + 1); `enemies.active/total` and the `enemies` pool entry count regular slots only; boss in `state().boss` and a `boss` pool entry.
3. The 4:00 boss spawn ignores `setSpawning(false)`.
4. A boss beyond R is moved onto the ring keeping its HP.
5. A spawn rolls its type only if its row has more than one type with weight > 0, then the angle.
6. `tests/unit/enemies.test.ts` `EARLY_WAVE` assertion becomes a `WAVES[0]` assertion.
7. Death beats a same-frame boss kill; a boss kill on the 5:00 frame wins; the boss counts as a kill; one end overlay (`GameOver`) with a title per outcome.

## Implementation plan

Read the `phaser-patterns` skill first. No new Phaser APIs are needed: everything reuses the enemy group, overlaps and scene flow that exist.

### Files

| File | New/changed | Content |
|---|---|---|
| `src/logic/waveSchedule.ts` | new | `SpawnableEnemyId`, `EnemyMix`, `WaveRow`, `waveAt`, `pickWeighted`, `soleType` |
| `src/logic/spawnAccumulator.ts` | new | `SpawnAccumulator`, `createSpawnAccumulator()` |
| `src/logic/runOutcome.ts` | new | `RunOutcome`, `decideOutcome` |
| `src/logic/runSummary.ts` | changed | `RunSummary.outcome: RunOutcome` |
| `src/logic/spawnTimer.ts` + `tests/unit/spawnTimer.test.ts` | deleted | Replaced by the accumulator; nothing else uses it. test-author deletes the test file together with the module (dead code removal, not to make anything pass). |
| `src/data/waves.ts` | rewritten | `WAVES`, `BOSS_SPAWN_MS = 240000`, `RUN_LENGTH_MS = 300000`; `EARLY_WAVE` removed |
| `src/systems/EnemySystem.ts` | changed | boss slot, regular-slot spawning and counts, boss recycle keeps HP, `countByType`, boss accessors |
| `src/systems/Spawner.ts` | rewritten | wave schedule + boss at 4:00 |
| `src/scenes/GameScene.ts` | changed | `bossKilled`, `checkOutcome()`, `endRun(outcome)`, time-up check, spawner call |
| `src/scenes/GameOverScene.ts` | changed | title per outcome |
| `src/debug/testHooks.ts` | changed | `state().enemyTypes`, `state().boss`; `gameOver` gains `outcome` via `RunSummary` |
| `tests/unit/enemies.test.ts` | changed (test-author) | `EARLY_WAVE` assertion → `WAVES[0]` (decision 6) |
| `tests/e2e/harness.spec.ts` | changed (test-author, owner approved 2026-11-29) | "AC-1: step() rejects ms above 600000" ends with `step(600000)` → `frames === 36000`; the 5:00 time-up now stops the run clock at 18 000 frames. New ending: `setSpawning(false)` too, `step(600000)` doesn't throw, `frames === 18000`, `gameOver.outcome === 'timeUp'`. |

### Interfaces (logic: no Phaser, no `data/` imports)

```ts
// waveSchedule.ts
/** Enemy types the wave mix can spawn (the boss is scheduled separately). */
export type SpawnableEnemyId = 'walker' | 'swarmer' | 'brute';
/** Weights in percent per type; a row's weights sum to 100. */
export type EnemyMix = Readonly<Record<SpawnableEnemyId, number>>;
/** One row of the wave table: applies from startMs (run-clock ms) until the next row starts. */
export interface WaveRow {
  readonly startMs: number;
  readonly spawnsPerSecond: number;
  readonly maxAlive: number;
  readonly mix: EnemyMix;
}
/** The row in effect at elapsedMs (last row with startMs <= elapsedMs; the last row forever after).
 *  RangeError if elapsedMs is negative or non-finite, rows is empty or rows[0].startMs !== 0. No allocation. */
export function waveAt(rows: readonly WaveRow[], elapsedMs: number): WaveRow;
/** Type for `roll` in [0, total weight): walks walker, swarmer, brute in that fixed order, so
 *  walker covers [0, w), swarmer [w, w+s), brute the rest. Zero weights are never returned.
 *  RangeError if roll is outside [0, total) or non-finite. No allocation. */
export function pickWeighted(mix: EnemyMix, roll: number): SpawnableEnemyId;
/** The only type with weight > 0, or null if several have weight > 0 (decides whether a spawn rolls its type). */
export function soleType(mix: EnemyMix): SpawnableEnemyId | null;

// spawnAccumulator.ts
/** Spawn credit at a rate that may change on every call. */
export interface SpawnAccumulator {
  /** Adds deltaMs * spawnsPerSecond / 1000 of credit; returns how many whole spawns are due
   *  (credit >= 1 - 1e-6 per spawn, same tolerance as the run clock; credit never goes below 0).
   *  RangeError for negative or non-finite deltaMs or spawnsPerSecond. */
  advance(deltaMs: number, spawnsPerSecond: number): number;
}
export function createSpawnAccumulator(): SpawnAccumulator;

// runOutcome.ts
/** How a run ended. */
export type RunOutcome = 'won' | 'died' | 'timeUp';
/** Priority: playerDead → 'died'; bossKilled → 'won'; elapsedMs >= runLengthMs → 'timeUp'; else null.
 *  Positional arguments so the per-frame call allocates nothing. */
export function decideOutcome(
  playerDead: boolean, bossKilled: boolean, elapsedMs: number, runLengthMs: number,
): RunOutcome | null;
```

### Data

```ts
// data/waves.ts
import type { WaveRow } from '../logic/waveSchedule';
/** design-numbers §4, in run-clock ms. */
export const WAVES: readonly WaveRow[] = [
  { startMs: 0,      spawnsPerSecond: 1.0, maxAlive: 20,  mix: { walker: 100, swarmer: 0,  brute: 0 } },
  { startMs: 30000,  spawnsPerSecond: 1.5, maxAlive: 35,  mix: { walker: 70,  swarmer: 30, brute: 0 } },
  { startMs: 60000,  spawnsPerSecond: 3.0, maxAlive: 70,  mix: { walker: 50,  swarmer: 50, brute: 0 } },
  { startMs: 120000, spawnsPerSecond: 3.5, maxAlive: 100, mix: { walker: 40,  swarmer: 40, brute: 20 } },
  { startMs: 180000, spawnsPerSecond: 5.0, maxAlive: 150, mix: { walker: 30,  swarmer: 45, brute: 25 } },
  { startMs: 240000, spawnsPerSecond: 5.0, maxAlive: 150, mix: { walker: 30,  swarmer: 50, brute: 20 } },
];
export const BOSS_SPAWN_MS = 240000;
export const RUN_LENGTH_MS = 300000;
```

### EnemySystem (boss slot)

- Constructor: create `poolSize + 1` members (group `maxSize: poolSize + 1`); keep `regularPoolSize = poolSize`; member index `poolSize` is the boss slot (`private readonly bossSlot: Enemy`).
- `spawnAt(id, x, y, hp?)`: `id === 'boss'` → if the boss slot is inactive, spawn it there, `bossSpawns++`, return it; else null. Other ids → first inactive member among indices `0 .. regularPoolSize - 1` (own loop; **not** `getFirstDead`, which could hand out the boss slot); null when all are active. Life id as today.
- `spawnOnRing(id)`: unchanged (one angle roll, then `spawnAt`).
- `update()`: beyond R → ring as today; regular enemies reset to full HP and `recycledCount++`; the boss keeps its HP and `bossRecycledCount++`.
- `activeCount()` = active regular slots (loop over `0 .. regularPoolSize - 1`, no allocation); `totalCount()` = `regularPoolSize`. The `enemies` pool entry uses these two. Register a second pool `{ name: 'boss', active: bossAlive() ? 1 : 0, total: 1 }`.
- `maxDistanceFromPlayer()`: regular slots only (unchanged meaning for existing tests).
- New: `countByType(): { walker: number; swarmer: number; brute: number }` (allocates; `state()` only); `bossAlive(): boolean`; `get boss(): Enemy` (the slot); `bossSpawns` and `bossRecycledCount` counters (per run; the system is rebuilt in `create()`).
- `members()` still returns all `poolSize + 1` children, so Bolt targeting includes the boss with no change.
- Bench: `spawnAt('walker', …)` returns null after the 300 regular slots, so the bench fill loop is unchanged.

### Spawner

```ts
export class Spawner {
  constructor(enemies: EnemySystem);
  /** Called from GameScene.update after the clock advanced. elapsedMs = run-clock time after the tick. */
  update(tickedFrames: number, elapsedMs: number): void;
}
```
Per call, in this order (RNG order is part of determinism):
1. Boss: if the scheduled spawn hasn't happened this run and `elapsedMs >= BOSS_SPAWN_MS` → `enemies.spawnOnRing('boss')`, mark it done (even if it returned null because a hook-spawned boss is alive). Ignores `isSpawningEnabled()` (decision 3).
2. `row = waveAt(WAVES, frameStartMs)` with `frameStartMs = elapsedMs - tickedFrames * FRAME_MS` (the time the ticked frames started, clamped at 0). Critic finding: with after-tick time, the spawn due on frame 1800 (`elapsedMs` exactly 30 000) would use row 1's cap 35 and break `enemies.spec` "step(30000) caps alive enemies at 20"; the boss check (step 1) keeps after-tick time so it spawns at exactly 240 000; `due = accumulator.advance(tickedFrames * FRAME_MS, row.spawnsPerSecond)`.
3. For each due spawn: if `isSpawningEnabled()` and `enemies.activeCount() < row.maxAlive` → `type = soleType(row.mix) ?? pickWeighted(row.mix, gameRng().float(0, 100))`, then `enemies.spawnOnRing(type)`. Otherwise the spawn is dropped (credit consumed, as today).

### GameScene

- New per-run field `bossKilled = false` (reset in `create()`).
- `private checkOutcome(): void` — `if (this.runEnded) return;` then `decideOutcome(this.player.health.dead, this.bossKilled, this.clock.elapsedMs, RUN_LENGTH_MS)`; non-null → `endRun(outcome)`.
- `onEnemyContact`: after `tryDamage`, call `checkOutcome()` (replaces `if dead endRun()`).
- `onProjectileHit` on a kill: release the enemy and `kills++` as today; if `enemy.def.id === 'boss'` set `bossKilled = true` and skip the gem drop, then `checkOutcome()`. The `runEnded` guard at the top already drops hits after a same-frame death (the player–enemy overlap runs first).
- `endRun(outcome: RunOutcome)`: summary gains `outcome`; everything else as today.
- `update()`: right after `const tickedFrames = this.clock.advance(delta)`, call `checkOutcome()`; if `runEnded` is now true, return (no spawns or pickups on the time-up frame; `elapsedMs` stays 300 000). Then `spawner.update(tickedFrames, this.clock.elapsedMs)`, gems and HUD as today.

### GameOverScene

Title from `summary.outcome`: `won` → "Victory", `timeUp` → "Time's up", `died` → "Game Over". Default summary has `outcome: 'died'`. Other lines and restart unchanged.

### Test hooks

- Killing **any** boss wins, also one spawned by the hook before 4:00; `boss.spawns` counts hook spawns too. Write both into the `TestState`/`spawn` doc comments.
- `spawn('boss', n, at?)` works through `spawnAt`/`spawnOnRing` unchanged: a 2nd boss while one lives returns null, so the count stops at 1.
- `TestState` additions (top level, so the existing exact `enemies` assertions still hold):
  - `enemyTypes: { walker: number; swarmer: number; brute: number } | null` (active regular enemies by type; null before ready).
  - `boss: { alive: boolean; hp: number; x: number; y: number; spawns: number; recycled: number } | null` (null before ready; `hp`, `x`, `y` are 0 when not alive).
- `gameOver` is the `RunSummary`, so it gains `outcome` automatically.

### Order of work

1. Logic modules + `data/waves.ts` (test-author's unit tests go green).
2. EnemySystem boss slot and counts; run the existing e2e suite (`enemies`, `gameover`, `bench`) to confirm nothing moved.
3. Spawner rewrite.
4. GameScene outcome + GameOverScene titles.
5. Test hooks; new e2e green; full `npm run verify`.

### Risks

- Long e2e runs (`step(240000)` and more, with 150 live enemies in AC-3) take several seconds of headless stepping; use `test.setTimeout` in those tests rather than shortening the runs.
- Same-seed spawn positions in the first 30 s must not change (decision 5); the existing seeded e2e tests catch that.

## Report
**Status:** DONE · **Date:** 2026-11-29

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/waveSchedule.test.ts, spawnAccumulator.test.ts, runOutcome.test.ts, waves.test.ts "AC-1: ..." | pass |
| AC-2 | tests/e2e/waves.spec.ts (5 tests "AC-2: ...") | pass |
| AC-3 | tests/e2e/boss.spec.ts (6 tests "AC-3: ...") | pass; heavy 240 s run ≈ 3.8 s |
| AC-4 | tests/e2e/boss.spec.ts "AC-4: Bolt L5 kills the boss and wins before time runs out" (+ hook-boss win) | pass; Victory screen: QA pass |
| AC-5 | tests/e2e/outcome.spec.ts (4 tests "AC-5: ...") | pass; end-screen titles: QA pass |
| AC-6 | tests/e2e/outcome.spec.ts (2 tests "AC-6: ...") | pass |

`npm run verify`: 30 unit files / 267 tests, 144 e2e, all green (main session run after the review fixes).

**Done vs plan:** As planned, except `Spawner.update(tickedFrames, totalFrames, elapsedMs)` takes the clock's frame count and computes frame start as `(totalFrames - tickedFrames) * 1000 / 60` (code review: the rounded `elapsedMs` could pick the previous row for a frame if a row started off a frame boundary). `endRun()` refreshes the HUD.
**Problems:**
- Critic: frame-start time needed for the wave row (else Phase 2 "step(30000) → 20" breaks); `harness.spec.ts` step(600000) → 36000 frames can't hold with the 5:00 time-up; AC-3 recycle read HP before in-flight bolts landed. Spec fixed; the harness test change was approved by the owner.
- Recording the harness approval in the spec was blocked by a safety check until the owner re-confirmed explicitly.
- Code review: 6 nits; 4 fixed (frame-start precision, GameOver doc, `RUN_LENGTH_MS` doc, HUD refresh on end), code-overview updated in the docs step, 1 dismissed (`enemies.maxDistance` skips the boss: boss tests check distance via `state().boss`).
**Open:** QA MINOR: favicon 404, end overlay drawn over live sprites, debug overlay stale while stepping (all already in roadmap Ideas); duplicate Heal cards are intended (Heal-filler decision). Not verified: a real-time 4:00–5:00 run without stepping, boss contact damage in real play, production preview build by QA (e2e runs on the prod build). No boss feedback on kill beyond the Victory screen (out of scope).
