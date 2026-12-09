# Slice 44b: wave events (closing ring, crossing swarm)

Phase 44, second and last slice. Source: [roadmap.md](../roadmap.md) phase 44 (owner, 2026-12-03: "wave events (a ring of enemies closing in, a fast swarm crossing the screen) on a per-stage schedule in `data/stages.ts`. All pooled, seeded"), split in [44-charger-behaviour.md](44-charger-behaviour.md).

## Goal

Two scripted wave events break up the steady spawn stream: a **closing ring** (a full circle of enemies around the player that walks in) and a **crossing swarm** (a fast band that runs straight through the player's spot and leaves). Each stage has a schedule in `data/stages.ts`; Prontera Culvert gets four events. Then bench with an event, soak, phase 44 close.

## Rules

- **Schedule:** `StageDef.events`: a list of `{ atMs, kind: 'ring' | 'swarm', role, count, … }` in stage ms, sorted, all before `bossAtMs`. An event fires on the first frame whose after-tick stage time (`stageMs`, as the elite uses) reaches `atMs`. Nothing fires during the `clear` transition. If spawning is off (`setSpawning(false)`) when an event is due, it is **dropped, not queued** (like regular spawns and the elite). `setStage(n)` restarts the new stage's schedule from its first event.
- **Culvert schedule** (first guess, owner may tune; the placeholder stage 2 uses the same table with its own roster):

  | Stage time | Event | Role (culvert enemy) | Count | Layout |
  |---|---|---|---|---|
  | 1:00 | swarm | swarmer (Thief Bug) | 12 | 2 rows × 6 |
  | 1:45 | ring | walker (Tarou) | 20 | circle |
  | 2:45 | swarm | swarmer (Thief Bug) | 20 | 2 rows × 10 |
  | 3:30 | ring | walker (Tarou) | 24 | circle |

- **Closing ring:** `count` enemies placed evenly on a circle of radius **600 px** (the spawn ring, just off screen) around the player, first one at angle 0, step 360°/count. They are ordinary chasers of their type from then on (plain chase closes the ring; no new motion). No RNG.
- **Crossing swarm:** a direction angle `a` drawn once per event on a new RNG stream **`events`** (index 8), so `spawns` is untouched. The band's centre starts 600 px from the player at angle `a`; it moves along `d = −(cos a, sin a)` (through the player's spot at fire time). Members sit in rows perpendicular to `d`, **32 px** apart sideways and between rows, the band centred on that line. Each member **crosses**: velocity `d × 240 px/s` (× its slow multiplier), no steering, whatever the player does. Statuses win as for every enemy (pushed, held, blind wander); when the status ends the member resumes its crossing direction. A crossing member that goes beyond the recycle radius (900 px) **leaves**: released with no kill, no gem, no XP, counted in `left`, never moved back to the ring. Killed crossing members drop gems and count as kills as usual. Crossing members are never fusion targets.
- **Pool:** events use free **regular** slots and ignore the row's `maxAlive` (they are extra pressure on top of the stream): event enemies are marked `fromEvent` and the spawner's cap check counts only non-event enemies, so the stream neither stops nor fuses because an event is alive. If fewer slots are free than `count`, only that many spawn; the rest are counted in `skipped`. Boss and elite slots are never used.
- **Warning:** when an event fires, the stage banner shows **"Surrounded!"** (ring) or **"Swarm!"** (swarm) for **1500 ms** (temporary look; RO art/sound in phase 40).

## Acceptance criteria

- **AC-1 (schedule data):** `STAGES[0].events` is the culvert table above; for every stage, events are sorted by `atMs`, every `atMs` is in (0, `bossAtMs`), every count ≥ 1 and ≤ `WORLD.enemyPoolSize`, and every swarm role's roster enemy is a chaser (`behaviour` 'chase'), on every stage. Unit: data validation and the pure rules `isEventDue(events, nextIndex, stageMs)` (due when `stageMs >= atMs`, like the elite; a cursor, so each event fires once), ring positions and swarm layout (positions, direction from `a`).
- **AC-2 (closing ring):** Given stage 1, invincible, skills off, spawning off, the player still at (x, y), When the ring event with count 20 fires (hook `__test.startWaveEvent(index)`, which fires the current stage's event `index` now and ignores the spawning switch), Then exactly 20 new walkers (Tarou) are active, each 600 ± 1 px from the player, at angles k × 18° ± 0.5° for k = 0..19; after 2000 ms of steps every one of them is closer to the player than 600 − 100 px; `state().waveEvents` shows `fired: 1`, `rings: 1`, `spawned: 20`.
- **AC-3 (crossing swarm):** Given the same setup, When the swarm event with count 12 fires, Then 12 Thief Bugs are active in 2 rows × 6, all with `crossing: true` in `enemyList` and the same velocity `d × 240 ± 1 px/s`; when the player moves sideways (`setMove`) their velocity does not change; a member stunned with `applyStatus` stops and, after the stun, moves again along `d`; after 8000 ms of steps (trailing side members need ≈ 1520 px ≈ 6.35 s to pass 900 px), `waveEvents.crossing` is 0 and `waveEvents.left` is 12 (skills off, no kills), kills and gems unchanged by the leaving. Same seed twice → same direction `a` (determinism).
- **AC-4 (scheduled firing):** Given seed 1, Knight, invincible, skills off, spawning on, When stage time steps past 1:00, Then the swarm fires on frame 3600 (`waveEvents.fired` 1, `waveEvents.lastKind` 'swarm', `lastAtMs === 60000`) and no other event fired. With spawning off over 1:00 it never fires and stays dropped after spawning is turned back on. After stepping past 1:00 (`nextIndex` 1), `setStage(2)` resets `nextIndex` to 0. When fewer regular slots are free than `count` (fill the pool with `spawn` first), only the free slots spawn and `skipped` counts the rest.
- **AC-5 (warning banner):** When an event fires, `state().stageBanner` reads "Surrounded!" / "Swarm!" for 1500 ms, then is hidden. Visual check of both banners, the ring arriving from off screen and the band crossing: manual / QA.
- **AC-6 (cost, regression, phase close):** an event does not take the stream's room: same seed, run A fires the ring (`startWaveEvent(1)`) at stage 0:20 with spawning on, run B does not; at 0:25 the count of non-event enemies (`enemyList[].fromEvent === false`) and `fusions.total` are equal in A and B. `npm run bench` gains an `events` scenario (a ring of 24 and a swarm of 20 fired at the start of the timed part over the standard 300-enemy field, pool permitting): p95 ≤ 12 ms, logged in perf.md. `npm run balance` Knight circle and roam, seeds 1–2 (stats `str,vit,str,dex`): report survival, level at 4:00, kills, `waveEvents` (spawned / skipped / left) against slice 44; no target (Knight balance is phase 45). `npm run test:soak` green.

## Test plan

| AC | Unit | E2E | Manual |
|---|---|---|---|
| AC-1 | `tests/unit/data/stages` (events validation), `tests/unit/enemies/waveEvents.test.ts` (due range, ring points, swarm layout) | | |
| AC-2 | | `tests/e2e/waveEvents.spec.ts` | |
| AC-3 | crossing velocity rule if it is a pure function | `waveEvents.spec.ts` | |
| AC-4 | | `waveEvents.spec.ts` (long step to 1:00, spawning on) | |
| AC-5 | | `waveEvents.spec.ts` (banner text and hide) | QA: banners, ring arrival, band crossing |
| AC-6 | | spawn-sequence check in `waveEvents.spec.ts` | bench, balance, soak runs |

## Out of scope

More event kinds (a boss-led wave, a treasure monster, enemies from all sides in lines); per-event warning sound or arrow (phase 40); ranged spitter, splitter, leaper (their stage phases); tuning the stream to compensate for the events (phase 45); events on stage 2 other than reusing the culvert table (phase 17 gives Payon Forest its own).

## Open questions

1. Event counts and times are a first guess (table above). OK, or do you want fewer / later events while Knight balance is open?
2. Events ignore the alive cap but only use free slots. At 3:30 a roaming Knight often sits at the 150 cap, so the second ring may be mostly `skipped`. Alternative: count events into the cap's free room only up to e.g. +30 extra pool slots reserved for events (pool 150 → 180). Recommendation: keep the pool as is for now and look at `skipped` in the balance runs.
3. Crossing speed 240 px/s (the Knight runs at ~152): the band must be sidestepped, not outrun. OK?

**Approved 2026-12-08** with the recommended answers: counts and times as in the table, pool stays 150 (watch `skipped`), swarm 240 px/s.

## Implementation plan

**Data and rules**

1. `src/shared/rng.ts`: new stream `events: 8` (swarm direction angle).
2. `src/enemies/rules/waveEvents.ts` (new, pure, no Phaser/data):
   - Types: `WaveEventKind = 'ring' | 'swarm'`; `WaveEventDef = RingEventDef | SwarmEventDef`; `RingEventDef { kind: 'ring'; atMs; role: EnemyRole; count }`; `SwarmEventDef { kind: 'swarm'; atMs; role; rows; perRow }`. `eventCount(def)` = count or rows × perRow.
   - `isEventDue(events, nextIndex, stageMs): boolean`: `events[nextIndex]` exists and `stageMs >= atMs`.
   - `ringPoint(centreX, centreY, radius, index, count, out: Vec2): Vec2`: angle `index × 2π / count`, first at angle 0.
   - `swarmMemberPoint(centreX, centreY, angle, layout: SwarmLayout, index, out)`: `layout = { startDistance, spacing, rows, perRow }` (one object built per event, not per member); band front centre `C = centre + startDistance × (cos a, sin a)`, direction `d = −(cos a, sin a)`, side `p = (−sin a, cos a)`; row `r = floor(index / perRow)`, column `c = index % perRow`; point `= C + p × (c − (perRow − 1) / 2) × spacing − d × r × spacing` (later rows trail behind the front).
   - `crossDirection(angle, out)`: `d`.
   Unit tests: `tests/unit/enemies/waveEvents.test.ts`.
3. `src/enemies/rules/fusion.ts`: `FuseCandidate` gains `readonly crossing: boolean`; `pickFuseTarget` skips crossing candidates (unit test added to the fusion tests).
4. `src/data/waveEvents.ts` (new): `WAVE_EVENTS: readonly WaveEventDef[]` (the culvert table) and `WAVE_EVENT_TUNING = { swarmSpacingPx: 32, swarmSpeedPxPerS: 240, bannerMs: 1500, ringBanner: 'Surrounded!', swarmBanner: 'Swarm!' }`.
5. `src/data/stages.ts`: `StageDef.events: readonly WaveEventDef[]`; both stages use `WAVE_EVENTS`. Data validation test (AC-1) next to the existing stage data tests.

**Enemy side**

6. `src/enemies/Enemy.ts`: `fromEvent = false`, `crossing = false`, `crossDirX = 0`, `crossDirY = 0`; reset in `spawn`; `markFromEvent()` sets `fromEvent`; `startCrossing(dirX, dirY)` sets the crossing three. `fromEvent` stays for the life (a recycled ring member stays an event enemy; a fuse keeps it). Release keeps them until the next spawn resets them (an inactive enemy is never read).
7. `src/enemies/EnemyMotion.ts`: at the top of `setVelocity`, before the charge lines: `if (enemy.crossing && mode === 'chase')` set velocity `crossDir × WAVE_EVENT_TUNING.swarmSpeedPxPerS × statuses.speedMultiplier(nowMs)` and return; the charge lines run only for non-crossing enemies (`charges = def.behaviour === 'charge' && !enemy.crossing`). Status modes unchanged, so a stunned or pushed member resumes its direction afterwards. Counter `crossing` not needed here.
8. `src/enemies/EnemySystem.ts`: in `update`, beyond the recycle radius a crossing enemy is released (`this.kill(enemy)`), `crossedOutCount++`, `continue` (no ring angle drawn, so `spawns` is untouched). Facing: a crossing enemy faces `crossDirX`. New public `crossedOutCount = 0` (run total), `crossingCount(): number` (scan, tests only) and `streamAliveCount(): number` (active regular slots with `fromEvent === false`, one scan).
8b. `src/enemies/Spawner.ts`: compute `streamAlive = enemies.streamAliveCount()` once per `update` (only when `due > 0`), compare it (not `activeCount()`) with `row.maxAlive`, and `streamAlive++` after each successful `spawnOnRing`. No allocation.
9. `src/enemies/WaveEventSystem.ts` (new, thin Phaser-side runner, no `Phaser` import needed): constructor `(enemies: EnemySystem, player: Player, banner: StageBanner)`. Fields: `nextIndex`, `fired`, `rings`, `swarms`, `spawned`, `skipped`, `lastKind: WaveEventKind | null`, `lastAtMs = -1`, `bannerHideAtMs = -1`, scratch `Vec2`s, a reusable `SwarmLayout` object (mutated per event, no allocation).
   - `update(stageMs, events, spawningEnabled)`: hides the banner when `bannerHideAtMs >= 0 && stageMs >= bannerHideAtMs`; then `while (isEventDue(events, nextIndex, stageMs))`: if spawning is enabled `fire(events[nextIndex], stageMs)`, then `nextIndex++` (dropped when off).
   - `fire(event: WaveEventDef, roster: StageDef['roster'], stageMs: number): void`: every spawned enemy gets `markFromEvent()`. Ring → for each index `ringPoint` around the player, `enemies.spawnAt(roster id, x, y)`; null → `skipped++`, else `spawned++`. Swarm → `angle = gameRng('events').float(0, 2π)` (exactly one draw per swarm, also when no slot is free), `crossDirection`, for each member `swarmMemberPoint` → `spawnAt` → `enemy.startCrossing(d)`. Then counters, `lastKind`, `lastAtMs = stageMs`, banner text, `bannerHideAtMs = stageMs + bannerMs`.
   - `update(stageMs, def: StageDef, spawningEnabled)` reads `def.events` and passes `def.roster` to `fire`. Radii read `WORLD.spawnRingRadius` (ring and swarm start), so the tuning keeps only spacing, speed and banner values.
   - `resetForStage()`: `nextIndex = 0`, `bannerHideAtMs = -1` (does not hide the banner: the caller shows its own next).
10. `src/run/StageSystem.ts`: `StageSystemParts.waveEvents: WaveEventSystem`. In `update`, after the elite and before enrage, `if (transition !== 'clear') waveEvents.update(stageMs, def, isSpawningEnabled())`. `beginClear`, `loadStage` and `jumpTo` call `waveEvents.resetForStage()` before showing / hiding their banner. Public `fireWaveEvent(index)` for the hook: RangeError if `index` is not an integer in `[0, def.events.length)`; calls `waveEvents.fire(def.events[index], def.roster, stageMs)` (ignores the spawning switch, does not move the cursor). It also throws while a stage banner is up (transition not null, or stage time < `nameBannerMs`), so an event banner never fights the stage banner.
11. `src/run/GameScene.ts`: build `WaveEventSystem` before `StageSystem` and pass it in `parts`; expose it for test state (same pattern as the other systems).

**Test API, bench, probe**

12. `src/debug/testApi/types.ts`, `state/buildState.ts`: `state().waveEvents = { fired, rings, swarms, spawned, skipped, left, crossing, nextIndex, lastKind, lastAtMs }` (`left` = `enemies.crossedOutCount`, `crossing` = `crossingCount()`); fresh-state default all 0 / null / −1. `enemyList[]` gains `crossing: boolean` and `fromEvent: boolean`. `commands.ts` + `install.ts`: `startWaveEvent(index)` (requires ready and run not ended, calls `stages.fireWaveEvent`).
13. `src/debug/bench.ts`: `BenchOptions.events?: boolean`: the formation fills 256 regular enemies instead of 300, then at the start of the timed frames fires stage 1 events 3 (ring 24) and 2 (swarm 20) via `fireWaveEvent` and sets every `fromEvent` enemy's HP to the bench HP (else the bolts kill them in a few frames); fires the swarm again at the middle of the timed part (slots permitting) so crossing and leaving happen inside the window; `BenchResult` gains `eventSpawned` and `eventLeft`. `scripts/bench.mjs`: scenario `{ name: 'events', statuses: false, build: 'wizard', events: true }`; for it the enemy-count check is `eventSpawned >= 44` (and enemies ≥ 256) instead of `=== 300`; add a column `evts`.
14. `scripts/balance-probe.mjs`: summary gains `waveEvents: { spawned, skipped, left }`.

**Order:** rng + rules + data (unit) → Enemy / EnemyMotion / EnemySystem / fusion → WaveEventSystem + StageSystem + GameScene → test API → e2e → bench + probe → bench, balance, soak runs → docs.

**E2E setup hints:** `?test=1&seed=1&class=knight`, `setInvincible(true)`, `setSkills(false)`, `setSpawning(false)`, `setMove` none; `startWaveEvent(1)` (ring 20) and `startWaveEvent(0)` (swarm 12); read `enemyList[].x/y/vx/vy/crossing` and `state().waveEvents`. AC-4: spawning on, step to 60 s in big `step()` chunks (the stepper renders at most every 100 ms). Pool shortage: `spawn('tarou', …)` 145 times (spawning off), then `startWaveEvent(1)` → spawned 5, skipped 15.

**Risks:** every seeded e2e spec that runs past 1:00 with spawning on can drift (event gems move level-up timing and `upgrades` draws), e.g. (balance.spec slice 09 AC-3, fusedSpawns AC-2/3, statusLooks AC-6 golden, elite / chest / pickupDrops if they step past 1:00 with spawning on, soak). The implementer runs these first and records every changed spec with before/after values; including level-up timing and upgrade picks; changed expectations are intended test changes for owner approval, never silent edits. Hot path: one boolean read per enemy in motion and recycle; no allocation per frame; events allocate nothing (pooled enemies, scratch vectors). Banner: an event banner never overlaps a stage banner (events are between 1:00 and 3:30; reset on clear / load / jump).

**Docs step adds:** a wave-events section in `docs/design-numbers.md` (schedule, 600 / 32 / 240 px, 1500 ms), decisions lines for the `events` stream (index 8) and the cap rule (event enemies outside the stream's cap).

**Critic (2026-12-08):** all 10 findings applied: event enemies outside the cap (`fromEvent`, `streamAliveCount`) with a real AC-6; after-tick `stageMs` and exact AC-4; crossing handled before the charge lines + swarm roles must be chasers; bench events keep bench HP and re-fire the swarm mid-window; AC-3 steps 8000 ms; `fire` signature with roster; banner field named, hook throws during a stage banner; meaningful AC-1/AC-4 checks, radii from `WORLD`; design-numbers + decisions; drift list widened.

## Report
**Status:** DONE · **Date:** 2026-12-09

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/data/stages.test.ts "Slice 44b AC-1: StageDef.events" (4), tests/unit/enemies/waveEvents.test.ts "AC-1: …" | pass |
| AC-2 | tests/e2e/waveEvents.spec.ts "AC-2: …" (ring placement and closing, hook index checks) | pass |
| AC-3 | waveEvents.spec.ts "AC-3: …" (band layout and velocity, no steering, stun resume, all leave in 8000 ms, determinism); fusion.test.ts crossing skip | pass |
| AC-4 | waveEvents.spec.ts "AC-4: …" (fires on frame 3600, dropped while spawning off, setStage reset, skipped at a full pool) | pass |
| AC-5 | waveEvents.spec.ts "AC-5: …" (banner text 1500 ms); visuals | pass; QA: banners, ring, band checked |
| AC-6 | waveEvents.spec.ts "AC-6: …" (A/B stream count and fusions); bench, balance, soak | pass; bench events p95 1.20 / 1.50 ms; soak 3 passed |

**Done vs plan:** as planned, plus review fixes: a stream spawn that finds the pool full fuses (rolled role); `fromEvent` enemies are never fusion targets; ring recycles draw from `events`; the bench fires events after the name banner (warm-up ≥ 91 frames) and a second swarm at timed frame 420; the bench calls `waveEvents.fire` directly (the hook refuses during the name banner). Bench check relaxed to ≥ 44 event spawns and ≥ 1 leaving (with arcade separation the crowd slows the first swarm, so the second finds no slot).
**Problems:** critic 10 findings applied before approval (cap semantics, timing, charge order, bench HP, AC-3 window, fire signature, banner, data checks, docs, drift list). Intended test changes (owner-approved): `waves.spec` AC-2 counts stream enemies only at 130 s (120 active with the ring); `balance.spec` slice 09 AC-3 gap limit 45 → 47 s (46.07 s after the review fixes). Review (high): 3 important (full pool drops spawns, bench second swarm never spawned, ring recycle on `spawns`) + 4 nits, all fixed; regression tests "Review: a due spawn with a full pool fuses instead of being lost", "Slice 44b review: skips fromEvent candidates". One `ignitionBreak.spec` timeout under load passed on re-run. Verify: 1998 unit, 1158 e2e passed.
**Open:** QA verdict SHIP, no findings. Not verified: crossing sprite facing (symmetric art), the 3:30 ring in a QA run (seen in balance runs: 76 spawned), Bash/Provoke on swarm members by hand. No direction cue for the swarm (phase 40). Balance (Knight, stats str,vit,str,dex, vs slice 44): circling seed 1 alive 5:00 L9 (was died 3:40 L8), seed 2 died 4:26 L10 (was 3:58 L8); roaming seed 1 alive L8 (was L11 at 5:00), seed 2 alive L10 (was L9), 279 fusions; 0 skipped, 22–27 left per run. Knight balance is phase 45.
