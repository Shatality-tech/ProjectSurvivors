# Slice 19: Knight, evolution engine, Tension Relax, dev start level

## Goal

Start phase 19. The menu's Swordman becomes the **Knight**. Build the **evolution engine** from [classes/README.md](../classes/README.md) §10 (per-class recipes, the ready rule, the highlighted 4th level-up card) and prove it end to end with the one Knight recipe whose two entries already exist: **Increase HP Recovery + Sword Mastery → Tension Relax** (passive + passive → passive). Add a dev-only **start level** so evolutions can be reached by hand in a 5-minute run.

## Phase 19 split (proposal)

| Slice | Content |
|---|---|
| **19 (this)** | Knight rename, recipe data + validation, ready rule, 4th card, passive evolution (Tension Relax), `?level=N` |
| 19b | kind `line` (Spear Stab), Pierce (multi-hit strike), Spear Mastery, Peco Peco Ride; **Sonic Wave** (Bash + Sword Mastery): the first skill evolution, replaces the base in its loadout slot; restore the data check that a skill evolution keeps its base's tags (dropped with `SkillDef.evolution` in slice 19) |
| 19c | Bowling Bash, Brandish Spear (cone), Spear Boomerang (bounce), Two-Hand Quicken, Counter Attack (proc) |
| 19d | Spear and passive evolutions: Clashing Spiral, Hundred Spears, Phantom Thrust, Spear Dynamo, Aura Blade, Enchant Blade, Dragon Training |
| 19e | Frenzy (first union: frees a slot), Ignition Break, Dragon Breath, Wind Cutter, Storm Blast, Death Bound; reroll and banish (roadmap phase 19); "every entry can evolve" validation switched on for the Knight; bench, soak, phase close |

## Today vs this slice

| Item | Today | This slice |
|---|---|---|
| Menu card | "Swordman", id `swordman`, `&class=swordman` | "Knight", id `knight`, `&class=knight`; same stats, art, starting skill (Bash) and pool |
| Recipes | `SkillDef.evolution` (one per skill, unused) | per-class `evolutions` list on `CharacterDef`; `SkillDef.evolution` removed (a base can have two recipes, passives can be bases, Knight and Crusader differ) |
| Level-up | 3 cards | 3 cards, plus a highlighted 4th evolution card when a recipe is ready |
| Increase HP Recovery L5 + Sword Mastery L5 | nothing | Tension Relax offered; picking it replaces Increase HP Recovery |
| Start level | always 1 | `?test=1&level=N` (or dev server) starts at level N with N−1 picks queued |

## Acceptance criteria

Common e2e setup: `?test=1&seed=1&class=knight`, `ready`, `setSpawning(false)`, `setPickup(false)`, `setInvincible(true)` unless an AC says mortal. Entries reach Lv 5 through `setUpgradePool` + `grantXp` + `pickUpgrade`.

- **AC-1: Knight.** The first menu card reads "Knight"; picking it starts a run with `state().character` = `knight`, 140 max HP, Bash as the starting skill and the same pool as today's Swordman (Bash, Magnum Break, Provoke, Endure, Sword Mastery, Increase HP Recovery, plus the shared passives). `&class=knight` skips the menu into a Knight run; `&class=swordman` is now an unknown class and falls back to the default (Wizard), as any unknown id does. A seeded Knight run plays exactly as the same seeded Swordman run did (same spawns, same card draws).
- **AC-2: Recipe data.** `CharacterDef.evolutions` lists recipes `{ base, partner, evolvesInto, union }`; the Knight has one: `hpRecovery` + `swordMastery` → `tensionRelax`, not a union; the Wizard has none. Data validation fails if: base or partner is not in the class's pool or class passives; base = partner; two recipes of a class use the same pair (either order); the evolution's type breaks the pair rule (passive + passive → passive; skill + passive → skill with the skill as base; skill + skill → skill); a union is not skill + skill; the evolution entry is in any class's offer list (it is never a normal card) or doesn't exist.
- **AC-3: Ready rule.** A recipe is ready when the player owns base and partner at Lv 5, still owns the base un-evolved, and doesn't own the evolution. An evolved entry counts as its original when it is a partner; a union counts as both originals. Several ready recipes: the first in data order is offered. (Unit tests with made-up recipes cover the union and evolved-partner cases, since the Knight data has neither yet.)
- **AC-4: 4th card.** Given Increase HP Recovery and Sword Mastery at Lv 5: the next level-up shows the usual 3 cards plus a 4th, highlighted card "Tension Relax" with its effect and the line "Increase HP Recovery + Sword Mastery"; `state().levelUp.choices` keeps its 3 normal entries and `state().levelUp.evolution` is `'tensionRelax'` (null with no ready recipe). Key **4**, a click or `pickUpgrade(3)` picks it. Picking one of the 3 normal cards keeps the recipe ready: the 4th card shows again at the next level-up. With no ready recipe there are 3 cards and key 4 does nothing. All 4 cards fit side by side inside the 960 × 540 canvas without overlap (`state().levelUp.layout`; with 3 cards the layout is unchanged). The 4th card draws no RNG: given the same seed and levels, the 3 normal cards are the same with or without a ready recipe. Once the last pending level-up is resolved, `state().levelUp` is null and key 4 does nothing.
- **AC-5: Tension Relax.** Picking it removes Increase HP Recovery (gone from `state().passives`, never offered again); Sword Mastery stays at Lv 5 and keeps working; Tension Relax shows in `state().evolutions`, has no level and is never offered again. HP regen becomes 3 HP/s, and 9 HP/s (×3) once 2000 ms of run clock has passed since the player last took damage; any damage that lands restarts the 2000 ms (hits blocked by the hit window or test invincibility don't). A player never hit counts from run start (0 ms), so ×3 holds from 2 s into the run. `state()` reports the current regen per second. (Mortal player, a rooted walker moved on and off the player.)
- **AC-6: Dev start level.** With `?test=1&level=N` (or on the dev server), 2 ≤ N ≤ 30, the run starts at level N with N−1 level-ups queued (the first overlay opens at once, "Level 2"); XP toward the next level starts at 0. A restart in the same page load starts at level N again. The first card set is rolled at run start, so a later `setUpgradePool` only affects the cards rolled after it. A value that is not an integer in that range is ignored (level 1). On the production build without `test=1` the parameter is ignored.

## Test plan

| AC | Unit | E2E | Other |
|---|---|---|---|
| AC-1 | `characters.test.ts`, `characterChoice`, `launchParams` (id `knight`, `swordman` unknown) | `characterSelect.spec.ts` (card text, state); existing Swordman specs move to `class=knight` with no assertion changed | |
| AC-2 | `tests/unit/data/evolutions.test.ts` (Knight recipe) + validation rules with bad data | | |
| AC-3 | `tests/unit/progression/evolutionRules.test.ts` (ready, Lv 4 not ready, evolved partner, union, data order, already evolved) | | |
| AC-4 | card text for the evolution card; `ProgressionSystem` with empty vs Knight recipes, same seed and levels → identical 3 choices; `choose(3)` without an evolution → RangeError; `evolutionChoice` cleared after the last pick; retired entry never offered | `evolution.spec.ts` (4th card, key 4, click, skip keeps it, no recipe = 3 cards, layout, overlay closed → key 4 nothing) | manual: highlight reads clearly |
| AC-5 | regen rule (3 / 9 HP/s, 2000 ms window reset) | `evolution.spec.ts` (passives after pick, regen values, hit resets) | |
| AC-6 | start-level parsing (range, non-integer) | `startLevel.spec.ts` (level 12: overlay open, 11 queued; bad values; production without test=1 ignores it) | manual: dev server `?level=15` |

## Out of scope

- Skill evolutions (slot replacement in the loadout) and unions (slot freeing): 19b (Sonic Wave) and 19e (Frenzy). The ready rule handles them now; applying them comes with the first real one.
- The other Knight skills and evolutions (19b–19e). The "every entry can evolve" check: switched on when the Knight pool is complete (19e).
- Chests and MVP chests (world phases). Evolution looks beyond the card highlight: Tension Relax is a passive, so its visible sign is the card and the faster HP refill.
- Renaming the bench scenario and balance class beyond the id change (`swordman` → `knight` in scripts, as a rename).

## Open questions (resolved, owner approved the spec 2026-12-01 with the proposals)

1. Id renamed to `knight` everywhere (mechanical rename, no assertion changes); no alias for `class=swordman`.
2. Tension Relax: 3 HP/s, ×3 after 2 s without damage (first guess; design-numbers §16).
3. Start level also on the dev server without `test=1` (`import.meta.env.DEV`).

Corrections after approval (found while planning): the Knight card is the first menu card; the canvas is 960 × 540; the evolution card is reported as `state().levelUp.evolution` so `choices` keeps its 3 entries.

## Implementation plan

Order of work: (1) rename → verify unchanged; (2) pure rules + data + validation; (3) regen; (4) progression + passives; (5) level-up UI; (6) start level; (7) test API; (8) design-numbers. No pools, no new RNG stream, no new `update()` allocations.

### 1. Swordman → Knight (rename only, AC-1)
- `data/characters.ts`: `CharacterId = 'wizard' | 'knight'`, entry `knight` (name "Knight"), `CHARACTER_PICKS[0] = { name: 'Knight', character: 'knight' }`.
- `data/player.ts` `SWORDMAN` → `KNIGHT`; `data/art.ts` `SWORDMAN_ART` → `KNIGHT_ART`; `shared/textureKeys.ts` key `player-knight`; `debug/bench.ts`, `benchBuilds.ts`, `benchFormation.ts` scenario `swordman` → `knight`; `scripts/bench.mjs`, `scripts/balance-probe.mjs` (`--class knight`); comments in `app/launchParams.ts` and wherever "Swordman" names the class in src.
- `UPGRADES` order and pool registration order are untouched, so seeded runs don't move.
- Tests: `class=swordman` → `class=knight`, `'swordman'` → `'knight'`; helper file names may follow. No assertion values change except the card name "Swordman" → "Knight".

### 2. Recipes, rules, validation (AC-2, AC-3)
- **New `progression/rules/evolution.ts`** (no Phaser, no data):
  ```ts
  export interface EvolutionRecipe<Entry extends string = string, Evo extends string = string> {
    readonly base: Entry; readonly partner: Entry; readonly evolvesInto: Evo; readonly union: boolean;
  }
  /** An evolution the player owns and the entries it came from (base; plus partner for a union). */
  export interface OwnedEvolution { readonly id: string; readonly originals: readonly string[] }
  /** First recipe in data order that is ready, or null. levels: owned entry levels (0/absent = not owned). */
  export function readyEvolution(recipes, levels: Readonly<Record<string, number>>,
    maxLevelOf: (id: string) => number, owned: readonly OwnedEvolution[]): EvolutionRecipe | null
  /** Entry ids owned evolutions replaced (never offered again). */
  export function retiredEntries(owned: readonly OwnedEvolution[]): ReadonlySet<string>
  ```
  Ready = evolution not owned; base not retired and `levels[base] >= maxLevelOf(base)`; partner satisfied by `levels[partner] >= maxLevelOf(partner)` or by being in some owned evolution's `originals` (an evolved entry counts as its original, a union as both). Allocates: level-up time only.
- **New `progression/rules/evolutionValidation.ts`**: `evolutionDataProblems(classes, evolutions)` with `classes: { id, entries: { id, kind: 'skill' | 'passive' }[], recipes: EvolutionRecipe[] }[]` (entries = pool skills + class passives) and `evolutions: { id, kind }[]`; one message per broken AC-2 rule (unknown entry, base = partner, repeated pair in either order, type rule, union not skill + skill, evolution unknown or listed in some class's entries). Same style as `skillDataProblems`.
- **New `data/evolutions.ts`**: `EvolutionId = 'tensionRelax'`; `EvolutionDef` is a discriminated union: `{ id; name; kind: 'passive'; effect: string (card text); restRegen: RestRegen }` now, and in 19b `{ id; kind: 'skill'; skill: SkillId }` pointing at a `SkillDef` in `data/skills.ts` that is in no class pool (so skill evolutions reuse the skill runtime instead of duplicating it). `EVOLUTIONS.tensionRelax = { name: 'Tension Relax', kind: 'passive', effect: '+3 HP/s, x3 after 2 s unhurt', restRegen: { hpPerSecond: 3, multiplier: 3, afterMs: 2000 } }`.
- `CharacterDef.evolutions: readonly EvolutionRecipe<SkillId | PassiveId, EvolutionId>[]`; Knight `[{ base: 'hpRecovery', partner: 'swordMastery', evolvesInto: 'tensionRelax', union: false }]`; Wizard `[]`.
- **Remove** `SkillDef.evolution`, `SkillEvolution` (skillTypes.ts) and `evolutionProblems` (skillValidation.ts). The unit tests that check those links (`skills.test.ts`, `swordmanKit.test.ts`, `skillValidation.test.ts`) are replaced by the AC-2 validation tests (the rule moved, the check is not dropped).

### 3. Rest regen (AC-5)
- `player/rules/regen.ts`: `RestRegen { hpPerSecond; multiplier; afterMs }` and `regenPerSecond(baseHpPerSecond, rest: RestRegen | null, msSinceDamage)` = `(base + rest.hpPerSecond) × (msSinceDamage >= afterMs ? multiplier : 1)` with a rest, `base` without. The ×3 applies to all regen. Pure, no allocation.
- `Player`: `setRestRegen(rest | null)`; `lastDamagedMs` (0 at construction; set in `tryDamage` when the hit lands); `regenPerSecondAt(nowMs)`; `regenerate(elapsedMs, nowMs)` uses it. `GameScene.update` passes `this.clock.elapsedMs`.

### 4. Progression and passives (AC-3, AC-4, AC-5)
- **New `progression/EvolutionTracker.ts`** (no Phaser): the one source of truth for owned evolutions. Built from the character's recipes; `owned(): readonly OwnedEvolution[]`, `retired(): ReadonlySet<string>`, `ready(levels, maxLevelOf)` (wraps `readyEvolution`), `take(recipe)`, `ownsEvolution(id)`, `restRegen(): RestRegen | null` (from the owned passive evolutions' defs). `PassiveSystem` and `ProgressionSystem` both read it (GameScene creates it before them and passes it in).
- `ProgressionSystem`: `evolutionChoice: EvolutionRecipe | null`, set by `roll()` after `pickUpgrades` from `tracker.ready(...)` over loadout + passive levels (no RNG). Retired entries are removed from the `classEntries` input to `classCatalog` and from the shared list (when nothing is retired the RNG sees the same list as before). In `choose(index)`, the evolution branch comes **before** the existing range check: `index === 3` is valid only when `evolutionChoice !== null` (RangeError otherwise); it calls `tracker.take(recipe)`, then `kind === 'passive'` → `passives.evolve(base)`; `kind === 'skill'` → `throw new Error('Skill evolutions arrive in slice 19b')` (data validation keeps that unreachable). `evolutionChoice` is cleared wherever `choices` is emptied (last pending level-up resolved) and recomputed on every roll. Max level per entry from `findUpgrade(id).maxLevel`.
- `PassiveSystem.evolve(base: PassiveId)`: base level → 0 and re-apply; `apply()` passes `tracker.restRegen()` to `player.setRestRegen`. `statModifiers` unchanged. `state().passives` shows the base at 0; the retired set (not the level) is what keeps it off the cards.
- HUD loadout line: owned evolutions after the passives, by name, no level.

### 5. Level-up overlay (AC-4)
- `data/ui.ts` `LEVEL_UP_CARDS`: add `fourCardWidth: 200`, `fourCardGap: 16` (4×200 + 3×16 = 848 ≤ 960), `evolutionStrokePx: 3`; colour `UI_COLORS.cardSelected` (gold).
- `LevelUpScene`: 4 card slots (rect, number, title, effect) created once; `redraw()` lays out 3 or 4 (x, width, word-wrap width) from `progression.evolutionChoice` and hides slot 4 when null. Slot 4: gold stroke and title, effect plus a second line "Increase HP Recovery + Sword Mastery", number "4". `keydown-FOUR` → `pick(3)` with the same repeat guard and only when slot 4 shows; slot 4 calls `disableInteractive()` when hidden and `setInteractive` when shown. `layout()` adds `cardCount` and `cardCenters: number[]` and reports the width in use. 3-card layout unchanged.
- Card text: `describeEvolutionCard(name, effect, baseName, partnerName)` → `{ title, effect }` in `ui/rules/evolutionCard.ts`.

### 6. Dev start level (AC-6)
- `app/launchParams.ts`: `startLevelFromUrl(search, devBuild): number`: N for `level=N` (integer 2..30) when `test=1` or `devBuild`, else 1 (separate function, like `wantsMenu`). `main.ts` passes `import.meta.env.DEV` and stores it in `LaunchOptions.startLevel`.
- `progression/rules/xpCurve.ts`: `totalXpToReach(level)` (sum of `xpToNext` for levels 1..level−1).
- `GameScene.create`: once the systems exist and `startLevel > 1`, call `this.grantXp(totalXpToReach(N))` at the **end** of `create` (after the HUD exists): it adds the XP (N−1 pending, XP toward next 0), rolls the first cards and calls `pauseRun('levelUp')`; Phaser queues the scene launch, so this is safe in `create` and the overlay is open before the first `step`. Applies to every run of the page load (restart included).

### 7. Test API
- `state().levelUp.evolution: EvolutionId | null`; `state().evolutions: EvolutionId[]`; `state().regenPerSecond` (current, with the rest multiplier); `pickUpgrade(3)` allowed when an evolution is offered (commands.ts range check). Types in `debug/testApi/types.ts`.

### 8. Docs in this slice
- `docs/design-numbers.md` §16 "Knight evolutions (slice 19)": Tension Relax numbers, 4-card layout sizes, start level range.

## Report
**Status:** DONE · **Date:** 2026-12-01

| AC | Test | Result |
|---|---|---|
| AC-1 | `characters.test.ts`, `characterChoice`, `characterPick`, `launchParams` ("class=swordman" → null), `classPool`; `characterSelect.spec.ts`; 28 renamed specs | pass |
| AC-2 | `evolutionValidation.test.ts` (21 tests), `data/evolutions.test.ts` | pass |
| AC-3 | `evolutionRules.test.ts`, `evolutionTracker.test.ts` | pass |
| AC-4 | `progressionSystem.test.ts` (same cards with/without recipes, `choose(3)` RangeError, cleared after last pick, retired never offered), `evolutionCard.test.ts`; `evolution.spec.ts` | pass; highlight look: QA pass at 0.5 scale |
| AC-5 | `regen.test.ts`; `evolution.spec.ts` (3 → 9 HP/s, landed hit resets, blocked hit doesn't) | pass |
| AC-6 | `launchParams.test.ts` "AC-6: production ignores level="; `xpCurve.test.ts`; `startLevel.spec.ts` (10) | pass; dev server `?level=15` checked by QA |

`npm run verify`: 75 unit files / 1062 tests, 598 e2e, all green.

**Done vs plan:** start level stored in `shared/startLevel.ts`, not `LaunchOptions` (its shape is pinned by a unit test). `ClassEvolutionRecipe` type in `data/characters.ts` and generic `readyEvolution` / `OwnedEvolution` (review: no casts). Card slots moved to `ui/LevelUpCards.ts` (review: LevelUpScene was 302 lines).
**Problems:** critic found 7 issues, 6 folded into the plan (stale evolution choice, start-level timing, untestable e2e determinism → unit, regen reset wording, `EvolutionDef` union + single tracker, retired filter), 1 rejected (150 ms click guard). Implementer stopped on one test typing error (`Set<string>`, fixed in the test: type only). Review (high): 7 nits + 1 pre-existing; fixed: skill-evolution pick retiring the base before throwing, casts, LevelUpScene size, regen approximation comment, misleading AC-6 e2e test name, CLAUDE.md `class=swordman`.
**Open:** skill-evolution tag check comes back in 19b (spec split table). Bench `knight` scenario plays as the Wizard (pre-existing, roadmap Ideas). QA MINOR: cards seen only at 0.5 scale (owner: check at full size); debug overlay showed "entities 1019" during a level-30 start (not investigated). Regen is computed per tick at the tick-end rate (accepted). Visible HP refill speed not checked by eye.
