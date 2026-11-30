# Slice 09: Balance pass (Phase 5b)

## Goal

Tune the numbers so a run feels right in real play. A careful player levels up steadily and can kill the boss before 5:00. A careless one dies. Guard the result with a seeded scripted run (e2e + soak), then the owner plays to confirm.

## Evidence (probe runs before this slice, 2026-11-29)

A throwaway Playwright bot (`?test=1`, seeded, `setMove` + `pickUpgrade`) played full runs against the production build. Policies: **circle** = fixed 8-direction pattern, 1.5 s per direction, no dodging. **roam** = 16 s loop plus dodging enemies inside 130 px. **kite** = flees everything within 220 px. Bots are a rough stand-in for a player and don't seek gems or the boss on purpose.

| Numbers | Bot (runs) | Level at 1:00 / 2:30 / 4:00 | Max gap between level-ups | Outcome | Boss HP left at 5:00 |
|---|---|---|---|---|---|
| Today (pickup 48, boss 2000) | kite ×3 | 2 / 3–4 / 4–5 | 55–77 s | 2 time-up, 1 death at 4:10 | 1978–2000 |
| Today | circle ×3, idle ×2 | 2–3 / – | 30–59 s | all died at 1:04–2:02 | – |
| Today | circle, invincible | 3 / 7 / 8 | 58 s | time-up | 1789 |
| Pickup 100 | roam ×4 | 3 / 6–8 / 7–11 | 40–64 s | all time-up, min HP 25–100 | 1751–1940 |
| Pickup 100, boss 800 | roam ×3 | 3 / 6–7 / 7–9 | 45–64 s | all time-up | 578–740 |
| Pickup 100, boss 800 | circle, invincible, seeds 1–2 | 4 / 8 / 11–12 | 33–40 s | time-up | 584–592 |
| Pickup 100, boss 800, speed 105 | roam ×4, circle inv | same | same | all time-up | 552–720 |
| Pickup 100, XP curve base 3, boss 1000 | roam ×4 | 3 / 6–8 / 8–10 | 40–62 s | all time-up | 553–956 |

Findings:
1. **XP is left on the ground.** Bolts kill at up to 400 px, gems are collected within 48 px. One run ended with 197 XP uncollected after collecting only ~58. Pickup 100 roughly doubles the level reached by 2:30.
2. **The boss loses only ~200–250 HP per minute in every variant.** Bolt aims at the nearest enemy, which is almost always fodder in front of the boss. Faster boss (105 px/s) and lower HP don't change the rate. HP alone can't fix this without making the boss trivial for a player who walks into it.
3. Changing the XP curve (base 5 → 3) barely moved the first level-up (still 13–43 s). Gem collection is what holds it back, not the curve.
4. Without dodging, players die around 1:05–2:15. With dodging they never fell below 25 HP. Enemy numbers look fine for now. The owner playtest decides.

## Acceptance criteria

**AC-1: Tuned numbers (unit).** `PLAYER.gemPickupRadius === 100` (Magnet stays +30% per level → L1 130 px, L5 250 px). `ENEMIES.boss.hp === 800` (speed 75, contact 30, radius 40 unchanged). Everything else in `src/data/` is unchanged. `docs/design-numbers.md` §1, §2, §7 (Magnet "At L5") and §8 match. §8's sanity math is replaced by the measured table from this slice.

**AC-2: Bolt prefers the boss (unit + e2e).** If the boss is alive and within a bolt's range, the first bolt of a shot aims at the boss. The other bolts take the 2nd, 3rd... targets from the nearest regular enemies in range. Bolts left over when targets run out go to the first bolt's target (the boss), as today. If the boss is out of range or dead, targeting is unchanged.
- Unit: the targeting function picks the boss index over a nearer regular enemy when the boss is in range. It ignores the boss beyond range, and it falls back to the nearest when there is no boss.
- e2e (`setSpawning(false)`, `setInvincible(true)`, only Bolt on): boss spawned at (300, 0), walker at (0, 150). After the first shot reaches the boss (`step(1000)`), `boss.hp === 790` and the walker still has 10 HP. With the boss at (500, 0), beyond the 400 px range, and the walker at (0, 150): after `step(600)`, `kills === 1` and `boss.hp === 800`. The walker dies to the first shot, and the boss needs ~1.33 s to walk into range.
- e2e multi-bolt: Bolt brought to L2 (2 bolts, 10 dmg) with a Bolt-only pool, boss alone at (300, 0) → after `step(1000)` `boss.hp === 780`. Same with a walker added at (0, 150) → `boss.hp === 790` and the walker is dead.

**AC-3: Seeded scripted run to 2:30 (e2e, `tests/e2e/balance.spec.ts`).** `?test=1&seed=1`, `setInvincible(true)`, spawning on, all weapons on, full upgrade pool. Loop: `setMove` to direction `k = floor(elapsedMs / 1500) mod 8` (angle `k·45°`, starting at +x, y down, so clockwise on screen), then `step(250)`. Answer each level-up with `pickUpgrade(0)`, repeating while one is open. Stop at `elapsedMs ≥ 150000`.
- Level at the stop is in **[7, 10]**. With AC-1 numbers and this exact loop (250 ms steps, before boss priority existed), seeds 1/2/3 measured 7/8/8, with a longest gap up to 2:30 of 37 s. The range tolerates small tuning without a test change.
- No gap longer than 45 000 ms between run start and the first level-up, or between consecutive level-ups (run-clock times).
- No console errors.

**AC-4: Seeded scripted run to 5:00 (soak, `tests/soak/balance.spec.ts`).** Same setup and loop as AC-3, until the run ends.
- The boss takes damage: at the end `boss.hp < 800` or the outcome is `won`.
- The outcome is `won` or `timeUp`. No console errors.
- Level, level-up gaps (and the longest), kills and boss HP are **logged, not asserted**, for the Report. Re-measured with this loop, the late gaps are 53 s (seed 1, ~3:00) and 78 s (seed 3). Card-0 picks make weak builds, so the 45 s rule after 2:30 is judged by AC-5 (owner playtest + QA measurements), not by this bot. Owner decision 2026-11-29.

**AC-5: Owner playtest (manual).** The owner plays 3 runs on the production build (`npm run build && npm run preview`, no params). Pass: at least 1 win, at least 1 death, and no level-up gap the owner feels exceeded ~45 s. The qa-playtester also measures real gaps through `state()`. If the owner's runs miss, this slice does one more tuning round: the main session proposes changes from the owner's notes, the owner approves, the implementer applies them and verify runs again. If a second round would still be needed, record it under Open and close the slice.

**AC-6: Close.** `npm run verify` and `npm run test:soak` green. Roadmap 5b checked, decisions logged.

## Test plan

| AC | Unit | E2E | Soak | Manual / QA |
|---|---|---|---|---|
| AC-1 | data values (update the tests that pin 48 / 2000, see Open question 3) | | | |
| AC-2 | targeting picks the boss | boss vs walker | | |
| AC-3 | | `balance.spec.ts` | | |
| AC-4 | | | `balance.spec.ts` | |
| AC-5 | | | | owner 3 runs, QA gap measurements |
| AC-6 | | | | main session runs verify + soak |
| probe (Q4) | | | | main session runs `npm run balance -- roam 1` once and checks the JSON |

## Out of scope

- Boss attacks or phases, new enemies, weapons or passives.
- XP curve changes (finding 3). Enemy stat and wave table changes unless the AC-5 playtest calls for them.
- Ideas-list items other than the "48 px pickup radius" one, which this slice resolves. Orbit's dead zone stays: Orbit builds did fine in the probes.

## Open questions

1. **Boss fix: Bolt priority (AC-2), or HP only?** Recommended: Bolt prefers the boss in range, plus boss HP 800. Alternative: HP only, roughly 250–300 to be killable at the measured rate. That makes the boss trivial for a player who walks into it with Orbit/Pulse, and still unkillable for one who doesn't.
2. **Pickup radius 100 and Magnet +30% (L5 = 250 px)?** Alternative: Magnet +20% (L5 = 200 px), so Magnet doesn't hoover up half the screen.
3. **Existing tests that pin the old values** get their expected numbers updated (a deliberate data change, not a weakened test): `tests/unit/weapons.test.ts:62` (48 → 100), `tests/unit/passives.test.ts:53,55` (62.4 / 120 → 130 / 250), `tests/unit/enemies.test.ts:23` (boss 2000 → 800), `tests/e2e/loadoutRestart.spec.ts:34` and `tests/e2e/passives.spec.ts:109` (48 → 100), and `tests/e2e/boss.spec.ts:114` (the `hp >= 2000` wait loop → `>= 800`). The test-author also checks e2e tests that drop gems 48–100 px from the player and expect them to stay put, and lists any it changes. OK?
4. **Keep the probe bot?** Commit it as `scripts/balance-probe.mjs` with `npm run balance -- <policy> <seed>` (prints a JSON summary like the table above; uses the installed `@playwright/test` and serves `dist/` like the bench, no new dependency). It's reusable for Phase 6 tuning. Recommended: yes. Alternative: keep it out of the repo.
5. **AC-3 in `verify`.** The 2:30 scripted run adds ~10–15 s to `npm run verify`. OK, or move it to soak only?

All five answered by the owner (2026-11-29): approved as proposed. Bolt boss priority + boss HP 800; pickup 100 with Magnet +30%; pinned tests updated; probe committed as `npm run balance`; AC-3 stays in `verify`.

Clarification (plan): bolts beyond the number of targets go to the **first bolt's target**, as today. With boss priority, that is the boss.

## Implementation plan

**Data (AC-1).** `src/data/player.ts`: `gemPickupRadius: 100`. `src/data/enemies.ts`: boss `hp: 800`. Nothing else in `data/` changes. GemSystem and passives read these constants already, so no system change. The main session updates `docs/design-numbers.md` in the docs step.

**Bolt boss priority (AC-2).**
- `src/logic/targeting.ts`: add
  ```ts
  /**
   * Index of the first bolt's target: `priorityIndex` if that candidate is active and within
   * `range` (inclusive) of the origin, else findNearestInRange(...). -1 if nothing is in range.
   * priorityIndex -1 (or out of bounds) means no priority. No allocation.
   */
  export function findPriorityOrNearestInRange(
    originX: number, originY: number, candidates: readonly TargetCandidate[],
    range: number, priorityIndex: number,
  ): number
  ```
- `src/systems/EnemySystem.ts`: add `get bossIndex(): number`, the boss slot's index in `members()` (= regular pool size, the last member). The doc comment states that it relies on the group's child order never changing (members are created once and never removed, see the constructor).
- `src/systems/WeaponSystem.ts` `update()`: the first target becomes `findPriorityOrNearestInRange(player.x, player.y, targets, range, this.enemies.bossIndex)` (rename `nearestIndex` → `firstIndex`). Bolts 1..count−1 keep the existing `findNearestInRange` call with `excludedIndices`. Bolt 0's target is already `excludedIndices[0]`, so a prioritized boss is excluded and the next bolts take the k-th nearest regular enemies. The fallback for missing targets stays "the first target". Update the `update()` doc comment. `fireAt` and the bench are unchanged (no boss in the bench).
- No new allocation; the hot path gets one extra distance check per shot.

**Tests (test-author).**
- `tests/unit/targeting.test.ts`: `AC-2: ...` cases for `findPriorityOrNearestInRange`: priority in range beats a nearer candidate; priority beyond range → nearest; priority inactive → nearest; priority −1 → nearest; nothing in range → −1; range is inclusive.
- Pinned values (Open question 3, extended after the critic): `tests/unit/weapons.test.ts:62` → 100, `tests/unit/passives.test.ts:53,55` → 130 / 250, `tests/unit/enemies.test.ts:23` → `[800, 75, 30, 0, 40]`, `tests/e2e/loadoutRestart.spec.ts:34` → 100, `tests/e2e/boss.spec.ts:31` (`2000` → 800) and `:114` loop → `>= 800`. `tests/e2e/progression.spec.ts:61-72`: the "stays put" gem is dropped at exactly 100 px (pickup is inclusive), so move it to 150 px. `tests/e2e/passives.spec.ts:95-113`: Magnet L1 radius 62.4 → 130, and in the Magnet test and its control drop the gem at 115 px (between 100 and 130) instead of 60, with titles updated. Same intent, new numbers. `orbit.spec.ts:116` and `pulse.spec.ts:77` now attract their kill gem (thin margin): add `setPickup(false)` in their setup if the gem isn't what they test. Also check every e2e test that uses gem pickup distances, boss HP or kill counts that could shift with the new numbers (`progression.spec.ts`, `passives.spec.ts` Magnet radius, `boss.spec.ts`, `outcome.spec.ts`, `hud.spec.ts`) and report each changed expectation with the reason. Assertions change only where they encode the old number.
- `tests/e2e/bossTargeting.spec.ts`: AC-2's e2e cases, single bolt and multi-bolt (Bolt L2 via a Bolt-only pool with the existing helpers; `setWeapons(false, 'orbit')` / `'pulse'` aren't needed; a fresh run owns only Bolt).
- `tests/e2e/balance.spec.ts` (AC-3) and `tests/soak/balance.spec.ts` (AC-4): share one helper `tests/e2e/balanceRun.ts` exporting `runScriptedPattern(page, { untilMs })`. It returns `{ levelUpTimesMs: number[], finalState }`. One entry per level gained (a jump of 2 levels pushes two entries with the same time), holding the run-clock time when the level was observed. Read `elapsedMs` from `state()` fresh before each `setMove` (paused frames inside a step don't advance it). Call `collectErrors` before `goto`. Use `test.setTimeout` (the 2:30 run is ~600 steps, the 5:00 run ~1200). "All weapons on" means the default flags; a fresh run owns only Bolt, so don't force Orbit/Pulse. The loop sets the direction from `elapsedMs` before each step and answers level-ups with `pickUpgrade(0)` while one is open. It stops at `elapsedMs ≥ untilMs` or when `gameOver` is non-null. The soak spec logs level, gaps, kills and boss HP.
- Probe check (manual): none.

**Probe script (Q4).** `scripts/balance-probe.mjs` + `package.json` script `"balance": "npm run build && node scripts/balance-probe.mjs"`. Usage `npm run balance -- <policy> <seed> [smart|first] [inv]`, with policies `circle | roam | kite | idle`. `smart` (default) picks by the priority list orbit > pulse > bolt > might > haste > swiftness > magnet > heal, `first` picks card 0, `inv` turns on `setInvincible(true)`. Add a `--chunk <ms>` option (default 100). It starts `vite preview` on port 4175 like `scripts/bench.mjs`, plays one run in headless Chromium with `--chunk` ms steps, and prints one JSON line: policy, seed, outcome, timeS, kills, level, level at 1:00 / 2:30 / 4:00, boss HP, uncollected gems/XP, min HP, max gap, gaps, picks. The throwaway probe is saved as a rough draft in `docs/slices/09-probe-draft.mjs.txt` (delete it once the script exists) (it expects a server already running on 4173 and reads `CHUNK` from the environment). Write `scripts/balance-probe.mjs` from it in the code style (named functions, JSDoc, no one-letter names, passes ESLint/Prettier). Exit code 1 on console errors. Not part of `verify`.

**Order of work.** 1) test-author: unit + e2e + soak tests (they fail until step 2). 2) implementer: data values, `findPriorityOrNearestInRange`, `bossIndex`, WeaponSystem, then `npm run verify`. 3) implementer: probe script + npm script. 4) Main session: `npm run test:soak`, `npm run balance -- roam 1`, then QA and the owner playtest (AC-5). If AC-3's level lands outside [7, 10] with the planned numbers, stop and report; don't retune silently.

**Risks.** Boss priority only matters once the boss is out (4:00), so AC-3 is unaffected. Late-game gaps are only logged (AC-4) and are judged in AC-5. The gem tests affected by radius 100 are listed above; the test-author reports any others it finds.

**Critic (2026-11-29): sound with changes.** Applied: the full list of pinned tests (progression 100 px gem, Magnet 115 px, boss.spec:31, orbit/pulse pickup margin); AC-3 thresholds re-measured with the exact 250 ms loop; the probe copied into the repo; one entry per gained level in the helper, with a fresh `elapsedMs`, a timeout and errors collected before `goto`; AC-2 wording on extra bolts plus a multi-bolt e2e case; the `bossIndex` order assumption documented. Accepted as is: test:soak now runs two 5:00 runs (each ~13–25 s wall time), logged in decisions.

## Round 2 (AC-5 tuning round, owner approved 2026-11-30)

**Owner run 1:** 5:00, level 14, 957 kills, boss alive. "Boss was blocked by other enemies, so my weapons couldn't reach him most of the time." Difficulty otherwise OK.
**Probe:** letting the boss pass through other enemies alone left 642–770 of 800 HP (worse than round 1's 408–650), so it was not chosen. Bolts with pierce 1 stop at the first enemy in their path. Owner chose: boss-seeking bolts + boss at 3:30.

**AC-7: Boss-seeking bolts (unit + e2e).** A bolt fired at the boss (first-bolt priority, or a leftover bolt that goes to the boss) is *boss-only*. It passes through regular enemies without hitting them, hits only the boss, and is released after `range` px as usual. Bolts fired at regular enemies are unchanged (they hit the first enemy in the path).
- Unit: `projectileMayHit(bossOnly, targetIsBoss)` in `logic/targeting.ts`: true unless `bossOnly && !targetIsBoss`.
- e2e (`setSpawning(false)`, `setInvincible(true)`, `setPickup(false)`, fresh run, Bolt L1 only): boss at (300, 0), walker at (150, 0), right in the bolt's path. After `step(1000)`: `boss.hp === 790`, the walker has 10 HP, `kills === 0`.
- e2e control: the walker alone at (150, 0) dies to the first shot as before. Existing weapon tests already cover this, so no new test is needed if one exists.

**AC-8: Boss at 3:30 (unit + e2e).** `BOSS_SPAWN_MS === 210000`. The boss spawns once at 3:30 (with spawning off too), 600 px from the player. The wave table, the 5:00 loss and the "boss alive or won" rules are unchanged; the soak's "boss active from" threshold becomes 210000.
- Tests pinned to 240000 for the boss get the new number, with the same intent: `tests/unit/waves.test.ts:32`; `tests/e2e/boss.spec.ts` lines 15/47/141/173 (titles say 3:30); `tests/e2e/outcome.spec.ts` lines 68/92/94; `tests/soak/soak.spec.ts:16,40`; `tests/soak/balance.spec.ts:5` (comment). Wave-row tests at 240000 (`waves.test.ts:70`, `waveSchedule.test.ts`) are about the wave table and stay as they are.

**AC-5 continues:** the owner plays the remaining runs on the round 2 build (3 in total, at least 1 win and at least 1 death).

**Plan.**
- `src/data/waves.ts`: `BOSS_SPAWN_MS = 210000` (doc comment).
- `src/logic/targeting.ts`: `projectileMayHit`.
- `src/entities/Projectile.ts`: a public `bossOnly` flag, set by `launch` through a new trailing parameter `bossOnly = false`, so every launch resets it.
- `WeaponSystem.fireAt(id, fromX, fromY, toX, toY, bossOnly = false)` passes it through. In `update()` the flag is `targetIndex === this.enemies.bossIndex`. The bench keeps calling `fireAt` without it.
- `GameScene.onProjectileHit`: before the hit-list check, `if (!projectileMayHit(projectile.bossOnly, enemy === this.enemies.boss)) return;` (no registerHit, so the bolt flies on).
- No allocation.
- Order: test-author, then implementer, then verify + soak, then the main session runs probes **one at a time** (the probe uses a fixed port 4175; parallel runs fail), then a short QA re-check, then the owner plays.

## Report
**Status:** DONE · **Date:** 2026-11-30

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/weapons.test.ts, passives.test.ts, enemies.test.ts (pinned values updated) | pass |
| AC-2 | tests/unit/targeting.test.ts "AC-2: …" (9 cases); tests/e2e/bossTargeting.spec.ts (4 cases) | pass |
| AC-3 | tests/e2e/balance.spec.ts "AC-3: scripted run to 2:30 …" | pass: level 7, gaps 16/16/28/9/21/38 s + trailing 22 s |
| AC-4 | tests/soak/balance.spec.ts "AC-4: …" | pass: level 11, 392 kills, boss 522.8 HP left, time-up, longest gap 53.5 s (logged) |
| AC-5 | manual: owner 3 runs | run 1 (round 1): 5:00 time-up, level 14, 957 kills, boss alive. After round 2 the owner reported "it's fine now" (per-run outcomes not given, so the at-least-1-win / at-least-1-death split is not recorded) |
| AC-7 | tests/unit/targeting.test.ts "AC-7: …" (4); tests/e2e/bossTargeting.spec.ts "AC-7: …" (boss-seeking + control) | pass |
| AC-8 | tests/unit/waves.test.ts; boss.spec.ts, outcome.spec.ts, soak.spec.ts updated to 3:30 | pass |
| AC-6 | `npm run verify` (210 e2e, 354 unit) + `npm run test:soak` (2 passed) | pass; roadmap checked |

**Done vs plan:** as planned. Additions: the EnemySystem constructor checks the boss slot index, and the probe validates the seed and exits 1 when it hits the step limit (code review).
**Problems:**
- Critic: two gem e2e tests were missing from the pinned list, and the thresholds came from 100 ms probe steps. Both fixed, and the thresholds re-measured with the exact 250 ms loop.
- The re-measure showed late gaps of 53–78 s with card-0 picks, so on the owner's decision AC-4 logs gaps instead of asserting them.
- The probe draft in `scripts/` broke `typecheck`, so it was moved to a `.txt` file until the implementer rewrote it.
- QA MAJOR 1: no bot run killed the boss (408–800 HP left).
- QA MAJOR 2: late gaps of 45–89 s in 7 of 8 dodging bot runs.
- Both QA findings are tuning questions, not code bugs, and go to AC-5 / round 2.
- Code review: docs were stale (fixed in the docs step). Nits fixed: WeaponSystem doc comment, bossIndex check, probe seed and step limit, and the AC-3 empty/trailing gap check.
**Open:**
- QA MINOR: kite play levels slowly (2 / 5 / 6), and dodging players are rarely in danger.
- The AC-3 e2e costs ~45 s on one worker.
- No human has played the tuned build yet.
**Round 2:** verify 354 unit / 210 e2e green, test:soak 2 passed (scripted soak now won at ~3:48). Probes run one at a time: roam seeds 1–4 → 1 win, boss 34–118 HP left in the others; kite → 448 / 720 left. The code review (low) found nothing. QA re-check skipped: the probes cover the change and the menu/production path is unchanged.
**Open (after round 2):**
- Late level-up gaps are still up to 94 s in some bot runs. The owner accepted the feel.
- Kite-style play levels slowly.
- The probe can't run in parallel (fixed port 4175).
