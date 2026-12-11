# Project Survivors: Development Plan

Plan for building a Vampire Survivors-like game by vibe coding with Claude Code. It covers the tech stack, architecture, the quality system (tests, gates, review, playtesting), assets, and points to the roadmap.

Revised 2026-11-29 twice after critical reviews. What changed and why is listed in [Revision notes](#revision-notes) at the end.

**Single sources of truth:** phases and progress live only in [roadmap.md](roadmap.md). Claude setup (agents, skills, hooks, `/slice`) lives only in [claude-setup.md](claude-setup.md). Decisions are logged in [decisions.md](decisions.md). Game balance numbers will live in `docs/design-numbers.md` (written before Phase 2).

---

## 1. Key decisions (TL;DR)

| Decision | Choice | Why |
|---|---|---|
| Language | **TypeScript, `strict` + `noUncheckedIndexedAccess`** | Compiler errors are the cheapest, fastest feedback Claude gets. Loose TS throws that away. |
| Engine | **Phaser 3.90.0, pinned exactly** (arcade physics) | Much more training data and tutorials than Phaser 4, so less API hallucination. Phaser 3 no longer gets features, which doesn't matter for a small hobby game. |
| Tooling | **Vite** (`npm create vite@latest -- --template vanilla-ts`, then `npm i -E phaser@3.90.0`) | You control every version. The official create-game tool now defaults to Phaser 4. Record the Vite version the scaffold produced in decisions.md. |
| Unit tests | **Vitest** | Game rules (damage, XP curve, upgrade picks, waves) live in pure TS and are tested without a browser. |
| E2E / smoke tests | **Playwright test runner (CLI)** driving the game through deterministic test hooks | Repeatable regression checks that cost no LLM tokens. Assertions check game state, not pixels. |
| Exploratory QA | **Playwright MCP**, used by the `qa-playtester` agent | Lets Claude actually look at and play the game. Too slow and token-heavy to be the test suite. |
| Lint/format | **ESLint (typescript-eslint) + Prettier** | Catches the sloppy patterns vibe-coded TS tends to pick up: unused vars, floating promises, `any`, banned RNG APIs. |
| Claude setup | CLAUDE.md, Playwright MCP, 4 agents (`qa-playtester`, `test-author`, `implementer`, `critic`), 2 skills (`slice`, `phaser-patterns`), Stop hook, built-in `/code-review` | See [claude-setup.md](claude-setup.md) and [decisions.md](decisions.md). |
| Hosting / CI | **GitHub Pages + GitHub Actions** running `verify`, set up in Phase 1 | Catches `vite base` path problems early, gives a URL for playtesting, and runs e2e on commits made by hand. |
| Assets | Kenney (CC0) art, jsfxr SFX, CC0 or AI music, all logged in `ASSETS.md` and checked by a script | No licensing risk, and the rule is enforced by a script rather than relying on memory. |

**Alternatives considered.** *Phaser 4*: newer renderer, but Claude will often write Phaser 3-style code for it. *Godot*: fine for native games, but agents misjudge scene and signal wiring and there is no easy way to screenshot and test the game. Neither is worth it for this project.

---

## 2. Game design scope (MVP)

The goal is a fun 5-minute run.

- 1 character, 1 map (a tiled background that repeats, so the world feels infinite)
- **Input:** WASD and arrow keys (keyboard only), mouse for menus
- 3 enemy types plus 1 boss that spawns at 4:00 (exact time in `data/waves.ts`)
- **Win:** kill the boss before the timer reaches 5:00. **Lose:** the player dies, or the timer reaches 5:00 with the boss alive.
- 3 weapons (orbiting blade, auto-targeted projectile, area pulse), up to 5 levels each
- 4 passives (move speed, damage, cooldown, magnet radius)
- XP gems, a level-up overlay with 3 random choices
- Minimal menu (Start button; its click also unlocks audio), pause (Esc, and automatically on tab blur), win and game-over screens (time survived, kills, level), restart
- HUD: timer, level, XP bar, HP, kills
- Fixed internal resolution, scaled to the window with Phaser `Scale.FIT`

**Out of scope for MVP:** extra characters, meta progression, saves, gold, chests, evolutions, gamepad, touch/mobile, volume settings.

**After the MVP:** the game moves toward a Ragnarok Online-inspired class and job system with stages and several bosses. Plan in [ro-migration.md](ro-migration.md), classes in [classes/](classes/README.md), bosses in [bosses.md](bosses.md), phases 8–41 in the roadmap.

---

## 3. Architecture

The core rule: **game rules are plain TypeScript; Phaser is the rendering and input layer.** A rule that only exists inside a Phaser scene can only be tested by playing.

```
src/
  main.ts              # entry: launch options, builds the game
  app/                 # game config, scene/texture keys, launch options, BootScene
  run/                 # GameScene (composition root), run lifecycle, pause, outcome, run overrides
  player/ enemies/ skills/ progression/ feel/ audio/ ui/ art/
                       # one folder per feature: Phaser classes + rules/ (PURE TS, no Phaser, no data/)
  data/                # typed content tables (enemies, skills, upgrades, waves, characters)
  shared/              # seeded rng, pool registry, small pure helpers
  debug/               # overlay (FPS, entity counts, pool sizes), test API, bench
public/assets/         # art, audio (see ASSETS.md)
tests/unit/<feature>/  # Vitest, mirrors src/: rules and data validation
tests/e2e/             # Playwright specs (fast suite); helpers/ for shared page helpers
tests/soak/            # Playwright soak specs, run by `test:soak` at phase ends
scripts/               # check-assets, gen-sfx, bench, balance probe, stop-gate
docs/                  # this plan, code rules, roadmap, slice specs, decisions, perf log, design numbers
```

Revised 2026-11-30 (refactor R2): feature-first instead of `scenes/ entities/ systems/ logic/` layers. Full conventions: [code-rules.md](code-rules.md).

Rules (summarised in CLAUDE.md):

1. **`rules/` folders never import Phaser or `data/`; game code never imports `debug/`.** ESLint `no-restricted-imports` enforces it.
2. **Object pooling** for enemies, projectiles, gems and damage numbers, using Phaser groups. Take objects with `group.get()` + `enableBody(true, x, y, true, true)` and return them with `disableBody(true, true)`. `setActive(false)` alone leaves the arcade body colliding. The debug overlay shows pool sizes, so leaks are visible.
3. **Recycle far-away enemies.** An enemy further than radius R from the player (R from design numbers) is returned to the pool and may respawn on the spawn ring. Keeps counts bounded and the fight on screen.
4. **No allocations in per-frame hot paths** (no `new`, no closures or array spreads inside `update`).
5. **Data-driven content.** Adding a weapon or enemy means a data entry plus, at most, one behaviour function. A Vitest test validates all data (ids are unique, upgrade references exist, numbers are in range).
6. **Seeded RNG** (`shared/rng.ts`) for all gameplay randomness. ESLint bans `Math.random`, `Phaser.Math.RND`, `Phaser.Math.Between`, `Phaser.Math.FloatBetween`, `Phaser.Math.RandomXY`, `Phaser.Utils.Array.Shuffle` and `Phaser.Utils.Array.GetRandom` in `src/`.
7. **Collision:** Arcade group overlaps. Enemy-to-enemy separation is the real performance trap in this genre: a group colliding with itself costs O(n²). Use a cheap custom push-apart over a coarse grid, or tolerate overlap. Decide in Phase 2 by benchmark. Don't build a spatial hash before you need one.
8. **Run clock in `run/rules/`.** Game time (`elapsedMs`, used for the timer, waves, boss and the 5:00 loss) is a logic-owned counter advanced by the fixed frame delta, never Phaser's `time.now` or wall clock. Pausing stops it.
9. **One pause mechanism.** Level-up overlay, Esc pause and tab-blur pause all go through the same pause/resume function, which stops the Game scene and the run clock.

### 3.1 Test hooks and deterministic stepping

The main technical risk. Proven in Phase 0b before gameplay is built on it.

- **Exposure:** `window.__test` exists in dev builds and when the page is opened with `?test=1`. It ships in the production bundle behind `?test=1` (accepted for now, see decisions.md). No `if (test)` branches in game logic.
- **Seed:** taken from the URL (`?test=1&seed=42`, default 1) before boot, so it applies before any RNG use. `__test.seed(n)` at runtime reseeds and restarts the Game scene.
- **Ready:** `__test.ready` becomes `true` at the end of the Game scene's `create`. Tests wait for it (`page.waitForFunction`), then the hooks put the RAF loop to sleep (`game.loop.sleep()`). From then on time only moves through `step()`.
- **Step:** `step(ms)` runs `Math.round(ms / (1000 / 60))` frames. Each frame calls `game.step(t, 1000 / 60)` with a synthetic time `t` that advances by exactly `1000 / 60`. Arcade physics uses `fixedStep: true, fps: 60`, so one frame equals one physics step.
- **Elapsed:** `state().frames` is an integer frame count. `state().elapsedMs` is `Math.round(frames * 1000 / 60)`. Tests assert on these with exact equality, never on accumulated floats.
- **Focus:** while the loop sleeps, blur/focus/visibility events must not wake it (Phaser's `autoFocus` and visibility handlers). Covered by an AC in 0b.
- **Hooks:** `step(ms)`, `seed(n)`, `spawn(type, count, at?)`, `grantXp(n)`, `setInvincible(bool)`, `setMove(x, y)` (overrides keyboard input with a direction vector, cleared with `setMove(0, 0)`), `pickUpgrade(index)`, `state()`.
- **State:** `state()` returns plain JSON: scene, frames, elapsedMs, player pos/hp/level/xp, enemy count, pool sizes (total and active), kills, paused, run result.
- **Step cost:** each `step` renders. 0b measures `step(60000)` on an empty scene and records it in `docs/perf.md`. If it is too slow for the e2e suite, test mode switches to the Canvas renderer or skips rendering (check the API exists in 3.90 first).

---

## 4. Quality system

### 4.1 Gates (npm scripts)

| Script | Runs | When |
|---|---|---|
| `typecheck` | `tsc --noEmit` | inside `verify:fast` |
| `lint` | `eslint .` | inside `verify:fast` |
| `test` | `vitest run` via `scripts/run-vitest.mjs` (Windows drive-letter workaround) | inside `verify:fast` |
| `check:assets` | every file under `public/assets` has a row in `ASSETS.md`, and every row points to an existing file | inside `verify:fast` |
| `verify:fast` | typecheck + lint + test + `check:assets` (target: under 15 s) | Stop hook, pre-commit |
| `test:e2e` | `playwright test` on `tests/e2e` (builds and serves the app, uses `__test` hooks) | inside `verify` |
| `verify` | `verify:fast` + `build` + `test:e2e` | end of every slice, CI |
| `test:soak` | `playwright test` on `tests/soak` (full 5:00 runs and the 2:30 balance check) | end of each phase from Phase 5 on, CI on main |
| `bench` | opens `?test=1&bench=1`, runs the fixed benchmark, prints p50/p95 step time | end of Phases 2, 5, 6; result goes in `docs/perf.md` |

### 4.2 What to test, and what not to

- **Unit (most tests):** everything in `rules/` folders and `data/`: XP curve, upgrade choice generation (no duplicates, respects max level, same output for the same seed), damage and cooldown math, the wave schedule, the run clock and win/lose rules.
- **E2E (a few, high value):** boot with no console errors; movement via `setMove`; death → game over → restart (twice, checking pool sizes and enemy count return to baseline); the level-up loop; win by killing the boss; loss at 5:00.
- **Soak (`test:soak`):** `step()` through 5:00 with invincibility on, asserting no console errors, entity counts within caps and pool sizes that stop growing after warmup. Too slow for every `verify`, so it runs at phase ends.
- **E2E hygiene:** always `setInvincible` when a test isn't about damage, spawn at explicit positions, fixed seed. No real-time waits.
- **Do not** write pixel-snapshot tests. WebGL output differs between machines. Screenshots are for the QA agent to look at, not to assert on.
- **Performance:** measured locally, not a CI gate (headless GPU numbers mean nothing). FPS is capped by the monitor's refresh rate, so the budget is on step time instead. The benchmark (`?test=1&bench=1`) uses a fixed seed and spawns 300 enemies, 200 projectiles and 200 gems at fixed positions, then times 600 `game.step()` calls (update + render) with `performance.now()`. **Budget: p95 step time ≤ 12 ms on the owner's machine.** Each run is logged in `docs/perf.md` (date, commit, machine, p50, p95).

### 4.3 Definition of Done (every slice)

1. Every acceptance criterion in the slice spec has a test (named after its AC id), or is explicitly marked "manual / QA".
2. `npm run verify` is green.
3. The QA playtester report has no open blocker or major issue.
4. `/code-review` findings are fixed or explicitly dismissed.
5. Docs updated: `docs/roadmap.md`, `docs/decisions.md`, `docs/code-overview.md` if modules, entities or key mechanisms changed, CLAUDE.md if commands or architecture changed, ASSETS.md if assets were added, `docs/perf.md` if a benchmark ran.
6. The spec has its `## Report`. One commit per slice.

**At the end of a phase** also: `npm run test:soak` green (from Phase 5), and `npm run bench` logged where the roadmap asks for it.

---

## 5. Claude Code setup

See [claude-setup.md](claude-setup.md) for agents, skills, hooks, MCP and the `/slice` workflow. Model choices and later additions are in [decisions.md](decisions.md).

Phase 0a is plain tooling with nothing meaningful to test, so it runs in the main session in plan mode, not through `/slice`. Every later item goes through `/slice`.

---

## 6. Assets

### 6.1 Art (sprites, tiles, UI)
| Source | License | Notes |
|---|---|---|
| [Kenney.nl](https://kenney.nl/assets) | CC0 (public domain), attribution optional | Best default. Stick to one pack family so the look stays consistent. |
| [OpenGameArt](https://opengameart.org) | **Varies per asset** | Check each asset's license. CC-BY requires credit. Avoid GPL and NC. |
| [itch.io free assets](https://itch.io/game-assets/free) | **Varies per pack** | Some packs forbid redistributing the raw files, which matters if the repo is public. |
| AI-generated | See 6.4 | Good for unique icons. Keeping a consistent style across many sprites is hard. |

Prototype with colored shapes until Phase 6 so art never blocks gameplay.

### 6.2 Sound effects
- **jsfxr / sfxr** (https://sfxr.me): you own what you generate.
- Kenney audio packs (CC0).
- [Freesound](https://freesound.org): **CC0 only**.

### 6.3 Music
- AI-generated (Suno, Udio, etc.) or CC0 tracks. **Read the terms of the exact plan you use.** Free tiers often restrict commercial use. Keep a screenshot of the terms.
- MVP needs 1 menu track, 1-2 gameplay loops, 1 boss track at most.

### 6.4 AI-generated assets: legal and platform notes
- In the US, purely AI-generated images may not be copyrightable. That's fine for a hobby game but matters if you sell it.
- Steam requires an AI-use disclosure and holds developers responsible for infringement.
- Check itch.io's current AI policy before publishing.

### 6.5 Ragnarok Online assets
Since 2026-11-30 the game is an RO fan project: RO sprites, music and sounds may be used when the owner picks them (`docs/ro-migration.md` §1). They stay Gravity's copyright, are used only non-commercially (no sales, ads or donations tied to the game), are not covered by the MIT license, and each gets an `ASSETS.md` row like any other file. Gravity can still ask for a takedown; keeping every RO file listed means it can be swapped out.

### 6.6 Asset hygiene
`ASSETS.md` table columns: file, source URL, author, license, date, modifications. Enforced by `npm run check:assets`.

---

## 7. Roadmap

Phases, "done when" criteria and progress: [roadmap.md](roadmap.md). Every phase is one or more slices and must meet the Definition of Done (4.3).

---

## 8. Starting Phase 0a

1. `node --version`. Check the `engines` field of the Vite version you install (recent Vite needs Node 20.19+ or 22.12+).
2. Plan mode: "Do Phase 0a from docs/roadmap.md." Approve the plan, then let it implement.
3. Check by hand: `npm run dev` shows an empty scene, `npm run verify` is green, a commit triggers the pre-commit hook.
4. Commit. Start Phase 0b with `/slice`.

---

## Revision notes

**Second review (2026-11-29, `critic` agent):**

- **Phase 0 split** into 0a (tooling, plan mode) and 0b (test harness, `/slice`). `test-author` can't write tests before the runners exist, and config has no meaningful ACs.
- **Deterministic stepping specified** (3.1): whole frames, integer frame counter, URL seed, `ready` flag, focus handling, step-cost measurement. The old check `elapsed === 1000` after 16.67 ms steps could never pass exactly.
- **Win/lose defined:** boss at 4:00, timer reaching 5:00 is a loss (owner decision).
- **Phases reordered** so the game is playable end to end early: game over + restart in Phase 2, one shared pause in Phase 4, minimal menu in Phase 5. Volume settings dropped from MVP.
- **Perf budget changed** from "300 enemies at 60 FPS" (capped by monitor refresh, measured once) to a fixed benchmark with p95 step time, logged in `docs/perf.md` and re-run in Phases 2, 5, 6. Enemy recycling added.
- **Soak test moved** to `test:soak`, run at phase ends (owner decision), so `verify` stays fast.
- **Design numbers and a balance pass** added: `docs/design-numbers.md` before Phase 2, Phase 5b balance slice.
- **Deploy and CI moved** from Phase 7/post-MVP to Phase 1.
- **Input** (WASD/arrows, `setMove` hook), scale mode, tab-blur pause and audio unlock added to scope.
- **Pooling and RNG rules tightened** (`disableBody`, full list of banned random APIs).
- **Doc drift removed:** phases live only in roadmap.md, Claude setup only in claude-setup.md.

**First review (2026-11-29):**

- **Phaser 4 → Phaser 3.90.0.** More training data, fewer hallucinated APIs.
- **Added a real test suite** (Vitest + Playwright CLI). Playwright MCP is exploratory, not a regression suite.
- **Pure `logic/` layer, enforced by lint.**
- **Deterministic stepping identified as the main risk** and moved into Phase 0.
- **Typecheck-on-every-edit hook → Stop hook running `verify:fast`.**
- **Measurable "done when" criteria.** Perf is a local measurement with a budget, not a CI gate.
- **Enemy-to-enemy separation** flagged as the real O(n²) cost. Spatial hash dropped until measurement shows a need.
- **Removed** the Phaser AE suggestion and pixel screenshot testing. **Moved** damage numbers to Phase 6.
- **Asset rule enforced by a script** instead of an agent.

## Sources

- [VibeGame: Exploring Vibe Coding Games (Hugging Face)](https://huggingface.co/blog/vibegame)
- [Phaser: Claude Code tutorial](https://phaser.io/news/2026/02/phaser-claude-code-tutorial)
- [Godot is well suited for game development with AI coding agents (DEV)](https://dev.to/abagames/godot-is-well-suited-for-game-development-with-ai-coding-agents-2lcm)
- [Vibe coding works for web apps, it breaks on game engines (DEV, vendor blog)](https://dev.to/ziva/vibe-coding-works-for-web-apps-it-breaks-on-game-engines-heres-why-446g)
- [Phaser Vite TypeScript template (Phaser 3)](https://phaser.io/news/2024/01/phaser-vite-typescript-template)
- [Playwright MCP with Claude Code (Simon Willison)](https://til.simonwillison.net/claude-code/playwright-mcp-claude-code)
- [Claude playtesting with Playwright MCP](https://main--nextjs-olioapps.netlify.app/blog/claude-playtesting-with-playwright-mcp)
- [develop-web-game skill](https://www.x-cmd.com/skill/openai/.curated/develop-web-game) (source of the `advanceTime` / deterministic stepping idea)
- [Kenney support/license page](https://kenney.nl/support)
- [Valve scrutinizing games with AI assets (PC Gamer)](https://www.pcgamer.com/valve-is-scrutinizing-games-with-ai-assets-on-steam-says-avoiding-copyright-violation-is-the-developers-responsibility)
- [AI generated content in gaming (Clyde & Co, 2025)](https://www.clydeco.com/insights/2025/07/ai-generated-content-in-gaming)
