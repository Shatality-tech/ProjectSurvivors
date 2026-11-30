# Slice 14: Enemy status engine (Phase 10, part 1 of 2)

## Goal

Give every enemy the RO status effects (knockback, slow, root, freeze, stun, poison, burn, blind, vulnerable, weakened, sleep) as per-enemy timers on the run clock, with boss resistance and a `breakPower` per status for the phase 16 break bar. No skill applies a status yet: phase 11 (Magnum Break knockback) is the first user. Here they are applied through one game path (`CombatSystem.applyStatus`) and the test hook `__test.applyStatus`.

**Phase 10 split (approved 2026-11-30):** this slice is the engine (rules, movement, contact and damage effects, test hook, bench). **Slice 15** is the look: element palette in `data/`, RO status looks (ice block, stun stars, Zzz, poison/burn tints), RO-style damage numbers (hop arc, "Miss"), and the bench re-run with the overlays drawn. Reason: each half fits ~6 ACs; looks need the engine's state to draw from.

## Status rules

Times are run-clock ms, so a pause (level-up, Esc, blur) freezes every status. One `EnemyStatuses` object per pool slot, allocated with the pool; applying, ticking and expiring allocate nothing.

| Status | Effect | Params (test-hook default) | Boss | `breakPower` |
|---|---|---|---|---|
| `knockback` | pushed straight away from the source point, `distance` px over 150 ms (velocity = distance / 0.15 s); a new knockback replaces the current one | `distance` 40 px; source = player position | distance × ¼ | 5 |
| `slow` | speed × (1 − `strength`) | 2000 ms, `strength` 0.3 (0 < s ≤ 0.9) | half duration | 10 |
| `root` | can't move | 2000 ms | immune | 15 |
| `freeze` | can't move, no contact damage; ends early on the 3rd hit | 2000 ms | immune | 25 |
| `stun` | can't move, no contact damage | 1000 ms | half duration | 20 |
| `poison` | `damagePerTick` every 500 ms (first tick 500 ms after it is applied), poison element | 3000 ms, 2 per tick | full | 5 |
| `burn` | as poison, fire element; ticks on its own timer | 3000 ms, 2 per tick | full | 5 |
| `blind` | wanders instead of chasing: half speed, along the chase direction at the moment of blinding turned 90° (unit direction to the player (dx, dy): even life id → (dy, −dx), odd → (−dy, dx); on the player → (1, 0)); no RNG | 3000 ms | immune | 15 |
| `vulnerable` | takes damage × (1 + `strength`), all damage incl. ticks | 3000 ms, `strength` 0.2 (0 < s ≤ 1) | full | 10 |
| `weakened` | contact damage × (1 − `strength`) | 3000 ms, `strength` 0.3 (0 < s ≤ 1) | half effect | 10 |
| `sleep` | can't move, no contact damage; ends on the first hit | 3000 ms | immune | 25 |

Rules shared by all statuses:

1. **Reapplying** the same status: it ends at the later of the two end times; strength and damage per tick take the larger value; a tick status keeps its current tick schedule (reapplying never delays or speeds up a tick). Reapplying freeze resets its hits left to 3.
2. **Movement order** (one pure function per enemy per frame): knockback in progress → push velocity (it moves even a frozen, stunned, asleep or rooted enemy: a push is an outside force); else frozen, stunned, asleep or rooted → velocity 0; else blind → wander velocity; else chase. Slow multiplies the wander and chase speed, never the push.
3. **Immobile enemies are obstacles**: while frozen, stunned, asleep or rooted (and not being pushed), the body is immovable and not pushable, so the crowd flows around it instead of shoving it (RO-like; also what makes "a frozen enemy doesn't move" hold in a crowd). Two touching immobile enemies are simply not separated.
4. **Hits vs ticks**: freeze and sleep count only skill hits; poison and burn ticks never break them (so poison + freeze combine). Ticks go through `damageEnemy` like any hit: damage number, flash, kill count, gem drop, boss win.
5. **Boss immune** statuses do nothing and `applyStatus` reports `immune` (phase 16 still adds their `breakPower` to the break bar). Boss "half duration" halves the duration; "half effect" halves the strength.
6. **Spawn and recycle clear** every status (a recycled enemy comes back fresh, the boss included); a restart re-creates the pool.
7. **Clock reads**: movement (PRE_UPDATE) and overlap callbacks run before the run clock advances, so they see the previous frame's `elapsedMs`; status ticks run in `update()` after it advances. A status applied between frames (test hook) at time T therefore holds for exactly duration / (1000/60) physics steps (2000 ms → 120, push 150 ms → 9). Tests assert only at `step()` boundaries. A status applied inside an overlap callback (phase 11) gets that frame's earlier time; accepted.

## Acceptance criteria

Common e2e setup unless stated: `/?test=1&seed=1`, `ready`, `setSpawning(false)`, `setSkills(false)`, `setPickup(false)`, player idle at (0, 0). New state is a top-level `state().statuses` (existing specs check `enemyList` shapes, so it stays as is).

- **AC-1: Freeze stops movement and contact damage.** Given one walker spawned at (150, 0) and frozen for 2000 ms, when stepping 1000 ms, then its position is unchanged (≤ 0.5 px). Given a frozen walker spawned on the player, when stepping 1000 ms, then player HP is unchanged; when stepping on past 2000 ms from the freeze, the walker chases again and contact damage resumes (HP drops). Given arcade separation, a frozen walker at (150, 0) and 3 walkers spawned behind it at (250, 0), (250, 20), (250, −20) chasing through it, when stepping 1500 ms, then the frozen walker moved ≤ 0.5 px.
- **AC-2: Freeze, sleep, stun and root rules.** Given a frozen enemy, when it takes 2 skill hits it stays frozen and the 3rd ends the freeze; poison ticks never count. Given an asleep enemy, the first skill hit wakes it. Stun and root stop movement for their duration; stun, freeze and sleep block contact damage, root does not. Each status ends exactly at apply time + duration.
- **AC-3: Slow, blind and knockback move the enemy as specified.** Slow 0.3 → chase speed × 0.7. Blind → half speed along the turned direction, never toward the player. Knockback 40 px → moved 40 px (±1 px) straight away from the source over 150 ms, then chases again; the boss is pushed 10 px.
- **AC-4: Damage modifiers.** Vulnerable 0.2 → a 10-damage hit deals 12 (ticks too). Weakened 0.3 → a walker's 8 contact damage becomes 5.6 (boss: 30 × (1 − 0.15)). Poison 2 per tick for 3000 ms → 6 ticks of 2 at 500, 1000 … 3000 ms after applying; a tick that kills a walker counts the kill and drops its gem (e2e).
- **AC-5: Stacking, boss resistance and break power.** For every status, reapplying follows rule 1. The boss: freeze, root, blind and sleep → `immune`, no effect (a frozen boss keeps chasing, e2e); stun and slow last half as long; weakened is half as strong; knockback is ¼ distance; poison, burn and vulnerable are full. Every status in `data/statuses.ts` has a `breakPower` > 0 and test-hook defaults inside the allowed ranges.
- **AC-6: Lifecycle and cost.** Statuses don't advance while the run is paused (a 2000 ms freeze survives a level-up overlay held for 5 s of stepping, then ends 2000 ms of unpaused time after it was applied). Spawn and recycle clear an enemy's statuses. Two runs with the same seed and the same `applyStatus` calls give identical `state()`. `npm run bench` runs a status scenario next to the standard one (150 of the 300 walkers carrying slow + poison + vulnerable + weakened, first applies staggered over 30 frames so ticks spread out, each refreshed every 60 frames) and keeps p95 ≤ 12 ms for both separations; both scenarios logged in `docs/perf.md` (max step reported too).

## Test plan

| AC | Unit (`tests/unit/enemies/statuses.test.ts`, `tests/unit/data/statuses.test.ts`) | E2E (`tests/e2e/statuses.spec.ts`) | Other |
|---|---|---|---|
| AC-1 | freeze blocks movement and contact in the rules | position/HP over time, freeze end; crowd pushes through a frozen walker (it doesn't move) | |
| AC-2 | hit counter, sleep wake, tick ≠ hit, durations, contact rules per status | brute at (60, 0) frozen 10 000 ms with Magnum Break owned (Fire Bolt off; own it via `setUpgradePool(['magnumBreak'])`, `grantXp`, step, `pickUpgrade`, as `takeUpgrade` in `tests/e2e/helpers/loadout.ts` does; then spawn and freeze): still frozen after 2 pulses, unfrozen after the 3rd (50 HP − 3 × 12 = 14, it survives) | |
| AC-3 | velocity function for slow, blind, knockback, push over immobile | knockback distance on a lone walker; boss 10 px | |
| AC-4 | vulnerable multiplier, weakened contact, tick schedule | poison kill → `kills` +1 and a gem | |
| AC-5 | reapply per status, boss rules per status, data validation | frozen boss still moves | |
| AC-6 | expiry by run-clock time, `clear()` | pause holds a freeze; seed determinism | `npm run bench` (status scenario), perf.md |

## Test API

- `__test.applyStatus(target, status, options?)`: `target` = an index into `state().enemyList`, `'all'` (every active regular enemy), or `'boss'`; `status` = a status id; `options` = `{ durationMs?, strength?, damagePerTick?, distance?, sourceX?, sourceY? }`, missing fields take the test-hook defaults above. Returns how many enemies it took effect on (immune ones not counted). Errors (thrown, like the other commands): unknown status, unknown target / no such enemy, a value out of range, an option that the status doesn't use.
- `state().statuses`: `{ list: string[][]` (active status ids per entry of `enemyList`, same order), `boss: string[]`, `counts: Record<StatusId, number>` (regular + boss) `}`.

## Out of scope

- Any skill applying a status (phase 11 onward; skill data gets a `statuses` field then, with the `combat` RNG stream for chances).
- All looks: element palette, tints, ice block, stars, Zzz, RO damage numbers, "Miss" (slice 15).
- The break bar itself, Punish, player statuses (phase 16). Stone Curse (no class has it yet).
- Element weakness table (decided: none for now).
- `ignoreResistance` on `StatusApplication` (phase 16's 3 s break stun must ignore the boss's half-duration stun) and a damage element carried with ticks into `damageEnemy` (slice 15 colours numbers by element): added by the phase that first needs them.
- **Revisit before phase 11:** rule 1 merges end time and strength separately, so a short strong slow plus a long weak slow becomes a long strong slow. Harmless while only the test hook applies statuses. Also `breakPower` is counted per apply, so a per-frame aura would flood the phase 16 break bar.

## Decisions (owner, 2026-11-30)

All five open questions answered with the recommendation: phase 10 is split (this slice + slice 15 for looks); knockback moves immobile enemies; immobile enemies are obstacles (not pushable); blind wanders without RNG; the numbers above are first guesses for `docs/design-numbers.md` §12.

## Implementation plan

Order of work: rules + data (unit tests green) → Enemy/EnemySystem movement → CombatSystem (apply, hits, contact, ticks) → GameScene wiring → test API → bench. Follow `docs/code-rules.md`; no allocation in any per-frame path below.

### 1. `src/enemies/rules/statusTypes.ts` (new, pure)

- `StatusId` union of the 11 ids; `STATUS_IDS: readonly StatusId[]` in the table order above (the order `state()` lists them in); `isStatusId(value)`.
- `BossResistance { immune: boolean; durationScale: number; strengthScale: number }` (knockback's distance is its strength, so ¼ distance = `strengthScale` 0.25).
- `StatusDef { breakPower; boss: BossResistance; usesDuration; usesStrength; maxStrength; defaultDurationMs; defaultStrength }`. `strength` means: fraction for slow / vulnerable / weakened, damage per tick for poison / burn, distance in px for knockback; unused (0) for root, freeze, stun, blind, sleep. Knockback doesn't use a duration.
- `StatusTuning { defs: Readonly<Record<StatusId, StatusDef>>; knockbackPushMs; tickIntervalMs; freezeHits; blindSpeedFactor }`.
- `StatusApplication { durationMs; strength; sourceX; sourceY }` and `StatusTarget { x; y; playerX; playerY; isBoss; lifeId }`: caller-owned scratch objects, filled per call (no allocation per apply).
- `StatusOutcome = 'applied' | 'immune'`.

### 2. `src/enemies/rules/EnemyStatuses.ts` (new, pure class, one per pool slot)

Constructed with a `StatusTuning`. Every `nowMs` is run-clock ms as the caller sees it (rule 7: movement and overlap callbacks pass the pre-advance time, ticks the post-advance time; don't "correct" this). State in fixed-length arrays indexed by status ordinal (`endMs`, `strength`), plus `freezeHitsLeft`, the next tick time for poison and for burn, push velocity x/y, wander direction x/y. Nothing allocates after the constructor.

- `apply(status, application, target, nowMs): StatusOutcome`: boss resistance first (immune → `'immune'`, nothing changes; else scale duration and strength); then rule 1 (later end, larger strength). Knockback: direction from source to `target.x/y` (zero length → (1, 0)), push speed = distance / (knockbackPushMs / 1000), push ends at `nowMs + knockbackPushMs`; a new one replaces the old. Blind: with (dx, dy) the unit vector from target to player, wander direction = (dy, −dx) for even `lifeId`, (−dy, dx) for odd, (1, 0) when on the player; fixed while blind; a reapply while blind keeps it. Freeze (re)apply sets `freezeHitsLeft = freezeHits`. Poison/burn applied while not running (no tick left at or before its end) start a new schedule: next tick at `nowMs + tickIntervalMs`.
- `isActive(status, nowMs)`: `nowMs < endMs` (so it ends exactly at apply + duration).
- `isPushed(nowMs)`, push velocity and wander direction getters.
- `blocksContact(nowMs)`: frozen, stunned or asleep. `holdsPlace(nowMs)`: frozen, stunned, asleep or rooted.
- `damageTakenMultiplier(nowMs)`: 1 + vulnerable strength while active. `contactDamageMultiplier(nowMs)`: 1 − weakened strength. `speedMultiplier(nowMs)`: 1 − slow strength.
- `onSkillHit(nowMs)`: asleep → sleep ends now; frozen → `freezeHitsLeft--`, at 0 the freeze ends now.
- `takeDueTick(status: 'poison' | 'burn', nowMs): number`: if the next tick time ≤ `nowMs` and ≤ its end time, advance it by the interval and return the damage per tick; else 0. So the tick at exactly the end still fires, on the first frame that reaches it (6 ticks for 3000 ms). The caller loops while it returns > 0 (matters only for frames longer than the interval).
- `clear()`: everything ended, schedules reset.
- `appendActiveIds(nowMs, out: StatusId[])`: for `state()` only.

### 3. `src/enemies/rules/statusMotion.ts` (new, pure)

`motionMode(statuses, nowMs): MotionMode` (`'pushed' | 'held' | 'wander' | 'chase'`, rule 2 order) plus `wanderVelocity(statuses, nowMs, speedPxPerSecond, blindSpeedFactor, out)`. EnemySystem switches on the mode: pushed → push velocity; held → 0; wander → `wanderVelocity`; chase → the existing `chaseVelocity(…, speed × speedMultiplier(nowMs), out)`. Keeping `chaseVelocity` (× exactly 1 when not slowed) keeps seeded runs bit-identical. No allocation.

### 4. `src/data/statuses.ts` (new)

`STATUS_TUNING: StatusTuning` with the table numbers: `knockbackPushMs` 150, `tickIntervalMs` 500, `freezeHits` 3, `blindSpeedFactor` 0.5; per status `breakPower`, boss rule (half duration → `durationScale` 0.5; half effect → `strengthScale` 0.5; ¼ distance → `strengthScale` 0.25; immune; full → 1 and 1), `maxStrength` (slow 0.9, vulnerable 1, weakened 1, poison/burn 1000, knockback 500), defaults from the table. The main session writes the same table into `docs/design-numbers.md` §12.

### 5. `src/enemies/Enemy.ts`, `src/enemies/EnemySystem.ts`

- `Enemy`: `readonly statuses = new EnemyStatuses(STATUS_TUNING)` (once per slot); `spawn()` calls `statuses.clear()`.
- `EnemySystem.update(nowMs)` (run-clock ms, passed by GameScene): the recycle branch also calls `enemy.statuses.clear()`; then chase direction → `statusVelocity` → `setVelocity`; every frame, `holds = holdsPlace(nowMs) && !isPushed(nowMs)`; `body.immovable = holds; body.pushable = !holds` (rule 3: Arcade's `separateCircle` still shoves a body that is only not pushable; it needs `immovable` too, World.js ~1633–1650). `Enemy.spawn()` resets both to the defaults (immovable false, pushable true). Facing unchanged.
- `activeRegularAt(index): Enemy | null`: the index-th active regular enemy in slot order (matches `enemyList`), for the test hook.

### 6. `src/run/CombatSystem.ts`

- `damageEnemy(enemy, amount, source: DamageSource = 'hit')`, `DamageSource = 'hit' | 'tick'`: final = amount × `damageTakenMultiplier`; number, flash, `takeDamage(final)` as today; if it survives and `source === 'hit'`, `statuses.onSkillHit(nowMs)`. Skill callbacks keep calling it with two arguments.
- `onEnemyContact`: return early when `blocksContact` (the player's hit window is not used); damage = `contactDamage × contactDamageMultiplier`.
- `applyStatus(enemy, status, application): StatusOutcome | null`: null after the run ended or for an inactive enemy; else fills a private `StatusTarget` scratch (enemy position, player position, `enemy === enemies.boss`, `lifeId`) and calls `enemy.statuses.apply`.
- `tickStatuses(nowMs)`: for every active enemy, poison then burn: loop `takeDueTick` → `damageEnemy(enemy, damage, 'tick')`, stop for that enemy once inactive and for all once the run ended. `statusTicks` counter (public, for the bench).

### 7. `src/run/GameScene.ts`

- `update()`: after `skills.updateAfterPhysics` and its `runEnded` check, `this.combat.tickStatuses(elapsedMs)` then `if (this.runEnded) return;` (a tick can kill the boss). The rest keeps its order; seeded runs without statuses are unchanged.
- `onPreUpdate`: `this.enemies.update(this.clock.elapsedMs)`.
- Public `applyStatus(enemy, status, application)` passthrough and a `statusTicks` getter (combat stays private).

### 8. Test API (`src/debug/testApi/`)

- `commands.ts`: `applyStatus(run, target, status, options?)` per the Test API section. TypeError: unknown status, bad target type, an option the status doesn't use (`durationMs` on knockback; `strength` only for slow/vulnerable/weakened; `damagePerTick` only for poison/burn; `distance`, `sourceX`, `sourceY` only for knockback). RangeError: no enemy at that index, no boss alive for `'boss'`, duration not a positive integer, a value outside (0, `maxStrength`], a non-finite source. Error after the run ended. Builds one `StatusApplication` (setup path), applies it to each target, returns the `'applied'` count.
- `types.ts`: the command signature, `StatusOptions`, `TestState.statuses`.
- `state/statusState.ts` (new): `{ list, boss, counts }` via `appendActiveIds`.
- `install.ts`: wire the command.

### 9. Bench (`src/debug/bench.ts`, `scripts/bench.mjs`)

New `BenchOptions.statuses?: boolean` (default false, so the standard bench stays comparable with earlier `perf.md` rows). With it, pool slot i (< 150; the 12 inner-ring walkers included) gets slow 0.3, poison 2/tick, vulnerable 0.2 and weakened 0.3 for 2000 ms, first at warm-up frame i % 30 and then every 60 frames at that offset, between frames (untimed), through `scene.applyStatus`; so about 5 poison ticks land per frame instead of 150 every 30th frame (which p95 would hide). Warm-up must be ≥ 30 frames with statuses (RangeError otherwise). `BenchResult.statusTicks` (ticks during warm-up + timed frames; 0 without statuses). `bench.mjs` runs both scenarios for both separations, prints `statusTicks`, and fails when the status scenario has none. Log all four rows in `docs/perf.md`.

### Tests (test-author)

- `tests/unit/enemies/statuses.test.ts`: per status apply / expire / reapply / boss rule; freeze 3 hits, sleep 1 hit, ticks never break them; tick schedule (6 ticks, schedule kept on reapply, fresh schedule after it ran out); multipliers; `clear()`.
- `tests/unit/enemies/statusMotion.test.ts`: rule 2 order (`motionMode`), slow on wander, blind direction by parity and on the player.
- Player HP after weakened contact is fractional (5.6, 25.5): use `toBeCloseTo`.
- `tests/unit/data/statuses.test.ts`: every id has a def, `breakPower` > 0, defaults within (0, max] where used, boss table matches classes/README §5.
- `tests/e2e/statuses.spec.ts`: AC-1, AC-2 (Magnum Break pulses), AC-3 (knockback 40 px; boss 10 px), AC-4 (poison kill → kill + gem), AC-5 (frozen boss keeps chasing), AC-6 (pause holds a freeze; two pages, same seed and calls → same `state()`).

### Risks

- Rule 3 relies on `immovable` + `pushable` in Arcade's `separateCircle` (verified in World.js); the AC-1 crowd e2e guards it.
- The frame order change (`tickStatuses`) and the `enemies.update` signature must not change seeded results: the full-`state()` comparisons and `balance.spec` stay green with no assertion changed.

## Report
**Status:** DONE · **Date:** 2026-11-30

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/enemies/statuses.test.ts, statusMotion.test.ts "AC-1: …"; tests/e2e/statuses.spec.ts "AC-1: …" (frozen walker stays put, no contact damage, chases after; crowd with `sep=arcade` flows around a frozen walker) | pass |
| AC-2 | unit "AC-2: …" (durations, contact/hold per status, freeze 3 hits, sleep 1 hit, ticks never break); e2e "AC-2: …" (Magnum Break pulses break a freeze on the 3rd; poison + freeze; stun, sleep, root) | pass |
| AC-3 | unit "AC-3: …" (motion order, wander by parity, knockback velocity, boss ¼); e2e "AC-3: …" (slow 49 px/s, blind sideways 35 px/s, knockback 40 px, boss 10 px) | pass |
| AC-4 | unit "AC-4: …" (multipliers, 6-tick schedule); e2e "AC-4: …" (vulnerable on pulse and ticks, weakened contact 5.6 / boss 25.5, poison kill → kill + gem, full-strength weakened = no contact) | pass |
| AC-5 | unit "AC-5: …" (reapply, boss rules); tests/unit/data/statuses.test.ts (defs, `breakPower`, ranges, boss table); e2e "AC-5: …" (frozen boss chases, immunities, state shape, hook errors) | pass |
| AC-6 | unit "AC-6: …" (`clear`, `appendActiveIds`); e2e "AC-6: …" (pause holds a freeze, recycle/spawn clear, two-page determinism); `npm run bench` both scenarios × both separations | pass; bench p95 1.00 / 1.70 (standard), 1.20 / 1.60 ms (statuses), docs/perf.md |

`npm run verify`: 54 unit files / 654 tests, 333 e2e, all green. No existing assertion changed.

**Done vs plan:** as planned, plus: `state()`-only enemy queries moved from `EnemySystem` into `enemies/enemyQueries.ts` (review: file size); reapply max-merges only while a status is running (a fresh apply after expiry replaces strength), which the unit tests require.
**Problems:**
- Critic BLOCKER: `pushable = false` alone doesn't stop Arcade's `separateCircle` from shoving a body → `immovable` + not pushable, crowd e2e added. Other critic fixes: staggered opt-in bench scenario, clock-read rule 7, exact blind formula, AC-2 route, bit-identical chase. Deferred: `ignoreResistance` (phase 16), tick element (slice 15).
- Implementer stopped on 2 failing e2e: the test helper `openForStatuses` turned all skills off (its doc said Fire Bolt only) → setup fixed by the main session, no assertion changed.
- Review: zero-damage weakened contact still shook the player and used the hit window → regression test, fixed. Nits fixed: nested ternary, `StatusTarget` name clash (test API type now `StatusHookTarget`), file order, unknown hook options rejected, `EnemySystem.ts` 312 → 239 lines.
- Regression test typed fields missing from the helper state type → typing fixed by the main session.
**Open:**
- QA verdict SHIP, no findings. QA saw one boss knockback of 0.125 px once on a cluttered page (invincible walkers piled on the player); not reproduced in 3 clean retries. Likely the crowd blocking the push; watch for it in phase 11.
- `state().statuses` keeps the last frame's statuses after the run ends (cosmetic; clean after restart).
- Revisit before phase 11: rule 1 merges end and strength separately (short strong + long weak slow = long strong); `breakPower` per apply would flood the break bar from per-frame auras.
- Not run: `test:soak` (not a phase end; phase 10 closes after slice 15).
