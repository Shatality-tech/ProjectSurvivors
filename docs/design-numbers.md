# Design numbers

Balance numbers that slice specs and `src/data/` take their values from. **Status: approved by the owner 2026-11-29.** First guesses from the sanity math in §8, tuned in Phase 5b against real play.

**Rules.** This doc is the source; `src/data/*.ts` holds the same values as typed constants. A change to a number updates both in the same commit and adds a line to `decisions.md` if the change is deliberate (not a 5b tuning pass). Units: pixels at the 960×540 internal resolution, milliseconds, "/s" = per second of run-clock time.

## 1. Player

| Stat | Value | Notes |
|---|---|---|
| Move speed | 160 px/s | Faster than every enemy, so kiting always works. Unchanged from Phase 1. |
| Max HP | 100 | No regen. Unchanged from Phase 1. |
| Body radius | 14 px | |
| Invulnerability after a hit | 500 ms | All damage ignored during it. No knockback. |
| Gem pickup radius | 48 px | Gems inside fly to the player at 300 px/s and keep flying until collected (within player radius + gem radius = 19 px). Magnet passive raises it. Gem: radius 5 px, green `0x5cff8a`. |
| Starting weapon | Bolt L1 | |

## 2. Enemies

All enemies chase the player in a straight line. Contact damage is dealt once on touch, then the player's 500 ms invulnerability applies. No HP scaling over time: difficulty comes from density and mix (§4).

| Id | Role | HP | Speed px/s | Contact dmg | XP | Radius px |
|---|---|---|---|---|---|---|
| `walker` | baseline | 10 | 70 | 8 | 1 | 14 |
| `swarmer` | fast, fragile | 6 | 115 | 5 | 1 | 10 |
| `brute` | slow, tanky | 50 | 50 | 15 | 4 | 22 |
| `boss` | one-off at 4:00 | 2000 | 75 | 30 | 0 | 40 |

- Walker and swarmer die to one L1 Bolt hit (10 dmg); brute takes five.
- Boss: a plain chaser in the MVP (no special attacks). Never recycled; if it is beyond R it is moved onto the spawn ring instead. Killing it wins the run, so it drops no XP.

## 3. XP and levels

- **XP to go from level L to L+1:** `xpToNext(L) = 5 + 4·(L−1) + (L−1)²`
- Values: L1→2: 5, L2→3: 10, L3→4: 17, L4→5: 26, L5→6: 37, L6→7: 50, L8→9: 82, L10→11: 122, L12→13: 170, L13→14: 197.
- Cumulative XP to reach level 5 / 10 / 13: 58 / 393 / 830.
- No level cap. Each level-up offers 3 unique choices (seeded). When fewer than 3 upgrades remain, empty slots are filled with **Heal: +30 HP** (capped at max HP).
- One gem per kill, worth the enemy's XP. Excess XP carries over; several level-ups from one gem open the overlay once per level.

## 4. Waves (density targets)

The spawner spawns at the given rate while fewer than *max alive* enemies are active, choosing the type by the weighted mix with the seeded RNG. Spawns land on the spawn ring (§5) at a random angle.

| Run time | Spawns/s | Max alive | Mix walker / swarmer / brute (%) |
|---|---|---|---|
| 0:00–0:30 | 1.0 | 20 | 100 / 0 / 0 |
| 0:30–1:00 | 1.5 | 35 | 70 / 30 / 0 |
| 1:00–2:00 | 3.0 | 70 | 50 / 50 / 0 |
| 2:00–3:00 | 3.5 | 100 | 40 / 40 / 20 |
| 3:00–4:00 | 5.0 | 150 | 30 / 45 / 25 |
| 4:00–5:00 | 5.0 | 150 | 30 / 50 / 20, plus the boss once at 4:00 (not counted in max alive) |

5:00 with the boss alive is a loss (decisions.md, 2026-11-29).

## 5. World and recycling

| Number | Value | Why |
|---|---|---|
| Spawn ring radius | 600 px from the player | Camera half-diagonal is 551 px; 600 plus enemy radius keeps spawns off screen. |
| Recycle radius R | 900 px | An enemy further than R is returned to the pool and respawned on the ring. No kill, no XP. |
| Gems beyond R | kept | Gems are capped (§6), not recycled. |

## 6. Entity caps (pool sizes)

Pools are preallocated to these sizes and never grow. The benchmark (300 / 200 / 200, dev-plan §4.2) is above the caps, so passing it leaves headroom.

| Pool | Cap | When full |
|---|---|---|
| Enemies | 150 + 1 boss slot | The spawner stops at *max alive* (§4), which never exceeds 150. |
| Projectiles | 100 | The weapon skips that shot. |
| XP gems | 200 | The new gem's XP is added to the oldest active gem instead. |
| Damage numbers (Phase 6) | 60 | The oldest is reused. |

## 7. Weapons and passives (draft for Phases 3 to 5)

Each weapon and passive has 5 levels. Taking a new weapon counts as its L1.

| Weapon | L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|
| **Bolt**: projectile at the nearest enemy; speed 400 px/s, range 400 px, pierce 1 (= hits 1 enemy), body radius 4 px, cyan `0x5ad1ff` | 10 dmg, 800 ms cooldown, 1 bolt | +1 bolt | +5 dmg | −20% cooldown | +1 bolt, +1 pierce |
| **Orbit**: blades circle the player at 70 px, 1 turn / 2 s (clockwise, first blade at +x when taken); each enemy is hit at most once per 500 ms per blade (Haste shortens this); blade radius 8 px, silver `0xe0e6f0` | 1 blade, 8 dmg | +1 blade | +4 dmg | +1 blade | +20 px radius, +25% turn speed |
| **Pulse**: damages every enemy whose centre is within the radius; fires only with an enemy in range; orange ring `0xff9f43` shown 250 ms | 12 dmg, 90 px, 2000 ms cooldown | +15 px | +6 dmg | −20% cooldown | +15 px, +6 dmg |

| Passive | Per level (additive) | At L5 |
|---|---|---|
| Swiftness | +8% move speed | 224 px/s |
| Might | +10% damage | +50% |
| Haste | −8% weapon cooldowns | −40% |
| Magnet | +30% pickup radius | 120 px |

## 8. Sanity math (assumes the player kills ~80% of spawns)

| Minute | Spawns (cum. at end) | XP/s | XP (cum. at end) | Level at end | Gaps between level-ups |
|---|---|---|---|---|---|
| 0:00–1:00 | 75 | 0.8–1.2 | ~60 | 5 | 6–22 s |
| 1:00–2:00 | 255 | 2.4 | ~205 | 7 | 15–27 s |
| 2:00–3:00 | 465 | 4.5 | ~475 | 10 | 18–27 s |
| 3:00–4:00 | 765 | 7.0 | ~895 | 13 | 21–28 s |
| 4:00–5:00 | 1065 | 6.4 | ~1280 | 15 | 28–35 s |

- About 12 picks by 4:00, out of 34 possible (2 new weapons + 12 weapon levels + 20 passive levels), so builds stay incomplete and choices matter. The longest gap stays under the 45 s limit from Phase 5b.
- Early pressure: walkers arrive at 1/s and L1 Bolt fires 1.25/s with one-hit kills. It keeps up, barely; the first level-ups (~6 s, ~15 s) add firepower before 0:30 raises the rate.
- 3:00–4:00 brings ~91 enemy HP/s (5/s × 18.2 average HP). Bolt L5 + Might L3 is ~90 dps single target, plus Orbit and Pulse area damage.
- Boss: ~70–100 dps reaches the boss at 4:00 (bolts also hit fodder), so 2000 HP takes ~20–30 s and leaves ~30 s spare. The boss at 75 px/s can't catch the player (160).

## Resolved questions

1. Boss is a plain chaser in the MVP (no special attacks); revisit in 5b.
2. When fewer than 3 upgrades remain, empty choices are filled with Heal +30 HP.
