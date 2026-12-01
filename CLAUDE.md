# CLAUDE.md

Guidance for Claude Code in this repository. Keep this file short (under ~100 lines). Put detail in `docs/` or skills, and link to it from here.

## Project

Project Survivors: a small Vampire Survivors-like browser game (auto-attacking hero, enemy waves, XP gems, level-up picks, 5-minute run with a boss). Built by vibe coding with a strict quality process. MVP scope is defined in `docs/dev-plan.md` §2. Don't add features outside it unless the user asks.

**Status:** Phases 0a (tooling), 0b (test harness), 1 (player + deploy), D (design numbers), 2 (enemies + game over), 3 (weapons), 4 (progression + pause), 5 (content, win/lose, menu), 5b (balance) and 6 (art, audio, game feel) done: a placeholder player walks an endless tiled field; pooled walkers spawn on a ring, chase, get recycled beyond R and deal contact damage with invulnerability frames; the player auto-fires pooled Bolts at the nearest enemy in range, enemies have HP and die, kills are counted; kills drop pooled XP gems (magnet within 100 px), levels open a level-up overlay with 3 seeded choices (Bolt L2–L5, Heal); Esc, tab blur and level-up share one pause; death opens a GameOver overlay that restarts the run. Phase 5 was split into slices 06–08. Slice 06: the spawner follows the wave table (walker/swarmer/brute mix), the boss spawns in a reserved slot (at 4:00; 3:30 in slices 09–12), killing it wins, 5:00 loses, and the end overlay shows the outcome. Slice 07: level-ups offer Orbit and Pulse (taken at L1) and the passives Swiftness/Might/Haste/Magnet from a 7-entry catalog. Slice 08: a start menu (Start button; production always shows it, `?test=1` skips it unless `&menu=1`), a full HUD (HP, XP/level, timer, kills, owned weapons and passives), `tests/soak` (5:00 run) and the bench with Orbit and Pulse. `npm run bench` measures step time. `.github/workflows/ci.yml` runs `verify` (plus `test:soak` on `main`) and deploys `main` to GitHub Pages. Slice 09 (Phase 5b balance pass): pickup 100 px, boss 800 HP (spawn moved to 3:30, back to 4:00 by the owner in slice 12), Bolt prefers the boss and boss-aimed bolts pass through other enemies, seeded scripted balance runs (e2e 2:30, soak 5:00), `npm run balance` bot probe. Phase 6 is split into slices 10–12. Slice 10 (game feel): every hit flashes the enemy white (80 ms) and shows a pooled damage number (BitmapText digit font generated at boot, pool 60); the camera shakes when the player is hurt (stopped by any pause and the run end); `state().feel`. Slice 11 (art): Kenney Tiny Dungeon (CC0) sprites pre-scaled into canvas textures at boot (same keys, unchanged hitboxes), dirt ground, facing via flipX, Orbit swords, Game camera `roundPixels`, `state().art`. Slice 12 (audio, Phase 6 close): generated SFX (`scripts/gen-sfx.mjs`) gated per key, three CC0 music tracks (menu/battle/boss) with equal-power crossfades via a game-wide `AudioDirector`, production "Click to begin" screen, always-on-top sound button (100/60/30 %/muted) and M mute, `state().audio`. Phase 6b (readability refactor, `docs/refactor-plan.md`): feature-first folders with pure `rules/` per feature, conventions in `docs/code-rules.md`, `data/characters.ts` ready for more playable characters. Phase 7 (ship, slice 13): README, MIT `LICENSE`, inline SVG favicon; the MVP is live on GitHub Pages. Phase 9 (skills foundation, `docs/skills-plan.md`): `weapons/` became `skills/` (Fire Bolt, Sight, Magnum Break; kinds projectile/orbit/nova, one behaviour module per kind behind `SkillKindBehaviour`), `SkillDef` with tags, `requires` and `evolution` (validated, unused yet), a tag-based `skillStats` modifier pipeline, and named RNG streams (`spawns`, `upgrades`); test API `setSkills` / `state().skills`. Phase 10 slice 14 (status engine): 11 enemy statuses as per-slot run-clock timers (`enemies/rules/EnemyStatuses.ts`, `data/statuses.ts`), boss resistance, `breakPower`, one apply path (`CombatSystem.applyStatus`), test API `applyStatus` / `state().statuses`, `npm run bench` with a status scenario. Slice 15 (status looks, Phase 10 close): element palette (`data/elements.ts`), RO status looks (ice block, stun stars, Zzz, Provoke mark, snare, poison/burn/blind/freeze tints) drawn by `feel/StatusLookSystem` on `POST_UPDATE`, RO-style hopping damage numbers with poison/burn ticks in element colours, `state().statuses.looks`. Phase 11 slice 16 (character select): start-menu class cards (Swordman, Wizard; Archer and Thief locked), the Swordman (140 HP, 150 px/s) starting with Bash (new kind `strike`: nearest enemy in reach + splash, Lv 5 Fatal Blow stun from the new `combat` RNG stream), per-class level-up pools (`CharacterDef.skillPool`), new skill stat `area`; test mode `class=<id>`, `state().character`, `state().menu`, `state().strikes`. Slice 17 (Swordman kit): classes don't share skills (Magnum Break left the Wizard), Magnum Break as in RO (flame-burst ring, 40 px knockback, Lv 5 burn, +20 % physical damage for half its cooldown via precomputed boosted stats: `skills/TimedBonuses.ts`), Provoke (debuff nova, vulnerable, no damage), Endure (new kind `buff`, `skills/kinds/buff/SelfBuffs.ts`: −50 % contact damage when hit), class-only passives Sword Mastery and Increase HP Recovery (`CharacterDef.classPassives`, HP regen on the run clock), one card-text source `describeLevelStep`; `state().novas`, `timedBonuses`, `buffs`, `invulnerabilityMs`, `levelUp.layout`; a Swordman case in `tests/soak`. The RO migration continues (phases 8–41, one phase per class and per boss: Ragnarok Online classes, job changes, stages, evolutions, MVP cards; RO names and owner-picked RO assets allowed; design in `docs/ro-migration.md`, `docs/classes/`, `docs/bosses.md`). When something marked *planned* below starts to exist, update this file.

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
npm run dev           # dev server on :5173; ?test=1&seed=N sleeps the loop at ready for __test.step() (add &menu=1 to start on the menu, &class=swordman to play the Swordman); backtick toggles the debug overlay
npm run build
npm run verify:fast   # typecheck + lint + unit tests + asset check (Stop hook, pre-commit)
npm run verify        # verify:fast + build + e2e. Must be green before a slice is done. Tests run at low CPU priority, 4 e2e workers (PW_WORKERS=N to change)
npm run test:soak     # full 5:00 soak run; at the end of each phase from Phase 5, and CI
npm run bench         # perf benchmark in headed Chromium (300 enemies, both separations); log result in docs/perf.md
npm run balance -- <circle|roam|kite|idle> <seed> [smart|first] [inv] [--chunk ms]   # bot plays one seeded run on dist/, prints a JSON balance summary (one run at a time: fixed port 4175)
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
6. **Test hooks** (`window.__test`: `ready`, `step`, `seed`, `spawn` (optional starting `hp`), `grantXp`, `setInvincible`, `setSpawning`, `setSkills` (optionally per skill), `applyStatus`, `setPickup`, `setUpgradePool`, `setMove`, `dropGem`, `pickUpgrade`, `state`) exist only in dev or `?test=1`, never in production behaviour. No `if (test)` branches in game logic. Stepping rules: `docs/dev-plan.md` §3.1.
7. **Game time** comes from the run clock (`run/rules/runClock.ts`) (advanced by fixed frame delta), never `time.now` or wall clock. One pause mechanism for level-up, Esc and tab blur.
8. Measure before optimizing. Performance budget: benchmark p95 step time ≤ 12 ms (dev-plan §4.2).

## Code style

Full rules: `docs/code-rules.md` (it wins over this summary).

- Write code a human can read and maintain. **Prefer readable over compact:** descriptive names (no one-letter names outside tiny loops and math), small functions, no clever one-liners.
- Document it: a short doc comment on every exported function, class and type (what it does, units, edge cases). Comment the *why* of anything non-obvious (Phaser quirks, ordering, determinism, performance). Don't comment what the code already says.

## Testing rules

- Every acceptance criterion gets a test named after its id (`AC-2: ...`), or is marked "manual / QA" in the spec.
- Unit tests (Vitest) for `rules/`, `data/` and `shared/`, in `tests/unit/<feature>/`. E2E tests (Playwright) use `?test=1`, a fixed seed and `__test.step(ms)`. Assert on `__test.state()`, never on pixels, never with real-time waits.
- **Never weaken, skip or delete a test to make it pass.** If a test looks wrong, explain why and ask.
- Bug fix = a failing test that reproduces it, then the fix.

## Workflow

- Features go through the `/slice` skill: spec → **user approval** → implementation plan (main session, Opus) → `test-author` agent → `implementer` agent (both Sonnet) → `npm run verify` → `qa-playtester` agent → `/code-review` → update docs → propose a commit.
- Use plan mode for changes touching more than ~3 files or adding a system.
- Don't claim something works without evidence (test output, QA report). Say plainly what was not verified.
- Note out-of-scope ideas in `docs/roadmap.md` under "Ideas". Don't implement them.

**Definition of Done:** ACs covered by tests · `verify` green · no BLOCKER/MAJOR QA findings open · review findings handled · docs updated (roadmap, decisions, `code-overview.md` if structure/modules/entities changed, this file if commands/architecture changed, ASSETS.md, perf.md) · one commit per slice. At phase end also `test:soak` (from Phase 5) and `bench` where the roadmap asks.

## Git

Commit only when `verify` passes, and only when the user approves. Never use `--no-verify`, force-push or `reset --hard`.

## Assets

Art, SFX and music must be AI-generated, freely licensed (prefer CC0), or **Ragnarok Online assets the owner picked** (free, non-commercial fan project: `docs/ro-migration.md` §1; no ads or payments, ever). Every file in `public/assets/` gets a row in `ASSETS.md` (file, source URL, author, license, date, modifications; RO files: author "Gravity Co., Ltd.", license "© Gravity, non-commercial fan use"). `npm run check:assets` enforces this. Never add assets of unknown origin. Use sources the user specified. Don't go searching for your own.
