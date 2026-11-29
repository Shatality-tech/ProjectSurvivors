# Code overview

A short guide to how the code is built: what each part does, the main entities, and the decisions that shape it. Read it before working in an area you don't know. **Keep it current:** any change that adds, moves, renames or removes a module, entity or key mechanism updates this file in the same commit. Keep it short and link to other docs for the details.

Last updated: 2026-11-29 (after Phase 1 + Phase D).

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
| `scenes/BootScene.ts` | Generates placeholder textures (player circle, ground tile) with Graphics, then starts Game. |
| `scenes/GameScene.ts` | The run: creates the run clock, player, controller, tiled background and camera follow. Advances the run clock in `update()`. |
| `entities/Player.ts` | Arcade sprite with a circular body, a `Health` model and a speed from `data/player.ts`. |
| `systems/PlayerController.ts` | Reads WASD/arrows (or the test override), asks `logic/movement` for a direction, sets the player's velocity. Runs on `PRE_UPDATE`. |
| `systems/moveInput.ts` | Module-level move override used by `__test.setMove`. |
| `logic/runClock.ts` | Game time: integer `frames` and `elapsedMs`, advanced by frame deltas. The only source of game time. |
| `logic/movement.ts` | Turns key states or an override vector into a normalised direction (no allocation). |
| `logic/health.ts` | HP model: damage, heal, dead. |
| `data/player.ts` | Player constants (speed, max HP, radius). |
| `util/rng.ts` | Seeded RNG (mulberry32). `gameRng()` is the only randomness game code may use. |
| `util/launchParams.ts` | Parses `?test=1&seed=N`. |
| `debug/testHooks.ts` | `window.__test`: `ready`, `step(ms)`, `setMove`, `state()`. Deterministic stepping. |
| `debug/DebugOverlayScene.ts`, `debug/debugStats.ts` | Overlay with FPS, frame count, entity count and pool sizes (backtick toggles). Pools register themselves in `debugStats`. |
| `scripts/` | `check-assets.mjs` (ASSETS.md check), `run-vitest.mjs` (Windows drive-letter workaround), `stop-gate.mjs` (Stop hook). |

## Key mechanisms

- **Frame flow.** Each Phaser step: scene `PRE_UPDATE` (player velocity set here) → Arcade physics integrates → `GameScene.update()` (run clock advances) → render. Velocity is set on `PRE_UPDATE` because physics runs before `update()`.
- **Deterministic testing.** With `?test=1&seed=N` the RAF loop is put to sleep once Game is ready; time only moves through `__test.step(ms)`, which runs whole 1/60 s frames (only the last one renders, for speed). Tests assert on `__test.state()`, never on pixels. Details: [dev-plan.md §3.1](dev-plan.md).
- **Randomness.** Only `gameRng()` from `util/rng.ts`, seeded from the URL. Same seed → same run.
- **Game time.** Only the run clock (frames × 1/60 s), never `time.now` or the wall clock. Tweens are cosmetic only, since they use `Date.now()`.

## Planned (not built yet)

Enemies and spawner with object pools (Phase 2), weapons (3), XP gems, level-ups and a shared pause (4), waves, boss, win/lose and menu (5). The architecture for these is in [dev-plan.md §3](dev-plan.md); their numbers are in [design-numbers.md](design-numbers.md).

## Where decisions live

One line each, with reasons, in [decisions.md](decisions.md). This file only names the ones that shape the code structure.
