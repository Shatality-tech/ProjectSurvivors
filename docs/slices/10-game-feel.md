# Slice 10: Game feel: hit flash, screen shake, damage numbers (Phase 6, part 1 of 3)

## Goal

Make hits readable and punchy with no assets: enemies flash white when hit, the camera shakes when the player is hurt, and pooled damage numbers float up from every hit. Flash and numbers run on the run clock; the shake runs on Phaser's frame delta (`FRAME_MS` under `step()`). All effects freeze with the pause and stay deterministic under `step()`.

Proposed Phase 6 split (like Phase 5): **10 game feel** (this slice, code only) · **11 art** (sprites, ground tile, UI, from the sources the owner names) · **12 audio + phase close** (SFX, music, `test:soak`, `bench`, roadmap item 6 checked).

## Acceptance criteria

Common e2e setup unless stated: `/?test=1&seed=1`, `ready`, `setSpawning(false)`, `setPickup(false)`, player idle at (0, 0). Numbers go in `data/feel.ts` (new) and `docs/design-numbers.md` §8 (new).

**AC-1: Effect math (pure, unit).** In `logic/feel.ts`:
- `formatDamage(amount)`: rounded to the nearest integer, at least `1`: `10` → `'10'`, `11.000000000000002` (Might L1 on 10) → `'11'`, `19.5` → `'20'`, `0.3` → `'1'`.
- `damageNumberOffset(ageMs, lifetimeMs, risePx)` with `(age, 600, 30)`: rises linearly from `0` to `-30` px (up) over `600` ms; clamped at `-30` after (and `0` for negative age).
- `damageNumberAlpha(ageMs, fadeStartMs, lifetimeMs)` with `(age, 300, 600)`: `1` until `300` ms, then linear to `0` at `600` ms; `0` after.
- `isEffectActive(startMs, durationMs, nowMs)`: true for `startMs ≤ nowMs < startMs + durationMs`.
- Pool choice: the first free slot; when all 60 are busy, the oldest (lowest `spawnOrder`), reusing `findOldestActive` from `logic/pooling.ts` (already unit tested). The "first free slot" half is covered by the AC-3 e2e cases.

**AC-2: Enemy hit flash (e2e).** `state().feel.flashing` = number of active enemies whose sprite currently has the white tint fill (`enemy.tintFill === true`: the visible state, not the bookkeeping).
- A brute spawned at (100, 0) (survives one 10-dmg bolt), Bolt on: step frame by frame until its HP drops; on that frame `flashing === 1`; `step(100)` later (no further hit possible: Bolt cooldown 800 ms) `flashing === 0`. The window is 80 ms of run clock from the run-clock time when the hit landed (Bolt hits land during physics, before the clock advances, so they end one frame earlier than Orbit/Pulse hits; tests must not depend on that frame).
- Each new hit restarts the 80 ms window: brute at (60, 0), Pulse not owned; step frame by frame until the Bolt hit (time E); then `setUpgradePool(['pulse'])`, `grantXp` to the next level, pick the Pulse card, and step frame by frame until the brute's HP drops again (Pulse fires as soon as an enemy is in range, so 1-2 frames later, time P). At the first frame with `elapsedMs >= E + 80` `flashing === 1` (the Bolt flash alone would be over: it starts at the pre-advance clock time); at `elapsedMs >= P + 100` `flashing === 0`. *(Corrected 2026-11-30, owner approved: the original "≥ E + 100 and < P + 60" was impossible because Pulse lands 17 ms after the Bolt.)*
- A flashing enemy that dies and is respawned from the pool does not flash (tint cleared on spawn): kill a walker with a Bolt, `setWeapons(false)`, `spawn` a walker (it takes the freed slot) → `flashing === 0`.
- While paused (Esc), `flashing` stays as it was (run clock stopped); after resume the window finishes. Esc takes effect on the next step, so the test presses Esc within 3 frames of the hit, steps once, then compares readings taken after that pause frame.
- Look (white tint fill): manual / QA.

**AC-3: Damage numbers (e2e).** Pool `damageNumbers` with `total === 60` in `state().pools`; `state().feel.damageNumbers` = active count; `state().feel.lastDamageText` = text of the newest one; `state().feel.newest` = `{ y, alpha }` of the most recently shown number while it is active, else `null`.
- One Bolt hit on a brute (10 dmg) → 1 active, `lastDamageText === '10'`; after `600` ms of run clock it is released (active 0).
- Pulse L1 hitting 5 walkers in range at once (Bolt off: `setWeapons(false, 'bolt')`) → 5 active.
- More than 60 hits in one frame: take Pulse with no enemies around (it stays ready), Bolt off, `setInvincible(true)`, spawn 70 walkers within 80 px of the player, `step(17)` once → kills rose by >= 61 on that frame (Pulse 12 dmg kills a 10 HP walker, so each kill is one shown number), active `=== 60`, pool total `60`, no console errors.
- Paused: numbers don't move or fade: read `newest` right after a hit, press Esc, `step(500)` → `newest` unchanged; Esc again to resume, `step(400)` → `y` smaller (higher on screen) than before and `alpha < 1`.
- Restart after GameOver → active `0`, total `60`.
- Readability, size, colour (white, 14 px, black stroke; boss hits yellow `0xffd84a`): manual / QA.

**AC-4: Screen shake (e2e).** `state().feel.shaking` (camera shake in progress).
- `setInvincible(false)`, `setWeapons(false)`, walker spawned on the player, `step(17)` → player HP dropped and `shaking === true`; `step(250)` later → `shaking === false` (the shake lasts 200 ms; the next walker hit can only land 500 ms after the first, because of the hit window).
- No shake without damage: fresh run, `setInvincible(true)`, walker on the player, `step(100)` → `shaking === false`.
- The run ending stops the shake: `setInvincible(false)`, `setWeapons(false)`, a brute on the player (15 dmg per 500 ms), step in 100 ms chunks until GameOver (`died`) → `shaking === false` on the GameOver frame (camera steady under the end overlay).
- Shake moves only the render, not the scroll or physics: during a shake `state().camera` equals the camera before the hit and `state().player` x/y are unchanged (player idle).
- Any pause (level-up, Esc, blur) stops the shake, so the world doesn't sit offset under the overlay: hit as in the first case, `grantXp` to the next level, `step(17)` → `overlay === 'levelUp'` and `shaking === false`.
- Feel (strength 0.006 ≈ 6 px horizontally, 3 px vertically; the HUD shakes with the world because Phaser shakes the whole camera): manual / QA.

**AC-5: No change to game rules.** All existing unit, e2e and soak tests pass unchanged; the seeded balance e2e (level range at 2:30) gives the same result as before this slice (effects never touch RNG, physics or the run clock).

**AC-6: Performance.** The bench adds damage numbers: every bench hit (bolts, Orbit, Pulse) shows a number, so the pool runs full (60 active) during timed frames; `BenchResult.damageNumbers` = minimum active after each timed step. e2e `bench({ frames: 30 })`: `damageNumbers ≥ 50`. `npm run bench` p95 ≤ 12 ms logged in `docs/perf.md` (manual, main session).

## Test plan

| AC | Unit (Vitest) | E2E (Playwright, prod build) | Manual / QA |
|---|---|---|---|
| AC-1 | `tests/unit/feel.test.ts` | | |
| AC-2 | | `tests/e2e/feel.spec.ts` flash cases | white flash visible |
| AC-3 | `data/feel` validation | `feel.spec.ts` number cases | readable over the field and crowds |
| AC-4 | | `feel.spec.ts` shake cases | shake strength feels right, not nauseating |
| AC-5 | | existing suites, unchanged | |
| AC-6 | | bench 30 frames | `npm run bench` in perf.md |

## Out of scope

- Any art or audio asset (slices 11, 12). Death particles, knockback, hit-stop, player hurt sound.
- A setting to turn shake off (Post-MVP: settings/volume).
- Level-up/pickup effects; Ideas list items.

## Open questions

1. **Phase 6 split.** 10 game feel (this) → 11 art → 12 audio + phase close (`test:soak`, `bench`, roadmap check). OK?
2. **Asset sources for slices 11 and 12.** CLAUDE.md says to use only sources you name. Which ones? Suggestion from dev-plan §6: art from one Kenney pack family (CC0), SFX generated with jsfxr / sfxr.me (owned) or Kenney audio (CC0), music CC0 or AI-generated (you pick the tool and keep its terms). Will you download the files into the repo yourself, or should I fetch them from URLs you give? (Needed before slice 11, not for this slice.)
3. **Effect numbers.** Flash 80 ms white tint fill; damage numbers rise 30 px over 600 ms, fade in the second half, white 14 px with black stroke, boss hits yellow; shake 200 ms at 0.006 on player hit, 400 ms at 0.012 on boss kill; no shake on enemy hits. OK, or change any?
4. **Damage numbers for Orbit/Pulse spam.** Every hit shows a number (pool of 60, oldest reused, as design-numbers §6 says). Alternative: no numbers for Orbit hits to cut clutter. Which?
5. **Player hurt feedback.** Keep today's 50% alpha blink during invulnerability and add the shake only (no red tint). OK?

All five answered by the owner (2026-11-30): approved as proposed. Q2: owner approved Kenney.nl (CC0) for art, SFX generated by a script in the repo, music from Kenney or OpenGameArt (CC0 only, per file); Claude fetches the files in slices 11–12 and shows previews before committing. Q4: every hit shows a number.

## Changes after approval (found while planning)

- **No boss-kill shake.** A boss kill ends the run on that frame and `endRun` pauses Game, which freezes the camera mid-shake (offset stuck under the Victory overlay). The same holds for the hit that kills the player. So `endRun` stops any shake, and the boss kill gets none. AC-4 updated.
- **AC-1 pool choice** reuses `findOldestActive` (spawn order) instead of a new function.
- **Critic round (2026-11-30)**, all findings taken: `state().feel.newest` so the AC-3 pause case is testable; concrete scenarios for "a new hit restarts the flash" (Bolt then Pulse) and the >60 overflow (one-frame Pulse kill of 70 walkers, kills delta >= 61); `flashing` counts the visible tint (`tintFill`), so a missing tint call fails the tests; any pause stops the shake too (a level-up right after a hit is common); font cell sized from the measured glyph; AC-1 signatures match the plan; SHUTDOWN `stopShake` dropped (Phaser destroys the camera first).
- **Damage numbers use a BitmapText digit font generated at boot**, not `Text`: every `Text.setText` redraws a canvas and re-uploads a texture, and with a full pool almost every hit reuses a slot. See plan.

## Implementation plan

### Order of work
1. `data/feel.ts` + design-numbers §8 → 2. `logic/feel.ts` (AC-1) → 3. digit font in `BootScene` → 4. `entities/DamageNumber.ts` + `systems/DamageNumberSystem.ts` → 5. `systems/FeelSystem.ts` (flash, shake) → 6. wire into `GameScene` (hit path, contact path, `update()`, `endRun`, SHUTDOWN) and `Enemy.spawn` → 7. `state().feel` in `debug/testHooks.ts` → 8. bench (`BenchResult.damageNumbers`, `scripts/bench.mjs` fails below 50).

### Data: `src/data/feel.ts` (new)
```ts
/** Game-feel numbers (design-numbers §8). Times are run-clock ms except the shake (see FeelSystem). */
export const FEEL = {
  flashMs: 80,
  flashColor: 0xffffff,
  damageNumberPoolSize: 60,
  damageNumberLifetimeMs: 600,
  damageNumberFadeStartMs: 300,
  damageNumberRisePx: 30,
  damageNumberColor: 0xffffff,
  damageNumberBossColor: 0xffd84a,
  damageNumberFontPx: 14,
  hurtShakeMs: 200,
  hurtShakeIntensity: 0.006,
} as const;
```
Unit test (`tests/unit/feel.test.ts`, data part): all values finite and > 0, fade start < lifetime, pool size 60 (design-numbers §6).

### Logic: `src/logic/feel.ts` (new; no Phaser, no `data/` import, constants passed in)
- `formatDamage(amount: number): string` → `String(Math.max(1, Math.round(amount)))`.
- `damageNumberOffset(ageMs, lifetimeMs, risePx): number` → `-risePx * clamp(ageMs / lifetimeMs, 0, 1)`.
- `damageNumberAlpha(ageMs, fadeStartMs, lifetimeMs): number` → 1 before fade start, linear to 0 at lifetime, 0 after.
- `isEffectActive(startMs, durationMs, nowMs): boolean`.
AC-1 numbers (600 / 300 / 30) are the arguments the tests pass.

### Digit font (`BootScene`)
Generate a texture `damage-digits` once with `this.textures.createCanvas('damage-digits', 10 * cellW, cellH)`: draw `0123456789` one glyph per cell, `bold 14px monospace`, black stroke (line width 3) then **white** fill (so `setTint` can colour boss numbers yellow), then `refresh()`. Register with `this.cache.bitmapFont.add('damage', Phaser.GameObjects.RetroFont.Parse(this, config))` where config is a `RetroFontConfig` (image `damage-digits`, cell width/height, chars `0123456789`, charsPerRow 10, zero offset/spacing; check the exact fields in `phaser.d.ts`). Cell width from `ctx.measureText('0').width + lineWidth + 2`, rounded up (bold 14 px monospace + 3 px stroke is ~12 px wide; a fixed 10 px cell clips), height ~20 px; draw centred (`textAlign 'center'`, `textBaseline 'middle'`) with a 1 px transparent gutter so LINEAR sampling doesn't bleed neighbours; close the gaps with a negative `setLetterSpacing` on the BitmapText. Only digits are needed: `formatDamage` yields nothing else. `RetroFontConfig` marks every field required, including the quoted keys `"offset.x"`, `"offset.y"`, `"spacing.x"`, `"spacing.y"` and `lineSpacing`: pass them all. The Canvas renderer ignores tints (no flash, no yellow); the game runs WebGL.

Why not `Text`: `Text.setText` redraws its canvas and re-uploads a WebGL texture on every change, and with a full pool nearly every hit reuses a slot with a new string. `BitmapText.setText` only rebuilds quads (it allocates small arrays in `GetBitmapTextSize` when the text changes: Phaser-internal, and a same-string `setText` returns early; logged in decisions).

### Entity: `src/entities/DamageNumber.ts` (new)
`class DamageNumber extends Phaser.GameObjects.BitmapText` (font `damage`, origin 0.5, depth 5: above enemies and gems, below the HUD at 100+). Fields `startMs`, `startY`, `spawnOrder`. `show(x, y, text, tint, startMs, spawnOrder)` sets text, position, tint, alpha 1, `setActive(true).setVisible(true)`; `release()` = `setActive(false).setVisible(false)`. Body-less, like `Gem`.

### System: `src/systems/DamageNumberSystem.ts` (new)
- Constructor builds `FEEL.damageNumberPoolSize` numbers once (plain array, `scene.add.existing`), all released; `registerPool({ name: 'damageNumbers', ... })`.
- `show(x, y, amount, isBoss, nowMs)`: first inactive slot, else `findOldestActive(members)`; text from a lazily filled `string[]` cache indexed by the rounded value (no new string per hit; values ≥ 10000 call `formatDamage` directly).
- `update(nowMs)`: per active number `age = nowMs - startMs`; `age >= lifetime` → release; else `y = startY + damageNumberOffset(...)`, `alpha = damageNumberAlpha(...)`. No allocation.
- `activeCount()`, `totalCount()`, `lastText` (text of the latest shown number, `''` at run start), `destroy()`.

### System: `src/systems/FeelSystem.ts` (new)
Owns flash bookkeeping and the hurt shake; holds the main camera and the `EnemySystem`.
- `flashEnemy(enemy, nowMs)`: `enemy.flashStartMs = nowMs; enemy.setTintFill(FEEL.flashColor)`.
- `update(nowMs)`: loop `enemies.members()` (151, no allocation); an active enemy with `flashStartMs >= 0` whose effect is over gets `clearTint()` and `flashStartMs = -1`.
- `flashingCount()`: active enemies with `tintFill === true` (the visible state; for `state()`).
- `hurtShake()`: `camera.shake(FEEL.hurtShakeMs, FEEL.hurtShakeIntensity)`.
- `stopShake()`: `camera.shakeEffect.reset()` (check the API; goal: offset 0, `isRunning` false).
- `get shaking()`: `camera.shakeEffect.isRunning`.
Shake timing is Phaser's effect (frame `delta`, `FRAME_MS` under `step()`; stops while Game is paused). It is render-only: Phaser offsets the camera matrix with `Math.random()` internally and never touches scroll, physics or `gameRng()`, so determinism holds. Never use `gameRng()` for effects: it would shift the spawn stream.

### Enemy (`entities/Enemy.ts`)
Add `flashStartMs = -1`. In `spawn()`: reset it to -1 and `clearTint()` (a reused slot never starts white). A recycle beyond R (same life) keeps the flash; harmless.

### GameScene wiring
- `create()`: after `EnemySystem`, `this.feel = new FeelSystem(this.cameras.main, this.enemies)` and `this.damageNumbers = new DamageNumberSystem(this)`. SHUTDOWN: `this.damageNumbers.destroy()` (drops the array; the display list already destroyed the objects, harmless). No `stopShake` there: the CameraManager destroys the camera first.
- `damageEnemy(enemy, amount)`: after the existing guard and **before** `takeDamage` (a kill releases the sprite): `damageNumbers.show(enemy.x, enemy.y - enemy.def.radius, amount, enemy === this.enemies.boss, now)` and `feel.flashEnemy(enemy, now)`, with `now = this.clock.elapsedMs`. A killed enemy's flash doesn't matter; `spawn()` clears it.
- `onEnemyContact`: `if (this.player.tryDamage(...)) this.feel.hurtShake();` then `checkOutcome()` as today.
- `update()`: after `updateAreaWeapons` and its `runEnded` return: `feel.update(now)` and `damageNumbers.update(now)`. Frozen while paused (no `update()`).
- `pauseRun()` (after the pause is accepted) and `endRun()`: `feel.stopShake()`. Numbers and flashes stay frozen under the end overlay (they show the final blow); QA judges the look.

### `state().feel` (`debug/testHooks.ts`)
Top level: `feel: { flashing: number; damageNumbers: number; lastDamageText: string; newest: { y: number; alpha: number } | null; shaking: boolean } | null` (`newest` from `DamageNumberSystem.newest()`: the last shown number if still active) (null before `ready`). The pool appears in `state().pools` via `registerPool`.

### Bench (`debug/bench.ts`, `scripts/bench.mjs`)
Bench hits already go through `damageEnemy`, so numbers and flashes need no bench code. Add `damageNumbers` (minimum active after each timed step) to `BenchResult`; `scripts/bench.mjs` fails if it is below 50; the e2e bench spec asserts `≥ 50`. Main session logs `npm run bench` in perf.md.

### Docs (main session, step 8)
design-numbers §8, code-overview (new modules, digit font, `state().feel`), decisions (BitmapText digits incl. the setText allocation note; Phaser shake is render-only `Math.random`; no boss shake; shake stopped on any pause and on run end), roadmap (Phase 6 split; item 6 stays open until slice 12).

### Risks
- `RetroFontConfig` fields or `shakeEffect.reset` may differ in 3.90: implementer checks `phaser.d.ts` and reports deviations.
- Canvas glyph metrics in headless Chromium: cells must not clip (QA screenshot).
- Bench p95: ~60 BitmapText objects plus tint changes on up to 300 sprites; expected small, measured in AC-6.

## Report
**Status:** DONE · **Date:** 2026-11-30

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/feel.test.ts: 16 "AC-1: ..." cases (formatDamage, offset, alpha, isEffectActive, oldest-slot reuse) | pass |
| AC-2 | tests/e2e/feel.spec.ts: 5 "AC-2: ..." cases (hit frame, restart by Pulse, respawn, frozen under Esc); feel.test.ts "AC-2: flash lasts 80 ms in white" | pass; look: QA pass (white disc) |
| AC-3 | feel.spec.ts: 8 "AC-3: ..." cases (pool 60, release at 600 ms, rise/fade, 1:1 font scale, 5 numbers, >60 overflow, pause freeze, restart); feel.test.ts data cases | pass; readability: QA pass |
| AC-4 | feel.spec.ts: 6 "AC-4: ..." cases (200 ms shake, no damage no shake, run end, level-up and Esc stop it, scroll/player unchanged); feel.test.ts "AC-4: hurt shake lasts 200 ms at 0.006" | pass; shake feel: manual, not checked (stepped screenshots can't capture it) |
| AC-5 | all existing suites unchanged | pass (verify 230/230 e2e, test:soak 2/2; balance soak level 10, won) |
| AC-6 | tests/e2e/bench.spec.ts "AC-6: bench({ frames: 30 }) keeps the damage number pool nearly full..."; `npm run bench` | pass; p95 1.30 / 1.90 ms (none / arcade), numbers 60, logged in perf.md |

**Done vs plan:** as planned, plus after review: the BitmapText uses the RetroFont's own size (1:1), letter spacing goes from BootScene to DamageNumber via the game registry, and `state().feel.newest.fontScale` was added for the regression test.
**Problems:**
- Planning: a boss-kill shake would freeze mid-offset under the Victory overlay (Game pauses on the end frame) → dropped; the shake also stops on any pause. Owner approved with the plan.
- Critic: 4 MAJOR testability gaps (no `newest` y/alpha, no restart scenario, flash counted from bookkeeping, overflow could pass without overflowing) → all fixed in the spec before tests were written.
- Implementer stopped on AC-2 "restart" e2e: spec asked for a frame ≥ E+100 and < P+60, which is impossible because Pulse lands 17 ms after the Bolt → owner approved changing the assertion to "first frame ≥ E+80 still flashing"; spec corrected.
- Code review (important): numbers were drawn at 14 / measured cell width (~1.08 scale, blurred) → regression test first, then fixed. Nit: font-dependent spacing → spacing derived from the measured cell. Main session checked the "10" glyphs in a screenshot after the fix.
- QA: no BLOCKER/MAJOR; verdict SHIP.
**Open:**
- MINOR (QA): 14 px numbers are small on large screens; yellow boss numbers are hard to spot behind enemies (added to roadmap Ideas). The HUD shakes with the world (accepted by design).
- Not verified: shake strength and feel in real-time play, blur pause during a shake, the frozen look under the Esc overlay. The Canvas renderer would show no flash or yellow tint (the game runs on WebGL).
