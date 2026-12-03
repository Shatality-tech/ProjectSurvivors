# Slice 42b: Pierce becomes a line, Spear Stab removed, Phantom Thrust re-based

Phase 42, second of four slices (split in [42-knight-combat-rework.md](42-knight-combat-rework.md); design in [knight.md](../classes/knight.md) "Rework (phase 42)", decision 2026-12-03).

## Goal

Give the Knight one strong line skill instead of two weak spear jabs: Pierce becomes fast thrusts on a line that pierce every enemy on it, Spear Stab leaves the game, and Phantom Thrust evolves from Pierce + Peco Peco Ride. Pool 15 → 14 entries; recipes stay 15 (the Spear Stab recipe is replaced by Pierce + Peco Peco Ride); every entry still evolves.

## Rules

| Item | Rule |
|---|---|
| Line model | A line skill now has **lines** (new def field `lineTargets`: line k aims at the k-th nearest enemy within the length, directions fixed at cast) and **thrusts** (stat `count`: thrusts per cast, **60 ms apart**, `LINE_THRUST_GAP_MS`). The first thrust lands on the cast frame (cooldown starts then); thrust n lands on the first frame where run time ≥ cast time + n × 60 ms. Each thrust re-collects the enemies on each line from the player's current position along the cast directions and hits each enemy once (an enemy on two lines is hit by the first); push, pull and on-hit status apply per hit. Sonic Wave: 1 line, 1 thrust (unchanged behaviour). |
| Sequence end | A line skill does not cast again while its thrusts are pending. Pending thrusts are dropped when the run ends and when any line skill is added or removed (an evolution moves the line slots). Thrusts count is capped at `MAX_LINE_THRUSTS` 4; lines at `MAX_LINE_TARGETS` 2. |
| Pierce | kind `strike` → `line`, 1 line, `count` 3 thrusts. No push. Hits-by-size dropped (`hitsBySize` null). Physical / neutral / `spear` unchanged. |
| Pierce numbers | L1: 7 dmg per hit, 1200 ms, length 160 px, width 30 px, 3 thrusts. L2 +3 dmg · L3 +40 px length · L4 −20 % cooldown · L5 **+1 thrust** (4). L5 = 4 × 10 per enemy, 200 px, 960 ms. Peco Peco Ride L5 (+30 % spear range): 260 px. |
| Pierce look | One silver jab streak per thrust along its line (Pierce's colour); the plain spear streak now grows over 60 ms and is gone by 150 ms, so the thrusts read as separate jabs. Each thrust shows its own damage number (thrusts land on different frames, so the same-frame 10 px stacking does not apply). |
| Flat adds | Aura Blade (+5) and Enchant Blade (+4) add to every thrust's hit (as Hundred Spears' stabs). |
| Spear Stab | Removed: no `SkillDef`, not in the Knight pool, no recipe, no upgrade card entry, no run override. |
| Phantom Thrust | Recipe: **Pierce L5 + Peco Peco Ride L5** (skill evolution, takes Pierce's slot). Pierce has two roads: Clashing Spiral (Spear Mastery) and Phantom Thrust (Peco Peco Ride); the skipped-card rotation (slice 19f) shows both. Numbers: 2 lines × 3 thrusts × 14 dmg (was 2 lines × 1 × 30), 1000 ms (was 1200), 260 × 40 px; every hit pulls to 30 px along its line (never outward, so later thrusts only top up the pull). Look: its violet streak per thrust (unchanged timing). |
| Clashing Spiral | Recipe and numbers unchanged (Pierce + Spear Mastery). It now replaces a line skill (as Sonic Wave replaces a strike). |
| Pool | Knight pool 15 → 14 entries; recipes stay 15 (one replaced). "Every entry can evolve" still holds. |
| Determinism | Seeded Knight runs change. Thrust timing uses the run clock only. No new RNG stream; draws per hit as before. Wizard runs unchanged. |

## Acceptance criteria

Common e2e setup: `?test=1&seed=1&class=knight`, `ready`, `setSpawning(false)`, `setPickup(false)`, `setInvincible(true)`; walkers held in place with `applyStatus` (root/stun) unless said otherwise.

- **AC-1: Pierce thrusts.** Given Pierce L1 only and three walkers (HP 100) in a row to the right at 60, 100 and 140 px and one at 60 px to the left, when Pierce fires, then after the cast frame each walker on the line took 7, after 150 ms more each took 21 (3 × 7), and the left walker took nothing. Pierce's hit count grows by 9.
- **AC-2: Length and readiness.** Given Pierce L1 and one walker at 175 px, when 1300 ms pass, then it took nothing and Pierce stays ready; at 150 px it takes 21. With Pierce L3 (200 px, 10 dmg), a walker at 190 px takes 30. Pierce does not cast again before its 3 thrusts are done.
- **AC-3: Pierce L5.** Given Pierce L5 and one walker (HP 100) at 100 px, when it fires, then 200 ms later it took 40 (4 × 10). Unit: Pierce L5 stats count 4, damage 10, range 200, cooldown 960.
- **AC-4: Spear Stab gone, pool 14.** Unit: `SKILLS` has no `spearStab`; the Knight pool has 14 entries and 15 recipes; every Knight entry is a base or partner of a recipe; skill and recipe validation report nothing (incl. `lineTargets` set exactly for lines, 1..2). E2E: 40 level-up rolls with seed 1 never offer Spear Stab.
- **AC-5: Phantom Thrust from Pierce.** Given Pierce L5 and Peco Peco Ride L5, when the next level-up opens, then the 4th card is Phantom Thrust (with Spear Mastery L5 also owned, Dragon Training is ready too, and skipping rotates through Clashing Spiral, Phantom Thrust and Dragon Training); picking it puts Phantom Thrust in Pierce's slot. With a rooted walker (HP 200) at 150 px right, one cast deals 42 (3 × 14) and the walker ends 30 ± 4 px from the player. Unit (rules): thrusts due at a time (cast time, gap, count, done) and the drop rule; e2e: an evolution during Pierce's pending thrusts deals no further Pierce hits and nothing errors.
- **AC-6: Looks (manual / QA).** Each Pierce cast shows 3 (L5: 4) distinct jabs on one line; numbers stay readable; Phantom Thrust reads as violet pulls on two lines; Sonic Wave looks as before. QA also checks Pierce reads as a spear jab.

## Test plan

| AC | Unit | E2E | Manual |
|---|---|---|---|
| AC-1 | data: Pierce kind `line`, count 3, `lineTargets` 1, no `hitsBySize` | `pierceLine.spec.ts` | – |
| AC-2 | data: Pierce L1/L3 length | `pierceLine.spec.ts` | – |
| AC-3 | Pierce L5 stats | `pierceLine.spec.ts` | – |
| AC-4 | `characters`, `evolutions`, class pool, validation tests | `pierceLine.spec.ts` (rolls) | – |
| AC-5 | recipe data; Phantom Thrust stats; `line` rules thrust schedule | `knightEvolutions.spec.ts`, `pierceLine.spec.ts` (evolution mid-sequence) | – |
| AC-6 | – | – | QA |

### Tests that change because the spec changes (not weakening)

These encode Spear Stab, the old Pierce or Phantom Thrust's old recipe/numbers, all changed by the owner's decision of 2026-12-03 and this spec. test-author rewrites them to the new rules (line kind tests move from Spear Stab to Pierce or Sonic Wave; pool count 15 → 14 (recipes stay 15); Phantom Thrust's recipe and 3 × 14): `tests/e2e/{pierce,line,classPool,knightEvolutions,sonicWave,twoHandQuicken}.spec.ts`, `tests/e2e/helpers/spear.ts`, `tests/unit/data/{characters,evolutions19d,knightPool19c,sightMagnumBreakData,spearSkills}.test.ts`, `tests/unit/progression/{classPool,passiveEvolutions19d,skillEvolution,spearPassives}.test.ts`, `tests/unit/skills/lineSkillLoadout.test.ts`. The hits-by-size strike mechanism stays tested through Clashing Spiral / Hundred Spears.

## Out of scope

- Slot caps and the HUD skill list (42c); passive looks, damage table, balance targets, bench, soak (42d).
- Removing enemy sizes or the `hitsBySize` field (Clashing Spiral and Hundred Spears still use it).
- A new Phantom Thrust or Sonic Wave look.

## Open questions

All answered 2026-12-03 (owner): hits are real thrusts 60 ms apart (not one bundle); 7 × 3, 1200 ms, 160 px approved; no push; Phantom Thrust 3 × 14, 1000 ms; Pierce L5 = +1 thrust (4th hit), not a second line.

**Approved 2026-12-03 (owner)** with the answers above.

## Implementation plan

Main files: `src/data/skills.ts`, `src/data/characters.ts`, `src/data/evolutions.ts`, `src/data/upgrades.ts`, `src/run/runOverrides.ts`, `src/skills/rules/line.ts`, `src/skills/rules/skillValidation.ts`, `src/skills/LoadoutStatSets.ts`, `src/skills/kinds/line/LineThruster.ts`, `src/skills/kinds/line/LineLooks.ts`. Follow `docs/code-rules.md`; no allocations per frame.

### 1. Data (`src/data/skills.ts`)
- `SkillDef.lineTargets: number | null`: lines per cast, set exactly for kind `line` (Sonic Wave 1, Pierce 1, Phantom Thrust 2), null for every other kind. Doc comment: line k aims at the k-th nearest enemy; `count` is now thrusts per line.
- Rename `MAX_LINE_THRUSTS` (2, was the line count cap) → `MAX_LINE_TARGETS` 2; new `MAX_LINE_THRUSTS` 4 (cap on `count` for lines); new `LINE_THRUST_GAP_MS` 60.
- `LINE_LOOK.thrustGrowMs` 100 → 60, `thrustGoneMs` 250 → 150 (only Pierce uses the plain streak now).
- Pierce: kind `line`, description "Thrusts 3 times along a 160 px line at the nearest enemy for 7 each, piercing all", radius 4 (line), labels as Spear Stab's (`count: 'thrust'`, `range: 'length'`, `area: 'width'`), base `{ damage: 7, cooldownMs: 1200, count: 3, pierce: 0, speed: 0, range: 160, area: 30 }`, upgrades `[{ damageAdd: 3 }, { rangeAdd: 40 }, { cooldownPercent: -20 }, { countAdd: 1 }]`, `knockbackPx` 0, `hitsBySize` null, `lineTargets` 1. Keep id, colour, tags.
- Phantom Thrust: base `{ damage: 14, cooldownMs: 1000, count: 3, … range: 260, area: 40 }`, `lineTargets` 2, description updated.
- Sonic Wave: `count` 1, `lineTargets` 1. Every non-line skill: `lineTargets: null`.
- Delete `spearStab` from `SkillId` and `SKILLS`.

### 2. Pool, recipes, cards, overrides
- `characters.ts`: drop `'spearStab'` from the Knight pool; recipe `{ base: 'pierce', partner: 'pecoPecoRide', evolvesInto: 'phantomThrust', union: false }` replaces the Spear Stab one.
- `evolutions.ts`: Phantom Thrust entry's base/partner text if it names Spear Stab.
- `upgrades.ts`: remove `skillEntry('spearStab')` and the comment mention. `runOverrides.ts`: remove `spearStab`.

### 3. Rules (`src/skills/rules/line.ts`, pure)
- `thrustsDue(castMs, gapMs, thrustCount, thrustsDone, nowMs): number`: how many more thrusts land this frame (0 when done or not yet due; can be >1 after a long frame, each still a separate hit pass). Unit-tested.
- `skillValidation.ts`: `lineTargets` must be an integer in 1..`MAX_LINE_TARGETS` for `line` and null otherwise; a line's base count must be 1..`MAX_LINE_THRUSTS` (pass the limits in as other kind limits are, rules don't import data). `hitsPerCast` stays nova-only.

### 4. Stat clamp (`src/skills/LoadoutStatSets.ts`)
- The existing line count clamp uses the new `MAX_LINE_THRUSTS` (4).

### 5. `LineThruster`
- Per line slot (`MAX_LINE_SKILLS`) preallocated sequence state: `castMs`, `thrustsDone`, `thrustTotal` (stats.count at cast), `lineCount`, directions per slot × `MAX_LINE_TARGETS` (Float64Array), `active` flag. No per-frame allocation.
- Per frame, for each owned line skill in order: if its slot sequence is active, land the due thrusts (`thrustsDue`), each: collect hits on every line from the player's current position along the stored directions (first line wins, reset `foundByThrust` after), start one look per line, `hitEnemy` each (damage from current `skill.stats.damage`, push/pull/status as now); end the sequence after the last thrust. Else, if ready: pick targets (k < `lineTargets`), if none stay ready; else fire cooldown, `onCast` once, store directions and start the sequence, land thrust 1 at once.
- `firedCount` counts casts; `hitCount` counts hits (one per enemy per thrust).
- `onSkillAdded` / `onSkillRemoved`: drop every pending sequence (slots move). `hideEffects` hides looks only. Stop landing thrusts once `isRunEnded()` and drop pending ones at run end.
- Update the class doc comment (Pierce, Sonic Wave, Phantom Thrust; thrusts 60 ms apart).

### 6. `LineLooks`
- Images indexed by slot × line × thrust: `MAX_LINE_SKILLS × MAX_LINE_TARGETS × MAX_LINE_THRUSTS` (48). `start(slot, line, thrust, nowMs, spec)`. Pool name `lineLooks` unchanged (its total grows to 48).

### 7. Docs (main session, step 8)
design-numbers (new §, Spear Stab marked removed), knight.md tables, skill-look rows, code-overview (line kind), decisions, roadmap.

### Order
Data + validation + rules (unit tests green) → LineThruster/LineLooks → pool/recipes/cards/overrides → `npm run verify`.

## Report
**Status:** DONE · **Date:** 2026-12-03

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/e2e/pierceLine.spec.ts, line.spec.ts, pierce.spec.ts "AC-1: …"; tests/unit/data/pierceLine.test.ts | pass |
| AC-2 | pierceLine.spec.ts / line.spec.ts "AC-2: …" (175/150 px, L3 30, cooldown from cast) | pass |
| AC-3 | pierceLine.spec.ts "AC-3: …" (4 × 10); pierceLine.test.ts L5 stats | pass |
| AC-4 | pierceLine.test.ts, characters/classPool/knightPool19c/evolutions19f tests, lineThrusts.test.ts (validation, real caps); pierceLine.spec.ts 40 rolls | pass |
| AC-5 | knightEvolutions.spec.ts "AC-5 (slice 42b): …" (card, rotation, 42 dmg + 30 ± 4 px, pull during another push); pierceLine.spec.ts evolution mid-sequence; lineThrusts.test.ts `thrustsDue` | pass |
| AC-6 | manual / QA | pass (QA: jabs overlapped → streak shortened to 40/90 ms); Sonic Wave look not re-checked by eye |

`npm run verify` green: 1618 unit, 897 e2e.

**Done vs plan:** as planned, plus `LineSequences.ts` (per-slot sequence state split out of `LineThruster`, code-rules size), `checkPoolLimits` also checks `lineTargets`, `skillDataProblems(skills, limits?)` optional caps.
**Problems:** spec said recipes 15 → 14 (one recipe replaced, so 15; spec and tests fixed) · L3 damage in AC-2 was 21, should be 30 (spec fixed) · 6 e2e test errors (same-line walker inside reach, mid-pull timing, Dragon Training also ready, free walker chases into contact) fixed by test-author, spec AC-5 now uses a rooted walker · real bug: later thrusts re-pulled mid-pull and overshot to 21 px → skip pushed enemies · review: that skip also blocked pulls on enemies pushed by other skills → first thrust always pulls (regression e2e added) · review: stale Phantom card text, `thrustsDue` gap ≤ 0, unchecked line cap, stale Pierce comments, 5-param `startLooks` — all fixed.
**Open:** `LineThruster.ts` 344 lines (soft limit ~250, mostly doc comments) · run end exactly mid-sequence not checked frame by frame (QA saw no stray hits or looks after death) · QA observation: two walkers on one line pulled by Phantom Thrust end at ~15 and ~44 px (collision with each other), not a bug per spec · Knight balance not re-measured (42d).
