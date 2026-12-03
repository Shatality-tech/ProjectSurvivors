# Slice 43: stat points, class base stats, core stat effects

Phase 43 (stats). Design: [classes/README.md](../classes/README.md) §6, decision 2026-12-03 (Stats
model). Phase split:

- **43 (this slice):** the stat model (values, rising cost, points per level-up, banking), class
  base stats, the stat row on the level-up overlay, the every-class effects that map onto existing
  modifiers (STR damage, AGI speed, VIT HP + regen, INT XP gain, DEX cooldowns, LUK pickup radius),
  the Knight's STR and VIT bonuses, a read-only stats view on the pause screen.
- **43b:** crit (LUK chance, ×1.5, RO crit burst behind the number; Counter Attack's sure crit),
  STR knockback, INT status and buff duration, Knight STR `melee` area and INT on Enchant Blade,
  the visible bonuses at every 10 points, Knight balance bot, `bench`, soak, phase close.

## Goal

Each level-up gives the Knight one stat point to spend on STR/AGI/VIT/INT/DEX/LUK on the level-up
overlay (or bank), with RO's rising cost, so builds get class flavour without one dump stat.

## Rules

| Item | Rule |
|---|---|
| Stats | `str`, `agi`, `vit`, `int`, `dex`, `luk`, integer values 1..99. |
| Class base stats | `CharacterDef.baseStats`. Knight: STR 5, AGI 2, VIT 5, INT 1, DEX 2, LUK 1. Wizard: `null` = no stats until phase 21 (no points, no row, no effects; keeps Swiftness/Might/Haste/Magnet). |
| Effective points | A stat's effects count `value − 1` (RO's minimum 1 is "nothing"), so a class at all 1s plays exactly as today. |
| Points | +1 point per level gained, banked at the moment of the level gain (a multi-level XP gain banks several; `?level=N` banks N − 1). Unspent points stay banked for the run. |
| Cost | Raising a stat from value v costs 1 point if v < 10, 2 if 10 ≤ v < 20, 3 if v ≥ 20 (RO-style). A raise needs points ≥ cost; at 99 no raise. |
| Where to spend | Only on the level-up overlay. Spending does not close it; picking a card does (remaining points stay banked). |
| Overlay row | Under the cards: `Points: N` and 6 buttons `STR 5` with the next cost below (`+1`, `+2`, `+3`); a button the player can't afford is dimmed and does nothing. Click, or keys **5 6 7 8 9 0** for STR AGI VIT INT DEX LUK (1–4 stay the cards, R/B reroll/banish). One stat raise per key press; key repeats ignored. Hidden for a class without stats. |
| STR (all) | +1.5 % damage per effective point, every skill, in the skill stat pipeline (additive with Might, masteries, evolutions). |
| AGI (all) | +1.5 % move speed per effective point, additive with Swiftness, Peco Peco Ride, Dragon Training. |
| VIT (all) | +6 max HP and +0.1 HP/s regen per effective point. Raising max HP raises current HP by the same amount. Regen adds to Increase HP Recovery's (Tension Relax's ×3 includes it). |
| INT (all) | +2 % XP gained per effective point: each gem's XP × (1 + 0.02 × points); the fraction carries to the next gem (XP stays integer in `progression`). |
| DEX (all) | −1.5 % cooldown per effective point, every skill, additive with Haste / Two-Hand Quicken; the existing 75 % cap applies. |
| LUK (all) | +5 % gem pickup radius per effective point, additive with Magnet. |
| Knight STR | +3 % damage per effective point for `physical` skills (on top of the all-class 1.5 %). |
| Knight VIT | −0.3 contact damage per effective point, flat, after the multipliers (class DEF 0.75, Endure, Frenzy): `min(x, max(1, x − cut))` with x = base × multipliers, so the cut never takes a hit below 1, a hit already below 1 (weakened) is unchanged and a 0 stays 0. Death Bound reflects the raw hit as before. |
| Pause view | The pause overlay lists the 6 stats (`STR 7`), `Points: N` and one effect line per stat with its current totals (e.g. `STR 7  +9% damage, +18% physical`). Read-only. Hidden for a class without stats. |
| Test hooks | `__test.spendStat(id)`: as the overlay button (only while the level-up overlay is open, else Error; RangeError for an unknown id; returns false if unaffordable). `state().stats`: `{ enabled, values, points, nextCost, effects }` (`effects`: damage, physical damage, move speed, max HP add, regen add, XP gain, cooldown, pickup radius, contact cut). |
| Determinism | No RNG. Wizard seeded runs unchanged. Knight seeded runs change (base stats). |

Starting Knight (effective STR 4, AGI 1, VIT 4, DEX 1): +18 % physical damage, +1.5 % speed, +24 max
HP (164), +0.4 HP/s, −1.5 % cooldowns, −1.2 contact damage per hit.

## Acceptance criteria

- **AC-1 (cost and banking):** Given a Knight with 3 banked points and STR 9, when STR is raised,
  then STR is 10 and 2 points remain; the next STR raise costs 2 (points 0), and with 1 point a
  cost-2 raise is refused (values unchanged, `spendStat` returns false). A stat at 20 costs 3.
  A Knight that gains 3 levels from one XP grant has 3 banked points.
- **AC-2 (overlay):** Given the level-up overlay is open with 2 points, when the player presses 5
  then clicks VIT, then STR +1, VIT +1, points 0, the overlay stays open; picking a card closes it
  and the 0 points stay. With 0 points the 6 buttons are dimmed and keys 5–0 do nothing.
- **AC-3 (every-class effects):** Given a Knight on neutral stats (`setStats` all 1s), when STR,
  AGI, VIT, INT, DEX and LUK are each raised by 1 (effective 1), then, against the class base
  value (`base × (1 + perPoint × effective)`): a non-physical skill's damage gains 1.5 % (STR); move speed ×(1 + 0.015);
  max HP +6 and current HP +6, regen +0.1 HP/s; a 10-XP gem gives 10 × (1 + 0.02 × INT points),
  fraction carried (e.g. INT 6 = 5 points: two 5-XP gems give 5 then 6, total 11); every skill's
  cooldown −1.5 % (cap kept); pickup radius +5 %. Values combine additively with the passives.
- **AC-4 (Knight bonuses):** Given a Knight at base stats, then Bash's damage is base × (1 + 0.18)
  (no passives), max HP 164, and a walker contact hit (8) deals 8 × 0.75 − 1.2 = 4.8; with VIT 40
  it deals 1 (floor), and Death Bound still reflects 8.
- **AC-5 (Wizard unchanged):** Given the Wizard, then `state().stats.enabled` is false, the
  overlay shows no stat row, level-ups bank no points, and a seeded Wizard run (seed 1, 60 s)
  matches the pre-slice state (kills, level, HP, XP).
- **AC-6 (pause view):** Given a Knight with STR 7 and 2 banked points, when Esc pauses, then the
  pause overlay shows the 6 stats, `Points: 2` and `STR 7  +9% damage, +18% physical`.

## Test plan

| AC | Unit | E2E | Manual |
|---|---|---|---|
| AC-1 | `progression/rules/stats` cost, raise, refusal, banking | `spendStat` after a 3-level grant | |
| AC-2 | | key 5 + VIT click on the overlay; card pick keeps points; dimmed at 0 (`state().levelUp.stats`) | look of the row (QA) |
| AC-3 | effect function: each stat's modifiers; INT carry | one raise per stat, read `state().stats.effects` and player speed / max HP / pickup | |
| AC-4 | contact damage with flat cut and floor; Knight physical bonus | Knight base: Bash damage, max HP, walker hit | |
| AC-5 | `stats: null` gives neutral effects | Wizard seed 1 for 60 s vs fixed snapshot | |
| AC-6 | effect line text | pause and read `state().pause.stats` text | layout (QA) |

## Out of scope

43b items above (crit, knockback, durations, melee area, Enchant Blade INT, every-10 bonuses,
balance, bench, soak). Spending outside the level-up overlay, a stat reset, stats for other
classes (their phases), stat-based card text.

## Open questions

1. **Effects from `value − 1`** (recommended: a class at all 1s is today's game; Knight base 5/2/5/1/2/1 starts
   ~+18 % physical damage and 164 HP). Alternative: count the full value.
2. **Keys 5–0** for the stats (WASD/QWE would spend points for a player still holding a move key
   when the overlay opens). Alternative: click only.
3. Points banked at the level gain (so the first of several queued overlays shows them all), or one per overlay?
   Recommended: at the gain.

Approved by the owner 2026-12-03 with the recommended answers: effects count `value − 1`; keys 5–0
(and click); points banked at the level gain.

## Implementation plan

### Test isolation for existing Knight specs

Knight base stats change the numbers 26 Knight e2e specs assert (140 HP, Bash damage, cooldowns,
speed). New hook `__test.setStats(values | null)`: a run override (in `run/runOverrides.ts`, like
`setSkills`; survives restarts; `null` = the class's own base stats) that replaces the base stats
and re-applies effects at once. The Knight start helpers (`helpers/knightKit.ts` `openKit`,
`helpers/union.ts` `openKnight`, `helpers/spear.ts` `openSpearRun`, `helpers/bash.ts` `openClass`
when `character === 'knight'`, and any spec that opens `class=knight` directly and asserts exact
numbers) call `setStats(all 1s)` right after ready, so every existing assertion stays unchanged.
Only `characterSelect.spec.ts` AC-2 (Knight 140 HP from the menu) changes to 164: it tests the
menu start, which now includes base stats (the test-author flags the exact lines; the owner
approved the base stats). Applying values live: `Health.setMaxHp` raises current HP by a positive
delta and only clamps on a negative one.

### Files

| File | Change |
|---|---|
| `src/progression/rules/stats.ts` (new, no Phaser/data) | `StatId` (`'str' \| 'agi' \| 'vit' \| 'int' \| 'dex' \| 'luk'`), `STAT_IDS` (that order), `StatValues = Readonly<Record<StatId, number>>`. `StatCostTable { thresholds: readonly number[]; costs: readonly number[]; maxValue }` and `statRaiseCost(value, table): number \| null` (null at max). `StatSheet` (class): constructor(base, table) validates integers 1..max; `values` (read-only view), `points`, `bank(levels)` (RangeError unless integer ≥ 0), `nextCost(id)`, `raise(id): boolean` (false if unaffordable or at max; no change), `setValues(values)` (test override; keeps points). `StatPerPoint` / `ClassStatBonus` types and `statEffects(values, perPoint, classBonus): StatEffects` from effective points `value − 1`: `damageBonus`, `physicalDamageBonus`, `moveSpeedBonus`, `maxHpAdd`, `hpRegenAdd`, `xpGainBonus`, `cooldownReduction`, `pickupRadiusBonus`, `contactDamageCut`. `NO_STAT_EFFECTS` (all 0) for a class without stats. `statSkillModifiers(effects): StatModifier[]` (damage all, damage `{ damageType: 'physical' }`, cooldown all as negative bonus). Allocates (pick time only). |
| `src/progression/rules/xpGain.ts` (new) | `XpGain` class: `setBonus(fraction)`, `apply(amount): number` = floor(amount × (1 + bonus) + carry), keeps the fraction as carry; integer amounts only; no allocation. `reset()`. |
| `src/data/stats.ts` (new) | `STAT_COST` (thresholds [10, 20], costs [1, 2, 3], max 99), `STAT_PER_POINT` (str damage 1.5 %, agi speed 1.5 %, vit HP 6 + regen 0.1, int XP 2 %, dex cooldown 1.5 %, luk pickup 5 %), `KNIGHT_BASE_STATS` (5/2/5/1/2/1), `KNIGHT_STAT_BONUS` (physical damage 3 % per STR, contact cut 0.3 per VIT), `NO_CLASS_BONUS`, `STAT_KEYS` / labels (`STR`…), the stat row layout numbers. Numbers also in design-numbers (new section). |
| `src/data/characters.ts` | `CharacterDef.baseStats: StatValues \| null` (Wizard null, Knight `KNIGHT_BASE_STATS`), `statBonus: ClassStatBonus`. |
| `src/player/rules/health.ts`, `Player.ts` | `Health.setMaxHp(newMax)` (RangeError unless finite > 0; current += max(0, delta), then min(newMax); a dead player stays at 0). |
| `src/player/rules/defense.ts` | `contactDamageTaken(base, factor, flatCut)` = `min(base × factor, max(1, base × factor − flatCut))` (no flat cut → exactly today's value; never raises a hit). Keep `contactDamageFactor`. |
| `src/run/CombatSystem.ts` | Dep `contactDamageMultiplier(nowMs)` becomes `contactDamage(baseDamage, nowMs): number` (final damage); reflect still gets `baseDamage`. |
| `src/progression/StatSystem.ts` (new) | Owns the `StatSheet` (or none for `baseStats === null`), the `XpGain`, current `StatEffects`. `enabled`, `bank(levels)`, `raise(id)`, `setBaseOverride(values \| null)`, `effects`, `onChange(listener)` hook to `PassiveSystem.setStatEffects`. Disabled: `bank` and `raise` are no-ops/false, effects `NO_STAT_EFFECTS`. |
| `src/progression/PassiveSystem.ts` | `setStatEffects(effects)` stores and re-applies. `apply()`: speed × (multiplier + evolution bonus + `moveSpeedBonus`); skill modifiers append `statSkillModifiers`; pickup × (multiplier + `pickupRadiusBonus`); regen + `hpRegenAdd`; `player.setMaxHp(character maxHp + maxHpAdd)`. With `NO_STAT_EFFECTS` every value is bit-identical to today (append zero modifiers is fine: `x + 0`). |
| `src/progression/ProgressionSystem.ts` | Takes `StatSystem`; `addXp` banks `levelsGained` before rolling. |
| `src/run/GameScene.ts` | Create `StatSystem` before `PassiveSystem` (no pool, no RNG: creation order otherwise unchanged); apply the override from `runOverrides`; gem XP goes through `stats.xpGain.apply` (the `grantXp` hook and `?level=N` do not); contact dep uses `contactDamageTaken(base, factor, effects.contactDamageCut)`; `spendStat(id): boolean` (Error unless paused for level-up), refreshes the HUD and emits `stats-changed` on `game.events`. |
| `src/ui/StatRow.ts` (new) | The overlay row: `Points: N` + 6 buttons (label `STR 5`, cost `+1` under it), dimmed when unaffordable; click → `game.spendStat`; `snapshot()` for `state()`. Placed below the cards and the reroll/banish bar, inside 960×540 (about 6 × 100 px buttons, 12 px gap, centred). Not created for a class without stats. |
| `src/ui/LevelUpScene.ts` | Builds the `StatRow`; keys FIVE SIX SEVEN EIGHT NINE ZERO (repeat ignored) → `spendStat`; redraws the row on `stats-changed`; unbinds on shutdown like the other listeners. Spending does not count as the frame's card action. |
| `src/ui/rules/statText.ts` (new) | `formatStatLabel(id, value)`, `formatStatCost(cost)`, `formatPoints(n)`, `formatStatEffectLine(id, value, effects)` (e.g. `STR 7  +9% damage, +18% physical`, `AGI 3  +3% speed`, `VIT 5  +24 HP, +0.4 HP/s, -1.2 hit damage`, `INT 1  +0% XP`, `DEX 2  -1.5% cooldowns`, `LUK 1  +0% pickup`; percentages to at most one decimal, no trailing `.0`; Knight bonus parts only when non-zero). |
| `src/ui/PauseScene.ts` | Below the resume hint: `Points: N` and the 6 effect lines (16 px monospace), only when stats are enabled; `statLines()` for `state()`. |
| `src/debug/testApi/*` | `spendStat(id)` (RangeError for unknown id, Error when no level-up overlay), `setStats(values \| null)` (RangeError unless 6 integers 1..99); `state().stats` `{ enabled, values, points, nextCost, effects }`; `state().levelUp.stats` (row snapshot or null); `state().pause.stats` (lines or null; add `pause` if missing). |
| `docs/design-numbers.md` | New section "Stats (phase 43)" with the tables above. |

### Order

1. `rules/stats.ts`, `rules/xpGain.ts`, `defense.ts`, `health.ts` + unit tests (AC-1, AC-3, AC-4 rules, AC-5 neutral).
2. `data/stats.ts`, `characters.ts`, `StatSystem`, `PassiveSystem`, `ProgressionSystem`, `CombatSystem`, `GameScene` wiring, hooks + state.
3. `setStats` in the Knight helpers; run the full e2e suite to confirm existing specs are unchanged.
4. `StatRow`, `LevelUpScene` keys, `statText`, `PauseScene`.

### Risks

- Wizard determinism: no new RNG, no new pool, effects are `+ 0`; AC-5 checks a 60 s seeded run
  against a snapshot taken before the change (the test-author records it from `main`).
- Seeded Knight runs change; bench `knight` scenario changes (no assertion on numbers expected).
- `LevelUpScene.ts` is 264 lines: the row lives in `StatRow.ts` to stay under the file limit.

### Plan amendments (critic, 2026-12-03)

1. **Existing specs on neutral stats** (owner question pending, recommended): every pre-existing
   e2e spec that boots the Knight calls `setStats` all 1s right after ready (through its helper
   or directly), so its assertions stay unchanged. Files: acquisition, audio, bash, bench, bounce,
   bowlingBash, callOut, castCircle, classPassives, classPool, cone, counter, damageTable,
   deathBound, dragonBreath, endure, evolution, feel, frenzy, ignitionBreak, knightEvolutions,
   knightRework, levelUpLayout, line, magnumBreak, magnumBreakRo, passiveLooks, pierce, pierceLine,
   provoke, rerollBanish, skillVisuals, slotCaps, sonicWave, startLevel, statusLooks, statuses,
   stormBlast, twoHandQuicken, windCutter (`.spec.ts`). Rule for any pre-existing spec that goes
   red: add `setStats(neutral)` before its first step; never touch an assertion. The only
   assertion edits allowed: `characterSelect.spec.ts` lines ~170 (maxHp 140 → 164), ~171 (speed
   150 → 152.25), ~249 (Knight 140 → 164), ~263 (140 → 164): those test the real menu / `class=`
   start, which now includes base stats. Only AC-4, AC-6 and characterSelect check shipped base
   stats.
2. **`setStats` on a class without stats** (`baseStats: null`): ignored, `enabled` stays false
   (overrides last the page load; bench switches classes).
3. **First apply:** after `StatSystem` and `PassiveSystem` exist, GameScene calls
   `passives.setStatEffects(stats.effects)` once, only for an enabled class (the Wizard's start
   path stays literally unchanged: no extra `setModifiers` at frame 0). The `onChange` hook is
   wired after both exist.
4. **Physical:** `effects.physicalDamageBonus` is the Knight-only part (3 % × effective STR); the
   pipeline adds `damageBonus` (1.5 % × effective) on top, so Bash at base = ×(1 + 0.06 + 0.12) =
   ×1.18. The pause line shows them separately (`+9% damage, +18% physical` at STR 7). Tests use
   `toBeCloseTo` for float sums.
5. **XpGain in integer maths:** `total = amount × (100 + 2 × points) + remainder; gained =
   floor(total / 100); remainder = total % 100` (per-point percent from data as an integer).
   Applying it to the per-frame sum of `GemSystem.collect()` is exactly equal to per gem (doc
   comment says so).
6. **Menu card:** shows the run's starting values after base stats (Knight `HP 164 · Speed 152`,
   speed rounded), via the same `statEffects`; Wizard unchanged.
7. **Contact:** function name `contactHitDamage(base, factor, flatCut)` (not `contactDamageTaken`,
   which is the class field).
8. **Keys 5–0** use the same `pauseState.reason !== 'levelUp'` guard as the card keys (a replayed
   key after the closing pick is ignored, never throws). Click does the same.
9. **Health** is an interface + factory: add `setMaxHp` to the interface, `maxHp` becomes a `let`.
   At HP 0 a spend still changes maxHp; HP stays 0.
10. **`stats-changed`** is emitted on the GameScene's own `events` (as `choices-changed`).
11. **Layout:** cards y 180–360, reroll/banish bar ~388–410; the stat row goes in y 420–530: `Points:`
    at y 432, buttons centred at y 485 (label + cost, 2 lines, 44 px tall). Exact numbers in
    `data/stats.ts`; `levelUpLayout.spec.ts` gets a bounds check (row inside the canvas, no
    overlap with the bar), exposed as `state().levelUp.stats.bounds`.
12. **AC-5 snapshot:** the 60 s Wizard run picks cards deterministically (`pickUpgrade(0)` each
    level-up); the test-author records the snapshot on the pre-change build (current `main`,
    `npm run build` before any `src/` change).

## Report
**Status:** DONE · **Date:** 2026-12-03

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/progression/stats.test.ts, tests/e2e/stats.spec.ts "AC-1: …" (7) | pass |
| AC-2 | tests/e2e/stats.spec.ts "AC-2: …" (8), levelUpLayout.spec.ts stat row bounds | pass; look: QA checked |
| AC-3 | tests/unit/progression/stats.test.ts, xpGain.test.ts, tests/e2e/stats.spec.ts "AC-3: …" (10) | pass |
| AC-4 | tests/unit/player/contactHitDamage.test.ts, healthSetMaxHp.test.ts, tests/e2e/stats.spec.ts "AC-4: …" (5) | pass |
| AC-5 | tests/e2e/stats.spec.ts "AC-5: …" (3; Wizard seed 1 60 s snapshot recorded on 760a7ab) | pass |
| AC-6 | tests/unit/ui/statText.test.ts, tests/e2e/stats.spec.ts "AC-6: …" (4) | pass; layout: QA checked |

`npm run verify`: 1757 unit, 986 e2e passed. QA: SHIP, no BLOCKER/MAJOR.

**Done vs plan:** points are banked in `GameScene.grantXp` (level after − before), not in `ProgressionSystem` (its 4-argument constructor is fixed by unit tests). Move speed is `base × (mult + evo) + base × statBonus` (exact 152.25). `setStats` on a class without stats is not stored. `StatRow` owns the stat keys, spend guard and redraw; a 0.85-alpha band sits behind the row.
**Problems:** critic: 13 findings applied (Knight specs on neutral stats via `setStats`, first apply, integer XP maths, physical split, menu card, key guard, layout). 4 e2e failures after implementation were test bugs (Swiftness not offered to the Knight → Peco Peco Ride; Esc dropped right after a pick → one step; characterSelect restart death step 8000 → 12000 ms). Review nits: stale row/pause after a grant (now `stats-changed`), LevelUpScene 306 → 275 lines, duplicate design-numbers section removed, docs/hook list updated. QA MINOR: HUD lists showing through the row → band.
**Open:** QA's test-mode double spend not reproduced by the implementer (timeStamp guard added anyway). Band behind the row not checked by eye. 4-card evolution layout with the row not seen by QA (geometry + bounds test only). LevelUpScene 275 lines (soft limit 250). No SFX on spending a point. Overlay title "Level 2" during multi-level grants is the existing Ideas item.
