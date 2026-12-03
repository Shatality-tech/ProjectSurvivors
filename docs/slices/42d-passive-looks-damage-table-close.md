# Slice 42d: passive evolution looks, run-end damage table, balance targets, phase 42 close

Phase 42, split in [42-knight-combat-rework.md](42-knight-combat-rework.md). Design:
[knight.md](../classes/knight.md) "Rework (phase 42)", decision 2026-12-03 (Knight rework).

## Goal

The player can see which passive evolutions they own (a temporary look each, art in phase 40)
and, at run end, which skills did the damage. Then the Knight rework is measured against its
targets and phase 42 closes (balance bot, `bench`, soak).

## Rules

| Item | Rule |
|---|---|
| Damage tally | Every damage amount that goes through `damageEnemy` is added to a per-run tally keyed by its source: the skill id for skill hits (also bursts, splash, landing blasts, free throws, reflects, projectiles: whatever skill dealt it), the status for poison and burn ticks (rows `Burn`, `Poison`). Amount = the number shown (after vulnerable), not capped by the enemy's remaining HP (overkill counts, as in VS). Flat adds (Aura Blade, Enchant Blade) count for the skill they ride on. |
| Evolutions | A skill and its evolution are separate rows (Bash and Sonic Wave), so the table shows what each did. |
| Bench `fireAt` | Counts like any hit (the bench never shows the end screen). |
| End-screen table | Under the existing time / kills / level lines: header `Damage`, then one row per source with damage > 0, sorted by damage (desc; ties by first hit), at most 8 rows (the rest summed in an `Other` row). Row: `Name  12,345  41%` (name, total rounded to an integer with thousands separators, share of the run total rounded to an integer %). Evolutions show `Name ★`. No damage dealt: the header and `No damage dealt`. |
| `state()` | `state().damage`: `{ source: string; name: string; total: number }[]` sorted as the table (all rows, no `Other`), live during the run; `state().gameOver.damageRows: string[]` (the formatted table rows) once ended. |
| Aura Blade look | While owned, the sword hit looks (Bash chop, Bowling Bash / Storm Blast swing and the slash streaks) are tinted pale blue `0x9fd8ff` instead of their normal tint ("blade glow"; RO Aura Blade's blue weapon aura). No new objects. |
| Enchant Blade look | While owned, the spear hit looks (strike jab, line thrust streaks, cone sweep streak, boomerang spear) are tinted violet `0xb48cff` (RO Enchant Blade's magic glow). Looks with their own colour (Phantom Thrust, Dragon Breath, drill, flurry) keep it. No new objects. |
| Spear Dynamo look | While owned, a faint red aura ring under the player (`0xff5a4a`, alpha 0.35, 56 px, slow pulse 0.9–1.0 scale over 1200 ms of run clock; RO Concentration / Spear Dynamo's red aura). One Image. |
| Dragon Training look | While owned, a temporary mount: a dark-green oval (`0x3f6e4a`, 44 × 18 px) under the player's feet, drawn below the Spear Dynamo ring; the player sprite is unchanged. Dragon art replaces it in phase 40. One Image. |
| Tension Relax look | While its ×3 rest regen is active (2 s without a hit), a soft green glow on the player (`0x7dff9a`, additive, alpha 0.4, pulsing over 800 ms); hidden at once when hit. One Image. |
| Look rules | Render only: no physics, RNG or clock change; the Images are created once per run (no per-frame allocation), follow the player after its movement each frame, hide at run end with the other looks (`hideEffects`). Seeded runs are unchanged. |
| Balance targets | Bot runs on `dist/` (`npm run balance -- <mode> <seed> smart --class knight`), seeds 1 and 2: **roam** kills > 32 by 5:00 (or at death); **circle** survives past 2:33 (or reaches 5:00). Baseline 2026-12-03: roam 15–32 kills; circle death 2:33. Slice 42 measured roam 311–612 kills, circle death 2:26–2:48. |

## Acceptance criteria

Common e2e setup: `?test=1&seed=1&class=knight`, `ready`, `setSpawning(false)`, `setPickup(false)`.

- **AC-1: damage tally.** Given a Knight with Bash and Pierce taken and 3 spawned enemies in range, when stepped until both have hit, then `state().damage` has a `bash` and a `pierce` row whose totals equal the skill's per-hit damage (from `state()` skill stats) × its hits landed (no vulnerable on the targets), sorted by total; a burn tick on an enemy (`applyStatus` burn) adds a `Burn` row; after Bash evolves into Sonic Wave, Bash's row stays and a `sonicWave` row grows. Unit: the tally (add, sort, ties by first hit, rows) and the table formatting (separators, %, `★`, `Other` past 8 rows, empty case).
- **AC-2: run-end table.** Given a run with damage dealt by 2 skills, when it ends (death via `spawn` with invincibility off, or the clock), then `state().gameOver.damageRows` lists those 2 rows in tally order with their % summing to 100 ± 1; a run ended before any hit shows `No damage dealt`. Look (readable, fits under the stats at 960×540 with 8 rows + `Other`, no overlap with the restart hint): manual / QA.
- **AC-3: Spear Dynamo, Dragon Training and Tension Relax looks.** Given a Knight who evolves each (with `takeUpgrade` up to both entries at Lv 5, then the evolution card), then `state().passiveLooks` shows `spearDynamo` / `dragonTraining` visible and following the player (position within 1 px after `setMove` + `step`); `tensionRelax` is visible after 2 s unhurt and hidden on the frame of a contact hit; without the evolutions all three are hidden; all are hidden after the run ends. Unit: the pulse scale/alpha formulas. Look: manual / QA.
- **AC-4: Aura Blade and Enchant Blade tints.** Given a Knight with Aura Blade, when Bash hits, then the chop and slash looks report tint `0x9fd8ff` in `state().strikes`; given Enchant Blade, a Pierce thrust streak reports `0xb48cff`; without them the normal tints are reported; Phantom Thrust's streak keeps its pale violet with Enchant Blade. Look: manual / QA.
- **AC-5: balance targets.** `npm run balance -- roam 1|2 smart --class knight` and `circle 1|2` meet the targets above; results (kills, level, survival, evolutions owned) are logged in the Report and in `docs/design-numbers.md` next to the baseline. Manual / doc (bot runs, not a test).
- **AC-6: phase close.** `npm run bench` (all scenarios) is no worse than the last logged run in `docs/perf.md` (p95 ≤ 12 ms, within noise of the slice 19g Knight row) and logged; `npm run test:soak` is green; the roadmap marks phase 42 done. Manual / doc.

## Test plan

| AC | Unit | E2E | Manual |
|---|---|---|---|
| AC-1 | `damageTally` add/sort/rows | Bash + Pierce + Burn + Sonic Wave rows | |
| AC-2 | `formatDamageRows` | `gameOver.damageRows` after death / no hits | table look (QA) |
| AC-3 | pulse formulas | `passiveLooks` visibility and follow | looks (QA) |
| AC-4 | | tints in `state().strikes` / line looks | looks (QA) |
| AC-5 | | | balance bot runs |
| AC-6 | | | bench, soak |

## Out of scope

- Real art for the looks (dragon mount, auras: phase 40); per-hit glow sprites.
- Damage per second, kills per skill, damage taken, a per-run history; the table on the pause screen.
- Tuning beyond what AC-5 needs (phase 45 Knight balance); stats (phase 43).
- The call-out readability idea (roadmap Ideas).

## Open questions

1. **If a balance target fails** (circling died at 2:26 on one seed in slice 42), which lever? Proposal: report the numbers and ask before changing anything; first candidate is Knight `contactDamageTaken` 0.75 → 0.65 (RO DEF), second the circle bot's own behaviour if it never picks defensive skills. Alternative: accept a miss and move the target to phase 45.
2. **Tally counts overkill** (VS-style "damage dealt", sum of the numbers shown). Alternative: cap at remaining HP (true damage). Proposal: overkill counts.
3. **Table size:** 8 rows + `Other`. Proposal as written (owner's builds have at most 5 actives + their evolutions' bases + ticks ≈ 10 sources).
4. **Looks:** tints on existing hit looks for Aura Blade / Enchant Blade (no new objects), Images for the other three. Alternative: a per-hit glow sprite (more readable, needs a pool). Proposal: tints.

**Approved 2026-12-03 (owner):** as proposed (ask before any balance change if a target fails; overkill counts; 8 rows + `Other`; tints for Aura Blade / Enchant Blade).

## Implementation plan

Read first: `docs/code-rules.md`; `docs/code-overview.md` rows for `run/CombatSystem.ts`, `run/GameScene.ts`, `skills/SkillSystem.ts`, the kind modules named below, `skills/TimedBonuses.ts` (a player-following look to copy), `ui/GameOverScene.ts`, `debug/testApi/`. No new pools, no RNG use, no change to hit order or damage. `damageEnemy` is a hot path: the tally update must not allocate.

### 1. Damage tally (rules, pure)
- New `src/run/rules/damageTally.ts`:
  - `class DamageTally`: `add(sourceId: string, amount: number)` (a `Map<string, Entry>`; the entry object `{ total, order }` is created on a source's first hit only, later hits mutate it: no per-hit allocation) (no `reset()`: `CombatSystem` is rebuilt every run); `rows(): { source: string; total: number }[]` sorted by total desc, ties by first-hit order (allocates; `state()` / run end only); `grandTotal`.
  - `formatDamageRows(rows, nameOf: (source) => { name: string; evolved: boolean }, maxRows: number): string[]` (no default; callers pass `END_SCREEN_DAMAGE.maxRows`; rules never import `data/`): `Name  12,345  41%` (name, `Math.round` total with `,` thousands separators done by hand, not `toLocaleString`, so tests are locale-free; share = round(total / grand × 100)); `Name ★` for evolved; past `maxRows` the rest summed in `Other`; empty → `['No damage dealt']`. Column alignment: pad name (including the 2 characters of ` ★`) to the longest name, number right-aligned (monospace font). Rounded shares may sum to 100 ± (rows − 1) %; accepted (decisions.md).
- Constants in `src/data/ui.ts`: `END_SCREEN_DAMAGE = { maxRows: 8, … }`.

### 2. Attributing every hit
- `SkillHooks.hitEnemy(enemy, damage, sourceId: SkillId)` (`skills/kinds/skillKind.ts`): every caller passes the skill that dealt it:
  - `StrikeHitter` (`skill.def.id`; also add a `hitCount` incremented in `hitAndRoll`, exposed as `state().strikes.hits` for AC-1), `StrikeLaunch.execute(skill)`, `StrikeFinisher.execute(skill)`, `ConeSweeper`, `LineThruster`, `NovaEmitter`, `OrbitBlades` (its `hitEnemy` field gets the same signature), `CounterProcs` (the block hit at its existing skill; `reflect()` passes `skill.def.id` into `hitAround(damage, radius, sourceId)`).
  - `LandingBlasts`: a preallocated `sourceIds: SkillId[]` (filled once in the constructor, one per pending slot); `track(…, sourceId)` and `explode(…, sourceId)` take it, including the immediate-explode path for a killed target (pending landings survive evolutions: store the id, not a slot).
  - `Boomerang`: a `sourceId` field set at throw. Free throws: `throwFree` gets a `sourceId: SkillId` parameter; `StrikeFinisher.afterHit` passes the striking skill's `skill.def.id` (not the bounce def it throws with), so free-throw damage lands on the `hundredSpears` row (unit or e2e test for that).
  - `Projectile`: a `sourceId` field set in its fire/reset method from the skill; `CombatSystem.onProjectileHit` passes it.
- `CombatSystem.damageEnemy(enemy, rawAmount, source, element, tallyKey: string)`: after `amount` is computed and before the kill, `this.tally.add(tallyKey, amount)` (only for active enemies and a live run, i.e. after the existing early return). Ticks pass the status id (`'burn'`, `'poison'`). `CombatSystem` owns `readonly tally = new DamageTally()` (fresh each run with the system). `GameScene`'s hook becomes `hitEnemy: (enemy, amount, id) => this.combat.damageEnemy(enemy, amount, 'hit', null, id)`. Check every other `damageEnemy` caller (`grep`) and give it a key.
- Name lookup (`run/GameScene.ts` or a small helper beside it): skill id → `SKILLS[id].name`, `evolved` = the id is an `EVOLUTIONS[*].skill`; status ids → `Burn` / `Poison` (capitalised status name).

### 3. Run-end table
- `RunSummary` gains `damageRows: string[]` (filled in `endRun` with `formatDamageRows(combat.tally.rows(), nameOf)`).
- `GameOverScene` (y from the top at 540 px height; scale with the existing centre logic if it uses `height`): title 48 px at y 70, Time / Kills / Level 24 px at 130 / 160 / 190, `Damage` header 18 px at 235, rows 16 px monospace (18 px line) from 260 (9 lines → ends ≈ 422), restart hint at 500. Default `summary` gets `damageRows: []`.
- `state().damage` (`debug/testApi/state/buildState.ts`, type in `types.ts`): `combat.tally.rows()` mapped to `{ source, name, total }`; `[]` when `combat` is not yet created (guard as `GameScene` does for other run parts); `state().gameOver.damageRows` comes with `RunSummary`.

### 4. Hit-look tints (Aura Blade, Enchant Blade)
- New `src/skills/rules/passiveLooks.ts` (pure): `interface HitLookFlags { auraBlade: boolean; enchantBlade: boolean }`; `swordLookTint(normal: number, flags): number` (Aura → `0x9fd8ff`), `spearLookTint(normal: number, flags): number` (Enchant → `0xb48cff`); pulse formulas for §5 (`dynamoRingScale(nowMs, periodMs, minScale, maxScale)`, `relaxGlowAlpha(nowMs, periodMs, maxAlpha)`). All colours, periods and sizes are passed in as parameters (no `data/` import in `rules/`); the constants live in `data/skills.ts` `PASSIVE_LOOKS`.
- `SkillSystem` owns one mutable `hitLookFlags: HitLookFlags` object, passed by reference to `StrikeHitter`/`StrikeLooks`, `LineLooks`, `ConeLooks`, `BoomerangThrower`. Applied only where a look starts (not per frame):
  - Strike: add `swordTint` and `jabTint` to `StrikeAim` (filled in `fillAim` and `tryLaunchStrike`); the sword image uses `aim.swordTint` instead of `aim.flashTint`, the jab `aim.jabTint` instead of `aim.color`. Weapon `sword` / `chop` → `swordTint` and `slashTint` through `swordLookTint`; weapon `jab` → `jabTint` and `slashTint` through `spearLookTint`. `flashTint` (impact flash, launch look tint) and `color` (also feeds the flurry) stay untouched; `drill` / `flurry` unchanged.
  - Line: look `plain` only (Pierce) → `spearLookTint`; `wave` (Sonic Wave) and `phantom` keep their colour.
  - Cone: the Brandish sweep streak (default style) → `spearLookTint`; Dragon Breath's style keeps its colours.
  - Boomerang: `spec.tint` → `spearLookTint(def.color, flags)`.
- `GameScene.refreshLoadout()` (already runs at run start and after each pick) sets the flags from `evolutionTracker.ownsEvolution('auraBlade' | 'enchantBlade')`.
- State: `state().strikes` gains `swordTint` (latest strike's sword `tintTopLeft`); `state().lines` gains `lastThrustTint`; `state().bounces` gains `lastTint`.

### 5. Player looks (Spear Dynamo, Dragon Training, Tension Relax)
- New `src/skills/PassiveLooks.ts` (Phaser, looks only): three Images created once per run. Textures (a ring, an oval, a soft glow): three new `TEXTURE_KEYS`, generated where the other look textures are generated, once per game (never in the `PassiveLooks` constructor: a restart would regenerate an existing key), depths: mount below the player, ring below the player above the mount, glow above the player (ADD blend). `setOwned({ spearDynamo, dragonTraining, tensionRelax })` from `refreshLoadout()`; `update(nowMs)` from `GameScene.onPostUpdate` (after Arcade copies body positions onto sprites; PRE_UPDATE or `update()` would lag a frame), returning early once `runEnded` (`endRun` can fire during physics and POST_UPDATE still runs that frame, so without the guard the looks reappear after `hide()`): positions to the player's feet/centre, ring scale pulse, glow alpha pulse; Tension Relax glow visible only when owned and `player.isRestRegenActive(nowMs)` (new tiny Player method: `restRegen !== null && nowMs − lastDamagedMs ≥ restRegen.afterMs`, via a pure `isRestActive` in `player/rules/regen.ts`; it follows the regen rule exactly, so a blocked hit (Counter Attack), which does not reset the rest timer, keeps the glow: the glow shows when the ×3 regen is really on). `hide()` called from the run-end path with the other looks. No allocation in `update`.
- State: `state().passiveLooks = { spearDynamo, dragonTraining, tensionRelax: { visible, x, y } }` (read off the Images).

### 6. Tests already depending on changed shapes
- Critic survey: no unit test builds `SkillHooks` stubs; the only `gameOver` deep-equal (`gameover.spec.ts:98`) compares two snapshots and still passes. No existing test should need changes.

### 7. Measurements (main session, after verify)
- Balance: `npm run build`, then `npm run balance -- roam 1 smart --class knight`, `roam 2`, `circle 1`, `circle 2` (one at a time). Targets per Rules; if one fails, stop and ask the owner (approved Q1).
- `npm run bench` → `docs/perf.md`; `npm run test:soak`.

### Order of work
1 (with unit tests) → 2 → 3 → 4 → 5 → `npm run verify` → step 7 (main session).

### Docs (main session, step 8)
- `docs/code-overview.md`: `CombatSystem` (tally, `tallyKey`), `damageTally.ts`, `GameOverScene` (table), `SkillHooks.hitEnemy` source id, `PassiveLooks.ts`, `passiveLooks.ts`, new `state()` fields.
- `docs/design-numbers.md` §26: look colours/sizes, balance results vs baseline. `docs/decisions.md`: tally rules, look choices. `docs/perf.md`: bench row. Roadmap: phase 42 done, "Next" → phase 43.

## Report
**Status:** DONE · **Date:** 2026-12-03

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/run/damageTally.test.ts "AC-1: …"; tests/e2e/damageTable.spec.ts "AC-1: …" (Bash/Pierce totals = per-hit × hits, Burn row, Sonic Wave row, free throws → hundredSpears, overkill, zero-damage no row) | pass |
| AC-2 | damageTally.test.ts "AC-2: …" (format, %, ★, Other, empty, unknown id); damageTable.spec.ts "AC-2: …" (death, No damage dealt); look: QA | pass; QA saw Victory / Game Over tables |
| AC-3 | tests/unit/skills/passiveLooks.test.ts, tests/unit/player/restActive.test.ts; tests/e2e/passiveLooks.spec.ts "AC-3: …" | pass; looks seen by QA |
| AC-4 | passiveLooks.test.ts "AC-4: …"; passiveLooks.spec.ts "AC-4: …" (Aura on Bash, Enchant on Pierce / boomerang, Phantom unchanged) | pass |
| AC-5 | balance bot (manual) | roam 811 / 531 kills (met); circle died 2:32 / 3:14 (seed 1 missed by 1 s; owner accepted, phase 45) |
| AC-6 | bench, soak (manual) | bench p95 1.6–2.3 ms, same as 42b2 row; soak 3 passed; phase 42 closed |

**Done vs plan:** as planned, except: `damageEnemy` params required (no defaults); name lookup in `run/damageSources.ts`; `ConeLookStyle.spearLook` flag; Aura/Enchant tint colours stay in `skills/rules/passiveLooks.ts` (tests fix a 2-arg signature); `lines.lastThrustTint` records any non-wave thrust (the Phantom test needs it); restart hint at y 440 (QA).
**Problems:** 3 test-setup errors (swapped % indexes; evolution-card rotation picks Dragon Training before Spear Dynamo; `line.spec.ts` deep-equal missing the new field), fixed by test-author keeping each assertion. Review (high): 7 nits; fixed zero-damage rows and unknown-id crash (regression tests first), look depths below enemies (−4 / −5), `combat` private + `damageTally` getter; kept the tint location and `lastThrustTint` scope (above) and `★` (HUD uses it too). QA: hint overlapped the HUD passive list (moved to y 440).
**Open:** QA MINOR: the Spear Dynamo ring and Dragon Training oval are small and faint in a crowd (owner to judge; art in phase 40). Not verified: the 8 rows + `Other` layout and `★` column alignment on screen (fallback-font width), the Time's up layout, the visual tints other than Aura Blade on Bash, layering with Magnum Break's glow and Endure's aura.
