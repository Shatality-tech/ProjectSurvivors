# Slice 13: Ship the MVP (Phase 7)

## Goal

Ship the MVP as the baseline before the RO migration: a README that describes the game as it is, a public URL that plays from the first click to the end screen and back with no console errors, and `verify` + `test:soak` green. No new features.

## Starting point (checked 2026-11-30)

- Pages works: `https://shatality-tech.github.io/ProjectSurvivors/` returns 200 and serves the built game (relative `./assets/` paths). The last CI runs on `main` (`ea91254`, `a2de06c`) are green, including soak and deploy. So the Phase 1 leftover ("owner sets Pages source to GitHub Actions") is done.
- Local `main` is 1 commit ahead of `origin/main` (`d4d650f`, Phase 8 docs only; game code is the same as the deployed build).
- `/ProjectSurvivors/favicon.ico` returns 404. A real browser logs that as a console error ("Failed to load resource"), which breaks the Done-when. The e2e boot test doesn't catch it today.
- README is from before Phase 0a: "Tech stack (planned)", "Not scaffolded yet", License "TBD".

## Acceptance criteria

- **AC-1 (README).** Given the repo, when a reader opens `README.md`, then it has: a one-paragraph pitch; the play link (the Pages URL); controls (WASD/arrows, Esc pause, M mute, sound button, mouse/Enter on menus); the rules as built (3 weapons Fireball/Orbit/Pulse, 4 passives, 3 enemies, boss at 4:00, win by killing it, loss on death or at 5:00); stack with versions (TypeScript, Vite, Phaser 3.90.0, Vitest, Playwright); the commands from CLAUDE.md that a contributor needs (`install`, `dev`, `build`, `verify`, `test:soak`, `bench`, `balance`) and the `?test=1&seed=N` mode in one line; a credits section (Kenney Tiny Dungeon CC0, Aureolus_Omicron "15 Melodic RPG Chiptunes" CC0, generated SFX CC0) pointing at `ASSETS.md`; links to `docs/`; the license chosen in Q1. Nothing in it says "planned", "not scaffolded" or "TBD".
- **AC-2 (no favicon 404).** Given the production build, when `index.html` loads, then it declares an icon inline (`<link rel="icon" href="data:image/svg+xml,...">`, a small generated shape, no file in `public/`, so no `ASSETS.md` row), and the browser makes no request that fails or returns ≥ 400 during boot to the "Click to begin" screen.
- **AC-3 (GameOver hint).** Given the end overlay, when it is shown, then the hint reads "Press Enter, Space or click to restart" (Space already restarts; the text omitted it, QA slice 04).
- **AC-4 (full run on the public URL).** Given the deployed build at the Pages URL (after the owner pushes this slice), when a player clicks to begin, starts from the menu, plays to a win or a loss, and restarts, then there are no console errors or page errors at any point, music and SFX play, and the second run starts with a clean HUD (0:00, 0 kills, level 1).
- **AC-5 (green).** `npm run verify` and `npm run test:soak` are green locally, and CI on `main` is green (verify, soak, deploy) for the pushed commit.

## Test plan

| AC | How |
|---|---|
| AC-1 | manual / review (main session checks every item in the list against the README) |
| AC-2 | e2e `tests/e2e/build.spec.ts` "AC-2: dist/index.html declares an inline data: icon"; e2e `tests/e2e/boot.spec.ts` "AC-2: production boot makes no failed or ≥ 400 requests" (no `?test=1`, listen to `requestfailed` and `response` until the Click to begin screen is up, then wait for network idle via `page.waitForLoadState('networkidle')`, no fixed sleeps) |
| AC-3 | unit `tests/unit/ui/endScreenText.test.ts` "AC-3: the restart hint mentions Enter, Space and click" (the text moves into a pure `ui/rules/` module; `state().gameOver` keeps its exact shape) |
| AC-4 | manual / QA: qa-playtester on the local production build (`vite preview` of `dist`, the same files CI deploys) during the slice; after the owner pushes, qa-playtester (or the owner) repeats the run on the public URL |
| AC-5 | command output (`verify`, `test:soak`); CI status read from the GitHub API after the push |

## Out of scope

- New features or balance changes. Every other item in roadmap "Ideas" stays there.
- Stripping `__test` hooks from the production build (Post-MVP).
- MP3 fallback for Safari/iOS music (Ideas).
- Audio volume tuning: the owner does it by ear in `data/audio.ts` if wanted; not a blocker.

## Decisions (owner, 2026-11-30)

- **Q1 License:** MIT for the code (`LICENSE`, `"license": "MIT"` in package.json). Assets keep their own licences in `ASSETS.md`.
- **Q2 Fix-ups:** only the favicon and the GameOver hint. Everything else stays in Ideas.
- **Q3 Push:** commit proposed at hand-off; after approval, commit and push, then QA on the live URL and append the result to the Report.

## Implementation plan

Small slice, 3 code files plus docs; no plan mode, no critic.

1. **`index.html`** (AC-2): in `<head>`, after `<title>`, add
   `<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><rect width='16' height='16' rx='3' fill='%23111'/><path d='M8 2 L13 8 L8 14 L3 8 Z' fill='%23ff8a2a'/></svg>" />`
   (an orange diamond on dark, matching the Fireball colour; `#` escaped as `%23`). Vite keeps `data:` hrefs as is; check `dist/index.html` after build. Prettier must accept the line (run `npm run format` if it rewraps).
2. **`src/ui/rules/endScreenText.ts`** (new, AC-3): move `OUTCOME_TITLES` out of `GameOverScene.ts` and export it, plus `export const RESTART_HINT = 'Press Enter, Space or click to restart';`. Doc comments per code-rules. No Phaser import (it imports only the `RunOutcome` type from `run/rules/`, which is allowed).
3. **`src/ui/GameOverScene.ts`**: import `OUTCOME_TITLES` and `RESTART_HINT` from `./rules/endScreenText`; `addLine(110, RESTART_HINT, 20)`. No behaviour change otherwise.
4. **`LICENSE`** (new): standard MIT text, `Copyright (c) 2026 Artur Kakhanovich`. **`package.json`**: add `"license": "MIT"` (keep `"private": true`). Main session does this (not src/ or tests/).
5. **`README.md`** (AC-1): main session rewrites it per AC-1. Play link `https://shatality-tech.github.io/ProjectSurvivors/`.
6. Tests (test-author): `tests/unit/ui/endScreenText.test.ts` (AC-3: `RESTART_HINT` contains "Enter", "Space" and "click"; `OUTCOME_TITLES` has the three titles Victory / Time's up / Game Over); `tests/e2e/build.spec.ts` (AC-2: `dist/index.html` has `rel="icon"` with an `href` starting `data:image/svg+xml`); `tests/e2e/boot.spec.ts` (AC-2: open `/` with no query, collect `requestfailed` and responses with status ≥ 400, wait until the canvas is visible and `page.waitForLoadState('networkidle')`, expect both lists empty). Note: music loads in the background after Boot; `networkidle` waits for it, which is fine (local, 9.8 MB).
   *(test-author: headless Chromium under Playwright never requests `/favicon.ico`, so the boot test passed before the fix; it guards other failed requests. The `build.spec` icon check is the real AC-2 guard, and the live check in AC-4 confirms it in a real browser.)*

Order: tests (test-author) → steps 1–3 (implementer) → steps 4–5 (main session) → `verify` → `test:soak` → QA on `vite preview` of `dist` (AC-4 local part) → code review → docs (roadmap item 7 checked once the live check passes; CLAUDE.md status line: Phase 7 done) → Report → hand-off, commit, push, live QA.

## Report
**Status:** DONE · **Date:** 2026-11-30

| AC | Test | Result |
|---|---|---|
| AC-1 | manual / review: README checked against the AC-1 list by the main session (claims verified in code: controls, Heal rule, content names) | pass |
| AC-2 | tests/e2e/build.spec.ts "AC-2: dist/index.html declares an inline data: icon"; tests/e2e/boot.spec.ts "AC-2: production boot makes no failed or >= 400 requests" | pass (boot test passed before the fix too: headless never requests the favicon) |
| AC-3 | tests/unit/ui/endScreenText.test.ts "AC-3: ..." (4 tests) | pass; QA saw the hint on the end overlay |
| AC-4 | manual / QA: local production build (`vite preview`, no query): click to begin → menu → run → Game Over at 2:20 → Space restart → clean HUD; Esc, M, card click and 1/2/3 work; no console errors, no failed requests | pass: local build and public URL (`9013f48`, bundle `index-DVFX5H50.js`, fresh context): 37 requests all 200, no `/favicon.ico` request, no console or page errors; death at 1:33 → Enter restart → clean HUD; Esc, M work. Not checked live: click/Space restart (Space checked locally), boss/win, audible audio |
| AC-5 | `npm run verify` green (497 unit, 301 e2e); `npm run test:soak` green (2 passed) | pass: local, and CI run 46404400477 on `9013f48` (verify, soak, deploy all success) |

**Done vs plan:** as planned. Prettier rewrapped the icon `<link>` over several lines (href unchanged).
**Problems:** Stop hook failed once mid-slice (test imported `endScreenText` before the implementer created it; expected, resolved). Code review (low) flagged a missing Space handler: false positive, `GameOverScene.ts:49` binds `keydown-SPACE` and QA restarted with Space.
**Open:** QA polish note: the end overlay text sits over the frozen swarm (existing Idea, slice 03). Boss/win path and music not exercised in this QA run (covered by e2e and soak). Two Ideas removed from the roadmap (favicon, GameOver hint) as done. Pages publishes from the `main` branch as well as the CI deploy ("pages build and deployment" run on each push), so the live page is the raw source page for ~1 min after a push; the owner must set Settings → Pages → Source = GitHub Actions (noted in roadmap Next).
