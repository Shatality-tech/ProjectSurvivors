# Slice 19e: first union (Frenzy), Ignition Break, Death Bound

## Goal

Add the Knight's "fire bruiser" evolutions from [classes/knight.md](../classes/knight.md): **Frenzy** (Provoke + Endure), the first **union** (two skills merge into one and free a slot), **Ignition Break** (Magnum Break + Counter Attack) and **Death Bound** (Counter Attack + Increase HP Recovery, a timed reflect). Split: [19-knight-evolution-engine.md](19-knight-evolution-engine.md). The old 19e list was too big for one slice, so it is split again (owner to approve):

| Slice | Content |
|---|---|
| **19e (this)** | union engine + Frenzy, Ignition Break (also fired by Counter Attack blocks), Death Bound |
| 19f | Dragon Breath, Wind Cutter, Storm Blast; "every entry can evolve" validation switched on for the Knight (all 15 recipes exist then) |
| 19g | reroll and banish (level-up overlay, counts, `upgrades` stream); bench, soak, phase 19 close |

## Skill looks (owner to check)

| Evolution | RO look and behaviour | Our variation |
|---|---|---|
| Frenzy (Provoke + Endure, union) | Lord Knight Berserk: the knight glows red, huge ATK and speed, but can't use items and loses HP. | `buff` on a timer: every 15 s, 6 s of +40 % damage, −30 % cooldowns, Endure's −50 % contact damage, and a Provoke pulse on enemies within 150 px at the start and every 2 s. No HP loss (gameplay first). Look: a red aura pulsing on the player while active, Provoke's red filled ring on each pulse; call-out "Frenzy!!". |
| Ignition Break (Magnum Break + Counter Attack) | Rune Knight: a fiery explosion around the knight, strongest in the centre. | `nova` as Magnum Break L5 but 160 px, the inner 60 px take double, fire burn. Each Counter Attack block also fires one, free (no cooldown reset). Look: Magnum Break's flame burst, larger, with a brighter inner ring; call-out "Ignition Break!!". |
| Death Bound (Counter Attack + Increase HP Recovery) | Rune Knight: for a short time, damage taken is reflected back on the attacker; half is still received. | `proc` (keeps Counter Attack L5 blocks) plus a reflect window every 10 s for 3 s: contact damage cut by 50 %, each hit that lands is dealt back ×5 as a 100 px burst around the player. Look: a dark-violet ring on the player while the window is open; a violet ring burst on each reflect. |

## Today vs this slice

| Item | Today | This slice |
|---|---|---|
| Knight recipes | 9 | 12: + Ignition Break, Frenzy (union), Death Bound (knight.md order) |
| Union | ready rule knows it; `ProgressionSystem` throws on applying one | applied: the evolution takes the base's slot, the partner leaves the loadout, both retire (levels read 0, never offered again) |
| `buff` kind | fires when hit (Endure) | + fires on its cooldown (Frenzy) with timed damage, cooldown and contact-cut bonuses and a mark pulse |
| `proc` kind | blocks (Counter Attack) | + a timed reflect window (Death Bound); a block can fire an owned skill (Ignition Break) |
| `nova` | one damage value | + inner radius with a damage multiplier |

## Numbers (first guesses, go to design-numbers.md §20)

| Evolution | Values |
|---|---|
| Frenzy (buff, no damage type / neutral / no family) | cooldown 15000 ms (first cast as soon as owned, as other skills), active 6000 ms. While active: +0.40 to every skill's damage bonus sum; +0.30 to the cooldown-reduction sum for cooldowns **started** while active (cap applies; a running cooldown is not shortened); contact damage ×0.5; a pulse at start and at +2 s, +4 s: enemies within 150 px get `vulnerable` 0.25 for 3000 ms (Provoke L5 strength). Endure L5's +200 ms hit window stays for the run (it was granted "for the rest of the run"). |
| Ignition Break (nova, physical / fire / `melee`) | 36 dmg, 1600 ms, radius 160, inner radius 60 takes ×2 (72), knockback 50, burn 100 % 3000 ms strength 3, keeps Magnum Break's timed bonus (+20 % physical damage for half its cooldown). Block-fired: one extra Ignition Break around the player per successful Counter Attack / Death Bound block, at most one per 500 ms, no cooldown change, no timed bonus. |
| Death Bound (proc, physical / neutral / `melee`) | blocks as Counter Attack L5: 40 % chance, 40 dmg strike on the toucher. Window: every 10000 ms (first as soon as owned), open 3000 ms. While open: contact damage ×0.5; each contact hit that lands (not blocked, not inside the hit window) deals 5 × the hit's **raw** contact damage (before the player's cuts; no skill modifiers) to every enemy whose centre is within 100 px of the player (as novas measure), physical, no push, one number each. Bosses take it (their damage cuts apply as for any hit). |

Contact cuts multiply (Frenzy × Death Bound × Endure only if Endure is still owned, which it is not once Frenzy exists): 0.5 × 0.5 = 0.25.

## Acceptance criteria

Common e2e setup: `?test=1&seed=1&class=knight`, `ready`, `setSpawning(false)`, `setPickup(false)`, `setInvincible(true)` unless the AC says mortal; base and partner reach Lv 5 through `setSkills` / `setUpgradePool` + `grantXp` + `pickUpgrade`, as in 19b–19d.

- **AC-1: Recipes and the union.** The Knight has 12 recipes (the 3 above after the 9 existing, knight.md order); data validation passes. For each of the 3, with base and partner at Lv 5 the next level-up shows the 4th card ("Base + Partner"); picking it puts it in `state().evolutions`. Ignition Break and Death Bound take their base's slot in `state().skills`. **Frenzy** takes Provoke's place (Provoke's index, one lower if Endure sat before it); Endure is gone from `state().skills` (the list is one shorter), Provoke and Endure both read level 0 and are never offered again (checked over 20 level-ups with a full Knight pool); the player's hit window keeps Endure L5's +200 ms. Neither a union's partner nor its base can be the base of another ready recipe afterwards.
- **AC-2: Frenzy.** After the pick, Frenzy fires at once (`state()` shows it active), lasts 6000 ms, fires again 15000 ms after the first start. While active: a Bash hit on a rooted walker deals Bash's damage × (1 + bonuses + 0.40) (`toBeCloseTo` against the same hit with Frenzy inactive); a Bash cast during Frenzy is followed by the next Bash cast 30 % sooner than outside it (Bash L1 1000 ms → 700 ms), a cooldown started just before Frenzy is not shortened; a mortal player touched by a walker takes half the contact damage. Enemies within 150 px get `vulnerable` 0.25 at the start, +2 s and +4 s; one at 200 px does not. After 6000 ms all four effects are gone.
- **AC-3: Ignition Break.** With partner Counter Attack L5 and no other skills: given rooted walkers spawned with 1000 HP at 40 px, 120 px and 190 px, one cast deals 72 to the first, 36 to the second, nothing to the third (centre distance to the player, as Magnum Break measures it); both hit walkers get burn; Magnum Break's +20 % physical timed bonus follows the cast. **Block-fired:** a mortal player with Death Bound or Counter Attack's block forced (test hook or seed where the first roll blocks) fires one extra Ignition Break per block, its cooldown unchanged. Gap (unit, since the player's hit window after a block keeps real blocks apart): two blocks 200 ms apart fire one, two blocks 600 ms apart fire two.
- **AC-4: Death Bound.** After the pick (mortal player, `setInvincible(false)`), Counter Attack blocks still happen at 40 % (unit: the chance read for Death Bound equals Counter Attack L5's). The window opens at once, lasts 3000 ms, reopens 10000 ms after the first opening. A walker touching the player inside the window deals half its contact damage, and every enemy whose centre is within 100 px of the player (the toucher and a rooted 1000 HP walker at 80 px) takes 5 × the walker's raw contact damage; a walker at 130 px takes nothing. Outside the window: full contact damage, no reflect. A blocked hit or a hit inside the player's hit window reflects nothing.
- **AC-5: Interactions.** Frenzy and Death Bound windows open together cut contact damage to 0.25 (unit + one e2e hit). An evolved Counter Attack (Death Bound) still counts as Counter Attack: with Death Bound owned and Magnum Break Lv 5, Ignition Break is offered, and Death Bound's blocks fire Ignition Break (AC-3). The run ending (death or 5:00) stops every window and pulse (no reflect or pulse after `state().run.over`); a lethal contact hit inside Death Bound's window reflects nothing.
- **AC-6: Looks and determinism.** Each evolution shows its look (manual / QA: Frenzy's red aura and pulse rings, the bigger flame burst with its inner ring, Death Bound's violet ring and reflect bursts; call-outs "Frenzy!!" and "Ignition Break!!" at most once per 5 s). New looks come from pools created at scene start (no per-cast allocation). No new RNG draws (Death Bound's blocks use the existing `procs` roll per contact hit); a seeded Knight run that never reaches these evolutions plays exactly as before (same spawns, cards and rolls).

## Test plan

| AC | Unit | E2E | Other |
|---|---|---|---|
| AC-1 | `tests/unit/data/evolutions.test.ts` (12 recipes, order, union flag on Frenzy, validation); union apply in `EvolutionTracker` / loadout unit tests (partner removed, base slot kept, both retired) | `tests/e2e/knightEvolutions.spec.ts`: one case per evolution (4th card, pick, slots, retired entries, hit window) | |
| AC-2 | Frenzy timer and bonus math (rules) | `tests/e2e/frenzy.spec.ts` (fire timing, damage, cooldown, contact cut, pulse range) | |
| AC-3 | inner/outer damage, block-fire gap | `tests/e2e/ignitionBreak.spec.ts` | |
| AC-4 | window timing, reflect damage and range | `tests/e2e/deathBound.spec.ts` | |
| AC-5 | contact cut product; ready rule with evolved Counter Attack | one e2e case each in the specs above | |
| AC-6 | | seeded Knight run unchanged before evolutions (existing determinism e2e) | manual / QA: looks, call-outs |

## Out of scope

- Dragon Breath, Wind Cutter, Storm Blast and the "every entry can evolve" check: 19f.
- Reroll and banish, bench, soak, phase close: 19g.
- Slot caps (6 skills + 6 passives): phase 39; "frees a slot" today means one fewer owned skill and one more free kind slot.
- Frenzy's RO HP drain and item lock.

## Open questions (resolved: owner approved the spec with the proposals, 2026-12-02)

1. **Split** 19e / 19f / 19g as in the table above? *Proposal: yes.*
2. **Frenzy's cooldown cut** applies to cooldowns *started* while it is active, not to running ones (a running gate never changes length mid-way). Haste picks keep shortening running gates as today (they happen during the level-up pause). *Proposal: yes.*
3. **Death Bound reflect** uses the hit's raw contact damage (before cuts), so the cut doesn't also weaken the reflect. *Proposal: yes.*
4. **Ignition Break from blocks** is limited to one per 500 ms so a crowd of touchers can't chain-fire it every frame. *Proposal: yes.*
5. **Frenzy fires on its own timer** (not when hit, as Endure does). *Proposal: yes, knight.md says "every 15 s".*

## Implementation plan

Read first: `docs/code-rules.md`; `src/skills/SkillLoadout.ts`, `src/skills/SkillSystem.ts`, `src/skills/kinds/buff/SelfBuffs.ts`, `src/skills/kinds/proc/CounterProcs.ts`, `src/skills/kinds/nova/NovaEmitter.ts`, `src/skills/TimedBonuses.ts`, `src/skills/rules/cooldown.ts`, `src/skills/rules/skillTypes.ts`, `src/progression/ProgressionSystem.ts` (`applyEvolution`, `canApplyEvolution`), `src/run/CombatSystem.ts` (`onEnemyContact`), `src/data/skills.ts`, `src/data/evolutions.ts`, `src/data/characters.ts` (Knight `evolutions`), `src/art/generatedTextures.ts`, `src/shared/textureKeys.ts`, `src/debug/testApi/state/buildState.ts` and `skillEffectsState.ts`. Follow the 19d patterns for new SkillDef fields (every entry lists them, `null` when unused) and for evolution SkillDefs (in `SKILLS`, in no class pool, `upgrades: []`).

### 1. Data (AC-1)

- `skillTypes.ts`: extend `SkillSelfBuff` with `trigger: 'contactHit' | 'timer'`, `activeBonus: SkillActiveBonus | null` (`damageBonus`: fraction added to the damage bonus sum; `cooldownReduction`: fraction added to the cooldown-reduction sum) and `pulse: SkillBuffPulse | null` (`status: 'vulnerable'`, `strength`, `durationMs`, `rangePx`, `everyMs`). Endure: `trigger: 'contactHit'`, both null.
- New `SkillDef` fields (every entry, `null` when unused): `innerBurst: { radiusPx; damageMultiplier } | null` (nova only), `blockBurst: { minGapMs } | null` (nova only: fires on every proc block), `reflectWindow: { periodMs; openMs; contactDamageCut; reflectMultiplier; radiusPx } | null` (proc only).
- `SKILLS`: `frenzy` (buff, cooldown 15000, Provoke's tags, `selfBuff` timer 6000 ms, cut 0.5, `invulnerabilityAddMs` 0, activeBonus 0.40 / 0.30, pulse vulnerable 0.25 / 3000 ms / 150 px / every 2000 ms, `callOut: true`, red); `ignitionBreak` (nova, Magnum Break's tags, 36 dmg, 1600 ms, range 160, `innerBurst` 60 px ×2, knockback 50, burn 100 % 3000 ms strength 3 from level 1, Magnum Break's `timedBonus`, `blockBurst` 500 ms, look `flameBurst`, `callOut: true`); `deathBound` (proc, Counter Attack's tags, 40 dmg, `proc` contactHit chance 0.40, `reflectWindow` 10000 / 3000 / 0.5 / 5 / 100).
- `data/evolutions.ts`: three skill evolutions pointing at them. `data/characters.ts`: Knight recipes appended in this order: `magnumBreak + counterAttack → ignitionBreak`, `provoke + endure → frenzy` (`union: true`), `counterAttack + hpRecovery → deathBound`.
- `skillValidation.ts`: `innerBurst`/`blockBurst` only on nova, `reflectWindow` only on proc, `activeBonus`/`pulse` only with `trigger: 'timer'`; inner radius < base range.
- **Timed-bonus and active-bonus invariant (critic):** today "at most one `timedBonus` skill in the table" (`MAX_TIMED_BONUS_SKILLS = 1`, comment in `data/skills.ts`; `tests/unit/data/knightKit.test.ts` "only Magnum Break has a timed bonus, only Endure has a self buff"). Ignition Break and Frenzy break both. The new invariant: **at most one owned at once**, which holds because every `timedBonus` skill lies on one evolution chain (Magnum Break → Ignition Break) and only Frenzy has an `activeBonus`. Add a data validation for it (all `timedBonus` skills are a base and its evolution in the class recipes; at most one `activeBonus` skill, `MAX_ACTIVE_BONUS_SKILLS = 1`). The `knightKit` test is **rewritten to the new invariant** (test-author; reported to the owner as a changed assertion, not a weakening): timed bonus = {magnumBreak, ignitionBreak}, self buff = {endure, frenzy}.
- `design-numbers.md` §20: the Numbers table.

### 2. Union in the loadout and progression (AC-1)

- `SkillLoadout.mergeSkills(baseId, partnerId, evolvedId)`: the evolved skill takes the base's index, the partner is spliced out; `canMerge(baseId, partnerId, evolvedId)` = both owned and the evolved kind has room once both are gone. Nothing changes on error (build the new `OwnedSkill` first). `replaceSkill` and `mergeSkills` share one private path.
- The loadout's third callback becomes `onSkillsRemoved(removed: readonly SkillDef[], evolved: SkillDef)`, called before `onSkillAdded(evolved)`.
- `ProgressionSystem`: drop the union throw; `canApplyEvolution` uses `canMerge` for a union; `applyEvolution` calls `mergeSkills`, then `evolutions.take(recipe)` (the tracker already retires both).

### 3. Slots keyed by skill id (AC-1, AC-3)

Today `NovaEmitter`, `SelfBuffs` and `TimedBonuses` push a slot on `onSkillAdded` but find a skill's slot by counting skills of its kind in loadout order. An evolution that keeps its kind at an earlier index (Magnum Break → Ignition Break) or leaves a hole (Endure removed) breaks that, and `TimedBonuses` would overflow its 1 slot. Fix:
- `SkillKindBehaviour.onSkillRemoved(def)`; all nine modules implement it (no-op where nothing is per skill), and `TimedBonuses` gets one too. `SkillSystem`'s removed-callback calls it for each removed skill on its kind's module and on `TimedBonuses`, then hides the looks of every affected kind (as today).
- Modules with slot arrays find a skill's slot with `slotSkills.indexOf(skill.def.id)` (no allocation) instead of counting; `onSkillRemoved` splices the id and shifts the per-slot arrays and textures down (pick time only).
- `TimedBonuses.onSkillRemoved` (critic): if the removed slot's bonus is active, **end it first** (`setBoosted(false)`, hide its glow) and only then splice; otherwise the loadout stays boosted forever (picking Ignition Break while Magnum Break's +20 % is on). Unit test: evolve while the bonus is on → plain stats.
- `SelfBuffs.onSkillRemoved` moves the removed slot's hit-window bonus into `keptWindowBonusMs`, which `applyInvulnerability` keeps adding: a buff's bonus is "for the rest of the run" (Endure L5's +200 ms survives the union).
- `CounterProcs` keeps counting (proc slots keep their order in this slice) but resets its per-slot window start on add and remove.

### 4. Frenzy: timer buffs, active bonus, pulses (AC-2)

- `SelfBuffs.updateTimers(skills, tickedFrames, nowMs)` (new, critic): called by `SkillSystem.updateAfterPhysics` right after `timedBonuses.update` and **before** the kind loop, so Frenzy's bonus, cut and first pulse are in place for every kind on its start frame and gone on its end frame (kind order unchanged; runs without timer buffs unaffected). A `trigger: 'timer'` buff fires there on a ticked frame when enabled, ready and the run hasn't ended (no enemy needed), sets its active window, starts its pulses and calls `onCast` (call-out). `onContactHit` starts only `contactHit` buffs but still multiplies every active buff's cut (`contactMultiplier`). The aura/icon follow stays in `updateAfterPhysics`.
- Active bonus: `SelfBuffs` gets a callback `onActiveBonusChanged(on: boolean)`; in `updateTimers` it **recomputes** "any active buff with an `activeBonus`" from `activeUntilMs` every frame and calls the callback only when that differs from the loadout's current flag (no cached flag that an evolution's `hideEffects` could desync). `SkillSystem` wires it to `loadout.setActiveBonus(on)`. `SelfBuffs.hideEffects` does not touch the bonus (it also runs when an evolution moves slots); `SkillSystem.hideEffects` (run end) turns it off.
- `SkillLoadout`: `OwnedSkill` gains `buffedStats` and `buffedBoostedStats` (plain / boosted plus the active bonus as two `StatModifier`s with filter `{}`: damage `bonus +0.40`, cooldownMs `bonus −0.30`; the cap applies through `skillStats`). The skill that grants the bonus never gets it (its own cooldown would shrink). `stats` points at one of the four by the two flags; `plainStats` / `boostedStats` keep their meaning. The cooldown cut applies only through the gate (next point), so a running cooldown is never shortened.
- `cooldown.ts`: `setNextFireScale(scale)` (default 1; RangeError unless finite and in (0, 1]); `tryFire` records the scale in force; `isReady` / `readyAtMs` use `lastFire + duration × recordedScale`. `setDuration` keeps today's behaviour (Haste still affects running gates).
- **Gate bookkeeping (critic: no double cut, no stale ratio):** `applyStats` always sets the gate duration from `plainStats.cooldownMs` (never from the buffed set, which would cut twice: 0.7 × 0.7), and sets the gate's next-fire scale to `buffed.cooldownMs / plain.cooldownMs` (1 for a cooldown of 0, and 1 while the bonus is off) on every call: bonus on/off, `setLevel`, `setModifiers`, a skill added or evolved mid-Frenzy, `newOwnedSkill`. Unit tests: `setLevel` and a new skill during the bonus → gate duration plain, scale correct.
- Known side effects, documented in code and decisions (critic): `OrbitBlades` reads `stats.cooldownMs` as its re-hit interval and `TimedBonuses.start` reads it for the bonus length, so both shrink at once during Frenzy (no Knight orbit skill; Ignition Break's +20 % lasts 30 % shorter when cast in Frenzy). Accepted.
- **`SkillLoadout.ts` size (critic):** already 411 lines. Move the stat-set building (plain / boosted / buffed / buffed-boosted, the bonus modifiers, the gate scale) into a new `src/skills/LoadoutStatSets.ts` (or a pure `skills/rules/statSets.ts` where it needs no Phaser), so the loadout keeps ownership, order and evolutions.
- Pulses: new `src/skills/kinds/buff/BuffPulses.ts` (keeps `SelfBuffs` under ~250 lines): per buff slot the next pulse time; at start and every `everyMs` while active, applies the pulse status (`hooks.applyStatus`, centre distance ≤ `rangePx`) and `statusFlash` in the skill colour, and shows a preallocated ring image (Provoke's filled-ring texture, grows over 200 ms) at the player. Stops once the run has ended. The ring pool registers as `buffPulseRings` with the other new pools (after the evolution pools, before the cast looks). Pulse timing rule pure in `skills/rules/` (pulse k due at `start + k × everyMs` while `< activeUntil`), unit tested. `SelfBuffs` gets `enemies` and `hooks` in its constructor.
- Looks: Frenzy aura (red, pulsing as Endure's) and icon textures in `generatedTextures.ts` / `textureKeys.ts` (`BUFF_AURA_TEXTURE_KEYS.frenzy`, `BUFF_ICON_TEXTURE_KEYS.frenzy`).

### 5. Ignition Break (AC-3)

- `NovaEmitter.affect`: damage × `innerBurst.damageMultiplier` for an enemy whose centre is within `innerBurst.radiusPx` (pure helper in `skills/rules/`, unit tested).
- Block-fired: `CounterProcs` gets an `onBlock(nowMs)` callback, called after a successful block (after the counter hit). `SkillSystem` wires it to `nova.fireOnBlock(loadout.skills, nowMs)`: for each enabled nova skill with `blockBurst` whose last block burst is ≥ `minGapMs` ago (per-slot `Float64Array`, NaN at add), blast as `tryFire` does but without touching the cooldown, without `onCast` (no timed bonus, no call-out) and without the in-range check; show the ring; count `blockBurstCount`. Skip if the run has ended. It runs inside the player–enemy overlap callback, as Counter Attack's hit already does; the implementer confirms that `knockback` through `applyStatus` only sets status/velocity (no direct body move during `collideSpriteVsGroup`), else defers the block burst to the next `updateAfterPhysics` (a pending flag per slot). Burn at 100 % draws no `combat` roll (`rollsNeeded(100)` is false), so "no new RNG draws" holds.
- Gap rule pure in `skills/rules/` (unit: 200 ms apart → one, 600 ms → two).
- Look: `NOVA_TEXTURE_KEYS.ignitionBreak`: the flame burst texture with a brighter inner ring at 60/160 of the radius.

### 6. Death Bound (AC-4, AC-5)

- Pure rule in `skills/rules/proc.ts`: `isReflectWindowOpen(startMs, nowMs, periodMs, openMs)` (open when `(now − start) mod period < open`; unit tested).
- `CounterProcs`: per proc slot `windowStartMs` (NaN until the first ticked `updateAfterPhysics`, then that frame's time, so the window opens at once); `contactMultiplier(skills, nowMs)` = product of `1 − contactDamageCut` over open windows; `reflect(skills, rawDamage, nowMs)`: for each open window, `hooks.hitEnemy` every active enemy whose centre is within `radiusPx` of the player with `rawDamage × reflectMultiplier` (stop if the run ends mid-loop), then a reflect burst look. Window ring and burst images preallocated per proc slot (dark violet); pool `reflectLooks` (window rings and bursts) registered with the other new pools, before the cast looks.
- `SkillSystem.onContactHit` returns `buff.onContactHit(...) × proc.contactMultiplier(...)`. New `SkillSystem.onContactLanded(rawDamage, nowMs)` → `proc.reflect`.
- `CombatSystem`: new part `onContactLanded(rawDamage, nowMs)`, called with `baseDamage` (after the enemy's own statuses, before the player's cuts) only when `player.tryDamage` returns true, **after** `checkOutcome()` and only if the run has not ended (critic: a lethal hit reflects nothing, so no kills, gems or numbers on the death frame); a reflect kill of the boss ends the run through `damageEnemy` as any kill does. `GameScene` wires it. A blocked hit, a hit in the hit window, or the invincible flag never reaches it. AC-5 gets a case: a lethal hit inside the window reflects nothing (`reflects` unchanged).

### 7. Test API (`state()`)

- `buffs[]`: per slot also `trigger` and `pulses` (count this run); top-level `state().activeBonusOn`.
- `state().nova.blockBursts`: count (top-level field of a `nova` object; add the object if missing).
- `state().procs`: `windowOpen` (boolean: any proc window open now), `reflects` (bursts) and `reflectHits`.
- "Run over" in the ACs means `state().gameOver !== null`.
- Union index: the evolved skill replaces the base in place, then the partner is spliced out (if the partner sat before the base, every later index shifts by one). `onSkillsRemoved` gets `[base, partner]`.
- Pure rule names (the tests import them): `skills/rules/buffPulse.ts` `nextPulseAtMs(startMs, index, everyMs, activeUntilMs)` (Infinity when none); `skills/rules/novaBurst.ts` `innerBurstDamage(damage, distancePx, innerBurst | null)` (edge inclusive) and `blockBurstDue(lastBurstMs, nowMs, minGapMs)` (NaN → true, gap inclusive); `skills/rules/proc.ts` `isReflectWindowOpen(startMs, nowMs, periodMs, openMs)`. `MAX_TIMED_BONUS_SKILLS` stays 1 (owned at once).
- The `skills` description reports the current `stats` (buffed during Frenzy), as today.

### 8. Order of work

1 data + validation → 2 loadout union + progression → 3 slot-by-id refactor (run the existing unit and e2e suites: no behaviour change) → 4 Frenzy → 5 Ignition Break → 6 Death Bound → 7 state → looks and textures → `design-numbers.md` §20.

### Determinism

No new RNG draws: Death Bound's block uses the existing per-contact `procs` roll. Kind order unchanged. The new look pool registers after the existing evolution pools, before the cast looks. Seeded runs that never own these evolutions are unchanged.

## Report

**Status:** DONE · **Date:** 2026-12-02

| AC | Test | Result |
|---|---|---|
| AC-1 | `tests/unit/data/evolutions.test.ts` (slice 19e block), `knightEvolutions19e.test.ts`, `unionLoadout.test.ts` "mergeSkills" / "ready rule", `progression/skillEvolution.test.ts` "union skill evolution"; `tests/e2e/knightEvolutions.spec.ts` "AC-1 (slice 19e)" | pass |
| AC-2 | `unionLoadout.test.ts` "AC-2: Frenzy active bonus…" (incl. free throws), `cooldown.test.ts` next-fire scale, `unionRules.test.ts` pulse timing; `tests/e2e/frenzy.spec.ts` | pass |
| AC-3 | `unionRules.test.ts` inner burst, block-burst gap; `tests/e2e/ignitionBreak.spec.ts` | pass |
| AC-4 | `unionRules.test.ts` `isReflectWindowOpen`; `tests/e2e/deathBound.spec.ts` | pass |
| AC-5 | contact cut product (unit); e2e cases in `frenzy`, `deathBound`, `ignitionBreak` specs (incl. lethal hit reflects nothing) | pass |
| AC-6 | looks and call-outs | manual: QA checked (aura, pulse rings, inner ring, violet window and reflect bursts, call-outs); determinism via existing seeded e2e |

`npm run verify` (PW_WORKERS=2): unit 1473/1473, e2e 807/807, typecheck, lint, build and asset check green.

**Done vs plan:** as planned, plus: numbers in design-numbers.md §21 (§20 was 19d's); `ReflectLooks.ts` split out of `CounterProcs.ts`; `rules/slotArrays.ts` helper; the timed-bonus check in `skillValidation` allows several timed-bonus skills only if they share kind, tags and bonus, and the data test checks the evolution chain (rules can't see recipes); Frenzy's icon is Endure's shield tinted red; Ignition Break and Frenzy got their own colours (colour-distinct tests).

**Problems:**
- Critic (plan): 5 MAJOR, 6 MINOR, all applied (timed bonus left on after an evolution, double cooldown cut, data-test invariant, Frenzy one frame late, reflect on the death frame, …).
- Test-author vs implementation: 5 older tests stale by the approved spec (recipe count, Endure data shape, callOut list, 19c "still owes", fake loadout without `canMerge`) were updated to the new facts. Death Bound HP checks got a one-frame regen tolerance. Ignition Break block tests got chasing enemies (its own knockback pushed the rooted walker away). The old "union throws" test was replaced by owner-approved union tests.
- Review (high): one bug, free throws missed Frenzy's +40 % (regression test first, then fixed). Nits fixed: state() slot-order docs, inner-ring comment, 5-parameter functions. AC-1 was reworded for the union index shift. The weaker table-level timed-bonus validation is accepted (the data test covers the chain).
- QA: no BLOCKER/MAJOR. MINOR fixed: Death Bound's window ring stayed visible after the run ended.
- Verify: the first post-fix run crashed Playwright workers (0xC0000142, low memory); re-run with 2 workers was fully green. `knightEvolutions.spec.ts:409` (Hundred Spears determinism, 19d) timed out once under 4-worker load and passed alone and in its file.

**Open:**
- `SkillLoadout.ts` (451), `SelfBuffs.ts` (322) and `CounterProcs.ts` (324) are over the ~250-line soft limit; a split is worth a refactor step.
- Dev-only: with `&level=12`, `setUpgradePool(['endure'])` offered only Heal cards (QA, not investigated).
- Not verified: dying while Frenzy or a Death Bound window is active, by eye (e2e covers the state); Ignition Break's inner ring is subtle, and Death Bound's window ring and reflect burst look alike (owner to judge by eye).
- Block-fired Ignition Break leaving its cooldown unchanged has no test.
