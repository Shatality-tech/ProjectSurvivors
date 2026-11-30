# Code rules

The conventions every change to `src/`, `tests/` and `scripts/` follows. Read this before writing code. When a rule here and the code disagree, the rule wins and the code gets fixed (or the rule gets changed on purpose, with a line in [decisions.md](decisions.md)).

The goal of every rule: **a person who has never seen this repo can find the code for a feature in one folder, read a file top to bottom, and understand it without the git history.**

> **Status (2026-11-30):** §2 describes the layout as built (refactor 6b, then phase 9 turned `weapons/` into `skills/`).

---

## 1. Principles (in priority order)

1. **Correct and deterministic.** Same seed + same inputs = same run. Never trade this for anything below.
2. **Readable by a human.** Clear names, short files, one idea per file, obvious flow. Prefer boring and explicit over clever and compact.
3. **Easy to find.** Code lives in the folder named after the feature it belongs to.
4. **Fast enough.** Within the step-time budget (p95 ≤ 12 ms, [perf.md](perf.md)). Measure before optimising; optimise only hot paths.
5. **Small.** No abstraction until the second real user needs it. No framework, no ECS library, no DI container.

---

## 2. Folder structure

Feature-first: the top level of `src/` says what the game *is*, not which engine it uses. Inside a feature, pure game rules sit in `rules/`, apart from the Phaser code.

```
src/
  main.ts            Entry point: reads launch options, builds the Phaser game. Nothing else.
  app/               Game-wide wiring: URL parsing (launch params), BootScene.
  run/               One run: GameScene (composition root), run lifecycle, pause, outcome, combat (the one kill path).
  player/            Player sprite, PlayerController (input → velocity), movement/health/hit-gate rules.
  enemies/           Enemy sprite, EnemySystem (pool, chase, recycle), Spawner, wave rules.
  skills/            Skill loadout, SkillSystem, one module per skill kind (kinds/projectile, orbit, nova), stat pipeline, tag/targeting rules.
  progression/       Gems, XP and levels, level-up picks, passives.
  feel/              Hit flash, camera shake, damage numbers.
  audio/             AudioDirector (game-wide), run audio cues, mixer/gate/volume rules.
  ui/                HUD and every menu/overlay scene (Begin, Menu, LevelUp, Pause, GameOver, SoundButton).
  art/               Texture generation at boot (sheet frames, generated sprites, fonts, icons).
  data/              Typed content tables (numbers from design-numbers.md). One place to tune balance.
  shared/            Pure modules every feature may use: seeded RNG, pool registry, launch options, scene/texture/registry keys.
  debug/             Debug overlay, benchmark, test API (`window.__test`). Never imported by game code.
```

A feature folder looks like this:

```
skills/
  SkillLoadout.ts       Phaser-free class (PascalCase file = one exported class)
  SkillSystem.ts
  kinds/                One sub-folder per skill kind
    projectile/ProjectileLauncher.ts, Projectile.ts
    orbit/OrbitBlades.ts
    nova/NovaEmitter.ts
  rules/                Pure TS, no Phaser, unit tested
    skillStats.ts
    targeting.ts
    cooldown.ts
```

**Where does a new file go?**

| It is… | Put it in |
|---|---|
| A number a designer would tune | `data/<topic>.ts` |
| A new playable character | one entry in `data/characters.ts` (stats, art, starting skill); special behaviour in `player/abilities/` |
| A game rule (math, decision, state machine) with no Phaser | `<feature>/rules/` |
| A Phaser sprite, system or scene for one feature | `<feature>/` |
| A menu, overlay or HUD element | `ui/` |
| Used by 3+ features and Phaser-free | `shared/` |
| Only for tests, bench or the debug overlay | `debug/` |

**Characters.** `player/` is the hero the human controls, whichever character was chosen. Runtime code never imports one character's numbers directly: it gets a `CharacterDef` from GameScene. The same goes for anything else that could have several variants later (maps, enemy sets): pass the definition in, don't import a global.

If a feature folder grows past ~10 files, split it into sub-features (`skills/kinds/orbit/`), not into technical layers.

---

## 3. Dependency rules

Arrows mean "may import". Enforced by ESLint where marked.

```
main.ts → app → run → player, enemies, skills, progression, feel, audio, ui, art
                         ↓ (any feature may import any other feature's public file when it needs it)
                       data, shared
debug → anything            (nothing outside debug imports debug)    [lint]
```

1. **`rules/`, `data/` and `shared/` never import Phaser.** [lint] They are plain TypeScript and get unit tests.
2. **`rules/` never imports `data/`.** A rule takes numbers as arguments, so tests can feed any value. `data/` may import types from `rules/`.
3. **Game code never imports `debug/`.** [lint] Debug reads game state through public getters or the pool registry in `shared/`.
4. **No import cycles.** If two features need each other, one gets a callback or the shared type moves to the lower one.
5. **Scenes talk through their public methods** (`gameScene.chooseUpgrade(i)`), or through the registry for game-wide data. No reaching into another scene's private fields.

---

## 4. Naming

| Thing | Style | Example |
|---|---|---|
| Class, interface, type, enum | `UpperCamelCase` | `EnemySystem`, `SkillStats` |
| Function, method, variable, property | `lowerCamelCase` | `spawnOnRing`, `elapsedMs` |
| Module-level constant meant to stay fixed | `CONSTANT_CASE` | `RUN_LENGTH_MS`, `SKILLS` |
| File exporting one class | the class name | `EnemySystem.ts` |
| Any other file | `lowerCamelCase` | `skillStats.ts`, `sceneKeys.ts` |
| Folder | `lowercase`, one word if possible | `skills/`, `rules/` |
| Test file | source name + `.test.ts` / `.spec.ts` | `skillStats.test.ts` |

- **Names say what, with units.** `cooldownMs`, `speedPxPerSecond`, `radiusPx`, `angleRadians`. A bare `time` or `speed` is not enough when the unit is not obvious.
- **No one-letter or cryptic names** outside a short `for (let i …)` loop or a math formula. Not `g`, `t`, `m`, `p`, `mid`, `cfg`, `tmp`. Write `graphics`, `syntheticTimeMs`, `moveOverride`, `player`.
- **Booleans read as yes/no:** `isAlive`, `hasHit`, `runEnded`, `wantsMenu`.
- **Functions are verbs**, getters and pure queries are nouns: `fireAt()`, `kill()`; `activeCount()`, `level`.
- **Acronyms as words:** `hudText`, `xpToNext`, not `HUDText`, `XPToNext`.
- **No `I` prefix** on interfaces, no `Manager`/`Helper`/`Util` suffix unless nothing better exists.
- **One name per idea across the codebase.** If the data calls it `bolt`, the code doesn't also call it `missile`. Display names (e.g. "Fireball") live only in `data/`.

---

## 5. Files and functions

- **One main idea per file.** A class file exports that class (plus its small option/result types). A rules file exports a few related functions.
- **Soft limits:** file ~250 lines, function ~40 lines, ≤ 4 parameters (more → an options object, created once, not per frame). Over the limit is a smell to fix, not a hard error.
- **Order inside a class:** fields → constructor → public methods (in the order a reader meets them: lifecycle first, then actions, then queries) → private methods.
- **Order inside a file:** imports → exported types → constants → exported functions/classes → private helpers.
- **Named exports only.** No `export default`. No `export let` (export a getter function instead).
- **Magic strings and numbers are named.** Scene keys in `shared/sceneKeys.ts`, texture keys in `shared/textureKeys.ts`, registry keys in `shared/registryKeys.ts`; tuning numbers in `data/`. A literal key typed in two places is a bug waiting to happen.
- **Return early** instead of nesting. No nested ternaries; use `if` or a small function.
- **No dead code**, no commented-out code, no unused exports. Git keeps history.

---

## 6. TypeScript

- `strict` + `noUncheckedIndexedAccess` stay on. **Never `any`.** `unknown` + a check when the type is really unknown.
- `const` by default; `let` only when reassigned; `readonly` on fields and properties that never change after construction.
- `import type` for type-only imports.
- `interface` for object shapes, `type` for unions and aliases. String-literal unions (`'bolt' | 'orbit'`) instead of `enum`.
- Use `null` for "deliberately empty" (no target, no boss). Don't mix `null` and `undefined` for the same field.
- **Non-null `!`** only where the invariant is local and obvious (an index inside the loop bounds, a member created in the constructor). Elsewhere check and throw a clear error.
- **Casts (`as`)** only at Phaser boundaries (callback arguments, `body`, `getChildren()`), each one at the edge of the module, never `as unknown as` in the middle of logic without a comment saying why it is safe.
- Prefer parameter properties for injected dependencies: `constructor(private readonly enemies: EnemySystem) {}`.

---

## 7. Phaser rules

These come from Phaser's lifecycle and from bugs this project already hit. Details and API notes: the `phaser-patterns` skill.

**Scenes**
- A scene is **thin**: it creates its parts in `create()`, wires events, and delegates. Game rules go in `rules/`, per-entity behaviour in systems.
- **`create()` resets all per-run state.** Phaser reuses the scene instance on restart and does not rerun field initialisers.
- **Every listener added in `create()` is removed on `SHUTDOWN`** (`this.events`, `game.events`, camera, input). Use `this.events.once(SHUTDOWN, …)`.
- Listeners are `private readonly onThing = (…) => {}` arrow fields, so the same reference can be removed.
- Scene keys come from `shared/sceneKeys.ts`. Scene order in the game config is draw/input order; keep the comment explaining it.

**Frame order** (Arcade, `fixedStep`)
- Set velocities on `PRE_UPDATE` (physics integrates before `update()`). Hit checks on sprite positions run in `update()`.
- The creation order of colliders/overlaps is part of determinism. Never reorder them without a test proving the same seeded `state()`.

**Pooling** (CLAUDE.md rule 3)
- Preallocate in the constructor with two loops (create all, then release all). Spawn = take an inactive member + `enableBody`; release = `disableBody(true, true)` for physics sprites, `setActive(false).setVisible(false)` for body-less images.
- Every pool registers in the pool registry so the overlay and `state().pools` see leaks.

**Hot paths** (`update`, `PRE_UPDATE`, overlap callbacks)
- No allocation: no `new`, object/array literals, closures, spread, `map`/`filter`/`forEach`, string building. Reuse scratch objects (`private readonly scratch: Vec2`).
- Indexed `for` loops over arrays. Methods that allocate say so in their doc comment ("Allocates: `state()` only").

**Time and randomness**
- Game time only from the run clock. Never `time.now`, `Date.now()`, `performance.now()` in game code. Tweens are cosmetic only.
- Randomness only from `gameRng(stream)` (`shared/rng.ts`); a new kind of roll gets its own stream (next fixed index), so it can't shift existing seeded sequences. Phaser's camera shake using `Math.random()` internally is accepted (render only).

**Cross-system communication** (simplest first)
1. Direct call when one system owns the other (`GameScene` → `skills.update()`).
2. A callback passed in the constructor when a lower system must report up (`onEnemyHit`).
3. Counters polled once per frame for cosmetic reactions (sounds). Don't add a general event bus unless the polling list grows past a handful.

---

## 8. Comments and docs

- **Every exported function, class, type and non-obvious field gets a short `/** doc */`**: what it does, units, edge cases, what it throws. One to three lines is normal.
- **Comment the why, not the what.** Phaser quirks, ordering that matters for determinism, performance choices, the bug a line prevents.
- **No history in code.** No "slice 11", "critic finding", "was 48 px", "owner request". That belongs in `decisions.md` and the commit message. A comment must still be true and useful after the history is forgotten.
- Keep comments short. If a comment needs a paragraph, the code probably wants a better name or a smaller function.
- Update [code-overview.md](code-overview.md) when a module, entity or key mechanism is added, moved, renamed or removed.

---

## 9. Errors

- Programmer errors (bad index, unknown id, impossible state) **throw** `Error` / `RangeError` / `TypeError` with a message naming the value: `` `Skill not owned: ${id}` ``.
- Throw at setup or pick time, not mid-frame, when you can (e.g. check the blade pool size when the skill levels up).
- Normal game outcomes (pool full, no target) return `null` / `-1` / `false`, documented in the doc comment. They never throw.

---

## 10. Tests and debug code

- `tests/unit/` mirrors `src/` folders (`tests/unit/skills/skillStats.test.ts`). `tests/e2e/` holds one spec per feature; shared helpers in `tests/e2e/helpers/`, named for what they do, not for a slice number.
- Test names start with the AC id they cover (`AC-2: …`). See CLAUDE.md "Testing rules".
- Test-only switches (invincible, spawning off, skill flags, move override…) live in **one** module, `run/runOverrides.ts`, read by game code as plain state. No `if (test)` anywhere.
- `debug/` reads game state; it never changes game rules. The `state()` builders live in `debug/testApi/state/`, one file per area.
- A refactor never changes test assertions. If a test must change shape, stop and ask.

---

## 11. Before you hand off a change

- [ ] Files are in the right folder (§2) and named per §4.
- [ ] No new magic strings; no allocation in hot paths; no `Math.random`/wall clock.
- [ ] Every new export has a doc comment; no history comments.
- [ ] `npm run verify` green. Bench re-run if a hot path changed.
- [ ] `code-overview.md` and `decisions.md` updated if structure or a decision changed.
