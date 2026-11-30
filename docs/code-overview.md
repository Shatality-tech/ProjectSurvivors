# Code overview

A short guide to how the code is built: what each part does, the main entities, and the decisions that shape it. Read it before working in an area you don't know. **Keep it current:** any change that adds, moves, renames or removes a module, entity or key mechanism updates this file in the same commit. Keep it short and link to other docs for the details.

Last updated: 2026-11-30 (after the readability refactor, docs/refactor-plan.md R1–R10).

## Technologies

| Tech | Role |
|---|---|
| TypeScript (strict, `noUncheckedIndexedAccess`) | All code. The compiler is the first line of feedback. |
| Phaser 3.90.0 (exact pin) | Rendering, input, scenes, Arcade physics (`fixedStep`, 60 fps). Phaser 3, not 4. |
| Vite | Dev server and build. `base: './'` so the build works on any host path. |
| Vitest | Unit tests for every `rules/` folder, `data/` and `shared/` (`tests/unit/<feature>/`, mirroring `src/`). |
| Playwright | E2E tests that drive the built game through `window.__test` (`tests/e2e`); the 5:00 soak run (`tests/soak`, `npm run test:soak`, CI on `main`). |
| ESLint + Prettier | Lint bans Phaser imports in pure folders (`rules/`, `data/`, `shared/`), `data/` imports in rules, `debug/` imports in game code, default exports, and all non-seeded random APIs. |
| GitHub Actions + Pages | `.github/workflows/ci.yml` runs `verify`, then the soak on `main`, and deploys `main`. |

## Layers

Feature-first (full rules in [code-rules.md](code-rules.md)): each top-level folder is one part of the game, and inside it the pure game rules sit in `rules/`.

```
main.ts ─► app/ (URL params, Boot)
             └─► run/GameScene ─► player/ enemies/ weapons/ progression/ feel/ audio/ ui/
                                    each: Phaser classes + rules/ (pure TS)
                                         ▼
                              data/ (content tables)   shared/ (rng, pools, keys, launch options)
debug/ (overlay, bench, test hooks) reads everything; nothing imports it.
```

The core rule: **game rules are plain TypeScript in `rules/` folders and never import Phaser or `data/`**, so they can be unit tested without a browser with any numbers. Phaser code (scenes, sprites, systems) stays thin and calls into `rules/`. Content numbers live in `data/` and come from [design-numbers.md](design-numbers.md).

## Modules

| Path | What it is |
|---|---|
| `src/main.ts` | Builds the Phaser game config (960×540, `Scale.FIT`, Arcade physics), reads URL params, seeds the RNG, decides whether Boot opens the Menu (`wantsMenu`: always in production, with `?test=1` only if `&menu=1`), installs test hooks and the debug overlay in dev or `?test=1`. |
| `app/BootScene.ts` | Preloads the Kenney Tiny Dungeon sheet (`dungeon`, 16×16 frames) and the SFX; calls the `art/` builders (sheet frame → texture map and damage font letter spacing go in the registry); creates the `AudioDirector`, launches `SoundButton`, then starts Begin, Menu or Game. |
| `app/launchParams.ts` | Parses `?test=1&seed=N&bench=1&sep=…`; `wantsMenu` for `menu=1`; `wantsClickToBegin` (not with `test=1`). |
| `run/GameScene.ts` | The run's composition root: run clock, player, controller, systems, colliders, HUD, camera, in a fixed creation order (pool registration and RNG use depend on it). `pauseRun(reason)` / `resumeRun(reason)` are the only pause path (level-up, Esc, window blur / tab hidden); `grantXp`, `chooseUpgrade`. One `PRE_UPDATE` handler (player velocity, enemy chase/recycle, weapon fire). After physics, `update()` advances the clock, checks the outcome, runs Orbit and Pulse, effects, spawner, audio cues, gems/XP, HUD. `checkOutcome` / `endRun` (pauses itself, launches GameOver). Resets every per-run field in `create()`. |
| `run/CombatSystem.ts` | Every hit: player–enemy overlap → contact damage (hurt shake + sound); projectile–enemy overlap → enemy damage (once per enemy life per bolt; boss-only bolts skip regular enemies); `damageEnemy`, the one damage/kill path for every weapon (damage number + flash, kill → `kills++` and gem drop, boss → `bossKilled` and the outcome check). |
| `run/ScrollingGround.ts` | Screen-sized ground TileSprite pinned to the camera; its tile offset follows the camera scroll in whole pixels. |
| `run/runOverrides.ts` | The test switches, read by game code as plain state: set by `__test.setMove` / `setInvincible` / `setSpawning` / `setWeapons` (global and per weapon) / `setPickup` / `setUpgradePool`; they survive restarts. |
| `run/rules/runClock.ts` | Game time: integer `frames` and `elapsedMs`, advanced by frame deltas. The only source of game time. |
| `run/rules/runSummary.ts` | `RunSummary` (outcome, time, kills, level) and `formatRunTime`. |
| `run/rules/runOutcome.ts` | `decideOutcome`: died beats won beats timeUp (5:00). |
| `run/rules/pauseState.ts` | Pause reason (`levelUp` / `menu`) and run end: which pause/resume requests are allowed. |
| `player/Player.ts` | The hero, built from a `CharacterDef` (`player.character`): Arcade sprite with a circular body (offset `art.size/2 − radius`), a move speed (`setMoveSpeed`, Swiftness), a `Health` model, a hit gate (invulnerability window) and `tryDamage`. Gems, passives, the controller (facing) and the starting weapon read the character from here. |
| `player/PlayerController.ts` | Reads WASD/arrows (or the test override), asks `player/rules/movement` for a direction, sets the player's velocity and facing (`player/rules/facing`). Runs on `PRE_UPDATE`. |
| `player/rules/movement.ts` | Turns key states or an override vector into a normalised direction (no allocation). |
| `player/rules/health.ts` | HP model: damage, heal, dead. |
| `player/rules/hitGate.ts` | Invulnerability window after a hit. |
| `player/rules/facing.ts` | `faceFlipX(dx, facesRight, currentFlipX)`: flip toward a target outside a 4 px dead zone (`FACING_DEAD_ZONE_PX`, re-exported by `data/art`); `facingOf` for `state()`. |
| `enemies/Enemy.ts` | Pooled arcade sprite with `hp` and a `lifeId` (new on every spawn); `spawn(def, x, y, hp?)` sets texture, body (offset `size/2 − radius`), position and HP, clears any hit flash (`flashStartMs`, tint) and resets `flipX`; `takeDamage` returns true on death; `release()` disables it. |
| `enemies/EnemySystem.ts` | Owns the preallocated enemy pool (150 regular slots, 300 in bench mode, plus 1 reserved boss slot in the same physics group, so colliders and targeting cover the boss): spawn at a point or on the 600 px ring (regular types never take the boss slot), chase the player, move enemies beyond R (900 px) back onto the ring (regular: full HP; boss: keeps its HP), face the player (at spawn and every frame, `player/rules/facing`), `kill`, `bossIndex` (the boss slot's index in `members()`, checked at construction). Counts and the `enemies` pool entry cover regular slots only; the boss has its own `boss` pool entry and counters. |
| `enemies/Spawner.ts` | Follows the wave table (`data/waves.ts`): spawn rate and max alive of the row the frame started in, type by weighted mix (rolled only when the row has several types), angle on the ring. Spawns the boss once at 4:00 of run-clock time, even with spawning off. |
| `enemies/rules/enemyMotion.ts` | Chase velocity, beyond-radius test, point on a ring (no allocation). |
| `enemies/rules/waveSchedule.ts`, `enemies/rules/spawnAccumulator.ts` | `waveAt(rows, t)`, `pickWeighted(mix, roll)`, `soleType(mix)`; spawn credit at a rate that can change every frame. |
| `weapons/Projectile.ts` | Pooled arcade sprite (rotated to its velocity at launch; body circle centred in the texture): damage, hits left (pierce), `bossOnly` (set when fired at the boss; passes through regular enemies), start point and range, hit list of enemy life ids; `launch`, `hasHit`, `registerHit` (releases on the last hit), `release`. |
| `weapons/WeaponSystem.ts` | All weapons of a run: `loadout`, `bolts`, `orbit`, `pulse` (created in that pool order; starts with Bolt). On PRE_UPDATE releases bolts past their range and lets each enabled projectile weapon fire; `updateAreaWeapons` (from `GameScene.update`) runs Orbit then Pulse, dispatching on `def.kind`. `fireAt` for the bench, `hideEffects`. |
| `weapons/WeaponLoadout.ts` | No Phaser. Owned weapons in the order taken (`addWeapon` takes Orbit/Pulse at L1; levels 1–5): level stats plus effective stats after Might/Haste (`setModifiers`), cooldowns, `setLevel`, `levelOf`, `ownedLevels`, `describe` for `state()`. Checks the Orbit blade count at pick time. Progression and passives get the loadout, not the whole WeaponSystem. |
| `weapons/BoltLauncher.ts` | The projectile pool (100; 200 in bench mode) and firing: first bolt at the boss if it is alive and in range, the rest at the k-th nearest regular enemies; a full pool skips the rest of the shot; `shotCount` for the audio cue. |
| `weapons/OrbitBlades.ts` | Pool of 3 body-less blade Images (swords rotated to point away from the player): phase advanced by ticked frames, blades evenly spaced around `player.body.center`, hit = blade circle touches enemy circle, gated per blade per enemy slot by a `RehitGate` (`cooldownMs`, 500 ms). |
| `weapons/PulseEmitter.ts` | One ring Image: when the cooldown is ready and an enemy centre is within the radius, damages every enemy in range and shows the ring for 250 ms of run clock. |
| `weapons/rules/weaponStats.ts`, `weapons/rules/weaponMath.ts` | Weapon stats per level (base + upgrades incl. range/speed steps), card text with per-weapon nouns, damage/cooldown scaling (Might/Haste), `applyDamage`. Types live here so `rules/` never imports `data/`. |
| `weapons/rules/cooldown.ts` | Weapon cooldown gate in run-clock ms (ready at start, no catch-up burst). |
| `weapons/rules/targeting.ts` | Nearest active target in range, optionally excluding indices (k-nearest for multi-bolt shots; no allocation); `findPriorityOrNearestInRange` (a priority index, i.e. the boss, wins when in range); `projectileMayHit` (boss-only bolts skip regular enemies); aim velocity. |
| `weapons/rules/hitList.ts`, `weapons/rules/orbitMath.ts` | Fixed-size id set (pierce once per enemy); orbit phase, blade angle/offset, `RehitGate` (typed arrays, no allocation). |
| `progression/Gem.ts` | Pooled body-less Image: XP value, spawn order, attracted flag; `drop`, `release` (`setActive(false).setVisible(false)`). |
| `progression/PassiveSystem.ts` | Passive levels (Swiftness, Might, Haste, Magnet); `setLevel` re-applies `progression/rules/passives` modifiers to player speed, weapon damage/cooldowns and gem pickup radius. |
| `progression/GemSystem.ts` | Owns the gem pool (200): `drop` (full pool → XP added to the oldest gem), magnet (gems within the pickup radius, 100 px, more with Magnet, fly to the player at 300 px/s, moved by the frames the run clock ticked), `collect` within 19 px. |
| `progression/ProgressionSystem.ts` | XP and level (`progression/rules/progression`), pending level-ups, the current 3 choices (`pickUpgrades` over the 7-entry `data/upgrades` catalog, optionally narrowed by `setUpgradePool`), applying a pick (new weapon, weapon level, passive level or Heal). |
| `progression/rules/passives.ts` | `statModifiers` (passive levels → speed, damage, cooldown, pickup multipliers). |
| `progression/rules/xpCurve.ts`, `progression/rules/progression.ts` | `xpToNext(L) = 5 + 4(L−1) + (L−1)²`; level/XP with carry-over and multi-level gains. |
| `progression/rules/upgradePicks.ts` | `pickUpgrades`: seeded distinct choices below max level, Heal fillers. |
| `feel/DamageNumber.ts` | Pooled body-less BitmapText (font `damage`, depth 5): `startMs`, `startY`, `spawnOrder`; `show`, `release` (`setActive(false).setVisible(false)`). |
| `feel/DamageNumberSystem.ts` | Pool of 60 damage numbers (`damageNumbers` pool entry): `show(x, y, amount, isBoss, nowMs)` takes the first free slot, else the oldest (`findOldestActive`); text from a per-value string cache; boss hits tinted yellow; `update(nowMs)` rises and fades them on the run clock and releases them after 600 ms; `newest()`, `lastText` for `state()`. |
| `feel/FeelSystem.ts` | Enemy hit flash (`flashEnemy` sets `flashStartMs` + white `setTintFill`; `update(nowMs)` clears it after 80 ms of run clock; `flashingCount` counts sprites with `tintFill`) and the hurt shake (Phaser camera Shake, 200 ms at 0.006; `stopShake` via `shakeEffect.reset()`). Takes `cameras.main` in `create()` (cameras are rebuilt on restart). |
| `feel/rules/feel.ts` | `formatDamage` (rounded, at least 1), `damageNumberOffset` / `damageNumberAlpha` (rise and fade by age), `isEffectActive` (start ≤ now < start + duration). |
| `audio/RunAudioCues.ts` | Plays shoot / pulse / bossSpawn (+ boss music) when the weapon and boss counters grow; once per frame, reads state only. |
| `audio/AudioDirector.ts` | Game-wide audio (created once in Boot; `getAudio()` throws before that, `findAudio()` returns null for debug readers): preallocated SFX voices per key behind an `SfxGate` (run-clock min gap; `played` counts per run, `resetRun`), three looping music tracks loaded in the background on the SoundButton scene's loader, a `MusicMixer` advanced on `game.events` `POST_STEP` (so fades run under `step()` and while Game is paused), master volume/mute from `audio/rules/volumeControl`, `snapshot()` for `state().audio`. GameScene calls it: hit/kill in `damageEnemy`, hurt, levelUp, select, shoot/pulse/bossSpawn from counters polled in `update()`, pickup, battle/boss music, `stopMusic` + win/lose in `endRun`. |
| `audio/rules/sfxGate.ts`, `audio/rules/crossfade.ts`, `audio/rules/musicMixer.ts`, `audio/rules/volumeControl.ts`, `ui/rules/beginInput.ts` | Audio rules: per-key min gap; equal-power gains; mixer (angle per track, gain = sin θ, linear angle rate per fade, so interrupted fades never jump; started/stopped flags); volume steps and M mute; which keys start the Begin screen. |
| `ui/BeginScene.ts` | Production only (`wantsClickToBegin`): "Click to begin"; the first click or key (not M, Escape or bare modifiers: `ui/rules/beginInput`) unlocks audio and opens the Menu. |
| `ui/MenuScene.ts` | Start menu: title, Start button (`data/ui.ts`), hint line (incl. "M: mute"); fades in the menu music; click on the button, Enter or Space plays `select` and starts Game once. |
| `ui/SoundButtonScene.ts` | Always running, last in the scene list (on top for drawing and input): the speaker button bottom-right (click cycles master volume 100/60/30 %/muted; the click never reaches lower scenes) and the M mute key (repeats and replayed events ignored by timestamp). |
| `ui/LevelUpScene.ts` | Overlay over the paused run: "Level N" and 3 cards (new weapon: "Name (new)" + description; weapon level: step text with the weapon's nouns; passive: "Name Lv N" + effect); keys 1/2/3 or click call `GameScene.chooseUpgrade`. Ignores key repeats, one pick per frame. |
| `ui/PauseScene.ts` | Esc/blur pause overlay; Esc resumes (key repeats ignored). |
| `ui/Hud.ts` | Plain class owned by GameScene: HP bar + text (top-left), XP bar + "Lv N" (top-centre), timer counting up + kills (top-right), owned weapons and passives (bottom-left). `update(values)` per frame rebuilds a text only when its input changed; `showLoadout(weaponLevels, passiveLevels)` at run start and after each pick formats the lines in catalog order; `shown` is what `state().hud` returns. |
| `ui/GameOverScene.ts` | End overlay over the paused run for every outcome: title (Victory / Time's up / Game Over), time (`m:ss`), kills, level; Enter, Space or click restarts Game (texts from `ui/rules/endScreenText`). |
| `ui/rules/hudText.ts` | HUD strings: `formatHp` (rounded up), `hpFraction`, `formatKills`, `formatLoadout`. |
| `ui/rules/endScreenText.ts` | End overlay strings: `OUTCOME_TITLES` per outcome, `RESTART_HINT`. |
| `art/sheetTextures.ts` | Sheet art pre-scaled into canvas textures, nearest-neighbour: one per character (`player` for the wizard), `enemy-<id>`, `orbit-blade`, and a 512 px `ground` from a fixed tile table with the floor colours swapped to forest green (`GROUND_ART.recolor`). Returns texture → sheet frame for `state().art`. |
| `art/generatedTextures.ts` | Drawn textures: the Fireball (`projectile-bolt`, 16 × 12 pixel pattern from `FIREBALL_ART`), a circle for any other projectile weapon, `pulse-ring`, the gem pixel diamond. |
| `art/damageFont.ts` | The `damage` digit font: a RetroFont over a `damage-digits` canvas (digits 0-9, white with black outline, cell width measured from the glyph); returns the letter spacing that undoes the padding (Boot stores it in the registry for `DamageNumber`). |
| `art/soundIcons.ts`, `art/canvasTexture.ts` | The 4 speaker icons (`sound-icon-0..3`); canvas texture helpers (create, upload as NEAREST *after* `refresh()`, CSS colour). |
| `data/characters.ts` | Playable characters: `CharacterDef` (id, name, stats, art, starting weapon), `CHARACTERS` (one entry, `wizard`, built from `data/player`, `PLAYER_ART`, `STARTING_WEAPON`), `DEFAULT_CHARACTER`. GameScene builds the Player from it; Boot draws one texture per character (`CHARACTER_TEXTURE_KEYS`, the wizard's is `player`). A new character = an entry here plus its texture key; a select screen comes with the second one. |
| `data/player.ts`, `data/enemies.ts`, `data/weapons.ts`, `data/passives.ts`, `data/gems.ts`, `data/upgrades.ts`, `data/world.ts`, `data/waves.ts` | Constants from design-numbers: player (incl. colour, pickup radius), the 4 enemy types, weapons (Bolt, Orbit, Pulse: kind, stats with per-kind meaning, 4 upgrades, colour, radius, card nouns; pierce/count/blade limits), passives (% per level, card effect), gem (radius, colour, speed), upgrade catalog (7 entries, fixed order) + Heal, ring/R/pool sizes/separation, wave table + boss time (4:00) + run length (5:00). `data/ui.ts`: menu button rectangle and HUD colours. `data/feel.ts`: game-feel numbers (flash, damage numbers, shake). `data/art.ts`: sheet path, sprite frame/size/`facesRight` per entity, ground tile table, gem colours. `data/audio.ts`: SFX table (volume, min gap, voices), music tracks, fade times, volume steps, sound button. |
| `shared/vec2.ts` | `Vec2` (px or px/s), used as a caller-owned output parameter so hot paths allocate nothing. |
| `shared/launchOptions.ts` | One `LaunchOptions` object for this page load (enemy and projectile pool sizes, separation, start with menu, "Click to begin"), set in `main.ts` from the URL (bench mode overrides pools and separation); `getLaunchOptions()` everywhere else. |
| `shared/rng.ts` | Seeded RNG (mulberry32). `gameRng()` is the only randomness game code may use. |
| `shared/sceneKeys.ts`, `shared/textureKeys.ts`, `shared/registryKeys.ts` | Every scene key, every generated texture key (per-id records for enemies, projectiles and sound icons, precomputed so spawning builds no string) and the registry keys Boot writes. No key is typed as a string literal anywhere else. |
| `shared/pooling.ts` | `findOldestActive`: oldest active pool item (full gem pool, damage numbers). |
| `shared/poolRegistry.ts` | Pools register themselves here (name, active, total); the overlay and `state().pools` read it. In `shared/` so game code never imports `debug/`. |
| `debug/stats.ts` | Percentiles for the bench. |
| `debug/testApi/` | `window.__test`, split by job: `types.ts` (`TestApi`, `TestState`), `install.ts` (the API object, ready flag, synthetic driving before ready), `stepping.ts` (`SyntheticStepper`: whole fixed frames, only the last rendered), `commands.ts` (argument checks and the documented errors), `state/` (`buildState`, `artState`, `audioState`). Hooks: `ready`, `step(ms)`, `setMove`, `setInvincible`, `setSpawning`, `setWeapons(on, id?)`, `setPickup`, `setUpgradePool`, `spawn`, `dropGem`, `grantXp`, `pickUpgrade`, `bench`, `state()` (incl. `enemyTypes`, `boss`, `gameOver.outcome`, `pickupRadius`, `passives`, `orbitBlades`, `enemyList`, `hud`, `audioLocked`, `feel` (`flashing`, `damageNumbers`, `lastDamageText`, `newest`, `shaking`), `art` (`sheetFrames`, `nearest` from the GL filter, `cameraRoundPixels`, `sprites`, `bodies`), `audio` (`loaded`, `played`, `music`, `contextState`, `volumeLevel`, `volume`, `muted`, `button`; also before `ready`); `scene` can be `Menu` or `Begin`). Deterministic stepping; before `ready` (menu) it drives synthetic frames in real time. |
| `debug/bench.ts`, `scripts/bench.mjs` | Benchmark: 300 immortal walkers (12 on a 100 px inner ring, the rest in a fixed formation) around the player, ~200 pierce-everything bolts topped up between frames, 200 stationary gems (pickup off; throws if paused), Orbit L5 + Pulse L5; timed rendered steps; reports blades, pulses, Orbit hits and damage numbers (min active; fails below 50). The script runs it in headed Chromium for both separations and fails without area-weapon activity. |
| `debug/DebugOverlayScene.ts` | Overlay with FPS, frame count, entity count and pool sizes (backtick toggles). |
| `scripts/balance-probe.mjs` | `npm run balance -- <policy> <seed> [smart\|first] [inv] [--chunk ms]`: a bot (circle / roam / kite / idle) plays one seeded run on the built `dist/` through `__test` and prints one JSON line (levels over time, level-up gaps, kills, boss HP, uncollected XP). Balance tuning aid, not part of `verify`. |
| `scripts/` | `gen-sfx.mjs` (`npm run gen:sfx`: synthesises the 11 SFX WAVs, deterministic), `check-assets.mjs` (ASSETS.md check), `run-vitest.mjs` (Windows drive-letter workaround), `stop-gate.mjs` (Stop hook). |

## Key mechanisms

- **Frame flow.** Each Phaser step: scene `PRE_UPDATE` (player velocity set here) → Arcade physics integrates → `GameScene.update()` (run clock advances) → render. Velocity is set on `PRE_UPDATE` because physics runs before `update()`.
- **Deterministic testing.** With `?test=1&seed=N` the RAF loop is put to sleep once Game is ready; time only moves through `__test.step(ms)`, which runs whole 1/60 s frames (only the last one renders, for speed). Tests assert on `__test.state()`, never on pixels. Details: [dev-plan.md §3.1](dev-plan.md).
- **Randomness.** Only `gameRng()` from `shared/rng.ts`, seeded from the URL (`?test=1` defaults to seed 1; production without `seed` picks a random seed at boot). Same seed → same first run; restarts continue the stream.
- **Pooling.** Enemies are preallocated once per run and never created or destroyed while playing: spawn = take an inactive member + `enableBody`, release = `disableBody(true, true)`. Pools register in `shared/poolRegistry` (overlay, `state().pools`).
- **Enemies.** Chase in a straight line (velocity set on `PRE_UPDATE`); push apart with the Arcade group self-collider (chosen by benchmark); recycled onto the ring beyond R. Contact damage once per hit window (500 ms), whichever enemy touches first.
- **Weapons and kills.** On `PRE_UPDATE` (after enemies) WeaponSystem releases bolts beyond their range, then fires if the cooldown is ready, an enemy is within range and the pool has room. Bolts fly straight; the projectile–enemy overlap (created after the player–enemy overlap and the enemy self-collider) damages the enemy and spends one pierce; a kill releases the enemy and increments `kills`. Pierce > 1 and multi-bolt shots come with upgrades (Phase 4). Orbit and Pulse act in `GameScene.update()` after physics (hit checks on sprite positions, which are one frame old for player and enemies alike; images drawn from `player.body.center`) and stop once the run ends.
- **Progression.** Kills drop a gem worth the enemy's XP. GameScene.update (after physics and the run-ended check, so a same-frame death wins) moves attracted gems and collects them; XP raises the level at once and queues one level-up per level. Each opens the LevelUp overlay with 3 seeded choices; a pick takes a new weapon at L1, raises a weapon or passive level, or heals 30, then re-rolls or resumes. Passives feed `progression/rules/passives` modifiers into player speed, weapon damage/cooldowns (all weapons, incl. ones taken later) and gem pickup radius.
- **Pause.** One path: `pauseRun(reason)` asks `run/rules/pauseState`, launches the overlay and pauses the Game scene (run clock, physics and PRE_UPDATE stop; the scene still renders). Scene ops are queued and run before scenes step, so no extra frame runs. Esc and window blur / tab hidden open the Pause overlay; ignored during level-up and after GameOver. Overlay key handlers ignore OS repeats: Phaser re-reads its keyboard queue on every key event until POST_STEP.
- **Run end and restart.** `GameScene.checkOutcome()` asks `run/rules/runOutcome` after contact damage, after a boss kill and right after the run clock advances: death, boss kill (any boss, also one from a test hook) or the clock reaching 5:00 sets `runEnded`, freezes the run clock, pauses Game and launches GameOver with the outcome. Restart = `scene.start('Game')`, which shuts down and re-creates the same scene instance, so all per-run state is reset in `create()` and every `scene.events` listener is removed on `SHUTDOWN`.
- **Game feel.** Every hit (all weapons, via `damageEnemy`) flashes the enemy white for 80 ms and shows a pooled damage number; both run on the run clock, so they freeze with the pause. The hurt shake is Phaser's camera Shake (frame delta, render only: it offsets the camera matrix with `Math.random()`, never scroll, physics or `gameRng()`); the HUD shakes too. Any pause and the run end stop it, so no overlay sits over a shaken world.
- **Art.** Pixel sprites are pre-scaled textures, not scaled sprites: Arcade's circle `halfWidth` is `floor(sourceWidth × scale / 2)`, so a scaled sprite would lose a pixel of hitbox. The Game camera uses `roundPixels` (render only; floors scroll) and the ground TileSprite snaps to whole pixels, so NEAREST sprites don't shimmer. No game-wide `pixelArt`: text stays smooth. Under `Scale.FIT` the browser softens the canvas at sizes other than 960×540 (accepted).
- **Audio.** Never touches game state, the run clock or `gameRng()`. SFX are gated per key on the run clock (skipped, not queued). Music crossfades are equal-power and run on game steps (`POST_STEP`), so they continue through level-up and Esc, freeze with the loop on tab hidden (Phaser `pauseOnBlur` pauses the sounds), and are deterministic under `step()`. Music loads after Boot; a track asked for early starts when it arrives. E2E Chromium runs with autoplay allowed.
- **Game time.** Only the run clock (frames × 1/60 s), never `time.now` or the wall clock. Tweens are cosmetic only, since they use `Date.now()`.

## Planned (not built yet)

Nothing planned in Phase 6 after slice 12; Phase 7 is the ship pass.

## Where decisions live

One line each, with reasons, in [decisions.md](decisions.md). This file only names the ones that shape the code structure.
