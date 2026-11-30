# Classes and job system

How Ragnarok Online (RO) classes are adapted to this survivors game. **Status: approved by the owner 2026-11-30** (roadmap phase 8). Numbers here are first guesses that show intent. Exact values go into `docs/design-numbers.md` when the phase that builds them starts.

The genre stays the same: auto-attacking hero, waves, XP gems, level-up picks. What changes is *who* you play and *what* the level-up cards offer. The run structure (stages, bosses, locations) is in [../ro-migration.md](../ro-migration.md). Genre research, RO skill translation rules and pending proposals (boss break bar, evolutions, cards): [../genre-research.md](../genre-research.md).

Families (one file each):

- [Swordman](swordman.md): Knight → Rune Knight, Crusader → Royal Guard
- [Mage](mage.md): Wizard → Warlock, Sage → Sorcerer
- [Archer](archer.md): Hunter → Ranger, Bard (Dancer) → Minstrel (Wanderer)
- [Thief](thief.md): Assassin → Guillotine Cross, Rogue → Shadow Chaser

Not yet planned: Acolyte and Merchant families, and RO's Novice and transcendent classes (see "What we leave out").

## 1. Job tree

```
 1st class (menu pick)      2nd class (Lv 10, choose 1 of 2)      3rd class (Lv 25, fixed)
 ─────────────────────      ────────────────────────────────      ───────────────────────
 Swordman ─┬─────────────── Knight ───────────────────────────── Rune Knight
           └─────────────── Crusader ─────────────────────────── Royal Guard
 Mage ─────┬─────────────── Wizard ───────────────────────────── Warlock
           └─────────────── Sage ─────────────────────────────── Sorcerer
 Archer ───┬─────────────── Hunter ───────────────────────────── Ranger
           └─────────────── Bard (Dancer) ────────────────────── Minstrel (Wanderer)
 Thief ────┬─────────────── Assassin ─────────────────────────── Guillotine Cross
           └─────────────── Rogue ────────────────────────────── Shadow Chaser
```

4 first classes, 8 second, 8 third: 20 classes in total.

## 2. Job rules

1. **Start:** the player picks a 1st class on the start menu (character select). The run starts with that class's signature skill at level 1.
2. **Job change at set levels:** 2nd class at **level 10**, 3rd class at **level 25**. That is about 9 level-ups as a 1st class, 15 as a 2nd and 15 as a 3rd; the 2nd job lands just after the first boss, the 3rd early in stage 3 (time targets: ro-migration.md §3). No further tier is planned.
3. **Job Change overlay:** on reaching the gate level, a Job Change overlay opens before that level's upgrade pick. It uses the same pause mechanism as level-up. At level 10 it shows the two branches as cards. At level 25 it shows the one next class to confirm. Taking the job change is mandatory, so builds stay predictable for balance.
4. **What a job change gives:**
   - the new class's **signature skill** (★) at level 1, for free;
   - the new class's other skills and its **mastery** join the level-up pool;
   - all skills you already own keep their levels and can still be upgraded.
5. **Masteries improve earlier jobs.** Each 2nd and 3rd class has one mastery: a passive (levels 1–5) that upgrades skills from earlier classes in the same route. For example, Sage's *Double Casting* makes Mage bolts cast twice, and Rune Knight's *Dragon Training* adds fire to Knight's spear skills. This is how a new job builds on the old one, and not only adds to it.
6. **Level-up pool** = skills of the current class + all earlier classes in your route + the shared stat passives (§6). Skills from other routes never show up, except through Rogue's *Plagiarism*.
7. **Levels:** every skill and passive has levels 1–5, as weapons do today. The *Heal* filler card stays.
8. **Slot caps:** 6 picked active skills + 6 passives (masteries, class passives and stats). Signatures don't count toward the cap. When a cap is full, only upgrades of owned entries are offered.
9. **Reroll and banish:** each run starts with 3 rerolls (*Magnifier*: redraw the 3 cards) and 2 banishes (*Holy Water*: remove one card from the run's pool); each job change grants them again. First guesses.
10. **Evolutions, chests and cards:** §10.

## 3. Skill anatomy

A skill is a data entry in `data/skills.ts` (`SkillDef`, built in phase 9) with:

- **kind:** the behaviour that runs it (§4). Adding a skill of an existing kind is data only.
- **tags:** damage type (`physical` | `magic`), element (§5), family tags (`bolt`, `arrow`, `melee`, `spear`, `shield`, `song`, `trap`, `poison`, `beast`). Masteries and stat passives choose their targets by tag, never by skill id.
- **base stats + upgrades** for levels 2–5.
- **statuses** it can apply (§5).
- **requires** (optional): skill ids that must be owned before this skill is offered, like an RO skill tree. Only for skills that do nothing alone (Cross Ripper Slasher needs Rolling Cutter).
- **evolution** (optional): the partner id and the evolved skill id (§10).
- **look and behaviour**: how it looks and acts in RO and the variation we keep, from [../skill-look.md](../skill-look.md) (owner: remind of the original RO wherever we can, but gameplay comes first; behaviour may change for better play).

★ in the class files marks the signature skill. "Lv 5" notes describe the level-5 upgrade.

## 4. Skill kinds (engine vocabulary)

The behaviours the engine needs. Three exist today. The rest are built as the phases that first need them come up.

| Kind | Does | Example skills | Exists? |
|---|---|---|---|
| `projectile` | Flies at a target, pierce and count | Fire Bolt, Double Strafe, Venom Knife | yes (Fire Bolt) |
| `orbit` | Circles the player | Sight | yes (Sight) |
| `nova` | Burst around the player | Magnum Break, Grand Cross, Raid | yes (Magnum Break; several novas at once) |
| `strike` | Short-range hit on one target, optional splash and multi-hit | Bash, Sonic Blow, Hundred Spear | no |
| `cone` | Sweep in the movement direction | Brandish Spear, Dragon Breath | no |
| `line` | Instant thrust or beam along a line | Spear Stab, Frost Diver, Banishing Point | no |
| `zone` | Ground area at a target, ticks for a time | Storm Gust, Venom Dust, Quagmire | no |
| `barrage` | Several impacts spread over an area | Meteor Storm, Arrow Shower, Genesis Ray | no |
| `chain` | Jumps from enemy to enemy | Chain Lightning | no |
| `bounce` | Ricochets or returns | Shield Boomerang, Spear Boomerang | no |
| `trap` | Placed on the ground, triggers on touch | Claymore Trap, Ankle Snare, Feint Bomb | no |
| `companion` | Pooled ally entity that attacks on its own | Blitz Beat (falcon), Warg, elemental spirits | no |
| `aura` | Lasting field around the player | Bard songs, Volcano | no |
| `wall` | A line-shaped barrier placed on the ground for a time; damages and pushes enemies that touch it | Fire Wall (also used by bosses) | no |
| `buff` | Timed self effect on a cooldown | Two-Hand Quicken, Endure, Hiding | no |
| `proc` | Chance on hit to do something extra | Double Attack, Steal, Hindsight | no |
| `passive` / `mastery` | Permanent stat change, filtered by tag | Sword Mastery, Double Casting | partly (passives) |

All new spawned objects (zones, traps, companions, impacts) are pooled, following CLAUDE.md rule 3.

## 5. Elements and statuses

**Elements** (as in RO): neutral, fire, water, wind, earth, holy, shadow, ghost, poison. In the first version an element only picks the colour, the effect and the status it can apply. A weakness table against stage enemies (water beats fire, holy beats undead, and so on) is not planned; it can be added later as an idea (decisions.md, 2026-11-30).

**Statuses** on enemies. Each is a per-enemy timer field, so ticking allocates nothing.

| Status | Effect | Bosses |
|---|---|---|
| knockback | pushed away from the source | ¼ distance |
| slow | −X % speed | half duration |
| root | can't move | immune |
| freeze | can't move or deal contact damage, ends early when hit 3 times | immune |
| stun | can't move or deal contact damage | half duration |
| poison / burn | damage over time (poison = poison element, burn = fire) | full |
| blind | wanders instead of chasing | immune |
| vulnerable | takes +X % damage (Provoke, Raid, Earth Drive) | full |
| weakened | deals −X % contact damage (Divest) | half effect |
| sleep | can't move or deal contact damage; ends on the first hit (Lullaby) | immune |

**Break bar (bosses).** Every status applied to a boss fills its break bar by that status's `breakPower`, including the statuses it is immune to (they fill the bar and do nothing else). A full bar **breaks** the boss for 3 s: stunned, its current telegraph cancelled, +30 % damage taken. Skills that apply no status get **Punish**: ×2 damage to a broken boss. The bar drains slowly and each break makes the next one need more. So control skills open windows and burst skills cash them in. First guesses; numbers go to design-numbers in phase 16. Boss side: [../bosses.md](../bosses.md) §2.

## 6. Shared stat passives (RO stats)

These replace today's Swiftness, Might, Haste and Magnet and are offered to every class:

| Stat | Effect per level (first guess) | Replaces |
|---|---|---|
| STR | +8 % physical damage | Might (split) |
| INT | +8 % magic damage | Might (split) |
| AGI | −6 % cooldowns, +3 % move speed | Haste, Swiftness |
| DEX | +8 % range and area, +10 % projectile speed | (new) |
| VIT | +15 max HP, +0.3 HP/s regen | (new) |
| LUK | +3 % crit chance (crit = ×1.5 damage), +20 % pickup radius | Magnet |

Physical and magic tags make STR and INT matter per class. Mage and Sage builds want INT, Knight wants STR, and hybrids such as Rogue with Plagiarism have to choose.

## 7. Class base stats (relative)

| Class family | HP | Speed | Plays |
|---|---|---|---|
| Swordman | high (~140) | a bit below today (~150) | melee bruiser, 60–150 px reach |
| Mage | low (~80) | today (160) | ranged nuker, area control |
| Archer | low-mid (~90) | above today (~165) | longest range, kiting |
| Thief | mid (~100) | fastest (~175) | melee skirmisher, dodge, poison |

Job changes add a little to HP and speed (+10 % HP per tier, first guess).

## 8. What we leave out, and why

- **Novice:** the owner chose a menu pick. A Novice minute would play the same in every run.
- **Transcendent classes** (Lord Knight, High Wizard, Sniper and so on): RO puts them between 2nd and 3rd. Here, their most iconic skills are folded into the 2nd or 3rd class of the same route (noted per skill as "fold"), or become **evolutions** of earlier skills (§10). That keeps the job tiers at three.
- **SP / mana, cast times, weapon types, cards, refining:** survivors skills fire automatically on cooldowns. Cast time becomes cooldown, and SP cost is dropped.
- **Party skills** (Devotion, Blessing, songs for others): single player. Songs act on the player.
- **Gendered classes:** Bard/Dancer and Minstrel/Wanderer are one route with the same skills. Dancer/Wanderer can come later as a skin.

## 9. Names and inspiration

RO names are used for classes, skills, monsters, places, items and cards; RO art and audio may be used (non-commercial fan project, owner decision 2026-11-30, ro-migration.md §1). Every asset file is logged in `ASSETS.md`.

## 10. Evolutions, chests and cards

Adopted from [../genre-research.md](../genre-research.md) (P2–P4), owner 2026-11-30.

- **Evolution:** a skill at **Lv 5** + its **partner** owned (any level) → the evolution is offered in the next chest. It replaces the skill in the same slot, keeps its tags (so masteries still apply) and is named after an RO transcendent or ensemble skill. Each family file lists its evolutions; several skills the design used to "fold" into 2nd/3rd classes are evolutions now. A **union** is an evolution with two skills at Lv 5 and no partner: they merge into one and free a slot (Bard's Lullaby).
- **Budget:** a run has ~39 picks and no build maxes out, so expect 2–3 evolutions per run. Partners stay cheap (any level).
- **Chests:** an elite (one per stage) drops a chest with one free upgrade, or a ready evolution instead, plus a pickup. The stage boss drops the **MVP chest**: every ready evolution (at most two), then a card pick. At most one evolution per elite chest.
- **Cards:** after each stage boss, pick 1 of 3 cards: run-wide modifiers that go through the same tag pipeline as passives (`data/cards.ts`). RO card names (Golden Thief Bug Card: −50 % magic damage taken; Eddga Card: +15 % physical damage, +10 % move speed; stage-enemy cards). Three per run; the final boss ends the run.
- **Pickups:** Red Potion (+30 HP), Yggdrasil Berry (full heal, rare), Awakening Potion (−25 % cooldowns for 10 s). From chests and rare regular drops; pooled.
