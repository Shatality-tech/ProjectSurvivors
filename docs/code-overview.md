# Code overview

A short guide to how the code is built: what each part does, the main entities, and the decisions that shape it. Read it before working in an area you don't know. **Keep it current:** any change that adds, moves, renames or removes a module, entity or key mechanism updates this file in the same commit. Keep it short and link to other docs for the details.

Last updated: 2026-11-30 (after slice 11: art, Kenney Tiny Dungeon sprites and ground).

## Technologies

| Tech | Role |
|---|---|
| TypeScript (strict, `noUncheckedIndexedAccess`) | All code. The compiler is the first line of feedback. |
| Phaser 3.90.0 (exact pin) | Rendering, input, scenes, Arcade physics (`fixedStep`, 60 fps). Phaser 3, not 4. |
| Vite | Dev server and build. `base: './'` so the build works on any host path. |
| Vitest | Unit tests for `logic/`, `data/`, `util/` (`tests/unit`). |
| Playwright | E2E tests that drive the built game through `window.__test` (`tests/e2e`); the 5:00 soak run (`tests/soak`, `npm run test:soak`, CI on `main`). |
| ESLint + Prettier | Lint bans Phaser imports in `logic/` and all non-seeded random APIs. |
| GitHub Actions + Pages | `.github/workflows/ci.yml` runs `verify`, then the soak on `main`, and deploys `main`. |

## Layers

```
main.ts ─► scenes/ ─► entities/, systems/ ─► logic/ (pure TS) + data/ (constants)
                                 ▲
             debug/ (overlay, test hooks)   util/ (rng, launch params)
```

The core rule: **game rules are plain TypeScript in `logic/` and never import Phaser**, so they can be unit tested without a browser. Phaser code (scenes, entities, systems) stays thin and calls into `logic/`. Content numbers live in `data/` and come from [design-numbers.md](design-numbers.md).

## Modules

| Path | What it is |
|---|---|
| `src/main.ts` | Builds the Phaser game config (960×540, `Scale.FIT`, Arcade physics), reads URL params, seeds the RNG, decides whether Boot opens the Menu (`wantsMenu`: always in production, with `?test=1` only if `&menu=1`), installs test hooks and the debug overlay in dev or `?test=1`. |
| `scenes/BootScene.ts` | Preloads the Kenney Tiny Dungeon sheet (`dungeon`, 16×16 frames) and draws the art textures from it: each frame nearest-neighbour into its own canvas at the drawn size (`player`, `enemy-<id>`, `orbit-blade`) and a 512 px `ground` from a fixed tile table (floor colours swapped to forest green with `GROUND_ART.recolor`), all with the NEAREST filter (set after `refresh()`); records texture → sheet frame in the registry. Generates the rest: the Fireball (`projectile-bolt`, 16 × 12 pixel pattern from `FIREBALL_ART`), a projectile circle for any other projectile weapon, `pulse-ring`, the gem pixel diamond, and the `damage` digit font (a RetroFont over a `damage-digits` canvas texture: digits 0-9, white with black outline, cell width measured from the glyph; the letter spacing that undoes the stroke/gutter padding goes in the registry for `DamageNumber`), then starts Menu or Game (`getStartWithMenu`). |
| `scenes/MenuScene.ts` | Start menu: title, Start button (`data/ui.ts`), hint line; click on the button, Enter or Space starts Game once. Audio unlocks on that first gesture (Phaser's own WebAudio unlock). |
| `scenes/GameScene.ts` | The run: run clock, player, controller, enemies, weapons, gems, progression, pause state, HUD, spawner, background, camera. `pauseRun(reason)` / `resumeRun(reason)` are the only pause path (level-up, Esc, window blur / tab hidden); `grantXp`, `chooseUpgrade`. One `PRE_UPDATE` handler (player velocity, enemy chase/recycle, weapon fire); player–enemy overlap → damage → `endRun` (pauses itself, launches GameOver); projectile–enemy overlap → enemy damage (once per enemy life per bolt) → `damageEnemy`, the one kill path for every weapon (kill + gem drop + `kills++`, boss → win). After physics, `update()` runs Orbit and Pulse via `WeaponSystem.updateAreaWeapons`, then the feel and damage-number updates. `damageEnemy` shows a damage number and flashes the enemy before applying damage; a player hit that lands starts the hurt shake; `pauseRun` and `endRun` stop it. Resets every per-run field in `create()`. |
| `scenes/LevelUpScene.ts` | Overlay over the paused run: "Level N" and 3 cards (new weapon: "Name (new)" + description; weapon level: step text with the weapon's nouns; passive: "Name Lv N" + effect); keys 1/2/3 or click call `GameScene.chooseUpgrade`. Ignores key repeats, one pick per frame. |
| `scenes/PauseScene.ts` | Esc/blur pause overlay; Esc resumes (key repeats ignored). |
| `scenes/Hud.ts` | Plain class owned by GameScene: HP bar + text (top-left), XP bar + "Lv N" (top-centre), timer counting up + kills (top-right), owned weapons and passives (bottom-left). `update(values)` per frame rebuilds a text only when its input changed; `setLoadout` at run start and after each pick (`GameScene.refreshLoadout`, catalog order); `shown` is what `state().hud` returns. |
| `scenes/GameOverScene.ts` | End overlay over the paused run for every outcome: title (Victory / Time's up / Game Over), time (`m:ss`), kills, level; Enter, Space or click restarts Game. |
| `entities/Player.ts` | Arcade sprite with a circular body (offset `size/2 − radius` in the 32 px texture), a move speed (`setMoveSpeed`, Swiftness), a `Health` model, a hit gate (500 ms invulnerability) and `tryDamage`. |
| `entities/Enemy.ts` | Pooled arcade sprite with `hp` and a `lifeId` (new on every spawn); `spawn(def, x, y, hp?)` sets texture, body (offset `size/2 − radius`), position and HP, clears any hit flash (`flashStartMs`, tint) and resets `flipX`; `takeDamage` returns true on death; `release()` disables it. |
| `entities/Projectile.ts` | Pooled arcade sprite (rotated to its velocity at launch; body circle centred in the texture): damage, hits left (pierce), `bossOnly` (set when fired at the boss; passes through regular enemies), start point and range, hit list of enemy life ids; `launch`, `hasHit`, `registerHit` (releases on the last hit), `release`. |
| `entities/DamageNumber.ts` | Pooled body-less BitmapText (font `damage`, depth 5): `startMs`, `startY`, `spawnOrder`; `show`, `release` (`setActive(false).setVisible(false)`). |
| `entities/Gem.ts` | Pooled body-less Image: XP value, spawn order, attracted flag; `drop`, `release` (`setActive(false).setVisible(false)`). |
| `systems/PlayerController.ts` | Reads WASD/arrows (or the test override), asks `logic/movement` for a direction, sets the player's velocity and facing (`logic/facing`). Runs on `PRE_UPDATE`. |
| `systems/EnemySystem.ts` | Owns the preallocated enemy pool (150 regular slots, 300 in bench mode, plus 1 reserved boss slot in the same physics group, so colliders and targeting cover the boss): spawn at a point or on the 600 px ring (regular types never take the boss slot), chase the player, move enemies beyond R (900 px) back onto the ring (regular: full HP; boss: keeps its HP), face the player (at spawn and every frame, `logic/facing`), `kill`, `bossIndex` (the boss slot's index in `members()`, checked at construction). Counts and the `enemies` pool entry cover regular slots only; the boss has its own `boss` pool entry and counters. |
| `systems/WeaponSystem.ts` | Owns the projectile pool (100; 200 in bench mode) and the player's weapons (starts with Bolt; `addWeapon` takes Orbit/Pulse at L1; levels 1–5): level stats plus effective stats after Might/Haste (`setModifiers`). On PRE_UPDATE releases bolts past their range and fires projectile weapons (first bolt at the boss if it is alive and in range, the rest at the k-th nearest regular enemies); `updateAreaWeapons` (from `GameScene.update`) runs Orbit then Pulse, dispatching on `def.kind`. `setLevel`, `ownedLevels`, `hideEffects`; `fireAt` for the bench. |
| `systems/OrbitBlades.ts` | Pool of 3 body-less blade Images (swords rotated to point away from the player): phase advanced by ticked frames, blades evenly spaced around `player.body.center`, hit = blade circle touches enemy circle, gated per blade per enemy slot by a `RehitGate` (`cooldownMs`, 500 ms). |
| `systems/PulseEmitter.ts` | One ring Image: when the cooldown is ready and an enemy centre is within the radius, damages every enemy in range and shows the ring for 250 ms of run clock. |
| `systems/DamageNumberSystem.ts` | Pool of 60 damage numbers (`damageNumbers` pool entry): `show(x, y, amount, isBoss, nowMs)` takes the first free slot, else the oldest (`findOldestActive`); text from a per-value string cache; boss hits tinted yellow; `update(nowMs)` rises and fades them on the run clock and releases them after 600 ms; `newest()`, `lastText` for `state()`. |
| `systems/FeelSystem.ts` | Enemy hit flash (`flashEnemy` sets `flashStartMs` + white `setTintFill`; `update(nowMs)` clears it after 80 ms of run clock; `flashingCount` counts sprites with `tintFill`) and the hurt shake (Phaser camera Shake, 200 ms at 0.006; `stopShake` via `shakeEffect.reset()`). Takes `cameras.main` in `create()` (cameras are rebuilt on restart). |
| `systems/PassiveSystem.ts` | Passive levels (Swiftness, Might, Haste, Magnet); `setLevel` re-applies `logic/passives` modifiers to player speed, weapon damage/cooldowns and gem pickup radius. |
| `systems/GemSystem.ts` | Owns the gem pool (200): `drop` (full pool → XP added to the oldest gem), magnet (gems within the pickup radius, 100 px, more with Magnet, fly to the player at 300 px/s, moved by the frames the run clock ticked), `collect` within 19 px. |
| `systems/ProgressionSystem.ts` | XP and level (`logic/progression`), pending level-ups, the current 3 choices (`pickUpgrades` over the 7-entry `data/upgrades` catalog, optionally narrowed by `setUpgradePool`), applying a pick (new weapon, weapon level, passive level or Heal). |
| `systems/Spawner.ts` | Follows the wave table (`data/waves.ts`): spawn rate and max alive of the row the frame started in, type by weighted mix (rolled only when the row has several types), angle on the ring. Spawns the boss once at 4:00 of run-clock time, even with spawning off. |
| `systems/moveInput.ts`, `systems/invincibility.ts`, `systems/spawnControl.ts`, `systems/weaponControl.ts`, `systems/pickupControl.ts`, `systems/upgradePoolControl.ts` | Module-level flags set by `__test.setMove` / `setInvincible` / `setSpawning` / `setWeapons` (global and per weapon) / `setPickup` / `setUpgradePool`; they survive restarts. |
| `systems/runOptions.ts` | Enemy and projectile pool sizes, separation and start-with-menu for this page load (bench mode overrides the pools). |
| `logic/runClock.ts` | Game time: integer `frames` and `elapsedMs`, advanced by frame deltas. The only source of game time. |
| `logic/movement.ts` | Turns key states or an override vector into a normalised direction (no allocation). |
| `logic/health.ts` | HP model: damage, heal, dead. |
| `logic/hitGate.ts` | Invulnerability window after a hit. |
| `logic/enemyMotion.ts` | Chase velocity, beyond-radius test, point on a ring (no allocation). |
| `logic/runSummary.ts` | `RunSummary` (outcome, time, kills, level) and `formatRunTime`. |
| `logic/hudText.ts` | HUD strings: `formatHp` (rounded up), `hpFraction`, `formatKills`, `formatLoadout`. |
| `logic/waveSchedule.ts`, `logic/spawnAccumulator.ts` | `waveAt(rows, t)`, `pickWeighted(mix, roll)`, `soleType(mix)`; spawn credit at a rate that can change every frame. |
| `logic/runOutcome.ts` | `decideOutcome`: died beats won beats timeUp (5:00). |
| `logic/weaponStats.ts`, `logic/weaponMath.ts` | Weapon stats per level (base + upgrades incl. range/speed steps), card text with per-weapon nouns, damage/cooldown scaling (Might/Haste), `applyDamage`. Types live here so `logic/` never imports `data/`. |
| `logic/passives.ts`, `logic/orbitMath.ts` | `statModifiers` (passive levels → speed, damage, cooldown, pickup multipliers); orbit phase, blade angle/offset, `RehitGate` (typed arrays, no allocation). |
| `logic/feel.ts` | `formatDamage` (rounded, at least 1), `damageNumberOffset` / `damageNumberAlpha` (rise and fade by age), `isEffectActive` (start ≤ now < start + duration). |
| `logic/facing.ts` | `faceFlipX(dx, facesRight, currentFlipX)`: flip toward a target outside a 4 px dead zone (`FACING_DEAD_ZONE_PX`, re-exported by `data/art`); `facingOf` for `state()`. |
| `logic/cooldown.ts` | Weapon cooldown gate in run-clock ms (ready at start, no catch-up burst). |
| `logic/targeting.ts` | Nearest active target in range, optionally excluding indices (k-nearest for multi-bolt shots; no allocation); `findPriorityOrNearestInRange` (a priority index, i.e. the boss, wins when in range); `projectileMayHit` (boss-only bolts skip regular enemies); aim velocity. |
| `logic/xpCurve.ts`, `logic/progression.ts` | `xpToNext(L) = 5 + 4(L−1) + (L−1)²`; level/XP with carry-over and multi-level gains. |
| `logic/pauseState.ts` | Pause reason (`levelUp` / `menu`) and run end: which pause/resume requests are allowed. |
| `logic/upgradePicks.ts` | `pickUpgrades`: seeded distinct choices below max level, Heal fillers. |
| `logic/hitList.ts`, `logic/pooling.ts` | Fixed-size id set (pierce once per enemy); oldest active pool item (full gem pool). |
| `data/player.ts`, `data/enemies.ts`, `data/weapons.ts`, `data/passives.ts`, `data/gems.ts`, `data/upgrades.ts`, `data/world.ts`, `data/waves.ts` | Constants from design-numbers: player (incl. colour, pickup radius), the 4 enemy types, weapons (Bolt, Orbit, Pulse: kind, stats with per-kind meaning, 4 upgrades, colour, radius, card nouns; pierce/count/blade limits), passives (% per level, card effect), gem (radius, colour, speed), upgrade catalog (7 entries, fixed order) + Heal, ring/R/pool sizes/separation, wave table + boss time (4:00) + run length (5:00). `data/ui.ts`: menu button rectangle and HUD colours. `data/feel.ts`: game-feel numbers (flash, damage numbers, shake). `data/art.ts`: sheet path, sprite frame/size/`facesRight` per entity, ground tile table, gem colours. |
| `util/rng.ts` | Seeded RNG (mulberry32). `gameRng()` is the only randomness game code may use. |
| `util/launchParams.ts` | Parses `?test=1&seed=N&bench=1&sep=…`; `wantsMenu` for `menu=1`. |
| `util/stats.ts` | Percentiles for the bench. |
| `debug/testHooks.ts` | `window.__test`: `ready`, `step(ms)`, `setMove`, `setInvincible`, `setSpawning`, `setWeapons(on, id?)`, `setPickup`, `setUpgradePool`, `spawn`, `dropGem`, `grantXp`, `pickUpgrade`, `bench`, `state()` (incl. `enemyTypes`, `boss`, `gameOver.outcome`, `pickupRadius`, `passives`, `orbitBlades`, `enemyList`, `hud`, `audioLocked`, `feel` (`flashing`, `damageNumbers`, `lastDamageText`, `newest`, `shaking`), `art` (`sheetFrames`, `nearest` from the GL filter, `cameraRoundPixels`, `sprites`, `bodies`); `scene` can be `Menu`). Deterministic stepping; before `ready` (menu) it drives synthetic frames in real time. |
| `debug/bench.ts`, `scripts/bench.mjs` | Benchmark: 300 immortal walkers (12 on a 100 px inner ring, the rest in a fixed formation) around the player, ~200 pierce-everything bolts topped up between frames, 200 stationary gems (pickup off; throws if paused), Orbit L5 + Pulse L5; timed rendered steps; reports blades, pulses, Orbit hits and damage numbers (min active; fails below 50). The script runs it in headed Chromium for both separations and fails without area-weapon activity. |
| `scripts/balance-probe.mjs` | `npm run balance -- <policy> <seed> [smart\|first] [inv] [--chunk ms]`: a bot (circle / roam / kite / idle) plays one seeded run on the built `dist/` through `__test` and prints one JSON line (levels over time, level-up gaps, kills, boss HP, uncollected XP). Balance tuning aid, not part of `verify`. |
| `debug/DebugOverlayScene.ts`, `debug/debugStats.ts` | Overlay with FPS, frame count, entity count and pool sizes (backtick toggles). Pools register themselves in `debugStats`. |
| `scripts/` | `check-assets.mjs` (ASSETS.md check), `run-vitest.mjs` (Windows drive-letter workaround), `stop-gate.mjs` (Stop hook). |

## Key mechanisms

- **Frame flow.** Each Phaser step: scene `PRE_UPDATE` (player velocity set here) → Arcade physics integrates → `GameScene.update()` (run clock advances) → render. Velocity is set on `PRE_UPDATE` because physics runs before `update()`.
- **Deterministic testing.** With `?test=1&seed=N` the RAF loop is put to sleep once Game is ready; time only moves through `__test.step(ms)`, which runs whole 1/60 s frames (only the last one renders, for speed). Tests assert on `__test.state()`, never on pixels. Details: [dev-plan.md §3.1](dev-plan.md).
- **Randomness.** Only `gameRng()` from `util/rng.ts`, seeded from the URL (`?test=1` defaults to seed 1; production without `seed` picks a random seed at boot). Same seed → same first run; restarts continue the stream.
- **Pooling.** Enemies are preallocated once per run and never created or destroyed while playing: spawn = take an inactive member + `enableBody`, release = `disableBody(true, true)`. Pools register in `debug/debugStats` (overlay, `state().pools`).
- **Enemies.** Chase in a straight line (velocity set on `PRE_UPDATE`); push apart with the Arcade group self-collider (chosen by benchmark); recycled onto the ring beyond R. Contact damage once per hit window (500 ms), whichever enemy touches first.
- **Weapons and kills.** On `PRE_UPDATE` (after enemies) WeaponSystem releases bolts beyond their range, then fires if the cooldown is ready, an enemy is within range and the pool has room. Bolts fly straight; the projectile–enemy overlap (created after the player–enemy overlap and the enemy self-collider) damages the enemy and spends one pierce; a kill releases the enemy and increments `kills`. Pierce > 1 and multi-bolt shots come with upgrades (Phase 4). Orbit and Pulse act in `GameScene.update()` after physics (hit checks on sprite positions, which are one frame old for player and enemies alike; images drawn from `player.body.center`) and stop once the run ends.
- **Progression.** Kills drop a gem worth the enemy's XP. GameScene.update (after physics and the run-ended check, so a same-frame death wins) moves attracted gems and collects them; XP raises the level at once and queues one level-up per level. Each opens the LevelUp overlay with 3 seeded choices; a pick takes a new weapon at L1, raises a weapon or passive level, or heals 30, then re-rolls or resumes. Passives feed `logic/passives` modifiers into player speed, weapon damage/cooldowns (all weapons, incl. ones taken later) and gem pickup radius.
- **Pause.** One path: `pauseRun(reason)` asks `logic/pauseState`, launches the overlay and pauses the Game scene (run clock, physics and PRE_UPDATE stop; the scene still renders). Scene ops are queued and run before scenes step, so no extra frame runs. Esc and window blur / tab hidden open the Pause overlay; ignored during level-up and after GameOver. Overlay key handlers ignore OS repeats: Phaser re-reads its keyboard queue on every key event until POST_STEP.
- **Run end and restart.** `GameScene.checkOutcome()` asks `logic/runOutcome` after contact damage, after a boss kill and right after the run clock advances: death, boss kill (any boss, also one from a test hook) or the clock reaching 5:00 sets `runEnded`, freezes the run clock, pauses Game and launches GameOver with the outcome. Restart = `scene.start('Game')`, which shuts down and re-creates the same scene instance, so all per-run state is reset in `create()` and every `scene.events` listener is removed on `SHUTDOWN`.
- **Game feel.** Every hit (all weapons, via `damageEnemy`) flashes the enemy white for 80 ms and shows a pooled damage number; both run on the run clock, so they freeze with the pause. The hurt shake is Phaser's camera Shake (frame delta, render only: it offsets the camera matrix with `Math.random()`, never scroll, physics or `gameRng()`); the HUD shakes too. Any pause and the run end stop it, so no overlay sits over a shaken world.
- **Art.** Pixel sprites are pre-scaled textures, not scaled sprites: Arcade's circle `halfWidth` is `floor(sourceWidth × scale / 2)`, so a scaled sprite would lose a pixel of hitbox. The Game camera uses `roundPixels` (render only; floors scroll) and the ground TileSprite snaps to whole pixels, so NEAREST sprites don't shimmer. No game-wide `pixelArt`: text stays smooth. Under `Scale.FIT` the browser softens the canvas at sizes other than 960×540 (accepted).
- **Game time.** Only the run clock (frames × 1/60 s), never `time.now` or the wall clock. Tweens are cosmetic only, since they use `Date.now()`.

## Planned (not built yet)

Audio (slice 12: generated SFX, CC0 music). Numbers in [design-numbers.md](design-numbers.md).

## Where decisions live

One line each, with reasons, in [decisions.md](decisions.md). This file only names the ones that shape the code structure.
