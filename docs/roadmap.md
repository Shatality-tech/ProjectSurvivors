# Roadmap

Progress tracker, built from `docs/dev-plan.md` §7. Each phase is one or more slices (`/slice`) and must meet the Definition of Done (dev-plan §4.3). Check an item when its slice is committed. `[~]` = started but unfinished; the linked spec's `## Report` says where to resume.

## Phases

- [ ] **0. Foundation**: Vite + TS strict, Phaser 3.90.0 pinned, ESLint/Prettier, Vitest, Playwright, `verify` scripts, `check-assets.mjs`, `ASSETS.md`, debug overlay, `__test` hooks with deterministic `step()`, pre-commit, phaser-patterns skill filled in, CLAUDE.md updated.
  Done when: `npm run verify` is green, including one e2e test that boots `?test=1`, calls `step(1000)` and asserts `state().elapsed === 1000` with no console errors.
- [ ] **1. Player**: movement (normalized diagonals), camera follow, tiling background, HP model, placeholder art.
  Done when: unit test for movement vector math; e2e holding right for `step(1000)` moves x by `speed ± 1px`.
- [ ] **2. Enemies**: pooled enemies, spawn ring outside the camera, chase, separation strategy decided by measurement, contact damage with invulnerability frames, player death leading to a GameOver stub.
  Done when: 300 enemies at 60 FPS locally; pool size doesn't grow after warmup; e2e idle player with spawned enemies dies and GameOver shows.
- [ ] **3. Weapons**: WeaponSystem reading `data/weapons.ts`, auto-targeted projectile, enemy HP and death.
  Done when: unit tests for cooldown and damage math; e2e `spawn` 10 enemies, `step(10000)`, all dead.
- [ ] **4. Progression**: XP gems (pooled), magnet, XP curve, level-up overlay pauses the game, 3 seeded unique choices, upgrades applied.
  Done when: unit tests for XP curve and `pickUpgrades` (no dupes, max level, deterministic); e2e `grantXp` opens the overlay, `pickUpgrade(0)` changes the stat, game resumes.
- [ ] **5. Content & difficulty**: 3 weapons, 3 enemies, 4 passives, `waves.ts` schedule, boss at 5:00, timer, win and lose.
  Done when: unit tests for `waveAt(t)` and data validation; e2e soak of 5:00 with invincibility, no errors, entity caps respected, boss spawns.
- [ ] **6. Art, audio, game feel**: Kenney/AI art, SFX, music, hit flash, screen shake, damage numbers (pooled).
  Done when: `check:assets` green; QA playtest has no major issues; perf budget still met.
- [ ] **7. Polish & ship**: menu, pause, volume settings, game-over stats, restart, `vite base` set for GitHub Pages, deploy.
  Done when: a public URL; a full run plays from menu to win or lose to restart with no console errors.

## Next

Phase 0, run through `/slice` (see `docs/claude-setup.md` Step 7).

## Post-MVP

More characters, meta upgrades with `localStorage`, more maps, gamepad, touch controls, GitHub Actions CI running `verify`.

## Ideas

Out-of-scope ideas noted during slices. Not implemented unless the user asks.
