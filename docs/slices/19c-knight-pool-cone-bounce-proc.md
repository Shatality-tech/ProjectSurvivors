# Slice 19c: Bowling Bash, Brandish Spear (cone), Spear Boomerang (bounce), Two-Hand Quicken, Counter Attack (proc)

## Goal

Finish the Knight's level-up pool: **Bowling Bash** (strike that launches its target into others), **Brandish Spear** (new kind `cone`), **Spear Boomerang** (new kind `bounce`), **Counter Attack** (new kind `proc`, triggers when hit) and **Two-Hand Quicken** (passive). No new evolutions (19d, 19e). Split: [19-knight-evolution-engine.md](19-knight-evolution-engine.md).

## Skill looks (skill-look.md lines for the spec; owner to check)

| Skill | RO look and behaviour | Our variation |
|---|---|---|
| Bowling Bash | Hits a target and sends it flying into others like a bowling ball, hitting them too (knockback up to 5 cells). | `strike` on the nearest enemy within 80 px; the target is launched 160 px straight away from the player; every enemy on its path takes the same damage and is pushed 40 px the same way. The path is resolved at once at cast (see Open question 1). Look: Bash's sword swing and starburst at the target (orange-tinted, 1.3× size), plus a brown dust trail along the launch path that fades over 250 ms. |
| Brandish Spear | A wide spear sweep in front of the Knight. | `cone`: 120°, 110 px, in the movement direction (last direction when standing; right at run start); hits everything in it and pushes it 40 px away from the player. Look: a pale-silver translucent fan that sweeps from one edge of the cone to the other over 120 ms and is gone by 250 ms. |
| Spear Boomerang | A spear thrown at the target that flies out and returns. | `bounce`: a spear thrown toward the nearest enemy within 300 px; it flies to the full range, turns and flies back to the player, hitting each enemy once on the way out and once on the way back. Look: the thrust streak texture at spear length, spinning while it flies. |
| Two-Hand Quicken | Self buff, faster attacks with a two-handed sword. | Passive, −5 % cooldown of `melee` skills per level. No look (card text). |
| Counter Attack | Stance: the next melee attack on you is blocked and answered with a sure critical hit. | `proc` when an enemy touches you: 8 % per level chance to block that contact hit and answer it with a strike on that enemy. Look: a white ring flash on the player (150 ms) and a yellow starburst on the enemy. |

## Today vs this slice

| Item | Today | This slice |
|---|---|---|
| Knight pool | 10 entries (Bash … Peco Peco Ride) | + Bowling Bash, Brandish Spear, Spear Boomerang, Two-Hand Quicken, Counter Attack (15) |
| Kinds | projectile, orbit, nova, strike, line, buff | + `cone`, `bounce`, `proc` |
| Player | facing left/right only | + an aim direction (last non-zero movement, unit vector; starts right) for cones |
| RNG streams | spawns, upgrades, combat | + `procs` (index 3), so Counter Attack rolls don't shift Fatal Blow |

## Acceptance criteria

Common e2e setup: `?test=1&seed=1&class=knight`, `ready`, `setSpawning(false)`, `setPickup(false)`, `setInvincible(true)` (not for AC-4); skills via `setSkills`, passives via `setUpgradePool` + `grantXp` + `pickUpgrade`; enemies via `spawn` with a set HP (100 unless stated), the player standing at the arena centre.

- **AC-1: Bowling Bash.** Given Bowling Bash L1 only (25 dmg, 1600 ms cooldown, reach 80 px, launch 160 px, path push 40 px) and walkers at 50 px right (the target), 120 px right, 180 px right and 120 px right / 60 px down: the target takes 25 and ends about 160 px further right; the walkers at 120 and 180 take 25 and are pushed about 40 px right; the fourth takes nothing. An enemy is on the path when its centre is within (target radius + its radius) of the segment from the target's centre along the launch direction, length = the target's actual push distance (a boss target is launched ¼ as far, so its path is ¼ as long; the boss on a path is pushed ¼ too). Every enemy is hit at most once per cast; no target within reach: no cast, the cooldown stays ready. Levels: L2 +8 dmg, L3 +40 px launch, L4 −20 % cooldown, L5 launches the 2 nearest enemies (all paths collected before any damage). No RNG.
- **AC-2: Brandish Spear (`cone`).** Given Brandish Spear L1 only (18 dmg, 1800 ms cooldown, range 110 px, angle 120°, push 40 px away from the player) after moving right and stopping: walkers at 80 px right and at 80 px at 50° above the right axis take 18 and are pushed 40 px outward; walkers at 80 px at 70° above it, at 80 px left, and at 160 px right take nothing (160, not 140: a rooted walker at 140 blocks the 40 px push, found in implementation). An enemy is in the cone when its centre is within range + its radius of the player's centre and the angle between the aim direction and the direction to its centre is ≤ 60° (an enemy centred on the player counts). After moving up, a walker 80 px above is hit and one 80 px right is not. No enemy in the cone: no cast, the cooldown stays ready. Levels: L2 +20 px range, L3 +6 dmg, L4 −20 % cooldown, L5 +6 dmg and +20 px range. Peco Peco Ride's spear range bonus applies to the range. No RNG.
- **AC-3: Spear Boomerang (`bounce`).** Given Spear Boomerang L1 only (14 dmg, 2000 ms cooldown, range 300 px, speed 500 px/s, 1 spear) and a rooted walker 100 px right: one throw hits it twice (out and back: 72 HP left) and the spear is released when it is back within 20 px of the player (`state()` counts active spears: 1 during the flight, 0 after about 1.3 s). The spear flies straight toward the target's position at throw time out to the full range (not stopping at the target), then flies back toward the player's current position. It pierces everything; an enemy is hit at most once per direction. No enemy within range: no throw, the cooldown stays ready. The cooldown starts at the throw. Levels: L2 +5 dmg, L3 +1 spear (spears fan out 20° apart around the aim, the middle one on the target), L4 +60 px range, L5 +1 spear and +5 dmg. Peco Peco Ride's spear range bonus applies to the range. Spears are pooled (8). No RNG.
- **AC-4: Counter Attack (`proc`).** Given Counter Attack and the player not invincible: when a contact hit is about to land (after the hit-window check), Counter Attack rolls once from the new `procs` stream; under 8 % per level (L5: 40 %) the hit is blocked: the player takes 0 damage, the hit window still starts (so the same enemy can't re-roll every frame), no hurt shake, hurt sound or Endure start; the touching enemy takes a 40-damage `melee` hit (Sword Mastery and Two-Hand Quicken's tag apply as to any melee skill; fire bonus applies as a `physical` skill). A blocked hit by an enemy that blocks contact (frozen, stunned, asleep) can't happen: no roll. `state()` reports the number of blocks so far. No cooldown. With the test invincibility flag on, no roll happens. Seeded Wizard runs and Knight runs without Counter Attack draw nothing from `procs`.
- **AC-5: Two-Hand Quicken, pool and data.** Two-Hand Quicken: −5 % cooldown per level to `melee` skills only, added to the other cooldown cuts as today's passives add (at L5: Bash 1000 → 750 ms, Bowling Bash 1600 → 1200 ms; Spear Stab unchanged). The Knight pool offers the 15 entries above (Wizard pool and Wizard seeded runs unchanged). The new kinds run after `line` in the kind order, so frames of runs without them are unchanged. Data validation fails for a `cone` skill without range or angle in (0°, 360°], a `bounce` skill without range, speed or count > 0, a `proc` skill without chance in (0, 1] per level or damage > 0.
- **AC-6: Looks (manual / QA, plus counters).** Bowling Bash, Brandish Spear, Spear Boomerang and Counter Attack each show the look in the table above, clearly visible at full size; `state()` reports the number of visible cone looks, dust trails and counter flashes, so e2e can check one appears on a cast and none remain after 300 ms. Manual: does each skill read as its RO original? Does Bowling Bash read as a bowling ball?

## Test plan

| AC | Unit | E2E | Manual |
|---|---|---|---|
| AC-1 | `tests/unit/skills/bowlingBash.test.ts` (path test, boss ¼ path, L5 two paths, once per cast) | `bowlingBash.spec.ts` (target launched, two on path hit, fourth not; no target keeps cooldown) | |
| AC-2 | `cone.test.ts` (angle and range test, centred enemy, aim direction) | `cone.spec.ts` (hit set after moving right, after moving up) | |
| AC-3 | `bounce.test.ts` (out/back path, turn at range, hit once per direction, fan angles) | `bounce.spec.ts` (two hits, spear count 1 → 0) | |
| AC-4 | proc roll rule (chance per level, block result) with a fake RNG; `procs` stream index | `counter.spec.ts` (over many contacts at L5: blocks > 0, blocked hits leave HP unchanged, enemy takes 40) | |
| AC-5 | passive modifier (tag filter, sum); `characters.test.ts` pool; `skills.test.ts` validation with bad data | Wizard seeded spec unchanged | |
| AC-6 | | counters | QA screenshots at full size |

## Out of scope

- All Knight evolutions still missing (19d, 19e), including Hundred Spears' free boomerangs and Ignition Break on Counter Attack blocks.
- Damage stronger near the front of Brandish Spear (RO); a crit number style for Counter Attack.
- Reroll and banish (19e). Benchmark with the new kinds: phase close (19e).

## Open questions (proposals)

1. **Bowling Bash path at once.** Proposal: the path is collected at cast from the target's start position and launch distance, and all hits land in that frame, while the target flies with the normal knockback push (150 ms). Simple, deterministic and testable. Alternative: hit enemies the flying target actually touches during the push (more "physical", needs a per-frame check and a per-enemy flight state).
2. **Brandish Spear direction while standing still:** proposal: the last movement direction (right at run start), as knight.md says. Alternative: aim at the nearest enemy when not moving.
3. **Counter Attack RNG:** proposal: a new `procs` stream (index 3), so adding the skill doesn't change Fatal Blow rolls. A blocked hit starts the hit window (otherwise a touching enemy re-rolls every frame, and L5 would block almost every contact).
4. **Seeded Knight card draws change** (pool 10 → 15). Proposal: as before, Knight e2e cases that depend on seeded cards get pinned with `setUpgradePool`, no assertion changed; the owned-Bash offer rate test is retuned to the new pool. Wizard runs stay identical.
5. **Slice size:** five entries and three new kinds is larger than 19b. Proposal: keep it as one slice (each kind is small and self-contained); if it grows during the plan, move Spear Boomerang and Counter Attack to a 19c2.

## Implementation plan

Owner answers (2026-12-02): Open questions 1–5 as proposed (path at once, last movement direction, `procs` stream and the hit window on a block, pin seeded Knight cards, one slice).

### Data (`src/data/`)

- `skills.ts`: `SkillId` += `bowlingBash`, `brandishSpear`, `spearBoomerang`, `counterAttack`. `SkillDef` gets two new fields, `null` on every other entry:
  - `launch: SkillLaunch | null` (strikes only): `{ distancePx: 160, pathPushPx: 40 }`. **Bowling Bash**: kind `strike`, physical / neutral / `melee`, base `{ damage 25, cooldownMs 1600, count 1, range 80, area 0, speed 0, pierce 0 }`, upgrades `[{ damageAdd: 8 }, { launchAdd: 40 }, { cooldownPercent: -20 }, { countAdd: 1 }]` (count = launched targets), `hitsBySize: null`, `knockbackPx: 0`. A strike may have area 0 when it has `launch` (validation).
  - `proc: SkillProc | null` (kind `proc` only): `{ trigger: 'contactHit', chance: 0.08 }`. **Counter Attack**: kind `proc`, physical / neutral / `melee`, base damage 40, cooldownMs 0 (allowed only for `proc`), count 1 (`wholeCount` throws below 1), other stats 0; upgrades `[{ effectStrengthAdd: 0.08 }]` four times: the chance grows through the existing effect strength (chance at level = `effectAtLevel({ durationMs: 0, strength: proc.chance }, upgrades, level).strength`; card text "+8% chance"). Three places must learn about `proc` for this (critic): `effectUpgradeProblems` in `skillValidation.ts` accepts effect upgrades on a skill with `proc`; `SkillLoadout`'s effect resolution (today `NO_EFFECT` without status or buff) gets a `proc` branch; `describeLevelStep` passes the label "chance" for a `proc` skill so the card reads "+8% chance". One unit test each.
  - **Brandish Spear**: kind `cone`, physical / neutral / `spear`, base `{ damage 18, cooldownMs 1800, range 110, area 120 (cone angle in degrees), count 1 }`, upgrades `[{ rangeAdd: 20 }, { damageAdd: 6 }, { cooldownPercent: -20 }, { damageAdd: 6, rangeAdd: 20 }]`, `knockbackPx: 40` (radial from the player, as novas push).
  - **Spear Boomerang**: kind `bounce`, physical / neutral / `spear`, base `{ damage 14, cooldownMs 2000, count 1, speed 500, range 300, area 0 }`, upgrades `[{ damageAdd: 5 }, { countAdd: 1 }, { rangeAdd: 60 }, { countAdd: 1, damageAdd: 5 }]`, `radius` 10 (the spear's hit radius).
  - Update the `SkillDef` stat-meaning comment for the three kinds and `launch`. `MAX_SKILLS_OF_KIND` += `cone: 6`, `bounce: 2`, `proc: 2`; `MAX_BOOMERANGS = 8`; `MAX_LAUNCH_TARGETS = 2`.
- `skillLooks.ts` (new, so `skills.ts` doesn't grow further): `CONE_LOOK` (sweep 120 ms, gone 250 ms, fan alpha 0.35, colour 0xdfe6ee), `BOUNCE_LOOK` (spin 720 °/s, catch radius 20 px, max flight 5000 ms), `LAUNCH_TRAIL` (colour 0x8a6a45, width = target diameter, fade 250 ms), `COUNTER_LOOK` (ring 150 ms, white; starburst tint 0xffe14d), `BOWLING_STRIKE_LOOK` (tint 0xffa040, scale 1.3).
- `passives.ts` + `progression/rules/passives.ts`: `PassiveId` += `twoHandQuicken` (perLevel 5, "-5% melee cooldowns", classOnly). `StatModifiers.meleeCooldownReduction`; `passiveSkillModifiers` adds `{ stat: 'cooldownMs', filter: { family: 'melee' }, add: 0, bonus: -meleeCooldownReduction }` (the pipeline sums bonuses and caps at `MAX_COOLDOWN_REDUCTION`, as today). Append the new id at the end of `PASSIVE_IDS`.
- `characters.ts`: Knight `skillPool` += `bowlingBash`, `brandishSpear`, `spearBoomerang`, `counterAttack`; Knight class passives += `twoHandQuicken`.
- `shared/rng.ts`: `RngStream` += `'procs'`, `STREAM_INDEX.procs = 3`.
- `docs/design-numbers.md` §19 with these numbers.

### Rules (`src/skills/rules/`, pure, unit-tested)

- `skillTypes.ts`: `SkillKind` += `'cone' | 'bounce' | 'proc'`; types `SkillLaunch`, `SkillProc`.
- `skillStats.ts`: `SkillUpgrade.launchAdd?: number` (px; card text "+40 px launch" from `describeSkillUpgrade`); `launchDistanceAtLevel(launch, upgrades, level)`.
- `cone.ts` (new): `collectInCone(originX, originY, dirX, dirY, range, halfAngleDeg, candidates, out): number`: active candidates whose centre distance ≤ range + radius and whose angle to the unit aim is ≤ halfAngle (distance 0 counts), index order, capped at `out.length`, no allocation.
- `bounce.ts` (new): one spear's flight as plain state `{ x, y, dirX, dirY, travelled, returning }` and `advanceBoomerang(state, stepPx, playerX, playerY, range, catchRadius): 'flying' | 'turned' | 'caught'` (out: straight along dir until `travelled ≥ range`, clamped so the turn point is exactly `range` from the throw point, then turns; back: moves `stepPx` toward the player's current position; caught when within `catchRadius`). `fanAngle(baseAngleRad, index, count, spreadDeg): number` (20° apart, centred on the target).
- `launch.ts` (new): `launchPathEnd(targetX, targetY, playerX, playerY, distance, out)` (away from the player; target on the player → to the right). The path hit test reuses `collectOnLine` with half width = target radius (gives "centre within target radius + its radius"); the caller skips the targets themselves.
- `proc.ts` (new): `rollsBlock(chance, roll): boolean` (roll < chance).
- `skillValidation.ts`: cone needs range > 0 and area (angle) in (0, 360] (the `SkillDef` comment says a cone keeps its angle in `area`, so a future `area` modifier must filter by kind); bounce needs range, speed, count > 0; proc needs `proc` set, chance at max level in (0, 1], damage > 0; `launch` only on strikes, `launchAdd` only with `launch`, `proc` set only on kind `proc`; cooldown 0 only for `proc`.

### Phaser side

- `player/Player.ts`: `aimX`, `aimY` (unit vector, starts 1, 0); `PlayerController.update` writes it, normalized (diagonal keys and `setMove` input too), whenever the move direction is non-zero (no allocation). `collectInCone` documents that its aim must be a unit vector, and a unit test covers a diagonal aim. `Player.blockHit(nowMs)`: starts the hit window without damage (a `hitGate` method); `lastDamagedMs` unchanged, so Tension Relax's rest timer is not reset by a block.
- `skills/kinds/strike/StrikeLaunch.ts` (new) for Bowling Bash; `StrikeHitter` only branches on `def.launch !== null`. Picks up to `count` nearest targets (≤ `MAX_LAUNCH_TARGETS`, `findNearestInRange` with exclusion), collects each target's path (length = launch distance × the knockback boss `strengthScale` from `STATUS_TUNING` when the target is the boss; only the path length is scaled by hand, `applyStatus` gets the unscaled distance because it applies the ¼ itself). Collection order and dedupe (critic): paths in target order; every target is skipped on every path (so a target on another target's path keeps its launch: a knockback replaces a push in progress); an enemy on two paths is taken once, by the first path, through a preallocated per-pool-index stamp array (`Uint32Array`, stamped with a cast counter). Then: damage every target, then every path enemy, in that order; launch each target that is still active (a killed target is not pushed, its path still hits; knockback status, strength = launch distance, source = player); push each path enemy still active `pathPushPx` along its own path (same source trick as `LineThruster.pushAlongThrust`). Buffers preallocated: `MAX_LAUNCH_TARGETS` path buffers and one hit buffer sized to the enemy pool, as `StrikeHitter.splashBuffer`. The order and the dedupe get unit tests (a pure helper in `launch.ts` that merges path index lists with the stamp array). Strike look tinted and 1.3×, plus a dust trail per path (`strike/LaunchTrails.ts`, `MAX_STRIKE_SKILLS × MAX_LAUNCH_TARGETS` preallocated images, pool-registered).
- `skills/kinds/cone/ConeSweeper.ts` + `ConeLooks.ts` (new): mirrors `LineThruster` (casts after physics, no target → cooldown stays ready, collect then damage, radial knockback through `applyStatus` with source = player, `onCast`). Look: a fan texture (120° wedge, radius 64, drawn at boot with the other generated textures, scaled to the range and rotated to the aim) fading out, plus the thrust streak rotating across the cone over `CONE_LOOK.sweepMs`. One look per cone slot.
- `skills/kinds/bounce/BoomerangThrower.ts` + `Boomerang.ts` (new): `MAX_BOOMERANGS` preallocated plain images (no physics body: hits are checked by distance in `updateAfterPhysics`, so no overlap callback), each with its flight state and a hit mark per enemy pool index (`Uint32Array` sized to the enemy pool storing `lifeId + 1`: a hit is when the stored value equals the enemy's `lifeId + 1`, O(1), and +1 avoids a false match with life 0; cleared at the turn so each direction hits once). Per ticked frame (loop `tickedFrames` times, never one big jump, so small enemies aren't skipped): advance `speed × FRAME_MS`, hit each active enemy whose centre is within spear radius + its radius and not in the list (`hooks.hitEnemy`), spin, release on catch or after `BOUNCE_LOOK.maxFlightMs`. Throws only when an enemy is within range and `count` spears are free (else the cooldown stays ready). Pool-registered as `boomerangs`; released on `hideEffects`.
- `skills/kinds/proc/CounterProcs.ts` (new): no casting per frame; `tryBlock(skills, enemy, nowMs): boolean`: for each owned `proc` skill with trigger `contactHit`, one `gameRng('procs').next()`; on a block `hooks.hitEnemy(enemy, stats.damage)`, start the looks (white ring on the player, yellow-tinted flash on the enemy, own preallocated images), count it, stop rolling, return true. Updates looks in `updateAfterPhysics`.
- `SkillSystem.ts`: the three modules; `KIND_ORDER = [..., 'line', 'cone', 'bounce', 'proc']`; `onContactAttempt(enemy, nowMs): boolean` → `proc.tryBlock`.
- `run/CombatSystem.ts` `onEnemyContact`: after `canTakeHit`, `if (tryCounter(enemy, nowMs)) { player.blockHit(nowMs); checkOutcome(); return; }`, before the Endure multiplier (a block never starts Endure). `GameScene` wires `tryCounter` to `skills.onContactAttempt`.
- `SkillLoadout` / `OwnedSkill`: resolve the launch distance and the proc chance at level change (like `effect`). Peco's range bonus reaches cone and bounce through the `spear` filter already.

### Test API (`src/debug/testApi/`)

- `state().cones: { fired, hits, looksVisible } | null`, `state().bounces: { thrown, hits, active } | null`, `state().procs: { rolls, blocks, flashesVisible } | null`, `state().strikes.launchTrailsVisible: number`, `state().aim: { x, y } | null`.

### Order of work

1. Types, data, rng stream, validation, passive (unit tests).
2. Rules: cone, bounce, launch, proc.
3. Player aim and `blockHit`; `CombatSystem` counter hook; `CounterProcs`.
4. `ConeSweeper` + looks; `BoomerangThrower` + looks; `StrikeLaunch` + trails.
5. Test API fields; pin seeded Knight e2e cards with `setUpgradePool`; retune the owned-Bash offer rate test to the 15-entry pool (computed value, same tolerance).
6. `npm run verify`.

### Answers to test-author questions

- The boomerang stops exactly at range on the call that returns `'turned'` (the rest of that step is dropped).
- `bounces.thrown` counts spears, not casts.
- Even spear counts straddle the target (2 spears: ±10°).
- New entries are appended: skills after `spearStab` in the order bowlingBash, brandishSpear, spearBoomerang, counterAttack; `twoHandQuicken` last among passives (in `UPGRADES`, `skillPool`, `classPassives`, `PASSIVE_IDS`).
- Path merge helper: `mergePathHits(paths, pathLengths, pathCount, targetIndices, stamps, castId, out): number` in `launch.ts` (test-author's signature).
- Pool name `boomerangs` in `state().pools`.

Seeded runs: Wizard runs unchanged (no new draws: `procs` is its own stream, the new kinds come last in `KIND_ORDER`, new pools register after the existing ones). Knight card draws change (pool 15).

## Report
**Status:** DONE · **Date:** 2026-12-02

| AC | Test | Result |
|---|---|---|
| AC-1 | `tests/unit/skills/bowlingBash.test.ts`, `tests/e2e/bowlingBash.spec.ts` "AC-1: ..." | pass |
| AC-2 | `tests/unit/skills/cone.test.ts`, `tests/e2e/cone.spec.ts` "AC-2: ..." | pass |
| AC-3 | `tests/unit/skills/bounce.test.ts`, `tests/e2e/bounce.spec.ts` "AC-3: ..." | pass |
| AC-4 | `tests/unit/skills/counterAttack.test.ts`, `tests/e2e/counter.spec.ts` "AC-4: ..." | pass |
| AC-5 | `tests/unit/data/knightPool19c.test.ts`, `tests/e2e/twoHandQuicken.spec.ts` "AC-5: ..." | pass |
| AC-6 | e2e look counters (launch trails, cone looks, counter flashes); QA screenshots at 960×540 | pass; enlarged looks after QA not re-checked by eye |

**Done vs plan:** as planned, plus: Bowling Bash's launched target passes through other enemies while pushed (`Enemy.passesThrough`, enemy collider process callback; other knockbacks unchanged); proc skills get a 1 ms internal cooldown gate (`createCooldown` rejects 0, `stats.cooldownMs` stays 0); new pools register via `SkillSystem.registerPools()`; Spear Boomerang colour 0xb8c4d0 (distinct-colour data test); cone fan texture drawn once per angle (`art/coneFanTexture.ts`).
**Problems:** critic: 2 blockers (proc effect upgrades failed validation; count 0 throws) and 3 majors (L5 launch overwritten by a path push, O(n) boomerang hit list, one big boomerang step), all fixed in the plan. Verify after first implementation: 3 stale tests (area rule, 6th passive modifier, a lint error) updated by test-author per the spec; cone e2e walker moved 140 → 160 px (a rooted walker blocked the push; AC-2 text updated); Bowling Bash targets stopped by bystanders, fixed by the pass-through. Review (high): 5 nits (wide cone look, swing not tinted, cone hit count at run end, stale cooldown doc, launch validation), all fixed. QA: 0 BLOCKER/MAJOR, 3 MINOR looks, enlarged.
**Open:** enlarged looks (Bowling Bash bowling read, Counter ring, boomerang size) not checked by eye (roadmap Ideas). Seeded Wizard runs not diffed against a baseline (existing seeded e2e green). Bench and soak not run (phase close, 19e). Hot-reload console errors QA saw in an old log not reproduced.
