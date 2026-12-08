# Slice 44: enemy behaviour engine + the Thief Bug Male charge

Phase 44, first slice. Source: [roadmap.md](../roadmap.md) phase 44 (owner, 2026-12-03), decisions 2026-12-03 ("a non-chaser behaviour per stage roster and wave events").

## Split of phase 44

- **44 (this slice):** an enemy behaviour engine (`EnemyDef.behaviour`, per-slot behaviour state, motion that respects statuses) and the first non-chaser behaviour, **charge**, given to the Prontera Culvert brute (Thief Bug Male). Data check: every real stage roster has a non-chaser.
- **44b:** wave events on a per-stage schedule in `data/stages.ts`: a **closing ring** (a full circle of enemies around the player that closes in) and a **crossing swarm** (a fast band of enemies that runs straight across the screen and leaves). Culvert schedule, `bench` with an event active, soak, phase close.
- The other behaviours (ranged spitter, splitter, leaper) are picked and built in their stage's phase (17 Payon Forest, 27 Sograt Desert, 30 Glast Heim), as the roadmap says. The engine here is built so each is one more behaviour module.

## Goal

Thief Bug Males stop being slow walkers: in range, they stop, show a short wind-up, and dash in a straight line at the spot where the player was. The player can read it and step aside; a Knight that stands still gets hit.

## Rules (numbers go to design-numbers.md §2)

- **Behaviour on the def:** `EnemyDef.behaviour` is `'chase'` (default, today's motion) or `'charge'`. Only `thiefBugMale` gets `'charge'` now. Fused copies and the elite are copies of the def, so a fused Thief Bug Male and the culvert elite charge too (see Open question 2). The boss never uses a behaviour (its boss engine is phase 16).
- **Charge cycle** (phases `chase` → `windup` → `dash` → `chase`):
  - **chase:** today's motion. The charge is **ready** 1500 ms after spawn and 4000 ms after the end of the last dash (or of a cancelled one). When ready and the distance to the player is ≤ **200 px** and ≥ **60 px** (owner amendment 2026-12-08: at contact it keeps chasing, no wind-up), it enters wind-up.
  - **windup, 600 ms:** velocity 0; the direction to the player is **locked** when the wind-up starts. Temporary look: the sprite pulses with a red-orange tint and a thin line is drawn on the ground along the locked direction, as long as the dash.
  - **dash, 500 ms:** moves along the locked direction at **360 px/s** (180 px), no steering, no slow from statuses other than the cancels below. Contact damage unchanged (15).
  - Then back to chase with the 4000 ms cooldown.
- **Statuses win:** if the enemy is pushed (knockback, taunt pull), held (freeze, stun, sleep, snare… whatever `motionMode` reports as held) or wandering (blind) during windup or dash, the charge is **cancelled**: back to chase rules (status motion first, as today), cooldown 4000 ms from the cancel. Slow scales chase only.
- **Life:** spawn, respawn of a pool slot and recycle beyond 900 px all reset to chase with the 1500 ms first-charge delay.
- **No RNG:** the cycle depends only on time and distance, so no stream is added and seeded runs below a charge stay identical.

## Acceptance criteria

- **AC-1 (charge cycle):** Given stage 1, invincible, skills off, spawning off, the player still, and one Thief Bug Male spawned 300 px to the right, When we step, Then it chases (phase `chase`) until it is within 200 px and at least 1500 ms old; then phase `windup` with speed 0 for 600 ms; then phase `dash` with speed 360 ± 1 px/s along the direction locked at wind-up start for 500 ms (it does not turn if the player moves during the dash); then `chase`, and no new wind-up starts until 4000 ms after the dash ended. `state().behaviours.charges` counts started dashes.
- **AC-2 (statuses cancel):** Given a Thief Bug Male in `windup`, When it is stunned (`applyStatus`), Then it stops (held, as today) and after the stun it is in `chase`, not `dash`, and the next wind-up waits 4000 ms from the stun. Same for a knockback during `dash`: the push moves it, the dash is gone. Unit: the pure step function for each motion mode (pushed / held / wander (blind)) during windup and dash.
- **AC-3 (who charges):** Unit: data validation: every stage except the placeholder has at least one roster enemy whose `behaviour` is not `'chase'`; the boss def has no behaviour (`'chase'`). E2E: Tarou and Thief Bug at 150 px never leave `chase` over 5 s; a fused Thief Bug Male and the culvert elite do wind up (`state().elite.phase`).
- **AC-4 (life reset and determinism):** Unit: `ChargeState.reset()` returns to `chase` with the first-charge delay not started. E2E: a recycled charger comes back in `chase`; after `setStage(1)` (releases all) a Thief Bug Male spawned again at 150 px does not wind up for 1500 ms (critic: a wind-up can't be recycled end to end, 200 px vs 900 px). Given seed 1 with spawning on, When two fresh page loads step the same 2:30 of stage time, Then `behaviours.charges` is > 0 and equal in both and the enemy lists are equal.
- **AC-5 (look):** manual / QA: the wind-up tint pulse and the ground line are visible and readable at 1x zoom in a crowd, the line points where the dash goes, both disappear when the dash starts or the charge is cancelled; no line or tint is left on a released or recycled enemy.
- **AC-6 (balance and cost):** `npm run balance` Knight circle and roam, seeds 1–2 (stats `str,vit,str,dex`): report survival, level at 4:00, contact damage taken by charging enemies (if cheap to add) against the slice 15d numbers; no target, the owner judges (Knight balance is phase 45). `npm run bench` run once, p95 ≤ 12 ms (logged in perf.md; the standard scenario uses the MVP brute, so a culvert brute charge is not in it; 44b adds the event scenario).

## Test plan

| AC | Unit | E2E | Manual |
|---|---|---|---|
| AC-1 | `enemies/chargeBehaviour.test.ts` (cycle timing, range, lock, cooldown) | `charger.spec` | — |
| AC-2 | `chargeBehaviour.test.ts` (cancel by motion mode) | `charger.spec` (stun in windup, knockback in dash) | — |
| AC-3 | `data/stages.test.ts` or `data/enemies.test.ts` (non-chaser per real stage, boss chase) | `charger.spec` | — |
| AC-4 | `chargeBehaviour.test.ts` (reset) | `charger.spec` (recycle, respawn, two seeded loads) | — |
| AC-5 | — | — | QA |
| AC-6 | — | — | balance + bench, logged |

`state()` additions: `behaviours: { charges: number; cancels: number; winding: number; dashing: number }` (dashes started and charges cancelled this run, enemies in wind-up and in dash now), `phase` on `state().elite`, and `phase` (`'chase' | 'windup' | 'dash'`) plus `vx` / `vy` on each `enemyList` entry (if `vx`/`vy` are not already there).

## Out of scope

Wave events (44b); ranged spitter, splitter, leaper (their stage phases); enemy projectiles; RO art or sound for the charge (phase 40; a temporary look only); boss behaviours (phase 16); Knight balance changes (phase 45); a charge sound (can be added in 44b if cheap).

## Open questions

1. **Culvert's behaviour = charge on the Thief Bug Male.** Proposed because the culvert has no ranged monster in RO and a charge tests the Knight's melee-while-moving loop directly. Alternative: a splitter (a Thief Bug Male that breaks into 2 Thief Bugs on death, like eggs hatching). Charge proposed.
2. **The elite and fused brutes charge too** (they share the def). An 8× HP elite that charges is a real mid-stage threat, which suits an elite. Alternative: the elite only chases. Charge proposed.
3. **Numbers:** range 200 px, wind-up 600 ms, dash 360 px/s × 500 ms (180 px), cooldown 4000 ms, first charge 1500 ms after spawn, contact damage unchanged. First guesses; RO's Thief Bug Male is fast and aggressive, so a lunge fits.

Amendment (owner, 2026-12-08, from the critic): no wind-up closer than 60 px (`minRangePx`); AC-1 adds: a charger between 0 and 60 px stays in `chase`. Plan approved 2026-12-08 with the critic's findings 1–3 and 5–11 applied.

Owner answers (2026-12-08, spec approved as proposed): the culvert behaviour is the charge on the Thief Bug Male; the elite and fused Thief Bug Males charge too; numbers as proposed (200 px, 600 ms, 360 px/s × 500 ms, 4000 ms, 1500 ms, contact damage unchanged).

## Implementation plan

**Order:** data + rules (unit tests) → Enemy state → EnemyMotion (moves velocity code out of EnemySystem) → EnemySystem wiring → ChargeLookSystem + texture → test state → balance probe → bench/balance runs → docs.

1. **`src/data/enemies.ts`**: `export type EnemyBehaviour = 'chase' | 'charge'`; `EnemyDef.behaviour: EnemyBehaviour` (required, so every def states it): `thiefBugMale: 'charge'`, all others (boss included) `'chase'`. `CHARGE_TUNING = { rangePx: 200, minRangePx: 60, windupMs: 600, dashSpeed: 360, dashMs: 500, cooldownMs: 4000, firstDelayMs: 1500 } as const` with a doc comment (design-numbers §2). Fused (`buildFusedTable` spread) and elite (`{ ...ENEMIES[id] }`) defs copy `behaviour` with no change.
2. **`src/data/feel.ts`**: `CHARGE_LOOK = { lineColor: 0xff5a2a, lineAlpha: 0.55, lineWidthPx: 3, pulseColor: 0xff7040, pulsePeriodMs: 200, poolSize: 16 } as const` (temporary look until phase 40). Line length = `dashSpeed × dashMs / 1000` (180 px), computed where drawn.
3. **`src/enemies/rules/chargeBehaviour.ts`** (new, pure, no Phaser, no `data/`):
   - `type ChargePhase = 'chase' | 'windup' | 'dash'`.
   - `class ChargeState { phase: ChargePhase = 'chase'; phaseEndMs = 0; readyAtMs = -1; dirX = 0; dirY = 0; reset(): void }` — `readyAtMs = -1` means "not started": the first step sets it to `nowMs + firstDelayMs` (so spawn and recycle need no clock, they only call `reset()`).
   - `interface ChargeTuning { rangePx; minRangePx; windupMs; dashSpeed; dashMs; cooldownMs; firstDelayMs }` (readonly numbers).
   - `type ChargeEvent = 'none' | 'windup' | 'dash' | 'end' | 'cancel'`.
   - `stepCharge(state, nowMs, dx, dy, tuning): ChargeEvent` where (dx, dy) = player − enemy. Only called in motion mode `chase`. Rules: readyAt init; `chase` + `nowMs ≥ readyAtMs` + `minRangePx² ≤ dx²+dy² ≤ rangePx²` → `windup`, lock dir = normalised (dx, dy), `phaseEndMs = nowMs + windupMs`; `windup` + `nowMs ≥ phaseEndMs` → `dash`, `phaseEndMs += dashMs` (scheduled, not `now`, so frame size doesn't drift it); `dash` + `nowMs ≥ phaseEndMs` → `chase`, `readyAtMs = phaseEndMs + cooldownMs`, event `end`. One transition per call.
   - `cancelCharge(state, nowMs, tuning): ChargeEvent`: in windup or dash → `chase`, `readyAtMs = nowMs + cooldownMs`, returns `cancel`; in chase → `none` (readyAt unchanged; a not-started state stays -1).
   - No allocation.
4. **`src/enemies/Enemy.ts`**: `readonly charge = new ChargeState()` (doc: used only by `behaviour === 'charge'` defs); `charge.reset()` in `spawn`. 
5. **`src/enemies/EnemyMotion.ts`** (new; EnemySystem is already 339 lines): class `EnemyMotion` built by EnemySystem with the player. Moves `setStatusVelocity` out of EnemySystem as `setVelocity(enemy, nowMs)`:
   - mode = `motionMode(statuses, nowMs)`; if `enemy.def.behaviour === 'charge'`: mode ≠ `chase` → `cancelCharge` (count `cancels`) then status velocity as today; mode `chase` → `stepCharge`, count `dash` events in `charges`; then windup → velocity 0, dash → `dir × dashSpeed`, chase → today's chase velocity.
   - Counters: `charges` (dashes started this run). `windingCount()` / `dashingCount()` scan the members (test state only).
   - EnemySystem: `readonly motion: EnemyMotion`; `update` calls `this.motion.setVelocity(enemy, nowMs)`; in the recycle branch add `enemy.charge.reset()` (all enemies; harmless for chasers).
   - A dashing enemy keeps separation with others (Arcade may slow it in a crowd: accepted). Facing: toward the player, except in `dash` it faces `dirX` (critic 9; EnemySystem's flip line reads the phase).
6. **Texture:** reuse the existing flat white launch-trail band texture (`shared/textureKeys.ts`, critic 6); no new texture.
7. **`src/feel/ChargeLookSystem.ts`** (new, render-only): one line image per enemy pool member, indexed by slot like StatusLookSystem (critic 5; no `poolSize` in `CHARGE_LOOK`), origin (0, 0.5), depth just under enemies, hidden, registered as pool `chargeLines`. `update(nowMs)`: for each member, the line is visible only while active and `charge.phase === 'windup'`; for each such member: (a) tint pulse if `flashStartMs < 0` and the enemy has no status tint (`statusTintFor(...) === NO_STATUS_TINT`): `setTint(pulseColor)` during the first half of each `pulsePeriodMs`, else `restoreTint()` (b) its slot's line image: position at the enemy, `rotation = atan2(dirY, dirX)`, `displayWidth = 180`, `displayHeight = lineWidthPx`, tint/alpha, visible. No allocation. When the wind-up ends, StatusLookSystem's every-frame `restoreTint`/status tint takes the tint back on the next frame, and the line is hidden by the next `update`. `hide()` + `destroy()` like the other look systems.
   - GameScene: create after `statusLooks` and before `this.skills.registerPools()` (skills' pools stay last); call `chargeLooks.update(nowMs)` in `onPostUpdate` right after `statusLooks.update`, guarded by `!this.runEnded` (so the pulse overrides the rest tint that frame); `hide()` in `endRun` like passiveLooks; destroy on SHUTDOWN.
8. **Test state** (`debug/testApi/types.ts`, `state/buildState.ts`, `enemies/enemyQueries.ts`): `enemyList[]` gains `phase` (`enemy.charge.phase`; chasers always `'chase'`), `vx`, `vy` (body velocity); `state().elite` gains `phase`; `behaviours: { charges, cancels, winding, dashing }` (zeros before ready). No new hook.
9. **`scripts/balance-probe.mjs`**: add `charges` to the summary.
10. **Tests the test-author writes** (from the Test plan): `tests/unit/enemies/chargeBehaviour.test.ts`, data check in `tests/unit/data/enemies.test.ts` or `stages.test.ts` (every stage but `placeholderField` has a roster enemy with behaviour ≠ `'chase'`; boss `'chase'`), `tests/e2e/charger.spec.ts`.
11. **Docs**: design-numbers §2 (behaviour column/charge numbers) and §29 slice note, code-overview (`enemies/` rows: EnemyMotion, rules/chargeBehaviour, Enemy.charge; feel/ChargeLookSystem), decisions, roadmap progress, perf.md (bench).

**E2E setup hints:** `?test=1&seed=1&class=knight`, `setInvincible(true)`, `setSkills(false)`, `setSpawning(false)`, `setMove` none, `spawn('thiefBugMale', …)` at 300 px; step 17 ms frames and read `enemyList[0].phase/vx/vy`. Lock check: switch `setMove` during the dash and check (vx, vy) unchanged. Elite: `setStage`/step to 2:00 is long; prefer stepping stage time with spawning off only if an elite hook exists, else spawn the elite via the existing path the 15c tests use (test-author: reuse 15c's helper). Fused: reuse 15d's fusedSpawns setup. Recycle: move the player away with `setMove` until the charger is beyond 900 px (as 15d did).

**Risks:** seeded e2e specs that run the culvert past 2:00 with spawning on (brutes appear at 2:00) can move once a charge changes positions: balance.spec (slice 09 AC-3), fusedSpawns AC-2/AC-3, soak, statusLooks AC-6 golden. Specs that spawn or fight a Thief Bug Male or the elite (critic 1): elite.spec (kites the elite), chest.spec and pickupDrops.spec (kill the elite), gemXpScale.spec, stages.spec, and the `wound()` helper in `tests/e2e/helpers/pickups.ts` (spawns a Thief Bug Male on the player and waits ≤ 5 s for HP loss: a charge dashes it 180 px away). The test-author changes `wound()` to not depend on charge timing (a chaser, e.g. `tarou`, or enough step budget) as a helper change with no assertion change, and lists the other specs for the implementer to run first. The implementer records every changed spec with before/after values; changed expectations are intended test changes for owner approval, never silent edits. Hot path: one string compare per enemy per frame plus the step for chargers; no allocation; bench checks.

## Report
**Status:** DONE · **Date:** 2026-12-08

| AC | Test | Result |
|---|---|---|
| AC-1 | `tests/unit/enemies/chargeBehaviour.test.ts` (cycle, range 60–200 incl., lock, cooldown); `tests/e2e/charger.spec.ts` "AC-1: …" (full cycle, no turn, cooldown, 40 px stays chase) | pass |
| AC-2 | `chargeBehaviour.test.ts` (cancel per motion mode); `charger.spec.ts` "AC-2: …" (stun in wind-up, knockback in dash) | pass |
| AC-3 | `tests/unit/data/enemies.test.ts` slice 44 describe; `charger.spec.ts` "AC-3: …" (Tarou/Thief Bug chase, elite and fused charger wind up) | pass |
| AC-4 | `chargeBehaviour.test.ts` (reset, `startChargeClock`); `charger.spec.ts` "AC-4: …" (recycle, respawn after `setStage(1)`, two seeded loads equal) | pass |
| AC-5 | manual / QA | partial pass: lone charger, stun cancel, GameOver and elite pulse seen; crowd readability fixed after QA, not re-viewed |
| AC-6 | balance (4 runs) + bench | done: decisions.md / perf.md 2026-12-08 |

**Done vs plan:** as planned, plus the critic's fixes (per-slot lines, elite phase, `cancels`, dash facing, run-end hide) and the owner's 60 px minimum range. Texture reused (`launchBand`).
**Problems:** critic: `wound()` helper relied on a Thief Bug Male → now a Tarou (no assertion change); charger.spec had 2 test bugs (first dash frame moves 6 px; fused charger stuck in a dense crowd) + 2 lint errors → fixed by test-author; QA MINOR: line hidden under a crowd → depth above enemies, 4 px, alpha 0.7; review nits: first-charge clock started only in chase → `startChargeClock` + unit tests; wind-up facing, stale docs, 5-param `stepCharge` kept (noted).
**Open:** QA not verified: burn tint vs pulse during wind-up, hit flash during wind-up, dash facing visually, run end / stage clear mid-wind-up, the crowd fix by eye. QA saw the debug overlay `chargeLines` count flicker 0/1 (likely stale overlay sample, unconfirmed). Balance: circling Knight dies 3:40 / 3:58 at L8 (phase 45). Soak not run (runs at phase close, 44b). Verify: 1978 unit, 1143 e2e passed.
