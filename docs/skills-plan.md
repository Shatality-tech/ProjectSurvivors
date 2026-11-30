# Skills foundation plan (phase 9)

Written 2026-11-30. Goal: turn `weapons/` into the skills engine the RO migration needs ([ro-migration.md](ro-migration.md) §5.1, [classes/README.md](classes/README.md) §3–4), **without changing how the game plays**. Runs in the main session in plan mode, like the 6b refactor ([refactor-plan.md](refactor-plan.md)): there are no new acceptance criteria, the existing tests are the spec.

Status: **approved 2026-11-30** (owner: plan, test changes per step, `MAX_COOLDOWN_REDUCTION = 0.75`, `MAX_NOVA_SKILLS = 6`, one commit per step). Progress: K1–K8 done (phase closed).

Owner answers (2026-11-30, before this plan):
1. Rename ids **and** display names now: `bolt/orbit/pulse` → `fireBolt/sight/magnumBreak`, "Fireball/Orbit/Pulse" → "Fire Bolt/Sight/Magnum Break", kind `pulse` → `nova`.
2. Rename the test API now, no aliases: `__test.setWeapons` → `setSkills`, `state().weapons` → `state().skills`, `state().hud.weapons` → `hud.skills`.
3. RNG streams: the spawn stream stays exactly today's generator from the run seed; the other streams get derived seeds.

---

## 1. What changes and what doesn't

**Changes:** folder and type names (weapon → skill), skill ids and display names, kind `pulse` → `nova`, the stat-modifier path (tag-based pipeline with a cooldown cap), the shape of `SkillDef` (tags, `requires`, `evolution`), per-kind behaviour modules behind one interface (nova supports several skills), named RNG streams.

**Stays the same:** every number, every frame order (projectiles on PRE_UPDATE; Orbit then nova after physics), pool sizes and registration order, collider order, the upgrade catalog order, damage and cooldown results **bit for bit** (§3.3), SFX keys (`shoot`, `pulse` are sound names, not skill ids, so no WAV or `ASSETS.md` change), art (Sight keeps the sword sprite until phase 40).

**Seeded outcomes:** identical in every step except K7 (RNG streams). From K7 on, a seeded run that levels up draws its cards from the upgrades stream, so later spawns and cards differ from today. Runs without a level-up stay identical.

## 2. Target structure

```
src/skills/
  SkillSystem.ts            per-frame driver: calls every kind module in a fixed order (was WeaponSystem)
  SkillLoadout.ts           owned skills, levels, modifiers → stats; no Phaser (was WeaponLoadout)
  kinds/
    skillKind.ts            SkillKindBehaviour interface (§3.4)
    projectile/
      ProjectileLauncher.ts (was BoltLauncher)
      Projectile.ts
    orbit/
      OrbitBlades.ts
    nova/
      NovaEmitter.ts        (was PulseEmitter; one ring and fire state per owned nova skill)
  rules/
    skillStats.ts           levelStats, StatModifier, SkillFilter, skillStats pipeline, describeSkillUpgrade (was weaponStats)
    skillTypes.ts           SkillKind, DamageType, Element, SkillFamily, SkillTags (types rules and data both use)
    skillValidation.ts      skillDataProblems(): requires / evolution / tag checks on plain input
    skillMath.ts            scaledDamage, scaledCooldown, applyDamage (was weaponMath)
    cooldown.ts, hitList.ts, orbitMath.ts, targeting.ts   (unchanged)
src/data/skills.ts          SkillId, SkillKind, SkillDef, SKILLS, limits, STARTING_SKILL (was data/weapons.ts)
src/shared/rng.ts           + RngStream, gameRng(stream)
```

`data/skills.ts` stays one file while there are three skills; it splits into `data/skills/<family>.ts` when phase 11 adds the first class family.

Name map (one name per idea, code-rules §4):

| Today | After |
|---|---|
| `WeaponId`, `WeaponDef`, `WeaponKind`, `WEAPONS`, `isWeaponId`, `STARTING_WEAPON` | `SkillId`, `SkillDef`, `SkillKind`, `SKILLS`, `isSkillId`, `STARTING_SKILL` |
| `WeaponStats`, `WeaponUpgrade`, `weaponStatsAt`, `describeWeaponUpgrade` | `SkillStats`, `SkillUpgrade`, `levelStats`, `describeSkillUpgrade` |
| `OwnedWeapon`, `WeaponDescription`, `addWeapon` | `OwnedSkill`, `SkillDescription`, `addSkill` |
| `CharacterDef.startingWeapon` | `CharacterDef.startingSkill` |
| `UpgradeDef.kind: 'weapon'` | `'skill'` |
| `runOverrides`: `setWeaponsEnabled`, `setWeaponEnabled`, `isWeaponEnabled`, `isWeaponFlagOn`, `areWeaponsEnabled` | `setSkillsEnabled`, `setSkillEnabled`, `isSkillEnabled`, `isSkillFlagOn`, `areSkillsEnabled` |
| `GameScene.weapons`, `WeaponSystem.bolts / orbit / pulse`, `updateAreaWeapons` | `GameScene.skills`, `SkillSystem.projectiles / orbit / nova`, `updateAfterPhysics` |
| ids `bolt`, `orbit`, `pulse`; kind `pulse` | `fireBolt`, `sight`, `magnumBreak`; kind `nova` |
| names Fireball, Orbit, Pulse; Fire Bolt count noun `fireball` | Fire Bolt, Sight, Magnum Break; `fire bolt` (Sight keeps `blade`: the art is still swords) |
| texture keys `projectile-bolt`, `pulse-ring` (`orbit-blade` stays) | `projectile-fireBolt`, `nova-ring` |
| test API `setWeapons`, `state().weapons`, `hud.weapons`; bench `pulses` | `setSkills`, `state().skills`, `hud.skills`; bench `novas` |
| `gameRng()` | `gameRng('spawns')` (and `'upgrades'`, `'combat'`, `'bosses'`) |

`state().orbitBlades`, `state().passives`, bench `orbitBlades`/`orbitHits` keep their names (they name the orbit kind and today's passives, which phase 39 replaces).

## 3. Design

### 3.1 `SkillDef` (data/skills.ts)

```ts
export type SkillId = 'fireBolt' | 'sight' | 'magnumBreak';

/**
 * How a skill evolves (classes/README §10). partner: this skill at max level + `partner` owned at
 * any level. union: this skill and `unionWith` both at max level merge into one, freeing a slot
 * (both entries name each other and the same `evolvesInto`).
 */
export type SkillEvolution =
  | { readonly type: 'partner'; readonly partner: SkillId; readonly evolvesInto: SkillId }
  | { readonly type: 'union'; readonly unionWith: SkillId; readonly evolvesInto: SkillId };

export interface SkillDef {
  readonly id: SkillId;
  readonly kind: SkillKind;
  readonly name: string;
  readonly description: string;
  readonly color: number;
  readonly radius: number;
  readonly labels: UpgradeLabels;
  /** Damage type, element and families; modifiers pick their targets by these (§3.3). */
  readonly tags: SkillTags;
  readonly base: SkillStats;
  readonly upgrades: readonly SkillUpgrade[];
  /** Skills that must be owned before this one is offered. Validated; gates nothing until a class uses it (genre-research P6). */
  readonly requires: readonly SkillId[];
  /** Evolution, or null. Validated; unused until phase 19 (P2). */
  readonly evolution: SkillEvolution | null;
}
```

Kind and tags (skills/rules/skillTypes.ts, so rules can use them without importing `data/`):

```ts
export type SkillKind = 'projectile' | 'orbit' | 'nova';
export type DamageType = 'physical' | 'magic';
export type Element = 'neutral' | 'fire' | 'water' | 'wind' | 'earth' | 'holy' | 'shadow' | 'ghost' | 'poison';
export type SkillFamily = 'bolt' | 'arrow' | 'melee' | 'spear' | 'shield' | 'song' | 'trap' | 'poison' | 'beast';
export interface SkillTags {
  /** null for skills that deal no damage (debuff novas: Provoke, Divest, Masquerade). */
  readonly damageType: DamageType | null;
  readonly element: Element;
  readonly families: readonly SkillFamily[];
}
```

Structured fields instead of one flat tag list: every skill has at most one damage type and exactly one element (the type system enforces it), and `poison` as an element and as a family can't be confused.

| Skill | kind | damageType | element | families |
|---|---|---|---|---|
| Fire Bolt | projectile | magic | fire | bolt |
| Sight | orbit | magic | fire | — |
| Magnum Break | nova | physical | fire | melee |

All three: `requires: []`, `evolution: null`. Statuses are not added here; phase 10 adds them with their `breakPower`.

### 3.2 Data validation (skills/rules/skillValidation.ts)

`skillDataProblems(skills: readonly SkillShape[]): string[]`, where `SkillShape` is the plain part it needs (`id`, `tags`, `requires`, `evolution` with string ids), so the rule doesn't import `data/`. Returns one message per problem, `[]` when clean:
- `requires`: every id exists, no self-reference, no duplicates, no cycles;
- `evolution`: partner / union skill and evolved skill exist and differ from the skill itself; a union is mutual (the other entry is a union naming this skill and the same `evolvesInto`); the evolved skill keeps the skill's tags (same damage type and element, families a superset; classes/README §10);
- tags: no duplicate families.

Unit tests: one fixture per problem, and `skillDataProblems(SKILLS) === []` in `tests/unit/data/skills.test.ts`.

### 3.3 The stat pipeline (skills/rules/skillStats.ts)

```ts
export type ModifiableStat = 'damage' | 'cooldownMs' | 'count' | 'pierce' | 'speed' | 'range';

/** Which skills a modifier applies to. Every field that is set must match; {} matches every skill. */
export interface SkillFilter {
  /** Needed because stats mean different things per kind (speed = px/s for projectiles, turn speed for orbit). */
  readonly kind?: SkillKind;
  readonly damageType?: DamageType;
  readonly element?: Element;
  readonly family?: SkillFamily;
}

/** One change to one stat: `add` is flat, `bonus` a fraction (0.1 = +10 %, -0.4 = 40 % less). */
export interface StatModifier {
  readonly stat: ModifiableStat;
  readonly filter: SkillFilter;
  readonly add: number;
  readonly bonus: number;
}

export function levelStats(base: SkillStats, upgrades: readonly SkillUpgrade[], level: number): SkillStats; // = today's weaponStatsAt
export function matchesFilter(skill: { kind; tags }, filter: SkillFilter): boolean;
export function skillStats(skill: { kind; base; upgrades; tags }, level: number, modifiers: readonly StatModifier[], limits: StatLimits): SkillStats;
```

`StatLimits` = `{ maxCooldownReduction }`, passed in from `data/skills.ts` (rules don't import data).

**Stacking order** (one rule for every source: passives now; stat passives, masteries, cards later):
1. `levelStats(base, upgrades, level)`: base, then upgrades in order (unchanged).
2. For each stat, only the modifiers whose filter matches: `Σadd` and `Σbonus`, summed in list order.
3. Flat adds before percentages; percentages add up (two +10 % = +20 %, not +21 %). Exactly one formula per stat:
   - `damage = scaledDamage(level damage + Σadd, Σbonus)` (RangeError on a negative total bonus, as today);
   - `cooldownMs = scaledCooldown(level cooldown + Σadd, min(−Σbonus, maxCooldownReduction))`. The reduction is **capped** so stacked AGI, Awakening Potion and masteries can never reach 100 % and crash a run. A net positive cooldown bonus (a slowdown) stays a RangeError: no source exists;
   - `speed`, `range` = `(level value + Σadd) × (1 + Σbonus)`; `count`, `pierce` the same, **rounded down** (whole blades, projectiles, hits); RangeError if negative or not finite, or a count below 1.
4. The pool-size check (blades, projectiles per shot) runs on the **final** stats, and `setModifiers` checks new modifiers against **every skill at every level**, owned or not, so a future card fails when it is applied, never later at a pick or mid-frame.

*K5 review fixes:* the cooldown is also floored at `level cooldown × (1 − cap)`, so flat adds can't pass the cap and a cooldown is never 0 (`Math.max` returns one argument unchanged, so the bit-identity holds); `setLevel` changes the level only after the stats apply. Left open (nit): speed or range 0 is allowed, since novas legitimately have speed 0; a minimum belongs to the kind that needs one.

`MAX_COOLDOWN_REDUCTION = 0.75` in `data/skills.ts` (cooldowns never drop below 25 % of the level value; first guess, retuned in phase 39). Today's maximum is Haste L5 = 0.40, so the cap changes nothing now.

**Bit-identical to today.** Passives become two modifiers, built by a new `passiveSkillModifiers(modifiers: StatModifiers)` in `progression/rules/passives.ts`: Might = `{ stat: 'damage', filter: {}, add: 0, bonus: damageBonus }`, Haste = `{ stat: 'cooldownMs', filter: {}, add: 0, bonus: -cooldownReduction }`. Then `0 + damageBonus`, `value + 0`, `-(0 + -r) === r` are exact in IEEE 754, so damage and cooldown equal today's `scaledDamage(d, damageBonus)` and `scaledCooldown(c, r)` exactly. `statModifiers` itself is unchanged. A unit test asserts the equality with `toBe` for every Might × Haste level pair.

`SkillLoadout.setModifiers(modifiers: readonly StatModifier[])` replaces `setModifiers(damageBonus, cooldownReduction)`; stats are recomputed with `skillStats` at pick time only (allocates, as today).

### 3.4 One behaviour module per kind (skills/kinds/)

```ts
/** The behaviour of one skill kind. Each module acts only on owned skills of its own kind. */
export interface SkillKindBehaviour {
  /** PRE_UPDATE, after EnemySystem.update, before physics. `skills` = every owned skill, in the order taken. */
  updateBeforePhysics(skills: readonly OwnedSkill[], nowMs: number): void;
  /** From GameScene.update(), after physics. `tickedFrames` = run-clock frames that just ticked. */
  updateAfterPhysics(skills: readonly OwnedSkill[], tickedFrames: number, nowMs: number): void;
  /** Right after a skill of this kind is taken (Orbit resets its blades). */
  onSkillAdded(def: SkillDef): void;
  /** Run ended: hide anything that would stay frozen on screen (the nova ring). */
  hideEffects(): void;
  /** Scene shutdown. */
  destroy(): void;
}
```

`SkillSystem` builds `Record<SkillKind, SkillKindBehaviour>` (a new kind without a module is a compile error) and calls them in `KIND_ORDER = ['projectile', 'orbit', 'nova']`. Each module loops over `skills` and skips other kinds (no allocation), reads `isSkillEnabled(id)` itself, and owns what `WeaponSystem` does for it today:
- **projectile:** before physics, `releaseOutOfRange()` once, then `fireIfReady` per enabled projectile skill; nothing after physics.
- **orbit:** after physics, `update(stats, …, enabled)` per orbit skill; `hideAll()` if none is owned.
- **nova:** after physics, nothing once the run has ended, else `update(stats, cooldown, …, enabled)` per nova skill.

Details that keep today's behaviour exact:
- modules are constructed projectile → orbit → nova (fixes the pool registration order);
- `releaseOutOfRange()` runs even when no projectile skill is owned;
- nova checks `isRunEnded()` before **each** skill, so an Orbit boss kill earlier in the same frame stops it;
- `hideEffects()` hides only the nova rings; orbit and projectile do nothing there (hiding blades would change `state().orbitBlades` after the run ends).

**Several skills of one kind.** Modules read per-skill numbers from `skill.def` (`radius`), never from one id (today `OrbitBlades` reads `WEAPONS.orbit.radius`, `PulseEmitter` `WEAPONS.pulse.radius`).
- **nova** becomes multi-instance now: phase 11 already gives the Swordman two novas (Magnum Break, Provoke), and Thief and Archer have more. One ring image and one "visible until" time per owned nova skill, in arrays indexed by the skill's position among owned novas, preallocated to `MAX_NOVA_SKILLS = 6` (the active-skill slot cap, classes/README §2.8). The fired counter stays one total.
- **projectile** already works per skill (own cooldown and texture, shared projectile pool).
- **orbit** stays single-instance: Sight is the only orbit skill in the whole design.
- `MAX_SKILLS_OF_KIND = { orbit: 1, nova: 6 }` (data) with the pure rule `hasRoomForKind` (`skills/rules/kindLimits.ts`): `SkillLoadout.addSkill` throws past it, and the level-up roll leaves out new skills of a full kind (never the case today), so a pick can't crash.

*As built (K6):* `onSkillAdded` takes the `SkillDef` (the loadout's existing callback shape; an `OwnedSkill` would have changed an existing test), the interface has no `kind` field (the `Record<SkillKind, …>` key is the kind), and the `KIND_ORDER` guard checks every kind appears exactly once. The loadout can't be tested past a kind limit with real data (one orbit and one nova skill exist), so `hasRoomForKind` is tested with fixtures. Review nit checked, no change: after a boss kill the later nova rings keep their last frame only until `GameScene.endRun` calls `hideEffects`, the only run-end path.

`SkillSystem` keeps typed fields (`projectiles`, `orbit`, `nova`) for the bench, audio cues and `state()`. Adding a kind in a later phase = one module + one entry in the record and the order list.

### 3.5 RNG streams (shared/rng.ts)

```ts
export type RngStream = 'spawns' | 'upgrades';
/** Fixed index per stream. Never reorder or reuse: a new stream takes the next number. */
const STREAM_INDEX: Readonly<Record<RngStream, number>> = { spawns: 0, upgrades: 1 };
export function setGameSeed(seed: number): void;     // seeds every stream
export function gameRng(stream: RngStream): Rng;
```

- `spawns` (index 0) = `createRng(seed)`, exactly today's generator, so spawn sequences match until the first level-up.
- other streams = `createRng(deriveSeed(seed, index))` with `deriveSeed = fmix32((seed + Math.imul(index, 0x9e3779b9)) >>> 0)` (murmur3 finaliser), so each stream differs from the others and from the run seed.
- Only the two streams that have users exist now (code-rules §1.5). `combat` (procs, crits; phase 11) and `bosses` (phase 16) are added then with the next indices; thanks to the fixed indices, adding them can't shift `spawns` or `upgrades`.
- Users: `Spawner` (type roll) and `EnemySystem` (ring angle) → `'spawns'`; `ProgressionSystem` (card roll) → `'upgrades'`.
- Restart still doesn't reseed (decisions.md, slice 05): the streams carry on across restarts, as the single stream does today.
- Unit tests: `gameRng('spawns')` gives `createRng(seed)`'s sequence; drawing from one stream doesn't change another's next values; the streams differ; same seed → same streams.
- Affected tests (critic's grep): only the seeded card-0 runs feed on the card sequence: `tests/e2e/balance.spec.ts` (via `helpers/balanceRun.ts`), `tests/soak/balance.spec.ts`, and `tests/soak/soak.spec.ts` (bounds only). Everything else picks by `findIndex` or runs with pickup or spawning off.

## 4. Steps

Every step leaves `npm run verify` green. Test changes are limited to what each step lists; **no expected number changes anywhere**. Structural steps (K5, K6, K7) get a `/code-review` before their commit; mechanical steps (K2, K3) are reviewed by reading the diff. One commit per step once `verify` is green (owner: approve that with this plan, as in 6b).

| # | Step | Test changes allowed | Size | Risk |
|---|---|---|---|---|
| **K1** | **Baseline.** `npm run bench` on the current `main`; keep the numbers for K8. | none | S | — |
| **K2** | **Weapon → skill rename (mechanical).** `git mv` to the §2 layout, the §2 name map except ids/names/kind (K3) and RNG (K7). Test API renamed (`setSkills`, `state().skills`, `hud.skills`), error texts ("Skill not owned: …"). `tests/unit/weapons/` → `tests/unit/skills/`; test files, specs and e2e helpers renamed after what they test (`weapons.spec.ts`, `setWeaponOn`, `weaponOf`). Then `grep -ri weapon src tests scripts` must only find intended leftovers. | imports, file names, renamed identifiers and API names, error-message strings | L (mechanical) | Low: the compiler finds most references; the grep finds string ones |
| **K3** | **RO ids and names.** ids, display names, Fire Bolt's count noun, kind `pulse` → `nova`, texture keys (including the `'projectile-bolt'` literal in `Projectile.ts`), bench `novas` **in `debug/bench.ts`, `scripts/bench.mjs` and `tests/e2e/bench.spec.ts`** (bench.mjs would otherwise print `undefined` and pass silently; bench isn't in `verify`, so run `npm run bench` in this step), `scripts/balance-probe.mjs` priority list, README skill names. Test files and helpers named after old ids get renamed (`pulse.spec.ts` → `nova.spec.ts`, `orbitPulseData.test.ts`, `fireball.test.ts`, `setBoltOn`, `pickBolt`, `bringBoltToLevel5`). Catalog order unchanged. Then `grep -rn "'bolt'\|'pulse'\|'orbit'\|Fireball\|Pulse"` over src, tests, scripts. | id strings, names ("Fire Bolt 1" for "Fireball 1"), texture keys, file and helper names; `fireball.test.ts` asserts the new name | M (mechanical) | Low |
| **K4** | **Kind, tags, `requires`, `evolution`.** §3.1 types and data, §3.2 validation + tests. | new tests only | S | Low |
| **K5** | **Tag-based stat pipeline.** §3.3 including the cooldown cap and the pool check on final stats. `SkillLoadout.setModifiers(list)`, `passiveSkillModifiers`, PassiveSystem passes the list. | `SkillLoadout.test.ts` calls `setModifiers` with the new argument, same cases and expected values; new pipeline tests | M | Medium: covered by the bit-identity test and the passive e2e specs |
| **K6** | **Kind modules.** §3.4: `SkillKindBehaviour`, three modules, `SkillSystem` as the ordered driver, nova multi-instance, per-skill `def.radius`, the second-orbit pick-time check. New unit test in `SkillLoadout.test.ts` for that check; a new e2e owning two nova skills isn't possible yet (only one exists), so nova's multi-instance path is covered by the single-nova specs plus code review until phase 11 adds Provoke. | new tests only | M | Medium: frame order; the seeded `state()` comparisons and orbit/nova specs are the net |
| **K7** | **RNG streams.** §3.5. Run `test:soak` **in this step** (both soak specs feed on the card sequence and aren't part of `verify`). Add a decisions line: the seed-1 balance numbers logged in slice 09 are from the single stream and are now stale. | `rng.test.ts`: `gameRng()` → `gameRng('spawns')`; new stream tests | S | Medium: seeded outcomes after a level-up change once. If `balance.spec` (level 7–10 by 2:30), a soak spec or a seeded e2e then fails on a value, **stop and ask** (no seed or range change without the owner) |
| **K8** | **Close.** `verify`, `test:soak`, `bench` (compare with K1; log in perf.md), one `qa-playtester` smoke run (menu → run → level-up with all three skills → pause → end → restart), `/code-review` of the whole phase. Docs: code-rules §2 tree and examples, code-overview, CLAUDE.md (layout line, test hook list, status), dev-plan §3 tree, design-numbers skill names, ro-migration §5 (streams as built), decisions.md, perf.md, roadmap (check phase 9). (`.claude/` and `eslint.config.js` name no weapon paths: nothing to change there.) | — | S | — |

**Order rationale.** The two mechanical renames come first, so every later diff is small and already uses the final names. Shape changes (K4, K5) come before the structural split (K6), so the kind modules are written once against the final `OwnedSkill`. RNG goes last because it is the only step that changes seeded outcomes; on its own, a failure there points at one cause.

**Out of scope** (later phases): statuses and `breakPower` (10), gating offers by `requires` (first class that needs it), evolutions and chests (19), the stat passives STR/INT/… (39), per-family data files (11), new kinds, art.

**K1 result (2026-11-30, commit 4b20e61):** bench p95 1.10 ms (no separation) / 1.30 ms (arcade); 7 pulses, 355 / 803 orbit hits.

## 5. Critic review (2026-11-30)

Verdict: sound with changes. Confirmed: the damage/cooldown bit-identity (§3.3) and the frame order (§3.4) hold. Changes made from its findings:
- nova is multi-instance now and modules read `def.radius` (Swordman owns two novas in phase 11); orbit stays single-instance with a pick-time check (Sight is the only orbit skill in the design: a partial accept);
- `SkillEvolution` covers unions (Lullaby); `damageType` may be null (debuff novas); `SkillFilter.kind` added and `SkillKind` moved to `rules/` (DEX "+projectile speed" must not speed up Sight's turn rate);
- cooldown reduction capped at `MAX_COOLDOWN_REDUCTION`; the pool check runs on final stats;
- one formula per stat written out (no double bonus);
- K3 covers `scripts/bench.mjs` / `bench.spec.ts` / the `'projectile-bolt'` literal / README / test and helper names, with a grep at the end of K2 and K3; the empty lint and `.claude/` items were dropped;
- only the `spawns` and `upgrades` streams are built, with fixed indices; `test:soak` runs inside K7; a decisions line marks the slice 09 seed-1 numbers stale; restart still doesn't reseed.

Nothing rejected.

## 6. Owner decisions for approval

1. Approve the plan, including the test changes listed per step (renames; `setModifiers` call shape in K5; `gameRng('spawns')` in K7). No expected value changes.
2. New first-guess numbers: `MAX_COOLDOWN_REDUCTION = 0.75`, `MAX_NOVA_SKILLS = 6` (neither changes today's game).
3. One commit per step once `verify` is green (as in 6b)?
4. If K7 moves the seed-1 balance run (or a soak spec) out of range, I stop and ask before touching the seed or the range.

## Report
**Status:** DONE · **Date:** 2026-11-30

| Done-when (roadmap phase 9) | Test | Result |
|---|---|---|
| Unit tests for `skillStats` (tag filtering, stacking order) | tests/unit/skills/skillPipeline.test.ts (matchesFilter, tag filtering, stacking order, limits, bit-identity with passives) | pass |
| Skill data validation | tests/unit/skills/skillValidation.test.ts (fixtures per problem), tests/unit/data/skills.test.ts (`skillDataProblems(SKILLS) == []`, tags) | pass |
| RNG streams | tests/unit/shared/rng.test.ts (spawns = run seed generator, independence, determinism, `deriveSeed`) | pass |
| `verify` green, no assertion changed except approved renames | 557 unit, 301 e2e | pass |
| `test:soak` green | soak 5:00 + balance soak (won, level 14) | pass |
| `bench` no worse than before | p95 1.10–1.30 / 1.50–1.70 ms vs baseline re-measured 1.10–1.20 / 1.60, same activity counts | pass |

**Done vs plan:** as planned, plus: `MAX_SKILLS_OF_KIND` + `hasRoomForKind` and a level-up offer filter (K6 review); `onSkillAdded(def)` instead of `(skill)` (keeps the existing test); the kind limit is tested by fixtures, since real data has one orbit and one nova skill; Magnum Break's count noun is `burst`.
**Problems:**
- K5 review: flat cooldown adds could pass the cap and reach 0 ms (half-applied `setModifiers`), fractional count/pierce, modifiers not checked for unowned skills → cooldown floor, rounding, check against every skill and level, `setLevel` order; regression tests first.
- K6 review: `KIND_ORDER` guard could not fire; offers ignored kind limits; untested limit → set-based guard, offer filter, `kindLimits.ts` with tests.
- K7 was committed before its `/code-review` (process slip); the whole-phase review in K8 covered its diff (no K7 finding).
- Phase review: projectile pierce could pass `MAX_PIERCE` (repeat hits) or drop to 0 → pick-time check 1..`MAX_PIERCE`; pre-existing "+-5" card text → `signed()`; texture key literal in `Projectile.ts` → constant. Regression tests first.
- Bench: the single K1 sample (1.30 ms arcade) read as a regression at K8 (1.5–1.7); a back-to-back re-measure of 4b20e61 gave 1.60, so it was noise.
- Seeded balance moved once with the streams: seed-1 run to 2:30 reaches level 8 (was 7), longest gap 26.5 s (was 38 s); in range (decisions.md).

**Open:** QA smoke (SHIP, no findings) did not cover a real tab blur, resize or a natural 5:00 run with spawns. Nova rings share one texture key (fix with Provoke in phase 11) and speed/range 0 is allowed (roadmap Ideas). `requires` and `evolution` are unused until a class needs them.
