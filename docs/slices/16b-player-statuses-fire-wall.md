# Slice 16b: player statuses (slow, stun, burn, curse) + Fire Wall

Phase 16, second slice ([slice 16 split](16-boss-engine-golden-thief-bug.md)). Source: [bosses.md](../bosses.md) §2 "Player statuses", §3 Fire Wall.

## Goal

Bosses can put statuses on the player: **slow, stun, burn, curse**, each with an icon above the player. The Golden Thief Bug gets its phase 2 **Fire Wall**, a telegraphed wall of fire across the player's path that burns on touch. The four statuses are the engine for later bosses (Eddga, Dark Lord…); in this slice only Fire Wall applies one (burn), the others are reached through a test hook.

## Rules

**Player statuses** (pure rules in `player/rules/`, values in `data/playerStatuses.ts`, times on the run clock, so any pause freezes them):

| Status | Effect | Hook default |
|---|---|---|
| slow | move speed × (1 − s), s in (0, 0.9] | 2000 ms, s 0.4 |
| stun | can't move (velocity 0, input ignored); skills keep firing. Duration capped at **500 ms**. A stun applied **while stunned** is ignored (no extension), and when a stun ends the player is **immune to stun for 1 500 ms** (a stun applied then is ignored), so stuns never chain | 500 ms |
| burn | s damage every 500 ms, first tick 500 ms after applying (6 ticks for 3 000 ms), s in (0, 1000] | 3000 ms, s 4 |
| curse | damage the player deals to enemies × (1 − s), s in (0, 0.9] | 4000 ms, s 0.3 |

- **Reapplying** (slow, burn, curse) follows the enemy rule (slice 14 rule 1): ends at the later end time, the larger strength wins, a burn keeps its tick schedule. A fresh apply after expiry replaces the strength.
- **Burn ticks** go straight to HP: no class DEF, no VIT cut, no buff cut, no hit gate (they neither need nor start the invulnerability window), no hurt shake or hurt sound. `setInvincible(true)` blocks them. A burn tick can kill (normal game over). A burn tick is damage, so it resets Tension Relax's rest timer (like a contact hit).
- **Curse** multiplies every damage the player deals to enemies (skill hits, crits, procs and status ticks), applied in `damageEnemy` before the boss shell and vulnerable factors, at the moment of the hit or tick.
- **Slow** multiplies the final move speed (after AGI, Swiftness and buffs).
- All player statuses clear at restart and at a stage clear.
- **Icons:** one row above the player, in the fixed order slow, stun, burn, curse, only the active ones, centred, 14 px apart, bottom edge 6 px above the sprite top. Temporary generated looks from the element palette: slow a blue (water) down chevron, stun 3 yellow stars (the enemy stun star texture), burn a fire flame, curse a purple (shadow) skull mark. Burn also tints the player fire `main` (the player has no hit flash; the hurt blink, alpha 0.5 in the hit window, works alongside the tint). Render only (pool of 4 images, created once).

**Fire Wall** (GTB, phase 2 only, new boss skill kind `wall`):

- **Placement**, locked at the start of the telegraph: direction *d* = the player's last non-zero movement direction (the direction from the boss to the player if the player has not moved yet in this run; a restart starts a new run). The wall's centre is **120 px** ahead of the player along *d*; the wall is **200 px long and 24 px thick**, perpendicular to *d*.
- **Telegraph 900 ms**: a red `line` telegraph of exactly that rectangle (fairness rule 5). The boss stands still (like the rush). Conditions: phase 2, boss fully on screen. **Act**: the wall appears at once (act 0 ms), **recover 300 ms**, then chase. The wall stays **3 000 ms** on its own; the boss may run other skills meanwhile.
- **Touch**: each frame the player's body circle overlaps the wall rectangle, the player gets burn (3 000 ms, 4 per tick; a reapply only extends it, see the reapply rule). No hit damage, no push. The wall does not hurt or block enemies.
- **Cooldown** 10 000 ms (×0.7 in phase 2 = **7 000 ms**), first use as soon as phase 2 allows (after Power Up). A stun on the boss during the telegraph cancels it (as slice 16). **Priority** becomes: Power Up, Golden Shell, Fire Wall, Summon Brood, Golden Rush.
- Walls clear at the boss's death, the stage clear and restart. Pool of 2 walls (one boss uses at most one at a time).
- **Temporary look:** three orange-red flame pillars along the wall (RO's three pillars), flickering alpha; fire palette. RO art in phase 40.

## Acceptance criteria

- **AC-1 (rules, unit):** pure player status rules: apply / expire / reapply for slow, burn, curse (later end, larger strength); stun capped at 500 ms, ignored while stunned (end unchanged) and during the 1 500 ms immunity after it ends; burn tick schedule (first at +500, 6 ticks for 3 000 ms, schedule kept on reapply); `speedFactor` (slow) and `damageDealtFactor` (curse); `clear()`. `data/playerStatuses.ts` defaults inside their ranges. Fire Wall placement: centre and angle from *d* and the player position, the boss-to-player fallback, and the circle-vs-rectangle touch test (inside, edge, just outside, beyond an end). `data/bosses.ts` validation still passes with `fireWall` (telegraph ≥ 700).
- **AC-2 (slow and stun, e2e):** Given the Knight (neutral stats), skills, spawning off, moving east: When slow 0.4 is applied by the hook, Then over 1 000 ms the player moves 0.6 × the unslowed distance (± 1 px); after 2 000 ms the speed is normal again. When stun 2 000 ms is applied, Then the player stays put for 500 ms (± one frame) and then moves; a second stun applied 1 000 ms after the first ended is ignored, one applied 1 600 ms after works.
- **AC-3 (burn, e2e):** Given the Knight (neutral stats, DEF 0.75, `setSkills([])` so no regen passive), spawning off, When burn 3 000 ms / 4 is applied, Then HP drops by exactly 4 at +500 ms and 24 in total after 3 000 ms (no DEF or VIT cut), the hurt shake never starts, and with `setInvincible(true)` HP does not change.
- **AC-4 (curse, e2e):** Given a Tarou with enough HP, When a Bash hit lands while the player is cursed (0.3), Then the enemy's HP loss is 0.7 × the uncursed Bash loss (HP is fractional, no rounding; ± 1e-6); after the curse ends, Bash deals full damage again.
- **AC-5 (Fire Wall, e2e):** Given stage 1, `setSkills([])`, spawning off, `setBossSkills(['fireWall'])`, the player moved east for 200 ms and then stands still, and **then** GTB spawned by the hook with hp 400 (phase 2) about 300 px from the player: When the skill is chosen, Then `state().boss.skill` is `fireWall` in `telegraph`, a `line` telegraph 200 × 24 centred 120 px east of the player and perpendicular to east is active for 900 ms and the boss does not move; then the telegraph is gone and `state().fireWalls` has one wall with those numbers for 3 000 ms. A player moved into it gets burn (asserted on `state().player.statuses`, not HP, since the boss's contact can also hurt); a player 30 px past its end does not. The next Fire Wall telegraph starts 7 000 ms after the act (act time = `state().boss` act start). Times ± 1 frame (17 ms): a skill is picked on the first frame at or after it is ready. With hp 800 (phase 1) no Fire Wall is ever chosen.
- **AC-6 (looks, regression, balance):** the four icons, the burn tint, the fire wall look: manual / QA. `state()` gains `player.statuses` and `fireWalls`; same seed and hook calls give identical `state()`. Existing slice 16 tests keep passing (the priority change only adds Fire Wall in phase 2; any test that sees it is listed for the owner). `npm run bench` new `goldenThiefBugPhase2` scenario (GTB spawned at 400 HP, so Fire Wall runs; the slice 16 `goldenThiefBug` scenario stays as is for comparison) p95 ≤ 12 ms, logged in perf.md. `npm run balance` Knight circle / roam seeds 1–2 (`str,vit,str,dex`): report vs slice 16; no target (phase 45).

## Test plan

| AC | Unit | E2E | Manual |
|---|---|---|---|
| AC-1 | `tests/unit/player/playerStatuses.test.ts`, `tests/unit/enemies/fireWall.test.ts`, `tests/unit/data/bosses.test.ts` | | |
| AC-2 | | `tests/e2e/playerStatuses.spec.ts` | |
| AC-3 | | `playerStatuses.spec.ts` | |
| AC-4 | | `playerStatuses.spec.ts` | |
| AC-5 | | `goldenThiefBug.spec.ts` (new tests) | |
| AC-6 | | determinism in `playerStatuses.spec.ts` | icons, tint, wall look; bench, balance logged |

New hook: `__test.applyPlayerStatus(id, durationMs?, strength?)` (defaults from the table; throws on an unknown id or a strength out of range).

## Out of scope

Boss skills that apply slow, stun or curse (later bosses: phases 17, 18, 28, 30), break bar (16c), MVP reward (16d), player status resistance or cleanse skills, damage numbers on the player, RO art and sound for Fire Wall (phase 40), the Wizard's own Fire Wall skill (phase 21).

## Open questions

1. **Stun:** movement only, skills keep firing (recommended: the hero's only agency is moving; a 0.5 s full stop already hurts), or skills pause too, as in RO?
2. **Fire Wall placement:** 120 px ahead of the player's last movement direction (recommended: "across the player's path", punishes running straight), or between the boss and the player?
3. **Burn numbers:** 4 per tick for 3 s (24 total, ~15 % of the Knight's 164 HP), refreshed while standing in the wall. OK as a first guess?
4. **New hook** `applyPlayerStatus`: OK?

**Owner answers (2026-12-10):** spec approved with the recommended answers: stun stops movement only (skills keep firing); Fire Wall 120 px ahead of the player's last movement direction; burn 4 per tick for 3 s; new hook `applyPlayerStatus` OK.

## Implementation plan

Read first: `docs/code-rules.md`, this spec, `enemies/rules/bossMachine.ts`, `bossTypes.ts`, `enemies/BossSkillSystem.ts`, `feel/TelegraphSystem.ts`, `feel/BossLooks.ts`, `player/Player.ts`, `player/PlayerController.ts`, `run/CombatSystem.ts` (`damageEnemy`), `run/GameScene.ts` (`update`, `createSystems`, `jumpToStage`, `onPostUpdate`, `endRun`), `run/StageSystem.ts` (`beginClear`, `jumpTo`), `debug/testApi/` (`applyStatus` as the model for the new hook), `data/bosses.ts`.

### Data

- `data/playerStatuses.ts` (new): `PLAYER_STATUSES: Record<PlayerStatusId, PlayerStatusDef>` with the spec table (default duration, default strength, strength range: slow (0, 0.9] 0.4 / 2000; stun no strength (1) / 500; burn (0, 1000] 4 / 3000; curse (0, 0.9] 0.3 / 4000) and `PLAYER_STATUS_TUNING = { stunMaxMs: 500, stunImmunityMs: 1500, burnTickMs: 500 }`. Same numbers go to design-numbers.md (docs step).
- `data/bosses.ts`: new skill `fireWall` (kind `wall`) inserted after `goldenShell`: `telegraphMs 900, recoverMs 300, cooldownMs 10000, firstUseMs 0, minPhase 2, once false, damaging true, walksDuringTelegraph false, aheadPx 120, lengthPx 200, thicknessPx 24, lifetimeMs 3000, burnMs 3000, burnPerTick 4`. Priority becomes powerUp, goldenShell, fireWall, summonBrood, goldenRush.
- `data/feel.ts` `BOSS_LOOK` (or a new `FIRE_WALL_LOOK` next to it): wall pool size 2, pillar size, flicker period, alphas; player status icon spacing 14 px, gap 6 px, icon size 10 px, burn tint `ELEMENT_PALETTE.fire.main`.

### Rules (pure, no Phaser, no `data/`)

- `player/rules/PlayerStatuses.ts` (new): `PlayerStatusId = 'slow' | 'stun' | 'burn' | 'curse'`, `PLAYER_STATUS_IDS` (that fixed order: the icon order), `PlayerStatusDef`, `PlayerStatusTuning`. Class `PlayerStatuses(tuning)` with per-status `endMs` / `strength` in typed arrays (no allocation), plus `stunImmuneUntilMs` and `nextBurnTickMs`:
  - `apply(id, durationMs, strength, nowMs): 'applied' | 'immune'`. Rule: active → end = max(end, now + duration), strength = max; not active → replace. Stun: duration = min(duration, `stunMaxMs`); **a stun while stunned or before `stunImmuneUntilMs` is `'immune'`** (no change); a stun that applies sets `stunImmuneUntilMs = end + stunImmunityMs`. Burn applied while not running starts its schedule (next tick at now + `burnTickMs`); while running keeps it (slice 14 rule). Range checks stay in the hook, not here.
  - `isActive(id, nowMs)` (now < end), `endMs(id)`, `strength(id)`, `isStunned(nowMs)`, `speedFactor(nowMs)` (1 − slow strength, else 1), `damageDealtFactor(nowMs)` (1 − curse strength, else 1), `takeDueBurnTick(nowMs): number` (same contract as `EnemyStatuses.takeDueTick`: tick at exactly the end still fires; caller loops while > 0), `clear()`.
- `enemies/rules/fireWall.ts` (new): `WallPlacement { centerX, centerY, axisX, axisY }` (axis = unit vector along the wall's long side), `placeWall(input: WallPlacementInput, aheadPx, out)` where `WallPlacementInput { playerX, playerY, aimX, aimY, bossX, bossY }` (aim (0, 0) = never moved → d = boss→player unit, (1, 0) when on top of each other); centre = player + d × aheadPx; axis = (−d.y, d.x). `WallRect extends WallPlacement { halfLength, halfThickness }` (preallocated by the caller); `circleTouchesWall(px, py, radius, rect: WallRect): boolean` (project into the wall's frame, clamp, distance² ≤ radius²).
- `enemies/rules/bossTypes.ts`: `BossSkillId` gains `'fireWall'`; new `WallSkill` (kind `'wall'`, the numbers above); `BossSkillDef` union gains it; `BossInput` gains `aimX, aimY` (player's last move unit vector, or 0, 0 if it never moved this run).
- `enemies/rules/bossMachine.ts`: `BossBrain` gains `readonly wall: WallPlacement` (preallocated, reset in `resetBrain`). `beginTelegraph` for kind `wall` calls `placeWall` (player = boss + (dx, dy)) once, so the placement is locked. `startAct` for a wall: act length 0 (like self skills) so the next call moves to recover 300. Nothing else changes (stun cancel, cooldown at act, phase 2 factor all apply as is). The file is already 351 lines: **first** move the shape helpers (`isFullyOnScreen`, `rushHits`, `summonPoint`) into `enemies/rules/bossGeometry.ts` (no re-exports; update imports in src/ and tell me which test imports need a path change: an import path change is not an assertion change).

### Phaser side

- `player/Player.ts`: `readonly statuses = new PlayerStatuses(PLAYER_STATUS_TUNING)`; `movedOnce = false` (set by the controller in `updateAim`; check that a restart builds a new Player, else reset it in `create`); `takeStatusTicks(nowMs): number`: loops `takeDueBurnTick`, each tick `health.damage(tick)` unless `isInvincible()`, sets `lastDamagedMs` (it is damage, so Tension Relax's rest timer resets), no hit gate; returns the HP lost. `clearStatuses()`.
- `player/PlayerController.ts`: `update(nowMs)`. Stunned → velocity 0, aim and facing unchanged. Otherwise speed = `player.speed × player.statuses.speedFactor(nowMs)`. Both call sites in GameScene pass `this.clock.elapsedMs` (PRE_UPDATE sees the pre-advance time, like enemy statuses).
- `run/CombatSystem.ts`: parts gain `damageDealtFactor: (nowMs: number) => number` (GameScene passes `(nowMs) => this.player.statuses.damageDealtFactor(nowMs)`; CombatSystem keeps no player handle for this). `damageEnemy`: `let amount = rawAmount × parts.damageDealtFactor(nowMs) × enemy vulnerable…` (one multiply, no allocation). Curse covers every source that comes through it (hits, procs, reflect, ticks).
- `enemies/FireWallSystem.ts` (new, logic only): 2 preallocated wall records `{ active, endMs, placement, halfLength, halfThickness, burnMs, burnPerTick }`. `place(wall: WallPlacement, skill: WallSkill, nowMs)` copies into the first free record (full → skip, count `skipped`). `update(nowMs)`: boss not active → `releaseAll()`; expire records with `nowMs >= endMs`; for each active record, if `circleTouchesWall(player body centre, player radius, …)` → `player.statuses.apply('burn', burnMs, burnPerTick, nowMs)`. `releaseAll()`, `activeList()` (tests, allocates: `{ x: centerX, y: centerY, angle: atan2(axisY, axisX), length, width, endMs }`), read-only `records` for the looks.
- `enemies/BossSkillSystem.ts`: parts gain `fireWalls: FireWallSystem`; `fillInput` sets `aimX/aimY` from `player.movedOnce ? player.aim : 0`; on `telegraph` for kind `wall` → `showWallLine(brain.wall, skill)`: `telegraphs.showLine(center − axis × length/2, angle = atan2(axis), length, thickness)` (so `state().telegraphs[0]` x, y is the wall's start end; its centre is start + length/2 along the angle); on `act` for kind `wall` → `fireWalls.place(brain.wall, skill, nowMs)`.
- `feel/FireWallLooks.ts` (new, render only): 3 pillar images per wall record (6, pool `fireWalls`), generated flame texture, depth −0.4 (above telegraphs, below enemies), placed at −⅓, 0, +⅓ of the length along the axis, alpha flicker from the run clock (no RNG). `update(nowMs)` on POST_UPDATE (guarded by `!runEnded`), `hide()`.
- `feel/PlayerStatusLooks.ts` (new, render only): 4 icon images (pool `playerStatusIcons`), one texture per status (stun = stun star frame 0), centred row above the player in `PLAYER_STATUS_IDS` order of the active ones, 14 px apart, bottom edge 6 px above the sprite top; burn sets the player tint fire `main`, clears it when burn ends (the player has no hit flash today). `update(nowMs)` on POST_UPDATE, `hide()` (run end). `visibleIds()` for tests is not needed (icons are manual).
- `art/playerStatusTextures.ts` (new) + keys in `shared/textureKeys.ts`: slow chevron (water light), burn flame (fire main/light), curse skull mark (shadow), wall flame pillar (fire); drawn once at boot next to `statusLookTextures` (follow how it is called).
- `run/GameScene.ts`:
  - `createSystems`: `FireWallSystem` (no pool, no RNG) before `BossSkillSystem`; `FireWallLooks` and `PlayerStatusLooks` right after `TelegraphSystem` (so the registry keeps the cast circle and call-out last; `state().pools` gains `fireWalls` and `playerStatusIcons` after `telegraphs`. Checked: no test lists the full pool set, the order test only needs `telegraphs` before `castCircle`, and the statusLooks 456 total is that pool alone, so no expected test change).
  - `update`: right after `pickupEffects.update()` and **before** `checkOutcome()`: `this.player.takeStatusTicks(nowMs)` (a burn death ends the run this frame). After `bossSkills.update`: `this.fireWalls.update(nowMs)` (a wall placed this frame burns this frame), then the `runEnded` check order as is.
  - `onPostUpdate`: `fireWallLooks.update`, `playerStatusLooks.update` (both `!runEnded`); `endRun`: hide both; `jumpToStage`: `fireWalls.releaseAll()`, `player.clearStatuses()`, `fireWallLooks.hide()`, `playerStatusLooks.hide()` (the loop may be asleep, like `bossLooks.hide()` there).
- `run/StageSystem.ts`: parts gain `onFieldCleared: () => void`, called in `beginClear` (GameScene passes `player.clearStatuses()`, `fireWalls.releaseAll()` and hides both looks).
- `debug/testApi`: hook `applyPlayerStatus(id, durationMs?, strength?): 'applied' | 'immune'` (requireReady, requireRunNotEnded; unknown id, non-finite / ≤ 0 duration, strength out of the def's range → Error naming the problem); `state().player.statuses: { id, endMs, strength }[]` (active only, fixed order) and `state().player.stunImmuneUntilMs`; `state().fireWalls` (from `activeList()`), `fireWallsSkipped` inside `bossSummons`-style object is not needed (one boss). Add to CLAUDE.md's hook list (docs step).
- `debug/bench.ts` + `scripts/bench.mjs`: new scenario `goldenThiefBugPhase2` = the `goldenThiefBug` scenario with GTB spawned at hp 400 (phase 2), so Power Up and Fire Wall run; the old scenario is unchanged.

### Order of work

1. Data + rules (`PlayerStatuses`, `fireWall.ts`, boss types / machine / data) to green unit tests.
2. Player, controller, combat curse, burn ticks in `update`.
3. FireWallSystem + BossSkillSystem wiring + StageSystem clear + jump.
4. Looks (textures, FireWallLooks, PlayerStatusLooks).
5. Test API (hook + state), bench scenario; `npm run verify`.

### Hot path

No allocation per frame: typed arrays in `PlayerStatuses`, preallocated wall records and `WallPlacement`, the boss input object reused. Curse is one multiply in `damageEnemy`. Icons and pillars only set position / visibility / alpha.

**Critic (2026-12-10), applied:** AC-4 no rounding (HP is fractional); AC-5 Givens (`setSkills([])`, spawn after the move, burn asserted on statuses, ±1 frame); stun while stunned ignored written into Rules and AC-1; AC-3 `setSkills([])` and burn resets the rest timer; looks hidden on stage jump and clear; `WallRect` object (≤ 4 params), `bossGeometry.ts` split up front, CombatSystem `damageDealtFactor` part; new bench scenario instead of changing the old one; "not moved yet in this run"; hit flash wording; pool-order impact checked (none). Phase 2 tests in `goldenThiefBug.spec.ts` all mask skills, so Fire Wall's insertion should change no existing test.

## Report
**Status:** DONE · **Date:** 2026-12-10

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/player/playerStatuses.test.ts, tests/unit/enemies/fireWall.test.ts, tests/unit/data/playerStatuses.test.ts, tests/unit/data/bosses.test.ts "AC-1: …" | pass |
| AC-2 | tests/e2e/playerStatuses.spec.ts "AC-2: …" (slow, stun, immunity) | pass |
| AC-3 | tests/e2e/playerStatuses.spec.ts "AC-3: …" (burn ticks, no shake, invincible, burn kill) | pass |
| AC-4 | tests/e2e/playerStatuses.spec.ts "AC-4: …" (curse on Bash) | pass |
| AC-5 | tests/e2e/goldenThiefBug.spec.ts "AC-5: Fire Wall (slice 16b)" | pass |
| AC-6 | playerStatuses.spec.ts determinism and pools; icons, wall look: manual (QA); burn tint, flicker: manual, not checked | pass / partly manual |

**Done vs plan:** as planned, plus: the bench resets the boss HP after the first timed frame and throws if phase 2 did not latch; the stun definition has strength range (0, 1], default 1; `FireWallSystem` built right after `EnemySystem` (no pool, no RNG); `TimedBonuses.isPlayerTinted` ignores the burn tint.
**Problems:** critic: 10 findings applied (AC-4 no rounding, AC-5 Givens, stun-while-stunned ignored, `WallRect`, `bossGeometry.ts` split first, looks hidden on jump/clear, new bench scenario). Three test bugs found by the implementer, fixed by test-author (burn reapply tick count 6 → 5, boss off screen at 500 px → 420, `wound(150)` beyond the helper's reach). Two pinned `state().player` objects gained the new keys (decisions.md). Review (high): 7 nits, all fixed (wall input allocation, pillar pool size, bench HP from data, burn tint vs `playerTinted`, pillar palette, frame-order comment, code-overview). The owner's PC lagged during repeated full e2e runs: the implementer was stopped and the test workflow made lighter (decisions.md, 2026-12-10).
**Verify (final, after review fixes):** unit 2139/2139, e2e 1224/1224 (11.9 min on 2 workers).
**Open:** QA MINOR: icons ~10 px are hard to tell apart (consider 12 px or an outline); after a burn death `state().player.statuses` still lists burn until restart (harmless). Not verified: burn tint visibility, flame flicker, exact icon spacing, a wall up during the bench's timed frames. No e2e for the burn tick resetting Tension Relax's rest timer. Balance vs slice 16: roaming seed 1 GTB 218 left (was 336), seed 2 L9 (was L11); Knight balance is phase 45.
