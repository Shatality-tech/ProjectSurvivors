# Slice 19b: Spear Stab (kind `line`), Pierce, Spear Mastery, Peco Peco Ride, Sonic Wave

## Goal

Grow the Knight pool with the first spear build: **Spear Stab** (new kind `line`), **Pierce** (multi-hit strike by enemy size), **Spear Mastery** and **Peco Peco Ride** (passives). Add the first **skill evolution**, **Sonic Wave** (Bash L5 + Sword Mastery L5): it replaces Bash in its loadout slot. Split: [19-knight-evolution-engine.md](19-knight-evolution-engine.md).

## Skill looks (skill-look.md lines for the spec; owner to check)

| Skill | RO look and behaviour | Our variation |
|---|---|---|
| Spear Stab | A forward spear thrust that hits every enemy on a short line and pushes them back (iRO: 4-cell line, knockback 6 cells). | `line`: an instant 200 px thrust toward the nearest enemy, hits everything on the line, pushes it 30 px along the line. Look: a long silver-white tapered thrust streak drawn at boot that shoots out from the player over 100 ms and fades by 250 ms. |
| Pierce | A quick spear jab on one target; hits 1 / 2 / 3 times on small / medium / large monsters. | `strike` on the nearest enemy within 90 px, no splash; hit count by size (walker, swarmer = small: 1; brute = medium: 2; boss = large: 3). Look: a short version of the thrust streak from player to target, and one small white flash per cast. Each hit is its own damage event with its own damage number. |
| Spear Mastery | Passive, +ATK with spears. | Passive, +8 % damage to `spear` skills per level. No look (card text). |
| Peco Peco Ride | The knight mounts a Peco Peco: faster, longer reach with spears in later games. | Passive, +5 % move speed and +6 % range of `spear` skills per level. No look this slice (a mount sprite would need art; idea for phase 40). |
| Sonic Wave (Rune Knight) | A blade wave flies from the weapon toward the target. | `line` evolution of Bash: an instant 260 px line toward the nearest enemy, 40 px wide, keeps Fatal Blow (25 % stun 1 s). Look: a pale-blue crescent wave texture that travels from the player to the line's end over 150 ms and fades; the damage lands at once (gameplay first: no travel time). |

## Today vs this slice

| Item | Today | This slice |
|---|---|---|
| Knight pool | Bash, Magnum Break, Provoke, Endure, Sword Mastery, Increase HP Recovery | + Pierce, Spear Stab, Spear Mastery, Peco Peco Ride |
| Kinds | projectile, orbit, nova, strike, buff | + `line` |
| Strike | one hit per enemy, needs splash > 0 | optional hits by enemy size; splash may be 0 for such a strike |
| Enemy data | no size | `size`: small (walker, swarmer), medium (brute), large (boss) |
| Evolutions | Tension Relax (passive); applying a skill evolution throws | + Sonic Wave; a skill evolution takes the base's loadout slot |

## Acceptance criteria

Common e2e setup: `?test=1&seed=1&class=knight`, `ready`, `setSpawning(false)`, `setPickup(false)`, `setInvincible(true)`; skills via `setSkills`, passives via `setUpgradePool` + `grantXp` + `pickUpgrade`; enemies via `spawn` at fixed positions (rooted or with a set HP where needed).

- **AC-1: Spear Stab (`line`).** Given Spear Stab L1 only (15 dmg, 1500 ms cooldown, length 200 px, width 30 px, knockback 30 px) and three walkers with 100 HP on one line to the right at 60, 120 and 180 px plus one at 120 px to the right and 60 px down: one thrust hits the three on the line (85 HP each, each pushed 30 px further right) and not the fourth. The target is the nearest enemy centre within the length; an enemy is hit when its centre is within width/2 + its radius of the segment from the player's centre. No enemy within 200 px: no thrust, the cooldown stays ready. Levels: L2 +5 dmg, L3 +40 px length, L4 −20 % cooldown, L5 +1 thrust (the second thrust aims at the second-nearest enemy within the length at cast time; none = one thrust). Both targets and both lines' enemies are collected before any damage; an enemy on both lines is hit once per cast. Enemies behind the player (projection on the line < 0) are not hit. The push is exactly along the thrust direction, also for an enemy hit off-axis. A thrust draws no RNG.
- **AC-2: Pierce.** Given Pierce L1 only (8 dmg per hit, 1200 ms cooldown, reach 90 px, no splash): a walker at 50 px takes 1 hit (8), a brute takes 2 (16), the boss takes 3 (24, before its damage rules); each hit is a separate damage event (3 damage numbers on the boss). If an earlier hit kills the enemy, the rest are dropped. Other enemies near the target take nothing. Levels: L2 +3 dmg, L3 −20 % cooldown, L4 +3 dmg, L5 +1 hit on every size.
- **AC-3: Spear passives.** Spear Mastery: +8 % damage per level to `spear` skills only (Spear Stab L1 at Spear Mastery L5 deals 21, Bash unchanged). Peco Peco Ride: +5 % move speed per level, and +6 % range per level to `spear` skills (at L5: move speed 150 → 187.5 px/s, Spear Stab length 200 → 260 px, Pierce reach 90 → 117 px; Bash reach unchanged). Both add with the other modifiers as today's passives do (additive bonuses).
- **AC-4: Pool and data.** The Knight pool offers Bash, Magnum Break, Provoke, Endure, Pierce, Spear Stab, Sword Mastery, Increase HP Recovery, Spear Mastery, Peco Peco Ride (Wizard pool and Wizard seeded runs unchanged). Enemy data gives every enemy a size. Recipe `bash` + `swordMastery` → `sonicWave` (skill, not a union) is in the Knight's list after Tension Relax. Data validation (restored from slice 19's split note) fails if a skill evolution's skill doesn't keep every tag of its base (damage type, element, families); a `line` skill without length or width > 0; a strike with splash 0 that has no hits by size.
- **AC-5: Sonic Wave.** Given Bash L5 and Sword Mastery L5 (Bash in loadout slot 0, Spear Stab in slot 1): the next level-up shows the gold 4th card "Sonic Wave" with "Bash + Sword Mastery" (`state().levelUp.evolution` = `'sonicWave'`). Picking it puts Sonic Wave in slot 0 (Spear Stab stays in slot 1), Bash is gone from `state().skills` and never offered again, Sword Mastery stays at L5, Sonic Wave is in `state().evolutions`, has no level-up card and no upgrades. It fires a 260 px, 40 px wide line at the nearest enemy every 800 ms for 40 damage (56 with Sword Mastery L5, as a `melee` skill) and rolls Fatal Blow per enemy hit (25 %, 1000 ms stun, `combat` stream as Bash). The evolution card is offered only if the loadout has room for a `line` skill once Bash is gone; taking it drops the strike count by one.
- **AC-6: Looks (manual / QA, plus counters).** Spear Stab, Pierce and Sonic Wave each show the look in the table above, clearly visible at full size; `state()` reports the number of visible line looks so e2e can check one appears on a thrust and none remain after 300 ms. Manual: does each skill read as its RO original?

## Test plan

| AC | Unit | E2E | Manual |
|---|---|---|---|
| AC-1 | `tests/unit/skills/line.test.ts` (segment hit test, target pick, second thrust, no target) | `line.spec.ts` (three on the line hit and pushed, fourth not; no target keeps cooldown) | |
| AC-2 | strike multi-hit count by size, L5 +1, kill drops the rest | `pierce.spec.ts` (walker / brute / boss HP) | |
| AC-3 | passive modifiers (tag filter, range, move speed) | one e2e: Peco L5 Spear Stab hits at 250 px | |
| AC-4 | `characters.test.ts` pool; `evolutions.test.ts` recipe + validation with bad data; `skills.test.ts` line / strike validation; enemies have sizes | Wizard seeded spec unchanged | |
| AC-5 | `ProgressionSystem` skill evolution: slot kept, base retired, kind counts | `evolution.spec.ts` (card, slot 0, Bash gone, damage 56) | |
| AC-6 | | counters | QA screenshots at full size |

## Out of scope

- The rest of the Knight pool and evolutions (19c–19e); Pierce and Spear Stab get their recipes in 19d. Benchmark with the new kind: phase close (19e).
- Unions (19e). Elites (they would be large; none exist yet).
- A Peco Peco mount look (phase 40 / art idea).
- Damage numbers staggering for multi-hit, unless QA finds the three Pierce numbers unreadable (Open question 2).

## Open questions (proposals)

1. **Seeded Knight runs change** (4 new pool entries change the card draws). Proposal: as in the previous change, Knight e2e cases that depend on seeded cards get pinned with `setUpgradePool`, with no assertion changed. Wizard runs stay identical.
2. **Pierce numbers:** proposal: all hits in the same frame, each its own damage number in the existing pool (they overlap a bit). Alternative: offset each next number 10 px up.
3. **Sonic Wave state:** proposal: listed in `state().skills` at Bash's old index with level 1 and `evolved: true`, so tests and the debug overlay see it; it is never offered.
4. All numbers are first guesses (design-numbers §18 in this slice).

Approved by the owner 2026-12-01 with the proposals (open questions 1–4).

## Implementation plan

Order of work: (1) types + data + validation (no behaviour); (2) pure rules (`line`, strike hit count, passives); (3) `LineThruster` kind module + looks; (4) Pierce in `StrikeHitter`; (5) skill evolution in loadout + progression; (6) test API; (7) docs. No pools beyond preallocated look images (nothing created per cast). No new RNG stream: thrusts draw nothing; Sonic Wave's Fatal Blow uses `combat` through `applyOnHitStatus` like Bash.

### 1. Types, data, validation (AC-4)

- `skills/rules/skillTypes.ts`: `SkillKind` gains `'line'`. New `TargetSize = 'small' | 'medium' | 'large'` and `HitsBySize = Readonly<Record<TargetSize, number>>` (here so `rules/` never imports `data/`).
- `data/enemies.ts`: `EnemyDef.size: TargetSize`: walker small, swarmer small, brute medium, boss large.
- `data/skills.ts`: `SkillId` += `'pierce' | 'spearStab' | 'sonicWave'`. `SkillDef` gains `hitsBySize: HitsBySize | null` (null on every existing skill). Stat meaning for `line`: `range` = length px, `area` = full width px, `count` = thrusts; `knockbackPx` = push. `MAX_LINE_SKILLS = 6` in `MAX_SKILLS_OF_KIND`; `LINE_LOOK` constants (thrust grows over 100 ms, gone by 250 ms; wave travels 150 ms, gone by 250 ms).
  - `spearStab`: line, physical / neutral / `['spear']`, base `{ damage: 15, cooldownMs: 1500, count: 1, pierce: 0, speed: 0, range: 200, area: 30 }`, upgrades `[+5 dmg, +40 range, −20 % cooldown, +1 count]`, knockbackPx 30, labels `{ count: 'thrust', range: 'length', area: 'width' }`, colour `0xe8eef5`, look `'plain'`.
  - `pierce`: strike, physical / neutral / `['spear']`, base `{ damage: 8, cooldownMs: 1200, count: 1, pierce: 0, speed: 0, range: 90, area: 0 }`, upgrades `[+3 dmg, −20 % cooldown, +3 dmg, +1 count]`, `hitsBySize: { small: 1, medium: 2, large: 3 }`, label count `'hit'`.
  - `sonicWave`: line, physical / neutral / `['melee']` (Bash's tags), base `{ damage: 40, cooldownMs: 800, count: 1, pierce: 0, speed: 0, range: 260, area: 40 }`, `upgrades: []` (max level 1), knockbackPx 0, `statusOnHit: { status: 'stun', chancePercent: 25, durationMs: 1000, strength: 0, fromLevel: 1 }`, colour `0x9fd8ff`, look `'wave'` (new value of the look union).
  - Use the field names `SkillUpgrade` already has (`skillStats.ts`); add a range / count add only if missing.
- `data/upgrades.ts`: `UPGRADES` += `skillEntry('pierce')`, `skillEntry('spearStab')` after `endure`; `passiveEntry('spearMastery')`, `passiveEntry('pecoPecoRide')` after `hpRecovery`. **Not** `sonicWave` (never a card). Wizard catalog order stays the same (classCatalog filters by class).
- `progression/rules/passives.ts` + `data/passives.ts`: `PassiveId` += `'spearMastery' | 'pecoPecoRide'` (appended to `PASSIVE_IDS`); `spearMastery` perLevel 8, "+8% spear damage"; `pecoPecoRide` perLevel 5, "+5% speed, +6% spear range"; both `classOnly: true`; new `PECO_SPEAR_RANGE_PER_LEVEL = 6`. `PassiveSystem.current` gains both at 0.
- `data/characters.ts`: Knight `skillPool: ['bash', 'magnumBreak', 'provoke', 'endure', 'pierce', 'spearStab']`, `classPassives: ['swordMastery', 'hpRecovery', 'spearMastery', 'pecoPecoRide']`, evolutions += `{ base: 'bash', partner: 'swordMastery', evolvesInto: 'sonicWave', union: false }` after Tension Relax.
- `data/evolutions.ts`: `EvolutionId` += `'sonicWave'`; `SkillEvolutionDef { id; name; kind: 'skill'; skill: SkillId; effect: string }`; `EvolutionDef = PassiveEvolutionDef | SkillEvolutionDef`; `sonicWave: { name: 'Sonic Wave', kind: 'skill', skill: 'sonicWave', effect: 'Blade wave: 260 px line, 40 dmg, 25% stun' }`. `EvolutionTracker.restRegen` keeps reading passive evolutions only.
- `skills/rules/skillValidation.ts`: a `line` needs base range > 0 and area > 0; a strike needs area > 0 **unless** `hitsBySize` is set; `hitsBySize` only on strikes, each count an integer ≥ 1; knockback allowed on nova and line.
- `progression/rules/evolutionValidation.ts`: a skill evolution's skill exists, is in no class `skillPool` and no `UPGRADES` entry (the data test checks `UPGRADES`), and its tags (damage type, element, every family) include all of the base's tags. Keep `rules/` data-free: the data test passes the tags in (e.g. a `tagsOf(id)` input).

### 2. Pure rules (AC-1, AC-2, AC-3)

- New `skills/rules/line.ts`: `lineEnd(fromX, fromY, toX, toY, length, out)` (writes `out.x/out.y`; direction from→to scaled to length); `collectOnLine(ax, ay, bx, by, halfWidth, candidates, out): number`: indices (in index order, actives only) whose projection on AB is t ≥ 0 (not behind the player; clamped to B at the far end) and whose squared distance from centre to the segment ≤ (halfWidth + radius)²; caller-owned buffer, no allocation; candidates use the `SplashCandidate` shape.
- `skills/rules/strike.ts`: `strikeHitCount(hitsBySize, size, count)`: null → 1; else `hitsBySize[size] + count − 1`.
- Second thrust: `findNearestInRange` with the exclude option (k-nearest, as projectiles do).
- `progression/rules/passives.ts`: `StatModifiers` += `spearDamageBonus`, `spearRangeBonus`; `moveSpeedMultiplier = 1 + swiftness + peco` fractions; `statModifiers(levels, perLevel, maxLevel, spearRangePerLevel)`; `passiveSkillModifiers` += damage bonus for `family: 'spear'` and range bonus for `family: 'spear'`.

### 3. Line kind module (AC-1, AC-5, AC-6)

- New `skills/kinds/line/LineThruster.ts` (`SkillKindBehaviour`), shaped like `StrikeHitter`: after physics, per owned `line` skill (slot n = n-th line skill) on a ticked frame, enabled and cooldown ready: **before any damage**: pick every thrust target (k = 0..count−1, k-th nearest active enemy with centre distance ≤ `stats.range`, `findNearestInRange` with an exclude buffer; none for k = 0 → return, cooldown stays ready; none for k > 0 → fewer thrusts), then `collectOnLine` for each thrust into one hit buffer, skipping indices already collected (an enemy on both lines is hit once; the hit takes the first thrust's direction for its push). Then fire the cooldown and `hooks.onCast` once; for each enemy hit: `hitEnemy(stats.damage)`, stop if the run ended, knockback (if `knockbackPx > 0`) through the `knockback` status with source `(enemy.x − dirX, enemy.y − dirY)` (unit thrust vector), so `EnemyStatuses` pushes exactly along the line (critic: the player as source would push off-axis enemies sideways), then `applyOnHitStatus` (count `rolls`). Counters: `firedCount`, `rolls`, `hitCount`. Buffers sized to the enemy pool.
- New `skills/kinds/line/LineLooks.ts`: preallocated images, 2 per line slot (`MAX_LINE_SKILLS × 2`, thrusts 0 and 1). Look `'plain'`: texture `lineThrust`, origin at its base, rotated to the thrust, scaleX grows 0 → length over 100 ms, alpha fades to 0 by 250 ms. Look `'wave'`: texture `lineWave` moving from the player to the line end over 150 ms, fading by 250 ms. Tinted with the skill colour. `visibleCount()`; run clock only; hidden at run end. `MAX_LINE_THRUSTS = 2`; `SkillLoadout.checkPoolLimits` throws at pick time if a line skill's count exceeds it (as orbit / projectile do).
- Textures drawn at boot where `strikeFlash` is drawn: `lineThrust` (tapered bar ~64 × 8 px, white core), `lineWave` (crescent ~24 × 48 px). `TEXTURE_KEYS` += both.
- `SkillSystem`: `readonly line: LineThruster`, created **after** `buff` and appended **last** to `KIND_ORDER`, so existing modules and pools keep their order (seeded Wizard runs unchanged); `registerPool({ name: 'lineLooks' })`.

### 4. Pierce in StrikeHitter (AC-2)

- `tryStrike`: hits on the target = `strikeHitCount(def.hitsBySize, target.def.size, stats.count)`; call `hitAndRoll` that many times, stopping once the target is inactive (killed) or the run ended. Collect splash only `if (stats.area > 0)`, so Pierce hits only its target. Flash and slash with area 0 use the floor `max(area, STRIKE_MIN_LOOK_PX = 16)` for their scale, so they are visible (and the look counters stay true). One flash per cast. Each hit goes through `hitEnemy` (one number, one hit SFX, one `onSkillHit` per hit: 3 on the boss; noted in decisions).
- Pierce look: for a strike with the `spear` family, `StrikeLooks` shows a short `lineThrust` jab from the player to the target (one preallocated image per strike slot) instead of the sword swing; the slash streaks stay. One damage number per hit comes from each `hitEnemy` call.
- Bash behaviour unchanged (existing strike tests stay green).

### 5. Skill evolution (AC-5)

- `SkillLoadout.replaceSkill(baseId, evolvedId)`: base must be owned; room check = `hasRoomForKind` over the owned kinds **without** the base; builds a fresh `OwnedSkill` (level 1, cooldown ready, stats via `finalStats`) **at the base's index**; `OwnedSkill.evolved: boolean` (false from `addSkill`); `recomputeAll()`, then `onSkillAdded(def)`. `describe()` adds `evolved`.
- Kind modules map slots as "n-th skill of my kind"; the swap shifts later strike skills down one strike slot and may shift line skills (Sonic Wave at index 0 moves Spear Stab from line slot 0 to 1). So `SkillSystem` passes a `onSkillReplaced` callback to the loadout that calls `hideEffects()` on the base's kind module and the evolved skill's kind module (the level-up pause hides the cut); slots hold only look timers in those kinds. Update the "skills are never removed" doc comments (NovaEmitter and others) to say only an evolution removes one.
- `SkillLoadout.canReplace(baseId, evolvedId)` (owned base + room for the evolved kind with the base gone). `ProgressionSystem.roll()` drops a ready **skill** evolution when `canReplace` is false (no RNG; unreachable with today's limits, but no throwing card). Build the new `OwnedSkill` like `addSkill` (`stats = plain`, then `recomputeAll()` picks plain or boosted).
- `ProgressionSystem.applyEvolution`: `kind === 'skill'` → check the base is an owned skill, `loadout.replaceSkill(base, def.skill)`, then `tracker.take(recipe)` (after a successful replace, so a failure records nothing). Passive branch unchanged. Bash stays off the cards through `tracker.retired()`. Sonic Wave runs in the line module (last in `KIND_ORDER`), so its `combat` rolls come later in the frame than Bash's did: Knight runs past the evolution differ, Wizard runs don't (decisions).
- Evolution card: name + `effect` + "Bash + Sword Mastery", as for passive evolutions (check `LevelUpScene` reads both kinds).

### 6. Test API (AC-1, AC-2, AC-6)

- `state().skills[i].evolved`. New `state().lines: { fired; rolls; hits; looksVisible } | null` (null before a run), in `skillEffectsState.ts` next to `strikes`. No new commands.

### 7. Docs in this slice

- design-numbers §18 (Spear Stab, Pierce, Spear Mastery, Peco Peco Ride, Sonic Wave, enemy sizes), skill-look.md rows (spec table), code-overview (line kind, enemy size, skill evolution), decisions.

Critic (2026-12-01, "sound with changes"): all 10 findings applied (push along the line, evolution card only with room, hide looks on a swap, area-0 look floor, thrust targets picked before damage and one hit per enemy per cast, `MAX_LINE_THRUSTS`, one flash per cast, swap order, no hits behind the player, `UPGRADES` check).

## Report
**Status:** DONE · **Date:** 2026-12-01

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/skills/line.test.ts; tests/e2e/line.spec.ts "AC-1: ..." (line hits and push, off-axis push along the line, behind not hit, two thrusts hit once, no target keeps cooldown, levels) | pass |
| AC-2 | line.test.ts `strikeHitCount`; tests/e2e/pierce.spec.ts "AC-2: ..." (walker/brute/boss hits, kill drops rest, levels, numbers stagger) | pass |
| AC-3 | tests/unit/progression/spearPassives.test.ts; line/pierce e2e (Peco range, speed 187.5, Spear Mastery 21) | pass |
| AC-4 | tests/unit/data/spearSkills.test.ts, characters/evolutions/skills/kindLimits tests | pass |
| AC-5 | tests/unit/skills/lineSkillLoadout.test.ts, tests/unit/progression/skillEvolution.test.ts, tests/e2e/sonicWave.spec.ts | pass |
| AC-6 | `state().lines.looksVisible` in line.spec / sonicWave.spec; looks | pass; manual: QA screenshots, reads as RO |

`npm run verify`: 1168 unit, 653 e2e passed (after the review round); a later constant move re-checked with `verify:fast` + build.

**Done vs plan:** as planned, plus: line skills have a small unused `radius` and Pierce its own colour (existing data tests); `strikeFlash` texture drawn once; `canApply` on the ready rule instead of a filter after it (review); union skill evolutions throw until 19e (review).
**Problems:** critic: 10 findings applied (push along the line, card only with room, hide looks on swap, area-0 look floor, targets before damage, thrust limit, etc.). Existing tests stale against the spec (catalog size, Bash offer rate 0.58 → 0.366 computed, area rule, kind limits, modifier counts) updated by test-author; two line.spec setups wrong (nearest target, overlapping enemies) fixed; classPool coverage test timed out under 4 workers → `setTimeout(90 s)`. QA MAJOR: Pierce numbers stacked → stagger 10 px (regression test). Review (high): 10 nits fixed: hot-path allocation in LineThruster, blocked skill recipe hid a ready one, union guard, comment, looks follow the player, `strikeJabs` pool, Peco constant moved to `data/`, crescent clipping, card text tied to data by a test, and the narrowed "never offered again" tests restored to the full pool with a stronger assertion.
**Open:** QA MINOR: Spear Stab streak thin and full-length; Pierce jab has no state counter (roadmap Ideas). Console errors QA saw came from HMR mid-edit (fresh loads 0; e2e console checks green), not reproduced. Not tested by QA: resize, tab blur, restart after game over. Bench with the line kind: phase close (19e). Owner playtest of the looks at full size.
