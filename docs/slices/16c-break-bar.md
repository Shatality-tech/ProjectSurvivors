# Slice 16c: boss break bar (statuses fill it, Break, Punish) + boss HP bar

Phase 16, third slice ([slice 16 split](16-boss-engine-golden-thief-bug.md)). Source: [bosses.md](../bosses.md) §2 "Break bar" and fairness rule 8, [classes/README.md](../classes/README.md) §5 "Break bar", [design-numbers.md](../design-numbers.md) §12 (`breakPower` per status).

## Goal

Statuses the player puts on a stage boss fill its **break bar**, the immune ones too. A full bar **breaks** the boss for 3 s: it stands still, deals no damage, its running skill is cancelled, it takes +30 % damage, and skills that apply no status (**Punish** skills) deal ×2 on top. Control skills open windows, burst skills cash them in. The HUD gets a boss bar at the top centre (HP, break bar, name), which does not exist yet; the XP bar moves under the HP bar (owner).

## Rules

Pure rules in `enemies/rules/breakBar.ts`, numbers in `data/breakBar.ts`, times on the run clock (any pause freezes them). Every stage boss has a bar (the GTB and the stage 2 placeholder boss); regular enemies and the elite do not.

| Value | First guess |
|---|---|
| Bar size of the first break | 100 |
| Size after each break | × 1.5 (100, 150, 225, …) |
| Drain | 4 per second, starting 2 000 ms after the last fill; never below 0 |
| Break duration | 3 000 ms |
| Damage taken while broken | × 1.3 (every hit and tick) |
| Punish | × 2 on hits from Punish skills, on top of × 1.3 (2.6 in all) |

- **Fill:** each status application on the boss adds that status's `breakPower` (design-numbers §12: knockback 5, slow 10, root 15, freeze 25, stun 20, poison 5, burn 5, blind 15, vulnerable 10, weakened 10, sleep 25), counted before the boss's resistance, so an immune status (freeze, root, blind, sleep) fills and does nothing else. Fills go through the one status path (`CombatSystem.applyStatus`), so skills, pulses, taunt pulls and the `applyStatus` hook all count. A fill while broken is ignored.
- **Break:** when the value reaches the size, the boss breaks: the value drops to 0, the size grows × 1.5, and for 3 000 ms the boss is **broken**:
  - it does not move (as a held enemy; pushes still move it, a quarter as now),
  - it deals no contact damage and starts no skill; a skill in telegraph or act is cancelled at once (its telegraph disappears, cooldown kept, as a stun cancel in slice 16), so it never lands a hit (fairness rule 8). Fire Walls already on the ground stay; summoned Thief Bugs stay; a running Golden Shell stays.
  - every damage it takes is × 1.3 (after the curse and vulnerable factors, with the shell factor, before the crit).
  - a hit keyed by a **Punish** skill deals × 2 more. Status ticks (keyed by status id) never punish.
- **Punish skills** are derived from the data (no new field): a skill that hits (buffs excluded) and whose definition can apply no status at any level: `statusOnHit` null, `knockbackPx` 0, no `launch`, no `finisher` push, no `pullToPx`, no `taunt`, no `selfBuff.pulse`. Built once at load as `PUNISH_SKILL_IDS` (as `MAGIC_SKILL_IDS`). Today that gives, for the Knight: **Pierce, Spear Boomerang, Counter Attack, Hundred Spears, Death Bound**; for the Wizard: Fire Bolt, Sight. (Bash is not Punish: its stun from L5 makes it a status skill at every level.)
- The bar, the break and the size reset when a boss spawns (each stage boss starts at 0 / 100). A boss killed while broken dies normally.
- **HUD layout change (owner):** the XP bar and "Lv N" move from the top centre to the top left, under the HP bar and HP text: XP bar 160 × 8 px (the HP bar's width) at top 48, left edge 16; "Lv N" right of it (left edge 184, same row). The top centre becomes the boss bar's place.
- **Boss HUD bar** (render only, shown only while a stage boss is alive; the top centre is empty otherwise): where the XP bar was, a 300 × 12 px HP bar (top 10, centred, red, fraction `hp / maxHp`), right under it a 300 × 5 px break bar (top 24, yellow, fraction `value / size`), and the boss name centred under that (top 32, 14 px). While broken the break bar is white and drains from full to empty over the 3 s.
- **Temporary looks:** on the break, a "Break!" text above the boss for 1 000 ms (one pooled text) and the existing stun stars over the boss while broken. RO art and sound in phase 40.

## Acceptance criteria

- **AC-1 (rules, unit):** `breakBar.ts`: fill adds power; drain 4 / s only from 2 000 ms after the last fill, floor 0; the fill that reaches the size breaks (value 0, size × 1.5, broken until now + 3 000), an overflow is dropped; fills while broken are ignored; `isBroken` true until exactly the end time (exclusive); `damageTakenFactor(isPunish)` 1 / 1.3 / 2.6; `reset()`. `data/breakBar.ts` values as the table. `PUNISH_SKILL_IDS` equals exactly the 7 ids listed above.
- **AC-2 (fill and break, e2e):** Given stage 1, the Knight with `setSkills([])`, spawning off, `setBossSkills([])`, GTB spawned by the hook 200 px from the player: When freeze is applied to the boss 3 times by the hook, Then each returns 0 applied (immune) and `state().boss.breakBar` reads value 75, size 100, not broken. When a 4th freeze is applied, Then the boss is broken until now + 3 000 ms, value 0, size 150, `breaks` 1; the boss's position does not change over the next 2 900 ms (± 0.5 px), and it moves toward the player again after 3 000 ms (+ 1 frame). Drain: on a fresh GTB, 5 slows (10 each, 50 points) in one frame, then no fills: the value reads 50 at +2 000 ms and 40 at +4 500 ms (± 0.1).
- **AC-3 (cancel and no hits, e2e):** Given the AC-2 set-up with `setBossSkills(['goldenRush'])` and the player standing still 200 px from the boss: When the rush telegraph has started and the boss is broken (4 freezes), Then on the next frame `state().telegraphs` has no active rush band, `state().boss.state` is neither `telegraph` nor `act` (the slice 16 cancel goes to `recover`, then `chase`) and `skill` is null; the boss does not move during the break; for the 3 000 ms of the break the player, moved into contact with the boss, loses no HP; `readyAtMs.goldenRush` = break time + the rush cooldown (the cancel happens at the break, cooldown kept), and the next rush telegraph starts no earlier than the break's end.
- **AC-4 (damage, e2e):** Given a GTB with enough HP (no shell: `setBossSkills([])`), neutral stats (no crits): Then a Bash hit (not Punish) takes 1.3 × its unbroken HP loss from a broken boss, a Pierce hit (Punish) 2.6 ×, and a burn tick 1.3 × (± 1e-6, HP is fractional); after the break ends the same hits deal their normal damage.
- **AC-5 (HUD, e2e + manual):** `state().hud.bossBar` reports `visible`, `name`, `hpFraction` and `breakFraction`: hidden before the boss spawns and after it dies; with the GTB alive it shows "Golden Thief Bug", its HP fraction `hp / maxHp`, and value / size (1 while broken at the break start). The XP bar and "Lv N" still update in their new place (existing HUD tests keep passing). The look (layout, colours, white drain while broken, "Break!" text, stun stars, nothing overlapping the HP text or the top-right lines): manual / QA.
- **AC-6 (regression, perf, balance):** `state().boss` gains `breakBar { value, size, breaks, brokenUntilMs }`; same seed and hook calls give identical `state()`. Existing tests keep passing (any test that now sees a break or Punish damage is listed for the owner). `npm run bench` `goldenThiefBug` and `goldenThiefBugPhase2` p95 ≤ 12 ms, logged in perf.md. `npm run balance` Knight circle / roam seeds 1–2 (`str,vit,str,dex`): report breaks per run and GTB HP left vs 16b; no target (phase 45).

## Test plan

| AC | Unit | E2E | Manual |
|---|---|---|---|
| AC-1 | `tests/unit/enemies/breakBar.test.ts`, `tests/unit/data/breakBar.test.ts`, `tests/unit/data/skills.test.ts` (Punish ids) | | |
| AC-2 | | `tests/e2e/breakBar.spec.ts` | |
| AC-3 | | `breakBar.spec.ts` | |
| AC-4 | | `breakBar.spec.ts` | |
| AC-5 | | `breakBar.spec.ts` | layout and looks |
| AC-6 | | determinism in `breakBar.spec.ts` | bench, balance logged |

No new hook: `applyStatus('boss', …)` fills the bar.

## Out of scope

MVP reward, "MVP!" banner, cards, no-XP drop (16d); break sounds and RO art (phase 40); per-level Punish (a skill with a status from a later level is never Punish); status resistance growth after breaks; companion bonus vs bosses; break bars on elites.

## Open questions

Resolved 2026-12-10 (owner): 1–3 approved as written; 4 changed: the XP bar moves under the HP bar and the boss bar takes the XP bar's old top-centre place.

## Implementation plan

Order: data + rules (1–3) → enemy wiring (4–5) → combat (6) → HUD (7–9) → look (10) → test API (11) → docs.

1. **`src/data/breakBar.ts` (new):** `export const BREAK_BAR: BreakBarTuning = { firstSize: 100, sizeGrowth: 1.5, drainPerSecond: 4, drainDelayMs: 2000, brokenMs: 3000, brokenDamageFactor: 1.3, punishFactor: 2 }` (the type lives in rules, data imports it, as `STATUS_TUNING`).
2. **`src/enemies/rules/breakBar.ts` (new, pure, no Phaser/data):** `BreakBarTuning` type and `class BreakBar`:
   - fields `size`, `breaks`, `brokenUntilMs` (0 = never), private `storedValue`, `lastFillMs`.
   - `valueAt(nowMs)`: lazy drain, no per-frame update: `max(0, storedValue − drainPerSecond × max(0, nowMs − lastFillMs − drainDelayMs) / 1000)`; 0 while broken.
   - `fill(power, nowMs): boolean`: ignored (false) while broken; else `storedValue = valueAt(nowMs) + power`, `lastFillMs = nowMs`; if `storedValue ≥ size`: `storedValue = 0`, `size *= sizeGrowth`, `breaks++`, `brokenUntilMs = nowMs + brokenMs`, return true.
   - `isBroken(nowMs)`: `nowMs < brokenUntilMs`.
   - `fractionAt(nowMs)`: while broken `(brokenUntilMs − nowMs) / brokenMs`, else `valueAt / size`.
   - `damageTakenFactor(nowMs, isPunish)`: 1 when not broken, else `brokenDamageFactor × (isPunish ? punishFactor : 1)`.
   - `reset()`: size = firstSize, breaks 0, brokenUntilMs 0, value 0, lastFillMs 0. No allocation anywhere.
3. **`src/data/skills.ts`:** `PUNISH_SKILL_IDS: ReadonlySet<string>`, built once at load next to `MAGIC_SKILL_IDS`: every skill with `kind !== 'buff'` (buffs never hit) for which a small exported predicate `appliesStatus(skill)` is false. `appliesStatus` is true if `statusOnHit !== null`, `knockbackPx > 0`, `launch !== null`, `finisher !== null && finisher.pushPx > 0`, `pullToPx !== null`, `taunt !== null`, or `selfBuff?.pulse` is non-null. Expected set (AC-1 pins it): `pierce, spearBoomerang, counterAttack, hundredSpears, deathBound, fireBolt, sight`. Passives are not in `SKILLS`, so they are never in it.
4. **`src/enemies/rules/EnemyStatuses.ts`:** a break hold that is not a status: field `brokenUntilMs = 0`; `holdBroken(untilMs)`; `isBroken(nowMs)`; `resetBreak()`; `blocksContact` and `holdsPlace` also return true while broken (so motion `held`, the boss machine's held cancel / no pick, the EnemySystem position lock and the contact gate all follow with no other change). **`clear()` does not touch it** (critic: the boss recycle at EnemySystem.ts:212 calls `clear()`, which would free a broken boss while the bar still says broken); only `resetBreak()` at spawn clears it, at the same place as `breakBar.reset()`, so hold and bar never drift. `isActive('stun')` stays false (a break is not a stun: no stun resistance, no stun reapply rules).
5. **`src/enemies/Enemy.ts`:** `breakBar: BreakBar | null = null`, set only on the boss slot in `EnemySystem` next to `brain` (`new BreakBar(BREAK_BAR)`); in the spawn reset: `breakBar?.reset()` and `statuses.resetBreak()` next to `statuses.clear()`.
6. **`src/run/CombatSystem.ts`:**
   - `applyStatus`: after the inactive check, if `enemy.breakBar !== null` and `breakBar.fill(STATUS_TUNING.defs[status].breakPower, now)` returned true → `enemy.statuses.holdBroken(breakBar.brokenUntilMs)` and **always** `cancelSkill(enemy.brain!, now)` (critic: `EnemyMotion.setSkillVelocity` would otherwise dash the boss one more frame before `stepBoss` sees `held`; `cancelSkill` no-ops outside telegraph / act). Before `statuses.apply`, so an immune status fills.
   - `damageEnemy`: inside the existing `enemy.brain !== null` block (boss only, regular enemies pay nothing), after the shell factor, before the crit: `amount *= enemy.breakBar!.damageTakenFactor(nowMs, PUNISH_SKILL_IDS.has(tallyKey))`. Ticks are keyed by status id, so they never punish. The file is already ~350 lines: add no more than these few lines.
7. **`src/data/bosses.ts`:** `BOSS_NAMES: Readonly<Record<string, string>>` keyed by the boss enemy id (`goldenThiefBug`: "Golden Thief Bug", `boss`: "Stage 2 Boss"), read from the live boss's `def.id` (critic: not the stage, a hook-spawned boss may differ); a unit test checks every stage `bossId` has a non-empty name.
8. **`src/ui/BossBar.ts` (new, render only):** class with the HP bar (300 × 12, top 10, centred, red), break bar (300 × 5, top 24, yellow; white while broken), name text (centred, top 32, 14 px, same text style as the HUD); `update(visible, name, hpFraction, breakFraction, broken)` touches objects only when an input changed; `snapshot()` → `{ visible, name, hpFraction, breakFraction }`. Colours in `UI_COLORS` (`bossHp`, `breakFill`, `breakBroken`).
9. **`src/ui/Hud.ts`:** XP bar 160 × 8 at top 48, left 16; "Lv N" origin left at x 184, same row (vertically centred on the bar); owns a `BossBar`; `HudValues` gains `bossVisible`, `bossName`, `bossHpFraction`, `bossBreakFraction`, `bossBroken`; `HudSnapshot` gains `bossBar`. **`src/run/GameScene.ts` `refreshHud`:** fills those fields from `enemies.bossAlive()`, `boss.hp / boss.maxHp`, `boss.breakBar.fractionAt(now)` / `isBroken(now)`, `BOSS_NAMES[boss.def.id]` (no allocation: strings from data).
10. **`src/feel/BossLooks.ts`:** one "Break!" text created once (yellow, black stroke, depth above enemies), shown 1 000 ms above the boss when `boss.breakBar.brokenUntilMs` differs from the last seen value and is in the future (polled in `update`; critic: a stage jump resets `breaks` between frames), following the boss; hidden in `BossLooks.hide()`. **`src/feel/rules/statusLooks.ts`:** `StatusQuery` gains a required `isBroken(nowMs)`; `headIconFor` returns `stunStars` first while broken. Existing test fakes of `StatusQuery` gain the method (type-only change, list it for the owner).
11. **Test API:** `debug/testApi/state/bossState.ts` adds `breakBar: { value: valueAt(now), size, breaks, brokenUntilMs }` from the boss slot's bar (it keeps its last values after the boss dies; reset at the next spawn); `types.ts` the field and `hud.bossBar`; the hud state builder passes the snapshot.
12. **Docs (step 8 of the slice):** design-numbers new §: break bar table, Punish rule and list, HUD layout; bosses.md §2 "shown under the boss HP bar" → top-centre boss bar; code-overview: `breakBar.ts`, `BossBar.ts`, HUD layout.

No new pool (one text, three rectangles). **Bench:** log the number of breaks and Fire Walls per `goldenThiefBug*` run in perf.md (critic: breaks now cut the boss's skills, so check walls still fire). Hot paths touched: `damageEnemy` (one Set lookup + one multiply), `applyStatus` (one branch). Determinism: no RNG, lazy drain from run-clock times.

## Report
**Status:** DONE · **Date:** 2026-12-11

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/enemies/breakBar.test.ts, tests/unit/data/breakBar.test.ts, skills.test.ts (Punish ids), bosses.test.ts (names) "AC-1: …" | pass |
| AC-2 | tests/e2e/breakBar.spec.ts "AC-2: …" | pass |
| AC-3 | breakBar.spec.ts "AC-3: …" | pass |
| AC-4 | breakBar.spec.ts "AC-4: …" (Bash ×1.3, Pierce ×2.6, burn tick ×1.3) | pass |
| AC-5 | breakBar.spec.ts "AC-5: …" incl. two regressions (Break! text, empty drawn bar on the next boss); look | pass; look QA-checked |
| AC-6 | breakBar.spec.ts "AC-6: …" determinism; bench; balance | pass; bench p95 ≤ 3.0 ms; balance logged |

**Done vs plan:** as planned, plus: `state().boss.skill` reports a skill only in telegraph / act (a cancelled rush read `goldenRush` through recover); `state().boss.breakText` added for the QA regression; `hud.bossBar` fractions report the drawn fills (review); `HudValues.boss` is one reused `BossBarInput` (≤ 4 params rule).
**Problems:** critic (ready with fixes, 11 findings, all applied: AC-3 wording recover vs chase, break hold survives `clear()`, unconditional cancel, boss names by enemy id…). Two test problems (second page without the music stub; 1 HP boss died before the HUD showed it) fixed by test-author. QA MAJOR: "Break!" text hidden the same frame by `BossLooks.hide()` → regression test + fix. Review: stale drawn break fill on the next boss (important) → regression test + fix; 3 nits fixed (doc comments, param counts). Docs nit done in step 8.
**Open:** MINOR (QA): red boss HP bar has low contrast on the red stage 1 floor; level-up overlay said "Level 2" while the HUD showed "Lv 4" after a big XP grant (likely queued level-ups, pre-existing, not investigated). Not verified by hand: a break during the rush telegraph / dash (e2e AC-3 only), fresh bar after a game-over restart. Bench prints no break / wall counts. Balance: Knight bots identical to 16b, no bot ever breaks the GTB (phase 45). Owner to confirm the test changes listed in decisions.md (FRESH_HUD `bossBar`, `isBroken` fakes).
