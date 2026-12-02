# Slice 19g: reroll and banish, Knight heavy-build bench, phase 19 close

## Goal

Give the player some control over the level-up offer (classes/README.md §2 rule 6, genre-research P5): **3 rerolls** and **2 banishes** per run, shown and used on the level-up overlay, drawn from the `upgrades` RNG stream. Then close phase 19: the Knight bench runs as the real Knight with a late-game evolved build, the soak is green, the roadmap item is checked (owner playtest stays open, as phase 11). Split: [19e-union-frenzy-ignition-death-bound.md](19e-union-frenzy-ignition-death-bound.md).

## Rules

| Item | Rule |
|---|---|
| Counts | Each run starts with 3 rerolls and 2 banishes (`data/upgrades.ts` `LEVEL_UP_CONTROLS`). They carry across level-ups and pending level-ups of the run, and reset on restart. No refills this phase (chests and job changes don't exist). |
| Reroll | Redraws the 3 normal cards with the same rules as a level-up roll (class catalog, retired and banished entries out, full kinds out, owned weight 130 vs 100), one `pickUpgrades` call on the `upgrades` stream. The evolution card does not change (it draws no RNG) and is not counted as skipped. The pending level-up count does not change. |
| Banish | The player picks one of the 3 normal cards. Its entry goes into the run's banished set and is never offered again this run. **Only that card is replaced**: one draw (`pickUpgrades`, count 1) over the catalog minus the banished set and the other two shown entries; Heal if nothing is left. The other two cards stay as they were. Heal and the evolution card can't be banished (skipping the evolution card already rotates it). |
| Banishing an owned entry | Allowed (as VS). It keeps its level and keeps working, it just never levels again, so it can't reach Lv 5 and evolve. The player's choice; the card text doesn't warn this phase. |
| Zero left | Reroll / banish with 0 left does nothing: no RNG draw, cards unchanged. |

## Overlay

- Under the cards, one line with two buttons: `[R] Reroll (3)` and `[B] Banish (2)` (counts live). At 0 the button is grey and not interactive.
- **R** or a click on Reroll rerolls.
- **B** or a click on Banish **arms** banish: the heading reads "Banish which card?" and the 3 normal cards get a red border (the evolution card keeps its gold one and can't be banished). Then key 1/2/3 or a click on a normal card banishes it (instead of picking it) and disarms. **B** again or a click on Banish disarms without spending. Key 4 or a click on the evolution card while armed does nothing. A Heal card can't be banished (armed click / key on it does nothing, stays armed).
- Key repeats are ignored and one action per frame, as picks (the replayed-key guard in `LevelUpScene.pick`).

## Acceptance criteria

Common e2e setup: `?test=1&seed=1&class=knight`, `ready`, `setSpawning(false)`, `setPickup(false)`, `setInvincible(true)`, `grantXp` to open a level-up.

- **AC-1: Reroll.** Given an open level-up with `state().levelUp.rerolls` 3, when `__test.rerollUpgrades()` runs, then the 3 choices are the ones a second `pickUpgrades` call on the `upgrades` stream gives (unit: a seeded fake stream shows the reroll calls `pickUpgrades` once with the same catalog/levels/weights; e2e: choices differ from before for seed 1 and `rerolls` is 2), `evolution` and the pending level-up count are unchanged. After 3 rerolls `rerolls` is 0 and a 4th call leaves the choices and the RNG untouched (the next level-up shows the same cards as a run that did not make the 4th call). Counts carry into the next level-up and are 3 / 2 again after a restart.
- **AC-2: Banish.** Given an open level-up whose card 0 is a non-Heal entry X, when `__test.banishUpgrade(0)` runs, then `state().levelUp.banished` contains X, `banishes` is 1, cards 1 and 2 are unchanged, card 0 is a different entry that is neither X nor card 1 or 2 (Heal if none is left: unit with a 3-entry catalog). Over the next 20 level-ups (`grantXp`, `pickUpgrade(0)`) X never appears. Banishing a Heal card, index 3, or with 0 banishes left changes nothing and returns false (no RNG draw); a non-integer or out-of-range index throws RangeError (as `pickUpgrade`) and changes nothing. An owned skill that is banished keeps its level and keeps firing (`state().skills`).
- **AC-3: Keys and overlay.** R rerolls; B arms (`state().levelUp.banishArmed` true, heading "Banish which card?"), then key 2 banishes card 1 (not picked: still the same level-up, pending count unchanged) and disarms; B, B disarms without spending; key 4 while armed with an evolution card on screen does nothing. A held key's repeats do nothing. `state().levelUp.controls` reports both button labels and whether each is enabled ("[R] Reroll (0)" disabled at 0). Red borders, grey buttons and the look of the line: manual / QA.
- **AC-4: Determinism.** A seeded run that never rerolls or banishes draws the same cards as before this slice: the existing seeded e2e and unit tests pass with no assertion changed.
- **AC-5: Knight bench.** `npm run bench`'s `knight` scenario runs as the Knight class (`class=knight` honoured with `bench=1`; Fire Bolt is still added as the hidden bolt source) with a late-game evolved build at max: Clashing Spiral, Sonic Wave, Hundred Spears, Storm Blast, Dragon Breath, Ignition Break, Frenzy (7 skills: the evolved start skill + 6; Bash is replaced by Sonic Wave). Floors per activity (strikes, novas, line casts, cone casts, landing blasts, Frenzy Provoke marks; boomerang throws printed only) checked by the script; p95 ≤ 12 ms in both separations, logged in `docs/perf.md`. The e2e `bench.spec` covers the scenario setup (class is knight, exactly the 7 skills owned).
- **AC-6: Phase close.** `npm run test:soak` green; roadmap phase 19 checked with "owner playtest open" (manual / doc).

## Test plan

| AC | Unit | E2E | Manual |
|---|---|---|---|
| AC-1 | `progression/levelUpControls.test.ts` (counts, zero-left no-op), ProgressionSystem-level reroll with a fake stream if testable without Phaser | `rerollBanish.spec.ts` | – |
| AC-2 | `upgradePicks` / controls: replacement excludes banished + shown, Heal fallback | `rerollBanish.spec.ts` | – |
| AC-3 | – | `rerollBanish.spec.ts` (keys via `page.keyboard`, then `step`) | red borders, grey buttons, layout with 3 and 4 cards (QA) |
| AC-4 | existing suite | existing suite | – |
| AC-5 | – | `bench.spec.ts` (setup only) | `npm run bench` numbers |
| AC-6 | – | soak | roadmap |

## Out of scope

- Refilling rerolls/banishes (chests, phase 39), a "skip" button, auto-pick.
- A warning on banishing an owned entry or a recipe half.
- RO item names / icons for the buttons (see open question 1).
- Owner playtest of the Knight (stays open after the phase is checked).

## Open questions

1. **Button names.** Plain `Reroll` / `Banish`, or RO flavour `Magnifier` / `Holy Water` (classes/README.md §2; Midgard Survivors also uses Holy Water)? Proposal: plain words this slice (clear for a first look), RO names with item icons when phase 40 art arrives.
2. **Banish replaces one card vs redraws all three.** Proposal: replace only the banished card (keeps the two cards the player may want). VS redraws the whole offer.
3. **Banish allowed on owned entries?** Proposal: yes (as VS); otherwise a player stuck with an unwanted owned skill's upgrades has no way out.
4. **Bench build.** Proposal: the 7 evolved skills in AC-5 replace today's Swordman-era build (Bash, Magnum Break, Provoke, Endure L5); the scenario keeps its name `knight`, so perf.md rows from slice 18 aren't comparable with the new ones (noted in the row).

**Approved 2026-12-02 (owner):** plain names Reroll / Banish; banish replaces only that card; owned entries can be banished; the bench build is the 7 evolved skills.

## Implementation plan

### Data
- `data/upgrades.ts`: `LEVEL_UP_CONTROLS = { rerolls: 3, banishes: 2 } as const` (doc comment; values also in `docs/design-numbers.md`, new short section).
- `data/ui.ts`: `LEVEL_UP_CONTROLS_BAR`: y offset below the cards (the cards are centred on the canvas, so `centerY + LEVEL_UP_CARDS.height / 2 + 28`), gap between the two buttons (40 px), font 18 px monospace, colours: enabled `#ffffff`, disabled `#777777`, armed banish `#ff5050`; banish-armed card border `0xff4040`.

### Rules (no Phaser)
- New `progression/rules/levelUpControls.ts`: class `LevelUpControls` built from `{ rerolls, banishes }`:
  - `rerollsLeft`, `banishesLeft` (readonly getters), `banished: ReadonlySet<string>`;
  - `spendReroll(): boolean` (false at 0, nothing changes);
  - `banish(id: string): boolean` (false at 0, for `HEAL_ID` or an id already banished; otherwise adds and decrements).
- `progression/rules/upgradePicks.ts`: new `rerollChoices(options, levels, rng, weights)` (= `pickUpgrades(..., 3, ...)`, named so the unit test pins that a reroll is exactly one normal draw) and `pickReplacement(options, levels, shown, rng, weights): UpgradeChoice` = `pickUpgrades(options without the ids in shown, levels, rng, 1, weights)[0]` (Heal if nothing is left). With count 1 the shuffle loop draws nothing, so exactly one `rng.int` (or none when nothing is available). Unit-test both with a fake `IntSource` (ProgressionSystem itself calls `gameRng` directly and is covered by e2e).

### ProgressionSystem
- `readonly controls = new LevelUpControls(LEVEL_UP_CONTROLS)` (a new ProgressionSystem per run, so restart resets it; check GameScene builds one per `create`).
- Extract `private offerCatalog()` from `roll()`: today's filters plus `!this.controls.banished.has(upgrade.id)`; and `private offerLevels()`. `roll()` uses both, unchanged otherwise (no banished entry → same catalog → AC-4).
- `reroll(): boolean`: Error if no level-up is pending; false if `!controls.spendReroll()`; else `this.choices = rerollChoices(offerCatalog(), offerLevels(), gameRng('upgrades'), OFFER_WEIGHTS)`; `evolutionChoice` untouched, no `evolutions.skip`.
- `banish(index: number): boolean`: Error if no level-up is pending; false unless `index` is an integer 0..2, the card isn't Heal and `controls.banish(id)` succeeds (check Heal/range before spending). Then `choices[index] = pickReplacement(offerCatalog(), offerLevels(), the other two cards' ids, gameRng('upgrades'), OFFER_WEIGHTS)` (new array, level-up time only). Owned skill / passive levels untouched.

### GameScene
- `rerollUpgrades(): boolean` and `banishUpgrade(index): boolean`: throw `No level-up is open` unless `pauseState.reason === 'levelUp'` (as `chooseUpgrade`); call progression; on true play the `select` SFX and `this.events.emit('choices-changed')`. No HUD refresh (nothing owned changes).

### UI
- New `ui/rules/levelUpControlsText.ts`: `controlLabel(kind: 'reroll' | 'banish', left: number): string` → `"[R] Reroll (3)"`, `"[B] Banish (2)"`; `BANISH_HEADING = 'Banish which card?'`. Unit-tested.
- New `ui/LevelUpControlsBar.ts`: two `Text` buttons created once in `create`, interactive with hand cursor; `update(rerollsLeft, banishesLeft, armed)` sets labels, colours (grey at 0, red banish while armed) and `setInteractive` / `disableInteractive` at 0; callbacks `onReroll`, `onBanish` passed in; `snapshot(): { reroll: { label, enabled }, banish: { label, enabled } }` for `state()`.
- `ui/LevelUpCards.ts`: `setBanishMarked(on: boolean)`: normal cards' border colour red / back to normal (evolution card untouched).
- `ui/LevelUpScene.ts`:
  - `private banishArmed = false`; keys `keydown-R` → reroll, `keydown-B` → toggle armed (only when banishes > 0). All ignore repeats and take the `reason !== 'levelUp'` guard. Pick, reroll and banish share the one-action-per-frame flag (rename it `actedThisFrame`); arming / disarming does **not** take it (it changes no game state, and replayed keys B then 2 in one frame must arm and then banish).
  - The bar's button callbacks call the same scene methods as the keys (same guards). When a banish spends the last one, the scene is disarmed anyway.
  - `pick(index)`: when armed: index ≥ 3 → nothing; card is Heal → nothing (stay armed); else `game.banishUpgrade(index)`, disarm. Otherwise as today.
  - `redraw()`: heading = `BANISH_HEADING` while armed, else `Level N`; `cards.setBanishMarked(banishArmed)`; `bar.update(...)` from `game.progression.controls`. Disarm also calls `redraw()`. `create()` resets `banishArmed = false`.
  - `controlsState(): { banishArmed: boolean; controls: ... }` for `state()`.
  - Keep the file ≤ ~250 lines; the bar holds the button code.

### Test API
- `commands.ts`: `rerollUpgrades(run): boolean`, `banishUpgrade(run, index): boolean` (Error if no level-up open; RangeError for a non-integer or an index outside 0..3, as `pickUpgrade`, changing nothing; index 3, Heal or zero left → false). `install.ts` + `types.ts` (`TestApi`): the two hooks with `requireReady`.
- `state().levelUp` adds `rerolls`, `banishes`, `banished: string[]` (in banish order: keep the set's insertion order), `banishArmed`, `controls` (null if the LevelUp scene isn't active yet).
- CLAUDE.md hook list gains `rerollUpgrades`, `banishUpgrade`.

### Bench
- `main.ts`: honour `class=` with `bench=1` (drop the exclusion and its comment; benchBuilds already adds Fire Bolt as the hidden bolt source for the Knight).
- `debug/benchBuilds.ts`: knight build = `loadout.replaceSkill('bash', 'sonicWave')` (Bash is the Knight's starting skill and must not stay next to its evolution), then add `clashingSpiral`, `hundredSpears`, `stormBlast`, `dragonBreath`, `ignitionBreak`, `frenzy`. Max level = `def.upgrades.length + 1`; call `setLevel` only when that is above 1 (`setLevel` has no max check; evolved skills have `upgrades: []`). Kinds: 3 strikes (Clashing Spiral, Hundred Spears, Storm Blast), 1 line, 1 cone, 1 nova, 1 buff, plus Fire Bolt: all within caps; no bounce skill. Report adds `lineCasts`, `coneCasts`, `boomerangThrows`, `landingBlasts` (from `LineThruster.firedCount`, `ConeSweeper.firedCount`, the bounce module's thrown count, `LandingBlasts`' count; reuse the counters `state()` already reads); `strikes`, `novas`, `provokeMarksMax` (Frenzy's Provoke pulses), `callOuts` stay.
- `debug/bench.ts`: pass the new report fields through `BenchResult`.
- `scripts/bench.mjs`: `checkKnight` floors: strikes, novas, line casts, cone casts, landing blasts, Provoke marks (Frenzy's pulses), call-outs (≥ 1; strikes and novas at about half the first run's count, measured values in a comment). `boomerangThrows` is printed but **not** floored (Hundred Spears' free throw is a 10 % roll, about 7–9 casts per bench run); print columns for the new counters.
- `tests/e2e/bench.spec.ts` (test-author): the knight scenario setup reports `character` knight and exactly the 7 skills (no Bash).
- perf.md row notes: Frenzy is active for ~6 s of the ~11 s run (cooldowns mixed); Ignition Break's block burst never fires (invincible player, no proc), so its cost isn't measured; not comparable with the slice 18 `swordman` rows.

### Order of work
1. Rules + data + unit tests green. 2. ProgressionSystem + GameScene + test API. 3. UI (bar, cards, scene). 4. Bench (main.ts, builds, script) then `npm run bench`, log in perf.md. 5. `npm run verify`, then `npm run test:soak`.

## Report
**Status:** DONE · **Date:** 2026-12-02

| AC | Test | Result |
|---|---|---|
| AC-1 | `tests/unit/progression/levelUpControls.test.ts`, `upgradePicks.test.ts` (`rerollChoices`), `tests/e2e/rerollBanish.spec.ts` "AC-1: …" | pass |
| AC-2 | `levelUpControls.test.ts`, `upgradePicks.test.ts` (`pickReplacement`), `rerollBanish.spec.ts` "AC-2: …" | pass |
| AC-3 | `tests/unit/ui/levelUpControlsText.test.ts`, `rerollBanish.spec.ts` "AC-3: …" (keys, arming, labels, review regressions); looks: QA | pass; QA checked borders, grey buttons, 3/4-card layout |
| AC-4 | full existing suite, no assertion changed | pass (1546 unit, 867 e2e) |
| AC-5 | `tests/e2e/bench.spec.ts` "AC-5: …"; `npm run bench` | pass; knight p95 0.90 / 1.00 ms |
| AC-6 | `npm run test:soak`; roadmap | pass (3 passed); phase 19 checked, owner playtest open |

**Done vs plan:** as planned, plus the critic's 9 changes (Bash→Sonic Wave swap, level guard, no boomerang floor, arming exempt from the frame guard, RangeError hook) and the bar re-sizing button hit areas after text changes.
**Problems:** bench.spec's slice 18 "HUD lists Bash 5, Magnum Break 5, Provoke 5, Endure 5" case was replaced (it asserted the old build, which the owner approved replacing). `knightEvolutions.spec` Hundred Spears determinism test timed out once under full-suite load (19d test, passed alone and in the final verify). Review: 3 bugs fixed with regression tests first (bench crash with `class=knight` + wizard build, knight build throwing without Bash, a no-op reroll eating the frame's pick), nits taken (disarm on reroll, no arming on 3 Heal cards, shared `CHOICES_PER_LEVEL_UP`, stray QA screenshots removed); live `banished` Set getter left as is.
**Open:** QA MINOR: B then 2 queued in one sleeping-loop frame sometimes only arms (not seen with a step between; logged in roadmap). Disabled button grey (#777) a bit dim. Hundred Spears test load flake (roadmap). Real tab switch during armed banish not tested (synthetic blur only). Owner playtest of the Knight.
