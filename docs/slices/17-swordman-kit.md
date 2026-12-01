# Slice 17: Swordman kit (Phase 11, part 2 of 3)

## Goal

Finish the Swordman's level-up kit: **Magnum Break as in RO** (flame burst, knockback, short fire bonus, Lv 5 burn), **Provoke** (debuff nova), **Endure** (first `buff` kind), and the class passives **Sword Mastery** and **Increase HP Recovery**, offered only to the Swordman. **Classes don't share skills** (owner, 2026-12-01): Magnum Break leaves the Wizard's pool (the RO Mage has no such skill); a class's 2nd jobs (Knight, Crusader) inherit its pool later (classes/README §2 rule 6). Shared passives (Swiftness, Might, Haste, Magnet) stay offered to every class; class passives only to their class.

Split of phase 11: slice 16 (done) character select, Swordman, Bash; **17 (this)** the kit; 18 cast circle + call-out, heavy-build bench, balance bot class argument, phase close.

## Skills (skill-look §3, §4, §6)

RO lines marked *(verify)* are from memory, not checked against a source; the owner checks them against footage.

**Magnum Break** (nova, physical / fire / `melee`; Swordman only from this slice)
- **RO look:** a fire explosion around the caster.
- **RO behaviour:** 5×5-cell fire hit around the caster, knockback 2 cells, then +20 % fire bonus damage on the caster's attacks for 10 s (iRO Wiki, Magnum Break).
- **Our variation:** a **flame burst** (the ring grows from 30 % to the full radius over the 250 ms it shows, with flame tongues, own texture) instead of a thin flash; every enemy hit is **knocked back 40 px** from the player (≈ 2 RO cells; bosses ¼ by slice 14 rules); after each blast, **physical skills deal +20 % for half of Magnum Break's current cooldown** (1000 ms at L1; shorter than RO's 10 s so it pulses with the cooldown instead of being always on; owner, refined after the critic: a fixed 1000 ms would become permanent once Haste brings the cooldown under 1000 ms) with a **fire glow** on the player while it lasts. Lv 5 adds **burn** (3 s, 2 per tick) to every enemy hit. Upgrades L2–L4 and the L5 radius/damage stay as today.

**Provoke** (nova, debuff: damage type none / neutral / no family)
- **RO look:** an angry mark over the taunted monster *(verify)*.
- **RO behaviour:** one target loses defence and gains attack, and turns on the caster *(verify: iRO Wiki, Provoke)*.
- **Our variation:** a **red ring** (own texture) bursts around the player every 6 s; every enemy within 150 px becomes **vulnerable** (+15 % damage taken, 3 s) and shows the red Provoke mark (slice 15). Survivors change: an area instead of one target, no damage, no attack bonus for enemies (every enemy already chases the player). Fires only when an enemy is in range, like every nova.

**Endure** (new kind `buff`, no damage)
- **RO look:** a short aura on the caster when used *(verify)*.
- **RO behaviour:** for 10 s the caster doesn't flinch when hit and gains MDEF *(verify: iRO Wiki, Endure)*.
- **Our variation:** the player can't flinch here, so Endure becomes a **damage cut**: when a contact hit lands while Endure is ready, Endure starts, that hit and every contact hit for the next 2000 ms deal **−50 %**, then a 12 s cooldown starts from the activation (owner: triggered by the first hit instead of a blind timer, so it's never wasted on an empty screen). A pale aura ring around the player while it lasts. Lv 5: the invulnerability window after each hit gets **+200 ms** for the rest of the run.

**Sword Mastery** (class passive, `melee`): +8 % damage per level to skills with the `melee` family (Bash, Magnum Break). RO: +ATK with swords *(verify)*.

**Increase HP Recovery** (class passive): +0.5 HP per second per level, on the run clock (paused time heals nothing). RO: extra HP regen every 10 s *(verify)*.

## Numbers (new design-numbers §15; first guesses, tuned in slice 18 with the bot)

| Magnum Break | L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|
| today | 12 dmg, 2000 ms, 90 px | +15 px radius | +6 dmg | −20 % cooldown | +15 px radius, +6 dmg |
| new | + knockback 40 px, fire bonus | | | | + **burn 3000 ms, 2 per tick** |

Fire bonus: +20 % damage (a stat bonus, adds up with Might and Sword Mastery) to `physical` skills, for half of Magnum Break's current cooldown (run-clock time) from each blast: 1000 ms at L1–L2, 800 ms from L3, less with Haste. It always ends before the next blast, so Magnum Break's own blasts never get it and the glow always pulses.

| Provoke (id `provoke`) | L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|
| | every 6000 ms, radius 150 px, vulnerable +15 % for 3000 ms | +30 px radius | +5 % vulnerable | +1000 ms duration | +30 px radius, +5 % vulnerable |

| Endure (id `endure`) | L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|
| | −50 % contact damage for 2000 ms, cooldown 12 000 ms | +1000 ms duration | −20 % cooldown | +1000 ms duration | +200 ms invulnerability after hits |

| Class passive | Per level | Max |
|---|---|---|
| Sword Mastery (`swordMastery`) | +8 % damage to `melee` skills | L5 (+40 %) |
| Increase HP Recovery (`hpRecovery`) | +0.5 HP/s | L5 (2.5 HP/s) |

Swordman level-up pool: Bash, Magnum Break, Provoke, Endure, the 4 shared passives (Swiftness, Might, Haste, Magnet), Sword Mastery, Increase HP Recovery (+ Heal filler). Wizard level-up pool: Fire Bolt, Sight, the 4 shared passives (+ Heal); Magnum Break is removed.

## Acceptance criteria

Common e2e setup: `?test=1&seed=1&class=swordman` (Wizard: no `class`), `ready`, `setSpawning(false)`, `setPickup(false)`, player idle at (0, 0), Bash off (`setSkills`) unless the AC uses it, enemies through `__test.spawn` (hp option for tough targets), `setInvincible(true)` except where an AC says the player is mortal. Times that start inside the contact callback (Endure) are read from `state()` (`untilMs`), not from `elapsedMs`: overlap callbacks see the clock before the frame's advance (decisions 2026-11-30).

- **AC-1: Data and card text.** `SKILLS.provoke`, `SKILLS.endure` and the changed `SKILLS.magnumBreak` pass `skillDataProblems`, which also rejects: a skill with damage type none but damage > 0 (or one with a damage type and damage 0), a `buff` skill without buff data, and a knockback < 0. `skillStats` gives Provoke range 150/180/180/180/210 and cooldown 6000; the status it applies per level is vulnerable 0.15/0.15/0.20/0.20/0.25 for 3000/3000/3000/4000/4000 ms; Endure's duration per level is 2000/3000/3000/4000/4000 ms, cooldown 12000/12000/9600/9600/9600. Card texts (from a pure `describeLevelStep(def, level)`, unit-tested): Provoke new "Every 6 s, enemies within 150 px take +15% damage, vulnerable 3 s", L3 "+5% vulnerable", L4 "+1 s duration"; Magnum Break L5 "+15 px radius, +6 damage, burn 3 s"; Endure L2 "+1 s duration", L5 "+200 ms invulnerability"; every skill's every level has non-empty text; Sword Mastery "+8% melee damage"; Increase HP Recovery "+0.5 HP/s". The Swordman's pool is exactly the list above; the Wizard's filtered catalog is Fire Bolt, Sight, then the 4 shared passives, in that order.
- **AC-2: Magnum Break as in RO.** Given Magnum Break L1 and a brute (hp 100000) at (60, 0): the first frame deals 12 and pushes it 40 ± 1 px away from the player over 150 ms; a boss at (60, 0), stunned first so it doesn't chase during the push (stun stops movement, knockback still moves it), moves 10 ± 1 px. Right after the blast Magnum Break's `state().timedBonuses` entry is active (until blast + 1000) with the glow visible on that frame; Bash's `state().skills` damage reads 24 (20 × 1.2) and a Bash hit in that window shows 24; 1000 ms after the blast the bonus is off and Bash reads 20; paused time doesn't use up the bonus. With Magnum Break L4 and Haste L5 (cooldown 960 ms) the bonus lasts 480 ms and is off before the next blast (unit: duration rule; e2e: `untilMs` − blast time). The bonus only matches `physical` skills (unit: Fire Bolt's stats don't change with the bonus modifiers). At L5 every enemy hit gets burn (`statuses.list`: 3000 ms, strength 2). The ring scale grows linearly from 0.3 toward 1 × (radius / texture radius) over the 250 ms it shows (`state().novas` at blast, +117 ms and +233 ms: 0.3, ≈ 0.63, ≈ 0.95 of full; unit for the formula), with Magnum Break's own texture key.
- **AC-3: Provoke.** Given Provoke L1, rooted walkers at (100, 0) and (0, 140) and one at (200, 0): the first frame makes the two inside 150 px vulnerable (strength 0.15, ends 3000 ms later) with no damage number and no HP change; the one at 200 px gets nothing. The next Provoke fires 6000 ms after the first. With Bash on and a rooted walker (hp 100000) at (50, 0), Provoke fires first in the frame (nova before strike), so Bash's first hit shows 23 (20 × 1.15). Provoke's ring uses its own red texture key while Magnum Break's stays orange (both owned, `state().novas`). With no enemy within 150 px nothing fires and the cooldown stays ready. At L5 the radius is 210 px and the status +25 % for 4000 ms.
- **AC-4: Endure.** Player mortal. Given Endure L1 and a walker (contact 8) on the player: the first contact hit takes 4 HP and starts Endure (`state().buffs`: active, `untilMs` = activation + 2000, aura visible); a second hit after the 500 ms window, still before `untilMs`, takes 4; the first hit after `untilMs` takes 8 and doesn't restart Endure; the test then turns `setInvincible(true)` on until `readyAtMs` (activation + 12 000) so the player survives, turns it off, and the next hit takes 4 and restarts Endure. Invincibility on, a hit blocked by the invulnerability window, or a 0-damage contact (walker weakened at strength 1) never starts Endure. Paused time doesn't run its timers. At L5 `state().invulnerabilityMs` is 700 (500 + 200), at L4 500.
- **AC-5: Class passives.** Sword Mastery L3 gives Bash 24.8 and Magnum Break ≈ 14.88 (+24 %); Fire Bolt is unchanged by the melee modifier (unit, `skillStats(SKILLS.fireBolt, …)`); with Might L2 and the fire bonus on top, Bash is ≈ 32.8 = 20 × (1 + 0.24 + 0.20 + 0.20) (bonuses add; compare with `toBeCloseTo`). Increase HP Recovery L2: player mortal, one walker hit takes HP to 132 / 140, then `setInvincible(true)` (regen ignores it); `step(5000)` heals to 137 ± 0.1; it never goes above max HP, doesn't heal while paused or when dead (unit for the dead case). Both only appear in a Swordman's cards.
- **AC-6: Class pools and determinism.** Over 40 seeded level-ups (seed 1, `grantXp` + `pickUpgrade(0)`), a Swordman's cards only show its pool or Heal, and every entry of its pool shows up at least once over seeds 1–3; a Wizard's cards only show Fire Bolt, Sight, the 4 shared passives or Heal (never Magnum Break, Provoke, Endure or a class passive). A test pool still narrows the class pool (slice 16): a Wizard with `setUpgradePool(['magnumBreak'])` sees only Heal. Two page loads with the same seed give the same cards for each class. `state().passives` lists only the passives the run's class can be offered (Wizard: the 4 shared, so slice 07 specs stay as they are; Swordman: 6). Wizard seeded runs change once (6 catalog entries instead of 7): `balance.spec` (level 7–10 at 2:30, gaps) and the Wizard `soak` must still pass, and a new Swordman soak case (5:00, invincible, Magnum Break, Provoke and Endure taken, same bounds as the Wizard case) passes too; if a range fails, the main session reports the new numbers to the owner (never widen a range unasked). Knockback, burn and Provoke draw no RNG.

### `state()` additions

- `timedBonuses: { skill: SkillId; active: boolean; untilMs: number; glowVisible: boolean }[] | null`: one entry per owned skill with a bonus after its cast (Magnum Break); null before a run.
- `buffs: { skill: SkillId; active: boolean; untilMs: number; readyAtMs: number; auraVisible: boolean }[] | null`: one entry per owned `buff` skill (Endure), in the order taken; `readyAtMs` 0 when never used.
- `novas: { skill: SkillId; textureKey: string; ringVisible: boolean; ringScale: number }[] | null`: one entry per owned nova skill, in the order taken.
- `invulnerabilityMs` (top level, so the exact `player` object in slice 02's spec is unchanged): the player's current hit window.
- Every `skills` entry gains `effectDurationMs` and `effectStrength`: the duration and strength of the status it applies or its buff at the current level; 0 when it has none or is below the status's `fromLevel` (Magnum Break L1–L4 report 0).
- `passives` lists the passives the run's class can be offered (Swordman adds `swordMastery`, `hpRecovery`).

## Test plan

| AC | Unit | E2E | Other |
|---|---|---|---|
| AC-1 | `tests/unit/data/skills.test.ts`, `skillValidation.test.ts`, `skillStats.test.ts`, `describeLevelStep.test.ts`, `characters.test.ts`, `passives.test.ts` | | |
| AC-2 | `skillEffects.test.ts` (`rollsNeeded`), `novaLook.test.ts`, `SkillLoadout.test.ts` (timed modifiers) | `tests/e2e/magnumBreakRo.spec.ts` | manual: reads as a fire explosion (QA) |
| AC-3 | `skillEffects.test.ts` (`effectAtLevel`, `describeEffectUpgrade`) | `tests/e2e/provoke.spec.ts` | manual: red ring + marks read as Provoke (QA) |
| AC-4 | `skillEffects.test.ts` (`contactMultiplier`), `cooldown.test.ts` (`readyAtMs`), `hitGate.test.ts` (`setWindow`) | `tests/e2e/endure.spec.ts` | manual: aura visible (QA) |
| AC-5 | `passives.test.ts` (melee modifier, regen rate), `regen.test.ts` | `tests/e2e/classPassives.spec.ts` | |
| AC-6 | `classPool.test.ts` (class-only passives) | `tests/e2e/classPool.spec.ts`; all existing seeded specs; `tests/soak/soak.spec.ts` (new Swordman case) | |

Existing specs that gave the Wizard Magnum Break: see Implementation plan §8 (moves, splits and the one re-record).

## Out of scope

- Cast circle and skill name call-out, heavy-build bench, balance bot class argument, `test:soak` phase close (slice 18). Bash looking heavier (Ideas, revisit in slice 18).
- The Wizard's own replacement skills (phase 12 makes the Wizard the Mage with its RO kit).
- Provoke raising enemy attack or pulling aggro; Endure stopping knockback (the player has none); player statuses (phase 16).
- Slot caps, STR/VIT stats replacing passives (phase 39); masteries (phase 19).
- Swordman balance beyond first guesses (slice 18 runs the bot).

## Decisions (owner, 2026-12-01)

1. **Classes don't share skills:** Magnum Break is Swordman only (the Wizard loses it now); Knight and Crusader will inherit it through the route pool. Class passives (Sword Mastery, Increase HP Recovery) are Swordman only; the shared passives stay for every class. Class passives sit after the shared passives in the catalog.
2. Fire bonus: 1000 ms after each blast (refined in decision 7).
3. Endure starts on the first contact hit while ready.
4. Endure Lv 5 +200 ms invulnerability is permanent while owned.
5. Provoke and Endure numbers as in the tables.
6. **Specs that gave the Wizard Magnum Break** move to the Swordman (`class=swordman`, Bash off) with assertions unchanged; `soak`, `classPool.spec` and the slice 16 Wizard-catalog unit test change to the new pools. `setUpgradePool` keeps narrowing the class pool. (Some can't move as they are: decision 8.)

## Decisions after the critic (owner, 2026-12-01)

Plan approved after a critic review (verdict: sound with changes; findings applied). Answers:

7. **Fire bonus** lasts half of Magnum Break's current cooldown (1000 ms at L1, 800 ms from L3, less with Haste), so it always ends before the next blast (a fixed 1000 ms would go permanent with Haste L5).
8. **Test changes the critic found** (plan §8.3) approved: `passives.spec` Haste test split; `feel.spec` "Bolt then Pulse" stays a Wizard test with Sight as the second hit; `statuses.spec` freeze test uses Magnum Break L2 and a brute at (20, 0); `statusLooks.spec` AC-6 pinned record re-recorded as a Wizard run without Magnum Break.
9. **Swordman soak case** added now (5:00, invincible, Magnum Break + Provoke + Endure).
10. **Provoke and Endure are silent** for now; only damaging novas play `pulse`.

## Implementation plan

Order of work: rules + data (unit green) → loadout (effects, timed modifiers) → nova changes (hooks, knockback, statuses, textures, growing ring, timed bonus) → buff kind + combat contact → passives + regen → pools → test API → docs. Follow `docs/code-rules.md`; nothing in a frame allocates (critic: no event-time exception; timed bonuses swap precomputed stats).

### 1. Rules (pure, unit-tested)

**`skills/rules/skillTypes.ts`**
- `SkillKind` adds `'buff'`.
- `SkillStatusOnHit` gains `readonly strength: number` (meaning as in `StatusTuning`: fraction for vulnerable, damage per tick for burn, 0 for stun).
- New `SkillSelfBuff { durationMs; contactDamageCut /* (0, 1] */; invulnerabilityAddMs /* >= 0 */; invulnerabilityFromLevel /* 1..max */ }`.
- New `SkillTimedBonus { stat: 'damage'; filter: SkillFilter; bonus /* > 0 */; cooldownFraction /* (0, 1) */; glowColor }`: a damage bonus a skill grants after each cast, lasting `cooldownFraction` of the granting skill's current cooldown (Magnum Break's fire bonus: 0.5). Damage only, so a swap never touches cooldowns. `SkillFilter` imported as a type from `skillStats.ts`.

**`skills/rules/skillStats.ts`**: `SkillUpgrade` gains `effectDurationAdd?: number` (ms added to the duration of the skill's on-hit status or self buff) and `effectStrengthAdd?: number` (added to its strength). `SkillStats`, `levelStats` and `describeSkillUpgrade` are unchanged (no new stat, so no exact-shape fixture changes).

**`skills/rules/skillEffects.ts`** (new):
- `interface SkillEffectValues { durationMs: number; strength: number }`.
- `effectAtLevel(base: SkillEffectValues, upgrades, level): SkillEffectValues`: base plus the `effectDurationAdd` / `effectStrengthAdd` of upgrades[0..level-2]; RangeError for a level outside 1..upgrades.length + 1. Allocates (pick time).
- `describeEffectUpgrade(upgrade, statusName: string | null): string`: "+5% vulnerable" (strength × 100, rounded, then the status name; fraction statuses only, the only use today) and "+1 s duration"; '' when neither field is set.
- `describeSelfBuffLevel(buff: Pick<SkillSelfBuff, 'invulnerabilityAddMs' | 'invulnerabilityFromLevel'> | null, level): string`: "+200 ms invulnerability" at `invulnerabilityFromLevel`, else ''.
- `rollsNeeded(chancePercent): boolean`: false at 100 (certain statuses draw no RNG, so Provoke and the Magnum Break burn never touch `combat`), true below.
- `contactMultiplier(activeUntilMs, nowMs, cut): number`: 1 − cut while nowMs < activeUntilMs, else 1.
- `timedBonusDurationMs(cooldownMs, cooldownFraction): number` = cooldownMs × fraction (always shorter than the cooldown, so the bonus ends before the next cast).
- `describeLevelStep(def, level): string` (`def` a local structural shape: description, upgrades, labels, statusOnHit, selfBuff): level 1 = description plus the status text; higher levels = the non-empty parts of `describeSkillUpgrade`, `describeEffectUpgrade`, `describeStatusOnHit`, `describeSelfBuffLevel`, joined with ", ". The one source of card text, so it is unit-tested; `LevelUpScene.describeChoice` calls it.

**`skills/rules/strike.ts`**: `describeStatusOnHit` leaves out the chance when it is 100 ("burn 3 s", "vulnerable 3 s"); Bash's "25% stun 1 s" is unchanged. Its parameter becomes `Pick<SkillStatusOnHit, 'status' | 'chancePercent' | 'durationMs' | 'fromLevel'>`, so fixtures without `strength` still fit.

**`skills/rules/novaLook.ts`** (new): `novaRingScale(fullScale, elapsedMs, durationMs, startFraction): number` = fullScale × (startFraction + (1 − startFraction) × clamp(elapsed / duration, 0, 1)).

**`skills/rules/skillValidation.ts`**: `strikeProblems` becomes `effectProblems`, keeping the strike-area and statusOnHit checks and adding: damage type null ⇔ base damage 0 and no `damageAdd` (checked only when the shape has `base.damage`); `kind === 'buff'` ⇔ `selfBuff` set, with duration > 0, cut in (0, 1], invulnerabilityAddMs ≥ 0, from level in 1..max; never both `statusOnHit` and `selfBuff`; `effectDurationAdd` / `effectStrengthAdd` only on a skill that has one of them; `statusOnHit.strength ≥ 0`; `knockbackPx` finite and ≥ 0; `timedBonus` (if set) bonus > 0 and fraction in (0, 1); at most one skill in the table has a `timedBonus` (the precomputed swap in §3 assumes one source; lift this when a second one is needed). The new `SkillShape` fields are optional, as in slice 16, so older fixtures type-check.

**`skills/rules/cooldown.ts`**: `Cooldown.readyAtMs(): number` (0 if never fired, else last fire + duration).

**`player/rules/hitGate.ts`**: `HitGate.setWindow(windowMs)` (RangeError unless finite and ≥ 0; keeps the last hit) and a `windowMs` getter.

**`player/rules/regen.ts`** (new): `regenAmount(hpPerSecond, elapsedMs): number` (RangeError on negative or non-finite input).

**`progression/rules/passives.ts`**: `PassiveId` adds `'swordMastery' | 'hpRecovery'`; `PASSIVE_IDS` lists the 4 shared ones, then these two. `statModifiers(levels, perLevel, maxLevel)` adds `meleeDamageBonus` (fraction) and `hpRegenPerSecond`. `passiveSkillModifiers` appends `{ stat: 'damage', filter: { family: 'melee' }, add: 0, bonus: meleeDamageBonus }` (a non-melee skill never matches it, so its stats stay bit-identical; a melee skill with the mastery at 0 adds 0).

**`progression/rules/classPool.ts`**: constraint `T extends { id; kind: 'skill' | 'passive'; classOnly?: boolean }`; the second parameter is renamed `classEntries` (the class's skills and class passives). A passive is kept if `classOnly` is not true or the class lists it; skills as before. Existing fixtures (no `classOnly`) keep their meaning.

### 2. Data

**`data/skills.ts`**
- `SkillId` adds `'provoke' | 'endure'`. `SkillDef` gains `knockbackPx: number` (0 = none; pushes each enemy hit away from the player), `selfBuff: SkillSelfBuff | null`, `timedBonus: SkillTimedBonus | null`, `look: 'plain' | 'flameBurst'` (how its effect texture is drawn; plain = today's shape for its kind). Existing skills get `knockbackPx: 0, selfBuff: null, timedBonus: null, look: 'plain'`; Bash's statusOnHit gains `strength: 0`.
- `magnumBreak`: `knockbackPx: 40`, `look: 'flameBurst'`, `statusOnHit: { status: 'burn', chancePercent: 100, durationMs: 3000, strength: 2, fromLevel: 5 }`, `timedBonus: { stat: 'damage', filter: { damageType: 'physical' }, bonus: 0.2, cooldownFraction: 0.5, glowColor: ELEMENT_PALETTE.fire.main }`. Stats and upgrades unchanged.
- `provoke`: kind `nova`, name "Provoke", description "Every 6 s, enemies within 150 px take +15% damage", colour `0xe02a2a` (the Provoke mark red), radius 64, labels `{ count: 'burst', range: 'radius', speed: 'speed', area: 'area' }`, tags `{ damageType: null, element: 'neutral', families: [] }`, base `{ damage: 0, cooldownMs: 6000, count: 1, pierce: 0, speed: 0, range: 150, area: 0 }`, upgrades `[{ rangeAdd: 30 }, { effectStrengthAdd: 0.05 }, { effectDurationAdd: 1000 }, { rangeAdd: 30, effectStrengthAdd: 0.05 }]`, statusOnHit `{ status: 'vulnerable', chancePercent: 100, durationMs: 3000, strength: 0.15, fromLevel: 1 }`, knockback 0, look plain.
- `endure`: kind `buff`, name "Endure", description "When hit: -50% contact damage for 2 s, every 12 s", colour `0xfff2b0`, radius 24 (aura texture radius), default labels, tags `{ damageType: null, element: 'neutral', families: [] }`, base `{ damage: 0, cooldownMs: 12000, count: 1, pierce: 0, speed: 0, range: 0, area: 0 }`, upgrades `[{ effectDurationAdd: 1000 }, { cooldownPercent: -20 }, { effectDurationAdd: 1000 }, {}]`, selfBuff `{ durationMs: 2000, contactDamageCut: 0.5, invulnerabilityAddMs: 200, invulnerabilityFromLevel: 5 }`.
- `MAX_BUFF_SKILLS = 6`, `MAX_SKILLS_OF_KIND.buff`, `MAX_TIMED_BONUS_SKILLS = 1`, `NOVA_RING_START_FRACTION = 0.3`. The `SkillDef` stat-meaning doc comment covers `buff` (cooldownMs = cooldown from activation; other stats unused).

**`data/passives.ts`**: `PassiveDef` gets `perLevel` (replaces `percentPerLevel`; units in the doc comment: percent for swiftness/might/haste/magnet/swordMastery, HP per second for hpRecovery) and `classOnly: boolean`. `swordMastery`: "Sword Mastery", 8, "+8% melee damage", classOnly; `hpRecovery`: "Increase HP Recovery", 0.5, "+0.5 HP/s", classOnly. `PASSIVE_PER_LEVEL` replaces `PASSIVE_PERCENTS`.

**`data/upgrades.ts`**: passive entries carry `classOnly` from `PASSIVES`. Catalog order: bash, fireBolt, sight, magnumBreak, provoke, endure, swiftness, might, haste, magnet, swordMastery, hpRecovery.

**`data/characters.ts`**: `CharacterDef` gains `classPassives: readonly PassiveId[]`; `skillPool` doc: "skills its level-ups may offer; shared passives are always offered, class passives only if listed in `classPassives`". Wizard `skillPool: ['fireBolt', 'sight']`, `classPassives: []`; Swordman `skillPool: ['bash', 'magnumBreak', 'provoke', 'endure']`, `classPassives: ['swordMastery', 'hpRecovery']`.

**`shared/textureKeys.ts`**: `NOVA_TEXTURE_KEYS = keyPerId(SKILLS, 'nova-')` replaces `TEXTURE_KEYS.novaRing`; `BUFF_AURA_TEXTURE_KEYS = keyPerId(SKILLS, 'aura-')`; `TEXTURE_KEYS.bonusGlow = 'bonus-glow'` (per-id keys like `PROJECTILE_TEXTURE_KEYS`; only nova / buff skills get a texture drawn).

**`art/generatedTextures.ts`**: one nova texture per nova skill under its key: `plain` = today's ring; `flameBurst` = a ring with 12 flame tongues (triangles pointing out, fire `main`, fire `light` inner stroke) inside 2r × 2r. Buff aura: a 2 px ring in the skill colour. Bonus glow: a soft disc (3 concentric fills, alpha 0.15 / 0.25 / 0.35) in white, tinted per bonus at runtime, radius 24. This closes the roadmap idea "Nova rings share one texture".

**`run/runOverrides.ts`**: `skillEnabledById` adds `provoke`, `endure`.

### 3. Loadout

**`skills/SkillLoadout.ts`**
- `OwnedSkill` gains `effect: SkillEffectValues`, resolved in `addSkill` / `setLevel` through `effectAtLevel` from `statusOnHit` (only at or above its `fromLevel`; else 0) or `selfBuff` (else `{ durationMs: 0, strength: 0 }`). `SkillDescription` gains `effectDurationMs`, `effectStrength`.
- **Timed bonus without allocation (critic M2):** `OwnedSkill` gains `plainStats` and `boostedStats` (the same level and passive modifiers plus the damage bonus of the owned skill with a `timedBonus`, when its filter matches; equal to `plainStats` otherwise), both computed at pick and modifier time with the existing all-skills check. `stats` points at one of them. New `setBoosted(on: boolean)` swaps every owned skill's `stats` (no allocation, no cooldown change: the bonus is damage only). Adding or levelling a skill, or new passive modifiers, recompute both and keep the current on/off state.
- `onSkillLevelChanged` is an optional second constructor callback (default no-op), called after `setLevel`, so existing `new SkillLoadout(cb)` calls stay valid.

### 4. Nova kind (Magnum Break, Provoke) and timed bonuses

**`skills/kinds/nova/NovaEmitter.ts`**: constructor `(scene, player, enemies, hooks: SkillHooks, onCast: (skill, nowMs) => void)`.
- Ring images per slot are created hidden with `NOVA_TEXTURE_KEYS.magnumBreak` (any generated key) and `onSkillAdded` sets slot n (the n-th nova taken) to `NOVA_TEXTURE_KEYS[def.id]`. A `ringStartMs` per slot.
- Public `damagingFiredCount` (blasts of nova skills with damage > 0) next to `firedCount`; `RunAudioCues` plays `pulse` from it, so Provoke is silent (decision 10).
- On fire, for each enemy in range in pool order: if `stats.damage > 0`, `hooks.hitEnemy`; stop if the run ended; then if `def.knockbackPx > 0`, apply `knockback` (strength = knockbackPx, source = player position); then the on-hit status through the shared helper below. After the loop (run not ended): the ring shows and `onCast(skill, nowMs)` runs.
- Each frame while visible: on the player, alpha as today, scale `novaRingScale(range / def.radius, now − start, NOVA_RING_MS, NOVA_RING_START_FRACTION)`.
- Per-slot getters (skill, texture key, visible, scale) for `state().novas`; no allocation in game code.

**`skills/kinds/onHitStatus.ts`** (new, shared by nova and strike): `applyOnHitStatus(enemy, skill, context)` with `context = { hooks, application, player }` (one object per kind module, built once) returns whether it drew a roll. Nothing if `statusOnHit` is null or the level is below `fromLevel`; if `rollsNeeded(chance)`, draw `gameRng('combat').next()` and stop on a miss; fill the caller's reused application with `skill.effect.durationMs`, `skill.effect.strength` and the player position; `hooks.applyStatus`. **StrikeHitter** switches to it and counts `rolls` from the return value; Bash's behaviour and draw order are unchanged (25 % still draws once per enemy hit, even on a kill).

**`skills/TimedBonuses.ts`** (new; Phaser for the glow): `MAX_TIMED_BONUS_SKILLS` slots, preallocated glow Images (`TEXTURE_KEYS.bonusGlow`, tinted `glowColor`, depth 0.9, under the player at depth 1). `start(skill, nowMs)`: `untilMs = now + timedBonusDurationMs(skill.stats.cooldownMs, fraction)`, `loadout.setBoosted(true)`, and the glow is placed on the player and shown at once (critic: visible on the blast frame). `update(nowMs)`, first thing in `SkillSystem.updateAfterPhysics`: a bonus with `now ≥ untilMs` ends → `loadout.setBoosted(false)`; glows follow the player, visible while active. `hideEffects` / `destroy`. Per-slot getters for `state().timedBonuses`.

**`skills/SkillSystem.ts`**: creates `TimedBonuses` before the kind modules; `NovaEmitter` gets `hooks` and `(skill, now) => this.timedBonuses.start(skill, now)`; `KIND_ORDER = ['projectile', 'orbit', 'nova', 'strike', 'buff']`; public `buff: SelfBuffs` and `timedBonuses`; `onContactHit(nowMs): number` delegates to `buff` with the loadout's skills; `hideEffects` / `destroy` include `TimedBonuses`.

### 5. Buff kind (Endure) and contact

**`skills/kinds/buff/SelfBuffs.ts`** (new, implements `SkillKindBehaviour`): per buff slot (max `MAX_BUFF_SKILLS`) an `activeUntilMs` (Float64Array) and an aura Image (`BUFF_AURA_TEXTURE_KEYS[id]`, depth 0.9, hidden).
- `onContactHit(skills, nowMs): number`: for each owned, enabled buff skill whose cooldown is ready: `cooldown.tryFire(now)`, `activeUntilMs = now + effect.durationMs`. Returns the product of `contactMultiplier(activeUntil, now, effect.strength)` over the owned buff skills.
- `updateAfterPhysics`: aura on the player, visible while active.
- `onSkillAdded` / `onSkillLevelChanged`: `player.setInvulnerabilityMs(base + Σ invulnerabilityAddMs of buff skills at or above their from level)`.
- Per-slot getters for `state().buffs` (active, untilMs, readyAtMs from the cooldown, auraVisible).
- `SkillKindBehaviour` gains `onSkillLevelChanged(skill)`; the other kinds implement it as a no-op.
- Endure is silent (decision 10).

**`player/Player.ts`**: `canTakeHit(nowMs)` (not test-invincible and outside the hit window), `setInvulnerabilityMs(ms)`, `invulnerabilityMs` getter (through the hit gate), `setHpRegen(hpPerSecond)` and `regenerate(elapsedMs)` (`health.heal(regenAmount(...))`; heal already ignores a dead player).

**`run/CombatSystem.ts`**: `CombatParts` gains `contactDamageMultiplier: (nowMs) => number` (GameScene passes `now => this.skills.onContactHit(now)`). `onEnemyContact`, after the blocks-contact and `damage <= 0` checks: `if (!player.canTakeHit(now)) return;` (nothing else changes for a blocked hit: `tryDamage` would have refused it), then `damage *= contactDamageMultiplier(now)` (where a ready Endure starts), then `tryDamage` and the rest as today. So a blocked hit or a 0-damage contact never starts Endure.

### 6. Passives and regen

**`progression/PassiveSystem.ts`**: the levels record gains the two ids; `apply()` also calls `player.setHpRegen(modifiers.hpRegenPerSecond)`.

**`run/GameScene.ts`**: after `skills.updateAfterPhysics` and its run-ended check: `this.player.regenerate(tickedFrames * FRAME_MS)` (run clock; a paused scene doesn't update). CombatParts gets the contact multiplier.

**`progression/ProgressionSystem.ts`**: class entries = `skillPool` ∪ `classPassives` (one Set built in the constructor).

**`ui/LevelUpScene.ts`** `describeChoice`: skill text = `describeLevelStep(def, level)`; passive text from `PASSIVES[id].effect` as today.

**`audio/RunAudioCues.ts`**: the `pulse` cue reads `nova.damagingFiredCount`.

### 7. Test API

`types.ts` / `buildState.ts`: `timedBonuses`, `buffs`, `novas` (readers in a new `state/skillEffectsState.ts`), top-level `invulnerabilityMs`, `skills[].effectDurationMs / effectStrength`; `passives` reports only the passives in the run's class catalog (Wizard keeps its 4 keys, so slice 07 specs are unchanged). No new commands. The phaser-patterns skill "Test hooks" list and CLAUDE.md are updated in the docs step.

### 8. Test edits the owner approved (2026-12-01)

Test-author may change exactly these, besides adding tests:
1. **Moves.** `magnumBreak.spec`, `acquisition.spec` (AC-2 Pulse), `feel.spec` (the tests that need Magnum Break alone), `passives.spec` (the Magnum Break half), `statuses.spec`, the `statusLooks.spec` Magnum Break tests (not AC-6), `audio.spec` (Pulse gate) open with `class=swordman` and turn Bash off where they turned Fire Bolt off (or right after opening when the test needs Magnum Break alone). References to the starting skill change from `fireBolt` to `bash` (e.g. `acquisition`'s `skills[0]`). `art.spec` does **not** move (it only turns Magnum Break off; `setSkills(false, 'magnumBreak')` stays valid). No other assertion changes; anything else stops for the owner.
2. **Pools.** `soak.spec` Wizard case: no `takeUpgrade('magnumBreak')`, `magnumBreak` leaves the `arrayContaining` list; a new Swordman case is added (decision 9). `classPool.spec` (e2e): the Swordman and Wizard allowed / seen sets follow the new pools. `classPool.test.ts`: Wizard and Swordman catalog lists. `characters.test.ts`: the Wizard pool list. `sightMagnumBreakData.test.ts`: catalog list, skill-entry count and passive-entry count (4 → 6).
3. **Critic findings (decision 8):** `passives.spec` Haste test split in two (Fire Bolt 736 stays a Wizard test, Magnum Break 1840 moves); `feel.spec` "Bolt then Pulse" restart-window test stays a Wizard test with Sight as the second hit; `statuses.spec` freeze test (`:91-114`) takes Magnum Break L2 and spawns the brute at (20, 0) (pulses land at 20, 60, 100 px; L2 radius 105); `statusLooks.spec` AC-6 pinned record re-recorded as a Wizard run without Magnum Break.
4. **Passive data.** `passives.test.ts`: `PASSIVE_IDS`, the per-level table (renamed export), the zero-levels fixture, the `passiveSkillModifiers` list (gains the melee entry). `skillPipeline.test.ts:186`: its `PassiveLevels` fixture gains the two ids at 0. e2e helper types (`PassiveLevelsState`) gain optional ids.
5. **Skill data.** `kindLimits.test.ts` limits object (gains `buff: 6`). Bash's expected `statusOnHit` (`strike.test.ts:187`, `skills.test.ts:188`) gains `strength: 0`; `strike.test.ts:207-211` "Magnum Break has no status on hit" becomes "Magnum Break burns from L5" (the data changed on purpose). statusOnHit fixtures gain `strength: 0` where the type asks for it; any exact list of skill kinds or `SkillDef` keys.
6. **Card text.** `describeSkillUpgrade.test.ts:10-16` "every upgrade step has non-empty text" checks `describeLevelStep` instead (Provoke's and Endure's steps have no stat part; the card is what must not be empty).

`balance.spec` (Wizard, level 7–10 at 2:30) and the Wizard `soak` keep their assertions; if the smaller Wizard catalog moves a number out of range, the main session reports it to the owner.

### Files

New: `skills/rules/{skillEffects,novaLook}.ts` (or `describeLevelStep` in its own `skills/rules/levelStepText.ts` if `skillEffects.ts` passes ~150 lines), `player/rules/regen.ts`, `skills/kinds/onHitStatus.ts`, `skills/kinds/buff/SelfBuffs.ts`, `skills/TimedBonuses.ts`, `debug/testApi/state/skillEffectsState.ts`. Changed: `data/{skills,passives,upgrades,characters}.ts`, `skills/rules/{skillTypes,skillStats,skillValidation,strike,cooldown}.ts`, `skills/{SkillLoadout,SkillSystem}.ts`, `skills/kinds/{skillKind.ts,nova/NovaEmitter.ts,strike/StrikeHitter.ts,orbit/OrbitBlades.ts,projectile/ProjectileLauncher.ts}`, `player/{Player.ts,rules/hitGate.ts}`, `progression/{PassiveSystem,ProgressionSystem}.ts`, `progression/rules/{passives,classPool}.ts`, `run/{CombatSystem,GameScene,runOverrides}.ts`, `shared/textureKeys.ts`, `art/generatedTextures.ts`, `ui/LevelUpScene.ts`, `audio/RunAudioCues.ts`, `debug/testApi/{types.ts,state/buildState.ts}`; tests: a Swordman case in `tests/soak/soak.spec.ts`.

### Determinism guards

No new RNG draws: knockback, Provoke and the Magnum Break burn are certain (`rollsNeeded` is false at 100 %); Bash's Fatal Blow draws as before. Timed bonuses, buffs and regen run on the run clock; the boosted-stats swap allocates nothing. Wizard runs: the catalog shrinks to 6 entries (expected, owner approved); nothing else in a Wizard run changes (no Magnum Break, no buff, no regen, and the melee modifier never matches a Wizard skill).

### Verification

- `npm run verify` green; `npm run test:soak` green (Wizard and Swordman cases).
- QA: a Swordman run with Magnum Break (burst grows, enemies pushed, glow pulses), Provoke (red ring, marks), Endure (aura on a hit), class passives on cards and the HUD; the Wizard never sees Magnum Break.
- `npm run bench` (its Magnum Break L5 now pushes and burns): p95 ≤ 12 ms, logged in perf.md as not comparable with earlier rows.

## Report
**Status:** DONE · **Date:** 2026-12-01

| AC | Test | Result |
|---|---|---|
| AC-1 | `tests/unit/data/swordmanKit.test.ts`, `skills.test.ts`, `characters.test.ts`, `tests/unit/skills/{skillValidation,skillEffects,describeLevelStep,describeSkillUpgrade}.test.ts`, `tests/unit/progression/{passives,classPool}.test.ts` "AC-1: …" | pass |
| AC-2 | `tests/e2e/magnumBreakRo.spec.ts`, `tests/unit/skills/{novaLook,skillEffects,SkillLoadout}.test.ts` "AC-2: …" | pass; manual: flame ring reads as a fire explosion (QA screenshots); glow faint (MINOR) |
| AC-3 | `tests/e2e/provoke.spec.ts`, `skillEffects.test.ts` "AC-3: …" | pass; manual: red ring + marks read as Provoke (QA) |
| AC-4 | `tests/e2e/endure.spec.ts`, `skillEffects.test.ts`, `cooldown.test.ts`, `hitGate.test.ts` "AC-4: …" | pass; manual: aura visible but subtle (QA) |
| AC-5 | `tests/e2e/classPassives.spec.ts`, `tests/unit/player/regen.test.ts`, `passives.test.ts` "AC-5: …" | pass |
| AC-6 | `tests/e2e/classPool.spec.ts`, `classPool.test.ts`, `tests/soak/soak.spec.ts` (Wizard + new Swordman case), all existing seeded specs | pass |

**Done vs plan:** as planned, plus: `describeLevelStep` stays in `skillEffects.ts`; `SkillShape` fields optional for older fixtures; level-up cards resized (180 px high, 16 px padding, titles shrink 24 → 14 px then wrap, `LEVEL_UP_CARDS`) with `state().levelUp.layout`; the timed-bonus skill is never boosted (`boostedFor` returns its plain stats); Magnum Break's card text names knockback and the fire bonus.
**Problems:**
- Critic (before plan approval): stale test-edit list, 4 specs that couldn't move unchanged, fire bonus going permanent with Haste, mid-frame allocation, untestable AC numbers → owner decisions 7–10, precomputed boosted stats, ACs rewritten.
- Spec gap: the boss chases 1.25 px before Magnum Break fires in frame 1 → AC-2 boss is stunned first (setup only, assertion unchanged).
- QA MAJOR ×2: level-up titles overflowed the card ("Increase HP Recovery Lv N", "Magnum Break (new)") → regression e2e `levelUpLayout.spec.ts`, layout fixed.
- QA MINOR fixed: Endure card orphaned "s" (no-break spaces); Magnum Break card didn't mention knockback / fire bonus.
- Code review (6 nits): buff cut at max level unchecked, disabled buff stopped cutting while its aura stayed, Magnum Break could boost its own blast after a mid-bonus cooldown cut, slot-less `TimedBonuses.start`, level-1 self-buff text missing → regression tests + fixes; CLAUDE.md status line updated in docs.
- Test-author wrote a corrupted character (U+FFFD) for the no-break space in two tests → main session replaced it with ` ` (same assertions).
- The slice 15 pinned record (`statusLooks.spec` AC-6) needed no re-record: identical without Magnum Break.
**Open:** QA MINOR: fire glow faint, Endure aura easy to miss (roadmap Ideas). Bench: knockback pushes the bench's walkers out of reach (statuses + arcade: 1 nova, 3 orbit hits); slice 18's heavy-build scenario should fix that (perf.md, Ideas). Not verified: RO footage comparison, Provoke mark clearing and 6 s cadence by eye, live real-time play of the new skills through the menu, sound by ear. `verify` green (940 unit, 499 e2e), `test:soak` green (Wizard won level 10, longest gap 53.2 s; Swordman case bounded), `bench` p95 ≤ 2.0 ms.
