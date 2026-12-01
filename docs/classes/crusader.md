# Crusader

Holy shield-bearer. The tankiest class: blocks and reflects contact hits, and turns defence into holy damage around itself. Damage type: physical (shield, spear) and magic (holy: Grand Cross, Heal). Undead in stage 4 (Glast Heim) are its moment.

Rules, kinds, tags, statuses and how evolutions work: [README.md](README.md). ★ = starting skill. RO source: iRO Wiki [Swordman](https://irowiki.org/wiki/Swordman), [Crusader](https://irowiki.org/wiki/Crusader), [Paladin](https://irowiki.org/wiki/Paladin), [Royal Guard](https://irowiki.org/wiki/Royal_Guard) (read 2026-12-01).

**Builds this pool supports** (after the RO Crusader builds): *Grand Cross* (holy area with Faith; Gloria Domini, Genesis Ray at the top), *shield* (Shield Boomerang, Smite, Auto Guard, Reflect Shield; Shield Chain, Shield Press, Reflect Damage), *holy spear* (Holy Cross with Spear Quicken; Vanishing Point, Overbrand).

## Skill pool

From Swordman (built in phase 11; same entries as the Knight's, but different evolutions):

| Skill | Kind | Tags | In the game | Upgrades / Lv 5 |
|---|---|---|---|---|
| Bash | strike | physical, melee | Heavy blow to the nearest enemy within 70 px, 30 px splash. | damage, cooldown, splash. Lv 5 *Fatal Blow*: 25 % stun for 1 s |
| Magnum Break | nova | physical, melee, fire | Fire burst around you (90 px), pushes enemies back, short fire bonus after. | radius, damage, cooldown. Lv 5: burn |
| Provoke | nova | debuff | Every 6 s, enemies within 150 px become *vulnerable* (+15 % damage taken) for 3 s. | radius, %, duration |
| Endure | buff | — | Every 12 s: 2 s of −50 % contact damage. | duration, cooldown. Lv 5: +200 ms invulnerability after hits |
| Sword Mastery | passive | melee | +8 % melee damage per level. | |
| Increase HP Recovery | passive | — | +0.5 HP/s per level. | |

From Crusader:

| Skill | Kind | Tags | In the game | Upgrades / Lv 5 |
|---|---|---|---|---|
| **Holy Cross** ★ | strike | physical, holy, melee, spear | Two-hit cross slash on the nearest enemy within 80 px; 20 % *blind*. | damage, cooldown, blind chance. Lv 5: 40 px splash |
| Grand Cross | nova (cross shape) | magic, holy | Cross-shaped holy blast centred on you, 4 arms of 130 px. +50 % vs undead. RO: uses both ATK and MATK. | arm length, damage, cooldown |
| Shield Boomerang | bounce | physical, shield | Shield bounces between 3 enemies within 250 px. | bounces, damage |
| Smite | line | physical, shield | Shield slam along a 120 px line: pushes enemies back and *stuns* them for 0.5 s. RO: shield hurl with knockback. | length, stun |
| Heal | nova | magic, holy | Every 10 s: heals you 10 HP and deals holy damage to enemies within 120 px, ×2 vs undead. RO hurts only undead; here every enemy takes some, so the card isn't dead outside stage 4. | heal, cooldown, radius |
| Faith | passive | holy | +10 max HP and +5 % holy damage per level. RO: max HP and holy resistance. | |
| Auto Guard | passive | shield | 6 % per level chance to block a contact hit completely. RO *Guard*: shield block chance. | |
| Reflect Shield | passive | shield | Contact damage you take is dealt back to the attacker ×(0.5 × level). RO *Shield Reflect*. | |
| Spear Quicken | passive | melee | Melee skills (Holy Cross, Bash, Magnum Break, Shield Press…): −5 % cooldown and +3 % crit per level. RO: attack speed, crit and flee with spears; widened to melee because Holy Cross is the Crusader's only spear skill, and a passive for one skill is a weak pick. | |

## Evolutions

Both entries at Lv 5 → the evolution replaces the base in its slot; the partner stays ([README.md](README.md) §10).

| Base (Lv 5) | + Partner (Lv 5) | → Evolution (RO class) | In the game |
|---|---|---|---|
| Shield Boomerang | Auto Guard | **Shield Chain** (Paladin *Rapid Smiting*) | The shield bounces between 6 enemies, 5 hits on the last one; every Auto Guard block throws one more. |
| Grand Cross | Heal | **Gloria Domini** (Paladin) | Grand Cross also drops a holy cross from the sky on the 3 toughest enemies in range, and each cast heals 1 HP per enemy hit. |
| Holy Cross | Faith | **Genesis Ray** (Royal Guard) | Pillars of light hit the 5 nearest enemies every 3 s; 30 % *blind*, +50 % vs undead. |
| Holy Cross | Spear Quicken | **Vanishing Point** (Royal Guard) | Long, fast thrust (260 px) on a short cooldown, crit chance +20 %. Second road for Holy Cross: takes the slot instead of Genesis Ray. |
| Smite | Spear Quicken | **Overbrand** (Royal Guard) | Thrust 180 px forward plus a sideways slash; enemies are thrown back and *stunned* 1 s. |
| Magnum Break | Auto Guard | **Earth Drive** (Royal Guard) | The shield slams the ground (140 px, earth): enemies become *vulnerable* (+20 %) for 4 s. Each Auto Guard block fires one. |
| Bash | Sword Mastery | **Shield Press** (Royal Guard) | A shield smash on the nearest enemy, 50 px splash, *stuns* 1.5 s. Heavier than Bash, shorter cooldown. |
| Provoke | Endure | **Battle Chant** (Paladin), union | Every 10 s: enemies within 160 px get a random status (stun, blind, slow or vulnerable) and you get a random 6 s buff (damage, cooldowns, speed or −50 % contact damage). Frees a slot. |
| Faith | Increase HP Recovery | **King's Grace** (Royal Guard), passive | +2 HP/s, and once every 20 s a hit that would take you below 25 % HP is blocked and gives 2 s of invulnerability. |
| Reflect Shield | Increase HP Recovery | **Reflect Damage** (Royal Guard), passive | Reflected damage ×4, and each reflect heals 1 HP (at most 5 HP/s). |
| Heal | Faith | **Hesperus Lit** (Royal Guard) | Every 8 s a column of holy light on you: 160 px, heals 20 HP, strong holy damage (×2 vs undead), 30 % *blind*. |
| Auto Guard | Reflect Shield | **Prestige** (Royal Guard), passive | Block chance 45 %, and damage from boss skills −20 %. RO: DEF up and a chance to avoid magic. |
| Spear Quicken | Sword Mastery | **Inspiration** (Royal Guard), passive | All skills −15 % cooldown, +10 % damage and +10 % crit. RO: a self buff that raises every stat. |
| Sword Mastery | Auto Guard | **Force of Vanguard** (Royal Guard), passive | +40 max HP; each contact hit you take adds a rage counter (max 5, +6 % melee damage each), losing one every 3 s. RO: max HP up, rage counters when hit. |
| Increase HP Recovery | Auto Guard | **Piety** (Royal Guard), passive | +2 HP/s, regen ×2 below 50 % HP, and each block heals 3 HP. RO: holy armour blessing. |

**Shared partners:** Auto Guard (Shield Chain, Earth Drive, Force of Vanguard, Piety, base of Prestige), Spear Quicken (Vanishing Point, Overbrand, base of Inspiration), Faith (Genesis Ray, Hesperus Lit, base of King's Grace), Increase HP Recovery (King's Grace, Reflect Damage, base of Piety), Heal (Gloria Domini, base of Hesperus Lit), Sword Mastery (Shield Press, Inspiration, base of Force of Vanguard). Holy Cross has two roads (holy magic or spear burst).

## RO skills left out

- **Two-Handed Sword Mastery** (Swordman): overlaps Sword Mastery.
- **Spear Mastery, Peco Peco Ride, Cavalier Mastery**: they are the Knight's identity; Spear Quicken covers the Crusader's spear side.
- **Demon Bane, Divine Protection**: bonuses vs demon/undead only; Grand Cross's undead bonus covers it.
- **Cure, Resistant Souls, Defending Aura, Sacrifice, Devotion** (Crusader/Paladin), **Banding** (Royal Guard): party or status-cure skills; single player.
- **Martyr's Reckoning, Cannon Spear, Moon Slasher, Pinpoint Attack, Exceed Break, Shield Spell, Full Throttle** (Paladin/Royal Guard): overlap the evolutions above. Cannon Spear and Martyr's Reckoning (spend HP for damage) can come back as ideas.
