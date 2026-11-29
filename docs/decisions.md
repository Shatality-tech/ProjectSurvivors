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
