---
name: phaser-patterns
description: Phaser 3.90 conventions for this project: scene lifecycle, object pooling with groups, arcade physics overlaps, per-frame performance rules, seeded RNG, and the window.__test hooks. Use when writing or changing anything under src/scenes, src/entities, src/systems or src/debug.
---

- Version: Phaser 3.90.0. Check node_modules/phaser/types/phaser.d.ts before using an API you're unsure of. Do not use Phaser 4 APIs.
- Scene lifecycle: init → preload → create → update(time, delta). Clean up listeners in `shutdown`.
- Pooling: take with `group.get()` + `enableBody(true, x, y, true, true)`; release with `disableBody(true, true)`. `setActive(false)` alone leaves the arcade body colliding. <snippet filled in during Phase 2>
- Overlaps: <physics.add.overlap(group, group, cb) pattern; no per-frame closures>
- Hot path rules: no `new`, no array spread/filter/map in update; reuse Vector2s.
- RNG: import from util/rng.ts. Never Math.random, Phaser.Math.RND / Between / FloatBetween / RandomXY, Phaser.Utils.Array.Shuffle / GetRandom (lint bans them).
- Test hooks (`src/debug/testHooks.ts`, rules in docs/dev-plan.md §3.1):
  - Installed from `callbacks.postBoot` in main.ts when `import.meta.env.DEV || ?test=1`. Seed from `?seed=N` (`util/launchParams.ts`) → `setGameSeed` before the game is built.
  - `ready` is set on the Game scene's `create` event (`.on`, so restarts re-run it). With `?test=1` the hooks sleep the RAF loop on the first PRE_STEP and drive boot with synthetic `FRAME_MS` steps until ready, so the Game creation step is deterministic too; in dev without it, the first `step()` sleeps the loop.
  - `step(ms)`: `round(ms / FRAME_MS)` frames (max `ms` 600000), synthetic `t` continuing monotonically from `game.loop.time`; `game.headlessStep` for all but the last frame, `game.step` (renders) for the last. Throws before ready or on negative/non-finite ms.
  - `state()` returns a fresh plain object (`TestState`). Adding a hook: extend `TestApi`/`TestState`, implement in testHooks.ts by calling game/system APIs. Never add `if (test)` branches to game code.
  - The run clock (`logic/runClock.ts`) lives on `GameScene.clock`, recreated in `create`; GameScene skips its first `update` (same step as `create`).
- Known pitfalls:
  - Keyboard: Phaser handles keydown inside the DOM handler (even while the loop sleeps); the queue clears on POST_STEP. In tests, `step()` between key presses or one press can be processed twice.
  - Never read the `update(time)` argument or `scene.time.now` for game rules; use the run clock.
  - A new scene's `update` runs in the same game step as its `create`.
  - Step cost must be timed from outside the page (incl. a following round trip): WebGL work drains asynchronously, so in-page `performance.now()` around `step()` under-reports.
  - Tweens run on `Date.now()` (TweenManager.getDelta), not the step delta: `step()` can't control them. Tweens are cosmetic only; never put game state in a tween or assert on one.
  - Overlay FPS (`loop.actualFps`) freezes under `?test=1`: manual stepping bypasses TimeStep. Expected.
  - Set body velocity on the scene `PRE_UPDATE` event, not in `update()`: Arcade integrates on `UPDATE`, which fires before `scene.update`, so velocity set in `update()` moves the body one frame late (see `systems/PlayerController.ts`).
  - Keyboard queue replays every queued event on each new key event until POST_STEP: harmless for `isDown`, but don't count key events or rely on `JustDown` between steps.
  - Camera follow, `scrollX/Y`, `midPoint` and `FOLLOW_UPDATE` update in `Camera.preRender`, i.e. only on rendered frames. Under `step()` only the last frame renders; read camera values after `step()`, not mid-step.
  - Pass event callbacks as arrow-function class fields (bound once), not methods with a context arg: lint's `unbound-method` rejects the latter, and inline closures would allocate.
  - `vite base` is `'./'`: asset and loader paths must never start with `/` or they 404 on the GitHub Pages subpath.
