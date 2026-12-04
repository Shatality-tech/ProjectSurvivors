# Classes and skill evolutions

How Ragnarok Online (RO) classes are adapted to this survivors game. **Status: approved by the owner 2026-12-01.** It replaces the job-change design approved on 2026-11-30 (owner request 2026-12-01: no job change at any level; skills evolve instead). Numbers here are first guesses that show intent. Exact values go into `docs/design-numbers.md` when the phase that builds them starts.

The genre stays the same: auto-attacking hero, waves, XP gems, level-up picks. What changes is *who* you play, *what* the level-up cards offer and *how skills grow*. The run structure (stages, bosses, locations) is in [../ro-migration.md](../ro-migration.md). Genre research and RO skill translation rules: [../genre-research.md](../genre-research.md). RO source for every class file: [iRO Wiki: Classes](https://irowiki.org/wiki/Classes) and the class pages linked from it (read 2026-12-01).

Classes (one file each), the first five:

- [Knight](knight.md): Swordman + Knight skills, evolving into Lord Knight and Rune Knight skills
- [Crusader](crusader.md): Swordman + Crusader skills, evolving into Paladin and Royal Guard skills
- [Wizard](wizard.md): Mage + Wizard skills, evolving into High Wizard and Warlock skills
- [Assassin](assassin.md): Thief + Assassin skills, evolving into Assassin Cross and Guillotine Cross skills
- [Hunter](hunter.md): Archer + Hunter skills, evolving into Sniper and Ranger skills

Later (not designed in this model yet): Sage, Bard/Dancer, Rogue, and the Acolyte and Merchant families. Their job-change designs are in git history (`docs/classes/mage.md`, `archer.md`, `thief.md` before 2026-12-01) and can be reused when they are planned.

## 1. Class model

```
 Menu pick (2nd class)   Level-up pool (1st + 2nd class)          Evolutions (transcendent + 3rd class)
 ─────────────────────   ───────────────────────────────          ─────────────────────────────────────
 Knight                  Swordman + Knight skills and passives  →  Lord Knight, Rune Knight skills
 Crusader                Swordman + Crusader skills, passives   →  Paladin, Royal Guard skills
 Wizard                  Mage + Wizard skills and passives      →  High Wizard, Warlock skills
 Assassin                Thief + Assassin skills and passives   →  Assassin Cross, Guillotine Cross skills
 Hunter                  Archer + Hunter skills and passives    →  Sniper, Ranger skills
```

You play one class for the whole run. There is no job change. A class's 1st-class skills are shared with its sibling class (Knight and Crusader both get the Swordman skills), but **evolution recipes belong to the class**, so the same Swordman skill grows into a different skill for a Knight than for a Crusader. That keeps sibling classes apart.

## 2. Run rules

1. **Start:** the player picks a class on the start menu (character select). The run starts with that class's **starting skill** (★) at level 1.
2. **Level-up pool** = the class's 1st-class and 2nd-class skills and passives + the *Heal* filler card. Skills of other classes never show up. Stats are not cards: each level-up also gives a stat point (§6).
3. **Levels:** every skill and passive has levels 1–5, as weapons do today. Level 5 is max.
4. **Slot caps** (built in slice 42c): 4 active skills + 4 passives (owner, 2026-12-03; was 6 + 6). The starting skill doesn't count toward the cap. When a cap is full, only upgrades of owned entries are offered. An evolution stays in the slot of the entry it replaces, so it never needs a free slot.
5. **Evolutions:** two owned entries at max level that form a recipe evolve into a transcendent or 3rd-class skill (§10). This is the only way to get those skills.
6. **Reroll and banish:** each run starts with 3 rerolls (*Magnifier*: redraw the 3 cards) and 2 banishes (*Holy Water*: remove one card from the run's pool). First guesses.
7. **Chests and cards:** §10.

## 3. Skill anatomy

A skill is a data entry in `data/skills.ts` (`SkillDef`, built in phase 9) with:

- **kind:** the behaviour that runs it (§4). Adding a skill of an existing kind is data only.
- **tags:** damage type (`physical` | `magic`), element (§5), family tags (`bolt`, `arrow`, `melee`, `spear`, `shield`, `trap`, `poison`, `beast`). Passives and stats choose their targets by tag, never by skill id.
- **base stats + upgrades** for levels 2–5.
- **statuses** it can apply (§5).
- **requires** (optional): skill ids that must be owned before this skill is offered, like an RO skill tree. Only for skills that do nothing alone.
- **evolution** (optional): the recipes this entry is the base of (partner id and evolved id), or a union (§10). Passives can be bases and partners too.
- **look and behaviour**: how it looks and acts in RO and the variation we keep, from [../skill-look.md](../skill-look.md) (owner: remind of the original RO wherever we can, but gameplay comes first; behaviour may change for better play). Skills new in this model get their skill-look lines in their class's slice spec.

★ in the class files marks the starting skill. "Lv 5" notes describe the level-5 upgrade.

## 4. Skill kinds (engine vocabulary)

The behaviours the engine needs. Five exist today. The rest are built as the phases that first need them come up.

| Kind | Does | Example skills | Exists? |
|---|---|---|---|
| `projectile` | Flies at a target, pierce and count | Fire Bolt, Double Strafe, Venom Knife | yes (Fire Bolt) |
| `orbit` | Circles the player | Sight | yes (Sight) |
| `nova` | Burst around the player | Magnum Break, Grand Cross, Meteor Assault | yes (Magnum Break; several novas at once) |
| `strike` | Short-range hit on one target, optional splash and multi-hit | Bash, Pierce, Sonic Blow, Hundred Spears | yes (Bash) |
| `cone` | Sweep in the movement direction | Brandish Spear, Dragon Breath, Grimtooth | no |
| `line` | Instant thrust or beam along a line | Pierce, Sonic Wave, Frost Diver, Vanishing Point | no |
| `zone` | Ground area at a target, ticks for a time | Storm Gust, Venom Dust, Quagmire | no |
| `barrage` | Several impacts spread over an area | Meteor Storm, Arrow Shower, Genesis Ray | no |
| `chain` | Jumps from enemy to enemy | Chain Lightning | no |
| `bounce` | Ricochets or returns | Shield Boomerang, Spear Boomerang | no |
| `trap` | Placed on the ground, triggers on touch | Claymore Trap, Ankle Snare, Cluster Bomb | no |
| `companion` | Pooled ally entity that attacks on its own | Blitz Beat (falcon), Warg, Summon Fire Ball | no |
| `aura` | Lasting field around the player | Poisonous Smoke | no |
| `wall` | A line-shaped barrier placed on the ground for a time; damages and pushes enemies that touch it | Fire Wall (also used by bosses) | no |
| `buff` | Timed self effect on a cooldown | Endure, Hiding (when hit), Frenzy | yes (Endure) |
| `proc` | Chance to do something extra on a trigger: when a skill hits, or when you are hit (counters) | Double Attack, Steal, Counter Attack, Poison React | no |
| `passive` | Permanent stat change, filtered by tag | Sword Mastery, Spear Mastery, Faith | partly (passives) |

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

## 6. Stats (RO stats, phase 43)

**Model (owner, 2026-12-03; replaces the 2026-12-01 stat passive cards).** STR, AGI, VIT, INT, DEX and LUK replace Swiftness, Might, Haste and Magnet (the Wizard keeps those until phase 21). Three rules:

1. **Every stat has an effect every class wants.** None of them is plain damage for everyone, so no stat is dead for any class.
2. **The class bonus sits on top:** a class's stats give it extra effects, so they are attractive without being the only choice.
3. **Dumping costs more:** as in RO, a stat's next point costs more the higher it is (1 point below 10, 2 from 10, 3 from 20).

**Points:** each level-up gives the skill card as before **plus 1 stat point**, spent on a row of the 6 stats on the level-up overlay or banked for later. Each class starts with its own base stats (Knight: high STR and VIT). Every full 10 of a stat's value adds one step for every class (STR +4 % damage, AGI +4 % move speed, VIT +20 max HP, INT +4 % XP gain, DEX -4 % cooldown, LUK +2 % crit chance), called out as `STR 10!` and shown with a star on the pause line; each class phase may add its own visible class step on top (as RO's bonuses at every 10). Stat effects are modifiers in the same tag pipeline as passives. Current stats show on the pause screen.

| Stat | Every class (per point, first guess) | Class bonus (first guesses) |
|---|---|---|
| STR | +1.5 % damage, +2 % knockback | Knight: +3 % physical damage, +2 % `melee` area |
| AGI | +1.5 % move speed | Assassin: +1 % dodge ("Miss") |
| VIT | +6 max HP, +0.1 HP/s regen | Knight: −0.3 contact damage taken (DEF); Crusader: block chance |
| INT | +2 % XP gain, +2 % status and buff duration | Wizard: +4 % magic damage, +2 % area; Knight: scales Enchant Blade |
| DEX | −1.5 % cooldowns (the existing cooldown cap applies) | Hunter: +1 arrow per 10 DEX, +1 pierce at 15 |
| LUK | +5 % pickup radius, +1 % crit chance (crit ×1.5 with the RO burst; owner 2026-12-03: 0.5 % was too weak) | Assassin: crit damage; Hunter: falcon chance (Blitz Beat is LUK-based in RO) |

So a Knight wants STR and VIT, but DEX (cooldowns), AGI (kiting and gems), LUK (magnet) and INT (faster levels, longer Frenzy and burns) all stay real choices, and the rising cost stops an all-STR build. Exact numbers go to design-numbers in phase 43; each class phase adds its own bonuses.


## 7. Class base stats (relative)

| Class | HP | Speed | Plays |
|---|---|---|---|
| Knight | high (~140) | a bit below today (~150) | melee bruiser, knockback, 60–200 px reach |
| Crusader | highest (~160) | slow (~145) | shield tank, holy area, blocks and reflects |
| Wizard | low (~80) | today (160) | ranged nuker, area control |
| Hunter | low-mid (~90) | above today (~165) | longest range, traps, falcon |
| Assassin | mid (~100) | fastest (~175) | melee burst, poison, dodge |

The Swordman stats that exist today (`data/player.ts`) become the Knight's.

## 8. What we leave out, and why

- **Job changes and a 1st-class start:** replaced by the class pick and evolutions (owner, 2026-12-01). The pool already holds the 1st-class skills, so nothing from the 1st class is lost. Novice stays out.
- **Transcendent and 3rd classes as classes:** their skills come back only as evolutions (§10). Each class file lists the RO skills it leaves out and why.
- **SP / mana, cast times, weapon types, cards, refining:** survivors skills fire automatically on cooldowns. Cast time becomes cooldown, and SP cost is dropped. Weapon-type rules (katar vs dagger, spear vs two-handed sword) become tags.
- **Party skills** (Devotion, Sacrifice, Blessing, songs for others): single player.
- **Crafting and item skills** (Create Deadly Poison, Arrow Crafting, rune stones, gemstones, spell books): no inventory.

## 9. Names and inspiration

RO names are used for classes, skills, monsters, places, items and cards; RO art and audio may be used (non-commercial fan project, owner decision 2026-11-30, ro-migration.md §1). Every asset file is logged in `ASSETS.md`.


## 10. Evolutions, chests and cards

Evolutions replace the job tiers (owner, 2026-12-01). The owner's examples were Sword Mastery + Bash at max level → Bowling Bash, and Pierce + Spear Mastery → Clashing Spiral. The class files keep the second. Bowling Bash stays a Knight pool skill: it is a 2nd-class skill, and evolutions are for transcendent and 3rd-class skills.

- **Recipe:** a **base** entry + a **partner** entry → an **evolution**. Any mix works: skill + passive, skill + skill, passive + passive. Both must be at **Lv 5** (max level).
- **Skill or passive (owner, 2026-12-01):** the pair decides it. Skill + skill → a skill. Skill + passive → a skill, and the skill is always the base, so an attack skill plus a passive gives a stronger attack skill, never a passive. Passive + passive → a passive. Buffs and procs (Endure, Counter Attack, Double Attack…) count as skills.
- **What changes:** the base is replaced by its evolution in the same slot. The partner stays, keeps its level and keeps working. A skill evolution keeps the base's tags, so passives still apply.
- **Union:** a recipe marked *union* merges both entries into one evolution and frees the partner's slot (two skills that are better as one).
- **Every entry can evolve** (owner, 2026-12-01): every skill and passive in a class's pool is the **base** of at least one recipe, or one half of a union. Being only a partner doesn't count, because a partner stays as it is. So a late-game build never gets stuck with an entry that can't evolve, unless the player chose it that way. Stats (§6) and the *Heal* filler card don't evolve. No two recipes in a class use the same pair of entries. Data validation enforces both rules.
- **No locked paths:** an entry may be the partner in several recipes, and some bases have two recipes with different partners (taking one closes the other, because the base is gone). An evolved entry still counts as its original when it is the partner in another recipe (Enchant Deadly Poison still counts as Enchant Poison). A union counts as both of its originals (Frenzy counts as Provoke and as Endure).
- **Evolutions have no levels.** An evolution arrives at full strength; passives, stats and cards keep scaling it.
- **How it is offered:** when a recipe becomes ready, the next level-up shows its evolution as an extra, highlighted 4th card (it doesn't take one of the 3 normal cards). Several ready recipes show one at a time, in data order. Skipping it keeps it ready; the next level-up shows the next ready one in data order (wrapping), so a base with two ready roads shows both in turn. Once the world exists, elite and MVP chests also hand out ready evolutions (below).
- **Budget:** a run has ~39 picks and every entry needs 5 picks to reach Lv 5, so a full run gets **3–5 evolutions**. Each class has 11–15 recipes (one or more per pool entry), so runs differ. Until the world phases make runs longer (a 5-minute run reaches ~level 12), the dev-only start-level option and test hooks reach them.
- **One tier:** evolutions don't evolve again (first version).
- **Chests:** an elite (one per stage) drops a chest with one free upgrade, or a ready evolution instead, plus a pickup. The stage boss drops the **MVP chest**: every ready evolution (at most two), then a card pick.
- **Cards:** after each stage boss, pick 1 of 3 cards: run-wide modifiers that go through the same tag pipeline as passives (`data/cards.ts`). RO card names (Golden Thief Bug Card: −50 % magic damage taken; Eddga Card: +15 % physical damage, +10 % move speed; stage-enemy cards). Three per run; the final boss ends the run.
- **Pickups:** Red Potion (+30 HP), Yggdrasil Berry (full heal, rare), Awakening Potion (−25 % cooldowns for 10 s). From chests and rare regular drops; pooled.
