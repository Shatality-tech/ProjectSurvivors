# Slice 42: Knight combat rework (DEF, Bash reach, Provoke taunt, Brandish aim)

## Phase 42 split

Phase 42 ([roadmap](../roadmap.md), [knight.md](../classes/knight.md) "Rework (phase 42)") goes in four slices:

| Slice | Content |
|---|---|
| **42** (this) | Knight DEF (−25 % contact damage), Bash reach 70 → 110 px, Provoke pulses pull (taunt), Brandish Spear aims at the densest group. Balance bot measured (no target yet). |
| 42b | Pierce becomes a `line` of 3 fast piercing thrusts; Spear Stab removed; Phantom Thrust re-based on Pierce + Peco Peco Ride (pool and recipes 15 → 14). |
| 42c | Slot caps (4 active + 4 passive, owner 2026-12-03; starting skill free) and the HUD list of owned skills with levels. |
| 42d | A visible look per passive evolution, the run-end damage-per-skill table, balance bot targets (roaming Knight > 32 kills by 5:00, circling Knight survives past 2:33), `bench`, soak, phase close. |

## Goal

Make melee work while moving: the Knight takes less contact damage, Bash reaches farther, Provoke drags enemies into the Knight's swings, and Brandish Spear hits enemies instead of the ground ahead of a kiting player.

## Rules

| Item | Rule |
|---|---|
| Knight DEF | `KNIGHT.contactDamageTaken` 0.75 (new per-class field; the Wizard has 1). Every contact hit on the Knight is multiplied by it, on top of (multiplied with) Endure, Frenzy and Death Bound cuts. Applied in the same place and with the same rounding as the existing contact multipliers. A Counter Attack block still takes nothing. Death Bound's reflect keeps using the raw contact damage (decision 2026-12-02). |
| Bash | reach 70 → 110 px (L1 data; splash and levels unchanged). Sonic Wave and Bowling Bash unchanged. |
| Provoke taunt | Each Provoke pulse, after marking, pulls every active enemy in its radius toward the player by **60 px** (boss ¼, as every launch/push), never closer than **40 px** from the player's centre (an enemy already within 40 px is not moved). Uses the existing knockback push (same speed and wall/separation rules) with the direction reversed. |
| Frenzy | Frenzy's Provoke pulses pull the same way (it is Provoke's evolution; its radius 150 px). |
| Brandish Spear | `coneAim: 'densest'` (as Dragon Breath): aims at the densest group within range + enemy radius; with no enemy in reach the cooldown stays ready (it no longer fires at empty ground). Range, angle, damage and push unchanged. |
| Determinism | Seeded Knight runs change (Bash reach, pulls). No new RNG draws. Wizard runs are unchanged. |

## Acceptance criteria

Common e2e setup: `?test=1&seed=1&class=knight`, `ready`, `setSpawning(false)`, `setPickup(false)`.

- **AC-1: Knight DEF.** Given a Knight at full HP and a walker (contact 8) touching it, when the hit lands, then HP drops by 6 (8 × 0.75). With Endure active, 3 (8 × 0.75 × 0.5). A Wizard touched by the same walker loses 8. Unit: the contact multiplier composes class DEF with buff cuts.
- **AC-2: Bash reach.** Given a Knight with Bash L1 and one walker 100 px away (centre to centre), when 1100 ms pass, then the walker took Bash's 20 damage; a walker at 125 px takes nothing and Bash stays ready.
- **AC-3: Provoke pull.** Given Provoke L1 and two walkers held in place by `applyStatus` (stun/root, so their own chase doesn't blur the measure) at 140 px and at 30 px, when the pulse fires, then the 140 px walker ends 80 ± 4 px from the player once its push settles, the 30 px walker is not moved, both are vulnerable. A boss at 140 px moves 15 px. Unit: pull distance = min(60 × scale, distance − 40), never negative.
- **AC-4: Frenzy pulls.** Given Frenzy owned, when its pulse fires with a rooted walker at 140 px, then the walker ends 80 ± 4 px from the player.
- **AC-5: Brandish densest aim.** Given Brandish Spear L1, the player moving right, 3 walkers at 80 px to the left and 1 at 80 px to the right, when it fires, then the 3 left walkers are hit and the right one is not. With no enemy within range it doesn't fire (cooldown stays ready).
- **AC-6: Balance measured.** `npm run balance -- roam 1 smart --class knight` and `circle 1` / `roam 2` / `circle 2` run; kills, level and survival time are logged in the Report next to the 2026-12-03 baseline (15–32 kills, level 3–4 roaming; death at 2:33 circling). No target this slice (targets in 42d). Manual / doc.

## Test plan

| AC | Unit | E2E | Manual |
|---|---|---|---|
| AC-1 | contact multiplier with class DEF and Endure | `knightRework.spec.ts` | – |
| AC-2 | data test: Bash reach 110 | `knightRework.spec.ts` | – |
| AC-3 | `provoke` pull distance rule | `knightRework.spec.ts` | pull look (QA) |
| AC-4 | – | `knightRework.spec.ts` | – |
| AC-5 | data test: Brandish `coneAim` densest | `knightRework.spec.ts` | – |
| AC-6 | – | – | balance runs in the Report |

## Out of scope

- Pierce, Spear Stab, Phantom Thrust (42b); slot caps, HUD list (42c); passive looks, damage table, balance targets (42d).
- VIT's Knight DEF bonus (phase 43).
- A new look for the taunt pull (enemies visibly slide in; Provoke's ring and marks stay as they are).

## Open questions

1. **Pull size.** 60 px per pulse, stopping 40 px from the player (Bash's reach is now 110, Magnum Break 90). Proposal as written; bigger pulls make Provoke + Magnum Break very strong early.
2. **Frenzy pulls too?** Proposal: yes (it carries Provoke's pulse).
3. **Brandish with nothing in range.** Proposal: stay ready (as Dragon Breath) rather than sweep the move direction.
4. **DEF field per class** (`contactDamageTaken`) vs a Knight-only constant. Proposal: per class, so phase 43's VIT bonus and later classes plug in.

**Approved 2026-12-03 (owner):** as proposed: 60 px pull stopping at 40 px, Frenzy pulls too, Brandish stays ready with nothing in range, DEF as a per-class field.

## Implementation plan

Read first: `docs/code-rules.md`, `docs/code-overview.md` §skills and §player only.

### 1. Knight DEF
- `src/data/characters.ts` `CharacterStats`: add `readonly contactDamageTaken: number` (doc: multiplier on every contact hit, 1 = no cut, (0, 1]).
- `src/data/player.ts`: `PLAYER.contactDamageTaken: 1`, `KNIGHT.contactDamageTaken: 0.75`.
- New `src/player/rules/defense.ts`: `contactDamageFactor(classTaken: number, skillMultiplier: number): number` = product (doc comment: Endure/Frenzy/Death Bound multiply with the class DEF). Pure, unit-tested.
- `src/run/GameScene.ts` (the `contactDamageMultiplier` part at ~line 288): `(nowMs) => contactDamageFactor(<player character>.stats.contactDamageTaken, this.skills.onContactHit(nowMs))`. `onContactLanded` still gets `baseDamage` (raw) → Death Bound unchanged.
- A data test checks every character's `contactDamageTaken` is in (0, 1].

### 2. Bash reach
- `src/data/skills.ts` Bash: `base.range` 70 → 110; description "within 110 px".

### 3. Provoke / Frenzy taunt
- `src/skills/rules/skillTypes.ts`: new `SkillTaunt { pullPx: number; stopAtPx: number }` (doc: each pulse pulls an enemy in range `pullPx` toward the player, never closer than `stopAtPx` centre to centre). `SkillDef.taunt: SkillTaunt | null` (all entries `null` except Provoke) and `SkillBuffPulse.taunt: SkillTaunt | null` (Frenzy only).
- New `src/skills/rules/taunt.ts`: `tauntPullDistance(distancePx, taunt): number` = max(0, min(pullPx, distancePx − stopAtPx)). Unit tests: 140 → 60, 90 → 50, 30 → 0, 40 → 0.
- `src/skills/rules/skillValidation.ts`: a taunt only on a `nova` skill or a buff pulse; `pullPx > 0`, `stopAtPx >= 0`; a nova with a taunt has `knockbackPx` 0.
- New `src/skills/kinds/tauntPull.ts` (next to `onHitStatus.ts`): class `TauntPuller` holding its **own** scratch status application (BuffPulses and NovaEmitter reuse theirs for the mark; don't clobber them). `pull(enemy, playerX, playerY, taunt)`: distance d; `tauntPullDistance`; if 0 → return (a 0 px knockback would stall the enemy, same as LineThruster); else apply `'knockback'` with strength = pull and source = enemy position + the unit vector from the player to the enemy (so the push points at the player; same trick as `LineThruster.pushAlongThrust`). The knockback status already scales a boss to ¼ (`STATUS_TUNING.defs.knockback.boss`), so no boss code here. Takes the `applyStatus` hook in its constructor. No allocation in `pull`.
- `src/skills/kinds/nova/NovaEmitter.ts` `affect`: after `applyOnHitStatus`, `if (skill.def.taunt !== null) this.taunt.pull(enemy, player.x, player.y, skill.def.taunt)`.
- `src/skills/kinds/buff/BuffPulses.ts` `mark`: after `applyStatus(... status ...)`, `if (pulse.taunt !== null) this.taunt.pull(...)` (pull every enemy in range, whether or not the mark applied).
- `src/data/skills.ts`: Provoke `taunt: { pullPx: 60, stopAtPx: 40 }`, Frenzy pulse `taunt: { pullPx: 60, stopAtPx: 40 }` (one shared `PROVOKE_TAUNT` constant); descriptions mention the pull ("marks and pulls enemies within 150 px").

### 4. Brandish Spear
- `src/data/skills.ts` Brandish Spear: `coneAim: 'densest'`; description "at the densest group". `ConeSweeper` already handles it (stays ready when nothing is in reach).

### 5. Docs (main session, step 8)
- `docs/design-numbers.md` new §24 (Knight rework); knight.md tables (Bash 110, Provoke pull, Brandish densest); `code-overview.md` skills folder (taunt rule/puller).

### Tests that change because the spec changes (not weakening)
Existing tests asserting Bash reach 70 or Brandish aiming along the move direction (`bash.spec.ts`, `helpers/bash.ts`, `cone.spec.ts`, `tests/unit` data tests) and seeded Knight runs whose draws or kills shift: test-author updates them to the new rules and lists each change in its report. Wizard-run assertions must not change.

### Order
1 → 2 → 4 (data only) → 3. Then `npm run verify`, then the 4 balance runs for AC-6 (`npm run build` first; one at a time).

## Report
**Status:** DONE (final `npm run verify` after the review fixes green: 1579 unit, 889 e2e) · **Date:** 2026-12-03

| AC | Test | Result |
|---|---|---|
| AC-1 | `tests/unit/player/defense.test.ts`; `knightRework.spec.ts` "AC-1: …" | pass (final verify) |
| AC-2 | `taunt.test.ts` data (Bash 110); `knightRework.spec.ts` "AC-2: …" | pass (same) |
| AC-3 | `tests/unit/skills/taunt.test.ts` (24); `knightRework.spec.ts` "AC-3: …" incl. push-in-progress and boss contact gap | pass (final verify) |
| AC-4 | `knightRework.spec.ts` "AC-4: …" | pass (final verify) |
| AC-5 | `taunt.test.ts` data (densest); `knightRework.spec.ts` "AC-5: …"; `cone.spec.ts` updated | pass (final verify) |
| AC-6 | balance bot (smart, Knight) | roam 1: time up, 612 kills, Lv 10 · roam 2: time up, 311 kills, Lv 8 · circle 1: died 2:26, 309 kills, Lv 9 · circle 2: died 2:48, 379 kills, Lv 9 · kite 1/2: time up, 99/48 kills, Lv 6/4 (baseline 2026-12-03: dodging 15–32 kills, Lv 3–4; circling died 2:33) |

**Done vs plan:** as planned, plus the review fixes: a pull skips an enemy being pushed (`isPushed(nowMs)`), and the stop distance is max(stopAtPx, player + enemy radius) (`tauntPullDistance` gained `contactGapPx`; `TauntPuller` takes the player). Frenzy evolution card text adds "pulls".
**Problems:** existing tests encoded old reach, aim, DEF and Provoke text; updated to the new rules (list in the test-author report: characters, knightEvolutions19e, knightKit, describeLevelStep, skillStats, spearPassives, skills data, evolutions19f, bash, cone, endure, frenzy, deathBound (wait 600 → 1800 frames for 11.25 hits), classPassives, counter). Hundred Spears determinism e2e timed out twice under suite load (~8 s alone before and after the slice): `test.slow()`. Review: pull cancelled pushes (bug, test first, fixed); boss pulled into the player (fixed); stale doc comments (fixed). QA: SHIP, one MINOR (Frenzy card text) fixed.
**Open:** QA MINOR: the pull has no visual cue beyond the mark and reads like a snap (~150 ms). Not verified: the new Frenzy card text fits its 200 px card; pulls near walls; Provoke + Magnum Break strength; circling still dies before 2:33 on seed 1 (target in 42d). `coneAim: 'move'` is unused code with no test.

