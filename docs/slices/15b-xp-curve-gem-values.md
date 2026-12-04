# Slice 15b: XP curve and gem values

Phase 15 ([roadmap](../roadmap.md), World I), split in [15-stage-engine-prontera-culvert.md](15-stage-engine-prontera-culvert.md). Design: [ro-migration.md](../ro-migration.md) §3 "Time and level targets", [design-numbers.md](../design-numbers.md) §3.

## Goal

Replace the MVP XP curve with one paced for a 20-minute, 4-stage run: fast first level-ups, level ~8 at the stage 1 boss (4:00), level ~10 at 5:00, and a gentle (linear-step) slope after level 10 so that level 25 (first evolutions) and 40 stay reachable in later stages. Gem XP gets a per-stage multiplier so later stages can pay more XP per kill without touching enemy data.

## Baseline (bot, `dist/`, today's curve `5 + 4(L−1) + (L−1)²`, Knight `--stats str,vit,str,dex`)

| Run | Level at 1:00 / 2:30 / 4:00 | Level at 5:00 | Kills | XP left on the ground |
|---|---|---|---|---|
| circle 1 | 4 / 8 / 12 | 14 | 1011 | 415 |
| circle 2 | 4 / 8 / 12 | 12 | 1022 | 779 |
| roam 1 | 2 / 5 / 11 | 13 | 864 | 376 |
| roam 2 | 2 / 4 / 8 | 8 | 695 | 802 |
| Wizard roam 1 | 2 / 7 / 11 | 14 (stage 2 reached) | 829 | 20 |

Collected XP grows about as `0.01·t²` (t in s) on the circling runs: ~32 at 1:00, ~210 at 2:30, ~660 at 4:00, ~1 050 at 5:00. Roaming collects less (the bots don't go after gems).

## Proposed curve

`xpToNext(L)`, the XP to go from level L to L+1:

| L | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10+ |
|---|---|---|---|---|---|---|---|---|---|---|
| xpToNext | 5 | 10 | 25 | 50 | 60 | 170 | 190 | 210 | 240 | 240 + 10·(L − 9) |
| total to reach L+1 | 5 | 15 | 40 | 90 | 150 | 320 | 510 | 720 | 960 | … |

Cumulative checkpoints: level 8 = 510, level 10 = 960, level 19 = 3 570, level 25 = 5 760, level 30 = 7 860, level 40 = 12 810 (today: 393 / 2 550 / ~6 300 / … to level 10 / 19 / 25).

What this gives with stage 1 income (circling bot ≈ `0.01·t²`): level 2 at ~0:15, 3 at ~0:30, 4 at ~1:00, 5 at ~1:40, 8 at ~3:45, 10 at ~5:10. A slower collector (roam 1) gets level 8 at ~4:00 to 4:15.

Later stages must pay more XP per minute to reach level 19 at ~9:00 (2 610 XP in stage 2, about 2.6× stage 1's ~1 000) and 40 at ~19:00. That is what the per-stage gem multiplier is for. Stage 2 is still the placeholder, so its value is a first guess, retuned when phase 17 makes Payon Forest real.

## Acceptance criteria

- **AC-1 (curve).** `xpToNext(L)` returns the table above (5, 10, 25, 50, 60, 170, 190, 210, 240 for L 1–9, then `240 + 10·(L − 9)`). `totalXpToReach(8)` = 510, `(10)` = 960, `(25)` = 5 760, `(40)` = 12 810. RangeError for invalid levels, as today.
- **AC-2 (stage gem multiplier).** Given `StageDef.gemXpScale` (stage 1 Prontera Culvert: 1, stage 2 placeholder: 3), when a regular enemy dies, its gem is worth `enemy.xp × gemXpScale` (an integer; the boss still drops none). On stage 2 a walker's gem is worth 3, a brute's 12. A gem that merges into the oldest gem at the cap adds its scaled value. Gems dropped in stage 1 and credited by the field clear keep their stage 1 value.
- **AC-3 (HUD and level-up flow unchanged).** The XP bar fills as `xp / xpToNext(level)` with the new values (e.g. at level 4 with 25 XP into the level it reads 50 %); `grantXp(totalXpToReach(5))` from a fresh run opens exactly 4 level-ups; `?level=N` still starts at level N with 0 XP toward the next.
- **AC-4 (balance check).** On `dist/`, the four Knight runs (circle and roam × seeds 1, 2, smart picks, `--stats str,vit,str,dex`) reach level 8 at a median time between 3:00 and 5:00 (stage 1 boss at 4:00 ± 1 min), and none reaches level 2 later than 0:30. Results (levels at 1:00 / 2:30 / 4:00 / 5:00, survival, kills) and one Wizard run are logged in `docs/design-numbers.md`. If a circling Knight now dies before 4:00 (fewer level-ups means fewer stat points and skills), that is reported to the owner, not fixed here (phase 45 Knight balance).

## Test plan

| AC | Unit | E2E | Manual |
|---|---|---|---|
| 1 | `xpCurve.test.ts`: table values, linear tail, cumulative checkpoints, RangeError | – | – |
| 2 | stage data validation (`gemXpScale` a positive integer on every stage) | `setStage(2)`, kill a walker and a brute → gem XP 3 and 12; stage 1 walker gem 1 | – |
| 3 | – | XP bar fraction from `state().hud`; `grantXp(totalXpToReach(5))` → 4 level-ups; start level test unchanged | bar looks right |
| 4 | – | – | balance bot runs (manual / QA, logged numbers) |

**Intended test changes (need owner approval with this spec):** `xpCurve.test.ts` AC-1 table and the "58 / 393 / 830" cumulative test get the new values; slice 19 AC-6 literals (`totalXpToReach(5)` 58 → 90) change too. E2E literals that assumed the old curve (`grantXp(58)` = 4 level-ups in `progression.spec.ts` and the `runHooks.ts` "Bolt to level 5" helper; any other `grantXp(<literal>)` sized for a level) switch to `totalXpToReach(n)` from the shared curve, so they keep their meaning ("4 level-ups") and stop hard-coding the curve. `grantXp(15)` = 2 level-ups still holds (5 + 10). No assertion about behaviour changes.

## Out of scope

Elites, chests and pickups (15c), fused spawns (15d), gem colours or sizes by value, a gem magnet toward the player, stage 2+ income tuning beyond the first-guess multiplier (phase 17 onwards), Knight survival tuning (phase 45), changes to stat points per level.

## Open questions (proposed answers)

1. **Curve shape:** a short table for L 1–9, then +10 per level (VS-style linear steps), rather than one formula. A single power or quadratic formula can't give 5 / 10 first steps, level 8 at ~510 *and* a gentle slope to level 40. OK?
2. **Where the curve lives:** stays in `progression/rules/xpCurve.ts` (a pure rule; the table is a named constant there, mirrored in design-numbers §3), like today. OK?
3. **Gem multiplier per stage, not per-enemy XP:** later rosters can reuse 1 / 1 / 4 XP enemies, and stage income is tuned with one number. Stage 2 placeholder = 3 for now. OK?
4. **Fewer level-ups in stage 1 (≈10 instead of ≈13):** stat points and skill picks drop to match. Accept for now and look at survival in phase 45? (Proposed: yes.)
5. **Balance target metric:** median of the four Knight runs, since a single roam run varies a lot (level 8 to 13 at 5:00 today). OK?

**Approved 2026-12-04** (spec, intended test changes and proposed answers 1–5 as written).

## Implementation plan

Small slice (4 `src/` files, no new system): no plan mode, no critic.

1. **`src/progression/rules/xpCurve.ts`**: replace the formula with a named constant `EARLY_XP_TO_NEXT = [5, 10, 25, 50, 60, 170, 190, 210, 240] as const` (index L − 1, L 1..9) and `LATE_XP_STEP = 10`; `xpToNext(L)` = table for L ≤ 9, else `240 + LATE_XP_STEP · (L − 9)` (use the last table entry, not a literal 240). Same RangeError guard. `totalXpToReach` unchanged (loop over `xpToNext`). Update the doc comments (point to design-numbers §3).
2. **`src/data/stages.ts`**: `StageDef.gemXpScale: number` (doc: integer multiplier on a regular enemy's gem XP in this stage); Prontera Culvert 1, placeholder 3. Stage data validation (where `stages.test.ts` checks the table) must require a positive integer.
3. **`src/run/CombatSystem.ts`**: `CombatParts.gemXpScale: () => number` (read lazily at each kill, like `critChance`); the drop becomes `gems.drop(deathX, deathY, xp * this.parts.gemXpScale())`. The boss path is unchanged (no gem). No allocation.
4. **`src/run/GameScene.ts`**: pass `gemXpScale: () => this.stages.def.gemXpScale` in the `CombatSystem` parts.
5. Nothing else reads the curve's numbers: HUD, `buildState`, `?level=N` and the field-clear credit go through `xpToNext` / gem values already. `xpLeft` / `state().gems.xpTotal` show scaled values (the E2E for AC-2 reads `gems.xpTotal` with pickup off).

**Tests (test-author):** `tests/unit/progression/xpCurve.test.ts` (AC-1, update the old-curve tests as listed under intended changes), `tests/unit/data/stages.test.ts` (`gemXpScale` validation and the two values), a new `tests/e2e/gemXpScale.spec.ts` (AC-2: stage 1 Tarou gem 1, `setStage(2)` walker 3 / brute 12, pickup radius 0 via `setPickup`), AC-3 in `progression.spec.ts` (XP bar 50 % at level 3 with 15 XP; `grantXp(totalXpToReach(5))` → 4 level-ups). Replace every curve-sized `grantXp(<literal>)` in `tests/e2e/` (`grep -rn "grantXp(" tests/e2e`) with `totalXpToReach(n)` imported from `src/progression/rules/xpCurve` (as other helpers already do); keep `grantXp(15)` / `grantXp(0)`.

**Order:** test-author → implementer (steps 1–4) → `npm run verify` → balance runs (main session: 4 Knight + 1 Wizard, logged in design-numbers) → docs.

**Amendment (owner, 2026-12-04, after implementation):** L3 30 → 25 and L4 60 → 50; the 15 XP moved to L5–7 (95 / 135 / 175 → 100 / 140 / 180), so totals from level 8 on are unchanged (510 / 960 / 5 760 / 12 810) and level 5 needs 90. Reason: the slice 09 scripted run (`balance.spec.ts`) had a 45.9 s gap at level 4 → 5, over its 45 s limit; the owner chose to smooth the curve and keep the limit. Also owner-approved: `balance.spec.ts` 2:30 range 7–10 → 5–7; soak check also accepts `stage.transition === 'clear'` (boss dead inside the 2 s window, confirmed by a logged run).

**Amendment 2 (same owner direction "smooth the curve, keep the 45 s limit"):** with 100 at L5 the scripted run's trailing gap from level 5 (95.6 s) to the 2:30 stop was 54.5 s. L5–7 become 80 / 150 / 190 (totals 90 / 170 / 320 / 510 for levels 5–8); level 8 and later totals are unchanged.

**Amendment 3 (owner):** amendment 2 left the same 54.5 s trailing gap (level 5 at 95.5 s, level 6 at 170 total not reached by 2:30). L5 / L6 become 60 / 170 (level 6 at 150 total; level 7 and later unchanged). If `balance.spec.ts` still fails, the fallback is `MAX_GAP_MS` 45 000 → 55 000 with no further tuning (owner).

**Test notes (review):** AC-2 "stage 1 gems keep their stage 1 value at the field clear" holds by construction (the scale is applied once, at drop time, in `CombatSystem`); its E2E can't tell the difference today because stage 1's scale is 1 and only a non-last stage clears. Revisit when a stage with scale ≠ 1 can clear (phase 17). AC-3 "the bar reads 50 %": the E2E checks `xp / xpToNext` from state; the bar's look is manual / QA (`Hud` fills from the same two values).

## Report
**Status:** DONE · **Date:** 2026-12-04

| AC | Test | Result |
|---|---|---|
| AC-1 | `tests/unit/progression/xpCurve.test.ts` "AC-1: …" (table, linear tail, slope, cumulative 90 / 960 / 1 740, checkpoints, RangeError) | pass |
| AC-2 | `tests/unit/data/stages.test.ts` "AC-2: …" (3); `tests/e2e/gemXpScale.spec.ts` "AC-2: …" (8: stage 1 1 / 4, stage 2 3 / 12 / 3, merge at cap, boss no gem, field clear) | pass (field-clear case holds by construction, see Test notes) |
| AC-3 | `tests/e2e/progression.spec.ts` "AC-3: …" (bar 50 % at level 4 with 25 XP, 4 level-ups from `totalXpToReach(5)`, one short); `startLevel.spec.ts` unchanged | pass; bar look checked by QA |
| AC-4 | balance bot (manual) | partial: level 8 median 3:37 (met); level 2 at 0:34 / 0:38 on roam bots (missed, same as baseline); circling Knights die 3:24 / 4:00 (reported) |

**Done vs plan:** as planned; the curve table was amended 3 times by the owner (see Amendments) to keep the slice 09 45 s gap limit.
**Problems:** test-author wrote level 5 = 200 (that's level 6) → fixed. Old-curve literals in `evolution.spec` (`+200`), `balance.spec` (7–10 → 5–7, owner), `stats.spec` golden (`xpToNext` 17 → 25) updated. Soak failed on a pre-existing race (boss dead inside the 2 s clear window, index still 1), confirmed by a logged run → check also accepts `transition === 'clear'` (owner). `balance.spec` gap 45.9 s, then 54.5 s → curve amendments 1–3; final max gap 44.9 s (thin margin).
**Open:** circling Knight now dies before the stage 1 boss (phase 45); AC-4 level 2 ≤ 0:30 missed for roaming bots (they don't kill early); stage 2 gem scale ×3 is a guess (phase 17); the field-clear gem-value E2E can't discriminate until a scale ≠ 1 stage can clear; L5 → L6 jumps 60 → 170 (shape driven by the gap test). QA: SHIP, no BLOCKER/MAJOR; MINOR: `setPickup(0)` misuse by QA (hook takes a boolean), not a bug. Review (medium): no correctness bugs; 4 nits (docs, test discrimination, HUD bar) handled in docs / Test notes. Verify green (1869 unit, 1064 e2e), soak 3 passed.
