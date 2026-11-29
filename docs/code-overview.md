# Code overview

A short guide to how the code is built: what each part does, the main entities, and the decisions that shape it. Read it before working in an area you don't know. **Keep it current:** any change that adds, moves, renames or removes a module, entity or key mechanism updates this file in the same commit. Keep it short and link to other docs for the details.

Last updated: 2026-11-29 (after Phase 2).

## Technologies

| Tech | Role |
|---|---|
| TypeScript (strict, `noUncheckedIndexedAccess`) | All code. The compiler is the first line of feedback. |
| Phaser 3.90.0 (exact pin) | Rendering, input, scenes, Arcade physics (`fixedStep`, 60 fps). Phaser 3, not 4. |
| Vite | Dev server and build. `base: './'` so the build works on any host path. |
| Vitest | Unit tests for `logic/`, `data/`, `util/` (`tests/unit`). |
| Playwright | E2E tests that drive the built game through `window.__test` (`tests/e2e`); soak tests later (`tests/soak`). |
| ESLint + Prettier | Lint bans Phaser imports in `logic/` and all non-seeded random APIs. |
| GitHub Actions + Pages | `.github/workflows/ci.yml` runs `verify` and deploys `main`. |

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
| `src/main.ts` | Builds the Phaser game config (960×540, `Scale.FIT`, Arcade physics), reads URL params, seeds the RNG, installs test hooks and the debug overlay in dev or `?test=1`. |
| `scenes/BootScene.ts` | Generates placeholder textures (player, one circle per enemy type, ground tile) with Graphics, then starts Game. |
| `scenes/GameScene.ts` | The run: run clock, player, controller, enemies, spawner, background, camera. One `PRE_UPDATE` handler (player velocity, enemy chase/recycle); player–enemy overlap → damage → `endRun` (pauses itself, launches GameOver). Resets every per-run field in `create()`. |
| `scenes/GameOverScene.ts` | Overlay over the paused run: time (`m:ss`), kills, level; Enter, Space or click restarts Game. |
| `entities/Player.ts` | Arcade sprite with a circular body, a `Health` model, a hit gate (500 ms invulnerability) and `tryDamage`. |
| `entities/Enemy.ts` | Pooled arcade sprite; `spawn(def, x, y)` sets texture, body and position; `release()` disables it. |
| `systems/PlayerController.ts` | Reads WASD/arrows (or the test override), asks `logic/movement` for a direction, sets the player's velocity. Runs on `PRE_UPDATE`. |
| `systems/EnemySystem.ts` | Owns the preallocated enemy pool (150; 300 in bench mode): spawn at a point or on the 600 px ring, chase the player, move enemies beyond R (900 px) back onto the ring. |
| `systems/Spawner.ts` | Spawns walkers from the run clock (1/s, max 20 alive, `data/waves.ts`). Phase 5 replaces it with the wave schedule. |
| `systems/moveInput.ts`, `systems/invincibility.ts` | Module-level flags set by `__test.setMove` / `__test.setInvincible`. |
| `systems/runOptions.ts` | Enemy pool size and separation for this page load (bench mode overrides them). |
| `logic/runClock.ts` | Game time: integer `frames` and `elapsedMs`, advanced by frame deltas. The only source of game time. |
| `logic/movement.ts` | Turns key states or an override vector into a normalised direction (no allocation). |
| `logic/health.ts` | HP model: damage, heal, dead. |
| `logic/hitGate.ts` | Invulnerability window after a hit. |
| `logic/enemyMotion.ts` | Chase velocity, beyond-radius test, point on a ring (no allocation). |
| `logic/spawnTimer.ts` | Fixed-interval timer: how many spawns are due. |
| `logic/runSummary.ts` | `RunSummary` (time, kills, level) and `formatRunTime`. |
| `data/player.ts`, `data/enemies.ts`, `data/world.ts`, `data/waves.ts` | Constants from design-numbers: player, the 4 enemy types, ring/R/pool sizes/separation, Phase 2 spawn rate. |
| `util/rng.ts` | Seeded RNG (mulberry32). `gameRng()` is the only randomness game code may use. |
| `util/launchParams.ts` | Parses `?test=1&seed=N&bench=1&sep=…`. |
| `util/stats.ts` | Percentiles for the bench. |
| `debug/testHooks.ts` | `window.__test`: `ready`, `step(ms)`, `setMove`, `setInvincible`, `spawn`, `bench`, `state()`. Deterministic stepping. |
| `debug/bench.ts`, `scripts/bench.mjs` | Benchmark: 300 walkers in a fixed formation around the player, timed rendered steps; the script runs it in headed Chromium for both separations. |
| `debug/DebugOverlayScene.ts`, `debug/debugStats.ts` | Overlay with FPS, frame count, entity count and pool sizes (backtick toggles). Pools register themselves in `debugStats`. |
| `scripts/` | `check-assets.mjs` (ASSETS.md check), `run-vitest.mjs` (Windows drive-letter workaround), `stop-gate.mjs` (Stop hook). |

## Key mechanisms

- **Frame flow.** Each Phaser step: scene `PRE_UPDATE` (player velocity set here) → Arcade physics integrates → `GameScene.update()` (run clock advances) → render. Velocity is set on `PRE_UPDATE` because physics runs before `update()`.
- **Deterministic testing.** With `?test=1&seed=N` the RAF loop is put to sleep once Game is ready; time only moves through `__test.step(ms)`, which runs whole 1/60 s frames (only the last one renders, for speed). Tests assert on `__test.state()`, never on pixels. Details: [dev-plan.md §3.1](dev-plan.md).
- **Randomness.** Only `gameRng()` from `util/rng.ts`, seeded from the URL (`?test=1` defaults to seed 1; production without `seed` picks a random seed at boot). Same seed → same first run; restarts continue the stream.
- **Pooling.** Enemies are preallocated once per run and never created or destroyed while playing: spawn = take an inactive member + `enableBody`, release = `disableBody(true, true)`. Pools register in `debug/debugStats` (overlay, `state().pools`).
- **Enemies.** Chase in a straight line (velocity set on `PRE_UPDATE`); push apart with the Arcade group self-collider (chosen by benchmark); recycled onto the ring beyond R. Contact damage once per hit window (500 ms), whichever enemy touches first.
- **Run end and restart.** The fatal hit sets `runEnded`, freezes the run clock, pauses Game and launches GameOver. Restart = `scene.start('Game')`, which shuts down and re-creates the same scene instance, so all per-run state is reset in `create()` and every `scene.events` listener is removed on `SHUTDOWN`.
- **Game time.** Only the run clock (frames × 1/60 s), never `time.now` or the wall clock. Tweens are cosmetic only, since they use `Date.now()`.

## Planned (not built yet)

Weapons, enemy HP and kills (3), XP gems, level-ups and a shared pause (4), waves, boss, win/lose and menu (5). The architecture for these is in [dev-plan.md §3](dev-plan.md); their numbers are in [design-numbers.md](design-numbers.md).

## Where decisions live

One line each, with reasons, in [decisions.md](decisions.md). This file only names the ones that shape the code structure.
