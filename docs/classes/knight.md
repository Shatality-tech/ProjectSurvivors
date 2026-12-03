# Knight

Spear-and-dragon melee bruiser. Hits hard up close, throws enemies around and survives on HP rather than range. Most skills reach 60–200 px, so the player walks into crowds. Damage type: physical (fire through Magnum Break and the dragon).

Rules, kinds, tags, statuses and how evolutions work: [README.md](README.md). ★ = starting skill. RO source: iRO Wiki [Swordman](https://irowiki.org/wiki/Swordman), [Knight](https://irowiki.org/wiki/Knight), [Lord Knight](https://irowiki.org/wiki/Lord_Knight), [Rune Knight](https://irowiki.org/wiki/Rune_Knight) (read 2026-12-01).

**Builds this pool supports** (after the RO Knight builds): *Bowling Bash* (crowd knockback, the classic Knight AoE), *spear* (Pierce, Brandish Spear with Spear Mastery and Peco Peco Ride; Clashing Spiral and Hundred Spears at the top), *fire bruiser* (Magnum Break, Counter Attack → Ignition Break, dragon breath).

## Rework (phase 42, owner 2026-12-03)

Approved changes from the game-design review of 2026-12-03. Slice 42 built DEF, Bash reach, the Provoke taunt and Brandish's densest aim ([design-numbers.md](../design-numbers.md) §24); slice 42b reworked Pierce, removed Spear Stab and re-based Phantom Thrust (§25); the rest lands in 42c–42d.

- **Why:** in bot runs (seeds 1–2, 5:00) a Knight who dodges kills 15–32 enemies and reaches level 3–4; one who stays close reaches level 8 by 2:30 and dies at 2:33. Survivors play is about moving, and 70–90 px reach means moving = not hitting.
- **Knight DEF:** a base −25 % contact damage taken (RO DEF), so wading in is the class fantasy. VIT's Knight bonus adds to it (README §6).
- **Bash:** reach 70 → ~110 px.
- **Provoke → taunt:** each pulse also pulls the enemies in range toward the player (RO: Provoke makes monsters come to you), feeding Magnum Break and Bowling Bash; vulnerable stays.
- **Brandish Spear:** aims at the densest group in range (as Dragon Breath does) instead of the move direction, which hit empty ground while kiting.
- **Pierce reworked (slice 42b):** a `line` skill: 3 thrusts 60 ms apart toward the nearest enemy, each piercing every enemy on the line (no hits-by-size rule, no push); Lv 5 adds a 4th thrust.
- **Spear Stab removed:** the new Pierce covers the line role. **Phantom Thrust** becomes Pierce + Peco Peco Ride (Pierce has two roads: Clashing Spiral with Spear Mastery, Phantom Thrust with Peco Peco Ride). Pool 15 → 14 entries; recipes stay 15 (the Spear Stab recipe became Pierce + Peco Peco Ride); every entry still evolves.
- **Passive evolutions get a visible look:** Aura Blade (blade glow on melee hits), Enchant Blade (element trail), Spear Dynamo, Dragon Training (dragon mount, art in phase 40), Tension Relax (regen glow). Built in slice 42d as temporary looks (tints on the sword / spear hit looks, a ring, an oval mount, a glow).
- **Slot caps** (4 active + 4 passive, starting skill free; slice 42c), a damage-per-skill table on the run-end screen and a HUD skill list ship in the same phase.

## Skill pool

From Swordman (built in phase 11, kept as they are):

| Skill | Kind | Tags | In the game | Upgrades / Lv 5 |
|---|---|---|---|---|
| **Bash** ★ | strike | physical, melee | Heavy blow to the nearest enemy within 110 px, 30 px splash. | damage, cooldown, splash. Lv 5 *Fatal Blow*: 25 % stun for 1 s |
| Magnum Break | nova | physical, melee, fire | Fire burst around you (90 px), pushes enemies back, short fire bonus after. | radius, damage, cooldown. Lv 5: burn |
| Provoke | nova | debuff | Every 6 s, enemies within 150 px become *vulnerable* (+15 % damage taken) for 3 s and are pulled 60 px toward you (never closer than 40 px). | radius, %, duration |
| Endure | buff | — | Every 12 s: 2 s of −50 % contact damage. | duration, cooldown. Lv 5: +200 ms invulnerability after hits |
| Sword Mastery | passive | melee | +8 % melee damage per level. | |
| Increase HP Recovery | passive | — | +0.5 HP/s per level. | |

From Knight:

| Skill | Kind | Tags | In the game | Upgrades / Lv 5 |
|---|---|---|---|---|
| Bowling Bash | strike + knockback | physical, melee | Smashes the nearest enemy (≤ 80 px) and launches it 160 px. Enemies it flies through take the same damage and are pushed too: the gutter ball. RO: up to 4 hits in a 5×5 area with knockback. | damage, launch distance, cooldown. Lv 5: launches 2 enemies |
| Pierce | line (3 thrusts) | physical, spear | 3 quick spear thrusts, 60 ms apart, along a 160 px line at the nearest enemy; each pierces every enemy on the line (RO: Pierce hits several times; we keep the hits, drop the size rule). | damage, length, cooldown. Lv 5: +1 thrust (4) |
| Brandish Spear | cone | physical, spear | 120° sweep, 110 px, at the densest group in range, with knockback. | range, damage, cooldown |
| Spear Boomerang | bounce | physical, spear | Spear thrown out to 300 px that comes back, hitting on both ways. | count, damage, range |
| Spear Mastery | passive | spear | +8 % spear damage per level (RO: +4 ATK per level with spears). | |
| Two-Hand Quicken | passive | melee | −5 % melee cooldowns per level (RO: attack speed buff for two-handed swords; a timed buff adds little here). | |
| Peco Peco Ride | passive | — | +5 % move speed per level; spear skills +6 % range per level. | |
| Counter Attack | proc (when hit) | physical, melee | When an enemy touches you: 8 % per level chance to block that hit and answer with a crit strike on it. | |

## Evolutions

Both entries at Lv 5 → the evolution replaces the base in its slot; the partner stays ([README.md](README.md) §10). A passive evolution keeps its base's Lv 5 effect and adds its own (owner, 2026-12-02; Tension Relax replaces its base's regen with its own +3 HP/s). Numbers: [design-numbers.md](../design-numbers.md) §20.

| Base (Lv 5) | + Partner (Lv 5) | → Evolution (RO class) | In the game |
|---|---|---|---|
| Pierce | Spear Mastery | **Clashing Spiral** (Lord Knight) | Owner's example. A spinning spear drill: 5 hits on the toughest enemy within 150 px (boss first), the last one bursts 60 px. RO: 5 hits, heavier spear = more damage. |
| Spear Boomerang | Spear Mastery | **Hundred Spears** (Rune Knight) | 10 rapid stabs on one target up to 200 px away with 50 px splash; each stab has a 10 % chance to throw a free Spear Boomerang (as in RO). |
| Pierce | Peco Peco Ride | **Phantom Thrust** (Rune Knight) | 3 thrusts on two 260 px lines (nearest and second nearest) that **pull** every enemy hit to your feet: feeds Magnum Break and Bowling Bash. |
| Brandish Spear | Peco Peco Ride | **Dragon Breath** (Rune Knight) | Your dragon breathes a 180 px, 60° fire cone at the densest group every 4 s. Burns. |
| Magnum Break | Counter Attack | **Ignition Break** (Rune Knight) | Bigger burst (160 px), more damage in the inner 60 px, fire. RO needs Counter Attack for it. Each Counter Attack block also fires one. |
| Bash | Sword Mastery | **Sonic Wave** (Rune Knight) | The blow now flies: a blade wave 260 px toward the nearest enemy, hitting everything on the line. Keeps Fatal Blow's stun. |
| Bowling Bash | Two-Hand Quicken | **Wind Cutter** (Rune Knight) | A two-handed spin (120 px) that hits twice and launches enemies outward. RO: hits around you, twice with a two-handed sword. |
| Provoke | Endure | **Frenzy** (Lord Knight), union | One buff, every 15 s for 6 s: +40 % damage, −30 % cooldowns, Endure's −50 % contact damage, and Provoke's mark on enemies within 150 px. Frees a slot. |
| Two-Hand Quicken | Spear Mastery | **Spear Dynamo** (Lord Knight), passive | All your skills: +15 % damage and −10 % cooldowns. RO: ATK and hit up with any weapon. |
| Counter Attack | Increase HP Recovery | **Death Bound** (Rune Knight) | Every 10 s for 3 s: contact damage you take is cut by 50 %, and each hit is dealt back ×5 as a 100 px burst around you. Counter Attack's blocks keep working outside it. RO: reflects damage, half still received. |
| Bowling Bash | Sword Mastery | **Storm Blast** (Rune Knight) | Second road for Bowling Bash: the smash launches the 3 nearest enemies within 100 px, and each one lands with an 80 px wind blast that pushes enemies back. RO: a rune-powered blast around the knight. |
| Sword Mastery | Two-Hand Quicken | **Aura Blade** (Lord Knight), passive | Melee skills +25 % damage, and each melee hit adds a flat bonus that ignores bosses' damage cuts. RO: adds damage that ignores DEF. |
| Spear Mastery | Sword Mastery | **Enchant Blade** (Rune Knight), passive | Spear and melee skills +15 % damage, and each of their hits adds a small magic hit (INT scales it). RO: adds MATK-based damage to weapon hits. |
| Peco Peco Ride | Spear Mastery | **Dragon Training** (Rune Knight), passive | You ride a dragon: +20 % move speed, spear skills +20 % range and +15 % damage. RO: dragon mount, no speed penalty. |
| Increase HP Recovery | Sword Mastery | **Tension Relax** (Lord Knight), passive | +3 HP/s; regen ×3 after 2 s without taking a hit. RO: triples HP regen while resting. |

**Shared partners:** Spear Mastery (Clashing Spiral, Hundred Spears, Spear Dynamo, Dragon Training, base of Enchant Blade), Sword Mastery (Sonic Wave, Storm Blast, Enchant Blade, Tension Relax, base of Aura Blade), Peco Peco Ride (Phantom Thrust, Dragon Breath, base of Dragon Training), Two-Hand Quicken (Wind Cutter, Aura Blade, base of Spear Dynamo), Counter Attack (Ignition Break, base of Death Bound), Increase HP Recovery (Death Bound, base of Tension Relax). Bowling Bash has two roads (two-handed spin or wind blasts). A spear build and a fire build both want Peco Peco Ride; a bruiser build wants Counter Attack.

## RO skills left out

- **Two-Handed Sword Mastery** (Swordman): overlaps Sword Mastery.
- **Cavalier Mastery**: only removes RO's mount attack-speed penalty.
- **Vital Strike, Traumatic Blow, Parry** (Lord Knight): weaker or overlapping in a survivors game; Frenzy, Spear Dynamo and Aura Blade carry the Lord Knight buffs.
- **Dragon Water Breath, Dragon Howling, Rune Mastery, Full Throttle** (Rune Knight): a second breath or rune buffs add little next to Dragon Breath and Frenzy. Dragon Howling (fear) can come back as an idea.
- **Charge Attack** (quest): a dash; movement stays the player's.
