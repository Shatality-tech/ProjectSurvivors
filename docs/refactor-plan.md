# Refactor plan

Written 2026-11-30, after Phase 6, before Phase 7 (ship). Goal: make the code and the folder structure easy for a human to read and navigate, without changing behaviour. Target conventions: [code-rules.md](code-rules.md).

Status: **done 2026-11-30 (R1–R10, R6b).** Owner answers: feature-first layout; R8 may change `runOptions.test.ts` (same checks, new shape); one commit per step once `verify` is green. Owner adds: more playable characters will come later, so the structure must make a new character a data entry (step R6b).

---

## 1. Research summary

What the sources agree on, and what we take from them:

| Source | Guidance | Applies to us |
|---|---|---|
| Phaser 3 FAQ, Scenes ([samme/phaser3-faq](https://github.com/samme/phaser3-faq/wiki/Scenes)) | A gameplay scene is entered with `start` and left with `shutdown`. Restart bugs come from unreset state and listeners left on emitters. Remove them with `events.once('shutdown')`. Pass data between scenes through the registry. | We already do this. Keep it as written rules (code-rules §7). |
| Phaser forum best-practice thread ([discourse](https://phaser.discourse.group/t/what-are-phaser-3-bad-best-practices/5088)) | Phaser prescribes no structure. Keep scene and asset keys in constants. One scene per file. Keep `update()` thin and move per-frame work into systems. | We have about 60 literal scene and texture keys. `GameScene.update` is fine, but the scene class does too much. |
| Phaser templates ([official TS template](https://github.com/phaserjs/template-parcel-ts), [Vite TS template](https://github.com/CoderMageFox/phaser3-typescript-vite-template)) | Entry point plus `scenes/`. Bigger games add `systems/`, `entities/` and constants. | Our layer layout is the "medium template". It works, but it hides what the game contains. |
| Feature-first and "screaming" architecture ([feature vs layer](https://nguyenlephong.github.io/en/blog/architecture/structuring-code-feature-vs-layer), [screaming architecture](https://fooqux.com/article/3723)) | Group by feature at the top and by layer inside each feature. Adding a feature touches one folder. Lint keeps the boundaries. | This is the main structural change (R2). |
| Google TypeScript style guide ([tsguide](https://google.github.io/styleguide/tsguide.html)) | Named exports only, no `export let`, `UpperCamelCase` types, `lowerCamelCase` members, `CONSTANT_CASE` fixed values, acronyms as words, no `I` prefix, limit visibility, `readonly`, `import type`. | Adopted in code-rules §4–6. File names keep our existing PascalCase/camelCase convention instead of the guide's snake_case: it is already consistent here, and the guide itself says to follow the existing convention. |
| Nystrom, *Game Programming Patterns: Component* ([chapter](https://gameprogrammingpatterns.com/component.html)) | Split a class that spans several domains (input, physics, render, sound) into parts. Don't over-engineer. Start simple and add communication paths only when needed. | `GameScene` and `WeaponSystem` each span 4–5 domains. Split them into small collaborators, with no ECS. |

---

## 2. Critical overview of the current code

### What is good (keep it)

- **Pure rules layer.** `logic/` never imports Phaser, lint enforces it, and it has broad unit tests. This is the strongest part of the codebase.
- **Determinism.** Seeded RNG, run clock, fixed step, `__test.step()`. Tests compare whole `state()` snapshots across pages.
- **Discipline.** Pooling, no allocation in hot paths, an AC-named test for every criterion, a decision log, doc comments on exports.
- **Data-driven content.** Weapons, enemies, waves and upgrades are tables. Systems dispatch on `kind`, never on `id`.

### Problems, by impact on readability

1. **The folders don't say what the game contains.** Weapons code lives in 11 files across 5 folders: `data/weapons`, `logic/weaponStats`, `logic/weaponMath`, `logic/targeting`, `logic/cooldown`, `logic/orbitMath`, `logic/hitList`, `systems/WeaponSystem`, `systems/OrbitBlades`, `systems/PulseEmitter`, `systems/weaponControl`, `entities/Projectile`. `logic/` is a flat list of 28 unrelated files covering audio, HUD text, pause, weapons and waves.
2. **Files in the wrong folder.**
   - `systems/` holds six test-flag modules (`invincibility`, `spawnControl`, `weaponControl`, `pickupControl`, `upgradePoolControl`, `moveInput`) and a config module (`runOptions`). None of these are systems.
   - `scenes/Hud.ts` is not a scene.
   - `AudioDirector` is game-wide but sits with the per-run systems.
3. **Game code depends on debug code.** Five systems import `registerPool` from `debug/debugStats`, and `entities/Player` imports a `systems/` flag. The dependency arrows point the wrong way.
4. **Three oversized classes.**
   - `GameScene` (424 lines) combines run lifecycle, pause, outcome, the kill path, overlap callbacks, HUD refresh, loadout formatting, event-sound polling and the background.
   - `WeaponSystem` (403 lines) combines the projectile pool, firing and targeting, area-weapon dispatch, stat modifiers, and `state()`-only exporters (`projectileArt`, `orbitBladeArt`, `describe`).
   - `testHooks.ts` (563 lines at the time of this review, 597 by R7) holds the type definitions, every command, stepping, and one 100-line `state()` built from nested ternaries and repeated `as X | undefined` casts.
5. **`BootScene` (291 lines)** draws every texture: sheet frames, ground recolour, fireball, gem, damage font and sound icons. That is asset generation, not scene flow.
6. **Magic strings.** About 30 scene-key literals and about 30 texture-key literals are repeated across files. A typo only shows up at runtime.
7. **`runOptions.ts` lets a test dictate the code's shape.** Four separate module variables exist because "tests assert the exact shape of `getRunOptions()`".
8. **Nullable global audio.** `getAudio()` returns `AudioDirector | null` and is called 17 times as `getAudio()?.…`, although it always exists once Boot has run.
9. **Comments carry history.** "slice 11", "critic finding", "was 48 px" and similar are true today and confusing in six months. Some doc comments run 5–6 lines where a better name would do.
10. **Cryptic names in places** (`g`, `t`, `m`, `p`, `mid`, `opts`), which the project's own style rule forbids.
11. **Tests are flat and named after slices.** `tests/unit` has 45 files in one folder, and `tests/e2e` has helpers named `slice07Helpers.ts`, which says nothing to a new reader.
12. **Small leftovers.** Unused placeholder colours (`PLAYER_COLOR`, enemy `color`), already listed in roadmap Ideas. Unit tests assert them, so they stay until the owner decides (not part of this refactor).
13. **One character is hard-wired.** `PLAYER`, `PLAYER_ART` and `STARTING_WEAPON` are imported straight into `Player`, `PlayerController`, `WeaponSystem`, `GemSystem`, `PassiveSystem` and `BootScene`. A second character would mean touching all of them.

### Not a problem (deliberately not changing)

- Indexed `for` loops with `arr[i]!`. This is required by the no-allocation rule plus `noUncheckedIndexedAccess`.
- Counter polling for sounds. It is simple and deterministic. An event bus would add indirection for 3 events.
- Central `data/`. Balance tuning in one folder that mirrors `design-numbers.md` is worth more than co-location.
- The stack. Phaser 3.90 + TS strict + Vite + Vitest + Playwright is the right fit. No new dependencies.

---

## 3. Target structure

See [code-rules.md §2](code-rules.md#2-folder-structure). The file mapping:

| New location | Comes from |
|---|---|
| `app/` | `main.ts` config part → `gameConfig.ts`; new `sceneKeys.ts`, `textureKeys.ts`; `util/launchParams` + `systems/runOptions` → `launchOptions.ts`; `scenes/BootScene` |
| `run/` | `scenes/GameScene`; new `CombatSystem.ts` (overlap callbacks + `damageEnemy`); `rules/`: `runClock`, `runOutcome`, `runSummary`, `pauseState`; `runOverrides.ts` (all 6 test-flag modules merged) |
| `player/` | `entities/Player`, `systems/PlayerController`; `rules/`: `movement`, `health`, `hitGate`, `facing`. The player is "whichever character was chosen": it is built from a `CharacterDef` (`data/characters.ts`, R6b). Character-specific behaviour, when it comes, goes in `player/abilities/`. |
| `enemies/` | `entities/Enemy`, `systems/EnemySystem`, `systems/Spawner`; `rules/`: `enemyMotion`, `waveSchedule`, `spawnAccumulator` |
| `weapons/` | `WeaponLoadout.ts` + `BoltLauncher.ts` (split from `WeaponSystem`), `entities/Projectile`, `systems/OrbitBlades`, `systems/PulseEmitter`; `rules/`: `weaponStats`, `weaponMath`, `targeting`, `cooldown`, `orbitMath`, `hitList` |
| `progression/` | `entities/Gem`, `systems/GemSystem`, `systems/ProgressionSystem`, `systems/PassiveSystem`; `rules/`: `xpCurve`, `progression`, `upgradePicks`, `passives` |
| `feel/` | `systems/FeelSystem`, `systems/DamageNumberSystem`, `entities/DamageNumber`; `rules/feel` |
| `audio/` | `systems/AudioDirector`; new `RunAudioCues.ts` (from `GameScene.playEventSounds`); `rules/`: `sfxGate`, `crossfade`, `musicMixer`, `volumeControl` |
| `ui/` | `scenes/Hud`, `Menu`, `Begin`, `LevelUp`, `Pause`, `GameOver`, `SoundButton`; `rules/`: `hudText`, `beginInput` |
| `art/` | texture code from `BootScene`: `sheetTextures.ts`, `generatedTextures.ts`, `damageFont.ts`, `soundIcons.ts` |
| `shared/` | `util/rng`, `logic/pooling`, `Vec2` type, `poolRegistry.ts` (from `debug/debugStats`) |
| `debug/` | `DebugOverlayScene`, `bench`, `util/stats`; `testApi/` (split `testHooks`) |
| `data/` | unchanged |

---

## 4. Steps

Every step is **behaviour-preserving**. It leaves `npm run verify` green with **no test assertion changed**, and gets its own commit (with owner approval). Test files may change only their import paths and file locations. Steps that change code structure beyond moves (R4–R8) get a `/code-review` before their commit; mechanical steps (R1–R3, R9) are reviewed by reading the diff.

| # | Step | Size | Risk |
|---|---|---|---|
| **R1** | **Guard rails.** ESLint: ban Phaser in `rules/`, `data/` and `shared/` (keeping the `logic/` ban until R2); ban `debug/` imports outside `debug/`; ban `export default` in `src/`. Run `npm run bench` for a baseline. | S | Low |
| **R2** | **Move to feature folders.** Only `git mv` and import-path updates, no edits to logic. Move `registerPool` to `shared/poolRegistry.ts`. Merge the six flag modules into `run/runOverrides.ts`, keeping the same exported function names. Mirror `tests/unit/` into feature folders, move e2e helpers to `tests/e2e/helpers/` and rename them by purpose. Update the lint paths, code-overview, dev-plan §3 tree, CLAUDE.md layout line, the `phaser-patterns` skill and the agent prompts that name paths. | L (mechanical) | Low: the compiler catches every broken import |
| **R3** | **Name the keys.** `shared/sceneKeys.ts`, `shared/textureKeys.ts`, `shared/registryKeys.ts` (in `shared/`, not `app/`: every feature uses them, and features must not import `app/`). Replace every literal. | S | Low |
| **R4** | **Split `BootScene`.** Texture builders move to `art/`. Boot becomes: preload, call the builders, create audio, start the next scene. | M | Low (`state().art` tests cover it) |
| **R5** | **Split `GameScene`.** Extract `run/CombatSystem` (player contact, projectile hit, `damageEnemy`, kill → gem/boss), `audio/RunAudioCues` (counter polling), and HUD value refresh into `ui/Hud`. GameScene stays the composition root: creation order, frame order, pause, outcome. Target ≤ 250 lines. *Result: 424 → 335 lines. Loadout formatting moved to `Hud.showLoadout`; the per-frame `refreshHud` stays in the scene (it reads several systems). Pause and run end stay too (they drive the scene's own pause/launch); splitting them further would scatter the flow. Also `run/ScrollingGround`.* | M | **Medium**: collider order and update order must be identical. Seeded `state()` e2e comparisons are the safety net. |
| **R6** | **Split `WeaponSystem`.** `weapons/WeaponLoadout` (owned weapons, levels, modifiers, area-weapon dispatch) and `weapons/BoltLauncher` (projectile pool, range release, firing, targeting). The `state()`-only exporters move to `debug/testApi/state/`, which reads them through small public getters. *Result: `WeaponSystem` 403 → ~105 lines and keeps the per-frame dispatch (Orbit/Pulse are Phaser objects, the loadout has no Phaser); `WeaponLoadout` (no Phaser, unit tested) and `BoltLauncher`; `projectileArt` moved to the test hooks; a pick-time projectile-count check was added beside the blade check.* | M | Medium (bolt order and RNG-free targeting must stay identical) |
| **R6b** | **Character definition (prep for more characters).** New `data/characters.ts`: `CharacterDef { id, name, stats, art, startingWeapon }` and `CHARACTERS` with one entry (`wizard`) built from today's `PLAYER`, `PLAYER_ART` and `STARTING_WEAPON` (those exports stay, so tests are untouched). `Player`, `PlayerController`, the loadout, `GemSystem` and `PassiveSystem` get the def from GameScene instead of importing the globals. GameScene reads the chosen id from the registry (default `wizard`). No selection UI: that is a later feature. *Result: GameScene uses `DEFAULT_CHARACTER` directly (no registry key until a select screen exists: nothing would write it); Boot draws one texture per character (`CHARACTER_TEXTURE_KEYS`; the wizard keeps `player`). When the second character comes: its entries, the select screen, and the registry key.* | S | Low |
| **R7** | **Split `testHooks`.** `debug/testApi/`: `types.ts`, `install.ts`, `stepping.ts`, `commands.ts`, `state/{run,player,enemies,weapons,progression,feel,art,audio}.ts`. Replace nested ternaries and short names. `state()` output must stay byte-identical. *Result: 597 lines in one file → 7 files, largest 190 (types); state builders grouped in 3 files instead of 8 (most areas are a few lines).* | M | Low-medium (shape compared by the existing specs) |
| **R8** | **Launch options and audio access.** One `LaunchOptions` object instead of four globals. `getAudio()` becomes non-null after Boot (it throws if called earlier), which removes the 17 `?.` calls. **`tests/unit/runOptions.test.ts` asserts the old shape, so this step needs the owner's OK to change that test, or it is skipped.** *Result: `shared/launchOptions.ts` (in `shared/`, since `run/` reads it); the test became `tests/unit/shared/launchOptions.test.ts` with the same three checks (full-object `toEqual` on the new shape, defaults restored after each test) plus one for undefined values; its invincibility test moved unchanged to `tests/unit/run/runOverrides.test.ts`. `findAudio()` keeps a nullable accessor for the test hooks.* | S | Low |
| **R9** | **Readability pass.** Remove history from comments, shorten long doc comments, rename cryptic names, check file and function sizes against code-rules §5. *Result: history removed from comments; `runOverrides` comments rewritten (no repeated "currently only set by"); `Vec2` moved to `shared/vec2.ts` (also replaces the duplicate `MoveVector`); short names fixed in `launchParams`, `DebugOverlayScene`, `PlayerController`. Over the ~250-line soft limit: `GameScene` 342 (composition root), `AudioDirector` 288, `EnemySystem` 255; left as they are, each is one cohesive job.* | M | Low |
| **R10** | *Result: `test:soak` green; bench p95 0.9 / 1.3 ms (R1 baseline 1.1 / 1.7, same activity counts); QA smoke run: ship, no blocker/major; `verify` green with `--workers=2` (the default worker count timed out on page loads while the machine was under external load, also on the unchanged R3 commit).* **Close.** `npm run verify`, `test:soak`, `bench` (compare with R1; log in perf.md), one `qa-playtester` smoke run (menu → run → level-up → pause → end → restart). Update docs: code-overview rewritten to the new layout, decisions.md (feature-first layout, code-rules adopted), roadmap. | S | — |

**Order rationale.** Guard rails come first, so the move in R2 can't quietly break a boundary. The big mechanical move (R2) happens before any class split, so each split happens in its final folder and the diffs stay small. The risky splits (R5, R6) come after the cheap wins, so they are reviewed separately.

**Where this sits in the roadmap.** A new item "6b. Refactor" between Phase 6 and Phase 7. It runs in the main session in plan mode, not through `/slice`: there are no new acceptance criteria, and the existing tests are the spec.

---

## 5. Owner decisions

1. ~~Approve the **feature-first layout** (§3), or keep the current layer folders and only add sub-folders to `logic/`?~~ Approved.
2. ~~Allow changing `tests/unit/runOptions.test.ts` in R8?~~ Allowed.
3. ~~One commit per step or grouped?~~ One per step.
