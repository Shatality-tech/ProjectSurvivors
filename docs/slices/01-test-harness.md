# Slice 01: Test harness (Phase 0b)

## Goal

Make the game steppable and observable from tests: a logic-owned run clock, `window.__test` with deterministic whole-frame `step()`, a URL seed feeding a seeded RNG, and a debug overlay. Every later phase's e2e tests stand on this.

## Acceptance criteria

**AC-1: Whole-frame stepping.**
Given the production build opened at `/?test=1&seed=1` and `__test.ready === true`,
then `state().frames === 0` and `state().elapsedMs === 0`;
when `step(1000)`, then `frames === 60` and `elapsedMs === 1000`;
when then `step(500)`, then `frames === 90` and `elapsedMs === 1500`;
when then `step(10)` (rounds to 1 frame), then `frames === 91` and `elapsedMs === 1517`.
The run clock (pure logic) also counts whole frames from real-time deltas: 60 calls of `1000/60` ms → 60 frames; 144 calls of `1000/144` ms → 60 frames; one call of `1000` ms → 60 frames; `elapsedMs === Math.round(frames * 1000 / 60)` (1 frame → 17, 2 frames → 33); a negative or non-finite delta throws.

**AC-2: Same seed, same run.**
Given two separate page loads of `/?test=1&seed=7`, when each waits for `ready` and calls `step(5000)`, then the two `state()` objects are deep-equal and report `seed === 7`.
Seed parsing: `seed=42` → 42; missing, `abc`, `-5`, `3.5` or `> 4294967295` → 1. `test` is on only for `test=1`.
RNG: the same seed gives the same first 100 values; seeds 1 and 2 give different sequences; `int(min, max)` stays within `[min, max]` inclusive over 10 000 draws.

**AC-3: Focus and visibility don't move time.**
Given `ready` and `step(1000)` (frames 60), when the page fires `blur`, `focus`, and `visibilitychange` to hidden and back to visible, and two animation frames pass, then `frames` is still 60; a following `step(1000)` gives 120.

**AC-4: Hooks only where allowed.**
Given the production build, when opened at `/` then `window.__test` is `undefined`; when opened at `/?test=1` then `window.__test` is defined and becomes `ready`. Neither load logs a console error. (Dev server exposure without `?test=1`: manual / QA.)

**AC-5: `setMove` sets the move override.**
Given `ready`, when `setMove(1, 0)` then `state().move` is `{ x: 1, y: 0 }`; when `setMove(0, 0)` then `{ x: 0, y: 0 }` (override cleared). `setMove(NaN, 0)` throws and leaves `move` unchanged. Nothing reads it yet; the Phase 1 player will.

**AC-6: Debug overlay.**
Given `/?test=1`, then `state().overlayVisible === true`; when the backtick key (`` ` ``) is pressed and `step(17)` runs one frame, then `overlayVisible === false`; pressed again plus one frame, `true`. The overlay shows FPS, `frames`, elapsed time, entity count and pool sizes ("none" until Phase 2), refreshed every 15 frames. Content and legibility: manual / QA.

**AC-7: Step cost measured.**
Given an empty Game scene, `step(60000)` (3600 frames) completes with `frames === 3600`; its wall time, measured from the Playwright side and including the GPU work (the `step` call plus a following `state()` round trip, since WebGL commands drain asynchronously), is printed by the test and logged in `docs/perf.md` (date, commit, machine, ms). Must be ≤ 5 s; the test asserts frames only, the 5 s check is manual.

## Test plan

| AC | Unit (Vitest) | E2E (Playwright, prod build) | Manual / QA |
|---|---|---|---|
| AC-1 | run clock: deltas, rounding, invalid input | step(1000/500/10) | |
| AC-2 | seed parsing, RNG sequence/range | two page loads, deep-equal `state()` | |
| AC-3 | | blur/focus/visibility events + 2 RAFs | |
| AC-4 | | `/` vs `/?test=1`, console errors | dev server without `?test=1` exposes `__test` |
| AC-5 | | setMove / state().move, NaN throws | |
| AC-6 | | backtick toggle via `state().overlayVisible` | overlay text readable, values update |
| AC-7 | | step(60000) timing printed | number copied to `docs/perf.md` |

## Out of scope

- Hooks for systems that don't exist yet: `seed(n)` at runtime, `spawn`, `grantXp`, `setInvincible`, `pickUpgrade`. Each arrives with the phase that builds its system (`seed(n)` with Phase 2 restart).
- `state()` fields for player, enemies, kills, level, paused, run result (added as those systems arrive).
- Pause mechanism (Phase 4), benchmark mode `?bench=1` (Phase 2), stripping hooks from prod (post-MVP).

## Decisions (owner approved 2026-11-29)

1. **Ready timing.** Phaser calls a new scene's `update` in the same game step as its `create`, with a real-time delta measured before the run started. The Game scene skips the run-clock advance on that first update; with `?test=1` the hooks sleep the RAF loop synchronously when the Game scene's `create` event fires. So `frames === 0` at `ready`, deterministically.
2. **Dev server without `?test=1`.** Hooks exist, but the loop keeps running until the first `step()` call, which puts it to sleep (reload to play again).
3. **Overlay.** Shown by default in dev and with `?test=1`; not created in production without `?test=1`. Backtick toggles it.
4. **Render only the last stepped frame** (owner, after AC-7 first measured 5.5–6.3 s for `step(60000)` with every frame rendered on headless SwiftShader). `step(ms)` runs `game.headlessStep(t, FRAME_MS)` (update, no render; public and typed in 3.90) for all frames but the last, and `game.step(t, FRAME_MS)` for the last, so the canvas shows the current state.

## Implementation plan

Read the `phaser-patterns` skill first. Phaser 3.90 facts verified in `node_modules/phaser/src`: `SceneManager.update` runs `processQueue()` (which calls `create`, sets status RUNNING, emits scene `create`) and then steps every running scene in the same call; `TimeStep.sleep()` stops RAF; `Game.onHidden/onVisible/onBlur/onFocus` call `loop.pause/resume/blur/focus`, none of which wake a sleeping loop; `Game.step(time, delta)` passes `delta` to scenes and Arcade's fixed-step accumulator unchanged.

### Files

| File | New/changed | Content |
|---|---|---|
| `src/logic/runClock.ts` | new | pure run clock |
| `src/util/rng.ts` | new | seeded RNG (mulberry32) + game-wide instance |
| `src/util/launchParams.ts` | new | URL parsing |
| `src/systems/moveInput.ts` | new | move override store (Phase 1 player reads it) |
| `src/debug/debugStats.ts` | new | registry of pool counters for the overlay |
| `src/debug/DebugOverlayScene.ts` | new | overlay scene |
| `src/debug/testHooks.ts` | new | `window.__test` install + `TestApi` type + `declare global` |
| `src/scenes/GameScene.ts` | new | owns the run clock; placeholder title text |
| `src/scenes/BootScene.ts` | changed | `create()` only does `this.scene.start('Game')` |
| `src/main.ts` | changed | parse params, seed RNG, build game, install hooks, overlay |

### Interfaces

```ts
// src/logic/runClock.ts  (no Phaser)
export const FRAME_MS = 1000 / 60;
export interface RunClock {
  readonly frames: number;      // integer
  readonly elapsedMs: number;   // Math.round(frames * 1000 / 60)
  /** Adds deltaMs to an accumulator and ticks whole frames; returns frames ticked. Throws RangeError on negative / non-finite. */
  advance(deltaMs: number): number;
}
export function createRunClock(): RunClock;
```
`advance` loops `while (acc >= FRAME_MS - 1e-6) { frames++; acc -= FRAME_MS; }` and clamps `acc` to ≥ 0 after the loop (the epsilon absorbs float drift, so 144 × `1000/144` gives exactly 60). No pause yet (Phase 4).

```ts
// src/util/rng.ts
export interface Rng {
  readonly seed: number;
  next(): number;                       // [0, 1)
  int(min: number, max: number): number; // inclusive, integers
  float(min: number, max: number): number; // [min, max)
}
export function createRng(seed: number): Rng;  // seed normalised with >>> 0
export function setGameSeed(seed: number): void; // replaces the game-wide instance
export function gameRng(): Rng;                  // the game-wide instance (default seed 1)
```

```ts
// src/util/launchParams.ts
export interface LaunchParams { test: boolean; seed: number }
/** `test` only for test=1. seed: decimal integer string in [0, 4294967295] (regex /^\d+$/), else 1. */
export function parseLaunchParams(search: string): LaunchParams;
```

```ts
// src/systems/moveInput.ts
export interface MoveVector { x: number; y: number }
/** Throws TypeError if x or y is not finite; state unchanged then. (0,0) clears. */
export function setMoveOverride(x: number, y: number): void;
/** Returns the live module-level object (no allocation); {0,0} when cleared. */
export function getMoveOverride(): Readonly<MoveVector>;
```

```ts
// src/debug/debugStats.ts
export interface PoolStat { name: string; active: () => number; total: () => number }
export function registerPool(stat: PoolStat): void;   // Phase 2 uses it; nothing registers yet
export function getPools(): readonly PoolStat[];
```

```ts
// src/scenes/GameScene.ts — key 'Game'
export class GameScene extends Phaser.Scene {
  clock!: RunClock;        // created in create()
  // private skipNextUpdate = true; set in create(), cleared by first update()
  create(): void;          // clock = createRunClock(); skipNextUpdate = true; title text
  update(_t: number, delta: number): void; // if skipNextUpdate: clear and return; else clock.advance(delta)
}
```
Recreating the clock in `create` keeps a future `scene.restart()` correct.

```ts
// src/debug/DebugOverlayScene.ts — key 'DebugOverlay'
```
Launched from `GameScene.create` via `this.scene.launch('DebugOverlay')` only when the registry flag `showOverlay` is true (set by main.ts); registered in the game config always (unused scene costs nothing). Draws one `Text` (monospace 12px, top-left, black translucent background, depth top). Lines: `FPS <game.loop.actualFps, 0 dp>  frames <n>  t <elapsedMs/1000, 2 dp>s`, `entities <Game scene children.length>`, `pools none` or `pools <name> <active>/<total> …`. Refreshes the text only when its own update counter hits a multiple of 15 (string building is allowed there, not every frame). Backtick: `this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.BACKTICK)` (check the constant exists in phaser.d.ts) with `on('down')` registered once in `create`, toggling `text.visible`. Exposes `get overlayVisible(): boolean` (= `text.visible`). **Keyboard pitfall (verified):** Phaser handles keydown immediately in the DOM handler (`KeyboardManager` emits `MANAGER_PROCESS` → `KeyboardPlugin.update`), even while the loop sleeps; the event queue is only cleared on `POST_STEP`. Two presses with no step between them can re-process the first event and toggle twice. So the toggle takes effect at press time, and tests must `step()` between key presses. The FPS figure freezes in test mode (manual `game.step` never updates `loop.actualFps`); that is expected, not a bug.

```ts
// src/debug/testHooks.ts
export interface TestState {
  scene: string;            // key of the running gameplay scene: 'Game'
  ready: boolean;
  seed: number;
  frames: number;
  elapsedMs: number;
  move: { x: number; y: number };   // copy
  overlayVisible: boolean;          // false if overlay scene not running
}
export interface TestApi {
  ready: boolean;
  step(ms: number): void;
  setMove(x: number, y: number): void;
  state(): TestState;      // fresh plain JSON object each call
}
declare global { interface Window { __test?: TestApi } }
export function installTestHooks(game: Phaser.Game, opts: { seed: number; sleepOnReady: boolean }): void;
```
Behaviour:
- `installTestHooks` is called from `callbacks.postBoot` (runs after scenes are instantiated and before `loop.start`, `Game.js` ~434), so `game.scene.getScene('Game')` exists and its `create` is still queued. It sets `window.__test` with `ready: false` and subscribes `getScene('Game').events.on(Phaser.Scenes.Events.CREATE, …)` (`on`, not `once`: a later `scene.restart` must re-run it). On `create`: if `sleepOnReady`, `game.loop.sleep()`; then `ready = true`.
- `step(ms)`: throws if not ready or `ms` not finite or `< 0`. If the loop is still running (dev without `?test=1`), `game.loop.sleep()` first. Runs `n = Math.round(ms / FRAME_MS)` iterations of `t += FRAME_MS; i < n - 1 ? game.headlessStep(t, FRAME_MS) : game.step(t, FRAME_MS)` synchronously (decision 4), where `t` is a hooks-owned number starting at the constant `0` (never wall-clock time, so the `time` argument scenes receive is deterministic too; game code still must not read it, CLAUDE.md rule 7). No allocation per iteration.
- `setMove` → `setMoveOverride`.
- `state()` reads `GameScene.clock`, `getMoveOverride()`, `overlayVisible` = `game.scene.isActive('DebugOverlay') && (game.scene.getScene('DebugOverlay') as DebugOverlayScene).overlayVisible` (both parts: `isActive` alone stays true after a toggle), and `opts.seed`.
- No game code imports `testHooks.ts` except `main.ts`.

```ts
// src/main.ts
const params = parseLaunchParams(window.location.search);
setGameSeed(params.seed);
const hooks = import.meta.env.DEV || params.test;
const game = new Phaser.Game({ ...existing config, scene: [BootScene, GameScene, DebugOverlayScene],
  callbacks: {
    preBoot: (g) => g.registry.set('showOverlay', hooks),
    postBoot: (g) => { if (hooks) installTestHooks(g, { seed: params.seed, sleepOnReady: params.test }); },
  } });
```
Don't rely on installing after `new Phaser.Game` returns: Phaser boots synchronously when the DOM is already loaded.

### Review fixes (after /code-review, 2026-11-29)

1. **Deterministic creation step (replaces the "sleep on `create`" part of Decision 1 for `?test=1`).** Skipping the clock's first update isn't enough: Arcade physics and other systems still get a wall-clock delta in the step that runs Game `create`. With `sleepOnReady`, the hooks subscribe once to `game.events` `Phaser.Core.Events.PRE_STEP` (first real RAF step), call `game.loop.sleep()` there, set `t = game.loop.time`, and then drive boot themselves: a `setTimeout(drive, 0)` loop that does `t += FRAME_MS; game.step(t, FRAME_MS)` until `ready`, then stops. So every step from the Game scene's creation on has delta `FRAME_MS`. The Game `create` listener still sets `ready = true` (and sleeps the loop if it is running). GameScene keeps skipping its first update so `frames === 0` at ready. Dev without `?test=1` is unchanged (first `step()` sleeps, setting `t = game.loop.time` then).
2. **`t` is monotonic.** `t` continues from `game.loop.time` at the moment the hooks take the loop over (never jumps back to 0). Its absolute value varies per run, so game code must not read `update(time)` / `scene.time.now` (CLAUDE.md rule 7); scene timers use the delta, which is deterministic.
3. **`state()` before ready** returns `{ ready: false, frames: 0, elapsedMs: 0, ... }` instead of throwing when `GameScene.clock` doesn't exist yet.
4. **`step(ms)` cap:** throws `RangeError` for `ms > 600000` (10 min of game time per call; soak tests call it in chunks).
5. **Overlay launch moves out of GameScene** (CLAUDE.md rule 6): `main.ts` `postBoot` calls `g.scene.start('DebugOverlay')` when hooks/dev are on; the `showOverlay` registry flag and the launch in `GameScene.create` are removed. Scene order `[Boot, Game, DebugOverlay]` keeps the overlay on top, and Game restarts no longer relaunch it. The overlay already guards a missing `clock`.
6. **`rng.int(min, max)`** throws `RangeError` unless both are integers and `min <= max`.
7. **Tweens are wall-clock in 3.90** (`TweenManager.getDelta` uses `Date.now()`), so `step()` does not control them. Rule: tweens are cosmetic only; no game state or `state()` field may depend on a tween. Recorded in phaser-patterns pitfalls.

### Test notes (for test-author)
- AC-3: `blur`/`focus` must be dispatched on `window` (Phaser assigns `window.onblur/onfocus`). For the hidden path, Phaser reads `document.hidden`: override it with `Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })` (and `visibilityState` → `'hidden'`), dispatch `visibilitychange` on `document`, then flip both back and dispatch again. Then wait two `requestAnimationFrame`s inside `page.evaluate`.
- AC-6: `page.keyboard.press('Backquote')`, and `step(17)` between presses.
- AC-4: collect `console` messages of type `error` and `pageerror`.
- AC-7: print the ms and the WebGL renderer string (or "canvas") so perf.md can record it. Measure wall time with `Date.now()` in the test around `page.evaluate(() => __test.step(60000))` **plus** the following `page.evaluate(() => __test.state())`; an in-page `performance.now()` only measures command submission.
- AC-2 is trivially true until something draws from the RNG (Phase 2); keep the test, it becomes meaningful then.

### Docs in this slice (main session)
- `docs/perf.md`: new, table `date | commit | machine | measurement | p50 | p95 | ms | notes`, first row from AC-7.
- `phaser-patterns` skill "Test hooks" section: the API above, ready timing, step rules, how to add a hook; pitfalls: keyboard events are handled at press time (step between presses), never read `update(time)`.
- CLAUDE.md: status line, `docs/perf.md` no longer planned, `?test=1&seed=N` usage.
- `docs/decisions.md`: the three decisions above.

### Order of work
1. `runClock.ts`, `rng.ts`, `launchParams.ts`, `moveInput.ts` → unit tests green.
2. `GameScene`, `BootScene`, `main.ts` → game boots to Game scene.
3. `testHooks.ts` → AC-1..5 e2e green.
4. `debugStats.ts`, `DebugOverlayScene` → AC-6 green.
5. AC-7 perf spec, `npm run verify` green.

## Report
**Status:** DONE · **Date:** 2026-11-29

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/runClock.test.ts "AC-1: …" (9); tests/e2e/harness.spec.ts "AC-1: whole-frame stepping", "step(0)… invalid input throws", "ready state…", "step() rejects ms above 600000", "state() before ready does not throw" | pass |
| AC-2 | tests/unit/rng.test.ts, launchParams.test.ts "AC-2: …"; e2e "AC-2: same seed, same run", "invalid seed … falls back to 1" | pass (e2e deep-equal is trivially true until something uses the RNG, Phase 2) |
| AC-3 | e2e "AC-3: focus and visibility changes do not move time" | pass |
| AC-4 | e2e "AC-4: no hooks without ?test=1…", "?test=1 defines hooks…", "test=0 and test=true…" | pass; dev exposure: QA pass |
| AC-5 | tests/unit/moveInput.test.ts; e2e "AC-5: setMove sets and clears…", "setMove(NaN, 0) throws…" | pass |
| AC-6 | e2e "AC-6: backtick toggles the debug overlay" | pass; content/legibility: QA pass |
| AC-7 | e2e "AC-7: step(60000) completes 3600 frames…" | pass; 20–24 ms (SwiftShader), logged in docs/perf.md |

`npm run verify`: 31 unit, 16 e2e green (run by main session after final fixes).

**Done vs plan:** Decision 4 added mid-slice: `step()` uses `game.headlessStep` for all but the last frame. Review fixes changed ready handling (hooks take the loop over at the first PRE_STEP and drive boot with synthetic steps), moved the overlay launch to `main.ts`, made `t` monotonic from `game.loop.time`, added `step` cap (600000 ms), `state()` before ready, `rng.int` bound checks.

**Problems:**
- AC-7 first reported 47 ms: in-page timer missed async WebGL work; real cost 5.5–6.3 s (> 5 s limit). Test fixed to time from Playwright; owner chose render-last-frame → 20–24 ms.
- Code review: 4 important (non-deterministic creation-step delta for physics, `t` jumping back to 0, `state()` throwing before create, tweens on wall clock), 4 nits (step cap, overlay relaunch on restart, `if (test)` launch in GameScene, `rng.int` bounds). All fixed (tweens: rule documented); regression tests added for state()-before-ready, step cap, int bounds.
- Stop hook flagged Prettier on new test files; formatted by main session (no assertion changes).

**Open:**
- MINOR (QA): `/favicon.ico` 404 console error on every load (e2e console filter doesn't catch it; added to roadmap Ideas).
- MINOR (QA): overlay frame counter lags `state()` by ~2 frames beyond the 15-frame refresh (cosmetic).
- Not verified: a real tab hide/show in normal play (headless can't fire it; pause arrives in Phase 4). No automated test for the creation-step determinism fix or the monotonic `t`.
- Ideas added: favicon, (step cap done). Implementer idea: custom Phaser build to shrink 1.2 MB bundle (not added; post-MVP at best).
