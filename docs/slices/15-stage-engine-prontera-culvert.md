# Slice 15: stage engine + Prontera Culvert

Phase 15 ([roadmap](../roadmap.md), World I). Design: [ro-migration.md](../ro-migration.md) §3, §4 (enrage), §5 items 6, 10, 12, 15.

## Split of phase 15

| Slice | Content |
|---|---|
| **15** (this) | Stage engine: `data/stages.ts`, stage clock, a boss per stage at stage time 4:00, enrage at 5:00 (time-up loss removed), the transition, Prontera Culvert roster, a placeholder stage 2, `setStage`, HUD stage name |
| 15b | XP curve and gem values redone (level 10 at ~5:00, fast early level-ups); balance bot reaches level 8 by the stage 1 boss ± 1 min |
| 15c | One elite per stage dropping a chest (free upgrade + pickup); pickups Red Potion, Yggdrasil Berry, Awakening Potion, gem vacuum, Battle Manual |
| 15d | Fused spawns at the max-alive cap; bench, soak, phase close |

## Goal

The run becomes a sequence of stages. Killing a stage's boss clears the stage and loads the next one (new ground, roster, music key); killing the last stage's boss wins. Stage 1 is Prontera Culvert.

## Acceptance criteria

- **AC-1 (stage table and clock).** Given `data/stages.ts` with 2 stages (1 Prontera Culvert: Tarou walker, Thief Bug swarmer, Thief Bug Male brute; 2 placeholder: the MVP walker, swarmer, brute on the green ground, until phase 17 replaces it with Payon Forest), when a run starts, then `state().stage` is `{ index: 1, id: 'pronteraCulvert', name: 'Prontera Culvert', stageMs: 0, enraged: false, transition: null }`, `stageMs` advances with the run clock, and only Tarou / Thief Bug / Thief Bug Male spawn (wave rows keyed by stage time, same rates, caps and mix as today's table).
- **AC-2 (boss per stage).** Given stage 1, when `stageMs` reaches 240000, then the stage boss (the MVP boss stands in) spawns once and the boss music starts; at stage time 299 999 nothing ends.
- **AC-3 (enrage, no time loss).** Given the stage boss alive, when `stageMs` reaches 300000, then `stage.enraged` is true, the boss moves and hits 30 % harder (speed ×1.3, contact damage ×1.3) and regular spawns per second ×1.5; the run does not end (no `timeUp` outcome any more; only death loses). Enrage is per stage and resets on the next stage.
- **AC-4 (transition).** Given stage 1 with regular enemies and gems on the field, when the stage boss dies, then on that frame every regular enemy is released without XP, every active gem's XP is credited to the player (level-ups open as usual), spawning stops, and `stage.transition` is `'clear'`; a "Stage clear" banner shows for 2000 ms, then `stage.index` is 2, `stageMs` is 0, the ground swaps to stage 2's look, the stage music key plays, and the banner shows the new stage name for 1500 ms while spawning restarts with stage 2's roster (`transition` back to `null` once the name banner ends). The run clock never pauses for the transition (it does pause for level-ups as usual). The player takes no contact damage during the 2000 ms clear phase (nothing is on the field to hit).
- **AC-5 (last stage wins).** Given the last stage (2), when its boss dies, then the run ends `won` exactly as the MVP boss kill did (end screen, win sound).
- **AC-6 (setStage hook and HUD).** `__test.setStage(n)` (dev / `?test=1` only, `n` 1..2, RangeError otherwise) restarts the current run at stage `n`, stage time 0, before the first step; the HUD shows the stage name (top, under the timer) and `state().hud.stage` mirrors it.

## Test plan

| AC | Unit | E2E | Manual |
|---|---|---|---|
| 1 | `stageAt` / stage clock rules, stage data validation (ids unique, every roster id exists, wave rows start at 0) | stage 1 state at start; 10 s of spawns are only stage 1 ids | culvert look |
| 2 | boss due rule (once per stage, at 240000 stage ms) | boss spawns at 240000, not one frame earlier | – |
| 3 | enrage rule, enrage multipliers, `decideOutcome` without time-up | at 300000 stage ms `enraged` and boss speed ×1.3; still running at 310000 | – |
| 4 | transition sequence (`clear` → `name` → null, 2000 / 1500 ms, what happens on which tick) | kill the boss with enemies and gems out: enemies 0, XP credited, stage 2 roster spawns after 2000 ms | banner and fade look |
| 5 | – | `setStage(2)`, kill boss → `won` | – |
| 6 | – | `setStage(2)` state; RangeError for 0 and 3; HUD text | HUD placement |

**Intended test changes (need owner approval with this spec):** the time-up rule is gone (owner decision 2026-11-30, ro-migration §8.1), so `outcome.spec.ts` AC-5 time-up tests become "no end at 300000, enraged"; `runOutcome.test.ts` drops time-up cases; tests where a boss kill wins (`boss.spec.ts`, `audio.spec.ts`, `helpers/waves.ts`, `soak/balance.spec.ts`) call `setStage(2)` first so the boss kill still wins; `soak.spec.ts` stops at a fixed run time (5:00) and accepts "still running" there instead of `won | timeUp`. `RunOutcome` keeps `'timeUp'` out of the type; end-screen text tests for time-up are removed with it.

## Out of scope

XP curve and gem values (15b), elites, chests and pickups (15c), fused spawns (15d), Payon Forest numbers, ground art and music (phase 17), the Golden Thief Bug and boss engine (phase 16), new behaviours and wave events (phase 44), per-stage HP growth (balance once stage 2 is real), real art (phase 40).

## Open questions (proposed answers)

1. **Prontera Culvert looks:** no new assets; reuse Kenney Tiny Dungeon frames (rat for Tarou, spider for Thief Bug, a larger tinted spider for Thief Bug Male) and the ground without the green recolour (the pack's own brown-grey floor). Real art in phase 40. OK?
2. **Prontera Culvert numbers:** copy walker / swarmer / brute stats exactly in this slice, so seeded balance doesn't move until 15b. OK?
3. **Stage 2 placeholder:** the MVP enemies and green ground as stage 2 until phase 17, rather than inventing Payon numbers now. OK?
4. **Transition timings:** 2000 ms "Stage clear", then 1500 ms stage name while spawning already runs. Gems credited instantly (not flown in). OK?
5. **Enrage spawn boost:** ×1.5 spawns/s (max alive unchanged). OK?

**Approved 2026-12-04** (spec, intended test changes and proposed answers 1–5 as written).

**Amendment (planning):** AC-6 `setStage(n)` jumps the running run to stage `n` in place (there is no restart hook): every enemy (boss included) and gem is released without XP or kills, `stageMs` 0, boss not spawned, not enraged, `transition` null, no banner, ground and music of stage `n`. Allowed while sleeping between steps, also mid-run.

## Implementation plan

### Data (`src/data/`)

- `enemies.ts`: add `tarou`, `thiefBug`, `thiefBugMale` to `EnemyId` and `ENEMIES`, numbers copied from walker / swarmer / brute (size small / small / medium). `walker`, `swarmer`, `brute` stay (stage 2 placeholder).
- `art.ts`: `ENEMY_ART` entries for the three (Kenney Tiny Dungeon `tilemap_packed.png`, 12 columns of 16 px tiles: look at the sheet and pick the rat for Tarou and the spider for Thief Bug at 32 / 24 px, Thief Bug Male the spider at 48 px; no tint, the hit flash owns the tint). Ground: `GROUND_ART.recolor` becomes `GROUND_RECOLORS: Record<GroundId, readonly {from,to}[]>` with `culvert: []` (the pack's own floor) and `field:` today's three swaps; `GroundId = 'culvert' | 'field'`.
- `waves.ts`: keep `WAVES` (rows are stage time now), keep `BOSS_SPAWN_MS` 240000, add `ENRAGE_AT_MS` 300000, remove `RUN_LENGTH_MS`.
- New `stages.ts`: `StageDef { id: StageId; name; ground: GroundId; music: MusicTrack; roster: Readonly<Record<EnemyRole, EnemyId>>; waves: readonly WaveRow[]; bossId: EnemyId; bossAtMs; enrageAtMs }`; `STAGES: readonly StageDef[]` = [`pronteraCulvert` "Prontera Culvert" culvert battle {walker: tarou, swarmer: thiefBug, brute: thiefBugMale} WAVES boss 240000 300000, `placeholderField` "Stage 2" field battle {walker, swarmer, brute} WAVES boss …]; `STAGE_TIMING = { clearBannerMs: 2000, nameBannerMs: 1500, enrageBossFactor: 1.3, enrageSpawnFactor: 1.5 }`.

### Rules (pure, `src/run/rules/stageFlow.ts`, no Phaser, no `data/` import)

- `enemies/rules/waveSchedule.ts`: rename `SpawnableEnemyId` → `EnemyRole` (it is a role key now; same three strings, behaviour unchanged).
- `stageAt<T>(stages: readonly T[], index: number): T` — 1-based; RangeError unless integer in 1..length.
- `StageProgress` (mutable, one object per run): `index`, `startFrame` (run-clock frame the stage started), `bossSpawned`, `enraged`, `transition: null | 'clear' | 'name'`, `transitionStartFrame`. `createStageProgress(index, startFrame)`.
- `stageElapsedMs(progress, frames)` = `Math.round(((frames − startFrame) · 1000) / 60)` (same rounding as `runClock`); `stageFrameStartMs(progress, totalFrames, tickedFrames)` exact (unrounded) for the spawner's row lookup, as Spawner does today.
- `isBossDue(progress, stageMs, bossAtMs)`: not spawned, `transition !== 'clear'`, `stageMs >= bossAtMs`.
- `isEnrageDue(progress, stageMs, enrageAtMs)`: not enraged, `transition === null` or `'name'`, `stageMs >= enrageAtMs` (latches; reset by a new progress).
- `startClear(progress, frames)` → `transition = 'clear'`, `transitionStartFrame = frames`. Error if a transition is running.
- `advanceTransition(progress, frames, clearFrames, nameFrames): 'none' | 'loadNext' | 'nameDone'` — at `clear` + `clearFrames` returns `loadNext` and resets progress for `index + 1` (`startFrame = frames`, flags false, `transition = 'name'`, `transitionStartFrame = frames`); at `name` + `nameFrames` sets `transition = null` and returns `nameDone`. Durations passed in frames (ms → frames via `Math.round(ms · 60 / 1000)`, computed once).
- `jumpTo(progress, index, frames)` resets for `setStage`.
- `runOutcome.ts`: `RunOutcome = 'won' | 'died'`; `decideOutcome(playerDead, finalBossKilled)` (died wins over won).
- `ui/rules/endScreenText.ts`: drop `timeUp`.

### Phaser layer

- New `src/run/StageSystem.ts` (owns `progress`, the current `StageDef`, the banner): `update(frames, tickedFrames)` once per frame: (1) a pending boss kill on a non-last stage → `clearField()` (`enemies.releaseAll()`, `gems.releaseAll()` returning XP → `grantXp` callback, which may open level-ups), `startClear`, banner "Stage clear"; (2) `advanceTransition`: on `loadNext` → `ground.setGround(stage.ground)`, `audio.playMusic(stage.music)`, banner `stage.name`, `spawner.resetForStage()`; on `nameDone` hide banner; (3) boss due → `enemies.spawnOnRing(stage.bossId)` (ignores the spawning flag, as today), `bossSpawned = true`; (4) enrage due → `enraged = true`, boss `enrageFactor = 1.3` if alive. `onBossKilled()` (from CombatSystem): last stage → sets `finalBossKilled` read by `checkOutcome`; else sets `clearPending` (the clear runs in `update`, never inside a physics callback or a skill loop). `jumpTo(n)` for the hook. Read-only getters for state: `index`, `def`, `stageMs`, `enraged`, `transition`.
- `CombatSystem`: replace `bossKilled = true; checkOutcome()` with a `parts.onBossKilled()` callback (GameScene wires it to `stages.onBossKilled()` then `checkOutcome()`); contact damage × `enemy.enrageFactor`.
- `Enemy`: `enrageFactor = 1` (reset in `spawn`). `EnemySystem`: speed × `enrageFactor` in both motion paths; new `releaseAll()` (every active enemy incl. boss, via `kill`, no XP/kill count).
- `GemSystem.releaseAll(): number` — releases every active gem, returns the XP sum (ignores the pickup switch: the clear credits all).
- `Spawner`: no boss any more; `update(tickedFrames, totalFrames, stages)` reads `stages.def.roster/waves`, the stage frame start, `spawnFactor` (1.5 when enraged) and skips everything while `transition === 'clear'`; role from `pickWeighted`/`soleType` → `roster[role]`. Same RNG draw order as today (one type roll only when the row mixes, one angle roll per spawn), so seeded stage 1 spawn positions match the old ones. `resetForStage()` resets the accumulator.
- `ScrollingGround`: constructor takes a `GroundId`; `setGround(id)` swaps the TileSprite texture. `art/sheetTextures.ts` builds one texture per `GroundId` (`TEXTURE_KEYS.ground` → `GROUND_TEXTURE_KEYS: Record<GroundId, string>` = `ground-culvert`, `ground-field`); `debug/testApi/state/artState.ts` lists both.
- New `src/ui/StageBanner.ts`: one centred Text (scroll factor 0, depth above the HUD, 32 px, outlined like the HUD), `show(text)` / `hide()`, `text` getter for state; created in GameScene after the HUD.
- `Hud`: stage name line under the timer / kills (top-right), set via `setStageName(name)` (on change only); snapshot `stage`.
- `GameScene`: create `StageSystem` in `createSystems` after the Spawner (no pool, no RNG at construction, so the order of everything else is unchanged); `create` starts stage 1 (ground culvert, music `STAGES[0].music`); frame order: clock → outcome → skills → regen → status ticks → **stages** → feel → numbers → spawner → audio → gems → HUD; `checkOutcome` uses `decideOutcome(dead, stages.finalBossKilled)`; remove `RUN_LENGTH_MS`. Keep GameScene from growing: stage logic stays in StageSystem (GameScene is already 556 lines).
- Test API: `commands.setStage(run, n)` (RangeError unless integer 1..`STAGES.length`) → `run.stages.jumpTo(n)`; `install.ts` / `types.ts` entry; `state().stage = { index, id, name, stageMs, enraged, transition }`, `state().stageBanner` (text or null), `state().hud.stage`; `state().boss` gets `speed` multiplier visibility via existing fields if present, else add `enrageFactor`.

### Order of work

1. Rules + data (`stageFlow`, `stages.ts`, enemies, art, waves, outcome) with unit tests green.
2. Enemy/Gem/Spawner/Combat changes, StageSystem, ground textures, banner, HUD, GameScene wiring.
3. Test API (`setStage`, state), intended test changes, e2e.
4. `npm run verify`; seeded stage 1 spawn sequence check: the first 30 s of a seed-1 run spawn at the same positions as before (ids renamed).

### Critic changes (2026-12-04)

1. **Stage-load frame:** `startFrame` on `loadNext` / `jumpTo` is the frame count after the tick; the Spawner skips any frame whose stage frame start would be negative (`stageFrameStartMs` returns −1 → skip; never call `waveAt` with a negative time). Unit test: loadNext frame with tickedFrames 1 and 2.
2. **Enemy roles:** `EnemyDef.role: EnemyRole | 'boss'` (tarou/walker → walker, …). `enemyQueries` `enemyTypes` counts by **role** (keys walker / swarmer / brute / boss stay), so `waves.spec.ts` keeps its assertions.
3. **Clear XP** goes through the gem path: `stats.xpGain.apply(sum)`, pickup sfx, then `grantXp` (StageSystem gets a `creditGemXp(xp)` callback = the same code GameScene uses for collected gems; extract it into one private method).
4. **Boss kill during a transition** (hook-spawned boss): `onBossKilled` is ignored while `transition !== null` (no throw).
5. `StageDef.bossId: 'boss'` until phase 16 (`spawnAt` reserves the boss slot only for `'boss'`).
6. `state().boss.enrageFactor` added. `EnemySystem.spawnAt` for the boss sets `enrageFactor` from a `bossEnrageFactor` value StageSystem keeps current (1, or 1.3 once enraged), so a boss hook-spawned after enrage is enraged too.
7. **Balance bot** (`scripts/balance-probe.mjs`): with no time-up, runs stop at a fixed run time (`MAX_RUN_MS`, default 300000 + 1000) and "still running at the limit" is a normal result; the JSON summary adds `stage` (index reached) and `stageBossKills`. `tests/soak/balance.spec.ts` accordingly.

**Further intended test changes** (same cause as the approved list; owner to confirm with the plan): `harness.spec.ts` time-up case → "no end at 300000"; `audio.spec.ts` time-up "lose" sound → lose on death; `unit/data/waves.test.ts` `RUN_LENGTH_MS` → `ENRAGE_AT_MS`; `art.spec.ts` ground sample → the culvert floor colour (stage 1); `unit/data/art.test.ts` `ENEMY_ART` keys gain the three new ids.

## Report
**Status:** DONE (slice 15 of 15–15d) · **Date:** 2026-12-04

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/run/stageFlow.test.ts, tests/unit/data/stages.test.ts "AC-1: …"; tests/e2e/stages.spec.ts "AC-1: …" | pass |
| AC-2 | stageFlow.test.ts / stages.test.ts "AC-2: …"; stages.spec.ts "AC-2: …" | pass |
| AC-3 | stageFlow.test.ts "AC-3: isEnrageDue / stageSpawnRate"; stages.spec.ts "AC-3: …"; outcome.spec.ts | pass (spawn ×1.5 by unit test only) |
| AC-4 | stageFlow.test.ts "AC-4: …"; stages.spec.ts "AC-4: …" | pass; banner look: QA checked |
| AC-5 | stages.spec.ts "AC-5: …"; boss.spec / audio.spec with setStage(2) | pass |
| AC-6 | stages.spec.ts "AC-6: …"; hud.spec.ts | pass |

Verify: 1862 unit, 1053 e2e green. Soak and bench not run (phase close in 15d).

**Done vs plan:** as planned plus critic changes; StageBanner created in `createSystems` (StageSystem needs it); HUD stage name via `HudValues.stageName`; new enemies get their own placeholder colours (a unit test needs distinct colours).
**Problems:** critic found a negative stage-time crash on the load frame, missing test changes, `enemyTypes`, INT on clear XP, balance probe end → all in the plan before tests. 3 e2e test errors after implementation (boss counted in `enemies.active`; `hud.spec` FRESH_HUD without `stage`; `callOut.spec` stage 1 boss kill expecting a win) → fixed by test-author (same cause as the approved changes). Review nits (bossId type, last-stage kill during name banner, probe end reporting, stale comments, file order, docs) → fixed. The probe's fixed step count hid level-up pauses ("clock stopped at 300483 ms") → loops on run time now.
**Open:** QA MINORs: "Stage clear" banner hidden behind a level-up overlay (its timer pauses with the run); Tarou has low contrast on the maroon floor and the two Thief Bugs differ only in size (temporary looks, art in phase 40); "Stage 2" placeholder name until phase 17. Enrage not seen by QA in play (e2e only). The plan's seeded "same spawn positions" check was not run separately (draw order unchanged, seeded e2e green).
