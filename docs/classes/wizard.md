# Wizard

Ranged caster. Low HP, strong area damage and crowd control (slow, freeze, knockback). Damage type: magic. The class with the most actives and the fewest passives, as in RO.

Rules, kinds, tags, statuses and how evolutions work: [README.md](README.md). ★ = starting skill. RO source: iRO Wiki [Mage](https://irowiki.org/wiki/Mage), [Wizard](https://irowiki.org/wiki/Wizard), [High Wizard](https://irowiki.org/wiki/High_Wizard), [Warlock](https://irowiki.org/wiki/Warlock) (read 2026-12-01).

**Builds this pool supports** (after the RO Mage/Wizard builds): *fire* (Fire Bolt, Fire Wall, Sight, Meteor Storm; Crimson Rock, Summon Fire Ball, Comet), *ice control* (Cold Bolt, Frost Diver, Storm Gust; Jack Frost, Frost Misty: RO's "Frost Diver, then a bolt" combo), *lightning* (Lightning Bolt, Jupitel Thunder, Lord of Vermilion; Chain Lightning, Tetra Vortex).

## Skill pool

From Mage (designed for the old phase 12; the MVP's Fire Bolt and Sight exist and change look as noted):

| Skill | Kind | Tags | In the game | Upgrades / Lv 5 |
|---|---|---|---|---|
| **Fire Bolt** ★ | sky-drop (new kind, shared by the three bolts) | magic, fire, bolt | N fire bolts fall from the sky onto one target, one after another (RO look, [../skill-look.md](../skill-look.md) §3); no pierce. Today's projectile Fire Bolt until it is rebuilt. | count, damage, cooldown |
| Cold Bolt | sky-drop | magic, water, bolt | Ice bolts; hits *slow* by 30 % for 1.5 s. | count, damage. Lv 5: 10 % freeze |
| Lightning Bolt | sky-drop | magic, wind, bolt | Fast lightning bolts; +50 % damage on *frozen* or *slowed* targets (RO: Frost Diver turns the target to water, which wind beats). | count, damage |
| Frost Diver | line | magic, water | Ice line toward the nearest enemy; *freezes* every enemy on the line for 1 s. RO freezes one target; freezing one enemy in a horde does nothing. | length, freeze time. Lv 5: 2 s freeze |
| Sight | orbit | magic, fire | Fire orbs circling you. Today's Orbit. | count, damage, radius |
| Fire Wall | wall | magic, fire | Every 6 s, a 120 px wall of fire 60 px ahead of you, across your movement direction, for 3 s. Enemies touching it take damage, are pushed back and *burn*. | length, duration, cooldown. Lv 5: two walls in a V |
| Increase SP Recovery | passive | magic | 4 % per level chance that a magic skill's cooldown resets right after it fires (a small blue sparkle shows it, so the passive is felt). Not the old flat cooldown cut, which overlapped AGI (2026-11-30). | |
| Energy Coat | passive | — | −6 % damage taken per level. RO quest skill: cuts physical damage while SP lasts. | |

From Wizard:

| Skill | Kind | Tags | In the game | Upgrades / Lv 5 |
|---|---|---|---|---|
| Storm Gust | zone | magic, water | Blizzard (140 px) over the densest crowd within 350 px: 10 ticks over 4 s. The 3rd hit on an enemy *freezes* it for 2 s, as in RO. | radius, damage, cooldown |
| Lord of Vermilion | zone | magic, wind | Lightning field (180 px) centred on you, ticking; 15 % *blind*. | radius, damage |
| Meteor Storm | barrage | magic, fire | 4 meteors at random spots within 250 px; 20 % *stun* for 1 s. | meteors 4 → 8, damage |
| Jupitel Thunder | projectile | magic, wind | Thunder ball that hits one enemy 3 times and pushes it back. | hits 3 → 7 |
| Quagmire | zone | magic, earth | Swamp (150 px) around you; enemies inside are *slowed* by 50 %. | radius, duration |
| Sense | passive | magic | +8 % damage per level against elites and bosses. RO: reads a monster's stats and weaknesses. | |

## Evolutions

Both entries at Lv 5 → the evolution replaces the base in its slot; the partner stays ([README.md](README.md) §10).

| Base (Lv 5) | + Partner (Lv 5) | → Evolution (RO class) | In the game |
|---|---|---|---|
| Fire Bolt | Fire Wall | **Crimson Rock** (Warlock) | The falling bolts become one big meteor on the densest group: 120 px blast, strong outward knockback, 1 s *stun*, burns. |
| Sight | Fire Bolt | **Summon Fire Ball** (Warlock) | 3 fire balls circle you; every 2 s one is *Released* at the nearest enemy and explodes (70 px), then reforms. RO: summoned balls released at targets. |
| Cold Bolt | Frost Diver | **Jack Frost** (Warlock) | Every 4 s a freezing burst (160 px) around you. Frozen enemies take ×2 damage from it. |
| Storm Gust | Frost Diver | **Frost Misty** (Warlock) | A drifting freezing mist (200 px) that follows the densest crowd for 5 s: *freezes* everything inside on the 2nd tick, frozen enemies take +30 % damage from all sources. |
| Lightning Bolt | Jupitel Thunder | **Chain Lightning** (Warlock) | Lightning jumps between 9 enemies; ×1.5 on *frozen* targets. |
| Jupitel Thunder | Sense | **Tetra Vortex** (Warlock) | 4 elemental blasts on the toughest enemy (boss first): fire *burns*, water *slows*, wind *knocks back*, earth *stuns* 0.5 s. RO: four hits, one per element. |
| Meteor Storm | Lord of Vermilion | **Comet** (Warlock), union | A comet on the densest crowd every 8 s: 220 px blast, burns, 15 % *blind* in the ring left behind. Frees a slot. RO's top Warlock skill. |
| Quagmire | Sense | **Marsh of Abyss** (Warlock) | The swamp follows you: −60 % speed, and enemies inside are *vulnerable* (+20 %). |
| Increase SP Recovery | Sense | **Mystical Amplification** (High Wizard), passive | Every 6 s your next skill deals +50 % damage with +30 % area. RO: the next spell gets +50 % MATK. |
| Energy Coat | Increase SP Recovery | **Soul Drain** (High Wizard), passive | Each kill by a magic skill heals 1 HP (at most 4 HP/s) and takes 0.1 s off every running cooldown. RO: SP back on kills. |
| Frost Diver | Quagmire | **Sienna Execrate** (Warlock) | The ice line becomes a 300 px wave of stone: enemies on it are *petrified* for 2.5 s (freeze rules, stone look). RO: petrifies an area. |
| Fire Wall | Sight | **Hell Inferno** (Warlock) | Every 7 s a ring of dark fire (130 px) around you for 4 s: enemies crossing it are pushed back and *burn*, and that burn ticks twice as hard. RO: fire plus shadow damage. |
| Sense | Energy Coat | **Recognized Spell** (Warlock), passive | Magic skills +20 % damage and +10 % crit; crits on elites and bosses deal ×2 instead of ×1.5. RO: spells always roll max damage. |

**Shared partners:** Fire Bolt (Summon Fire Ball, base of Crimson Rock), Frost Diver (Jack Frost, Frost Misty, base of Sienna Execrate), Jupitel Thunder (Chain Lightning, base of Tetra Vortex), Sense (Tetra Vortex, Marsh of Abyss, Mystical Amplification, base of Recognized Spell), Increase SP Recovery (Soul Drain, base of Mystical Amplification), Energy Coat (Recognized Spell, base of Soul Drain), Quagmire (Sienna Execrate, base of Marsh of Abyss), Sight (Hell Inferno, base of Summon Fire Ball).

## RO skills left out

- **Napalm Beat, Soul Strike, Fire Ball, Thunderstorm** (Mage): overlap the bolts and Lord of Vermilion; a pool of 14 entries is enough.
- **Safety Wall, Stone Curse, Ice Wall** (Mage/Wizard): blocking cells and petrify on single targets play poorly against hordes. Stone Curse can come back with an earth build.
- **Earth Spike, Heaven's Drive, Fire Pillar, Water Ball, Frost Nova, Sightrasher, Sight Blaster** (Wizard): cut to keep the pool small; Frost Nova lives on as Jack Frost, Sightrasher as Summon Fire Ball. Earth Spike and Heaven's Drive return with Sage.
- **Napalm Vulcan, Gravitational Field, Ganbantein, Stave Crasher** (High Wizard), **Reading Spell Book, Release, Freezing Spell, Intensification, Radius, Drain Life, Soul Expansion, White Imprison, Stasis, Earth Strain, Full Throttle** (Warlock): overlap the evolutions or need SP/spell books. Release is folded into Summon Fire Ball.
