# Slice 19d: spear and passive evolutions (Clashing Spiral, Hundred Spears, Phantom Thrust, Spear Dynamo, Aura Blade, Enchant Blade, Dragon Training)

## Goal

Add seven Knight evolutions from [classes/knight.md](../classes/knight.md): three **skill evolutions** of the spear skills (Clashing Spiral, Hundred Spears, Phantom Thrust) and four **passive evolutions** that change skill stats (Spear Dynamo, Aura Blade, Enchant Blade, Dragon Training). Passive evolutions get stat modifiers (today they can only carry rest regen). Split: [19-knight-evolution-engine.md](19-knight-evolution-engine.md); unions and the rest go to 19e.

## Skill looks (owner to check)

| Evolution | RO look and behaviour | Our variation |
|---|---|---|
| Clashing Spiral (Pierce + Spear Mastery) | Lord Knight: a spinning spear drill, 5 hits on one target, small splash. | `strike`: 5 hits on the **toughest** enemy within 150 px (boss first, else highest current HP); the 5th hit also bursts 60 px around the target. Look: a spinning drill streak (Pierce's jab streak, gold, spinning 2 turns over 150 ms) and a ring burst at the target. Each hit its own number, stacked. |
| Hundred Spears (Spear Boomerang + Spear Mastery) | Rune Knight: a rapid flurry of spear stabs on one target; each can throw a free Spear Boomerang. | `strike`: 10 stabs on the boss or the nearest enemy within 200 px, every enemy within 50 px of it takes one splash hit; each stab has a 10 % chance to throw a free spear (Spear Boomerang at Lv 5) at the target. Look: 3 jab streaks flashing in a quick fan over 150 ms and Pierce's flash. |
| Phantom Thrust (Spear Stab + Peco Peco Ride) | Rune Knight: a thrust that pulls the enemies on the line toward the knight. | `line`: as Spear Stab L5 (2 thrusts), longer and wider, but every hit enemy is **pulled** along the line to 30 px from the player. Look: a pale-violet thrust streak that shoots out over 100 ms, then shrinks back toward the player over 150 ms. |
| Spear Dynamo, Aura Blade, Enchant Blade, Dragon Training | Self buffs / mount. | Passives: no look beyond the gold evolution card (as Tension Relax). |

## Today vs this slice

| Item | Today | This slice |
|---|---|---|
| Knight recipes | Tension Relax, Sonic Wave | + 7: Pierce+Spear Mastery, Spear Boomerang+Spear Mastery, Spear Stab+Peco Peco Ride, Two-Hand Quicken+Spear Mastery, Sword Mastery+Two-Hand Quicken, Spear Mastery+Sword Mastery, Peco Peco Ride+Spear Mastery (data order as in knight.md) |
| Passive evolution effects | rest regen only | rest regen and/or skill stat modifiers and move speed |
| Target rules | nearest; boss or nearest | + toughest (boss first, else highest current HP) |
| Strike | 1 hit, or hits by size | + fixed hit count, a last-hit burst, a splash hit, a free spear chance |
| Line push | away along the thrust | + pull to the player's feet |

## Numbers (first guesses, go to design-numbers.md §20)

| Evolution | Values |
|---|---|
| Clashing Spiral (strike, physical / neutral / `spear`) | 5 hits × 18 dmg, 1000 ms, reach 150 px, toughest target; after the hits: every other enemy within 60 px of the target takes 30 (5/3 of one hit's final damage, so flat adds are scaled too) and is pushed 30 px away from the target |
| Hundred Spears (strike, `spear`) | 10 stabs × 7 dmg, 1600 ms, reach 200 px, boss or nearest; one splash hit of 35 (5 × one stab's final damage) on each other enemy within 50 px of the target, no push; 10 % per stab: a free spear with Spear Boomerang's Lv 5 stats (with current modifiers), aimed at the target, up to 8 spears in flight in all |
| Phantom Thrust (line, `spear`) | 30 dmg, 1200 ms, 260 × 40 px, 2 thrusts (nearest, second-nearest); each hit enemy pulled along its thrust to 30 px from the player (bosses by their knockback scale; an enemy already within 30 px stays) |
| Spear Dynamo (base Two-Hand Quicken) | keeps −25 % `melee` cooldowns; adds +15 % damage and −10 % cooldown to every skill |
| Aura Blade (base Sword Mastery) | keeps +40 % `melee` damage; adds +25 % `melee` damage and +5 flat damage per `melee` hit (added before bonuses) |
| Enchant Blade (base Spear Mastery) | keeps +40 % `spear` damage; adds +15 % damage and +4 flat damage to `spear` and `melee` skills |
| Dragon Training (base Peco Peco Ride) | keeps +25 % move speed and +30 % `spear` range; adds +20 % move speed, +20 % `spear` range, +15 % `spear` damage |

Spear Mastery / Peco Peco Ride keep working on the three spear evolutions (they are `spear`), and range bonuses scale Clashing Spiral's and Hundred Spears' reach and Phantom Thrust's length.

## Acceptance criteria

Common e2e setup: `?test=1&seed=1&class=knight`, `ready`, `setSpawning(false)`, `setPickup(false)`, `setInvincible(true)`; base and partner reach Lv 5 through `setSkills` / `setUpgradePool` + `grantXp` + `pickUpgrade`, as in the 19b/19c evolution specs.

- **AC-1: Recipes and offers.** The Knight has 9 recipes (the 7 above after the 2 existing, in knight.md order); data validation passes (pair rules, no pair twice, skill evolutions keep their base's tags). For each of the 7, with base and partner at Lv 5 the next level-up shows the 4th card with the evolution's name and "Base + Partner" line; picking it (`pickUpgrade(3)`) puts it in `state().evolutions` and retires the base (a skill evolution takes the base's slot in `state().skills`; a passive base's level reads 0 and it is never offered again). The partner stays at Lv 5. An evolved Spear Mastery or Sword Mastery still counts as the partner of its other recipes (e.g. Enchant Blade owned + Pierce Lv 5 → Clashing Spiral is offered).
- **AC-2: Clashing Spiral.** Damage below includes the partner Spear Mastery L5 (+40 %): hits 18 × 1.4 = 25.2, burst 25.2 × 5/3 = 42 (`toBeCloseTo`). Given, all rooted and spawned with set HP: a walker (200 HP) at 60 px and a brute (1000 HP) at 140 px: one cast hits the brute 5 times for 25.2 (HP 1000 → 874) and not the walker (toughest wins over nearest). With the boss within 150 px it is the target whatever the others' HP. After the hits, every other enemy whose edge is within 60 px of the target's cast-time position (a 200 HP walker 40 px from the brute) takes 42 and is pushed 30 px away from that point; a walker 90 px from the brute is untouched. The burst fires even if the target died on an earlier hit (unit / plan). Nothing within 150 px: no cast, cooldown stays ready (as other strikes).
- **AC-3: Hundred Spears.** With the partner Spear Mastery L5: stabs 7 × 1.4 = 9.8, splash 9.8 × 5 = 49. Given a rooted enemy at 150 px spawned with 100000 HP: one cast lands 10 hits of 9.8 on it (HP −98); a rooted 200 HP walker whose edge is 40 px from the target takes one hit of 49 and keeps its position (no push, no stall: unrooted, it keeps chasing after the cast); one 70 px away takes none. With the boss within 200 px it is the target. Each stab that lands rolls the `procs` stream once, before the free-spear pool check; no roll once the run has ended; a stab dropped after a kill doesn't roll. A roll under 0.10 throws one free spear from the player toward the target's cast-time position with Spear Boomerang L5 stats and current modifiers (33.6 dmg, 360 px, 500 px/s), skipped if all 8 spears are in the air. `state().strikes.freeThrows` counts them; with seed 1 over 20 casts at least one flies and hits (`state().bounces.hits` > 0). Spawns and card draws are unchanged (the rolls use `procs`; Counter Attack shares that stream, so its rolls shift once Hundred Spears is owned).
- **AC-4: Phantom Thrust.** With the partner Peco Peco Ride L5 (+30 % spear range): length 260 × 1.3 = 338 px, width 40, 30 dmg, 2 thrusts (thrust k aims at the k-th nearest enemy in range, any direction). A push moves rooted enemies too, so every enemy here is rooted (positions don't drift before the cast). Given walker A at 220 px to the right and walker B at 260 px straight up (one per thrust), plus walker C beyond 338 px to the left: one cast hits A and B for 30 and pulls each along its own thrust: after the push (≥ 150 ms) each is within 45 px of the player and its sideways offset from its thrust line is unchanged within 5 px; C is untouched. Given an extra walker D 15 px off A's line at 300 px (third nearest, inside the line width): it is hit and pulled parallel to the thrust (its sideways offset stays within 5 px, it ends nearer than 120 px), not toward the player. A boss on the line moves by its knockback scale. An enemy at 20 px is hit but not pushed outward. Run under both separation modes; QA watches crowd stacking and jitter at the player's feet in a real run.
- **AC-5: Passive evolutions.** After picking each, `state()` skill stats and move speed follow the Numbers table through today's pipeline (flat adds, then bonuses summed). With only the recipe's two entries at Lv 5 plus Bash L1 (20 dmg, 1000 ms) and Spear Stab L1 (15 dmg, 200 px); Knight speed 150 px/s:
  - Spear Dynamo (Spear Mastery L5 partner): Bash 23 dmg, 650 ms (1000 × (1 − 0.25 − 0.10)); Spear Stab 23.25 dmg (15 × 1.55), 1500 × 0.90 = 1350 ms.
  - Aura Blade (Two-Hand Quicken L5 partner): Bash (20 + 5) × 1.65 = 41.25 dmg, 750 ms; Spear Stab unchanged (15).
  - Enchant Blade (Sword Mastery L5 partner): Bash (20 + 4) × 1.55 = 37.2; Spear Stab (15 + 4) × 1.55 = 29.45.
  - Dragon Training (Spear Mastery L5 partner): speed 150 × 1.45 = 217.5 px/s; Spear Stab 300 px long, 15 × 1.55 = 23.25 dmg.
  The cooldown cap still applies.
- **AC-6: Looks and determinism.** Each skill evolution shows its look on cast (manual / QA: drill spin and burst, stab fan, violet thrust shrinking back); the three new looks come from pools created at scene start (no per-cast allocation). A seeded Knight run that never reaches these evolutions plays exactly as before (same spawns, cards and rolls).

## Test plan

| AC | Unit | E2E | Other |
|---|---|---|---|
| AC-1 | `tests/unit/data/evolutions.test.ts` (9 recipes, order, types, validation); ready rule with evolved Spear Mastery partner | `tests/e2e/knightEvolutions.spec.ts`: one case per evolution (4th card, pick, base retired, partner kept) | |
| AC-2 | `targeting` toughest rule (boss first, highest HP, tie → nearest/lowest index, range edge); strike fixed hits + last-hit burst collection | `knightEvolutions.spec.ts` Clashing Spiral case | |
| AC-3 | free-spear roll rule (draw < 0.1); splash collection excludes target | Hundred Spears case | |
| AC-4 | pull distance rule (along-line distance − 30, never negative) | Phantom Thrust case | |
| AC-5 | `passiveSkillModifiers` / move speed with each evolution | one e2e reading `state()` stats after Spear Dynamo | |
| AC-6 | | existing seeded Knight specs unchanged | manual / QA: the three looks; Hundred Spears' 10 stacked numbers (100 px column) and 10 hit SFX per cast; damage-number pool headroom |

## Out of scope

- Unions (Frenzy), Ignition Break, Dragon Breath, Wind Cutter, Storm Blast, Death Bound, reroll, banish, "every entry can evolve" check, bench/soak/phase close: 19e.
- INT or a magic damage stat (Enchant Blade's magic hit becomes a flat add); boss damage cuts (Aura Blade's "ignores damage cuts" becomes a flat add until bosses get cuts; noted for the boss phase).
- Dragon art or a mount sprite for Dragon Training.
- Staggering multi-hits over time: all hits of one cast land at once (as Pierce), numbers stacked.

## Open questions (proposals)

1. **Passive evolutions keep their base's Lv 5 effect** and add their own (Numbers table). Otherwise three of the four would be weaker than the base they replace (e.g. Aura Blade +25 % melee replacing Sword Mastery's +40 %). Tension Relax stays as it is (its +3 HP/s already beats Increase HP Recovery's 2.5). knight.md's lines get "keeps the base's effect" added. *Proposal: yes.*
2. **Aura Blade's and Enchant Blade's extra hits become flat damage adds** on the skills' own hits (+5, +4), not separate damage numbers: no INT or damage cuts exist, and a second number per hit would double the number spam. *Proposal: yes.*
3. **Hundred Spears' splash** takes one combined hit (35 = half the 10 stabs) instead of 10 stabs per splashed enemy (number spam and a very strong AoE). *Proposal: yes.*
4. **Clashing Spiral "toughest" = highest current HP** (boss first), ties to the nearest. *Proposal: yes.*

All four approved by the owner (2026-12-02).

## Implementation plan

Read first: `docs/code-rules.md`; `docs/code-overview.md` sections for `skills/` and `progression/`; the 19b/19c specs' plan sections for the patterns (skill evolution via `loadout.replaceSkill`, pools registered last, the `procs` stream).

### 1. Passive evolutions with stat effects (`data/evolutions.ts`, `progression/`)

- `PassiveEvolutionDef` gains (all required; Tension Relax fills the neutral values):
  - `restRegen: RestRegen | null` (was required non-null);
  - `keptBaseLevel: number`: the base passive's level whose effect the evolution keeps (5 for the four new ones, 0 for Tension Relax);
  - `skillModifiers: readonly StatModifier[]` (type from `skills/rules/skillStats`);
  - `moveSpeedBonus: number` (fraction, added to the move speed multiplier sum).
- `EvolutionId` adds `clashingSpiral | hundredSpears | phantomThrust | spearDynamo | auraBlade | enchantBlade | dragonTraining`. Passive entries:
  - spearDynamo: `{damage, {}, add 0, bonus 0.15}`, `{cooldownMs, {}, 0, -0.10}`; kept 5.
  - auraBlade: `{damage, {family: melee}, 5, 0.25}`; kept 5.
  - enchantBlade: `{damage, {family: spear}, 4, 0.15}`, `{damage, {family: melee}, 4, 0.15}`; kept 5. No skill has both families: a data test named "no skill has both spear and melee (Enchant Blade would double-count)" asserts it; `SkillFilter` can't express OR. Noted for the 19e spec (unions).
  - dragonTraining: `{range, {family: spear}, 0, 0.20}`, `{damage, {family: spear}, 0, 0.15}`, moveSpeedBonus 0.20; kept 5.
  - Skill entries point at the new `SkillDef`s (section 2). Card `effect` texts no longer than the existing ones (e.g. "5 drill hits on the toughest, 60 px burst").
- `EvolutionTracker`: `restRegen()` returns the first owned passive evolution whose `restRegen` is non-null; new `passiveEffects()` returning `{ keptLevels: Partial<Record<PassiveId, number>>; skillModifiers: StatModifier[]; moveSpeedBonus: number }` from the owned passive evolutions (their base is `OwnedEvolution.originals[0]`). Allocates; pick time only.
- `PassiveSystem.apply()`: effective levels = current levels with each kept base level put back (`withKeptLevels`, max of the two); `statModifiers(effective, …)`; move speed multiplier + `moveSpeedBonus`; `loadout.setModifiers([...passiveSkillModifiers(m), ...effects.skillModifiers])`. `levels()` / `state().passives` keep the real level (0 for the retired base).
- `data/characters.ts` Knight `evolutions`: append the 7 recipes in knight.md table order: pierce+spearMastery→clashingSpiral, spearBoomerang+spearMastery→hundredSpears, spearStab+pecoPecoRide→phantomThrust, twoHandQuicken+spearMastery→spearDynamo, swordMastery+twoHandQuicken→auraBlade, spearMastery+swordMastery→enchantBlade, pecoPecoRide+spearMastery→dragonTraining (all `union: false`). The existing validation (pair rules, no pair twice, skill evolution keeps its base's tags) must pass.

### 2. New skills (`data/skills.ts`, `skills/rules/skillTypes.ts`)

New `SkillDef` fields, required on every entry (existing entries get the neutral value):
- `targetRule: 'nearest' | 'bossFirst' | 'toughest'`: read by strikes only (documented as such); validation rejects a non-`nearest` value on any other kind, so non-strikes all say `nearest` (Fire Bolt's boss-first stays hard-coded in the projectile launcher, out of scope).
- `finisher: SkillFinisher | null` (strikes only): `{ radiusPx, damageScale, pushPx }`. After the target's hits, every other enemy whose edge is within `radiusPx` of the target's cast-time position (the `collectSplash` rule) takes `stats.damage × damageScale` and is pushed `pushPx` away from that point (knockback status, bosses scaled). Collected before any damage into the finisher's own enemy-pool-sized buffer (not `StrikeHitter.splashBuffer`); fires even if the target died earlier. Knockback is applied only when `pushPx > 0` (a 0 px knockback would stall the enemy for 150 ms and cancel a running push).
- `freeThrow: SkillFreeThrow | null` (strikes only): `{ skill: SkillId; level: number; chancePercent: number }`. Each landed hit on the target rolls `procs` once (drawn before the pool check; none once `isRunEnded()`); success throws one spear of `skill` (must be kind `bounce`) at `level` with current modifiers, from the player toward the target's position recorded at plan time (the sprite may be released by a kill).
- `pullToPx: number | null` (lines only): each hit enemy is pulled along its thrust so it ends `pullToPx` from the player (never pushed outward); `knockbackPx` must be 0 when set.
- `look` gains `'drill' | 'flurry' | 'phantom'`.

Entries (in no class pool, no upgrades, tags copied from the base):
- `clashingSpiral`: strike, 18 dmg, 1000 ms, count 1, range 150, area 0, `hitsBySize` 5/5/5, `targetRule: 'toughest'`, finisher `{60, 30/18, 30}`, look `drill`, gold.
- `hundredSpears`: strike, 7 dmg, 1600 ms, count 1, range 200, area 0, `hitsBySize` 10/10/10, `targetRule: 'bossFirst'`, finisher `{50, 5, 0}`, freeThrow `{spearBoomerang, 5, 10}`, look `flurry`.
- `phantomThrust`: line, 30 dmg, 1200 ms, count 2, range 260, area (width) 40, knockbackPx 0, `pullToPx: 30`, look `phantom`, pale violet.
- `skillValidation.ts`: the rules above (each field only on its kind; radius > 0, scale > 0, push ≥ 0; freeThrow skill exists and is `bounce`, level in 1..(its `upgrades.length` + 1), chance in (0, 100]; pull ≥ 0 with knockback 0). Each rule gets a bad-data unit test.

### 3. Rules (pure, unit-tested)

- `skills/rules/targeting.ts`: `findToughestInRange(originX, originY, candidates: readonly ToughCandidate[], range, priorityIndex): number`: the priority (boss) if active and in range; else the active candidate in range (inclusive) with the highest `hp`, ties → nearer, then lower index; −1 if none. No allocation. `ToughCandidate extends TargetCandidate { readonly hp: number }` (`Enemy` satisfies it).
- `skills/rules/strike.ts`: `rollsFreeThrow(chancePercent, roll01): boolean` (roll01 < chance / 100). The finisher reuses `collectSplash(targetIndex, …)` (positions read before damage).
- `skills/rules/line.ts`: `pullDistance(alongPx, pullToPx): number` = max(0, alongPx − pullToPx).
- `progression/rules/passives.ts`: `withKeptLevels(levels: PassiveLevels, kept: Partial<Record<PassiveId, number>>): PassiveLevels` (per id max(level, kept); allocates).

### 4. Phaser side

- `StrikeHitter.tryStrike`: target by `targetRule` (`findNearestInRange` / `findPriorityOrNearestInRange` with `enemies.bossIndex` / `findToughestInRange` with `bossIndex`). Finisher and free throws in a new `skills/kinds/strike/StrikeFinisher.ts` (StrikeHitter is at 265 lines): `plan(skill, targetIndex)` before damage (records the target's x/y and the burst list), `afterHit(skill, target)` per landed hit (free-throw roll), `execute(skill)` after the hits. Free throws go through a `FreeThrower` interface implemented by `BoomerangThrower.throwFree(def, stats, targetX, targetY): boolean` (one spear from the player, false when the pool is full; counts in `thrownCount`). `SkillSystem` keeps today's construction order (StrikeHitter registers `strikeFlashes` before the thrower exists): it hands the strike module a lazy forwarder to the thrower, as `onCast` is forwarded today. `state().strikes.freeThrows` counts successful throws.
- `SkillLoadout`: `OwnedSkill.freeThrowStats: SkillStats | null`, computed where stats are (re)built as `finalStats(SKILLS[freeThrow.skill], freeThrow.level, modifiers)`: pick/modifier time, never per frame. If the file grows past ~420 lines, move `finalStats` / `checkPoolLimits` to `skills/loadoutStats.ts`.
- `LineThruster`: with `pullToPx !== null`, after an enemy's damage: along = projection of (enemy − player) on the unit thrust; strength = `pullDistance(along, pullToPx)`; skip when 0; source = enemy + unit thrust (so the knockback points back toward the player). Generalise `pushAlongThrust` with a direction sign.
- `fillAim` sets `aim.spear` from the family, so a `drill` / `flurry` look replaces the plain spear jab look (not both). Pool sizes: flurry 3 streak images per strike slot (18), drill 1 spinning streak + 1 burst image per strike slot (12); a phantom look reuses the line look images with a tint and a retract phase.
- Looks (pooled, created in constructors, registered after every other pool so seeded runs are unchanged; constants in `data/skillLooks.ts`):
  - `drill` (StrikeLooks): Pierce's jab streak tinted gold, spinning 720° over 150 ms on the target line, plus the strike flash scaled to the finisher radius as the burst.
  - `flurry` (StrikeLooks): 3 jab streaks at −15°, 0°, +15°, shown 50 ms apart, each fading by 150 ms, plus Pierce's flash.
  - `phantom` (LineLooks): the thrust streak tinted pale violet (0xc8a8ff), grows over 100 ms, then shrinks back toward the player over 150 ms.

### 5. Order of work

1. Types, data and validation (old entries get neutral values; `verify:fast` green, no behaviour change).
2. Rules: toughest target, free-throw roll, pull distance, kept levels.
3. Passive evolution effects (tracker, PassiveSystem).
4. Strike target rules, `StrikeFinisher`, free throws through the thrower, loadout `freeThrowStats`.
5. Line pull.
6. Looks, pools, `state()` fields.
The coordinator writes design-numbers §20 and the other docs.

### Interfaces for test-author

- `findToughestInRange(originX, originY, candidates, range, priorityIndex): number` (targeting.ts).
- `rollsFreeThrow(chancePercent, roll01): boolean` (strike.ts).
- `pullDistance(alongPx, pullToPx): number` (line.ts).
- `withKeptLevels(levels, kept): PassiveLevels` (progression/rules/passives.ts).
- `EVOLUTIONS[id]` passive fields `keptBaseLevel`, `skillModifiers`, `moveSpeedBonus`, `restRegen | null`; `SkillDef` fields `targetRule`, `finisher`, `freeThrow`, `pullToPx`.
- Damage assertions with `toBeCloseTo` (float products). Spawn enemies with set HP (`spawn` hp option).
- `state().strikes.freeThrows: number`. Existing: `state().skills`, `state().evolutions`, `state().passives`, `state().player.speed`, `state().bounces`, `state().lines`.

## Report
**Status:** DONE · **Date:** 2026-12-02

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/data/evolutions19d.test.ts, tests/unit/progression/passiveEvolutions19d.test.ts, tests/e2e/knightEvolutions.spec.ts "AC-1: …" | pass |
| AC-2 | spearEvolutionRules.test.ts (toughest), knightEvolutions.spec.ts "AC-2: …" | pass |
| AC-3 | spearEvolutionRules.test.ts (free-throw roll), knightEvolutions.spec.ts "AC-3: …" | pass |
| AC-4 | spearEvolutionRules.test.ts (pull), knightEvolutions.spec.ts "AC-4: …" (both separation modes) | pass |
| AC-5 | passiveEvolutions19d.test.ts pipeline values, knightEvolutions.spec.ts "AC-5: …" | pass |
| AC-6 | pools unchanged e2e; looks manual / QA | pass (QA single frames) |

**Done vs plan:** drill burst reuses the slot's impact flash (no separate burst pool); free thrower bundled into `StrikeHooks`; free-spear stats get modifiers but no timed bonus; new pools register before the cast circle and call-out (coordinator fix; slice 18 test).
**Problems:** critic: 12 findings, all folded in (AC-2–4 setups, 0 px push stall, roll order, construction order). After implementation, 8 test failures were stale or flawed tests; owner approved the fixes (AC-1 partner rule, 19b/19c recipe-list tests, Sonic Wave "no card" → "not Sonic Wave", Phantom Thrust parallel check mid-pull). verify: one pool-order failure, fixed; final `npm run verify` green (1384 unit, 764 e2e).
**Open:** QA MINOR: damage-number pool reached 48 of 60 (roadmap Ideas). Review (high): 5 nits: launch-strike validation, card texts (≤ 41 chars) and pool-order comments fixed; the loosened Sonic Wave assertion was owner-approved; free spears skip the timed bonus (kept, documented in design-numbers §20). Not verified: look timings beyond single frames, 5 of 7 evolution cards at full size. bench and soak are for 19e.
