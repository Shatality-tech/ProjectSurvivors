# Slice 42c: slot caps (4 active + 4 passive) and the HUD skill list

Phase 42, split in [42-knight-combat-rework.md](42-knight-combat-rework.md). Design:
[classes/README.md](../classes/README.md) §2 rule 4, decision 2026-11-30 (slot caps 6 + 6, starting
skill free) and 2026-12-03 (caps moved from phase 39 to 42).

## Goal

Picks concentrate: once 4 active skills (besides the starting skill) or 4 passives are owned, the
level-up cards offer only upgrades of owned entries of that type, so builds reach Lv 5 and
evolutions. The HUD shows the owned skills and passives as a readable list with levels and the
slots used.

## Rules

| Item | Rule |
|---|---|
| Caps | `SLOT_CAPS = { active: 4, passive: 4 }` in `data/upgrades.ts`. Same for every class. Owner, 2026-12-03: 4 + 4 instead of the 6 + 6 decided on 2026-11-30 (VS and HoloCure use 6 + 6, but over 30-min runs with 100+ level-ups; ours plan ~39 picks and maxing an entry costs 5, so 4 + 4 + Bash = 44 levels: builds nearly finish, 2–4 evolutions per run, and both caps bind for the Knight). |
| Active slots used | owned skills − 1: the starting skill's slot is free, and so is the evolution that takes it (Sonic Wave). A skill evolution keeps its base's slot; a union (Frenzy) turns two used slots into one. |
| Passive slots used | owned passives (level ≥ 1). A passive evolution (Tension Relax, Spear Dynamo, …) stays in its base's slot. |
| Offer filter | When active slots used ≥ 4, new skills (level 0) are left out of the roll, the reroll and the banish replacement; same for new passives at ≥ 4 passive slots. Upgrades of owned entries are offered as before. Nothing to offer → Heal fillers (existing rule). |
| Evolution card | Never blocked by the caps (an evolution needs no free slot). |
| Test hooks | No test hook bypasses the caps: e2e builds loadouts with `takeUpgrade` (`setUpgradePool` + `grantXp` + `pickUpgrade`), which goes through the capped roll, as does `?level=N`. The bench builds (`debug/benchBuilds.ts`) write the loadout directly and are not capped; the filter counts whatever is owned. |
| Determinism | The filter uses no RNG. Runs that never reach a cap are unchanged; Knight runs past 4 picked actives or 4 passives change (Knight pool: 8 actives besides Bash, 5 passives); the Wizard has 1 + 4 and is unchanged. |
| HUD list | Bottom-left, two columns: **Skills n/4** then one row per owned skill in slot order (the order taken; an evolution in its base's row), **Passives n/4** then one row per owned passive (catalog order; an evolved passive in its base's row). Row text `Name L` (`Bash 3`); an evolution shows `Name ★` (no level). 14 px text, 16 px rows; a column with no entries shows only its header. Replaces today's two single lines (evolutions no longer trail after the passives). Rebuilt only at run start and after a pick (no per-frame work). |
| `state().hud` | `skills: string[]` and `passives: string[]` (the rows), `activeSlots: { used, cap }`, `passiveSlots: { used, cap }`. |

## Acceptance criteria

Common e2e setup: `?test=1&seed=1&class=knight`, `ready`, `setSpawning(false)`, `setPickup(false)`.

- **AC-1: active cap.** Given a Knight owning Bash + 4 other actives (all below Lv 5) taken with `takeUpgrade`, when a level-up is rolled (also after a reroll and a banish), then no card offers a skill the Knight does not own, and `state().hud.activeSlots` is `{ used: 4, cap: 4 }`. With Bash + 3 others, a new skill can still be offered (seeded draw with `setUpgradePool` narrowed to one unowned skill + owned ones). Unit: `slotsUsed` / the offer filter on a catalog with levels.
- **AC-2: passive cap.** Given a Knight owning 4 of its 5 passives (below Lv 5), when a level-up is rolled, then the 5th passive is never offered while upgrades of the owned 4 can be; `passiveSlots` is `{ used: 4, cap: 4 }`. With 3 owned, the 4th and 5th can be offered. Unit: the filter on a catalog of passives with levels.
- **AC-3: starting skill and evolutions.** Given a Knight with Sonic Wave (Bash evolved) + 4 actives, `activeSlots.used` is 4 and new skills are not offered; with Frenzy (union of Provoke + Endure) replacing two of the 4, `used` drops to 3 and a new skill can be offered again. Given 4 actives all at Lv 5 forming a ready recipe, the evolution card still appears. Unit: `activeSlotsUsed(ownedCount)` = ownedCount − 1, never below 0.
- **AC-4: everything capped and maxed.** Given Bash + 4 actives and 4 Knight passives, all at Lv 5 (taken with `takeUpgrade`, evolution cards skipped), when a level-up rolls, then all 3 normal cards are Heal (a ready evolution card may still show as the 4th).
- **AC-5: HUD list.** Given a Knight with Bash 3, Pierce 1 and Sword Mastery 2, then `state().hud.skills` is `['Bash 3', 'Pierce 1']`, `passives` is `['Sword Mastery 2']`, slots `{ used: 1, cap: 4 }` and `{ used: 1, cap: 4 }`; after picking a new skill card the new row is last in `skills`. With Sonic Wave owned, its row is `Sonic Wave ★` in Bash's place. Unit: row formatting and the slot header (`Skills 1/4`). Look (two columns, readable over the ground, no overlap with the play area's centre at 960×540): manual / QA.
- **AC-6: no regressions.** Existing level-up, reroll, banish and evolution e2e stay green; the Wizard's HUD e2e is updated to the row format (same entries, same order: `['Fire Bolt 1', 'Sight 1']`, `['Might 1']`).

## Test plan

| AC | Unit | E2E | Manual |
|---|---|---|---|
| AC-1 | offer filter, `activeSlotsUsed` | cap via `takeUpgrade` + roll/reroll/banish | |
| AC-2 | offer filter with passives | passive cap via `takeUpgrade` | |
| AC-3 | `activeSlotsUsed` | Sonic Wave, Frenzy, evolution card at cap | |
| AC-4 | | all Heal | |
| AC-5 | `formatLoadoutRows`, slot header | `state().hud` rows | list look (QA) |
| AC-6 | | existing suites, hud.spec update | |

## Out of scope

- Damage-per-skill table, passive evolution looks, balance targets, bench, soak (42d).
- Showing the caps on the level-up cards (e.g. a "slots full" note) or skill icons in the HUD list (art phase 40).
- Per-class caps, cap-raising items.

## Open questions

1. **Caps the same for every class** (4/4, owner 2026-12-03). Proposal: yes.
2. **HUD layout:** two columns bottom-left with `Skills n/4` / `Passives n/4` headers, rows in the order taken for skills. Alternative: one column, or catalog order. Proposal as written.
3. **Evolution marker** `★` after the name. Alternative: gold text colour (needs one Text per row). Proposal: `★`.
4. **Test hooks:** no hook bypasses the caps; only the bench builds write the loadout directly. Proposal: yes.

**Approved 2026-12-03 (owner):** as proposed, with caps 4 + 4 instead of 6 + 6 (4/4 for every class, two-column HUD list, `★` marker, no hook bypasses the caps).

## Implementation plan

Read first: `docs/code-rules.md`; `docs/code-overview.md` rows for `progression/ProgressionSystem.ts`, `progression/rules/upgradePicks.ts`, `skills/SkillLoadout.ts`, `ui/Hud.ts`, `ui/rules/hudText.ts`. No new system, no hot-path code (everything runs at run start, level-up or `state()` time), no RNG change.

### 1. Data
- `src/data/upgrades.ts`: `export const SLOT_CAPS = { active: 4, passive: 4 } as const;` with a doc comment (starting skill free; evolutions stay in their base's slot; same for every class).

### 2. Rules (pure, unit-tested)
- New `src/progression/rules/slotCaps.ts` (no Phaser, no `data/` import; caps passed in):
  - `interface SlotCaps { readonly active: number; readonly passive: number }`, `interface SlotUsage { readonly active: number; readonly passive: number }`.
  - `activeSlotsUsed(ownedSkillCount: number): number` = `max(0, ownedSkillCount − 1)` (the starting skill's slot, or the evolution that took it, is free; a union leaves one skill out of two, so the count stays right).
  - `passiveSlotsUsed(passiveLevels: Readonly<Record<string, number>>, ownedPassiveEvolutions: number): number` = passives with level ≥ 1 + owned passive evolutions (an evolved passive base reads level 0 in `PassiveSystem`, its evolution holds the slot).
  - `withinSlotCaps<T extends { id: string; kind: 'skill' | 'passive' }>(catalog: readonly T[], levels: Readonly<Record<string, number>>, usage: SlotUsage, caps: SlotCaps): T[]`: drops entries with level 0 whose kind is full (`usage.active >= caps.active` for skills, `usage.passive >= caps.passive` for passives); keeps owned entries and order.
- `src/ui/rules/hudText.ts`:
  - `LoadoutEntry` gains `readonly evolved: boolean`.
  - `formatLoadoutRow(entry)`: `'Name L'`, or `'Name ★'` when evolved.
  - `formatLoadoutRows(entries)`: rows for entries with level ≥ 1 or evolved, in the given order.
  - `formatSlotHeader(label: string, used: number, cap: number)`: `'Skills 1/4'`.
  - `passiveEntries(passives: readonly { id: string; name: string }[], levels, evolvedNameByBase: Readonly<Record<string, string>>)`: catalog order; a passive whose evolution is owned becomes `{ name: evolutionName, level: 0, evolved: true }` in its row.
  - Remove `formatLoadout` and `formatEvolutionLine` (only the HUD used them); update their unit tests to the new functions (same intent: owned entries only, in order).

### 3. Progression
- `src/skills/SkillLoadout.ts`: `get ownedCount(): number` and `ownedEntries(): { id: SkillId; name: string; level: number; evolved: boolean }[]` (slot order; allocates: run start/pick time only).
- `src/progression/ProgressionSystem.ts`:
  - `slotUsage(): SlotUsage` from `activeSlotsUsed(this.loadout.ownedCount)` and `passiveSlotsUsed(this.passives.levels(), <owned evolutions whose EVOLUTIONS[id].kind === 'passive'>)`.
  - `offerCatalog()`: after the existing filters, `withinSlotCaps(…, this.offerLevels(), this.slotUsage(), SLOT_CAPS)`. Roll, reroll and banish all go through `offerCatalog`, so all three are capped; `evolutions.ready` is untouched (evolution card never blocked). Update the `roll()` doc comment.

### 4. HUD
- `src/ui/Hud.ts`:
  - `HudSnapshot`: `skills: string[]`, `passives: string[]` (rows, no header), `activeSlots: { used: number; cap: number }`, `passiveSlots: { used: number; cap: number }`.
  - Replace the two one-line texts with two multi-line column texts, 14 px, `lineSpacing` so rows are 16 px, origin (0, 1) at `y = height − 8`: skills column at `x = EDGE`, passives column at `x = EDGE + 200` (`HUD_LIST` constants in the file or `data/ui.ts`). Text = header + `'\n'` + rows.
  - `showLoadout(view: LoadoutView)` with `LoadoutView = { skills: readonly LoadoutEntry[]; passives: readonly LoadoutEntry[]; activeSlots: SlotCount; passiveSlots: SlotCount }`; formats via `hudText`. Still called only at run start and after picks.
- `src/run/GameScene.ts` `refreshLoadout()`: builds the view from `skills.loadout.ownedEntries()`, `passiveEntries(<UPGRADES passives>, passives.levels(), <owned passive evolutions by originals[0] → name>)`, `progression.slotUsage()` and `SLOT_CAPS`. `debug/benchBuilds.ts` keeps calling `refreshLoadout()`.
- `src/debug/testApi/state/buildState.ts`: copy the arrays and slot objects (`skills: [...shown.skills]` etc.), so a state snapshot never aliases HUD fields. `types.ts` uses `HudSnapshot`, so it follows.

### 5. Tests already depending on the old format
- `tests/e2e/hud.spec.ts` (AC-6: row arrays, same entries and order), `tests/e2e/bench.spec.ts` (`toContain` on the array), `tests/unit/ui/hudText.test.ts` (new functions). These are spec-driven format changes, not weakened assertions.
- Older e2e tests that take more than 4 actives (besides the starting skill) or 4 passives with `takeUpgrade` would now get Heal instead of the card. test-author lists them first (step 3) without changing them; the main session then decides between a setup change that keeps every assertion and a test-only cap override (`__test.setSlotCaps`), and records it here. **Result (test-author survey):** no existing test goes over 4 + 4 (largest: Bash + 3 actives + 1 passive), so no override hook. `tests/e2e/art.spec.ts` (`hud.skills`) also moves to the row format. `classPool.spec.ts` ("every Knight entry offered over seeds 1–3, card 0 picked") may now miss entries once caps bind; judged after implementation.
- Bench builds own more than 4 actives (e.g. `Skills 6/4` in the HUD); accepted, the bench is not capped.

### Order of work
1 → 2 (with unit tests) → 3 → 4 → `npm run verify`.

### Docs (main session, step 8)
- `docs/code-overview.md`: `ProgressionSystem` (slot caps filter, `slotUsage`), new `slotCaps.ts` row, `Hud` (two-column list, `state().hud` shape), `hudText` functions, `SkillLoadout.ownedEntries`.
- `docs/decisions.md`: slot counting (owned − 1; passive evolutions hold their base's slot), no hook bypass, HUD list format.
- `docs/classes/README.md` §2 rule 4: "built in slice 42c".

## Report
**Status:** DONE · **Date:** 2026-12-03

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/progression/slotCaps.test.ts "AC-1: …"; tests/e2e/slotCaps.spec.ts "AC-1: …" (roll, 3 rerolls, banish, Heal-only pool, 10 level-ups) | pass |
| AC-2 | slotCaps.test.ts "AC-2: …"; slotCaps.spec.ts "AC-2: …" (5th passive never offered, caps independent) | pass |
| AC-3 | slotCaps.test.ts "AC-3: …"; slotCaps.spec.ts "AC-3: …" (Sonic Wave, Frenzy 4 → 3, evolution card at cap, Tension Relax keeps its slot) | pass |
| AC-4 | slotCaps.spec.ts "AC-4: …" (44 picks → 3 Heal) | pass |
| AC-5 | tests/unit/ui/hudText.test.ts "AC-5: …"; slotCaps.spec.ts "AC-5: …"; look: QA | pass; look checked by QA (screenshots) |
| AC-6 | hud.spec.ts, bench.spec.ts, art.spec.ts (row format); full e2e suite | pass |

**Done vs plan:** as planned, except: caps 4 + 4 instead of 6 + 6 (owner, after the VS comparison, before plan approval); row spacing set from a measured line height (`lineSpacing = 16 − line height`, stroke included); passive-evolution count moved to `EvolutionTracker.ownedPassiveCount()` (review).
**Problems:** spec said `setSkills` grants skills (it only toggles them); tests use `takeUpgrade`. `art.spec.ts` also read the old HUD string; moved to the row format (owner-approved scope of AC-6). Prettier warnings on two test files (formatted). Review: 4 nits (unchecked cast, file order, allocation doc + file size, unused `id`), all fixed. `classPool.spec.ts` risk did not occur.
**Open:** MINOR (QA): the `n/4` headers look like the rows (a dimmer header could help). Wide windows (1920×1080) not checked (FIT scaling). Bench HUD reads `Skills 6/4` (bench is uncapped, accepted). Balance with the caps not measured (42d).
