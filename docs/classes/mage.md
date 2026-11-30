# Mage family

Ranged caster. Low HP, strong area damage and crowd control (slow, freeze). Damage type: magic.

Rules, kinds, tags and statuses: [README.md](README.md). ★ = signature, granted when the class is taken.

| Route | Fantasy | Plays |
|---|---|---|
| Mage → **Wizard** → **Warlock** | the AoE nuker | big ground spells, freezes, meteors |
| Mage → **Sage** → **Sorcerer** | the bolt battle-mage | many bolts, auto-casts, elemental spirits |

The **bolt** tag ties the Sage route together: Fire, Cold and Lightning Bolt and Earth Spike are bolts, and Sage and Sorcerer masteries buff all of them.

## Mage (1st class, menu pick)

| Skill | Kind | Tags | In the game | Upgrades / Lv 5 |
|---|---|---|---|---|
| **Fire Bolt** ★ | projectile | magic, fire, bolt | Bolts at the nearest enemy. Today's Fireball (Bolt). | count, damage, cooldown, pierce (as today) |
| Cold Bolt | projectile | magic, water, bolt | Ice bolts; hits *slow* by 30 % for 1.5 s. | count, damage. Lv 5: 10 % freeze |
| Lightning Bolt | projectile | magic, wind, bolt | Fast bolt that pierces 2 enemies. | count, pierce, damage |
| Frost Diver | line | magic, water | Ice line toward the nearest enemy; *freezes* the first enemy hit for 2 s. | length, freeze time. Lv 5: freezes all on the line |
| Sight | orbit | magic, fire | A flame circling you. Today's Orbit. | count, damage, radius (as today) |
| Fire Wall | wall | magic, fire | Every 6 s, a 120 px wall of fire 60 px ahead of you, across your movement direction, for 3 s. Enemies touching it take damage, are pushed back and *burn*. Replaced Increase SP Recovery, which overlapped AGI (owner, 2026-11-30). | length, duration, cooldown. Lv 5: two walls in a V |


## Evolutions

A skill at Lv 5 + its partner owned (any level) → the evolution is offered in the next chest and replaces the skill in its slot ([README.md](README.md) §10).

| Skill Lv 5 | + Partner | → Evolution | In the game |
|---|---|---|---|
| Sight | Fire Wall | **Sightrasher** | Every 5 s the circling flames burst outward as a fire nova (130 px) that pushes enemies back. |
| Cold Bolt | Frost Diver | **Frost Nova** (Wizard) | Every 4 s an ice burst around you (120 px) *freezes* enemies for 1.5 s. Keeps the bolt tag for Sage masteries. |

## Wizard (2nd class, level 10)

| Skill | Kind | Tags | In the game | Upgrades / Lv 5 |
|---|---|---|---|---|
| **Storm Gust** ★ | zone | magic, water | Blizzard (140 px) over the densest crowd within 350 px: 10 ticks over 4 s. The 3rd hit on an enemy *freezes* it for 2 s, as in RO. | radius, damage, cooldown |
| Lord of Vermilion | zone | magic, wind | Lightning field (180 px) centred on you, ticking; 15 % *blind*. | radius, damage |
| Meteor Storm | barrage | magic, fire | 4 meteors at random spots within 250 px; 20 % *stun* for 1 s. | meteors 4 → 8, damage |
| Jupitel Thunder | projectile | magic, wind | Thunder ball that hits one enemy 3 times and pushes it back. | hits 3 → 7 |
| Quagmire | zone | magic, earth | Swamp (150 px) around you; enemies inside are *slowed* by 50 %. | radius, duration |
| **Mystical Amplification** (mastery, *fold: High Wizard*) | mastery | magic | Mage skills: +8 % damage and +8 % area per level. | Lv 5: Fire Wall and Sight +30 % damage |

## Sage (2nd class, level 10)

| Skill | Kind | Tags | In the game | Upgrades / Lv 5 |
|---|---|---|---|---|
| **Hindsight** ★ (Auto Spell) | proc | magic, bolt | When any other skill hits, 10 % chance to cast one of your bolts (Fire, Cold or Lightning, at its level) at that enemy. No bolts owned: Fire Bolt level 1. | chance 10 → 30 % |
| Earth Spike | projectile | magic, earth, bolt | Spikes erupt under the nearest enemies (no travel time). Counts as a bolt. | count, damage |
| Heaven's Drive | zone | magic, earth | Spikes burst in a 120 px area around the densest group. | radius, damage |
| Volcano | aura | magic, fire | Ground field (120 px) under you: +10 % fire and bolt damage, burns enemies inside. | radius, bonus |
| Magic Rod | buff | — | Every 10 s, a barrier absorbs the next hit. | cooldown 10 → 6 s |
| **Double Casting** (mastery, *fold: Professor*) | mastery | bolt | All bolt skills: 20 % chance per level to cast twice. | Lv 5: always cast twice |

## Warlock (3rd class, level 25, from Wizard)

| Skill | Kind | Tags | In the game | Upgrades / Lv 5 |
|---|---|---|---|---|
| **Comet** ★ | barrage (one big impact) | magic, neutral | A comet hits the densest crowd every 8 s: 220 px blast, burns. | damage, cooldown |
| Chain Lightning | chain | magic, wind | Lightning jumps between 4 enemies. | jumps 4 → 9 |
| Crimson Rock | zone | magic, fire | Meteor lands on a target: strong outward knockback and 1 s *stun*. | radius, damage |
| Jack Frost | nova | magic, water | Freezing burst (160 px). Frozen enemies take ×2 damage from it. | radius, damage |
| Tetra Vortex | strike | magic, fire/water/wind/earth | 4 elemental hits on one target, preferring the boss. | damage |
| **Recognized Spell** (mastery) | mastery | magic | Wizard skills: +8 % damage per level, Storm Gust +1 tick, Meteor Storm +1 meteor per level. | |

## Sorcerer (3rd class, level 25, from Sage)

| Skill | Kind | Tags | In the game | Upgrades / Lv 5 |
|---|---|---|---|---|
| **Summon Spirits** ★ | companion | magic, elements | An elemental spirit circles you and casts its element's bolt every 1.5 s. Levels add spirits: Agni (fire), Aqua (water), Ventus (wind), Tera (earth). | spirits 1 → 4, damage |
| Psychic Wave | zone | magic, ghost | Rippling field at the densest group, many ticks. | radius, damage |
| Varetyr Spear | line | magic, wind | Lightning spear; 0.5 s *stun*. | damage, stun |
| Diamond Dust | zone | magic, water | Ice field; 25 % *freeze*. | radius, chance |
| Earth Grave | zone | magic, earth | Spikes from below; poison-like bleed (damage over time). | radius, damage |
| **Spell Fist** (mastery) | mastery | bolt | Sage skills: Hindsight +4 % chance per level, bolts gain a small elemental splash (30 px). | Lv 5: Earth Spike and Heaven's Drive +30 % area |
