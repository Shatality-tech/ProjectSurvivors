# Slice 16d: MVP reward (MVP banner, MVP chest, card pick) and phase 16 close

Phase 16 ([bosses.md §2](../bosses.md), [classes/README.md §10](../classes/README.md), genre-research P3). Previous: [16c break bar](16c-break-bar.md).

## Goal

A stage boss kill on a non-last stage gives the MVP reward: an "MVP!" banner, then the MVP chest (up to two ready evolutions applied, then a card pick 1 of 3 with that boss's card always offered). Cards are run-wide modifiers from `data/cards.ts` that feed the same modifier pipeline as passives. Close phase 16 (bench, soak).

## Acceptance criteria

- **AC-1 (MVP banner).** Given stage 1 with the Golden Thief Bug alive, when it is killed, then the clear phase banner reads "MVP!" (gold, instead of "Stage clear") for the 2 000 ms clear phase; no gem drops from the boss (as today); the gems on the field are still credited.
- **AC-2 (chest opens after the clear).** Given the GTB was killed, when the 2 000 ms clear phase ends, then the MVP chest opens before the next stage loads: the run pauses, the overlay is titled "MVP chest" with 3 cards, no stat row, no reroll/banish bar. Pending level-ups (from credited gems) are shown first. After the card is picked, the next stage loads with its name banner (as today). The last stage's boss kill wins the run with no chest (as today).
- **AC-3 (card offer).** Given the MVP chest opens, then its 3 cards are the boss's card (always, first position) plus 2 different cards drawn from the remaining unowned cards on a new seeded stream `cards` (index 9); the same seed gives the same offer; an owned card is never offered again; with fewer than 2 others left, fewer cards show (never a duplicate).
- **AC-4 (card effects).** Picking a card applies its effect for the rest of the run, added to the passive bonuses (same pipeline, additive):
  | Card | Effect |
  |---|---|
  | Golden Thief Bug Card | −50 % magic damage taken by the player (today: Fire Wall burn ticks 4 → 2; later boss skills marked `magic`) |
  | Thief Bug Card | +10 % move speed |
  | Tarou Card | −8 % cooldowns (all skills, through the same cap) |
  | Thief Bug Male Card | +10 % damage (all skills) |
- **AC-5 (evolutions in the chest).** Given one or more evolution recipes are ready when the MVP chest opens, then up to two are applied at once, in data order (a recipe whose base was just evolved is skipped), before the card pick; the overlay lists them under the title ("Evolved: Sonic Wave"); a ready recipe left over stays ready for the next level-up's 4th card.
- **AC-6 (state, hooks, close).** `state()` reports `cards.owned` (ids in pick order) and `levelUp.mvp` (true while the MVP pick is open, with the card ids as choices); `pickUpgrade(i)` picks a card on the MVP pick. Bench p95 no worse than 16c (≤ 3.0 ms); soak green.

## Test plan

| AC | Test |
|---|---|
| AC-1 | e2e `mvpReward.spec`: kill the GTB (spawned with low HP), assert banner text "MVP!" and stage clear phase |
| AC-2 | e2e: after 2 000 ms the pick opens (`levelUp.mvp`, 3 choices, no stat row/controls), stage index unchanged until the pick, then stage 2 + name banner; pending level-up first; last-stage kill → won, no chest |
| AC-3 | unit `progression/rules/cardOffer.test.ts` (boss card first, 2 distinct unowned, owned excluded, short pool, determinism); e2e same seed same offer |
| AC-4 | unit `cards.test.ts` (data valid, each card's modifier through the pipeline); e2e: GTB Card halves a burn tick, Thief Bug Card speed ×1.1 in `state()` |
| AC-5 | unit (pick ≤ 2 ready recipes in data order, base taken skipped); e2e `setSkills` with a ready pair → kill boss → evolved before the pick |
| AC-6 | e2e state/hook shape; bench and soak manual (logged in perf.md / report) |
| Manual / QA | the "MVP!" banner look, overlay readability, card text |

## Out of scope

- Card art (RO card illustrations: phase 40), a chest sprite you walk to (the MVP chest opens on its own), cards from later stages (Eddga Card etc. arrive with their bosses), card list on the HUD (pause view only shows them if trivial), reroll/banish on cards, a skip button.

## Open questions

1. **Evolutions in the chest: applied automatically (recommended, as VS chests) or offered as picks?** Auto means a base with two roads (Bowling Bash → Wind Cutter or Storm Blast) takes the first in data order.
2. **Card numbers** (AC-4) are first guesses; the GTB Card is RO-faithful but weak until bosses use magic hits. OK?
3. **Chest timing:** after the 2 s "MVP!" clear phase (recommended, the banner is seen) rather than at the kill.

**Owner answers (2026-12-11):** spec approved with the recommendations: evolutions applied automatically, card numbers as written, the chest opens after the 2 s "MVP!" clear phase.

## Implementation plan

Read first: `docs/code-rules.md`; this spec; `src/progression/ProgressionSystem.ts`, `PassiveSystem.ts`, `EvolutionTracker.ts`; `src/run/StageSystem.ts`, `run/rules/stageFlow.ts`; `src/ui/LevelUpScene.ts`, `ui/StageBanner.ts`; `src/player/Player.ts` (`takeStatusTicks`); `src/debug/testApi/state/buildState.ts` (`levelUp`), `debug/testApi/types.ts`.

**1. Data and rules (pure, unit-tested).**
- `src/data/cards.ts`: `CardId = 'goldenThiefBugCard' | 'thiefBugCard' | 'tarouCard' | 'thiefBugMaleCard'`; `CardDef { id, name, description, effect: CardEffect }` with `CardEffect = { kind: 'magicDamageTaken', factor } | { kind: 'moveSpeed', bonus } | { kind: 'cooldown', reduction } | { kind: 'damage', bonus }`; `CARDS` in this order (GTB, Thief Bug, Tarou, Thief Bug Male) with the AC-4 numbers (0.5, 0.10, 0.08, 0.10); `MVP_CARD_CHOICES = 3`.
- `src/data/stages.ts`: `StageDef.mvpCard: CardId | null` (culvert `goldenThiefBugCard`, placeholder stage 2 `null`: it is the last stage, its kill wins).
- `src/progression/rules/cards.ts`: `CardEffects { moveSpeedBonus, damageBonus, cooldownReduction, magicDamageTakenFactor }`, `NO_CARD_EFFECTS`; `cardEffects(owned: readonly CardDef[]): CardEffects` (bonuses add, taken factors multiply); `cardSkillModifiers(effects): StatModifier[]` (`damage` filter `{}` bonus; `cooldownMs` filter `{}` bonus `0 - reduction`, so the pipeline's cooldown cap applies).
- `src/progression/rules/cardOffer.ts`: `offerCards(allIds, owned: ReadonlySet, bossCard: CardId | null, count, rng): CardId[]`: boss card first if not owned (if owned, it's just excluded), then distinct draws from the rest (unowned, catalog order, uniform: one `rng` call per draw, remove the drawn one), at most `count` total, fewer when the pool runs short, never a duplicate. Allocates (pick time only).
- `src/shared/rng.ts`: new stream `cards: 9`.
- `src/progression/rules/evolution.ts` (or a small new helper there): nothing new unless needed; the "up to two" loop lives in step 2.

**2. Systems.**
- `src/progression/EvolutionApplier.ts` (new; moved, not rewritten): `canApplyEvolution` and `applyEvolution` out of `ProgressionSystem` (it is at 298 lines), used by the level-up 4th card and the MVP chest. Add `applyReady(levels, max): EvolutionId[]`: loop up to `max` times `tracker.ready(levels-of-now, maxLevelOf, canApply)`, apply, recompute levels; returns the evolution ids applied (a taken base is retired, so it is not ready again).
- `src/progression/CardSystem.ts` (new): owns `owned: CardId[]` (pick order); `offer(bossCard)` → `offerCards(..., gameRng('cards'))`; `take(id)` (Error if owned or unknown) → `passives.setCardEffects(cardEffects(ownedDefs))`.
- `PassiveSystem`: `setCardEffects(effects)` stored like `statEffects`; `apply()` adds `stats.speed * effects.moveSpeedBonus` to the speed, `...cardSkillModifiers(effects)` to `setModifiers`, and `player.setMagicDamageTaken(effects.magicDamageTakenFactor)`.
- `Player`: `setMagicDamageTaken(factor)`; `takeStatusTicks` multiplies each burn tick by it (burn = the Fire Wall's fire, our only magic hit on the player today). `bossSkillHit` unchanged (Golden Rush is physical); a `magic` flag on boss skill data waits for the first magic boss skill.
- `ProgressionSystem`: `pendingMvpPicks`, `cardChoices: readonly CardId[]`, `mvpEvolved: readonly EvolutionId[]`, `get isMvpPick` (no level-up, no chest pick, an MVP pick pending). `openMvpChest(bossCard)`: `mvpEvolved = applier.applyReady(levels, 2)`, `pendingMvpPicks++`, roll if no pick is showing. `roll()`: on an MVP pick set `cardChoices = cards.offer(bossCard)` (bossCard stored at open), `choices = []`, `evolutionChoice = null`; otherwise as today. `choose(index)` on an MVP pick: RangeError outside `cardChoices`, `cards.take`, decrement `pendingMvpPicks` (order level-ups → chest picks → MVP picks); clear `cardChoices` / `mvpEvolved` when nothing is pending. `isPickOpen` counts MVP picks. `reroll` / `banish` return false (no draw) on an MVP pick. Careful: `addXp` and `queueChestPick` roll only when nothing is showing: use `!this.isPickOpen()` before the increment rather than `choices.length === 0` (an MVP pick shows no `choices`).
- `stageFlow`: `StageProgress.mvpChestOpened` (reset by `startClear`/`jumpTo`); `advanceTransition(..., withMvpChest: boolean)`: when the clear time is up, `withMvpChest` and not yet opened → set opened, return `'openMvpChest'` and stay in `clear`; the next call (the frame after the pick closes, since a pause stops run frames) returns `'loadNext'` as today. Unit tests in the existing stageFlow test file.
- `StageSystem`: passes `this.def.mvpCard !== null`; on `'openMvpChest'` calls new part `openMvpChest(card)`; clear banner text `'MVP!'` with the MVP style (`StageBanner.show(text, 'mvp')`: gold `#ffd54a`, larger font, same Text object, no new object).
- `GameScene`: builds `CardSystem` and `EvolutionApplier`, the `openMvpChest` part: `progression.openMvpChest(card)` then `pauseRun('levelUp')` (or emit `choices-changed` if already in a level-up, like `dropChest` at line ~414). `canSpendStat` false on an MVP pick (like chest). Keep additions small (GameScene is 725 lines).
- `LevelUpScene`: on `isMvpPick`: heading "MVP chest", a subtitle line "Evolved: A, B" when `mvpEvolved` is not empty (evolution names from `EVOLUTIONS`), the card name and description from `CARDS` on cards 1–3 (fewer cards hidden), no stat row, no controls bar, no 4th card; keys 1–3 / click pick; `levelUp` sound.
- Pause view: one line "Cards: Thief Bug Card, …" only if `PauseScene` has a free text line; otherwise skip (out of scope).

**3. Test API.** `state().cards = { owned: CardId[] }`; `state().levelUp.mvp: boolean`, `levelUp.cards: CardId[]` (the MVP offer, empty otherwise), `levelUp.mvpEvolved: string[]`; `levelUp.choices` stays `[]` on an MVP pick; `state().stageBanner` already reports the text. `pickUpgrade(i)` routes through `GameScene.pick` → `choose` (no change). `state().player` exposes `magicDamageTaken` if needed by the test.

**4. Order.** data + rules + unit tests → `EvolutionApplier` move (verify:fast green, behaviour unchanged) → `CardSystem`, `PassiveSystem`, `Player` → `ProgressionSystem` MVP pick → `stageFlow` + `StageSystem` + banner → `GameScene` wiring → `LevelUpScene` → test API → e2e `mvpReward.spec` → bench (`npm run bench`, log perf.md) and `npm run test:soak` (phase close) → balance bot run (Knight, `str,vit,str,dex`, circle/roam seeds 1–2) for the report.

**Risks.** Existing e2e specs that kill the stage 1 boss and expect stage 2 right after the clear now meet the MVP pick: grep `setStage\|stageBossKills\|Stage clear` in tests/e2e and add a `pickUpgrade(0)` where the spec steps through a clear (this is a behaviour change from the approved spec, not a weakened assertion). The balance bot's pick loop must also pick on an MVP pick (it uses `pickUpgrade`, so it should already).

### Critic amendments (applied, override the plan above where they differ)

1. **Pick kind is stored, not derived.** `ProgressionSystem.showing: 'upgrade' | 'mvp' | null`, set in `roll()`. `isMvpPick` = `showing === 'mvp'`. `choose()` validates and decrements by `showing` (upgrade: level-up first, else chest; mvp: `pendingMvpPicks`). Arrivals while a pick is open (level-up via `grantXp`, chest, MVP) only queue: they never re-roll or change the open pick. Next pick order after a choose: level-ups → chest picks → MVP picks. AC-2's "pending level-ups are shown first" means: level-ups pending when the chest opens are resolved first; anything arriving while the MVP cards show follows them.
2. **Evolutions are applied when the MVP pick is shown** (in `roll()`'s MVP branch: `mvpEvolved = applier.applyReady(levels, 2)`), not at `openMvpChest`, so they never evolve a recipe under an open level-up's 4th card. `applyReady` takes recipes in plain data order (it ignores the skip rotation: pass a fresh "no skip" order or a tracker method `readyInDataOrder`); the skip memory is left untouched.
3. **e2e specs to update** (kill a stage boss and step through the clear): `stages.spec.ts` (~191, 323, 350, 378, 417, 452; `'Stage clear'` → `'MVP!'` assertions), `elite.spec.ts` (~199), `gemXpScale.spec.ts` (~96, 116), `waveEvents.spec.ts`; find more with grep `spawn('boss'`, `stepUntilClear`, `CLEAR_FRAMES`. Add a helper `pickMvpCard(page, index = 0)` in `tests/e2e/helpers` (picks, then steps one frame for the `loadNext`), used by every such spec. These are approved behaviour changes (owner spec), to be listed in the report, not weakened assertions.
4. **Hold is explicit:** `advanceTransition(..., holdClear: boolean)` with `holdClear = withMvpChest && (not yet opened || progression.pendingMvpPicks > 0)`: returns `'openMvpChest'` once, then stays in `clear` while an MVP pick is pending, `'loadNext'` the first frame after. Unit-tested. `jumpTo` / `setStage` drops any pending MVP pick (`progression.dropMvpPicks()`).
5. **Determinism test:** "same seed, same offer" compares two fresh page loads (restarts don't reseed).
6. **UI/test API:** `levelUp.mvp`, `levelUp.cards`, `levelUp.mvpEvolved` next to `chest`; LevelUpScene relayouts on `choices-changed` (stat row, controls bar, 3 vs 4 cards). `canSpendStat` / `spendStat` refuse on `isMvpPick || isChestPick`.
7. **GTB card e2e** applies a real burn via `applyPlayerStatus` after the pick and checks HP lost per tick (4 → 2).

## Report
**Status:** DONE · **Date:** 2026-12-11

| AC | Test | Result |
|---|---|---|
| AC-1 | e2e `mvpReward.spec` AC-1 (banner "MVP!", field gems credited, no boss gem); `stages.spec` banner tests | pass |
| AC-2 | e2e `mvpReward.spec` AC-2 (chest at frame 120, hold, stage 2 after the pick, level-up first, last stage wins, `setStage` drops it, R then 1); unit `stageFlow.test` "AC-2: the MVP chest hold" | pass |
| AC-3 | unit `cardOffer.test`, `cards.test`; e2e same seed / owned excluded / empty offer resolves | pass |
| AC-4 | unit `cards.test` (effects through `skillStats`); e2e GTB burn 4 → 2, speed ×1.1, cooldown ×0.92, damage ×1.1 | pass |
| AC-5 | e2e `mvpReward.spec` AC-5 (Tension Relax, 2 in data order + leftover as 4th card, base-taken skip) | pass |
| AC-6 | e2e state/hook shape; bench p95 ≤ 1.8 ms (perf.md); `test:soak` 4 passed | pass |

**Done vs plan:** as planned with the critic amendments. `ProgressionSystem` keeps its 4-argument constructor and builds `EvolutionApplier` and `CardSystem` itself (existing unit tests construct it); `CardEffect` type lives in `rules/cards.ts` (rules can't import data); `advanceTransition` takes an `MvpHold` options object (review); a chest evolution clears the skip memory via `take` (doc corrected). Pause-view card line not done (optional).
**Problems:** critic: 3 MAJOR (pick kind derived from counts, evolutions applied under an open 4th card, wrong e2e list) fixed in the plan. Test AC-5 "base just evolved" expected 1 evolution, Dragon Training is legitimately the 2nd: expectation corrected. Verify run 1: one `dragonBreath` ERR_CONNECTION_REFUSED (server flake), 9/9 on re-run. Review: balance probe crashed on MVP pick, empty offer locked the game (both fixed with regression tests), stale `cards` after an MVP pick, R swallowed a card key, no sound on a chained MVP pick, 6-parameter `advanceTransition`, missing doc (all fixed). The new R-then-1 test pressed keys before the overlay existed: one frame step added. QA: SHIP, no BLOCKER/MAJOR; "MVP!" banner peeking behind the overlay fixed.
**Open:** MINOR (QA): cards are sparse (text fills the top third; card art phase 40); level-ups arriving while the MVP cards show follow the pick (by design, critic amendment 1). The probe's MVP branch is not exercised: no Knight bot kills the GTB (roam seed 1 inv: GTB 218 left, as 16c). Several MVP chests queued at once keep only the last boss card (one MVP stage today). Bench and soak run once each; the final verify had 1272 e2e passed.
