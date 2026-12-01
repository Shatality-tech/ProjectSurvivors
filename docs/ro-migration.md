# RO migration plan

How Project Survivors becomes a Ragnarok Online-inspired survivors game. **Status: approved by the owner 2026-11-30** (roadmap phase 8). Classes and skills are in [classes/README.md](classes/README.md). Phases and their order live only in [roadmap.md](roadmap.md). This doc explains the *what* and *why* behind them.

## 1. Goal and principles

- **Same genre.** Auto-attacks, waves, gems, level-up cards. RO supplies the class fantasy, the job tree and the skill ideas.
- **Owner decisions (2026-11-30):** 1st class picked on the menu; job change at set levels (2nd at 10, 3rd at 25, chosen to fit the stage pacing); a job change keeps old skills, grants the new signature, unlocks the new pool, and its mastery improves earlier-job skills; RO class and skill names; a longer run with several bosses, and a new location after each boss.
- **Fan project, RO names and assets allowed** (owner decision, 2026-11-30, replacing the earlier archetype-name rule). This is a free, non-commercial RO fan game. RO names are used everywhere: classes, skills, monsters, MVPs, places, items and cards. RO art, music and sound may be used when the owner picks them. Each such file still gets an `ASSETS.md` row (source, "Gravity Co., Ltd.", licence "© Gravity, non-commercial fan use", date, modifications). These files are not covered by the code's MIT licence, and the game never charges money or shows ads. CC0 and AI-generated assets stay fine as well.
- **Vertical slice before breadth.** Build every system end to end with one route (Swordman → Knight) before filling in 20 classes.
- **The project rules don't change:** pure `rules/` with unit tests, data-driven content, pooling, no hot-path allocations, seeded RNG, the run clock, test hooks, `verify` green per slice.

## 2. MVP → RO version

| Area | MVP today | RO version |
|---|---|---|
| Character | Wizard only (becomes the Mage) | Pick Swordman, Mage, Archer or Thief on the menu |
| Progression | levels and upgrade cards | + job changes at levels 10 and 25, branch choice at 10 |
| Weapons | Bolt, Orbit, Pulse | ~110 skills across 20 classes, 16 skill kinds (Bolt → Fire Bolt, Orbit → Sight, Pulse → Magnum Break) |
| Passives | Swiftness, Might, Haste, Magnet | class passives, masteries, and the RO stats STR/AGI/VIT/INT/DEX/LUK |
| Enemy effects | damage, death | + statuses: knockback, slow, root, freeze, stun, poison/burn, blind, vulnerable, weakened |
| Run | 5:00, one boss at 4:00, one map | ~20:00, 4 stages, each with its own location, enemies, music and boss |
| Win / lose | kill boss = win; death or 5:00 = loss | kill the final boss = win; death = loss; a stage boss alive at stage time 5:00 enrages (§4) |

## 3. Run structure

Each stage is a **location** with its own ground tiles, three regular enemies, music and a boss. The boss appears 4:00 into the stage. Killing it ends the stage: a short transition (fade, a "Stage clear" banner, gems collected, enemies cleared), then the next location loads, and the run clock keeps running.

Each boss is the RO MVP of the same kind of place (owner request, 2026-11-30); its summons are its stage's enemies. Boss skills and engine: [bosses.md](bosses.md).

| Stage | Location | Regular enemies (role) | Boss (MVP) |
|---|---|---|---|
| 1 | **Prontera Culvert** | Tarou (walker), Thief Bug (swarmer), Thief Bug Male (brute) | **Golden Thief Bug** |
| 2 | **Payon Forest** | Spore (walker), Wolf (swarmer), Bigfoot (brute) | **Eddga** |
| 3 | **Sograt Desert** | Sandman (walker), Scorpion (swarmer), Hode (brute) | **Phreeoni** |
| 4 | **Glast Heim** | Ghoul (walker), Wraith (swarmer), Raydric (brute) | **Dark Lord**, final boss |


- **Regular enemies reuse the three existing roles** (walker, swarmer, brute) with new numbers, art and an element. Stages 1–4 are mostly data, not new behaviour.
- **Difficulty grows by stage:** HP and density go up per stage (today difficulty comes only from density and mix).
- **Undead in stage 4** gives the holy skills (Grand Cross, Genesis Ray) their moment.

### Time and level targets (first guesses, tuned in balance)

| Moment | Run time | Player level |
|---|---|---|
| Stage 1 boss | ~4:00 | ~8 |
| 2nd job (level 10) | ~5:00 | 10 |
| Stage 2 boss | ~9:00 | ~19 |
| 3rd job (level 25) | ~11:30 | 25 |
| Stage 3 boss | ~14:00 | ~30 |
| Final boss | ~19:00 | ~40 |

Today's XP curve (`5 + 4·(L−1) + (L−1)²`) needs ~6 300 XP to reach level 25 and rises steeply after it, so the curve and gem values are redone in design-numbers during the stages phase.

## 4. Bosses

Full design in [bosses.md](bosses.md): one state machine per boss, two HP phases, iconic RO skills (Meteor Storm, Earthquake, Hell's Judgement, Fire Pillar…) with telegraphs, fairness rules, player statuses, a **break bar** that statuses fill, and an **MVP reward** (card pick and evolutions) on the kill. Bosses fight on the open field, no arena walls (owner, 2026-11-30). **Enrage:** a stage boss still alive at stage time 5:00 gets +30 % speed and damage and regular spawns speed up; there is no time loss, the run is lost only by death.

## 5. Systems to build

Each one is a pure `rules/` module with unit tests plus a thin Phaser layer, in feature folders (`docs/code-rules.md` §2–3).

1. **Skills engine** (`skills/`, replacing `weapons/`). `SkillDef` = kind + tags + base stats + upgrades + statuses. One behaviour module per kind (`skills/kinds/strike.ts` and so on). Stats go through one pipeline: `skillStats(base, level, modifiers)`, where modifiers (stat passives, class passives, masteries) match by **tag**. That pipeline is how "Sage buffs Mage bolts" works without special cases.
2. **Job tree** (`data/jobs.ts` + `progression/rules/jobTree.ts`). Each job has an id, tier, parent, level gate, signature, pool and mastery. Rules: `jobChangeDue(level, job)`, `branchesOf(job)`, `poolFor(route)`. `upgradePicks` takes its pool from here.
3. **Job Change overlay** (`ui/`): uses the one pause mechanism, shows 2 branch cards (level 10) or 1 confirm card (level 25), then the regular level-up pick for that level.
4. **Character select** (`ui/` + `data/characters.ts`): the four 1st classes become `CharacterDef`s (stats, art, signature skill, job id). The structure from refactor 6b is already ready for this.
5. **Statuses** (`enemies/rules/statuses.ts`): per-enemy timer fields (no allocation), boss resistance, interaction rules (freeze ends when hit 3 times, vulnerable multiplies damage).
6. **Stages** (`run/` or a new `stages/`): a stage table in `data/stages.ts` (location, ground key, enemy roster, waves, music key, boss). Rules: `stageAt`, the transition sequence, run end. Ground and music switch at the transition.
7. **Boss engine** (`enemies/bosses/` + pure timing rules): state machine, boss skills as data reusing the player-skill shapes, pooled telegraph markers, player statuses. See bosses.md §2.
8. **Stat passives, crit, slot caps** (`progression/`).
9. **HUD**: job name, skill slots (icons later), stage name, boss HP bar.
10. **Test hooks** (dev / `?test=1` only, as rule 6 says): `setJob(id)`, `setStage(n)`, `setSkills(...)` (`setWeapons` generalised), `state()` gets `job`, `stage`, `skills`, `statuses`.
11. **Evolutions** (`progression/rules/evolutions.ts`): a skill at Lv 5 + its partner owned → its evolution is offered in the next chest. `SkillDef` carries `evolution` (partner id, evolved skill id) and `requires` (prerequisite skill ids, gating the level-up offer). Design: [classes/README.md](classes/README.md) §10.
12. **Chests, cards, pickups, elites** (`run/` + `data/cards.ts`, `data/pickups.ts`): one elite per stage drops a chest (a free upgrade or an evolution, plus a pickup); the stage boss drops the MVP chest (evolutions, then a card pick 1 of 3). Cards are run-wide modifiers that go through the same tag pipeline as passives. Pickups: Red Potion, Yggdrasil Berry, Awakening Potion. All pooled.
13. **Break bar** (`enemies/rules/breakBar.ts`): statuses fill a boss's bar; a full bar breaks the boss (bosses.md §2).
14. **Reroll and banish** (`progression/`): per-run counts shown on the level-up overlay, drawn from the upgrades RNG stream.
15. **Fused spawns** (`run/rules/`): a spawn over the stage's max alive merges into an existing enemy of the same kind (+HP, bigger), up to a limit.

Where these ideas come from (other survivors-likes and Midgard Survivors): [genre-research.md](genre-research.md).

### Determinism

**Separate named RNG streams derived from the run seed**, built in phase 9: `gameRng('spawns' | 'upgrades')` with fixed stream indices, so new random rolls (procs, crits, status chances, boss choices) don't shift the spawn and upgrade sequences that seeded tests depend on. `combat` (phase 11) and `bosses` (phase 16) are added with their first user, taking the next indices.

### Performance

More pooled things on screen (zones, traps, companions, telegraphs) and statuses ticking on up to 150 enemies. Budget unchanged: bench p95 ≤ 12 ms. The bench gets a "heavy build" scenario (many skill kinds at once) from the first content phase. A full 20-minute soak is slow, so per-stage soaks use `setStage`, and the full run goes to CI (`main`) only. Measure the real cost first.

## 6. Migration order (why this order)

The phases are in roadmap.md. **Every class and every boss is its own phase** (owner request, 2026-11-30), so each slice has one focus. The reasoning behind the order:

1. **Ship the MVP first** (phase 7): a working 5-minute game stays as a baseline.
2. **Design approval** (phase 8) before code.
3. **Skills foundation with behaviour unchanged** (phase 9): the riskiest refactor, done while tests still describe today's game.
4. **Enemy statuses** (phase 10) before any class, so skills like Frost Diver and Envenom are built complete, not switched on later.
5. **1st classes, one phase each** (11–14): four playable characters on today's 5-minute run.
6. **2nd classes, one phase each** (19–26). Knight comes first and builds the job change system: the vertical slice. It also adds a dev-only start-level / job option, because a 5-minute run reaches only ~level 10–14.
7. **3rd classes, one phase each** (31–38). Rune Knight comes first and adds the level 25 job change; until the world exists, level 25 is reached through the dev option and test hooks.
8. **World I** (15–18): stage engine + Prontera Culvert, Golden Thief Bug (builds the boss engine), Payon Forest, Eddga.
9. **World II** (27–30): Sograt Desert, Phreeoni, Glast Heim, Dark Lord (win, full 20-minute run).
10. **Finish** (39–41): stats and slot caps with the balance pass, art and audio, ship.

Order changed by the owner on 2026-12-01: classes first, then the world (it was 1st classes, World I, 2nd classes, World II, 3rd classes). Phase numbers stayed as IDs. Consequences: job changes can't be reached at their intended times in real play until the world's longer run exists (phase 15 redoes the XP curve), and evolutions, offered in chests (phases 15–16), need another way in until then (phase 19 spec).

## 7. Risks

| Risk | Mitigation |
|---|---|
| Scope: ~110 skills | Vertical slice first; one family per slice; skills of an existing kind are data only; cut skills per class if the playtest doesn't miss them |
| Balance across 20 classes | Balance bot (`npm run balance`) extended with a class argument; owner playtests per family |
| Seeded tests churn | Separate RNG streams (§5) |
| Performance with many effects | Heavy-build bench scenario from phase 10; pooled everything |
| 20-minute test runs | Per-stage soak with `setStage`; full soak in CI only |
| Readability decay as content grows | One file per kind, data per family (`data/skills/<family>.ts`), code-rules review in every slice |
| IP: RO names and assets are Gravity's | Owner's call (§1): free, non-commercial fan project, no ads or payments, every RO file logged in `ASSETS.md`. Gravity can still ask for a takedown (of the repo or Pages site); keeping assets listed and the code separate (MIT) makes swapping them for CC0 art possible |

## 8. Answered questions (owner, 2026-11-30)

1. **Time limit per stage:** no hard loss. A stage boss still alive at stage time 5:00 enrages (§4). Death is the only loss.
2. **Run length:** ~20 min, 4 stages of ~5 min.
3. **Slot caps:** 6 picked active skills + 6 passives; signatures don't count (classes/README.md §2).
4. **Elements vs enemies:** visual and status only; no weakness table for now.
5. **MVP Wizard:** becomes the Mage (same Fire Bolt start) once character select exists (phase 10).
6. **Level 45 / further tiers:** not needed. Job gates moved to levels 10 and 25 to fit the stage pacing (§3).
7. **Genre research proposals P1–P8** ([genre-research.md](genre-research.md) §6): all adopted (owner, 2026-11-30). They are written into this doc (§5 items 11–15), classes/README.md, the class files and bosses.md.
8. **Mage wall skill:** Fire Wall replaces Increase SP Recovery (mage.md).
9. **Boss arena:** open field, no fence ring.
10. **Names and assets:** RO names everywhere, RO assets allowed (§1).
