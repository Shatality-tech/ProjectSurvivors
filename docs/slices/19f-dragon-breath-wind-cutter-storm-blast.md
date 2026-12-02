# Slice 19f: Dragon Breath, Wind Cutter, Storm Blast, "every entry can evolve"

## Goal

Add the last three Knight evolutions from [classes/knight.md](../classes/knight.md) (**Dragon Breath**, **Wind Cutter**, **Storm Blast**), so the Knight has all 15 recipes, and switch on the "every entry can evolve" data check for the Knight. Bowling Bash becomes the first base with two recipes, so a skipped evolution card must let the other road show. Split: [19e-union-frenzy-ignition-death-bound.md](19e-union-frenzy-ignition-death-bound.md) (19g: reroll and banish, bench, soak, phase close).

## Skill looks (owner to check)

| Evolution | RO look and behaviour | Our variation |
|---|---|---|
| Dragon Breath (Brandish Spear + Peco Peco Ride) | Rune Knight: the dragon breathes a fire cone in front; damage from HP/SP. | `cone`, 60°, 180 px, every 4 s, aimed at the **densest group** (not the move direction); burns every enemy hit; no push. Look: an orange-red fan (60°) with a bright core streak along its centre, fading by 400 ms; call-out "Dragon Breath!!". |
| Wind Cutter (Bowling Bash + Two-Hand Quicken) | Rune Knight: a spin hitting everything around the knight, twice with a two-handed sword. | `nova`, 120 px, hits every enemy inside **twice** (two numbers), then pushes it 80 px outward. Look: a pale-mint ring with two crescent arcs turning one full turn over 250 ms; call-out "Wind Cutter!!". |
| Storm Blast (Bowling Bash + Sword Mastery) | Rune Knight: a rune-powered blast around the knight. | `strike` with `launch` as Bowling Bash, but the **3 nearest** within 100 px fly 200 px, and each one lands with an **80 px wind blast** that hits and pushes the enemies around it. Look: Bowling Bash's swing tinted pale mint; a mint ring burst (80 px, 250 ms) at each landing; call-out "Storm Blast!!". |

Element: an evolved skill must keep its base's element (data validation, slice 19), so all three stay **neutral**; Dragon Breath's fire is its burn and its colour. See open question 2.

## Today vs this slice

| Item | Today | This slice |
|---|---|---|
| Knight recipes | 12 | 15: + Dragon Breath, Wind Cutter, Storm Blast (knight.md order) |
| "Every entry can evolve" | rule in classes/README.md §10, not checked | data validation for classes listed as complete (the Knight) |
| Skipped evolution card | the first ready recipe in data order shows again | the next level-up shows the next ready recipe after the skipped one (wraps) |
| `cone` | aims along the move direction | + `aim: 'densest'`; optional burn on hit |
| `nova` | one hit per enemy per cast | + `hitsPerCast` |
| `strike` launch | up to 2 targets (`MAX_LAUNCH_TARGETS`) | 3; + a landing blast per target |

## Numbers (first guesses, go to design-numbers.md §22)

| Evolution | Values |
|---|---|
| Dragon Breath (cone, physical / neutral / `spear`; takes Brandish Spear's slot) | 70 dmg, 4000 ms, range 180 px, angle 60°, no push; burn 100 % for 3000 ms, strength 4. Aim: of the enemies whose centre is within range, the one whose direction gives the cone with the most enemies (ties: the nearer candidate, then the lower pool index). Casts only when an enemy is within range. Spear modifiers apply (Dragon Training +20 % range → 216 px). |
| Wind Cutter (nova, physical / neutral / `melee`; takes Bowling Bash's slot) | 28 dmg × 2 hits, 1400 ms, radius 120 px (centre distance, as Magnum Break), knockback 80 px. Both hits land on the cast frame, each a separate hit (own number, own `onSkillHit`); an enemy killed by the first hit takes no second. Melee modifiers apply (Two-Hand Quicken stays owned as the partner, so its cooldown cut applies; Aura Blade / Enchant Blade adds apply per hit). |
| Storm Blast (strike with launch, physical / neutral / `melee`; takes Bowling Bash's slot) | 40 dmg, 1600 ms, reach 100 px, the 3 nearest enemies launched 200 px, path enemies hit and pushed 40 px as Bowling Bash. **Landing blast** per launched target: when its push ends, every other enemy whose centre is within 80 px of it takes 0.6 × the cast's hit damage (24 at base) and is pushed 40 px away from it. A target killed by the cast hit blasts at once where it stood; one that dies or is released in flight blasts at its last position. The boss is launched ¼ as far (as today) and still blasts. |

## Acceptance criteria

Common e2e setup: `?test=1&seed=1&class=knight`, `ready`, `setSpawning(false)`, `setPickup(false)`, `setInvincible(true)`; base and partner reach Lv 5 through `setSkills` / `setUpgradePool` + `grantXp` + `pickUpgrade`, as in 19b–19e.

- **AC-1: Recipes and the check.** The Knight has 15 recipes (the 12 existing, then Dragon Breath, Wind Cutter, Storm Blast) and data validation passes. Every one of the Knight's 15 pool entries is the base of a recipe or half of a union; the validation reports an entry that is neither (unit, broken fixture), and is applied to the Knight only (the Wizard, whose recipes come in phase 21, is not checked). For each of the 3, with base and partner at Lv 5 the next level-up shows the 4th card; picking it puts it in `state().evolutions` and in the base's slot in `state().skills`; the base reads level 0 and is never offered again.
- **AC-2: Two roads and skipping.** With Bowling Bash, Two-Hand Quicken and Sword Mastery at Lv 5 (and no other recipe ready), the 4th card is Wind Cutter; picking a normal card instead makes the next level-up show Storm Blast, and skipping that shows Wind Cutter again. Picking either retires Bowling Bash, and the other is never offered (20 level-ups). With one ready recipe, skipping shows it again (today's behaviour). Unit: the rotation over three ready recipes; no RNG draw.
- **AC-3: Dragon Breath.** Given rooted walkers with 1000 HP, a group of 3 at 120 px to the left and 1 at 100 px to the right (player aim pointing right), one cast hits the 3 on the left for 70 each and not the right one; every hit walker gets burn; none moves (no push). A walker at 200 px in the group's direction is not hit. With no enemy within 180 px it does not cast and its cooldown stays ready; the next cast follows 4000 ms after the first. Unit: the aim rule (densest, ties).
- **AC-4: Wind Cutter.** Given rooted walkers with 1000 HP at 60 px and 110 px and one at 140 px, one cast deals 2 × 28 to each of the first two (two hits each in `state()`) and nothing to the third; both hit walkers end up farther from the player (pushed outward). A walker with 20 HP takes one hit and dies (no second hit counted). Next cast 1400 ms later.
- **AC-5: Storm Blast.** Given 4 walkers with 1000 HP within 100 px, only the 3 nearest are launched (`state()` launch count 3). A bystander 1000 HP walker placed 50 px beyond a target's landing point (the 200 px launch end) takes 24 and is pushed away from the landing point once that target's push ends; a bystander 120 px from it takes nothing. A 30 HP target killed by the cast hit blasts at once at its position. Unit: the landing-blast rule (radius, damage fraction, excluded target).
- **AC-6: Looks and determinism.** Each evolution shows its look (manual / QA: the orange breath fan towards the group, Wind Cutter's turning mint ring, Storm Blast's mint swing and landing bursts; call-outs at most once per 5 s). New looks come from pools created at scene start (no per-cast allocation). No new RNG draws (the burn is 100 %, the rotation draws nothing). A seeded Knight run that never reaches these evolutions and never skips an evolution card with two ready plays exactly as before.

## Test plan

| AC | Unit | E2E | Other |
|---|---|---|---|
| AC-1 | `tests/unit/data/evolutions.test.ts` (15 recipes, order, tags kept); `evolutionValidation` "every entry can evolve" with a broken fixture and the Wizard not checked | `tests/e2e/knightEvolutions.spec.ts`: one case per evolution (4th card, pick, slot, base retired) | |
| AC-2 | rotation rule (`progression/rules/evolution.ts`), tracker skip memory | `knightEvolutions.spec.ts`: two roads, skip, pick closes the other | |
| AC-3 | `skills/rules/cone.ts` densest-aim rule | `tests/e2e/dragonBreath.spec.ts` | |
| AC-4 | nova hits-per-cast (pure helper if one exists) | `tests/e2e/windCutter.spec.ts` | |
| AC-5 | `skills/rules/launch.ts` landing-blast rule | `tests/e2e/stormBlast.spec.ts` | |
| AC-6 | | existing seeded determinism e2e stays green | manual / QA: looks, call-outs |

## Out of scope

- Reroll and banish, bench, soak, phase 19 close: 19g.
- Dragon Breath's RO HP/SP damage formula and its fire element (element rule, open question 2).
- Recipes for other classes (each class phase adds its own and joins the "complete" list).

## Open questions

1. **Skipped evolution card rotates** to the next ready recipe (data order, wrapping), so Storm Blast is reachable while Wind Cutter is ready. Without it, a player with Two-Hand Quicken at Lv 5 could never take Storm Blast. *Proposal: yes; classes/README.md §10 "Skipping it keeps it ready" gets "and the next ready one shows instead".*
2. **Element rule**: keep "an evolution keeps its base's element", so Dragon Breath is neutral with a burn and a fire look, Wind Cutter and Storm Blast neutral with a wind look. The alternative is to let an evolution change its element (Dragon Breath fire, the other two wind), which would make them fire/wind-resistant enemies' targets later. *Proposal: keep the rule (neutral).*
3. **Dragon Breath family**: keeps `spear` (Brandish Spear's family, required by the same rule), so Spear Mastery, Dragon Training and Enchant Blade boost it. *Proposal: yes.*
4. **Wind Cutter's two hits** both land on the cast frame (before the push), not 200 ms apart (a later second hit would miss the pushed enemies). *Proposal: yes.*
5. **"Complete" classes for the evolve check**: an explicit list in the data (`['knight']` now), each class phase adds its id. *Proposal: yes.*

Resolved: owner approved the spec with all five proposals (2026-12-02).

## Implementation plan

Read first: `docs/code-rules.md`; `src/data/skills.ts` (SkillDef fields, `brandishSpear`, `bowlingBash`, `magnumBreak`, `ignitionBreak`, limits near line 820), `src/skills/rules/skillTypes.ts` (`SkillLaunch`), `src/data/evolutions.ts`, `src/data/characters.ts` (Knight `evolutions`), `src/data/skillLooks.ts` (`CONE_LOOK`, `BOWLING_STRIKE_LOOK`), `src/skills/rules/skillValidation.ts`, `src/progression/rules/evolution.ts`, `src/progression/rules/evolutionValidation.ts`, `src/progression/EvolutionTracker.ts`, `src/progression/ProgressionSystem.ts`, `src/skills/kinds/cone/ConeSweeper.ts` + `ConeLooks.ts`, `src/skills/kinds/nova/NovaEmitter.ts`, `src/skills/kinds/onHitStatus.ts`, `src/skills/kinds/strike/StrikeHitter.ts` + `StrikeLaunch.ts` + `StrikeLooks.ts`, `src/skills/rules/cone.ts`, `src/skills/rules/launch.ts`, `src/art/generatedTextures.ts`, `src/shared/textureKeys.ts`, `src/debug/testApi/state/buildState.ts`. Follow the 19d/19e patterns: new SkillDef fields are listed on every entry; evolution SkillDefs live in `SKILLS`, in no class pool, `upgrades: []`; numbers come from the Numbers table above.

### 1. Data and validation (AC-1)

- `SkillDef` new fields on every entry: `coneAim: 'move' | 'densest' | null` (non-null exactly for cones; Brandish Spear `'move'`), `hitsPerCast: number` (1 everywhere; > 1 only on novas).
- `SkillLaunch` gains `landingBlast: { radiusPx; damageFraction; pushPx } | null` (Bowling Bash null).
- `SkillLook` gains `'windSpin'` (nova: a ring with two crescent arcs that turns).
- `SKILLS`: `dragonBreath` (cone, Brandish's tags, 70 dmg, 4000 ms, range 180, area 60, knockback 0, `coneAim: 'densest'`, `statusOnHit` burn 100 % 3000 ms strength 4 from level 1, `callOut: true`, orange-red colour); `windCutter` (nova, Bowling Bash's tags, 28 dmg, 1400 ms, range 120, knockback 80, `hitsPerCast: 2`, look `windSpin`, `callOut: true`, pale mint); `stormBlast` (strike, Bowling Bash's tags and `targetRule`, 40 dmg, 1600 ms, reach 100, count 3, `launch` 200 px with `pathPushPx` 40 and `landingBlast` 80 / 0.6 / 40, `callOut: true`, pale mint).
- `MAX_LAUNCH_TARGETS` 2 → 3; new `MAX_PENDING_LANDINGS = 9` (3 targets × up to 3 casts in flight).
- `data/evolutions.ts`: three skill evolutions. `data/characters.ts`: append `brandishSpear + pecoPecoRide → dragonBreath`, `bowlingBash + twoHandQuicken → windCutter`, `bowlingBash + swordMastery → stormBlast` (this order); new `COMPLETE_EVOLUTION_CLASSES: readonly CharacterId[] = ['knight']` with a doc comment (each class phase adds its id).
- `skillValidation.ts`: `coneAim` non-null iff cone; `hitsPerCast` integer ≥ 1 and > 1 only on novas; `landingBlast` radius and push > 0, fraction in (0, 1].
- `evolutionValidation.ts`: new exported `unevolvableEntryProblems(classes, completeClassIds)`: for each class whose id is in the set, every entry must be the base of a recipe or the base or partner of a union recipe; one message per entry (`knight: entry x cannot evolve`). The data test (`tests/unit/data/evolutions.test.ts`) calls it with `COMPLETE_EVOLUTION_CLASSES`.

### 2. Skipped evolution rotates (AC-2)

- `readyEvolution(recipes, levels, maxLevelOf, owned, canApply?, startAfterIndex = -1)`: scans `startAfterIndex + 1 .. n − 1`, then `0 .. startAfterIndex` (the skipped recipe comes last, so it comes back when it is the only one ready). Default −1 keeps today's order.
- `EvolutionTracker`: `skip(recipe)` stores the recipe's index in `recipes`; `ready` passes it; `take` clears it (−1).
- `ProgressionSystem.applyCard`: when a normal card is picked while `evolutionChoice !== null`, call `evolutions.skip(evolutionChoice)` before clearing it. No RNG.
- `docs/classes/README.md` §10: "Skipping it keeps it ready; the next level-up shows the next ready one in data order (wrapping), so a base with two ready roads shows both in turn."

### 3. Dragon Breath: densest-aim cone with burn (AC-3)

- Pure rule in `skills/rules/cone.ts`: `pickDensestAim(originX, originY, rangePx, halfAngleDeg, members, candidateBuffer, out: { x; y }): boolean`. Collects the active members whose centre is within range into `candidateBuffer`; for each candidate, counts candidates inside the cone pointing at it (same cone test as `collectInCone`); best = highest count, ties the nearer candidate, then the lower member index; writes the unit direction to `out`; false when there is no candidate. O(k²) over enemies in range, once per cast; no allocation.
- `ConeSweeper.tryCast`: aim from `pickDensestAim` for `coneAim === 'densest'` (false → no cast, cooldown stays ready), else the player's aim as today. After the damage, `applyOnHitStatus` on each hit enemy still active (a `statusContext` as `NovaEmitter` builds one); burn at 100 % draws no roll.
- `ConeLooks`: per-cast look from a table in `skillLooks.ts`: `CONE_LOOKS: Record<cone skill id, { color; goneMs; sweep: boolean }>` (Brandish = today's `CONE_LOOK` values, `sweep: true`; Dragon Breath 0xff6a1a, 400 ms, `sweep: false`: the streak stays on the centre line and fades with the fan). `start(slot, nowMs, aimDeg, range, area, look)` sets the tints.
- `state().cones` gains `lastAimDeg` (degrees of the last cast's aim, null before one).

### 4. Wind Cutter: nova hits per cast, windSpin look (AC-4)

- `NovaEmitter.affect`: hits `hitsPerCast` times (separate `hooks.hitEnemy` calls with the same damage), stopping once the enemy is no longer active or the run ended; knockback and status after the hits as today. New counter `hitCount` (every nova hit this run) → `state().nova.hits`.
- `windSpin`: `generatedTextures.ts` draws the ring with two crescent arcs (`NOVA_TEXTURE_KEYS.windCutter`); `NovaEmitter` sets the ring's rotation to `2π × elapsed / NOVA_RING_MS` while it shows, for this look only.

### 5. Storm Blast: 3 targets and landing blasts (AC-5)

- `StrikeLaunch` already launches `stats.count` targets up to `MAX_LAUNCH_TARGETS`: only the constant changes.
- New `src/skills/kinds/strike/LandingBlasts.ts`: `MAX_PENDING_LANDINGS` preallocated entries (enemy ref, its spawn serial, last x/y, blast damage, radius, push) and as many burst ring images (pool `landingBursts`).
  - `track(enemy, castX, castY, landingBlast, hitDamage, nowMs)`: called from `StrikeLaunch.execute` for each target when `launch.landingBlast` is non-null, after the damage. A target no longer active (killed by the cast) blasts at once at `castX/castY`; otherwise it takes a free entry (none free → blasts at once; documented).
  - `update(nowMs)`: every frame from `StrikeHitter.updateAfterPhysics`, after the strike casts. Per entry: enemy inactive or spawn serial changed → blast at the last recorded position; else `!enemy.statuses.isPushed(nowMs)` → blast at its position; else record its position. Stops once the run has ended.
  - Blast: every other active enemy whose centre is within `radiusPx` takes `hitDamage × damageFraction` through `hooks.hitEnemy` (hitDamage = the cast's `stats.damage`, so modifiers and flat adds scale it), then, if still active, is pushed `pushPx` away from the blast centre (knockback status with the centre as source). Counts `landingBlasts` and `landingBlastHits`; shows a mint burst ring growing from 0.3× to 80 px over 250 ms, fading.
  - `hideEffects` (run end): clears every entry, hides the rings. `destroy` destroys them.
- If `Enemy` has no spawn serial, add `spawnSerial` (incremented on spawn) so a recycled enemy never blasts at its new spot.
- Storm Blast's swing: launch-strike looks per skill (`LAUNCH_STRIKE_LOOKS[skillId]`; Bowling Bash = today's `BOWLING_STRIKE_LOOK`, Storm Blast tint 0xbff5d0).
- `state().strikes` (the existing key) gains `launched` (targets launched this run), `landingBlasts`, `landingBlastHits`, `landingBurstsVisible`.

### 6. Pools, looks, determinism

- The new pool `landingBursts` registers after the existing evolution pools and before the cast circle and call-out, which stay last. Cone and nova reuse their images.
- No new RNG draws; kind order unchanged. Seeded runs that never own these evolutions and never skip an evolution card are unchanged.

### 7. Docs

- `design-numbers.md` §22: the Numbers table, limits (`MAX_LAUNCH_TARGETS` 3, `MAX_PENDING_LANDINGS` 9), looks, "Knight recipes: 15".

### 8. Order of work

1 data + validation → 2 rotation → 3 cone → 4 nova → 5 Storm Blast → 6 state and looks → 7 numbers. Run the existing unit and e2e suites after step 2 (rotation must not change single-ready behaviour).

### Test-author notes (resolved by the coordinator)

- AC-2 setup: Bowling Bash + Two-Hand Quicken + Sword Mastery at Lv 5 also make Aura Blade ready (earlier in data order); the e2e takes Aura Blade first, which retires Sword Mastery, and a retired partner still counts for Storm Blast. Intended.
- Landing-blast pure helpers in `skills/rules/launch.ts` (tests import them): `collectLandingBlastHits(centerX, centerY, radiusPx, excludedIndex, candidates, out): number` (centre distance, radius inclusive, skips inactive and the excluded index) and `landingBlastDamage(hitDamage, fraction): number`. `LandingBlasts` uses them.
- E2E reads cooldown and damage from `state().skills` (partners stay owned and modify them); exact base numbers are in the unit data tests.

## Report
**Status:** DONE · **Date:** 2026-12-02

| AC | Test | Result |
|---|---|---|
| AC-1 | `tests/unit/data/evolutions19f.test.ts` (15 recipes, tags kept, `unevolvableEntryProblems` real data + broken fixtures, field validation); `tests/e2e/knightEvolutions.spec.ts` "AC-1 (slice 19f)" (one case per evolution) | pass |
| AC-2 | `tests/unit/progression/evolutionRotation.test.ts`; `knightEvolutions.spec.ts` "AC-2" (two roads in turn, one road closes the other, single ready card returns) | pass |
| AC-3 | `tests/unit/skills/coneAim.test.ts` (incl. "AC-3 (review)" reach cases); `tests/e2e/dragonBreath.spec.ts` | pass |
| AC-4 | `tests/e2e/windCutter.spec.ts` | pass |
| AC-5 | `tests/unit/skills/landingBlast.test.ts`; `tests/e2e/stormBlast.spec.ts` (incl. "AC-5 (review)" landings survive an evolution) | pass |
| AC-6 | looks and call-outs | manual: QA checked (fan, centre streak, mint ring with crescents, landing bursts, call-outs, 0 console errors); determinism via existing seeded e2e |

`npm run verify` (PW_WORKERS=2) after review fixes: unit 1524/1524, e2e 838/838, typecheck, lint, build and asset check green.

**Done vs plan:** as planned, plus: skill colours Dragon Breath 0xff4d1a and Storm Blast 0xa6edc0 (distinct-colour test; looks keep the spec tints); `Enemy.lifeId` used instead of a new spawn serial; the landing burst reuses the Counter Attack ring texture tinted mint; `launchDistanceAtLevel` takes a `Pick` of `SkillLaunch`; `launched` counts only targets whose launch applied.

**Problems:**
- Test-author vs implementation: Dragon Breath's range is 234 in play (Peco Peco Ride +30 % spear range; tests now read it from state); the skip rotation reordered cards in the two-roads e2e and in the 19e `deathBound.spec.ts` "Frenzy and Death Bound open together" (setup changed, no assertion changed); a killed-target test read enemies by index; four 19c unit assertions stale by the spec (Bowling Bash launch shape, launch only on Bowling Bash, Bash/Brandish not bases, callOut list) updated; one lint error in a test.
- Review (medium): 2 bugs (pending landings dropped when another strike evolves; densest aim reached less far than the hit test), regression tests first, then fixed; 4 nits fixed (ring rotation reset, skip recorded after the pick applies, immune targets not counted as launched, recycled slot not excluded from the blast). Docs nit handled in the docs step.
- QA: no BLOCKER/MAJOR.

**Open:**
- QA MINOR: the Dragon Breath fan reads brown-orange rather than orange-red; damage numbers cover the "Wind Cutter!!" call-out (both in roadmap Ideas).
- Not verified: run end with Storm Blast landings in flight (code drops them at run end; no test), a target dying mid-flight, the boss's ¼ launch distance, Wind Cutter's full turn frame by frame.
- Files over ~250 lines: `data/skills.ts` (~1090), `skillValidation.ts` (~565), `StrikeHitter.ts`, `NovaEmitter.ts`, `StrikeLaunch.ts`, `generatedTextures.ts`; plus 19e's `SkillLoadout.ts`, `SelfBuffs.ts`, `CounterProcs.ts`. A split is worth a refactor step.
