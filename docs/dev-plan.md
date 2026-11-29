# Project Survivors: Development Plan

Plan for building a Vampire Survivors-like game by vibe coding with Claude Code. It covers the tech stack, architecture, the quality system (tests, gates, review, playtesting), Claude Code setup, assets, and a phased roadmap.

Revised 2026-11-29 after a critical review. What changed and why is listed in [Revision notes](#revision-notes) at the end.

---

## 1. Key decisions (TL;DR)

| Decision | Choice | Why |
|---|---|---|
| Language | **TypeScript, `strict` + `noUncheckedIndexedAccess`** | Compiler errors are the cheapest, fastest feedback Claude gets. Loose TS throws that away. |
| Engine | **Phaser 3.90.0, pinned exactly** (arcade physics) | Much more training data and tutorials than Phaser 4, so less API hallucination. Phaser 3 no longer gets features, which doesn't matter for a small hobby game. Matches README and CLAUDE.md. |
| Tooling | **Vite** (`npm create vite@latest -- --template vanilla-ts`, then `npm i -E phaser@3.90.0`) | You control every version. The official create-game tool now defaults to Phaser 4. |
| Unit tests | **Vitest** | Game rules (damage, XP curve, upgrade picks, waves) live in pure TS and are tested without a browser. |
| E2E / smoke tests | **Playwright test runner (CLI)** driving the game through deterministic test hooks | Repeatable regression checks that cost no LLM tokens. Assertions check game state, not pixels. |
| Exploratory QA | **Playwright MCP**, used by a QA subagent | Lets Claude actually look at and play the game. Too slow and token-heavy to be the test suite. |
| Lint/format | **ESLint (typescript-eslint) + Prettier** | Catches the sloppy patterns vibe-coded TS tends to pick up: unused vars, floating promises, `any`. |
| Claude setup | CLAUDE.md, 1 MCP, 2 subagents, 2 skills, 1 Stop hook, built-in `/code-review` | Each piece covers one quality gap. See section 5. |
| Assets | Kenney (CC0) art, jsfxr SFX, CC0 or AI music, all logged in `ASSETS.md` and checked by a script | No licensing risk, and the rule is enforced by a script rather than relying on memory. |

**Alternatives considered.** *Phaser 4*: newer renderer, but Claude will often write Phaser 3-style code for it. Switching later is mostly mechanical if you ever need to. *Godot*: fine for native games, but agents misjudge scene and signal wiring and there is no easy way to screenshot and test the game. Neither alternative is worth it for this project.

---

## 2. Game design scope (MVP)

The goal is a fun 5-minute run.

- 1 character, 1 map (a tiled background that repeats, so the world feels infinite)
- 3 enemy types plus 1 boss at 5:00. Killing the boss wins the run.
- 3 weapons (orbiting blade, auto-targeted projectile, area pulse), up to 5 levels each
- 4 passives (move speed, damage, cooldown, magnet radius)
- XP gems, a level-up overlay with 3 random choices
- Pause, game over (time survived, kills, level), restart. HUD shows timer, level, XP bar, HP, kills.

**Out of scope for MVP:** extra characters, meta progression, saves, gold, chests, evolutions, gamepad, mobile.

---

## 3. Architecture

The core rule: **game rules are plain TypeScript; Phaser is the rendering and input layer.** This is what makes the game testable. A rule that only exists inside a Phaser scene can only be tested by playing.

```
src/
  main.ts              # Phaser config, boot, test-mode wiring
  scenes/              # Boot, Menu, Game, LevelUp (overlay), GameOver: thin, delegate to systems
  entities/            # Player, Enemy, Projectile, XpGem: Phaser sprites, thin
  systems/             # Spawner, WeaponSystem, Progression, Difficulty: call into logic/
  logic/               # PURE TS, no Phaser imports: damage, cooldowns, xpCurve, pickUpgrades, waveAt(t)
  data/                # enemies.ts, weapons.ts, upgrades.ts, waves.ts (typed constant objects)
  util/                # pool.ts, rng.ts (seeded)
  debug/               # overlay (FPS, entity counts, pool sizes), testHooks.ts
public/assets/         # art/, audio/ (see ASSETS.md)
tests/unit/            # Vitest, mostly logic/ and data validation
tests/e2e/             # Playwright specs
scripts/               # check-assets.mjs
docs/                  # this plan, roadmap status, slice specs, decisions log
```

Rules (also go into CLAUDE.md):

1. **`logic/` never imports Phaser.** ESLint `no-restricted-imports` enforces it.
2. **Object pooling** for enemies, projectiles, gems and damage numbers. Use Phaser groups with `get()` / `setActive(false)`. The debug overlay shows pool sizes, so leaks are visible.
3. **No allocations in per-frame hot paths** (no `new`, no closures or array spreads inside `update`).
4. **Data-driven content.** Adding a weapon or enemy means a data entry plus, at most, one behaviour function. A Vitest test validates all data (ids are unique, upgrade references exist, numbers are in range).
5. **Seeded RNG** (`util/rng.ts`) for all gameplay randomness. Never call `Math.random()` or `Phaser.Math.Between` in game code (lint rule).
6. **Collision:** use Arcade group overlaps. Enemy-to-enemy separation is the real performance trap in this genre: a group colliding with itself costs O(n²). Use a cheap custom push-apart over a coarse grid, or tolerate overlap. Decide this in Phase 2 by measurement. Don't build a spatial hash before you need one.
7. **Test hooks**, only when the page is opened with `?test=1` or in dev builds, on `window.__test`:
   - `step(ms)`: advance the game deterministically. Stop the RAF loop (`game.loop.sleep()`) and call `game.step()` in fixed 16.67 ms increments. Arcade physics `fixedStep: true`.
   - `seed(n)`, `spawn(type, count, at?)`, `grantXp(n)`, `setInvincible(bool)`, `pickUpgrade(index)`
   - `state()`: a plain JSON snapshot (player pos/hp/level, enemy count, pool sizes, elapsed time, scene)

   **This is the main technical risk. Prove it in Phase 0** before building gameplay on top of it.

---

## 4. Quality system

### 4.1 Gates (npm scripts)

| Script | Runs | When |
|---|---|---|
| `typecheck` | `tsc --noEmit` | inside `verify:fast` |
| `lint` | `eslint .` | inside `verify:fast` |
| `test` | `vitest run` | inside `verify:fast` |
| `verify:fast` | typecheck + lint + test + `check:assets` (target: under 15 s) | Stop hook, pre-commit |
| `test:e2e` | `playwright test` (builds and serves the app, uses `__test` hooks) | before each commit of a slice |
| `verify` | `verify:fast` + `build` + `test:e2e` | end of every slice, CI |
| `check:assets` | every file under `public/assets` has a row in `ASSETS.md`, and every row points to an existing file | inside `verify:fast` |

### 4.2 What to test, and what not to

- **Unit (most tests):** everything in `logic/` and `data/`, e.g. XP curve, upgrade choice generation (no duplicates, respects max level, same output for the same seed), damage and cooldown math, the wave schedule.
- **E2E (a few, high value):** boot with no console errors; movement; the level-up loop; death leads to the game-over screen and restart works; a **soak test** that runs `step()` through 5 minutes with invincibility on and asserts no errors, capped entity counts and pool sizes that stop growing.
- **Do not** write pixel-snapshot tests. WebGL output differs between machines and they fail randomly. Screenshots are for the QA agent to look at, not to assert on.
- **Performance:** measured locally, not a CI gate (headless GPU numbers mean nothing). Use a dev-only `__test.spawn('enemy', 300)` and record the average `update` time and `game.loop.actualFps` from the debug overlay. Budget: 300 enemies at 60 FPS on your machine.

### 4.3 Definition of Done (every slice)

1. Every acceptance criterion in the slice spec has a test (named after its AC id), or is explicitly marked "manual / QA".
2. `npm run verify` is green.
3. The QA playtester report has no open blocker or major issue.
4. `/code-review` findings are fixed or explicitly dismissed.
5. CLAUDE.md is updated if commands or architecture changed. ASSETS.md is updated if assets were added.
6. One commit per slice. `docs/roadmap.md` status is updated.

---

## 5. Claude Code setup

> Step-by-step setup, file templates, daily workflow and best practices: see [claude-setup.md](claude-setup.md).

Subagents start with an empty context and cost tokens, so add one only when it brings **context isolation** (screenshot-heavy QA) or **independence** (tests and review not written by whoever wrote the code). Planning and implementation stay in the main session, where you can steer.

### 5.1 CLAUDE.md
Exact commands, Phaser version and "check `node_modules/phaser/types` before using an API you're unsure of", the architecture rules from section 3, the Definition of Done, and the asset rule. Keep it under ~100 lines. Detailed Phaser patterns go in a skill (5.4).

### 5.2 MCP
```bash
claude mcp add playwright --scope project -- npx -y @playwright/mcp@<pinned-version>
```
This writes `.mcp.json` into the repo. Page content and console output it reads are sent to the model, which is fine for a local game.

### 5.3 Subagents (`.claude/agents/`)

| Agent | Purpose | Tools | Model |
|---|---|---|---|
| `qa-playtester` | Given a slice spec, starts the dev server, plays through Playwright MCP and `__test` hooks, checks each AC, console errors and the FPS overlay, tries edge cases (resizing, tab blur, spamming input, dying during level-up). Returns a bug report ranked blocker/major/minor with repro steps and screenshots. **Never edits code.** | Playwright MCP, Read, Grep, Bash (dev server only) | Sonnet (screenshots make it expensive) |
| `test-author` | Given the slice spec and the public interfaces, writes Vitest and Playwright tests for every AC plus edge cases. It does not see the implementer's reasoning, so its tests check the spec, not the implementer's assumptions. Writes only under `tests/`. | Read, Grep, Glob, Write/Edit (limited to tests/), Bash (test runners) | inherit |

**Review:** use the built-in `/code-review` (it checks CLAUDE.md rules) and `/simplify`. A custom reviewer agent would duplicate them.

**Don't create** planner, manager, architect or "game studio" agents. Planning needs your input, and a subagent can't hold a conversation with you. A skill plus plan mode does the job better.

**Your installed `calude` plugin** (spec → tech design → plan → implement) is a reasonable general workflow, but the full flow is heavy for slices this size. Try the `/slice` skill below first. If you prefer calude, use `calude:quick-task` for small slices and keep the gates and agents above.

### 5.4 Skills (`.claude/skills/`)

| Skill | Type | What it does |
|---|---|---|
| `slice` | user-invoked workflow (the "manager") | 1) Read `docs/roadmap.md` and pick the next item. 2) Write `docs/slices/NN-name.md`: goal, acceptance criteria in Given/When/Then with concrete numbers (AC-1, AC-2...), test plan, out of scope. **Stop for your approval.** 3) Run `test-author`. 4) Implement (plan mode if the change touches more than ~3 files). 5) `npm run verify`. 6) Run `qa-playtester`. 7) `/code-review`. 8) Fix, update docs, commit, mark the roadmap item done. |
| `phaser-patterns` | reference, Claude loads it on demand | Phaser 3.90 specifics: scene lifecycle, group pooling snippet, arcade overlap patterns, avoiding per-frame allocations, using `__test` hooks, common Phaser 3 vs 4 confusions. Keeps CLAUDE.md short. |
| `add-weapon`, `add-enemy`, `add-asset` | later | Create these only after you've done each task by hand twice. `add-asset` = fetch, place, add the ASSETS.md row, run `check:assets`. |

### 5.5 Hooks (`.claude/settings.json`)
- **Stop hook → `npm run verify:fast`.** If it fails, exit code 2 so Claude keeps fixing. Check `stop_hook_active` to avoid looping, and skip when `git status --porcelain` shows no changes under `src/` or `tests/`. Use this **instead of** a typecheck on every edit: mid-refactor states fail typechecks all the time, which only adds noise.
- **Git pre-commit** (`simple-git-hooks`) → `verify:fast`. It also catches commits you make by hand.
- **Optional PreToolUse** on Bash: block `--no-verify` and `push --force`.

### 5.6 Working style
- One slice per session, then `/clear`. State that has to survive a `/clear` goes in `docs/roadmap.md`, `docs/slices/`, and `docs/decisions.md` (one line per decision: date, decision, reason).
- Never one-shot features. Spec, tests, implementation, verification, commit.
- Commit only on green, so you can always roll back.
- Keep ownership of the design: approve every slice spec. Specs are cheap to fix; code built on a vague spec is not.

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

### 6.5 Asset hygiene
`ASSETS.md` table columns: file, source URL, author, license, date, modifications. Enforced by `npm run check:assets`.

---

## 7. Roadmap

Every phase is one or more slices and must meet the Definition of Done (4.3). "Done when" items must be testable.

| Phase | Goal | Done when |
|---|---|---|
| 0. Foundation | `git init`, Vite + TS strict, Phaser 3.90.0 pinned, ESLint/Prettier, Vitest, Playwright, `verify` scripts, `check-assets.mjs`, `ASSETS.md`, debug overlay, **`__test` hooks with deterministic `step()`**, Stop hook, pre-commit, agents and skills, CLAUDE.md updated | `npm run verify` is green, including one e2e test that boots `?test=1`, calls `step(1000)` and asserts `state().elapsed === 1000` with no console errors |
| 1. Player | Movement (normalized diagonals), camera follow, tiling background, HP model, placeholder art | Unit: movement vector math. E2E: holding right for `step(1000)` moves x by `speed ± 1px` |
| 2. Enemies | Pooled enemies, spawn ring outside the camera, chase, separation strategy decided by measurement, contact damage with invulnerability frames, player death leading to a GameOver stub | Perf: 300 enemies at 60 FPS locally. Pool size doesn't grow after warmup. E2E: idle player with spawned enemies dies, GameOver scene shows |
| 3. Weapons | WeaponSystem reading `data/weapons.ts`, auto-targeted projectile, enemy HP and death | Unit: cooldown and damage math. E2E: `spawn` 10 enemies, `step(10000)`, all dead |
| 4. Progression | XP gems (pooled), magnet, XP curve, level-up overlay pauses the game, 3 seeded unique choices, upgrades applied | Unit: XP curve, `pickUpgrades` (no dupes, max level, deterministic). E2E: `grantXp` opens the overlay, `pickUpgrade(0)` changes the stat, game resumes |
| 5. Content & difficulty | 3 weapons, 3 enemies, 4 passives, `waves.ts` schedule, boss at 5:00, timer, win and lose | Unit: `waveAt(t)`, data validation. E2E soak: 5:00 with invincibility, no errors, entity caps respected, boss spawns |
| 6. Art, audio, game feel | Kenney/AI art, SFX, music, hit flash, screen shake, damage numbers (pooled) | `check:assets` green. QA playtest has no major issues. Perf budget still met |
| 7. Polish & ship | Menu, pause, volume settings, game-over stats, restart, `vite base` set for GitHub Pages, deploy | A public URL. A full run plays from menu to win or lose to restart with no console errors |

Post-MVP: more characters, meta upgrades with `localStorage`, more maps, gamepad, touch controls, GitHub Actions CI running `verify`.

---

## 8. First session checklist

1. `node --version` (20+). `git init`, add a `.gitignore` (`node_modules`, `dist`, `test-results`, `playwright-report`).
2. Plan mode: "Do Phase 0 from docs/dev-plan.md." Approve the plan, then let it implement.
3. Check by hand: `npm run dev` shows a scene with the debug overlay, and `npm run verify` is green.
4. Commit. Create `docs/roadmap.md` from section 7. Start Phase 1 with `/slice`.

---

## Revision notes

Changes from the first draft (2026-11-29 review):

- **Phaser 4 → Phaser 3.90.0.** The draft's own reasoning (more training data, fewer hallucinated APIs) argued for 3. It also contradicted README and CLAUDE.md.
- **Added a real test suite.** The draft treated Playwright MCP as the testing strategy. MCP is exploratory and costs tokens, not a regression suite. Added Vitest and the Playwright CLI.
- **Pure `logic/` layer, enforced by lint.** "Separate logic where cheap" was too weak to make the game testable.
- **Deterministic stepping identified as the main risk** and moved into Phase 0 with a concrete approach.
- **Typecheck-on-every-edit hook → Stop hook running `verify:fast`.** Typechecks fail constantly mid-refactor, so the old hook mostly added noise.
- **Measurable "done when" criteria.** "No FPS drop" or "feels good" can't be verified. Perf is now a local measurement with a budget, not a CI gate.
- **Enemy-to-enemy separation** flagged as the real O(n²) cost. The spatial hash was dropped until measurement shows a need.
- **Removed** the Phaser AE suggestion (requires signing in, unverified) and the pixel screenshot testing idea. **Moved** damage numbers to Phase 6.
- **Claude setup expanded** from "no subagents" to a minimal quality pipeline: 2 agents, 2 skills, hooks, Definition of Done. Agents are limited to the cases where isolation or independence adds something.
- **Asset rule enforced by a script** instead of an asset-auditor agent: a deterministic check is cheaper and more reliable.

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
