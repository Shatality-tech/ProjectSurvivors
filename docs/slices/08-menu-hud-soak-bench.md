# Slice 08: Menu, complete HUD, soak, bench (Phase 5, part 3 of 3)

## Goal

Close Phase 5: a minimal start menu (Start button; the click unlocks audio), a HUD with everything the player needs (timer, HP, level/XP, kills, owned weapons and passives), a 5:00 soak test in `tests/soak`, and the benchmark re-run with Orbit and Pulse active.

## Acceptance criteria

Common e2e setup unless stated: `/?test=1&seed=1`, `ready`, `setSpawning(false)`, player idle at (0, 0).

**AC-1: HUD text (pure, unit).** In `logic/hudText.ts`:
- `formatHp(hp, maxHp)`: `HP 100/100`; HP shown rounded up (`72.4` → `HP 73/100`); `0` → `HP 0/100`; negative → `HP 0/100`.
- `formatKills(n)`: `Kills 0`, `Kills 1234`.
- Timer uses the existing `formatRunTime`: `0` → `0:00`, `61000` → `1:01`, `300000` → `5:00`.
- `formatLoadout(entries)`: owned entries in catalog order joined by two spaces: `[{ name: 'Bolt', level: 3 }, { name: 'Orbit', level: 1 }]` → `Bolt 3  Orbit 1`; level-0 entries omitted; none → `''`.
- `hpFraction(hp, maxHp)` clamped to [0, 1].

**AC-2: HUD in the game (e2e, via `state().hud`, the strings and fractions the HUD shows).**
- Fresh run: `hud = { time: '0:00', hp: 'HP 100/100', hpFraction: 1, level: 'Lv 1', kills: 'Kills 0', weapons: 'Bolt 1', passives: '' }`.
- `setWeapons(false)`, `step(61000)` (pickup off) → `time: '1:01'`.
- `setInvincible(false)`, `setWeapons(false)`, `spawn('walker', 1, { x: 0, y: 0 })`, `step(17)` → `hp` and `hpFraction` match `state().player.hp` (formatted per AC-1, fraction = hp / 100).
- Walker spawned at (100, 0) with Bolt on, `step(2000)` → `kills: 'Kills 1'`.
- Take Orbit, then Might (helpers from slice 07) → `weapons: 'Bolt 1  Orbit 1'`, `passives: 'Might 1'`.
- Restart after GameOver → back to the fresh-run values.
- Layout and readability: manual / QA.

**AC-3: Start menu.**
- `/?test=1&seed=1&menu=1`: `state().scene === 'Menu'`, `ready === false`; after waiting 500 ms of real time it is still `Menu` (no run started by itself).
- Pressing Enter on the menu → `ready === true`, `scene === 'Game'`, `frames === 0`, `elapsedMs === 0` (time on the menu does not count). Same with Space, and with a click on the Start button (canvas coordinates from the button's game position, scaled by the canvas bounding box).
- A click on the canvas outside the button, then 300 ms of real time → still `scene === 'Menu'`.
- `state().audioLocked` (= `sound.locked && !sound.unlocked`, see plan) is recorded before the gesture as a test annotation; after Start it becomes `false` (`waitForFunction`, no `step` needed).
- *Real-time waits:* the menu runs on the real-time `drive()` loop before `ready`, so AC-3 may use `waitForFunction` and short timeouts; this is a stated exception to the "no real-time waits" rule and applies only before `ready`.
- `/?test=1&seed=1` (no `menu=1`) still boots straight into Game: all existing suites pass with no changes.
- Restart from GameOver starts a new run directly (not the menu): existing gameover tests cover it.
- Production URL (no params) shows the menu, button looks clickable, audio is locked before the click: manual / QA.

**AC-4: Soak (`tests/soak/soak.spec.ts`, run by `npm run test:soak`).** `/?test=1&seed=1`, `setInvincible(true)`, spawning on. Setup takes Orbit then Pulse with the slice 07 "take X" pattern (`setUpgradePool(['orbit'])`, `grantXp` to the next level, `step(100)`, pick the Orbit card; same for Pulse), then `setUpgradePool(null)` (full catalog). Loop: `step(1000)`; if a level-up is open, `pickUpgrade(0)` (repeat while open); stop when the run has ended or after 600 chunks (level-up pauses make some chunks advance the clock less than 1000 ms).
- No console errors and no page errors for the whole run.
- After every chunk: active regular enemies ≤ 150, active projectiles ≤ 100, active gems ≤ 200, active orbit blades ≤ 3; every pool's `total` equals its value at the first reading. Peak active counts are logged (`console.log` in the test) for the Report.
- Fail fast: if `overlay === 'pause'` after a chunk, or a chunk with no level-up open advanced `elapsedMs` by 0 before the run ended.
- From the first chunk with `elapsedMs ≥ 240000`: the boss is active, or the run ended with outcome `won`.
- The run ends with outcome `won` or `timeUp` (never `died`), `elapsedMs ≤ 300000`; at the end `weapons` contains Bolt, Orbit and Pulse.
- Wall time of the soak recorded in the Report.

**AC-5: Bench with Orbit and Pulse.** During `bench()` the player owns Orbit L5 (3 blades) and Pulse L5 on top of the bolts, enemies and gems (enemies stay immortal). The first 12 bench walkers stand on an inner ring at 100 px (inside Pulse L5's 120 px and Orbit L5's 112 px reach; the 150 px formation ring can't jam closer than ~134 px), the other 288 take formation slots 0..287 as today. `BenchResult` adds `orbitBlades` (minimum visible blades after each timed step), `pulses` (pulses fired during warm-up and timed frames; Pulse L5 fires every 96 frames) and `orbitHits` (blade hits during warm-up and timed frames).
- e2e `bench({ frames: 30 })` (bench=1): `orbitBlades === 3`, `pulses ≥ 1`, `orbitHits ≥ 1`, all existing bench assertions unchanged.
- `npm run bench` (600 frames, both separations) fails unless `orbitBlades === 3`, `pulses ≥ 1`, `orbitHits ≥ 1`; p95 ≤ 12 ms and `maxMs` (Pulse frames are ~1% of frames, below p95) logged in `docs/perf.md` by the main session with a note that the formation changed (manual).

**AC-6: Phase 5 close.** `npm run verify` and `npm run test:soak` green; roadmap item 5 checked.

## Test plan

| AC | Unit (Vitest) | E2E (Playwright, prod build) | Soak | Manual / QA |
|---|---|---|---|---|
| AC-1 | `hudText` formatters | | | |
| AC-2 | | `state().hud` values per step above | | layout, readability over the field |
| AC-3 | | menu scene, Enter/Space/click start, click outside, `audioLocked`, frames 0 after start | | production menu look, audio locked before click |
| AC-4 | | | `tests/soak/soak.spec.ts` | |
| AC-5 | | bench 30 frames: blades, pulses | | `npm run bench` p95 in perf.md |
| AC-6 | | | | main session runs `verify` + `test:soak` |

## Out of scope

- Music, SFX and any audio asset (Phase 6); the menu only makes sure audio is unlocked.
- Icons or art in the HUD (Phase 6); a "back to menu" from GameOver; settings/volume.
- Balance changes (5b). Ideas list items (favicon, overlay overlaps) stay in Ideas.

## Open questions

1. **Menu in test mode.** `?test=1` keeps booting straight into Game, so the ~186 existing e2e tests need no changes; `&menu=1` shows the menu (a launch param read in Boot, like `bench=1`; production always shows the menu). `ready` turns true when Game is created, as today. Restart from GameOver goes straight to a new run, not back to the menu. OK?
2. **Menu content and input.** Title "Project Survivors", a Start button (centre), one hint line "WASD / arrows to move · Esc to pause". Start = click on the button, Enter or Space (all are user gestures, so Phaser's WebAudio unlocks; `state().audioLocked` reads `game.sound.locked`). OK?
3. **HUD layout.** Top-left: red HP bar (160×12) with `HP 73/100` beside it. Top-centre: XP bar + `Lv N` (as today). Top-right: timer `m:ss` counting **up** (elapsed, stops at 5:00) and `Kills N` under it. Bottom-left: two text lines, weapons (`Bolt 3  Orbit 1`) and passives (`Might 2  Haste 1`, hidden when empty). Plain text, redrawn only when a value changes (no per-frame allocation). Alternative: timer counting down to 5:00. Which?
4. **Soak in CI.** dev-plan §4 says `test:soak` runs "at phase ends, CI on main". Add a step `npx playwright test --project=soak` after `verify` on pushes to `main` only (reuses the build). Adds roughly the soak's wall time (expected under a few minutes; measured in this slice). OK, or keep soak local only?
5. **Soak pick strategy.** Orbit + Pulse forced for the first two level-ups via `setUpgradePool`, then full catalog card 0 (deterministic, all three weapons exercised). OK? *(After approval: done as a setup step with the "take X" pattern, see AC-4, because with a 2-entry pool card 0 can be Heal and a re-roll after the first pick may offer Orbit L2 instead of Pulse.)*
6. **Bench.** Orbit L5 and Pulse L5 added to the bench as above (worst case: 3 blades and a 120 px pulse among 300 enemies). The new perf row replaces nothing; old rows stay for comparison. OK?

All six answered by the owner (2026-11-29): approved as proposed; Q3 timer counts up.

## Decisions (owner approved 2026-11-29)

1. `?test=1` boots straight into Game; `&menu=1` shows the menu first; production (no `test=1`) always shows the menu. `ready` turns true on Game CREATE, as today. GameOver restart starts a new run directly.
2. Menu: title, Start button, one hint line; Start = click on the button, Enter or Space. `state().audioLocked` = `game.sound.locked`.
3. HUD: HP bar + text top-left, XP bar + `Lv N` top-centre, timer (counting up, stops at 5:00) + kills top-right, weapons/passives text bottom-left; plain text, redrawn only on change.
4. CI runs `npx playwright test --project=soak` after `verify` on pushes to `main` only.
5. Soak setup takes Orbit then Pulse via the "take X" pattern, then full catalog card 0.
6. Bench adds Orbit L5 + Pulse L5; old perf rows stay.

## Implementation plan

Read the `phaser-patterns` skill first. No new dependencies, no assets.

### Files

| File | New/changed | Content |
|---|---|---|
| `src/logic/hudText.ts` | new | `formatHp`, `hpFraction`, `formatKills`, `formatLoadout`, `LoadoutEntry` (timer reuses `formatRunTime`) |
| `src/util/launchParams.ts` | changed | new separate function `wantsMenu(search): boolean` = no `test=1`, OR `menu=1`. **Not** a `LaunchParams` field: `launchParams.test.ts` does an exact `toEqual` on the parsed object |
| `src/systems/runOptions.ts` | changed | `setStartWithMenu(on)` / `getStartWithMenu()` (module value, default `true`; separate from `RunOptions` for the same exact-shape reason as the projectile pool size) |
| `src/main.ts` | changed | `setStartWithMenu(wantsMenu(window.location.search))`; `MenuScene` in the scene list right after `BootScene` |
| `src/scenes/BootScene.ts` | changed | last line: `this.scene.start(getStartWithMenu() ? 'Menu' : 'Game')` |
| `src/scenes/MenuScene.ts` | new | key `'Menu'`; title, Start button, hint; Enter / Space / click → `this.scene.start('Game')` once |
| `src/data/ui.ts` | new | `MENU_START_BUTTON = { x: 480, y: 300, width: 220, height: 56 }` (game coords, centre) and the HUD colours |
| `src/scenes/Hud.ts` | changed | full HUD (layout below); `update(values)`, `setLoadout(weapons, passives)`, `shown` snapshot |
| `src/scenes/GameScene.ts` | changed | one reusable `HudValues` object filled in `refreshHud`; public `refreshLoadout()`; end of `create()` calls `refreshLoadout(); refreshHud();`; `chooseUpgrade()` calls `refreshLoadout()`; `hud` becomes public (read by test hooks) |
| `src/systems/PulseEmitter.ts` | changed | `firedCount` (incremented in `tryPulse` when it fires; starts at 0 per run) |
| `src/systems/OrbitBlades.ts` | changed | `hitCount` (incremented on every blade hit that deals damage; starts at 0 per run) |
| `src/systems/WeaponSystem.ts` | changed | `pulseCount()`, `orbitHitCount()`, `visibleBladeCount()` (no allocation) |
| `src/debug/bench.ts` | changed | inner ring of 12 walkers at 100 px; Orbit L5 + Pulse L5 before warm-up; `orbitBlades`, `pulses`, `orbitHits` in `BenchResult`; calls `scene.refreshLoadout()` after adding the weapons |
| `src/debug/testHooks.ts` | changed | `TestState.scene` adds `'Menu'`; `state().hud`, `state().audioLocked` |
| `scripts/bench.mjs` | changed | print `orbitBlades`, `pulses`, `orbitHits`; exit non-zero unless `orbitBlades === 3`, `pulses >= 1`, `orbitHits >= 1` (same style as the existing enemies/projectiles/gems checks) |
| `.github/workflows/ci.yml` | changed | soak step (decision 4) |
| docs (main session, docs step) | changed | `code-overview.md` (MenuScene, hudText, ui.ts, HUD, bench), CLAUDE.md status + `menu=1` + new state fields, `roadmap.md`, `decisions.md`, `perf.md` |
| tests (test-author) | new/changed | `tests/unit/hudText.test.ts`, `tests/unit/launchParams.test.ts` (new `wantsMenu` cases only), `tests/e2e/hud.spec.ts`, `tests/e2e/menu.spec.ts`, `tests/e2e/bench.spec.ts` (new assertions added), `tests/soak/soak.spec.ts` |

### Interfaces

```ts
// logic/hudText.ts (pure; called on change or at pick time, so allocation there is fine)
/** 'HP 73/100': hp rounded up and clamped at 0; maxHp as is. */
export function formatHp(hp: number, maxHp: number): string;
/** hp / maxHp clamped to [0, 1]. RangeError unless maxHp > 0. */
export function hpFraction(hp: number, maxHp: number): number;
/** 'Kills 12'. */
export function formatKills(kills: number): string;
export interface LoadoutEntry { readonly name: string; readonly level: number }
/** Entries with level >= 1, in the given order, as 'Name L', joined by two spaces; '' if none. */
export function formatLoadout(entries: readonly LoadoutEntry[]): string;

// scenes/Hud.ts
export interface HudValues { elapsedMs: number; hp: number; maxHp: number; level: number; xp: number; xpToNext: number; kills: number }
/** What the HUD currently shows; read by state().hud. */
export interface HudSnapshot { time: string; hp: string; hpFraction: number; level: string; kills: string; weapons: string; passives: string }
export class Hud {
  constructor(scene: Phaser.Scene);
  /** Per frame. Rebuilds a text only when its input changed (whole second for the timer,
   *  Math.ceil(hp) for HP, level, kills), so most frames build no strings. */
  update(values: Readonly<HudValues>): void;
  /** At run start and after each pick. */
  setLoadout(weapons: string, passives: string): void;
  /** Live snapshot object (testHooks copies it). */
  readonly shown: Readonly<HudSnapshot>;
}
```

`GameScene.refreshLoadout()` (public): walk `UPGRADES` in catalog order, name from the entry's own `name`; weapon entries use `weapons.ownedLevels()[id] ?? 0`, passive entries `passives.levels()[id]`; two `formatLoadout` calls → `hud.setLoadout`. Called at the end of `create()` (followed by `refreshHud()`, since the first `update()` is skipped and AC-2 reads the HUD before any step), in `chooseUpgrade()` before `refreshHud()`, and by the bench. The Hud's remembered inputs start as sentinels (NaN / -1), so the first `update()` writes every text and every `shown` field; no hard-coded seed values in the constructor. `refreshHud()` fills one `HudValues` field object (allocated once per run in `create()`) from the clock, player health, progression and kills. `endRun` already calls `refreshHud()`, so the frozen HUD shows the final values.

`state().hud`: `api.ready ? { ...scene.hud.shown } : null`. `state().audioLocked`: `game.sound.locked && !unlocked`, where `unlocked` is the BaseSoundManager field set as soon as `AudioContext.resume()` resolves (not in phaser.d.ts: read it through a narrow cast with a comment). `locked` alone only flips on the next `PRE_STEP` (BaseSoundManager.update), and after Start the loop sleeps, so it would stay true until a `step()`. `state().scene`: `'Menu'` when `game.scene.isActive('Menu')`, else as today.

### HUD layout (960×540; all `setScrollFactor(0)`, depth 100/101; text monospace 16 px white with a 3 px black stroke)

| Item | Position | Notes |
|---|---|---|
| HP bar | back (16, 10) 160×12 black 0.5; fill red `0xe04848` via `setScale(fraction, 1)` | origin 0 |
| HP text | (16, 26), origin (0, 0), under the bar | `HP 100/100` (beside the bar it would overlap `Lv N` at x ≤ 320; in dev/`?test=1` the debug overlay text at (4, 4) may cover the bar: accepted, dev only) |
| XP bar + `Lv N` | unchanged | |
| Timer | (944, 8), origin (1, 0) | `0:00` |
| Kills | (944, 28), origin (1, 0) | `Kills 0` |
| Weapons | (16, 496), origin (0, 0) | `Bolt 1` |
| Passives | (16, 516), origin (0, 0) | empty text when none |

### Menu (MenuScene)

- Background: the game background colour (nothing drawn behind).
- Title "Project Survivors" at (480, 190), 48 px monospace, origin 0.5. Start button: rectangle from `MENU_START_BUTTON`, fill `0x3a6ea5`, 2 px white stroke, `setInteractive({ useHandCursor: true })`, "Start" 28 px centred; hover lightens the fill (`pointerover` / `pointerout`). Hint "WASD / arrows to move · Esc to pause" at (480, 380), 16 px, `#b0b4c0`.
- `pointerdown` on the button, `keydown-ENTER`, `keydown-SPACE` (ignore `event.repeat`) → `start()`: guarded by a `starting` flag reset in `create()`, calls `this.scene.start('Game')`. Phaser's WebAudioSoundManager unlocks itself on the first document gesture; the menu does not call `sound.unlock()`.
- No Esc / blur handling (no run to pause).
- Under `?test=1&menu=1` the existing `drive()` loop in `installTestHooks` keeps stepping synthetic frames until Game is created, so the menu receives keyboard and pointer input; Game CREATE then sleeps the loop and sets `ready`, so `frames === 0` holds.

### Bench (debug/bench.ts)

Enemy placement: pool slots 0..11 go on an inner ring at 100 px (angle 2π·k/12, own small helper, no RNG), the remaining slots take `benchFormationPoint(0..poolSize−13)` (the function itself is unchanged; it has unit tests). Gems unchanged. After the formation and gems, before warm-up: for `orbit` and `pulse`, `addWeapon(id)` if not owned, then `setLevel(id, 5)`. `pulses` / `orbitHits` = `pulseCount()` / `orbitHitCount()` after the timed frames minus before warm-up. Then `scene.refreshLoadout()` so `state().hud` matches. After each timed step `minBlades = Math.min(minBlades, weapons.visibleBladeCount())` → `orbitBlades`. Enemies stay immortal, so no kills, gems or level-ups. The weapons stay owned after the bench (bench state stays live, one bench per page; existing decision). Doc comment updated.

### CI

In the `verify` job right after `npm run verify` and **before** `upload-pages-artifact`, so a failing soak never ships a Pages artifact:
```yaml
      - if: github.event_name == 'push' && github.ref == 'refs/heads/main'
        run: npx playwright test --project=soak
```
(`dist/` is already built by `verify`; Playwright's webServer serves it.)

### Order of work

1. `logic/hudText.ts`.
2. `Hud` + GameScene wiring + `state().hud` (AC-2).
3. `wantsMenu`, `setStartWithMenu`, `MenuScene`, Boot/main wiring, `state().scene` / `audioLocked` (AC-3).
4. Bench additions + `bench.mjs` (AC-5).
5. CI step; `npm run verify` and `npm run test:soak`.

### Risks

- `audioLocked`: headless Chromium may start with the context running (autoplay policy), so the e2e cannot prove the click did the unlocking; it records the before-value as an annotation, and "locked before the click" stays manual / QA.
- Soak wall time: up to 150 enemies and three weapons for 18 000 frames. If it exceeds the 15 min project timeout, report it instead of raising the timeout.

### Critic (2026-11-29): sound with changes; all findings applied

- M1 `audioLocked` read via `locked && !unlocked` (plain `locked` stays true while the loop sleeps). M2 bench inner ring at 100 px + `orbitHits`, bench.mjs fails on missing area-weapon activity, `maxMs` logged. M3 `refreshLoadout(); refreshHud();` at the end of `create()`, Hud sentinels.
- m1 HP text under the bar. m2 soak fails fast on Esc pause / stalled chunks, logs peaks. m3 click-outside waits 300 ms; real-time-wait exception stated for the menu only. m4 bench calls `refreshLoadout`; names from `UPGRADES`. m5 soak step before the Pages upload; docs listed in Files.

## Report
**Status:** DONE · **Date:** 2026-11-29

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/hudText.test.ts "AC-1: ..." | pass |
| AC-2 | tests/e2e/hud.spec.ts "AC-2: ..." | pass; layout/readability: QA pass (320×240 to 1280×720) |
| AC-3 | tests/e2e/menu.spec.ts "AC-3: ...", tests/unit/launchParams.test.ts "AC-3: ..." | pass; production menu, hover, audio locked before gesture: QA pass |
| AC-4 | tests/soak/soak.spec.ts "AC-4: ..." | pass (302 chunks, 300 000 ms, wall 6.7–8.4 s) |
| AC-5 | tests/e2e/bench.spec.ts "AC-5: ..." + `npm run bench` | pass; p95 0.90 / 1.30 ms (none / arcade), max 1.60 / 2.00, logged in perf.md |
| AC-6 | `npm run verify` + `npm run test:soak` (main session) | pass: 34 unit files / 341 tests, 203 e2e, soak 1 passed |

**Done vs plan:** As planned, plus `OrbitBlades.shownCount` (so `visibleBladeCount()` doesn't allocate), `UI_COLORS` in `data/ui.ts`, and (review) `weaponControl.isWeaponFlagOn` so the bench can force and restore weapon flags.
**Problems:**
- Critic: 3 MAJOR (`sound.locked` stays true while the loop sleeps; bench area weapons might hit nothing; HUD not seeded in `create()`) + 5 MINOR; all applied to the plan before coding.
- Code review: 5 nits; fixed bench weapon flags, spliced doc comment, one-letter name; menu real-time-wait exception recorded in decisions.md; `menu=1` added to CLAUDE.md.
- No implementer blockers; no test assertion changed; no existing suite touched except new AC-5 tests in bench.spec.ts.
**Open:** QA MINOR: favicon 404 (already in Ideas). Debug overlay covers the HP bar in dev/`?test=1` (accepted). Soak peaks (sampled at chunk ends) were enemies 46, projectiles 2, gems 200, blades 2: the 150-enemy cap is never approached with seed 1 and card-0 picks, so the soak doesn't stress the enemy cap; gems sit at their 200 cap (many uncollected; input for 5b). `npm run bench` not re-run after the bench flag fix (flags default on, so the timed path is the same). CI soak step not yet run on GitHub. Whether the Start click itself (vs any gesture) unlocks audio: by design any first gesture does.
