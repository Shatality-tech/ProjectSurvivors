# Decisions

One line per decision: `YYYY-MM-DD: decision. Reason.` Read before revisiting a choice; append when making one.

2026-11-29: Pinned Playwright MCP to @playwright/mcp@0.0.86 in `.mcp.json`. Latest on npm at setup time; pinned so the QA agent's browser tooling doesn't change underneath us.
2026-11-29: Added a read-only `critic` agent on Opus for reviewing plans, the Claude setup, specs and product decisions. Owner wanted an independent devil's advocate; Opus because it's used rarely and judgment is the whole job.
2026-11-29: /slice splits models: main session (Opus) does spec, implementation plan, review and docs; new `implementer` agent and `test-author` run on Sonnet. Owner wanted Opus for planning and cheaper Sonnet for development and tests; the plan lives in the spec so the implementer has the context.
2026-11-29: /slice runs `critic` on spec + plan only for slices that add a system, touch >3 files, or on request. A fresh review catches plan mistakes before code is written; skipped on small slices to save an Opus call.
2026-11-29: Each slice ends with a short `## Report` section in its spec file (status, AC results, done vs plan, problems, open items, resume point), also written when a slice stops early. Owner wants reviewable records and a way to resume unfinished work; same file keeps plan and outcome side by side.
2026-11-29: Win/lose: boss spawns at 4:00; killing it before 5:00 wins, death or the timer reaching 5:00 loses. Owner decision; replaces README's "endless" loop.
2026-11-29: Soak test (full 5:00 run) lives in `tests/soak`, runs via `npm run test:soak` at phase ends and in CI, not in `verify`. It may take minutes; keeping `verify` fast stops people skipping it.
2026-11-29: `window.__test` hooks ship in the production bundle behind `?test=1`. Accepted for now (hobby game, cheating doesn't matter); revisit post-MVP.
2026-11-29: Phase 0 split into 0a (tooling, main session plan mode) and 0b (test harness, `/slice`). test-author can't write tests before the runners exist, and config has no meaningful ACs.
2026-11-29: `step(ms)` runs `round(ms / (1000/60))` whole frames; `state()` exposes an integer `frames` and `elapsedMs = round(frames*1000/60)`; seed comes from the URL; tests wait for `__test.ready`. Exact equality on accumulated float time can't pass.
2026-11-29: Perf budget is p95 step time ≤ 12 ms in a fixed benchmark (300 enemies, 200 projectiles, 200 gems), logged in `docs/perf.md` at the end of Phases 2, 5, 6. "60 FPS" is capped by monitor refresh and measured nothing.
2026-11-29: Phases reordered: game over + restart in Phase 2, shared pause in Phase 4, minimal menu in Phase 5, deploy + CI in Phase 1; volume settings dropped from MVP. Game playable end to end early; restart leaks surface early.
2026-11-29: Stop hook runs `verify:fast` on any change outside `docs/` and `*.md` files, not only `src/` and `tests/`. Phase 0 changes mostly config files.
2026-11-29: Phase 0a versions (all pinned exactly): phaser 3.90.0, vite 8.4.0, typescript 6.0.3, vitest 5.1.2, @playwright/test 1.65.1, eslint 10.16.0, typescript-eslint 8.74.0, prettier 3.10.1, simple-git-hooks 2.14.0; Node 22.22.0. Latest at setup time, except TypeScript.
2026-11-29: TypeScript 6.0.3, not 7.0.2 (npm latest). typescript-eslint 8.74 supports only `typescript <6.1.0`; revisit when it supports 7.
2026-11-29: Scaffold written by hand instead of `npm create vite`. The repo wasn't empty and the template's demo files would have been deleted anyway.
2026-11-29: Playwright `retries: 0`. Flaky tests must fail and get fixed, not pass on retry.
2026-11-29: `npm run test` goes through `scripts/run-vitest.mjs`, which starts Vitest from an uppercase drive cwd. On Windows a lowercase `d:\` cwd makes Vitest load its runner twice and fail every suite; setting `root` in the config didn't help.
2026-11-29: `build.chunkSizeWarningLimit` 1400 kB. Phaser alone is ~1.2 MB minified; code-splitting it buys nothing for a single-page game.
2026-11-29: Run clock skips the Game scene's first `update` (same Phaser step as `create`). With `?test=1` the hooks sleep the RAF loop on the first PRE_STEP and drive boot with synthetic `FRAME_MS` steps until `ready`, so the Game creation step (physics included) never sees a wall-clock delta. Sleeping only at `create` left physics nondeterministic (code review).
2026-11-29: Dev server without `?test=1` exposes `__test` but keeps the loop running until the first `step()`, which sleeps it. Sleeping at `ready` would freeze normal dev play.
2026-11-29: Debug overlay shown by default in dev and `?test=1`, not created in production without `?test=1`; backtick toggles it.
2026-11-29: `__test.step(ms)` runs `game.headlessStep` for all frames but the last, which uses `game.step` (renders). Rendering every frame made `step(60000)` take ~6 s on headless SwiftShader; now ~20 ms. Measure step cost from Playwright incl. a following round trip: in-page timers miss async WebGL work.
2026-11-29: Seeded RNG is mulberry32 (`src/util/rng.ts`); URL seed must be a decimal integer in [0, 2^32-1], else 1. Small, fast, deterministic; no dependency.
2026-11-29: Tweens are cosmetic only; no game state or `state()` field may depend on one. Phaser 3.90 tweens run on `Date.now()`, so `step()` can't control them.
2026-11-29: Debug overlay is started from `main.ts` `postBoot`, not from GameScene. Keeps dev/test branches out of game scenes (CLAUDE.md rule 6) and survives Game restarts.
2026-11-29: Player speed 160 px/s and max HP 100 are provisional (`src/data/player.ts`) until Phase D. Phase 1 needs numbers before design-numbers.md exists.
2026-11-29: `vite base: './'` (relative), not `'/ProjectSurvivors/'`. Works on Pages, `vite preview` and any host without knowing the repo name.
2026-11-29: `setMove` / override vectors are clamped to length 1, shorter ones kept. Keeps the door open for analog input.
2026-11-29: Player velocity is set on the Game scene's `PRE_UPDATE` event, not in `update()`. Arcade integrates on `UPDATE` before `scene.update`, so `update()` loses the first frame (AC-2 would read 157.3 px, not 160).
2026-11-29: CI runs `verify` on push to main and on PRs; Pages deploys the `dist/` built inside `verify` (the bundle e2e tested). No `configure-pages` (needs `pages` permission; unused with a relative base). Runs on main are never cancelled. Action majors: checkout@v7, setup-node@v7, upload-pages-artifact@v5, deploy-pages@v5 (latest on 2026-11-29).
2026-11-29: `docs/design-numbers.md` approved (Phase D): player 160 px/s / 100 HP kept, 3 enemies + boss (2000 HP), `xpToNext(L) = 5 + 4(L−1) + (L−1)²`, wave table, spawn ring 600 px, recycle R 900 px, pool caps 150/100/200. First guesses from sanity math; Phase 5b tunes them.
2026-11-29: Boss is a plain chaser in the MVP, no special attacks. Keeps Phase 5 small; revisit in 5b if the fight is dull.
2026-11-29: Level-up slots with no upgrade left offer Heal +30 HP. Overlay always shows 3 choices, so the UI and `pickUpgrade(index)` never deal with fewer.
2026-11-29: Code style rule in CLAUDE.md: readable over compact, descriptive names, doc comments on exports, comments for the non-obvious why. Owner wants code a human can read and maintain. Existing code is not refactored for it now; touched code follows it.
2026-11-29: Added `docs/code-overview.md` (structure, modules, entities, key mechanisms, technologies), updated in the same commit as code that changes them; part of the Definition of Done and /slice step 8. Owner wants a short human-readable map of the code.
2026-11-29: Phase 2 spawner is the first wave row (walker, 1 per 1000 ms of run clock, max 20 alive; due spawns at the cap are dropped) until Phase 5 `waveAt(t)`. Playable enemies now without building the wave system twice.
2026-11-29: `data/enemies.ts` holds all four types (walker, swarmer, brute, boss) from Phase 2; only walker spawns. Numbers were approved in Phase D; the boss will be a separate sprite outside the 150-enemy pool.
2026-11-29: Enemies beyond R are moved onto the spawn ring (same pooled object) instead of release + get. Same outcome as design-numbers §5, no pool churn, `active` count doesn't flicker.
2026-11-29: GameOver is an overlay scene over the paused Game scene; restart (Enter, Space, click) restarts Game via `scene.start`. Death ends a run; it is not the Phase 4 pause mechanism.
2026-11-29: Enemy separation = Arcade group self-collider. `npm run bench` (300 walkers converging on the player, 600 rendered steps, RTX 4070 Ti): p95 0.40 ms none vs 0.80 ms arcade; rule was arcade if ≤ 8 ms. All ACs re-verified under arcade.
2026-11-29: Bench timing is in-page `performance.now()` per `game.step()` in headed Chromium (real GPU), with the debug overlay asleep; GPU work that runs async is not counted. Pool 300 only with `?test=1&bench=1`.
2026-11-29: RNG is not reseeded on restart; runs on one page load continue the stream. Tests stay deterministic because each starts from a fresh page.
2026-11-29: Production loads without a valid `seed` param and without `test=1` get a random seed from `crypto.getRandomValues` in `main.ts` (boot only). `?test=1` without `seed` keeps seed 1. Every player otherwise saw the same spawn pattern.
2026-11-29: `setInvincible` is a state flag checked in `Player.tryDamage`, not a test-mode branch (CLAUDE.md rule 6 bans `if (test)`); the flag is only set by the listed `__test.setInvincible` hook. Code review raised it; dismissed.
