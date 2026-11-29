# Slice 07: Orbit, Pulse, passives, new-weapon acquisition (Phase 5, part 2 of 3)

## Goal

Level-ups can offer the two new weapons (Orbit, Pulse) at level 1 and the four passives (Swiftness, Might, Haste, Magnet), alongside Bolt levels. Taking one adds it to the run: Orbit blades circle the player and hit what they touch, Pulse damages every enemy near the player on a cooldown, passives change speed, damage, cooldowns and pickup radius.

Numbers (design-numbers §7; each weapon and passive has 5 levels, a new weapon counts as its L1):

| Weapon | L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|
| **Orbit**: blades circle the player at 70 px, 180°/s (1 turn / 2 s); each blade hits an enemy at most once per 500 ms | 1 blade, 8 dmg | +1 blade | +4 dmg | +1 blade | +20 px radius, +25% turn speed |
| **Pulse**: damages every enemy whose centre is within the radius | 12 dmg, 90 px, 2000 ms cooldown | +15 px | +6 dmg | −20% cooldown | +15 px, +6 dmg |

| Passive (additive per level) | L1 | L5 |
|---|---|---|
| Swiftness: +8% move speed | 172.8 px/s | 224 px/s |
| Might: +10% damage (all weapons) | ×1.1 | ×1.5 |
| Haste: −8% weapon cooldowns | ×0.92 | ×0.6 |
| Magnet: +30% gem pickup radius | 62.4 px | 120 px |

Catalog order (part of seeded determinism): bolt, orbit, pulse, swiftness, might, haste, magnet. New placeholder looks: Orbit blade radius 8 px, pale silver `0xe0e6f0`; Pulse ring orange `0xff9f43`, shown for 250 ms of run-clock time (see Q5, Q6).

## Acceptance criteria

Common e2e setup unless stated: `/?test=1&seed=1`, `ready`, `setInvincible(true)`, `setSpawning(false)`, player idle at (0, 0). New hooks used below: `setUpgradePool(ids | null)` restricts which catalog entries level-ups may offer (Q1); `setWeapons(on, id)` turns one weapon off (Q2). "Take X" = `setUpgradePool(['X'])`, `grantXp` to the next level, `step(100)`, `pickUpgrade(index of X)`.

**AC-1: Data and rules (pure, unit).**
- Orbit and Pulse stats at every level 1–5 match the table above (`weaponStatsAt`); Orbit L5 radius 90, turn speed 225°/s; Pulse L5 24 dmg, 120 px, 1600 ms.
- Passive modifiers: all levels 0 → speed ×1, damage bonus 0, cooldown reduction 0, pickup ×1. Each passive at L5 → 224 px/s, ×1.5 damage, ×0.6 cooldown, 120 px pickup. Levels outside 0–5 or non-integer → `RangeError`.
- Orbit geometry: with `count` blades, blade k sits at `phase + k·360°/count` (count 1, 2, 3 → 0°; 0°/180°; 0°/120°/240°); one frame at 180°/s advances the phase by 3°; position = player + radius·(cos, sin).
- Re-hit gate (per blade, per enemy slot): first hit on a life → allowed; same slot and life 499 ms later → refused; at 500 ms → allowed; a new life in the same slot → allowed at once.
- Catalog: 7 entries in the order above, unique ids, none equal to `heal`; weapon entries refer to `WEAPONS`, passive entries to `PASSIVES`; every `maxLevel` is 5. `pickUpgrades(UPGRADES, { bolt: 1 }, …)` gives 3 distinct non-Heal choices, each at current + 1 (unowned weapons and passives at level 1), over seeds 1..50. Everything at max level → 3 Heals.
- Weapon data: colours distinct from each other, enemies, player and gem; `MAX_ORBIT_BLADES` ≥ Orbit's count at L5.

**AC-2: Taking a new weapon on level-up.**
- `setUpgradePool(['orbit'])`, `grantXp(5)`, `step(100)` → choices = `{ orbit, 1 }` + 2 Heals. Pick Orbit → `weapons` = Bolt L1 then `{ id: 'orbit', level: 1, damage: 8, count: 1, range: 70 }`; `step(100)` resumes. Next level-up (`grantXp(10)`) offers `{ orbit, 2 }`; picking it gives `count: 2`.
- Same for Pulse: `{ id: 'pulse', level: 1, damage: 12, cooldownMs: 2000, range: 90 }`.
- Full catalog (no `setUpgradePool`), `grantXp(5)`: 3 distinct non-Heal choices, each at current + 1; two fresh pages with seed 1 show identical choices.
- `setUpgradePool(['nope'])` → `TypeError`; `setUpgradePool(null)` restores the full catalog.
- Card text ("Orbit (new)" + what it does; "Might Lv 1" + "+10% damage"): manual / QA.

**AC-3: Orbit.** `setWeapons(false, 'bolt')`, take Orbit.
- After `step(100)`: `orbitBlades` has 1 blade, 70 ± 0.5 px from the player. 500 ms later the blade angle has advanced 90° ± 3°.
- Orbit L2 → 2 blades 180° ± 1° apart; L4 → 3 blades 120° ± 1° apart; L5 → 90 ± 0.5 px from the player and 112.5° ± 3° per 500 ms.
- Hit: right after taking Orbit (before any step), `spawn('walker', 1, { x: 70, y: 0 })`; `step(100)` → that walker has HP 2 (one 8-damage hit); `step(2000)` more → still HP 2 and alive (the re-hit gate, then it sits inside the blade circle).
- `setWeapons(false, 'orbit')`, `step(17)` → `orbitBlades` is empty and no damage is dealt; turning it back on (`step(17)`) shows the blades again. The global `setWeapons(false)` turns Orbit off the same way.

**AC-4: Pulse.** `setWeapons(false, 'bolt')`, take Pulse.
- Right after taking it, spawn a brute at (60, 0) and a walker at (−300, 0). `step(100)` → brute HP 38, walker HP 10 (outside 90 px). `step(1900)` more → brute 38; `step(150)` more → brute 26, walker 10.
- No enemy in range → no pulse, and the cooldown stays ready: take Pulse, `step(3000)` with no enemies, spawn a brute at (60, 0), `step(17)` → brute HP 38.
- Pulse L5 in `weapons`: damage 24, range 120, cooldownMs 1600.
- Ring visual: manual / QA.

**AC-5: Passives.** Fresh page per passive. Every passive-derived value is compared with a tolerance (`toBeCloseTo`), never `toBe` (e.g. 48 × 1.3 = 62.400000000000006); this applies to AC-1's L5 values too.
- Swiftness: take it → `player.speed` 172.8 (± 0.01); `setMove(1, 0)`, `step(1000)` → x grows by 172.8 ± 1.
- Might: take it → Bolt damage 11 (± 0.001); then take Orbit → Orbit damage 8.8 (Might applies to weapons taken later).
- Haste: take it → Bolt `cooldownMs` 736 (± 0.001); then take Pulse → 1840.
- Magnet: take it → `pickupRadius` (top-level state field) 62.4; `dropGem(60, 0, 1)`, `step(500)` → `gems.active === 0`. Control (fresh page, no Magnet): same gem → `gems.active === 1`.
- Passive levels in `state().passives`; second Might pick → level 2, Bolt damage 12.

**AC-6: Restart resets the loadout; old suites still pass.**
- Take Orbit and Might, end the run (`setWeapons(false)`, `setInvincible(false)`, `spawn('brute', 1, { x: 0, y: 0 })`, step until GameOver), restart (Enter, `step(100)`) → `weapons` = Bolt L1 only (damage 10), `passives` all 0, `player.speed` 160, `pickupRadius` 48, `orbitBlades` empty, `orbitBlades` pool entry `{ active: 0, total: 3 }`. No console errors.
- Existing e2e and unit suites pass with only the setup changes in Q1.

## Test plan

| AC | Unit (Vitest) | E2E (Playwright, prod build) | Manual / QA |
|---|---|---|---|
| AC-1 | weapon stats per level, passive modifiers, orbit geometry, re-hit gate, catalog + `pickUpgrades` on the real catalog, colours | | |
| AC-2 | | Orbit/Pulse acquisition via cards, full-catalog choices, determinism, hook validation | card titles and effect text |
| AC-3 | | blade geometry per level, single hit + re-hit gate, per-weapon off | blades look right and spin smoothly |
| AC-4 | | damage, radius, cadence, waits for a target, L5 stats | ring visual |
| AC-5 | | each passive's effect, Might/Haste on later weapons, stacking | |
| AC-6 | | restart baseline, pools, no console errors | |

## Out of scope

- HUD showing owned weapons/passives, menu, soak, bench re-run (slice 08). Bench stays Bolt-only here.
- Balance changes. Known risk for 5b: enemies standing on the player are inside the Orbit circle (70 − 8 − enemy radius) and never get hit; Orbit L1 may feel weak.
- Weapon evolutions, a cap on owned weapons, rerolls/skips, damage numbers (Phase 6).

## Open questions

1. **Test hook `setUpgradePool(ids | null)` and changes to existing tests.** A module flag like `setSpawning` (default null = full catalog, survives restarts, `TypeError` for unknown ids), applied at the next roll. With 7 catalog entries Bolt is no longer always offered and Heal only appears once fewer than 3 entries are left, so existing tests that pick Bolt or Heal break. Fix: `setUpgradePool(['bolt'])` added to the setup of `progression.spec.ts`, `pause.spec.ts` and the `bringBoltToLevel5` helper (used by `boss.spec.ts`), **no assertion changes**. In `tests/unit/upgradePicks.test.ts` the "real catalog" tests use the Bolt entry only (`UPGRADES.filter(u => u.id === 'bolt')`, same assertions), and "every upgrade id refers to an existing weapon" becomes "weapon entries refer to `WEAPONS`, passive entries to `PASSIVES`". OK?
2. **Per-weapon off switch:** `setWeapons(on, id?)`. Without `id` it's today's global flag (unchanged); with `id` it switches one weapon; a weapon acts only when both are on. Needed to test Orbit and Pulse without Bolt hitting the same enemies. OK?
3. **Haste on Orbit.** Recommended: Haste shortens every weapon's cooldown, and Orbit's "cooldown" is its 500 ms per-blade re-hit interval (300 ms at Haste L5). One rule, and Haste helps Orbit builds too. Alternative: Bolt and Pulse only. Which?
4. **Fractional damage.** Might gives 11, 8.8, 13.2…; kept as is, no rounding (enemy HP is already a float). OK?
5. **Mechanics details.** Orbit and Pulse act in `GameScene.update()` after physics (positions match what is drawn; Bolt stays on `PRE_UPDATE`); Orbit phase starts at 0° (+x) when taken, turns clockwise on screen; a blade hits when its circle touches the enemy's circle; Pulse fires only with an enemy in range, is ready when taken, uses run-clock time; kills from Orbit/Pulse go through the same path as Bolt kills (gem, `kills`, boss win). OK?
6. **Looks:** blade radius 8 px, silver `0xe0e6f0`; Pulse ring orange `0xff9f43`, 250 ms, follows the player. Added to design-numbers §7. OK?

All six answered by the owner (2026-11-29): approved as proposed; Q3 takes the recommended option.

## Decisions (owner approved 2026-11-29)

1. Test hook `setUpgradePool(ids | null)` (module flag, default null = full catalog, survives restarts, `TypeError` on unknown ids, applied at the next roll). Existing tests: `setUpgradePool(['bolt'])` added to the setup of `progression.spec.ts`, `pause.spec.ts` and the `bringBoltToLevel5` helper, no assertion changes; `upgradePicks.test.ts` "real catalog" tests use the Bolt entry only; "every upgrade id refers to an existing weapon" becomes the weapon/passive split.
2. `setWeapons(on, id?)`: without `id` the global flag (unchanged); with `id` one weapon; a weapon acts only when both are on.
3. Haste shortens every weapon's `cooldownMs`, including Orbit's 500 ms per-blade re-hit interval.
4. Might damage is fractional, no rounding.
5. Orbit and Pulse act in `GameScene.update()` after physics (hit checks use sprite positions, which Arcade writes back only on POST_UPDATE, so player and enemies are both one frame old: consistent; blade and ring images are placed from `player.body.center` so they don't trail the sprite); Orbit phase 0° (+x) when taken, clockwise on screen, hit = blade circle touches enemy circle; Pulse hits enemy centres within the radius, fires only with an enemy in range, ready when taken; Orbit/Pulse kills share Bolt's kill path.
6. Blade radius 8 px, `0xe0e6f0`; Pulse ring `0xff9f43`, 250 ms, follows the player; added to design-numbers §7.

## Implementation plan

Read the `phaser-patterns` skill first. No new Phaser APIs: blades and the ring are body-less pooled `Image`s like gems, hits are distance checks.

### Files

| File | New/changed | Content |
|---|---|---|
| `src/logic/weaponStats.ts` | changed | `WeaponUpgrade.rangeAdd`, `speedPercent`; `UpgradeLabels`; `describeWeaponUpgrade(upgrade, labels?)` |
| `src/logic/passives.ts` | new | `PassiveId`, `PASSIVE_IDS`, `PassiveLevels`, `StatModifiers`, `statModifiers` |
| `src/logic/orbitMath.ts` | new | `advancePhase`, `bladeAngle`, `bladeOffset`, `RehitGate`, `createRehitGate` |
| `src/data/weapons.ts` | changed | `WeaponId` adds `orbit`, `pulse`; `WeaponDef.kind/name/description/labels`; `MAX_ORBIT_BLADES = 3`, `PULSE_RING_MS = 250`; `isWeaponId` (own-key check like `isEnemyId`) |
| `src/data/passives.ts` | new | `PASSIVES`, `PASSIVE_MAX_LEVEL = 5`, `PASSIVE_PERCENTS` |
| `src/data/upgrades.ts` | changed | `UpgradeDef` union (weapon / passive), 7 entries in catalog order, `isUpgradeId`, `findUpgrade` |
| `src/systems/weaponControl.ts` | changed | per-weapon flags: `setWeaponEnabled(id, on)`; `isWeaponEnabled(id)` = global flag AND per-weapon flag (the only check any weapon uses, Bolt included) |
| `src/systems/upgradePoolControl.ts` | new | `setUpgradePool`, `getUpgradePool` |
| `src/systems/OrbitBlades.ts` | new | blade pool (3), phase, re-hit gates, hits |
| `src/systems/PulseEmitter.ts` | new | ring image, fire + hits |
| `src/systems/PassiveSystem.ts` | new | passive levels, applies modifiers to player/weapons/gems |
| `src/systems/WeaponSystem.ts` | changed | `addWeapon`, modifiers, per-weapon flag, `updateAreaWeapons`, hit callback, `describe()` adds `range`, `speed` |
| `src/systems/ProgressionSystem.ts` | changed | rolls over the (pool-filtered) catalog with weapon + passive levels; applies all three kinds |
| `src/systems/GemSystem.ts` | changed | `setPickupRadius(px)`, `pickupRadius` |
| `src/entities/Player.ts` | changed | `setMoveSpeed(px)`; `speed` becomes a getter |
| `src/scenes/GameScene.ts` | changed | `damageEnemy` (shared kill path), `passives`, area weapons in `update()` |
| `src/scenes/LevelUpScene.ts` | changed | `describeChoice` for new weapons, weapon levels with labels, passives |
| `src/scenes/BootScene.ts` | changed | textures per weapon kind |
| `src/debug/testHooks.ts` | changed | `setWeapons(on, id?)`, `setUpgradePool`, state additions |
| `docs/design-numbers.md` | changed (main session, docs step) | §7 looks (decision 6) |
| tests (test-author) | changed | per decision 1 only, plus a new `setUpgradePool` helper in `progressionHelpers.ts` |

### Interfaces

```ts
// logic/weaponStats.ts (additions)
export interface WeaponUpgrade {
  /* existing fields */
  /** px added to range (Bolt travel, Orbit radius, Pulse radius). */
  readonly rangeAdd?: number;
  /** speed change in percent: +25 = 25% faster (Orbit turn speed). */
  readonly speedPercent?: number;
}
/** Nouns for card text. Default { count: 'bolt', range: 'range', speed: 'speed' } keeps today's Bolt text. */
export interface UpgradeLabels { readonly count: string; readonly range: string; readonly speed: string }
/** Parts in order count, damage, pierce, cooldown, range, speed:
 *  "+1 blade", "+4 damage", "-20% cooldown", "+20 px radius", "+25% turn speed". */
export function describeWeaponUpgrade(upgrade: WeaponUpgrade, labels?: UpgradeLabels): string;
// weaponStatsAt: range += rangeAdd; speed = speed * (100 + speedPercent) / 100 (same loop as cooldownPercent).

// logic/passives.ts
export type PassiveId = 'swiftness' | 'might' | 'haste' | 'magnet';
export const PASSIVE_IDS: readonly PassiveId[]; // catalog order
export type PassiveLevels = Readonly<Record<PassiveId, number>>;
/** Combined effect of all passives. */
export interface StatModifiers {
  readonly moveSpeedMultiplier: number;    // 1 + swiftness% * L / 100
  readonly damageBonus: number;            // might% * L / 100   (input to scaledDamage)
  readonly cooldownReduction: number;      // haste% * L / 100   (input to scaledCooldown)
  readonly pickupRadiusMultiplier: number; // 1 + magnet% * L / 100
}
/** percentPerLevel = { swiftness: 8, might: 10, haste: 8, magnet: 30 } (all positive).
 *  RangeError unless every level is an integer in [0, maxLevel]. Allocates (pick time only). */
export function statModifiers(levels: PassiveLevels, percentPerLevel: PassiveLevels, maxLevel: number): StatModifiers;

// logic/orbitMath.ts (no allocation)
/** (phase + degreesPerSecond * FRAME_MS / 1000 * frames) mod 360. */
export function advancePhase(phaseDegrees: number, degreesPerSecond: number, frames: number): number;
/** phase + index * 360 / count, mod 360. RangeError unless 0 <= index < count. */
export function bladeAngle(phaseDegrees: number, index: number, count: number): number;
/** Writes radius * (cos, sin) of angleDegrees into out (screen coords: +y down, so increasing angle is clockwise). */
export function bladeOffset(angleDegrees: number, radius: number, out: Vec2): Vec2;
/** Per-blade memory of when each enemy slot was last hit (typed arrays sized slotCount). */
export interface RehitGate {
  /** True (and records nowMs) if slot holds a different life than last time, or nowMs - lastHit >= intervalMs. */
  tryHit(slot: number, lifeId: number, nowMs: number, intervalMs: number): boolean;
  reset(): void;
}
export function createRehitGate(slotCount: number): RehitGate;
```

### Data

```ts
// data/weapons.ts
export type WeaponId = 'bolt' | 'orbit' | 'pulse';
export type WeaponKind = 'projectile' | 'orbit' | 'pulse';
export interface WeaponDef {
  readonly id: WeaponId; readonly kind: WeaponKind; readonly name: string;
  /** Card text when offered as a new weapon. */
  readonly description: string;
  readonly color: number;
  /** projectile: body radius; orbit: blade radius; pulse: ring texture radius (scaled to the pulse radius). */
  readonly radius: number;
  readonly labels: UpgradeLabels;
  readonly base: WeaponStats; readonly upgrades: readonly WeaponUpgrade[];
}
// Stat meaning per kind (doc comment on WeaponDef): range = Bolt travel / Orbit radius / Pulse radius;
// cooldownMs = fire interval (Bolt, Pulse) / per-blade re-hit interval (Orbit); speed = px/s (Bolt) /
// degrees per second (Orbit) / unused (Pulse); count = bolts / blades / unused; pierce unused outside Bolt.
bolt:  { kind: 'projectile', name: 'Bolt', description: 'Fires at the nearest enemy, 10 damage',
         labels: { count: 'bolt', range: 'range', speed: 'speed' }, ...today }
orbit: { kind: 'orbit', name: 'Orbit', description: '1 blade circles you, 8 damage', color: 0xe0e6f0, radius: 8,
         labels: { count: 'blade', range: 'radius', speed: 'turn speed' },
         base: { damage: 8, cooldownMs: 500, count: 1, pierce: 0, speed: 180, range: 70 },
         upgrades: [{ countAdd: 1 }, { damageAdd: 4 }, { countAdd: 1 }, { rangeAdd: 20, speedPercent: 25 }] }
pulse: { kind: 'pulse', name: 'Pulse', description: 'Hits every enemy within 90 px, 12 damage every 2 s', color: 0xff9f43, radius: 64,
         labels: { count: 'pulse', range: 'radius', speed: 'speed' },
         base: { damage: 12, cooldownMs: 2000, count: 1, pierce: 0, speed: 0, range: 90 },
         upgrades: [{ rangeAdd: 15 }, { damageAdd: 6 }, { cooldownPercent: -20 }, { rangeAdd: 15, damageAdd: 6 }] }

// data/passives.ts
export interface PassiveDef { readonly id: PassiveId; readonly name: string; readonly percentPerLevel: number; readonly effect: string }
export const PASSIVES: Readonly<Record<PassiveId, PassiveDef>> = {
  swiftness: { name: 'Swiftness', percentPerLevel: 8,  effect: '+8% move speed' },
  might:     { name: 'Might',     percentPerLevel: 10, effect: '+10% damage' },
  haste:     { name: 'Haste',     percentPerLevel: 8,  effect: '-8% cooldowns' },
  magnet:    { name: 'Magnet',    percentPerLevel: 30, effect: '+30% pickup radius' },
};
export const PASSIVE_MAX_LEVEL = 5;
export const PASSIVE_PERCENTS: PassiveLevels; // derived from PASSIVES

// data/upgrades.ts
export type UpgradeDef =
  | { readonly id: WeaponId; readonly kind: 'weapon'; readonly name: string; readonly maxLevel: number }
  | { readonly id: PassiveId; readonly kind: 'passive'; readonly name: string; readonly maxLevel: number };
export const UPGRADES: readonly UpgradeDef[]; // bolt, orbit, pulse, swiftness, might, haste, magnet; all maxLevel 5
export function isUpgradeId(value: string): boolean;
export function findUpgrade(id: string): UpgradeDef | undefined;
```

### Systems

**WeaponSystem**
- Constructor `(scene, player, enemies, poolSize, hitEnemy: (enemy: Enemy, damage: number) => void, isRunEnded: () => boolean)`. Also creates `OrbitBlades` and `PulseEmitter` (always, so their objects are preallocated per run). Starts with Bolt L1 as today.
- `OwnedWeapon` = `{ def, level, levelStats, stats, cooldown }`: `levelStats` from `weaponStatsAt`; `stats` = `levelStats` with `damage = scaledDamage(levelStats.damage, damageBonus)` and `cooldownMs = scaledCooldown(levelStats.cooldownMs, cooldownReduction)`; `cooldown.setDuration(stats.cooldownMs)`. One private `refreshStats(weapon)` used by add, setLevel and setModifiers.
- `addWeapon(id)`: Error if owned; pushes it at L1 with the current modifiers; for kind `orbit` calls `orbit.activate()` (phase 0, gates reset). Owned order = order taken.
- `setModifiers(damageBonus, cooldownReduction)`: stores them, `refreshStats` on every owned weapon.
- `update(nowMs)` (PRE_UPDATE, unchanged timing): projectile range release as today; fires only weapons of kind `projectile` with `isWeaponEnabled(def.id)` (replaces the `areWeaponsEnabled()` early return).
- `updateAreaWeapons(tickedFrames, nowMs)`: called from `GameScene.update()`. Dispatch on `def.kind`, never on ids (rule 2): kind `orbit` → `orbit.update(stats, tickedFrames, nowMs, isWeaponEnabled(def.id))` (no orbit owned → `orbit.hideAll()`); kind `pulse` → `pulse.update(...)`. Order: Orbit before Pulse. Constructor gets `isRunEnded: () => boolean`; once it is true mid-call (Orbit killed the boss) Pulse is skipped (no fire, no ring on the frozen end frame), and both loops stop hitting.
- `destroy()`: also `orbit.destroy()` and `pulse.destroy()` (plain groups/images don't destroy themselves).
- `fireAt`: Error also if the weapon's kind is not `projectile`.
- `describe()` entries add `range` and `speed` (effective stats).
- `orbitBladePositions(): { x: number; y: number }[]` (state only).

**OrbitBlades** (`systems/OrbitBlades.ts`)
- Constructor `(scene, player, enemies, hitEnemy)`: plain group of `MAX_ORBIT_BLADES` Images, texture `orbit-blade`, depth 2, hidden (two-loop preallocation as gems). `registerPool({ name: 'orbitBlades', active: visible blades, total: 3 })`. One `RehitGate` per blade sized `enemies.members().length` (151, bench 301).
- `activate()`: phase 0, reset gates.
- `update(stats, tickedFrames, nowMs, enabled)`: disabled → `hideAll()`, return. `phase = advancePhase(phase, stats.speed, tickedFrames)`. Blades `k < stats.count`: position = `player.body.center` + `bladeOffset(bladeAngle(phase, k, count), stats.range)`, visible; others hidden. If `tickedFrames > 0`: for each visible blade k, for each enemy member i (index = slot): active and `dx² + dy² <= (bladeRadius + enemy.def.radius)²` and `gates[k].tryHit(i, enemy.lifeId, nowMs, stats.cooldownMs)` → `hitEnemy(enemy, stats.damage)`; stop when `isRunEnded()`. Hit distances use `player.x/y` and `enemy.x/y` (both one frame old, consistent), drawing uses `body.center`. No allocation.
- `hideAll()`, `positions()` (allocates; visible blades only), `destroy()` (`group.destroy(true)`).

**PulseEmitter** (`systems/PulseEmitter.ts`)
- One Image, texture `pulse-ring`, depth 0.6, hidden; `visibleUntilMs`; `destroy()`.
- `update(stats, cooldown, tickedFrames, nowMs, enabled)`: ring follows `player.body.center` while `nowMs < visibleUntilMs` (alpha = remaining / `PULSE_RING_MS`), else hidden. If `tickedFrames > 0`, enabled, `cooldown.isReady(nowMs)` and any active enemy centre is within `stats.range` (squared distances) → `cooldown.tryFire(nowMs)`, `hitEnemy(enemy, stats.damage)` for every active enemy within range, show the ring at scale `stats.range / def.radius` (64), `visibleUntilMs = nowMs + PULSE_RING_MS`.

**PassiveSystem** (`systems/PassiveSystem.ts`)
- `(player, weapons, gems)`; levels all 0. `levelOf(id)`, `levels(): Record<string, number>` (allocates), `setLevel(id, level)` (RangeError outside 0..5) then `apply()`: `m = statModifiers(levels, PASSIVE_PERCENTS, PASSIVE_MAX_LEVEL)`; `player.setMoveSpeed(PLAYER.speed * m.moveSpeedMultiplier)`; `weapons.setModifiers(m.damageBonus, m.cooldownReduction)`; `gems.setPickupRadius(PLAYER.gemPickupRadius * m.pickupRadiusMultiplier)`.

**ProgressionSystem**
- Constructor `(weapons, passives, player)`.
- `roll()`: `pool = getUpgradePool()`; catalog = `pool === null ? UPGRADES : UPGRADES.filter(u => pool.has(u.id))`; levels = `{ ...weapons.ownedLevels(), ...passives.levels() }`; `pickUpgrades(catalog, levels, gameRng(), 3)`. (Filtering doesn't touch the RNG, so a Bolt-only pool consumes the RNG exactly as Phase 4 did.)
- `choose()`: Heal as today; else `findUpgrade(choice.id)`: weapon → level 1 ? `weapons.addWeapon(id)` : `weapons.setLevel(id, level)`; passive → `passives.setLevel(id, level)`. Remove the Phase 5 comment.

**GemSystem**: `setPickupRadius(px)` (RangeError unless finite > 0) stores radius and its square; `pickupRadius` getter; `update` uses the field instead of the module constant.

**Player**: private `moveSpeed` initialised to `PLAYER.speed`; `get speed()`; `setMoveSpeed(px)` (RangeError unless finite > 0). PlayerController already reads `player.speed` every frame.

### GameScene
- Extract `private readonly damageEnemy = (enemy: Enemy, amount: number): void` from `onProjectileHit`: `runEnded` guard, `enemy.active` check, `takeDamage`, on kill: release, `kills++`, boss → `bossKilled` + `checkOutcome()`, else gem drop. `onProjectileHit` keeps its own guards and hit list, then calls `damageEnemy(enemy, projectile.damage)`.
- `create()`: `new WeaponSystem(..., this.damageEnemy, () => this.runEnded)`; after gems: `this.passives = new PassiveSystem(this.player, this.weapons, this.gems)`; `new ProgressionSystem(this.weapons, this.passives, this.player)`. Public field `passives`.
- `update()`: after `checkOutcome(); if (this.runEnded) return;` → `this.weapons.updateAreaWeapons(tickedFrames, this.clock.elapsedMs); if (this.runEnded) return;` (a boss kill by Orbit/Pulse ends the run) → spawner, gems, HUD as today.

### LevelUpScene `describeChoice`
- Heal as today. Weapon at level 1 → title "`<name>` (new)", effect `def.description`; level ≥ 2 → title "`<name>` Lv N", effect `describeWeaponUpgrade(def.upgrades[level - 2], def.labels)`. Passive → title "`<name>` Lv N", effect `PASSIVES[id].effect`.

### BootScene
- Per weapon by kind: `projectile` → filled circle `projectile-<id>` (today); `orbit` → filled circle `orbit-blade` (radius 8) with a thin dark outline; `pulse` → stroked ring `pulse-ring` (stroke at `r − 2` with a 3 px line so it isn't clipped, the weapon colour), texture 2r × 2r with r = `def.radius` (64).

### Test hooks
- `setWeapons(on, id?)`: no id → `setWeaponsEnabled(on)` (unchanged); id → `TypeError` unless `isWeaponId(id)` (own keys, so 'toString' is rejected), then `setWeaponEnabled(id, on)`.
- `setUpgradePool(ids: string[] | null)`: null → reset; `TypeError` unless an array of `isUpgradeId` strings; `[]` is allowed and gives 3 Heals. Doc: survives restarts, applies at the next roll.
- `TestState` additions (top level, so `player.spec.ts`'s exact `toEqual` on `state().player` holds): `pickupRadius: number | null`; `passives: { swiftness, might, haste, magnet } | null`; `orbitBlades: { x: number; y: number }[]` (empty before ready / not owned / off); `enemyList: { type: string; x: number; y: number; hp: number }[]` (active regular enemies in slot order; empty before ready); `weapons[]` entries gain `range`, `speed`.

### Order of work
1. Logic (`weaponStats` additions, `passives`, `orbitMath`) + data (`weapons`, `passives`, `upgrades`); unit tests green.
2. Player speed setter, GemSystem radius setter, weaponControl per-weapon flag, upgradePoolControl.
3. WeaponSystem (add, modifiers, kinds) + OrbitBlades + PulseEmitter + BootScene textures; GameScene `damageEnemy` + area-weapon call.
4. PassiveSystem + ProgressionSystem + LevelUpScene.
5. Test hooks; full `npm run verify` (old suites must pass with the decision-1 setup changes only).

### Risks
- Kill-path refactor: Bolt behaviour must not change (weapons/boss/progression e2e catch it).
- Orbit's `RehitGate` slot count must match `enemies.members().length`, including the bench's 301 slots.
- A full-catalog level-up consumes 5 RNG ints instead of 3, shifting later spawn angles in seeded runs that level up without `setUpgradePool`. Tests comparing two same-seed pages are unaffected.

### Critic (2026-11-29): sound with changes, applied
All AC numbers verified against the code (frame order, cooldown, re-hit, magnet, XP steps). Applied: `isWeaponEnabled` includes the global flag (and AC-3 checks `setWeapons(false)` stops Orbit); blade/ring drawn from `player.body.center` (sprites are written back on POST_UPDATE, so decision 5's "positions match" reason was wrong; hits stay consistent); `isRunEnded` stops Pulse after an Orbit boss kill; AC-6 adds `setWeapons(false)` so Bolt can't kill the brute first (12-frame race); AC-3 disable needs `step(17)`; Orbit/Pulse `destroy()`; `PULSE_RING_TEXTURE_RADIUS` dropped for `def.radius`; `MAX_ORBIT_BLADES` unit-checked; ring stroke at r − 2; dispatch on `def.kind`; own-key `isWeaponId`; `setUpgradePool([])` → 3 Heals; `toBeCloseTo` for passive values. Rejected: none.

### During implementation
- `pickupRadius` moved from `state().player` to top-level `state().pickupRadius`: `player.spec.ts` AC-2 does an exact `toEqual` on `state().player` (same reason slice 06 put `enemyTypes`/`boss` at the top level). New slice-07 tests follow; no old assertion changes.
- `describeWeaponUpgrade` part order is count, range, damage, pierce, cooldown, speed (Pulse L5 reads "+15 px radius, +6 damage", as the tests and the AC text expect).

## Report
**Status:** DONE · **Date:** 2026-11-29

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/passives.test.ts, orbitMath.test.ts, orbitPulseData.test.ts, upgradePicks.test.ts "AC-1: ..." | pass |
| AC-2 | tests/e2e/acquisition.spec.ts "AC-2: ..." | pass; card text: QA pass |
| AC-3 | tests/e2e/orbit.spec.ts "AC-3: ..." | pass; blade look/spin: QA pass |
| AC-4 | tests/e2e/pulse.spec.ts "AC-4: ..." | pass; ring visual: QA pass (fade curve not checked) |
| AC-5 | tests/e2e/passives.spec.ts "AC-5: ..." | pass |
| AC-6 | tests/e2e/loadoutRestart.spec.ts "AC-6: ..." + all older suites | pass |

`npm run verify` (main session, after review fixes): 33 unit files / 322 tests, 186 e2e, all green.

**Done vs plan:** As planned, plus: `pickupRadius` is top-level in `state()` (not in `player`); `describeWeaponUpgrade` part order count, range, damage, pierce, cooldown, speed; `EnemySystem.activeList()` added for `state().enemyList`; review added `WeaponSystem.hideEffects()` (called from `endRun`) and a pick-time RangeError when Orbit's count exceeds `MAX_ORBIT_BLADES`.
**Problems:**
- Critic: 3 MAJOR (global weapons flag must gate Orbit/Pulse; visuals trailed because sprites are written back on POST_UPDATE; boss kill by Orbit let Pulse still fire) + 8 MINOR; all applied to the plan before coding.
- Implementer blocked: `player.spec.ts` exact `toEqual` on `state().player` vs new `player.pickupRadius` → field moved to top level (slice 06 precedent), no old assertion changed; unused import lint error in a new test fixed.
- Code review: 6 nits; fixed blade-count guard, ring on frozen end frame, misplaced doc comment, signed card text; card-text vs base-stats covered by a new unit test; CLAUDE.md hook list/status already updated in the docs step.
**Open:** QA MINOR: favicon 404 (in Ideas); Pulse ring frozen faintly under the level-up/pause overlay (added to Ideas); Orbit can't hit enemies parked on the player (Ideas, 5b). No tests for the review-fix behaviours (blade-count RangeError, ring hidden on run end, negative step text). Not verified: boss win via Orbit/Pulse, tab blur with Orbit/Pulse owned, a full 5:00 real-time run with the new weapons, Lv 3–4 and passive Lv 2+ card text by eye. Bench still Bolt-only (slice 08).
