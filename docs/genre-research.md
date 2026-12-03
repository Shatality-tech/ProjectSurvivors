# Genre research: survivors-likes and Midgard Survivors

Ideas from other survivors-likes and from the RO fan game *Midgard Survivors*, and how they could feed the RO migration. **Status: proposals P1–P8 adopted by the owner (2026-11-30)** and written into [ro-migration.md](ro-migration.md), [classes/](classes/README.md) and [bosses.md](bosses.md); those docs are the source of truth, and this one keeps the research and the reasoning. Researched 2026-11-30.

How to use it: before writing a class or boss slice spec, check §5 (RO skill translation rules) and §6 (proposals) for anything that applies to that phase.

## 1. Games looked at

The "Source" column says where a claim comes from. *Known* means general genre knowledge that was not re-checked against a page this time; treat exact numbers as approximate.

| Game | Idea worth studying | Source |
|---|---|---|
| **Vampire Survivors** | Evolutions (max-level weapon + a named passive → evolved weapon, handed out by a boss/elite chest); unions (two weapons merge into one, freeing a slot); Arcanas (run-wide rule changers picked at the start and from chests); floor pickups (heal, screen-clear, gem vacuum, time-stop); reroll / skip / banish per run; Curse as an opt-in difficulty. | known |
| **Halls of Torment** | Abilities level up, and at set upgrade counts you pick one of several *traits* (branches) for that ability; masteries unlock by damage dealt; items found in runs; Blessings as meta progression. | [Gamezebo](https://www.gamezebo.com/walkthroughs/halls-of-torment-ability-upgrades/), [The Nerd Stash](https://thenerdstash.com/what-is-the-radiant-aura-ability-in-halls-of-torment-explained), [Steam](https://store.steampowered.com/app/2218750) |
| **Deep Rock Galactic: Survivor** | *Overclocks*: at weapon levels 6, 12 and 18, choose 1 of 2 strong changes, some "unstable" (stronger with a drawback); short stages with an extraction ending; elites. | [DRG wiki](https://deeprockgalactic.wiki.gg/wiki/Survivor:Overclocks), [Prima](https://primagames.com/gaming/how-to-get-and-use-overclock-weapons-in-deep-rock-galactic-survivor) |
| **Megabonk** | 4 weapons + 4 *tomes* (stat passives that buff every weapon); find the boss portal, or difficulty keeps climbing; shrines (stand in a circle for a buff); unlocks shape the run's pool. | [Destructoid](https://www.destructoid.com/reviews/megabonk-review-an-absurd-charming-yet-potent-evolution-of-the-survivors-like-formula/), [PC Gamer](https://pcgamer.com/games/roguelike/megabonk-review) |
| **Soulstone Survivors** | Every skill has *types* (tags) that decide which powers and modifiers affect it; Curses raise difficulty for more reward; bosses with real mechanics. Warning from their patch notes: one tag (bomb) got so crowded that skills landed on odd characters. | [Fandom wiki](https://soulstone-survivors.fandom.com/wiki/Skill_Types), [GamePressure](https://www.gamepressure.com/newsroom/soulstone-survivors-runes-everything-you-need-to-know/z44c9d) |
| **20 Minutes Till Dawn** | Each upgrade belongs to a small *tree* (3–4 nodes) that ends in a capstone; tree choice is the build. | known |
| **Brotato** | Characters defined by trade-offs (strong at one thing, a malus elsewhere); item tags; "Danger" levels after a win. | known |
| **HoloCure** | *Collabs*: two max-level weapons fuse into a new one; a manual special on a long cooldown; stage bosses with patterns. | known |
| **Survivor.io** | Boss fights inside a closing fence, so kiting has an edge; evolution = weapon + matching passive. | known |
| **Bashers** (2026) | Leave a level to lock in progress, or stay and farm while enemy scaling runs away. | [Magic Game World](https://www.magicgameworld.com/8-best-survivor-like-games-in-2026-new-bullet-heaven-roguelites/) |

Patterns that show up almost everywhere: a second layer on top of plain levels (evolutions, traits, overclocks, collabs); some control over the level-up offer (reroll, banish, skip); elites that drop chests; a few floor pickups; bosses that are telegraphed patterns, not just HP bags; opt-in difficulty after the first win.

## 2. Midgard Survivors (the closest neighbour)

A free, non-commercial RO fan survivors-like by nearQ (Pawgres Studios), made in Godot, released 7 Nov 2026 (v0.2.15 on 29 Nov 2026). Windows, macOS, Linux, Android and browser. It uses real RO sprites, maps, music and sounds (some recreated), Like it, ours is a free, non-commercial fan project that may use RO names and assets (owner decision, ro-migration.md §1).

Sources: [itch.io page](https://nearq.itch.io/midgard-survivors), [official site and patch notes](https://midgardsurvivors.com/news/), [fan guide](https://midgardsurvivors.org/) (independent, partly behind the latest patch). The official pages don't publish skill shapes, upgrade numbers or a stat table, so everything below is about structure, not exact behaviour.

### What it does

| Area | Midgard Survivors |
|---|---|
| Scale | 9–11 starting classes (incl. Acolyte, Merchant, Ninja, Taekwon, Gunslinger, Doram, Super Novice), ~15 second jobs, 20+ maps based on RO places, ~24 MVPs, 4-player co-op, a Prontera town hub. |
| Job change | One job change at **Base Lv 20** (choose a 2nd job), then *rebirth* into the transcendent class. The job change never offers a skill you already own. Options: an "auto job change" toggle and separate upgrade-priority lists per 2nd-job path. |
| Level-ups | Each level offers a new skill or an upgrade, with active and passive slots. An optional auto-pick follows a per-class priority list ("slots and evolutions first"). **Banish** a skill for the run by spending a *Holy Water*. Reroll items exist. Past Lv 99, double-value picks. |
| Evolutions | "Every attack skill has an evolution" (an **EX** form). It takes the skill at Lv 5 plus a *partner* skill or passive, e.g. Spear Quicken Lv 5 + Peco Peco Ride, Bowling Bash with Peco Peco Ride, Double Strafe with Vulture's Eye, Shield Chain with Auto Guard, Full Strip with its partner. The EX form has its own levels starting at 1. |
| Bosses | Every map ends with its MVP: an alert opens a portal to a separate arena. **Poise:** a stagger bar on bosses and MVPs that fills *only from statuses*. When it breaks, the boss is stunned and takes +30 % damage. Skills that apply no status carry **Punish** and deal ×2.5 on top of that during the break, so status skills and pure-damage skills both have a job against bosses. Telegraphs: charge warnings show the real hit width; mechanics get an icon, a "Deadly if you fail" tag and a 3-2-1 countdown; a shared vocabulary of tells (stand still vs keep moving, guard arcs). |
| Enemies | Elites with modifiers (Ferocious, Cursed, Swift, Giant, Corrupt, Guardian, Warlord). Monster cap 160 on screen; extra spawns arrive **fused** into one stronger monster (up to 30 in one). A treasure monster (golden slime) drops loot. A wandering NPC buff appears every few minutes for a short window. |
| Stats | RO attributes (STR, AGI, INT, DEX, VIT, LUK) matter: STR/INT scale physical/magic damage, AGI scales speed with diminishing returns, some skills scale with DEX or max HP. |
| Difficulty and meta | Danger 1–20 per map plus Hell levels; opt-in Pacts and Oaths; endless mode and a 100-floor tower; weekly world boss. Gear with cards, refining that can fail, souls, gacha, pets, cloud saves. |

### What to take, what to leave

**Take (fits our design):**
- **Poise + Punish** solves a gap in our design: bosses are immune to freeze, root and blind (classes/README.md §5), so control skills (Frost Diver, Storm Gust, Ankle Snare, Frost Joker) lose their value in the fights that matter most. See proposal P1.
- **Evolutions with a partner skill**, a natural home for RO's transcendent skills, which we currently fold into 2nd/3rd classes. See P2.
- **Banish** as a per-run resource, which matters more once job changes widen the pool. See P5.
- **Fused spawns at the cap**, which keeps late-stage pressure within the bench budget (150 alive today). See P8.
- **Telegraph rules:** the warning shows the exact hit area; one small vocabulary of tells across all bosses. These belong in bosses.md §2's fairness rules.

**Leave (out of scope):** hours-long and endless runs; gear, refining, gacha, town hub, co-op; Lv 99+ systems. Our run is ~20 minutes, single player, browser, CC0 art.

**Where we differ on purpose:** three job tiers at levels 10 and 25 (theirs: one job change at 20, then rebirth); job change is mandatory and part of the run's pacing; four location-matched stage bosses on one continuous run instead of one MVP per map.

## 3. Progression ideas

| Idea | Seen in | Fit for us |
|---|---|---|
| Evolution = skill at max level + a partner → new form | VS, Survivor.io, Midgard (EX) | **High.** Uses RO transcendent names; see P2. |
| Union / fusion of two skills that frees a slot | VS, HoloCure collabs | **Medium.** A good fit for Bard/Dancer *ensemble* skills; see P2. |
| Branch choice inside a skill (traits, overclocks) | Halls of Torment, DRG Survivor | **Low for now.** It doubles the design work for 110 skills. Our fixed Lv 5 notes plus masteries already do part of this. Revisit if playtests say skills feel samey. |
| Upgrade trees with a capstone | 20MTD | Already covered: RO job routes + masteries are our trees. |
| Stat passives that buff everything (tomes) | Megabonk, VS | Already planned (classes/README.md §6, STR/AGI/…). |
| Reroll / banish / skip | VS, Midgard | **High**; see P5. |
| Run-wide rule changers (Arcanas) | VS | **Medium**, as RO *cards* from stage bosses; see P3. |
| Prerequisites gate the offer | RO skill trees | **High and cheap**; see P6. |
| Character trade-offs | Brotato | Already in class base stats (README §7). Keep the trade-offs sharp. |

**Pick budget check** (written for 6 + 6; the owner set the caps to 4 + 4 on 2026-12-03, so the starting skill's upgrades + 8 entries = 44 levels against ~39 picks). With levels ~40 at the final boss (ro-migration.md §3), a run has ~39 picks. Six actives + six passives at Lv 5 is 60 levels, plus three signatures with 4 upgrades each. So **no build maxes out**: choices matter, and an evolution that needs a Lv 5 skill is a real commitment. Expect 2–3 evolutions per run at most. That is the right amount, but evolution partners must be cheap (any level) to stay reachable.

## 4. Run, enemy and boss ideas

| Idea | Seen in | Fit for us |
|---|---|---|
| Elites (mini-bosses) with one modifier, dropping a chest | VS, HoT, Midgard; RO has "boss monsters" | **High**; see P4. |
| Floor pickups: heal, full heal, short buff | VS, Midgard (potions, power items) | **High**, with RO consumable names; see P4. |
| Treasure monster that runs away | Midgard (golden slime), many | Medium: an idea for later. |
| Boss reward chest / card | VS, Midgard (MVP cards) | **High**: the stage-clear beat already exists; see P3. |
| Boss in a closed arena | Survivor.io (fence), Midgard (portal arena) | Open question (Q4). Our enrage at 5:00 already punishes endless kiting. |
| Difficulty climbs until you find the boss | Megabonk | Already planned as enrage. |
| Stage hazards (fog, whirlpools, darkness) | Midgard, DRG | Idea: one cheap hazard per location (Prontera Culvert puddles slow, Sograt Desert sandstorm narrows the view, Glast Heim darkness with a light circle). Not in scope until stages exist. |
| Opt-in difficulty after a win (Curse, Danger) | VS, Brotato, Midgard | Idea for after phase 41. |
| Meta progression between runs | VS, HoT, Megabonk | Already on the post-MVP list (`localStorage` meta upgrades). |
| Manual special on a long cooldown | HoloCure, Midgard (a few buttons) | Low: our game is fully automatic. Keep it that way unless the owner wants a button. |

**Boss design lessons.** VS bosses are mostly HP bags and are the weakest part of that game; Halls of Torment and Midgard show players remember bosses with readable patterns. Our bosses.md already goes the right way (state machine, telegraphs, two phases). From Midgard, add: the telegraph shows the *exact* hit area; a countdown on the biggest skills; summon and companion skills get a damage bonus against bosses, or companion classes fall off in boss fights.

## 5. Turning RO skills into survivors skills

Rules of thumb for every class phase. The left column is how RO works, the right column what we do. Most of these are already implied by classes/README.md; written down here so every class spec applies them the same way.

| RO mechanic | Survivors form | Example |
|---|---|---|
| Cast time, after-cast delay | Cooldown. Long casts become long cooldowns with big effects. | Meteor Storm, Comet |
| SP cost | Dropped. "Expensive" skills get longer cooldowns. | Storm Gust |
| Ground-targeted area | `zone` / `barrage` at the densest crowd in range | Storm Gust, Arrow Shower |
| Self-centred area | `nova` or `aura` | Magnum Break, Grand Cross, songs |
| Single-target skill | `strike` or `projectile`, with a clear target rule (nearest, toughest, boss first) | Sonic Blow, Hundred Spear |
| Skill levels 1–10 | Levels 1–5 | all |
| Auto Spell, Auto Blitz Beat (RO: chance from LUK) | `proc`. Where RO ties the chance to LUK, so do we: LUK raises proc chance. | Hindsight, Blitz Beat |
| Weapon endow (an element for a while) | Short buff after a skill: other skills gain that element and a bonus. | **RO Magnum Break** gives a fire bonus for 10 s afterwards: Magnum Break could give +20 % damage to physical skills for 4 s. |
| Spirit spheres, combo counters | Stack-and-spend | Rolling Cutter → Cross Ripper Slasher (already); Monk spheres → Asura Strike (later) |
| Combo chains (Monk) | Sequenced procs: skill B fires right after skill A hits | later, Acolyte family |
| Walls (Fire Wall, Ice Wall, Safety Wall, Pneuma) | A **barrier** shape: a wall that damages or blocks enemies, or a safe spot. Survivors players love terrain control, and the boss engine already needs a wall shape (Golden Thief Bug's Fire Wall). | Mage: Fire Wall (adopted); Wizard Ice Wall later |
| Stone Curse | A **petrify** status: the enemy stops and becomes an obstacle that blocks others. New crowd control that turns enemies into walls. | Mage / Sage candidate (Q2) |
| Songs and dances | `aura` that moves with the player | Bard (already) |
| Ensemble skills (Bard + Dancer together) | Union: two songs at Lv 5 merge into one ensemble and free a slot | Lullaby (sleep), see P2 |
| Party buffs | Act on the player | Blessing, songs |
| Hiding, Cloaking | `buff`: untargetable, enemies wander | Thief (already) |
| Teleport, Fly Wing | **Not for the player** (it would take control away); bosses only | Dark Lord's Teleport |
| Steal, Mug | Extra drops (XP gems, pickups) | Steal, Gank (already) |
| Traps | `trap`, dropped on the player's path | Hunter (already) |
| Status chance vs the target's resistance | Bosses resist some statuses; Poise turns statuses into boss damage (P1) | |
| Skill tree prerequisites | `requires` on a skill: it is only offered once the prerequisite is owned (P6) | Cross Ripper Slasher needs Rolling Cutter |
| MVP, MVP card, "MVP!" announcement | Stage boss, "MVP!" banner on the kill, card reward (P3) | all bosses |
| Mini-boss ("boss monster") | Elite (P4) | |
| Summon Slave | Boss summons from the stage roster | bosses.md (already) |
| Base level + job level | One level with job gates (already decided). A separate job XP bar adds UI for no real choice; left out. | |
| Transcendent rebirth | Evolutions (P2) instead of extra cards | Spiral Pierce, Shield Chain |

RO skills that are especially good survivors material and not yet in the class files (candidates for later families or for swaps, owner's call): **Fire Wall, Safety Wall, Ice Wall, Stone Curse, Napalm Beat / Soul Strike** (Mage); **Mr. Kim A Rich Man** (ensemble: +XP gain aura, a classic survivors stat); **Lullaby** (sleep: like freeze, but it ends on the first hit); **Pneuma** (Acolyte: a zone that blocks projectiles; useful against bosses); **Asura Strike, Magnus Exorcismus, Sanctuary** (Acolyte family); **Mammonite, Cart Revolution** (Merchant family).

## 6. Proposals (need owner approval)

Ordered by value. "Lands in" is the roadmap phase that would build it. **Phase 9 (skills foundation) should leave room for P1, P2 and P6 in the `SkillDef` shape** (a `breakPower` value, an `evolution` entry, a `requires` list), even if nothing uses them yet, so later phases stay data-only.

### P1. Boss break bar (Poise) — lands in phase 10 (statuses) and 16 (boss engine)

Each boss has a break bar. Every status applied to a boss fills it, including the ones the boss is immune to (freeze, root, blind): those fill it fully but have no other effect. When it is full, the boss is **broken** for 3 s: stunned, its current telegraph cancelled, +30 % damage taken. Skills with no status get a **Punish** bonus against a broken boss (first guess ×2). The bar drains slowly and refills slower after each break.

Why: without it, Frost Diver, Storm Gust, Ankle Snare and Frost Joker do nothing special in boss fights, and the control routes (Wizard, Hunter, Bard) feel weak where it counts. With it, control skills open windows and burst skills (Sonic Blow, Hundred Spear, Aimed Bolt) cash them in, which is the classic RO party dynamic played solo. Data: one `breakPower` per status hit; the bar is a timer field on the boss, no allocation. Fairness: a broken boss never lands a hit.

### P2. Evolutions: transcendent skills come back — lands in phase 19 (Knight + job change) for the engine, then per class

> **Superseded 2026-12-01 (owner):** evolutions replaced job changes entirely; both entries must be at Lv 5 and the recipes are per class. Current rules: [classes/README.md](classes/README.md) §10. The table below is the original proposal.

A skill at Lv 5 + a named partner (any level) → its **evolution** is offered in the next stage-clear chest (P3) or elite chest (P4). The evolution replaces the skill in the same slot and uses an RO transcendent or ensemble name. Some skills we currently "fold" into 2nd/3rd classes would become evolutions instead of separate cards, giving the left-out transcendent tier its moment and shrinking the card list.

Illustrative pairs (names from RO; pairs are ours, not Midgard's, to be decided per class spec):

| Family | Skill Lv 5 | + Partner | → Evolution (RO name) | Change |
|---|---|---|---|---|
| Swordman | Spear Stab | Peco Peco Ride | **Spiral Pierce** (Lord Knight) | Pierces everything, ×1.5 vs bosses. Replaces Rune Knight's separate Spiral Pierce card. |
| Swordman | Shield Boomerang | Auto Guard | **Shield Chain** (Paladin) | Bounces 6 times; an Auto Guard block throws one. |
| Mage | Sight | Fire Wall | **Sightrasher** | Every 5 s the flames burst outward (fire nova). Moves out of Mystical Amplification's Lv 5 note. |
| Mage | Cold Bolt | Frost Diver | **Frost Nova** | Ice burst around the player that freezes. |
| Archer | Double Strafe | Vulture's Eye | **Focused Arrow Strike** (Sniper) | One piercing line shot through every enemy. |
| Archer | Blitz Beat | Steel Crow | **Falcon Assault** (Sniper) | A heavy single dive on the toughest enemy, boss first. |
| Bard | Dissonance + Frost Joker (both Lv 5) | — (union) | **Lullaby** (ensemble) | One aura: enemies inside fall asleep (stop, wake on the first hit). Frees a slot. |
| Thief | Divest | Raid | **Full Strip** (Stalker) | Burst that makes enemies *weakened* and *vulnerable* at once. |
| Thief | Sonic Blow | Enchant Poison | **Sonic Acceleration** (Assassin Cross) | 12 hits; each hit poisons. |

Rules: at most one evolution per chest; a skill needs its partner owned when the chest opens; evolutions keep the skill's tags so masteries still apply. Test: seeded e2e that owns the pair and opens a chest gets the evolution.

### P3. MVP reward: card pick after each stage boss — lands in phase 16 (Golden Thief Bug)

On the boss kill: an "MVP!" banner, then the stage-clear chest: evolutions if any are ready (P2), and a **card** pick (1 of 3), a run-wide modifier like VS Arcanas. Cards use RO names. Examples: Golden Thief Bug Card (−50 % magic damage taken), Eddga Card (+15 % physical damage, +10 % move speed), a stage-enemy card (+1 projectile on arrow skills). Three cards per run (the final boss ends the run, so it gives none). Data: `data/cards.ts`, modifiers match by tag through the same `skillStats` pipeline.

### P4. Elites and floor pickups — lands in phase 15 (stage engine)

- **Elite:** one per stage at stage time ~2:00 (a second at ~3:30 from stage 2 on). A regular enemy of that stage with ×8 HP, larger, one modifier (Swift, Giant, Armored, Summoner). Drops a **chest**: one free upgrade (or an evolution, P2) and a pickup. RO calls these "boss monsters".
- **Pickups** (pooled, RO consumable names): *Red Potion* (+30 HP), *Yggdrasil Berry* (full heal, rare), *Awakening Potion* (−25 % cooldowns for 10 s). Sources: elites, and a rare drop from regular kills. No breakable props for now.

### P5. Level-up control: reroll and banish — lands in phase 19 (job change widens the pool) or 39 (slot caps)

Per run: 3 rerolls, 2 banishes (removes a card from the run), granted again on each job change. RO flavour names: *Magnifier* (reroll), *Holy Water* (banish); Midgard uses Holy Water too, so a different name may be better. Why: after a job change the pool doubles, and with slot caps full the player can see the same unwanted card many times. Seeded RNG stays deterministic (reroll draws from the upgrades stream).

### P6. Prerequisites (`requires`) — lands in phase 9 (data shape), used per class

A skill can list skills that must be owned before it is offered, like an RO skill tree. Use it only where a skill does nothing alone: Cross Ripper Slasher needs Rolling Cutter, Aimed Bolt's bonus needs a root or freeze source, Cloaking already grants Hiding (fine as is). Cheap, keeps the offer free of dead cards.

### P7. Boss fairness additions — lands in bosses.md before phase 16's spec

Add to bosses.md §2: (a) the telegraph shows the **exact** hit area; (b) the biggest skills (Meteor Storm, Hell's Judgement, Earthquake) show a short countdown; (c) one shared tell vocabulary: red ground = leave, ring around the boss = get out, line = step sideways; (d) companion and summon damage +50 % against bosses (first guess).

### P8. Fused spawns at the alive cap — lands in phase 15 (stage engine)

When a spawn would pass the stage's max alive, fold it into an existing enemy of the same kind instead (+HP, slightly bigger, a counter in `state()`), up to a limit. Late stages keep their pressure without more bodies, so the bench budget holds.

## 7. Owner answers (2026-11-30)

1. **Proposals:** all of P1–P8 adopted. Where each lands: roadmap.md phases 9, 10, 12, 15, 16, 19.
2. **Mage wall skill:** Fire Wall replaces Increase SP Recovery (mage.md); Sightrasher's partner is Fire Wall.
3. **Folded transcendent skills:** the ones in the P2 table become evolutions (Spiral Pierce left Rune Knight's card list; Sightrasher left Mystical Amplification's Lv 5 note; Shield Chain is no longer a fold note on Shield Spell).
4. **Boss arena:** open field, no fence ring.
5. **Names and assets:** RO names everywhere, and RO assets allowed: the game is a free, non-commercial fan project (ro-migration.md §1).

## 8. Sources

- Midgard Survivors: [itch.io](https://nearq.itch.io/midgard-survivors), [official site](https://midgardsurvivors.com/), [patch notes](https://midgardsurvivors.com/news/) (v0.2.4–v0.2.15; the middle versions were read only in summary), fan guide [home](https://midgardsurvivors.org/), [classes](https://midgardsurvivors.org/classes/), [MVPs](https://midgardsurvivors.org/mvps/), [cards](https://midgardsurvivors.org/cards/), [builds](https://midgardsurvivors.org/builds/), [maps](https://midgardsurvivors.org/maps/), [equipment](https://midgardsurvivors.org/equipment/), [endless tower](https://midgardsurvivors.org/endless-tower/).
- Halls of Torment: [Steam](https://store.steampowered.com/app/2218750), [Gamezebo ability upgrades](https://www.gamezebo.com/walkthroughs/halls-of-torment-ability-upgrades/), [The Nerd Stash](https://thenerdstash.com/what-is-the-radiant-aura-ability-in-halls-of-torment-explained).
- Deep Rock Galactic: Survivor: [wiki, Overclocks](https://deeprockgalactic.wiki.gg/wiki/Survivor:Overclocks), [Prima Games](https://primagames.com/gaming/how-to-get-and-use-overclock-weapons-in-deep-rock-galactic-survivor).
- Megabonk: [Destructoid review](https://www.destructoid.com/reviews/megabonk-review-an-absurd-charming-yet-potent-evolution-of-the-survivors-like-formula/), [PC Gamer review](https://pcgamer.com/games/roguelike/megabonk-review).
- Soulstone Survivors: [Skill Types (wiki)](https://soulstone-survivors.fandom.com/wiki/Skill_Types), [runes guide](https://www.gamepressure.com/newsroom/soulstone-survivors-runes-everything-you-need-to-know/z44c9d).
- 2026 survivors-likes: [Magic Game World list](https://www.magicgameworld.com/8-best-survivor-like-games-in-2026-new-bullet-heaven-roguelites/), [Wikipedia: Vampire Survivors–like](https://en.wikipedia.org/wiki/Vampire_Survivors%E2%80%93like).
