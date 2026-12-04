# Slice 43b: crit, STR knockback, INT durations, Knight melee area and Enchant Blade, every-10 bonuses, phase close

Phase 43 (stats), second and last slice. Design: [classes/README.md](../classes/README.md) §6,
decision 2026-12-03 (Stats model), split in [43-stat-points-core-effects.md](43-stat-points-core-effects.md).
Effects keep counting `value − 1` points; the Wizard keeps `baseStats: null` (no stats, nothing here applies).

## Goal

Give every stat its second effect (STR knockback, INT durations, LUK crit with an RO-style burst),
the Knight its STR melee area and INT-scaled Enchant Blade, a visible bonus at every 10 in a stat,
then check Knight balance with a bot that spends points, run `bench` and soak, and close phase 43.

## Rules

| Item | Rule |
|---|---|
| Crit chance (LUK, all) | **+1 % per effective LUK point** (design doc's first guess was 0.5 %: open question 1). Knight base LUK 1 → 0 %. |
| Crit roll | Every skill `hit` that goes through `damageEnemy` rolls once on a new seeded stream `crits` (next fixed index). No roll when the chance is 0 (so neutral-stat and Wizard runs consume no RNG and stay identical). Ticks (burn, poison) and Death Bound's reflect never crit. |
| Crit damage | ×1.5 of the hit's damage (after STR, vulnerable as today: the ×1.5 is the last multiplier before the hit lands). The tally counts the crit amount. |
| Counter Attack | Its answer hit is a **sure crit** (RO): always ×1.5 (40 → 60 at L1), no roll, burst shown, counted as a crit. |
| Crit look | The damage number is drawn 1.3× larger with a pooled starburst image (temporary, yellow-orange, 4 points, ~28 px) behind it that pops in and fades with the number. One burst per pooled damage number (no new pool objects per hit). |
| STR knockback (all) | +2 % per effective STR point on every skill **push** distance (`knockbackPx`: Magnum Break, Brandish Spear, Ignition Break, Wind Cutter, Storm Blast landing blasts, line pushes, bounce/launch pushes). Taunt pulls (Provoke, Frenzy, Phantom Thrust) unchanged. Boss scale applies after. |
| INT durations (all) | +2 % per effective INT point on (a) every on-hit status a skill applies (stun, burn, slow, freeze, poison, vulnerable; not knockback, which has no duration) and (b) every `buff` kind self buff's active time (Endure, Frenzy). Boss duration scale applies after. Death Bound's reflect window, cooldowns and Tension Relax are not buffs and are unchanged. |
| Knight STR melee area | +2 % per effective STR point on `range` and `area` of skills with family `melee` (Bash reach, splash, Magnum Break / Wind Cutter radius, Bowling Bash, ...), as a bonus in the skill stat pipeline (additive with other range/area bonuses). |
| Knight INT Enchant Blade | Enchant Blade's flat +4 damage becomes **4 + 0.4 per effective INT point** (INT 11 → +8). Applies only while Enchant Blade is owned. |
| Every-10 bonus | Each full 10 of a stat's **value** (10, 20, 30 ...) adds one step: STR +4 % damage, AGI +4 % move speed, VIT +20 max HP, INT +4 % XP gain, DEX −4 % cooldown (cap kept), LUK +2 % crit chance. Same for every class with stats (class-specific steps later: open question 2). |
| Bonus visible | Reaching a step calls out `STR 10!` over the player (the existing call-out text, no 5 s gate for it). The pause view adds the step to that stat's line (e.g. `STR 10  +13.5% damage, +27% physical, +18% knockback · ★ +4% damage`). |
| Knight base effects | STR 5: +8 % knockback, +8 % melee range/area. INT 1, LUK 1: nothing. No step yet. |
| Balance bot | `npm run balance` gains `--stats <order>` (e.g. `str,vit,str,dex`): at each level-up overlay the bot spends banked points round-robin in that order while affordable, before picking a card. Default: no spending (old behaviour). |
| Test hooks | `state().stats.effects` adds `critChance`, `knockback`, `statusDuration`, `meleeArea`, `enchantBladeAdd`, and `steps` (per stat, 0..9). `state().combat` adds `crits` (count this run) and `lastCrit` (`{ sourceId, amount }` or null). No new commands. |
| Determinism | Knight seeded runs at base stats change (knockback, melee area). Neutral-stat Knight runs and Wizard runs unchanged (no crit roll at 0 %). |

## Acceptance criteria

- **AC-1 (crit):** Given a Knight with `setStats` LUK 31 (30 points + 3 steps → 36 %), when Bash hits for 30 s
  on seed 1, then `state().combat.crits` > 0 and every crit hit's amount is 1.5 × the non-crit
  hit; with LUK 1 `crits` stays 0, and two runs with the same seed give the same `crits`. Unit:
  `critChance(points)`, `rollsCrit(chance, roll)` boundary (roll < chance), ×1.5.
- **AC-2 (Counter Attack sure crit, look):** Given a Knight at neutral stats with Counter Attack and
  a forced block, then the answer deals 60 (40 × 1.5) at L1, `lastCrit.sourceId` is
  `counterAttack`, and the damage number shows the burst (manual/QA: burst and size readable,
  pool not exhausted in a 150-enemy crowd).
- **AC-3 (STR knockback, Knight melee area):** Given a Knight at neutral stats with STR 11
  (10 points), then Magnum Break's push is 40 × 1.2 = 48 px, Bash's reach 110 × 1.2 = 132 px and
  `effects.knockbackBonus` / `meleeAreaBonus` read 0.2; Provoke's pull distance is unchanged.
- **AC-4 (INT durations, Enchant Blade):** Given a Knight at neutral stats with INT 11 (10 points),
  then Bash L5's stun lasts 1000 × 1.2 = 1200 ms on a normal enemy (boss: × its scale after),
  Endure's buff lasts 2000 × 1.2 = 2400 ms; with Enchant Blade owned a spear skill hit gains
  4 + 0.4 × 10 = 8 flat (before the % bonuses), `effects.enchantBladeAdd` = 8.
- **AC-5 (every-10 bonuses):** Given a Knight with STR 9 and 2 points on the overlay, when STR is
  raised to 10, then `effects.steps.str` is 1, damage gains +4 % on top of the per-point bonus,
  `STR 10!` is called out, and the pause line shows the step. VIT 20 gives +40 max HP from steps
  (current HP raised the same); LUK 10 adds 2 % crit; DEX steps keep the 75 % cooldown cap.
- **AC-6 (balance, bench, soak, phase close):** `npm run balance -- circle|roam <1|2> smart --class knight --stats str,vit,str,dex`:
  roaming kills ≥ 531 (phase 42 low) and circling survives past 2:33 on both seeds (owner judges
  if not); `bench` p95 no worse than the last perf.md entry (knight scenario at base stats);
  `test:soak` green. Results in this spec's Report and `docs/perf.md`.

## Test plan

| AC | Unit | E2E | Manual / script |
|---|---|---|---|
| AC-1 | `progression/rules/stats` critChance + steps; crit roll and ×1.5 rule | LUK 31 vs LUK 1 Bash 30 s, `crits`, ratio of amounts; same seed twice | |
| AC-2 | sure-crit flag for Counter Attack | forced block (`applyStatus`/proc chance via `setSkills` L5 + spawn), `lastCrit` 60 | burst look (QA) |
| AC-3 | knockback scale, melee range/area modifiers | `setStats` STR 11: push distance, Bash reach in `state()` | |
| AC-4 | duration scale; Enchant Blade add | stun end time, Endure active time, spear hit damage | |
| AC-5 | steps per value; step effects | raise STR 9 → 10 on overlay; pause text; VIT 20 HP | call-out look (QA) |
| AC-6 | | | balance bot, bench, soak (main session) |

## Out of scope

Class-specific every-10 bonuses for other classes (their phases), Assassin crit damage, dodge,
crit on reflects or ticks, stat reset, spending outside the overlay, RO crit art (phase 40),
a spend SFX, rebalancing skill numbers (phase 45) unless AC-6 fails badly (then ask).

## Open questions

1. **Crit chance per LUK point: 1 %** (recommended: at 0.5 % a LUK build of 20 points gives 10 %,
   too weak for its cost; 1 % gives 20 %, and steps add 2 % per 10). Alternative: 0.5 % as in the doc.
2. **Every-10 steps all-class and generic** (recommended now; each class phase may add its own
   visible class step). Alternative: Knight-only steps (e.g. STR 10 → Bash splash).
3. **Crit ×1.5** fixed (recommended, as the design doc). Alternative: LUK also raises crit damage.
4. **Bot stat order** `str,vit,str,dex` for the balance check (recommended: the Knight's intended
   build). Alternative: compare two orders (STR/VIT vs DEX/AGI).

Approved by the owner 2026-12-03 with the recommended answers: crit +1 % per LUK point; every-10
steps all-class and generic; crit ×1.5 fixed; bot order `str,vit,str,dex`.

## Implementation plan

### Design

- **Crit lives in the one damage path.** `CombatSystem.damageEnemy` gets a 6th parameter
  `crit: CritMode` (`'roll' | 'sure' | 'never'`, new type in `run/rules/crit.ts`). Ticks pass
  `'never'`, projectile hits `'roll'`. `SkillHooks.hitEnemy(enemy, damage, sourceId, crit?)` defaults
  to `'roll'`; `CounterProcs` passes `'sure'` for the block answer (line ~180, Counter Attack and any
  proc that answers a block) and `'never'` for Death Bound's reflect (`hitAround`, line ~222).
  A `'roll'` draws `gameRng('crits').next()` only when the crit chance is > 0; a crit multiplies
  `rawAmount` by `CRIT.multiplier` (1.5, `data/stats.ts`) before vulnerable. `CombatSystem` keeps
  `critChance` (set by `setCritChance`, from the stat effects), `crits` and `lastCrit`
  (`sourceId`, amount; reused object) for `state().combat`.
- **Knockback and duration scaling live in GameScene's skill hooks, not in the kind modules.**
  `skillHooks().applyStatus` copies the caller's application into one GameScene-owned scratch
  `StatusApplication` (no allocation), multiplies `strength` by `1 + knockbackBonus` for
  `knockback`, and `durationMs` by `1 + statusDurationBonus` for a status whose def `usesDuration`,
  then calls `combat.applyStatus`. The `__test.applyStatus` hook calls combat directly, unscaled.
  **Pulls are not pushes:** a new hook `SkillHooks.pullEnemy(enemy, application)` applies the
  knockback status unscaled; `TauntPuller.pull` and `LineThruster.pushAlongThrust` with direction
  −1 (Phantom Thrust) use it. Every other knockback caller (cone, line push, nova, landing blasts,
  finisher, Bowling Bash launch and path pushes) keeps `applyStatus` and is scaled.
- **Buff durations:** `SkillHooks.buffDurationScale(): number` (1 + statusDurationBonus);
  `SelfBuffs.start` uses `skill.effect.durationMs × scale` (pulses restart with that end time).
- **Melee area:** `statSkillModifiers` adds `range` and `area` bonuses with filter
  `{ family: 'melee' }` = `meleeAreaBonus`. Implementer: list every `melee` skill's use of
  `range`/`area` in the report (expected: strike reach / splash, nova / cone radius, line length).
- **Enchant Blade INT:** passive evolution defs get `intDamageAddPerPoint: number` (0 for all but
  Enchant Blade 0.4). `EvolutionTracker.passiveEffects(intPoints)` adds `intDamageAddPerPoint ×
  intPoints` to the `add` of each of that evolution's skill modifiers that already has an add > 0
  (both Enchant Blade rows). `PassiveSystem.apply` passes `statEffects.intPoints`; the Wizard's 0
  changes nothing. Exposed as `effects.enchantBladeAdd` = 4 + add when owned, else 0 (state only).
- **Steps:** `statEffects` computes `steps[stat] = floor(value / STAT_STEP.every)` and folds each
  step's value into the existing fields (damageBonus, moveSpeedBonus, maxHpAdd, xpGainBonus,
  cooldownReduction, critChance). New fields: `knockbackBonus`, `statusDurationBonus`,
  `critChance`, `meleeAreaBonus`, `intPoints`, `steps`. `NO_STAT_EFFECTS` all 0.
- **Call-out:** `GameScene.spendStat` compares `effects.steps[id]` before and after a raise; on an
  increase calls `skills.castLooks.showText('STR 10!', nowMs)` (new, ungated, same text object).
- **Crit look:** `DamageNumberSystem.show(..., crit: boolean)`; each pooled slot owns one hidden
  burst `Image` (texture `damageCritBurst`, generated with the other procedural textures, 4-point
  star ~28 px, `0xffb030`) at depth just below its number; a crit shows it, scales the number by
  `CRIT.numberScale` 1.3 and fades the burst with the number's alpha; release hides it. No new pool.

### Files

| File | Change |
|---|---|
| `src/data/stats.ts` | `STAT_PER_POINT` + `strKnockback 0.02`, `intDuration 0.02`, `lukCrit 0.01`; `STAT_STEP` (every 10: str 0.04, agi 0.04, vit 20, int 0.04, dex 0.04, luk 0.02); `KNIGHT_STAT_BONUS` + `strMeleeArea 0.02` (`NO_CLASS_BONUS` 0); `CRIT` (multiplier 1.5, numberScale 1.3, burst size/colour) |
| `src/progression/rules/stats.ts` | types + `statEffects` (steps, new fields) + `statSkillModifiers` melee range/area |
| `src/run/rules/crit.ts` (new) | `CritMode`, `rollsCrit(chance, roll)` (roll < chance), `critAmount(amount, multiplier)` |
| `src/shared/rng.ts` | stream `'crits'` (next fixed index) |
| `src/run/CombatSystem.ts` | crit parameter, chance, counters, number flag |
| `src/feel/DamageNumberSystem.ts`, `DamageNumber.ts`, texture generation | crit burst and scale |
| `src/skills/kinds/skillKind.ts` | `hitEnemy` crit arg, `pullEnemy`, `buffDurationScale` |
| `src/run/GameScene.ts` | hook scaling with scratch application, crit chance on stat change, step call-out. GameScene is 551 lines: put the hook building in a new `src/run/skillHooks.ts` (`createSkillHooks(parts)`) rather than growing it |
| `src/skills/kinds/proc/CounterProcs.ts` | `'sure'` / `'never'` |
| `src/skills/kinds/tauntPull.ts`, `line/LineThruster.ts` | pulls via `pullEnemy` |
| `src/skills/kinds/buff/SelfBuffs.ts` | scaled buff time |
| `src/data/evolutions.ts`, `src/progression/EvolutionTracker.ts`, `PassiveSystem.ts` | Enchant Blade INT add |
| `src/skills/CastLooks.ts` | `showText(text, nowMs)` |
| `src/ui/rules/statText.ts`, `PauseScene.ts` | new effect lines and `· ★ …` steps |
| `src/debug/testApi/state/*`, `types.ts` | `stats.effects` new fields, `combat.crits` / `lastCrit` |
| `scripts/balance-probe.mjs` | `--stats <order>` round-robin spending (index kept across overlays; stops at the first unaffordable stat) before the card pick |
| `docs/design-numbers.md` §27 | new numbers |

### Order

1. Rules + data (stats, crit, steps, Enchant Blade add) with unit tests green.
2. Combat crit + rng stream + Counter/Death Bound modes + damage number look.
3. Hook scaling (`skillHooks.ts`), pulls, buff durations, melee area.
4. Steps call-out, pause text, state fields.
5. Balance-probe `--stats`. Main session runs AC-6 (balance, bench, soak).

### Risks

- Knight seeded e2e at base stats (not neutral) may shift (STR 5 knockback/area): only specs that
  already use base stats (characterSelect, stats.spec) — fix the test setup per the 43 rule, never
  an assertion without asking.
- Crit roll inside the damage path is per hit (hot): no allocation, one branch when chance is 0.
- Mutating a caller's application was the bug class from slice 42 (TauntPuller owns its own): the
  scratch copy avoids it.

### Plan amendments (critic, 2026-12-03)

These win over the plan above where they differ.

1. **Launch paths use the scaled distance.** New hook `SkillHooks.pushScale(): number`
   (1 + knockbackBonus). `StrikeLaunch.collectPath` uses `launchDistancePx × pushScale × bossScale`,
   so Bowling Bash / Storm Blast paths match the scaled launch. Test: STR 11 → path length × 1.2.
2. **Sure crit is data-driven, Counter Attack only.** `SkillProc.sureCrit: boolean` (true on
   `counterAttack`, false elsewhere; validation: only on `contactHit` procs). `CounterProcs.tryBlock`
   passes `'sure'` if `proc.sureCrit`, else `'roll'` (Death Bound's block answer rolls); the reflect
   (`hitAround`) passes `'never'`.
3. **Lazy reads, no new listener.** `StatSystem.onChange` keeps its one listener (passives).
   `CombatParts.critChance: () => number` and the hooks' `pushScale` / `buffDurationScale` /
   status-duration scale read `this.stats.effects` lazily, so first apply and `setStats` overrides
   are covered with no extra wiring.
4. **State names.** `state().stats.effects` = `StatEffects` with the new fields `knockbackBonus`,
   `statusDurationBonus`, `critChance`, `meleeAreaBonus`, `intPoints`, `steps` (record of the 6 ids),
   plus `enchantBladeAdd` added in the state builder (4 + 0.4 × intPoints when Enchant Blade is
   owned, else 0), not in `StatEffects`. New top-level `state().combat`: `{ crits, lastCrit,
   lastPush, lastStatus }`: `lastCrit { sourceId, amount } | null`, `lastPush { strengthPx } | null`
   and `lastStatus { status, durationMs } | null` recorded in the scaling hook **after** scaling
   (reused objects, scalars only). The spec's AC names follow these.
5. **AC-1 test shape.** LUK 31 = 36 %. Loadout Bash only, pickup off (`setPickup`), one level-up
   avoided; assert `damage[bash].total ≈ (hits − crits) × d + crits × 1.5 d`; determinism = two page
   loads with the same seed (restarts do not reseed).
6. **AC-3 / AC-4 observable:** push strength via `combat.lastPush`, stun duration via
   `combat.lastStatus` (use `setSkills` with the status forced, or many hits until one lands), Endure
   via `buffs[].untilMs − elapsedMs` on its first active frame, Bash reach via `skills[].range`.
   Pure `scaledApplication(source, target, isKnockback, usesDuration, pushScale, durationScale)` in
   `run/rules/statusScaling.ts` with unit tests (writes into the target, no allocation).
7. **Crit number stays crisp (decision 101).** No 1.3× scale of the 1:1 font: generate a second
   digit RetroFont at ~1.3× cell size at boot (`damageFontCrit`) and switch the slot's font on a crit
   (back on a non-crit reuse). The 1:1 regression test must keep passing for both fonts.
8. **Pause line format (exact).** `{ID} {value}  {parts}` with parts joined by `, `, then
   ` · ★ {step part}` when steps > 0 (step part = the steps' total of the stat's main effect, e.g.
   `★ +4% damage`). Parts per stat (Knight; a part with value 0 is still shown for the Knight's
   class bonuses, matching slice 43):
   - STR: `+9% damage, +18% physical, +12% knockback, +12% melee area`
   - AGI: `+X% speed` · VIT: as slice 43 · INT: `+X% XP, +X% durations` · DEX: as slice 43 ·
     LUK: `+X% pickup, +X% crit`
   Existing exact-line assertions (`tests/e2e/stats.spec.ts` ~620, ~653; `tests/unit/ui/statText.test.ts`)
   change because the format changes: **intended spec change, listed to the owner at plan approval.**
9. **`statEffects(values, perPoint, classBonus, step)`**: the step table is a parameter (rules don't
   import data).
10. **Enchant Blade add builds new modifier objects** at pick time (`{ ...row, add: row.add + extra }`);
    `EVOLUTIONS` is never mutated.
11. **Crit order:** roll after the `isRunEnded() || !enemy.active` guard; ×1.5 after
    `damageTakenMultiplier` (the last multiplier, as the spec says).
12. **Stat call-out holds:** `CastLooks.showText` text keeps the call-out for its lifetime; skill
    call-outs skip while it shows. AC-5's test steps after closing the overlay, then reads `callOut`.
13. **Crit bursts:** parallel `Image[]` beside the number slots; a non-crit reuse hides the burst;
    `update()` moves each visible burst with its number (drift, hop, alpha).
14. **Bench:** also run the Knight scenario with `setStats` LUK 31 once (crit rolls and bursts) and
    log both in perf.md (main session, AC-6).
15. **Scope decisions:** every skill-applied status is scaled by INT, including Frenzy/Provoke pulse
    marks (the spec says every status a skill applies). Melee area changes only `range` / `area`
    stats: Storm Blast's landing radius and Death Bound's reflect radius (def fields) stay. Card text
    and `skills[].effectDurationMs` show unscaled values. Docs: `classes/README.md` §6 (LUK 1 %,
    steps per value), `design-numbers.md` §27, `decisions.md`.

## Report
**Status:** DONE · **Date:** 2026-12-03

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/run/crit.test.ts, progression/statsEffects43b.test.ts, tests/e2e/statsEffects.spec.ts "AC-1: …" | pass |
| AC-2 | tests/unit/skills/sureCrit.test.ts, counterAttack.test.ts, tests/e2e/statsEffects.spec.ts "AC-2: …", counter.spec.ts | pass; crit look: QA checked (Counter burst not seen by eye) |
| AC-3 | statsEffects43b.test.ts, run/statusScaling.test.ts, statsEffects.spec.ts "AC-3: …" (incl. launch path) | pass |
| AC-4 | statsEffects43b.test.ts, statsEffects.spec.ts "AC-4: …" | pass |
| AC-5 | statsEffects43b.test.ts, ui/statText.test.ts, statsEffects.spec.ts / stats.spec.ts "AC-5: …" | pass; call-out: QA checked |
| AC-6 | balance bot, bench, soak (main session) | pass: circle survives 5:00 (seeds 1, 2; was 2:32 / 3:14), roam 860 / 694 kills (≥ 531); bench p95 ≤ 1.5 ms; soak 3/3 |

`npm run verify`: 1823 unit, 1022 e2e passed (after review fixes). QA: SHIP, no BLOCKER/MAJOR. Review (high): 6 nits, no bugs.

**Done vs plan:** as planned with the critic amendments. Hook building moved to `run/skillHooks.ts` (GameScene still 555 lines). `passiveEffects(intPoints = 0)` default kept for an older test; a missing `sureCrit` validates as false; the stat call-out is not counted in `callOutCount`; `lastStatus` records non-knockback statuses, `lastPush` knockback, both only when applied. Bench gained a `knightCrit` scenario (LUK 31).
**Problems:** critic: 15 findings applied (launch path scale, sure crit data-driven Counter Attack only, lazy stat reads, state names, crisp second font per decision 101, exact pause format). 7 existing tests contradicted the approved spec (pause format, VIT steps, Counter 60, STR knockback, NO_STAT_EFFECTS shape) and 1 new test had a step miscount (VIT 19→20 = +26): updated by test-author as intended spec changes. Review: `lastStatus`/`lastPush` recorded on immune → applied only; `EVOLUTIONS` readonly restored; code-overview updated. Rejected: 6-parameter `scaledApplication` (test-fixed signature), Frenzy pulse scaling (amendment 15), call-out on resume (amendment 12).
**Open:** QA MINORs in roadmap Ideas (`-0%` at stat 1, thin burst in crowds, narrow-window pause not checked, `strikes.launched` 0 once). Crit chance uncapped (LUK 99 = 116 %), noted for phase 45. Bench prints no crit count. GameScene over the soft size limit.
