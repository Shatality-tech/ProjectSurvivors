# CLAUDE.md

Guidance for Claude Code in this repository. Keep this file short (under ~100 lines). Put detail in `docs/` or skills, and link to it from here.

## Project

Project Survivors: a small Vampire Survivors-like browser game (auto-attacking hero, enemy waves, XP gems, level-up picks, 5-minute run with a boss). Built by vibe coding with a strict quality process. MVP scope is defined in `docs/dev-plan.md` §2. Don't add features outside it unless the user asks.

**Status:** the MVP shipped (phase 7, GitHub Pages). The RO migration is in progress (phases 8–45, one phase per class and per boss: Ragnarok Online classes picked on the menu whose skills evolve (no job changes, owner 2026-12-01), stages, MVP cards; RO names and owner-picked RO assets allowed; design in `docs/ro-migration.md`, `docs/classes/`, `docs/bosses.md`). Current item: `docs/roadmap.md` "Next". What exists and where: `docs/code-overview.md`. History: git log and `docs/slices/`. Roadmap order (owner, 2026-12-03): every essential system with the Knight first (Knight rework, stats, the world, Knight balance and art), then the other classes, then the finish; phase numbers are IDs. Every class slice ships a visible temporary look per skill. When something marked *planned* in `docs/code-overview.md` starts to exist, update it there (not here).

## Docs (check before planning, deciding, or asking the user)

- **`docs/code-rules.md`: the coding conventions (folder structure, naming, file size, TypeScript, Phaser, comments). Read it before writing or reviewing any code and follow it every time. Human readability of code and folders is a top priority.**
- `docs/refactor-plan.md`: the approved-or-pending readability refactor (steps R1–R10).
- `docs/code-overview.md`: short guide to the code (structure, modules, entities, key mechanisms, technologies). Read it before working in an unfamiliar area.
- `docs/dev-plan.md`: stack decisions and why, MVP scope, architecture, quality system, assets, roadmap phases.
- `docs/claude-setup.md`: agents, skills, hooks, MCP, the `/slice` workflow, best practices, file templates.
- `docs/roadmap.md`: the only list of phases; progress and the next item.
- `docs/ro-migration.md`: the RO migration plan (run structure, stages, bosses, systems, risks, open questions). `docs/classes/`: job rules, skill kinds, statuses and one file per class family. `docs/bosses.md`: stage bosses, their RO skills and the boss engine rules. `docs/genre-research.md`: ideas from other survivors-likes and Midgard Survivors, RO skill translation rules, proposals P1–P8 (adopted 2026-11-30, now in the design docs above); check its RO skill translation rules before each class spec.
- `docs/skill-look.md`: how each RO skill looks and behaves in RO and the variation we keep (owner: remind of RO wherever we can, but gameplay comes first). Class specs take each skill's look/behaviour/variation lines from it.
- `docs/design-numbers.md`: balance numbers specs and `src/data/` take their values from.
- `docs/perf.md`: benchmark and step-cost log.
- `docs/decisions.md`: one line per decision (date, decision, reason). Read it before revisiting a choice, and append when you make one.
- `docs/slices/NN-name.md`: approved slice specs with acceptance criteria (AC-1..n).

If a doc conflicts with this file or with the user's request, ask. Update the relevant doc in the same change that alters a decision.

## Stack

TypeScript (strict, `noUncheckedIndexedAccess`) · Vite · **Phaser 3.90.0, exact version pinned** (arcade physics) · Vitest · Playwright · ESLint + Prettier. Browser only, no backend.

- **Phaser 3, not Phaser 4.** Don't use Phaser 4 APIs or the `@phaserjs/game` create tool. If you're unsure an API exists, check `node_modules/phaser/types/phaser.d.ts` before using it.
- Ask before adding any dependency.

## Commands

```
npm run dev           # dev server on :5173; ?test=1&seed=N sleeps the loop at ready for __test.step() (add &menu=1 to start on the menu, &class=knight to play the Knight, &level=N (2..100; also on the dev server without test=1) to start at level N); backtick toggles the debug overlay
npm run build
npm run verify:fast   # typecheck + lint + unit tests + asset check (Stop hook, pre-commit)
npm run verify        # verify:fast + build + all e2e. Must be green before a slice is done; at most twice per slice (heavy). Low CPU priority, 2 e2e workers (PW_WORKERS=N), 4 Vitest workers (VITEST_WORKERS=N)
npm run verify:related -- <spec files>   # verify:fast + build + only the named e2e specs: use this while iterating and in fix rounds
npm run test:soak     # full 5:00 soak runs + the 2:30 balance check; at the end of each phase from Phase 5, and CI
npm run bench         # perf benchmark in headed Chromium (300 enemies; standard, statuses, knight, knightCrit scenarios; both separations); log result in docs/perf.md
npm run balance -- <circle|roam|kite|idle> <seed> [smart|first] [inv] [--chunk ms] [--class id] [--stats str,vit,...] [--stage n] [--level n]   # bot plays one seeded run on dist/, prints a JSON balance summary (one run at a time: fixed port 4175)
npm run format        # Prettier write (lint runs prettier --check)
npm run gen:sfx       # regenerate public/assets/audio/sfx/*.wav from scripts/gen-sfx.mjs (commit the result; a unit test compares)
npm run test -- <file>          # single unit test file (use this, not bare `npx vitest`: see below)
npx playwright test <file>      # single e2e spec (run `npm run build` first; it serves dist/)
```

On Windows, Vitest fails every suite if started from a lowercase drive cwd (`d:\`). `scripts/run-vitest.mjs` works around it, so run unit tests through `npm run test`.

## Architecture rules

Layout: feature folders (`app/ run/ player/ enemies/ skills/ progression/ feel/ audio/ ui/`), each with a pure `rules/` subfolder, plus `data/` (typed constants), `shared/` and `debug/`. Details and where new files go: `docs/code-rules.md` §2–3.

1. **`rules/` folders never import Phaser (or `data/`).** Game rules (damage, cooldowns, XP curve, upgrade picks, waves) live there and get unit tests. Scenes and sprites stay thin. Game code never imports `debug/`.
2. **Data-driven content.** Skills (kind + tags, `data/skills.ts`; stat modifiers pick skills by tag, never by id), enemies, upgrades and waves are entries in `src/data/`. Adding content should not require rewriting systems.
3. **Pool everything that spawns** (enemies, projectiles, gems, damage numbers). Never create or destroy per spawn or kill. Release with `disableBody(true, true)`, not just `setActive(false)`.
4. **No allocations in `update()` hot paths:** no `new`, closures, spread/map/filter.
5. **Seeded RNG only** (`src/shared/rng.ts`, `gameRng(stream)`: one named stream per kind of roll, new ones take the next fixed index). Never `Math.random()`, `Phaser.Math.RND`/`Between`/`FloatBetween`/`RandomXY` or `Phaser.Utils.Array.Shuffle`/`GetRandom` in game code.
6. **Test hooks** (`window.__test`: `ready`, `step`, `seed`, `spawn` (optional starting `hp`), `grantXp`, `setInvincible`, `setSpawning`, `setSkills` (optionally per skill), `applyStatus`, `applyPlayerStatus`, `setPickup`, `dropPickup` (floor pickup or chest), `setUpgradePool`, `setBossSkills`, `setMove`, `dropGem`, `pickUpgrade`, `rerollUpgrades`, `banishUpgrade`, `spendStat`, `setStats` (stats override, survives restarts), `setStage` (jump to stage n in place), `startWaveEvent` (fire a stage wave event now), `renderedFrames`, `state`) exist only in dev or `?test=1`, never in production behaviour. No `if (test)` branches in game logic. Stepping rules: `docs/dev-plan.md` §3.1.
7. **Game time** comes from the run clock (`run/rules/runClock.ts`) (advanced by fixed frame delta), never `time.now` or wall clock. One pause mechanism for level-up, Esc and tab blur.
8. Measure before optimizing. Performance budget: benchmark p95 step time ≤ 12 ms (dev-plan §4.2).

## Code style

Full rules: `docs/code-rules.md` (it wins over this summary).

- Write code a human can read and maintain. **Prefer readable over compact:** descriptive names (no one-letter names outside tiny loops and math), small functions, no clever one-liners.
- Document it: a short doc comment on every exported function, class and type (what it does, units, edge cases). Comment the *why* of anything non-obvious (Phaser quirks, ordering, determinism, performance). Don't comment what the code already says.

## Testing rules

- Every acceptance criterion gets a test named after its id (`AC-2: ...`), or is marked "manual / QA" in the spec.
- Unit tests (Vitest) for `rules/`, `data/` and `shared/`, in `tests/unit/<feature>/`. E2E tests (Playwright) use `?test=1`, a fixed seed and `__test.step(ms)`. Assert on `__test.state()`, never on pixels, never with real-time waits. Specs import `test`/`expect` from `tests/e2e/helpers/test.ts` (silent music stub; only audio specs use `@playwright/test`); wear the player down with `stepUntilHpAtMost`, not per-frame steps.
- **Never weaken, skip or delete a test to make it pass.** If a test looks wrong, explain why and ask.
- Bug fix = a failing test that reproduces it, then the fix.

## Workflow

- Features go through the `/slice` skill: spec → **user approval** → implementation plan (main session, Opus) → `test-author` agent → `implementer` agent (both Sonnet) → `npm run verify` → `qa-playtester` agent → `/code-review` → update docs → propose a commit.
- Small fixes and tweaks (about 1–3 `src/` files, no new system): the `/quick-fix <task>` skill (plan → test first → fix → `verify` → self-review → docs → propose a commit).
- Use plan mode for changes touching more than ~3 files or adding a system.
- Don't claim something works without evidence (test output, QA report). Say plainly what was not verified.
- Note out-of-scope ideas in `docs/roadmap.md` under "Ideas". Don't implement them.

**Definition of Done:** ACs covered by tests · `verify` green · no BLOCKER/MAJOR QA findings open · review findings handled · docs updated (roadmap, decisions, `code-overview.md` if structure/modules/entities changed, this file if commands/architecture changed, ASSETS.md, perf.md) · one commit per slice. At phase end also `test:soak` (from Phase 5) and `bench` where the roadmap asks.

## Git

Commit only when `verify` passes, and only when the user approves. Never use `--no-verify`, force-push or `reset --hard`.

## Assets

Art, SFX and music must be AI-generated, freely licensed (prefer CC0), or **Ragnarok Online assets the owner picked** (free, non-commercial fan project: `docs/ro-migration.md` §1; no ads or payments, ever). Every file in `public/assets/` gets a row in `ASSETS.md` (file, source URL, author, license, date, modifications; RO files: author "Gravity Co., Ltd.", license "© Gravity, non-commercial fan use"). `npm run check:assets` enforces this. Never add assets of unknown origin. Use sources the user specified. Don't go searching for your own.
