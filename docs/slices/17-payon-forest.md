# Slice 17: Payon Forest (stage 2 roster, Wolf leap, ground, music)

Phase 17, one slice (closes the phase). Source: [roadmap.md](../roadmap.md) phase 17, [ro-migration.md](../ro-migration.md) §3 (stage 2 = Payon Forest: Spore walker, Wolf swarmer, Bigfoot brute), phase 44 rule "one non-chaser per stage roster, each stage's choice in its phase" (owner choice 2026-12-11: **Wolf leaper**), owner choice 2026-12-11 on music: **the owner adds one track** from the same CC0 pack.

## Goal

The placeholder "Stage 2" becomes Payon Forest: its own three enemies with stage-2 numbers (tougher than the culvert), a Wolf that crouches and pounces, a forest ground and its own music. The stage 2 boss stays the placeholder boss until phase 18 (Eddga).

## Rules (numbers go to design-numbers.md §2 and §28)

- **Stage 2 def:** id `payonForest`, name `Payon Forest`, ground `forest`, music `forest`, roster walker `spore`, swarmer `wolf`, brute `bigfoot`, waves and wave events reused from stage 1 (`WAVES`, `WAVE_EVENTS`), boss `boss` (placeholder, 800 HP, `BOSS_NAMES.boss` stays "Stage 2 Boss" until phase 18), `gemXpScale` 3 (unchanged), `mvpCard` null (still the last stage).
- **Enemies** (first guesses; HP about ×2.2 the culvert, so stage 2 feels harder at level ~10; RO sizes from memory):

| Id | Role | HP | Speed px/s | Contact dmg | XP | Radius px | Size | Behaviour |
|---|---|---|---|---|---|---|---|---|
| `spore` | walker | 24 | 65 | 10 | 1 | 14 | medium | chase |
| `wolf` | swarmer | 14 | 120 | 7 | 1 | 11 | medium | charge (leap tuning) |
| `bigfoot` | brute | 110 | 55 | 18 | 4 | 24 | large | chase |

  The stage 2 elite is the Bigfoot ×8 = 880 HP (existing elite rule, no change).
- **Charge tuning per enemy:** `CHARGE_TUNING` moves onto the def (`EnemyDef.charge`, required when `behaviour` is `'charge'`). Thief Bug Male keeps today's numbers exactly (range 60–200 px, wind-up 600 ms, 360 px/s × 500 ms, cooldown 4000 ms, first 1500 ms). **Wolf leap:** range 40–160 px, wind-up 400 ms, 450 px/s × 300 ms (135 px), cooldown 3000 ms, first leap 1000 ms after spawn. Same cycle, cancels, resets and no RNG as slice 44. The ground line of the wind-up look is as long as that enemy's dash.
- **Crossing-swarm wolves never leap:** event swarm members keep their straight run (no steering, as 44b). Closing-ring members are Spores (chase).
- **Art (temporary until phase 40, Kenney Tiny Dungeon):** Spore = the slime tile (108) at 32 px with an orange-brown tint `0xc8783c`; Wolf = the grey beast tile (124) at 24 px; Bigfoot = the brown furry tile (111) at 48 px. Placeholder fill colours distinct from the others.
- **Ground:** `GroundId` `field` is renamed `forest` (same dark-green recolour of the pack floor; the placeholder was its only user).
- **Music:** new track key `forest` = `rpgchip07_the_shrine_of_mysteries.ogg` from *15 Melodic RPG Chiptunes* (Aureolus_Omicron, OpenGameArt, CC0; from `assets-sources/15_melodic_rpg_chiptunes_ogg.zip`), volume 0.35 like battle, looped, loaded in the background like the others. Stage 2 crossfades to it at the stage load (existing `playMusic(def.music)`); its boss still switches to `boss`. The e2e music stub covers the new key. ASSETS.md row.
- **Balance probe:** `npm run balance -- … --stage 2 --level N` starts the bot run in stage 2 (via `setStage(2)` after ready, and the existing `&level=N`), so stage 2 numbers can be judged while no bot clears the GTB.

## Acceptance criteria

- **AC-1 (stage data):** Unit: `STAGES` ids are `['pronteraCulvert', 'payonForest']`; stage 2 has name `Payon Forest`, ground `forest`, music `forest`, roster `spore` / `wolf` / `bigfoot`, boss `boss`, `gemXpScale` 3, `mvpCard` null, waves `WAVES`, events `WAVE_EVENTS`; the three enemies have the numbers in the table above and roles walker / swarmer / brute; every stage roster has a non-chaser (the placeholder skip is removed); every `charge` def has a charge tuning and Thief Bug Male's equals slice 44's numbers; `ENEMY_ART` has entries for the 3 new ids with the frames and sizes above; `MUSIC.forest` exists with loop true.
- **AC-2 (stage 2 plays):** Given a seeded run, When the stage 1 boss dies and the MVP card is picked (or `setStage(2)`), Then `state()` shows stage id `payonForest`, the name banner and HUD stage read `Payon Forest`, the ground key is `forest`, the wanted music is `forest`, and after 60 s of stage 2 every active regular enemy is a `spore`, `wolf` or `bigfoot` (by type id), with at least one of each seen.
- **AC-3 (Wolf leap):** Given stage 2, invincible, skills off, spawning off, the player still, and one Wolf spawned 250 px away, When we step, Then it stays in `chase` until within 160 px and 1000 ms old; then `windup` with speed 0 for 400 ms; then `dash` at 450 px/s for 300 ms on the locked direction; then `chase` with no new wind-up for 3000 ms. A Wolf closer than 40 px stays in `chase`. A stun in wind-up cancels as slice 44. Thief Bug Male's cycle is unchanged (the slice 44 charger.spec stays green unmodified apart from the tuning import).
- **AC-4 (swarm wolves and elite):** Given stage 2, When a crossing swarm starts (`startWaveEvent`), Then no swarm Wolf ever enters `windup` while it crosses; and at stage time 2:00 the elite is a Bigfoot with 880 HP.
- **AC-5 (looks and music, manual / QA):** Spore, Wolf and Bigfoot read as three different creatures at 1x in a crowd; the Wolf's wind-up tint and its shorter ground line are visible and point where it leaps; the forest ground shows after the clear; the forest track is heard in stage 2 and the boss track when its boss appears.
- **AC-6 (balance and cost):** `npm run balance -- roam|circle 1|2 --class knight --stats str,vit,str,dex --stage 2 --level 10` runs and reports survival, level and kills at stage 2 boss time; logged in design-numbers §28 and decisions, no target (owner judges; phase 45). `npm run bench` p95 no worse than slice 16d (≤ 12 ms budget); `npm run test:soak` green (phase close).

## Test plan

| AC | Unit | E2E | Manual |
|---|---|---|---|
| AC-1 | `data/stages.test.ts`, `data/enemies.test.ts`, `data/art.test.ts`, audio data test | — | — |
| AC-2 | — | `payonForest.spec` (new) | — |
| AC-3 | `chargeBehaviour.test.ts` with the Wolf tuning | `payonForest.spec`; `charger.spec` unchanged | — |
| AC-4 | — | `payonForest.spec` | — |
| AC-5 | — | — | QA |
| AC-6 | — | — | balance, bench, soak, logged |

**Intended test changes** (to confirm with the owner): `stages.test` ids, ground `field` → `forest`, `stageAt` last id; `stages.spec` and `mvpReward.spec` `'placeholderField'` / `'Stage 2'` → `'payonForest'` / `'Payon Forest'`; `enemies.test` removes the placeholder skip and reads Thief Bug Male's tuning from its def (same values); `art.test` enemy art count 8 → 11; the e2e music stub serves the `forest` key too. Specs that count stage 2 enemies by role are unaffected (roles kept).

## Out of scope

Eddga and its Bigfoot summons (phase 18); cards for Spore / Wolf / Bigfoot (adding them changes the stage 1 MVP chest draw; phase 18 with the Eddga card, or later); a stage 2 wave table with more density (reused; phase 45 tunes); enemy elements; RO art and sounds (phase 40); Knight balance (phase 45).

## Open questions (resolved, owner 2026-12-11)

1. Music file: Claude picked `rpgchip07_the_shrine_of_mysteries.ogg` from `assets-sources/15_melodic_rpg_chiptunes_ogg.zip` (same CC0 pack as the other tracks; 2.2 MB, mysterious tone for a forest). The owner may swap it by ear.
2. Numbers: approved as first guesses.
3. Density: stage 1 wave table and events reused; density per stage is phase 45.
4. Balance probe `--stage` / `--level`: in this slice.

Spec approved 2026-12-11.

## Implementation plan

Order: data → motion and look → asset and audio → probe → docs. No new system, no new pool, no new RNG stream; seeded stage 1 runs must stay identical (Thief Bug Male tuning unchanged, no draw added).

1. **`src/data/enemies.ts`**
   - `EnemyId` adds `'spore' | 'wolf' | 'bigfoot'`; three `ENEMIES` entries with the spec table (colours: spore `0xc8783c`, wolf `0x8a8f99`, bigfoot `0x6b4a2e`, distinct from the existing fills).
   - `EnemyDef` gains `readonly charge: ChargeTuning | null` (type from `enemies/rules/chargeBehaviour`, as `EnemyRole` already is): every def states it, `null` for chasers and bosses. `thiefBugMale.charge` = today's `CHARGE_TUNING` values; `wolf.charge` = `{ rangePx: 160, minRangePx: 40, windupMs: 400, dashSpeed: 450, dashMs: 300, cooldownMs: 3000, firstDelayMs: 1000 }`. Remove the exported `CHARGE_TUNING` (export the two tunings as named consts `THIEF_BUG_MALE_CHARGE`, `WOLF_LEAP` so tests and docs can name them).
   - Invariant (unit-tested): `behaviour === 'charge'` ⇔ `charge !== null`.
2. **`src/enemies/EnemyMotion.ts`**: replace every `CHARGE_TUNING` with the def's tuning: `const tuning = enemy.def.charge; const charges = tuning !== null && !enemy.crossing;` and pass `tuning` to `startChargeClock` / `cancelCharge` / `stepCharge` and the dash speed. (Crossing members already skip the charge: AC-4 confirms it for wolves.) The `chargeBehaviour` rules already take a tuning: no change there.
3. **`src/feel/ChargeLookSystem.ts`**: the line length per enemy `(tuning.dashSpeed * tuning.dashMs) / 1000` from `enemy.def.charge` (only enemies in `windup` reach that code, so it is never null there; guard with a skip). No allocation.
4. **`src/data/art.ts`**: `ENEMY_ART` entries `spore: { frame: 108, size: 32, facesRight: false, tint: 0xc8783c }`, `wolf: { frame: 124, size: 24, facesRight: false }`, `bigfoot: { frame: 111, size: 48, facesRight: false }` (check facing by eye against the sheet; resting tint is applied generically in `Enemy.spawn`). `GroundId` `'field'` → `'forest'` (and `GROUND_RECOLORS.forest`, `GROUND_TEXTURE_KEYS` wherever keyed; grep `field`).
5. **`src/data/stages.ts`**: `StageId` `'placeholderField'` → `'payonForest'`; stage 2 def per spec Rules; update the `STAGES` doc comment.
6. **Audio**: copy `rpgchip07_the_shrine_of_mysteries.ogg` from `assets-sources/15_melodic_rpg_chiptunes_ogg.zip` to `public/assets/audio/music/` (main session does this before the agents start); `src/data/audio.ts` `MUSIC_TRACKS` adds `'forest'` (after `'boss'`), `MUSIC.forest = { key: 'forest', path: 'assets/audio/music/rpgchip07_the_shrine_of_mysteries.ogg', volume: 0.35, loop: true }`; update the table comment. Loading already loops over `MUSIC_TRACKS` (background). ASSETS.md row like the other three.
7. **`scripts/balance-probe.mjs`**: flags `--stage <n>` (1..2) and `--level <n>` (2..100). `--level` adds `&level=N` to the URL; `--stage` calls `__test.setStage(n)` once after ready, before the first step. The summary reports `startStage` and `startLevel`. Usage strings updated; CLAUDE.md command line gains the two flags.
8. **Docs** (main session, step 8): design-numbers §2 (stage 2 enemies, charge tuning per enemy, Wolf leap) and §28 (stage 2 = Payon Forest, balance results); ro-migration nothing; code-overview if `EnemyDef.charge` is described there; decisions; roadmap.

**Tests (test-author):** new `tests/e2e/payonForest.spec.ts` (AC-2, AC-3 e2e, AC-4); unit updates in `tests/unit/data/stages.test.ts`, `enemies.test.ts` (new defs, the charge invariant, Thief Bug Male tuning equals slice 44's numbers via `ENEMIES.thiefBugMale.charge`, placeholder skip removed), `art.test.ts`, the audio data test, `chargeBehaviour.test.ts` (one case with the Wolf tuning: 40 / 160 px range, 400 ms wind-up, 300 ms dash, 3000 ms cooldown). Intended e2e changes: `stages.spec` / `mvpReward.spec` ids and names (`FIELD_GROUND` ground sample keeps its colour, rename to `FOREST_GROUND`); the music-loaded waits in `enemies`, `harness`, `skills`, `statuses` specs and `MUSIC_NAMES` in `helpers/audio.ts` add `'forest'` (otherwise the whole-state compare could see the fourth track load at different times on two pages). `charger.spec` is not changed.

**State:** no new fields: stage id/name in `state().stage`, ground via `state().art.groundSample`, music via `state().audio.music.current`, enemy type via `enemyList[].type`, charge phase via `enemyList[].phase`.

**Cost:** wolves add charge steps for up to ~40 swarmers; `stepCharge` is O(1) per enemy. Bench's existing scenarios run stage 1, so p95 should not move; run `bench` once at phase close anyway.

**Test-author notes (2026-12-11):** AC-2 "one of each seen" is split: at 60 s only Spore / Wolf (the `WAVES` brute share starts at 2:00), all three by 2:20. Intended edits beyond the list, following from the approved data: `stages.spec` "AC-4: the stage music plays after the transition" expects `forest` after the clear; `elite.spec` "setStage(2) elite" HP 400 → 880 (Bigfoot ×8).

## Report
**Status:** DONE · **Date:** 2026-12-11

| AC | Test | Result |
|---|---|---|
| AC-1 | `tests/unit/data/{stages,enemies,art,audio}.test.ts` "AC-1: ..." | pass |
| AC-2 | `tests/e2e/payonForest.spec.ts` "AC-2: ..." (60 s and 2:20 roster), `music.spec` "AC-2 (review): forest crossfade" | pass |
| AC-3 | `tests/unit/enemies/chargeBehaviour.test.ts` Wolf describe; `payonForest.spec` "AC-3: ..."; `charger.spec` unchanged | pass |
| AC-4 | `payonForest.spec` "AC-4: ..." (swarm wolves, Bigfoot elite 880) | pass |
| AC-5 | QA (manual) | pass; music by ear not checked |
| AC-6 | balance ×4 (`--stage 2 --level 10`), bench, soak | logged (decisions, perf.md); soak 4/4 |

**Done vs plan:** as planned; plus the review fix in `AudioDirector.fadeMsFor` (stage tracks use the battle fade).
**Problems:** 6 test-setup failures after implement (stale swarmer-chaser rule, stale `STAGE_2_IDS`, Wolf leap reaching the still player, a sign bug in the cooldown test, wave event during the name banner) fixed by test-author; Prettier stopped the first verify (format only); review: forest used the 4 s boss fade (regression test + fix), probe miscounted `stageBossKills` with `--stage` (fixed), ChargeLook null guard, stale comments/docs, magic 880 (fixed).
**Open:** MINOR (QA): Wolf tile 124 reads as a small helmet close to the player's; Spore's tint barely shows on the green ground (temporary looks, phase 40, or swap now). Forest track not heard by ear. Roadmap "level 10 by ~5:00 ± 1 min" not re-measured (stage 1 unchanged; slice 16d bots end L9 at 5:00). Bench p95 0.1-0.7 ms above 16d, read as noise. Stage 2 circling bots die at 3:18 (phase 45).
