# Slice 02: Player + deploy (Phase 1)

## Goal

A placeholder hero you can walk around an endless tiled field with WASD/arrows, camera following, scaled to the window; plus CI that runs `verify` on every push and deploys `main` to GitHub Pages.

## Acceptance criteria

**AC-1: Movement vector math (pure logic).**
Given key states (left, right, up, down), the direction is: none → (0, 0); right → (1, 0); up → (0, -1) (screen y grows down); right+down → (0.7071, 0.7071) ±1e-4 (length 1); left+right → (0, 0); left+right+up → (0, -1).
Given an override vector, a non-zero override replaces the keys: (1, 0) with left held → (1, 0); (3, 4) → (0.6, 0.8) (clamped to length 1); (0.5, 0) → (0.5, 0) (below 1 kept, for future analog input); (0, 0) → keys are used.

**AC-2: Player moves at `speed` px/s, deterministically.**
Given `/?test=1&seed=1` and `ready`, the player starts at the world origin (0, 0) and `state().player` is `{ x: 0, y: 0, hp: 100, maxHp: 100, speed: 160 }`.
When `setMove(1, 0)` and `step(1000)`, then `player.x` is 160 ± 1 and `player.y` is 0 ± 1e-6.
When then `setMove(1, 1)` and `step(1000)`, then x increased by 113.14 ± 1 and y is 113.14 ± 1 (diagonal is not faster).
When then `setMove(0, 0)` and `step(1000)`, the position does not change.

**AC-3: Keyboard moves the player.**
Given `ready`, when `D` is held down for `step(500)` then released, `player.x` is 80 ± 1. When `ArrowUp` is held for `step(500)`, `player.y` is -80 ± 1. When `W` and `D` are held together for `step(1000)`, the displacement length is 160 ± 1.

**AC-4: Camera follows; background is endless.**
Given `setMove(1, 0)` and `step(10000)` (player at x ≈ 1600, well past one screen), then `state().camera.centerX` equals `player.x` ± 1 and `centerY` equals `player.y` ± 1. The background still fills the view at any position (no edge, no world bounds): manual / QA (walk 30 s in each direction).

**AC-5: HP model (pure logic).**
`createHealth(100)`: `hp === 100`, not dead. `damage(30)` → 70; `damage(80)` → 0 (never negative), `dead === true`; `heal(50)` while dead → stays 0. Fresh `createHealth(100)`, `damage(30)`, `heal(50)` → 100 (capped at max). `damage(-5)`, `damage(NaN)`, `heal(-1)`, `createHealth(0)` throw `RangeError`. Nothing deals damage in this slice; the scene only exposes `hp`/`maxHp` in `state()`.

**AC-6: Scale.FIT keeps 960×540.**
Given the production build in a 1280×720 viewport, the canvas's on-screen box is 1280×720 ± 1; in an 800×800 viewport it is 800×450 ± 1 and vertically centred (top 175 ± 1). No console errors on either load.

**AC-7: CI and deploy.**
`.github/workflows/ci.yml` runs `npm ci`, installs Playwright Chromium and runs `npm run verify` on every push and pull request. On a push to `main` with `verify` green, a deploy job publishes `dist/` to GitHub Pages. The built `index.html` references its assets with relative paths (`./assets/…`), checked by an e2e/unit test on `dist/index.html`. The Pages URL loading with no console errors and the player moving: manual / QA after the owner pushes and enables Pages.

## Test plan

| AC | Unit (Vitest) | E2E (Playwright, prod build) | Manual / QA |
|---|---|---|---|
| AC-1 | direction from keys + override | | |
| AC-2 | | setMove + step, start state | |
| AC-3 | | keyboard down/up + step | feel of WASD/arrows |
| AC-4 | | camera centre vs player after step(10000) | background endless, no seams |
| AC-5 | health model | start hp in AC-2 | |
| AC-6 | | viewport sizes, canvas bounding box | resize window by hand |
| AC-7 | `dist/index.html` relative asset paths (after build, in e2e) | | CI green on GitHub, Pages URL loads, no console errors |

## Out of scope

- Enemies, damage sources, invulnerability frames, death and GameOver (Phase 2). `setInvincible` hook (Phase 2).
- HUD (HP bar etc., Phase 5). Real art (Phase 6): placeholder art is generated at runtime with `Graphics.generateTexture`, so no files in `public/assets/` this slice.
- `docs/design-numbers.md` (Phase D). Speed 160 px/s and HP 100 are provisional values in `src/data/player.ts`; Phase D may change them.
- Favicon (roadmap Ideas), soak in CI (from Phase 5), touch/gamepad (post-MVP).

## Open questions

1. **Numbers:** speed 160 px/s, max HP 100 as provisional values until Phase D. OK?
2. **`vite base`:** relative `'./'` instead of `'/ProjectSurvivors/'`. Works on Pages, `vite preview` and any other host without knowing the repo name. OK?
3. **Pages setup is yours:** the repo must allow Pages (public repo, or a paid plan for private) and Settings → Pages → Source must be "GitHub Actions". I write the workflow; you push and flip the setting. Is the repo public?
4. **Override length:** `setMove` vectors longer than 1 are clamped to 1, shorter ones kept (analog-ready). Alternative: always normalise to 1. Clamp OK?

All four answered yes by the owner (see Decisions).

## Decisions (owner approved 2026-11-29)

1. Speed 160 px/s, max HP 100: provisional, in `src/data/player.ts`, until Phase D.
2. `vite base: './'` (relative).
3. Owner pushes and sets Settings → Pages → Source = "GitHub Actions"; repo is public.
4. Override vectors are clamped to length 1; shorter ones kept.

## Implementation plan

Read the `phaser-patterns` skill first. Phaser 3.90 facts verified in `node_modules/phaser/src`:
- `Systems.step` emits `PRE_UPDATE`, then `UPDATE` (Arcade `World.update` listens here and integrates velocity), then calls `scene.update`, then `POST_UPDATE`. **Velocity set in `scene.update` only moves the body on the next frame** (AC-2 would get 59 frames = 157.3 px, outside ±1). So the player controller runs on the scene's `PRE_UPDATE` event.
- Arcade `_frameTimeMS = 1000 * (1/60)` === `FRAME_MS` (`1000/60`) exactly (checked in Node), so each `step` frame runs exactly one physics step.
- Camera follow, `scrollX/Y` and `midPoint` are updated in `Camera.preRender`, which only runs on rendered frames. `__test.step()` renders its last frame, so `state().camera` is current after every `step()`. `FOLLOW_UPDATE` (`Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE`) fires in `preRender` after the scroll is set.
- Keyboard events are handled at press time even while the loop sleeps (slice 01), so `key.isDown` is true right after Playwright `keyboard.down`. `KeyboardPlugin` resets keys on game blur, so keys don't stick.

### Files

| File | New/changed | Content |
|---|---|---|
| `src/data/player.ts` | new | `PLAYER` constants |
| `src/logic/movement.ts` | new | direction from keys + override (pure) |
| `src/logic/health.ts` | new | HP model (pure) |
| `src/entities/Player.ts` | new | arcade sprite + health |
| `src/systems/PlayerController.ts` | new | keys → direction → body velocity |
| `src/scenes/BootScene.ts` | changed | generate placeholder textures, then start Game |
| `src/scenes/GameScene.ts` | changed | background, player, controller, camera; drop the title text |
| `src/debug/testHooks.ts` | changed | `state().player`, `state().camera` |
| `src/main.ts` | changed | `scale` config (FIT, CENTER_BOTH) |
| `vite.config.ts` | changed | `base: './'` |
| `index.html` | changed | `#game canvas { display: block }`, `html, body { overflow: hidden }` (critic #3: inline canvas baseline gap → scrollbar → FIT resize jitter) |
| `.github/workflows/ci.yml` | new | verify + Pages deploy |

### Interfaces

```ts
// src/data/player.ts
export const PLAYER = { speed: 160, maxHp: 100, radius: 14 } as const; // radius: placeholder circle and body
```

```ts
// src/logic/movement.ts  (no Phaser, no imports from systems/)
export interface Vec2 { x: number; y: number }
/**
 * Writes the move direction into `out` and returns it (no allocation).
 * Override (ox, oy) non-zero → used, clamped to length 1 (length < 1 kept).
 * Else keys: x = right - left, y = down - up, normalised to length 1 when non-zero.
 * Throws TypeError if ox/oy not finite.
 */
export function moveDirection(
  left: boolean, right: boolean, up: boolean, down: boolean,
  ox: number, oy: number, out: Vec2,
): Vec2;
```

```ts
// src/logic/health.ts  (no Phaser)
export interface Health {
  readonly hp: number;
  readonly maxHp: number;
  readonly dead: boolean;       // hp === 0
  damage(amount: number): void; // RangeError if amount < 0 or not finite; hp floors at 0
  heal(amount: number): void;   // RangeError if amount < 0 or not finite; no-op when dead; caps at maxHp
}
export function createHealth(maxHp: number): Health; // RangeError unless maxHp finite and > 0
```

```ts
// src/entities/Player.ts
export class Player extends Phaser.Physics.Arcade.Sprite {
  readonly health: Health;
  readonly speed: number;
  constructor(scene: Phaser.Scene, x: number, y: number);
  // texture 'player'; scene.add.existing(this); scene.physics.add.existing(this);
  // body.setCircle(PLAYER.radius); health = createHealth(PLAYER.maxHp); speed = PLAYER.speed
}
```
Body: `this.body as Phaser.Physics.Arcade.Body`. No world-bounds collision (default off; keep it off).

```ts
// src/systems/PlayerController.ts
export class PlayerController {
  constructor(scene: Phaser.Scene, player: Player);
  // creates keys once: scene.input.keyboard!.addKeys({ up: W, down: S, left: A, right: D }) and createCursorKeys()
  // owns one reusable Vec2 field; never allocates in update
  update(): void;
  // moveDirection(cursors.left.isDown || keys.left.isDown, ..., override.x, override.y, this.dir);
  // body.setVelocity(dir.x * player.speed, dir.y * player.speed)
}
```
`override` = `getMoveOverride()` from `systems/moveInput.ts`.

BootScene `create()`: one Graphics (`this.make.graphics({}, false)`): player = filled circle radius `PLAYER.radius`, light colour (#e8d36a) with a darker outline → `generateTexture('player', 2r, 2r)`; `clear()`; ground tile 64×64: base #2b2f3a, 1px darker line on two edges and 2–3 small specks so motion is visible → `generateTexture('ground', 64, 64)`; destroy the graphics; then `this.scene.start('Game')`.

```ts
// src/scenes/GameScene.ts — key 'Game'
export class GameScene extends Phaser.Scene {
  clock!: RunClock;
  player!: Player;
  // private controller!: PlayerController; private bg!: Phaser.GameObjects.TileSprite;
  create(): void {
    // clock + skipNextUpdate exactly as now
    // bg = add.tileSprite(0, 0, scale.width, scale.height, 'ground').setOrigin(0).setScrollFactor(0).setDepth(-10)
    // player = new Player(this, 0, 0); controller = new PlayerController(this, player)
    // cameras.main.startFollow(player, false, 1, 1)   // lerp 1: centred exactly
    // cameras.main.on(FOLLOW_UPDATE, this.syncBackground, this)  // bound method, no per-frame closure
    // events.on(Phaser.Scenes.Events.PRE_UPDATE, this.controller.update, this.controller)
    // events.once(SHUTDOWN, …) removes both listeners (restart safety for Phase 2)
  }
  private syncBackground(cam: Phaser.Cameras.Scene2D.Camera): void {
    // bg.tilePositionX = cam.scrollX; bg.tilePositionY = cam.scrollY
  }
  // update(): unchanged, only the run clock
}
```
The creation step may run the controller once with override (0,0) → velocity 0, so the position is still (0,0) at `ready`.

```ts
// src/debug/testHooks.ts — TestState gains:
player: { x: number; y: number; hp: number; maxHp: number; speed: number } | null; // null before ready
camera: { centerX: number; centerY: number } | null; // cameras.main.midPoint; null before ready
```

`src/main.ts`: replace top-level `width/height` with `scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: 960, height: 540 }`.

`vite.config.ts`: `base: './'`.

### CI workflow (`.github/workflows/ci.yml`)

Action majors checked on their releases pages 2026-11-29: `actions/checkout@v7`, `actions/setup-node@v7`, `actions/upload-pages-artifact@v5`, `actions/deploy-pages@v5`. Run `npm run format` on the workflow (lint runs `prettier --check .`).

- Triggers: `push` to `main`, and `pull_request`. Top-level `permissions: contents: read`. `concurrency: { group: ci-${{ github.ref }}, cancel-in-progress: ${{ github.ref != 'refs/heads/main' }} }` (never cancel a `main` run mid-deploy).
- Job `verify` (ubuntu-latest): checkout → setup-node (`node-version: 22.22.0`, `cache: npm`) → `npm ci` → `npx playwright install --with-deps chromium` → `npm run verify` → only on push to `main`: `upload-pages-artifact` with `path: dist`. No `configure-pages` (needs `pages` permission, and its `base_path` is unused with `base: './'`).
- Job `deploy`: `needs: verify`, only on push to `main`, `permissions: { pages: write, id-token: write }`, `environment: { name: github-pages, url: <deployment step's page_url> }`, `concurrency: { group: pages, cancel-in-progress: false }`, one step `actions/deploy-pages@v5` with `id: deployment`.

`dist/` comes from the build inside `verify` (`test:e2e` builds), so the deployed bundle is the one e2e tested. `npm ci` runs `prepare` (simple-git-hooks); fine in CI. Playwright already uses `forbidOnly` and the `github` reporter when `CI` is set.

### Test notes (for test-author)
- AC-1, AC-5: `tests/unit/movement.test.ts`, `tests/unit/health.test.ts`. Pass a reusable `out`; assert the return value is `out`.
- AC-2/3/4: `tests/e2e/player.spec.ts`, `?test=1&seed=1`, wait for `ready`. The `setMove` override beats the keys and is module-level: use a fresh page per test (or `setMove(0, 0)` before keyboard input). AC-3: `page.keyboard.down('KeyD')`, `step(500)`, `page.keyboard.up('KeyD')`. 500 ms = 30 frames = 80 px exactly.
- AC-6: `tests/e2e/scale.spec.ts`, `page.setViewportSize` before `goto`, then `canvas.getBoundingClientRect()` right after `ready`, no retry (`ScaleManager.boot` refreshes synchronously, so the box is final). Collect console errors as in `boot.spec.ts`.
- AC-7: `tests/e2e/build.spec.ts` reads `path.resolve(process.cwd(), 'dist/index.html')` with `node:fs` (ESM: no `__dirname`) (the e2e npm script builds first): contains `src="./assets/`, does not contain `src="/assets/` or `href="/assets/`.
- Existing e2e (`boot.spec.ts`, `harness.spec.ts`) must stay green.

### Docs in this slice (main session)
- `docs/decisions.md`: provisional numbers, relative base, controller on PRE_UPDATE, action versions.
- CLAUDE.md status line; phaser-patterns pitfalls: set velocity in PRE_UPDATE, not `update()`; keyboard queue replays until POST_STEP (don't count key events or use `JustDown` between steps); asset paths never start with `/` (relative base).

### Critic (2026-11-29)
Verdict: sound with changes; Phaser timing claims confirmed in source. Accepted all 8: removed `configure-pages` (BLOCKER), no cancel on `main` runs, canvas CSS fix in `index.html`, fresh page per e2e test, no-retry AC-6 read, push-to-main + PR triggers, ESM path in AC-7 test, new pitfalls. None rejected.

### Order of work
1. `data/player.ts`, `logic/movement.ts`, `logic/health.ts` → unit tests green.
2. BootScene textures, `Player`, `PlayerController`, `GameScene` → playable in `npm run dev`.
3. `testHooks` state fields → AC-2/3/4 e2e green.
4. `main.ts` scale, `vite.config.ts` base → AC-6/7 e2e green.
5. `ci.yml`; `npm run verify` green.

## Report
**Status:** DONE (Pages URL check pending owner push) · **Date:** 2026-11-29

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/movement.test.ts "AC-1: …" (20) | pass |
| AC-2 | tests/e2e/player.spec.ts "AC-2: …" (6) | pass |
| AC-3 | tests/e2e/player.spec.ts "AC-3: …" (7) | pass; feel: QA pass |
| AC-4 | tests/e2e/player.spec.ts "AC-4: …" (3) | pass; endless background: QA pass (30 s per direction) |
| AC-5 | tests/unit/health.test.ts "AC-5: …" (13) | pass |
| AC-6 | tests/e2e/scale.spec.ts "AC-6: …" (4) | pass; resize: QA pass (5 viewports, no scrollbars) |
| AC-7 | tests/e2e/build.spec.ts "AC-7: …" (2) | pass; CI on GitHub + Pages URL: manual, not checked (needs push + Pages setting) |

`npm run verify` (main session, after review fixes): 64 unit, 38 e2e green.

**Done vs plan:** as planned, except `PlayerController.update` and `GameScene.syncBackground` are arrow-function class fields (lint `unbound-method` rejected methods with a context arg); same behaviour, no per-frame allocation. Implementer removed empty `.gitkeep` files in folders that now have code.

**Problems:**
- Critic: 1 BLOCKER (`configure-pages` without `pages` permission), 2 MAJOR (workflow cancel could kill a main deploy; canvas inline/scrollbar FIT jitter), 5 MINOR. All fixed in the plan before implementation.
- Code review: 3 nits fixed by main session (CLAUDE.md status; tile offset rounded to whole pixels to avoid grid shimmer; `Health.maxHp` made a getter). 1 pre-existing dismissed: `step(NaN)` message says "too large", and `step(<8.3)` runs 0 frames (by design of slice 01 rounding).
- No agent blockers, no verify failures after implementation.

**Open:**
- MINOR (QA): favicon 404 (known, roadmap Ideas).
- MINOR (QA): one unexplained position jump during the first 30 s walk on the dev server; not reproduced in fresh runs. Possibly harness artefact; watch in later slices.
- Not verified: CI run on GitHub, live Pages URL, real OS alt-tab (synthetic blur only: keys reset, no stuck keys), continuous drag-resize. The loop keeps running while blurred; the shared pause comes in Phase 4.
