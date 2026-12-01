# Assassin

Fastest class. Melee killer: huge single-target bursts, poison clouds and procs, staying alive by dodging and hiding. Damage type: physical (poison element through Envenom and Enchant Poison; Soul Destroyer is half magic).

Rules, kinds, tags, statuses and how evolutions work: [README.md](README.md). ★ = starting skill. RO source: iRO Wiki [Thief](https://irowiki.org/wiki/Thief), [Assassin](https://irowiki.org/wiki/Assassin), [Assassin Cross](https://irowiki.org/wiki/Assassin_Cross), [Guillotine Cross](https://irowiki.org/wiki/Guillotine_Cross) (read 2026-12-01).

**Hiding (RO rule kept):** while hidden, your skills stop firing, except the ones marked "works from hiding" (Grimtooth, Meteor Assault). Enemies lose track of you and wander. Hallucination Walk lifts the rule.

**Builds this pool supports** (after the RO Assassin builds): *Sonic Blow burst* (Katar Mastery; Cross Impact, Enchant Deadly Poison: RO's EDP + Sonic Blow), *poison* (Envenom, Venom Dust, Venom Splasher, Enchant Poison; Poisonous Smoke, Venom Impression), *blade spin* (Rolling Cutter, the Guillotine Cross leveling skill), *dodge and counter* (Improve Dodge, Poison React; Counter Slash, Hallucination Walk).

## Skill pool

From Thief:

| Skill | Kind | Tags | In the game | Upgrades / Lv 5 |
|---|---|---|---|---|
| Envenom | strike | physical, melee, poison | Stab the nearest enemy within 70 px and *poison* it for 3 s. | damage, cooldown, poison damage |
| Hiding | buff (when hit) | — | When an enemy touches you, you hide for 1.5 s (at most once every 15 s): no contact damage, enemies wander. RO hides on command; a timed hide would pause your damage at random moments, so it fires when you need an escape. | duration 1.5 → 3 s, cooldown 15 → 10 s |
| Double Attack | proc (on hit) | melee | 7 % per level chance for strikes and projectiles to hit twice. | |
| Improve Dodge | passive | — | 4 % per level chance to dodge contact damage (RO "Miss" number), +2 % move speed per level (RO gives Assassins speed). | |
| Steal | proc (on hit) | — | 3 % per level chance on hit to drop an extra small XP gem. | |

From Assassin:

| Skill | Kind | Tags | In the game | Upgrades / Lv 5 |
|---|---|---|---|---|
| **Sonic Blow** ★ | strike (multi-hit) | physical, melee | 8 rapid hits on the nearest enemy within 80 px, preferring the boss; 10 % *stun*. | damage, cooldown. Lv 5: 20 % stun |
| Grimtooth | cone | physical, melee | Spikes burst toward the nearest group (130 px). Works from hiding. | range, damage |
| Venom Knife | projectile | physical, poison | Thrown knife that poisons. RO: Assassin quest skill. | count, damage |
| Venom Dust | zone | poison | Poison cloud (100 px) where you stand, lasts 5 s. | radius, duration |
| Venom Splasher | proc (mark) | physical, poison | Every 6 s marks the toughest enemy nearby; after 2 s it explodes, poisoning a 100 px area. | radius, damage |
| Poison React | proc (when hit) | physical, melee, poison | When an enemy touches you: 10 % per level chance to counter-stab it for 4× damage; always counters *poisoned* attackers. RO: counter vs poison attacks. | chance, damage |
| Katar Mastery | passive | melee | +8 % melee damage per level (RO: katar damage). | |
| Enchant Poison | passive | poison, melee | Melee skills: 6 % per level chance to *poison*; poison +10 % damage per level. RO: poison weapon buff. | |

## Evolutions

Both entries at Lv 5 → the evolution replaces the base in its slot; the partner stays ([README.md](README.md) §10).

| Base (Lv 5) | + Partner (Lv 5) | → Evolution (RO class) | In the game |
|---|---|---|---|
| Sonic Blow | Katar Mastery | **Cross Impact** (Guillotine Cross) | You leap to the toughest enemy within 160 px (boss first) and cut it 7 times with crossing slashes, ×1.5 damage per hit vs Sonic Blow. |
| Sonic Blow | Improve Dodge | **Rolling Cutter** (Guillotine Cross) | Second road for Sonic Blow: a spin (110 px) every 1.5 s; each enemy hit adds a blade counter (max 10). At 10 counters the blades fly out as *Cross Ripper Slasher*: one blade per counter at enemies within 250 px. RO: Rolling Cutter needs Sonic Blow 10; its counters feed Cross Ripper Slasher. |
| Grimtooth | Hiding | **Meteor Assault** (Assassin Cross) | Burst (150 px) around you every 3 s; 20 % *stun* and *blind*. Works from hiding, and coming out of hiding fires one at once. |
| Venom Knife | Katar Mastery | **Soul Destroyer** (Assassin Cross) | Long-range dark shot (500 px) at the toughest enemy, half physical, half magic, pierces 3. |
| Envenom | Double Attack | **Dark Illusion** (Guillotine Cross) | You blink between the 3 nearest enemies, stabbing and poisoning each; 20 % chance to finish with a Cross Impact slash. |
| Venom Dust | Enchant Poison | **Poisonous Smoke** (Guillotine Cross) | The poison cloud (160 px) now follows you and never ends; poison stacks up to 3 times inside it. |
| Venom Splasher | Enchant Poison | **Venom Impression** (Guillotine Cross) | Marks 3 enemies at once; each burst makes enemies in 120 px *vulnerable* (+20 %) and their poison ticks twice as fast. RO: lowers poison resistance. |
| Poison React | Double Attack | **Counter Slash** (Guillotine Cross) | Every counter becomes a slash around you (120 px), not a single stab. |
| Hiding | Improve Dodge | **Hallucination Walk** (Guillotine Cross) | Every 12 s for 4 s: +50 % move speed, 50 % dodge, enemies lose track of you; your skills keep firing. |
| Enchant Poison | Katar Mastery | **Enchant Deadly Poison** (Assassin Cross), passive | All your skills poison; poison stacks up to 3 times; melee skills +30 % damage. RO's EDP: the reason Assassin Crosses hit so hard. |
| Double Attack | Katar Mastery | **Dark Claw** (Guillotine Cross) | 40 % double-hit chance; a double hit leaves a claw mark: the target takes +30 % melee damage for 3 s. RO: the target takes more melee damage. |
| Katar Mastery | Improve Dodge | **Advanced Katar Mastery** (Assassin Cross), passive | Melee skills +30 % damage and +10 % crit. |
| Improve Dodge | Enchant Poison | **Weapon Blocking** (Guillotine Cross), passive | 30 % dodge, +10 % move speed; each dodge makes your next strike skill deal ×2 and *poison*. RO: blocks a melee hit and empowers the next attack. |
| Steal | Enchant Poison | **Create Deadly Poison** (Assassin Cross) | 15 % chance on hit to drop a small XP gem and 2 % to drop a *Poison Bottle*: picking it up gives 8 s in which all your skills *poison* and deal +20 %. RO: crafts the Poison Bottles that EDP needs. |

**Shared partners:** Katar Mastery (Cross Impact, Soul Destroyer, Enchant Deadly Poison, Dark Claw, base of Advanced Katar Mastery), Enchant Poison (Poisonous Smoke, Venom Impression, Create Deadly Poison, Weapon Blocking, base of Enchant Deadly Poison), Double Attack (Dark Illusion, Counter Slash, base of Dark Claw), Improve Dodge (Rolling Cutter, Hallucination Walk, Advanced Katar Mastery, base of Weapon Blocking), Hiding (Meteor Assault, base of Hallucination Walk). Sonic Blow has two roads (single-target burst or blade spin).

## RO skills left out

- **Detoxify, Back Slide, Find Stone, Sand Attack, Stone Fling** (Thief): cures, a dodge-back that takes control from the player, and weak quest attacks.
- **Righthand / Lefthand Mastery** (Assassin): dual-wield penalties don't exist here; Double Attack covers extra hits.
- **Cloaking** (Assassin): a passive that only works during 1.5–3 s of hiding is a wasted slot; its "keep moving and attacking while hidden" lives on in Hallucination Walk.
- **Sonic Acceleration** (Assassin quest): its +damage is part of Cross Impact.
- **Phantom Menace, Cloaking Exceed, Weapon Crush, New Poison Research, New Poison Creation, Poisonous Weapon, Venom Pressure, Antidote, Full Throttle** (Guillotine Cross): overlap the evolutions or need crafted poisons. Weapon Blocking (block a melee hit) is close to Poison React.
