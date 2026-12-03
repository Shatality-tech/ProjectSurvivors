# Skill look and behaviour: the RO reference

Written 2026-11-30 at the owner's request: **skills should keep their distinct Ragnarok Online look and behaviour, or at least a recognisable variation of it. Gameplay comes first: behaviour may change from RO when that plays better.** This file says how each RO skill looks and acts in RO, and what our survivors version keeps. Every class spec copies the rows it needs (see §6). Design rules for turning RO mechanics into survivors mechanics stay in [genre-research.md](genre-research.md) §5; this file adds the *look*.

Status: **adopted 2026-11-30.** Owner: all of §7 (A–H), plus the guiding rule: **everything we can should remind of the original Ragnarok** (skills, statuses, numbers, UI touches), **but gameplay comes first**: when RO behaviour plays worse in a survivors game, change the behaviour and keep the look. The RO look is the default; RO behaviour is a starting point, not a constraint.

## 1. Sources and confidence

- **Mechanics** (hits, areas, knockback, durations) are from the iRO Wiki and similar databases, linked in §8. Where sources disagree (Storm Gust's freeze rule, Arrow Shower's area), the iRO Wiki wins.
- **Visuals** (shape, colour, motion) are not documented on any wiki or research site we found (the Ragnarok Research Lab effects section only has Fire Wall's placement logic). The visual notes below are from knowledge of the game, marked *(verify)* where less certain. **Owner: please check them against gameplay footage** before a class spec relies on them.

## 2. RO's visual vocabulary (shared by all skills)

These are what make a skill read as "RO" at a glance, more than any single sprite.

| Trait | In RO | Our version |
|---|---|---|
| **Magic comes from the sky** | Bolts, meteors and lightning drop onto the target from above; they don't fly out of the caster. Physical skills (arrows, melee) come from the character. | Keep this split. It is the single biggest difference from generic survivors projectiles. |
| **Element colours** | Fire orange-red, water/ice pale blue-white, wind yellow-white lightning, earth brown rock, holy white-gold, shadow purple-black, ghost pale violet, poison green-purple. | One palette in `data/` (per `element` tag, which `SkillDef` already has). Effects tint from it. |
| **Casting circle** | A magic circle glows under the caster while casting; ground-targeted spells also mark the target area before they land. | No cast times here, so: a brief (~200 ms) element-coloured circle under the player when a magic skill fires; area spells show their circle at the target first (this is also the boss telegraph language, bosses.md). |
| **Knockback everywhere** | Magnum Break, Fire Wall, Arrow Shower, Jupitel Thunder, Bowling Bash, Sightrasher push 2+ cells. | Knockback status (phase 10). One RO cell ≈ 20 px at our scale (first guess), so "2 cells" ≈ 40 px. |
| **Hit numbers** | Damage numbers pop up and drop in a short arc *(verify)*; criticals show with a burst behind the number *(verify)*; misses show "Miss". Multi-hit skills show each hit. | Today: numbers rise and fade. Proposal §7 E: an RO-style hop, crit burst (crits come in phase 39). |
| **Status looks** | Frozen: the monster is encased in a pale-blue ice block. Stun: stars or birds circle over the head *(verify)*. Sleep: "Zzz" *(verify)*. Poison: purple-green tint. Stone Curse: grey. Blind: darkness *(verify)*. | Phase 10 builds statuses; give each its RO look then (§7 F). Pooled overlay sprites, no per-frame allocation. |
| **Skill name call-out** | Characters can call the skill name over their head ("Fire Bolt!!") *(verify: not on by default everywhere)*. | Optional flourish: small text over the player on a skill's first use per cast cycle, or only for big skills (§7 G). |

## 3. The three skills we have: today vs RO

| Skill | Today | RO (look and behaviour) | Proposed variation |
|---|---|---|---|
| **Fire Bolt** (Mage) | One orange pixel bolt flies from the player to the nearest enemy; L2/L5 add bolts that go to *other* enemies; pierce. | N fire bolts **fall from the sky onto one target**, N = skill level, landing one after another (they *visually* land in sequence but deal damage as one bundle, per the classic iRO Wiki). Fire, magic. No travel time, can't miss, no pierce. | **Sky-drop**: bolts appear above the target and fall steeply onto it (~150 ms), one after another (~80 ms apart), each with a small flame burst. Count = bolts per cast. Target: boss first, else nearest. Survivors variation: past the first, bolts may spread to the next nearest enemies, so crowds stay manageable. No pierce (Lightning Bolt's pierce in mage.md should be reconsidered). Cold Bolt (icicles) and Lightning Bolt (lightning strikes) share the same kind. |
| **Sight** (Mage) | 1–3 silver **swords** circle at 70 px. | **One small fire orb** circles close around the caster for 10 s; it reveals hidden enemies in a 7×7 area. Wizard's **Sightrasher** throws that fireball out in **8 directions** with fire damage and 2-cell knockback. | **Fire orbs** (orange fireball sprite) instead of swords, count growing with level (survivors variation). Always on instead of 10 s. Reveal: hits hidden enemies too (matters once Thief-like enemies hide, if ever). Sightrasher evolution (already planned): every few seconds the orbs burst outward in 8 directions with knockback. |
| **Magnum Break** (Swordman) | A thin orange ring flashes; every enemy within 90 px takes damage. | A **fire explosion around the caster** (5×5 cells), **knockback 2 cells**, then **+20 % fire damage on all attacks for 10 s** (a bonus portion, not a weapon element change). | **Flame burst** (an expanding ring with flame tongues, not a thin line), **knockback ~40 px** (phase 10), and after each blast a short **fire bonus** (genre-research §5 already suggests +20 % to physical skills for 4 s) with a fire glow on the player while it lasts. |

## 4. Planned skills: RO look → our variation

One row per skill in the class files that has a strong RO identity. "Kind" is our engine kind (classes/README §4). Visuals marked *(verify)* need a check against footage.

### Swordman family

| Skill | RO look and behaviour | Our variation (kind) |
|---|---|---|
| Bash ★ | A heavy weapon strike on one target with a big impact flash *(verify)*. | `strike` on the nearest enemy, impact flash, big single number. |
| Provoke | Taunts a target: an angry mark appears over it *(verify)*; it loses defence and attacks the caster. | `nova` debuff: enemies in range get *vulnerable*; a red mark over each *(verify)*. |
| Counter Attack | Stance: the next melee attack on you is blocked and answered with a sure critical hit. | `proc` (slice 19c): each contact hit has 8 % per level to be blocked and answered with a 40 hit; white ring on the player, yellow starburst on the enemy. |
| Endure | Self buff: no flinching, extra MDEF; a short aura on use *(verify)*. | `buff`: knockback immunity / damage cut, a brief aura. |
| Bowling Bash ★ | Hits a target and **sends it flying into others like a bowling ball**, hitting them too (knockback up to 5 cells). | `strike` (slice 19c) on the nearest enemy within 80 px, launched 160 px away from the player and passing through other enemies; everyone on its path is hit at cast and pushed 40 px. Orange 1.3× swing and starburst, a brown dust trail and an orange streak behind the flying target. |
| Brandish Spear | A wide spear sweep in front of the Knight, damage strongest near the front. | `cone` (slice 19c): 120°, 110 px along the last move direction, pushes 40 px; a pale-silver fan fades by 250 ms with a streak sweeping across it in 120 ms. Uniform damage (front bonus left out). |
| Spear Stab | A forward spear thrust that hits every enemy on a short line and pushes them back (iRO: 4-cell line, knockback 6 cells). | `line` (slice 19b): instant 200 px thrust at the nearest enemy, hits the whole line, pushes 30 px along it; a silver thrust streak shoots out over 100 ms. **Removed in phase 42** (owner, 2026-12-03): the reworked Pierce covers it. |
| Pierce | A quick spear jab on one target; 1 / 2 / 3 hits on small / medium / large monsters. | `strike` (slice 19b), no splash, hits by enemy size (boss 3); a short jab streak and one flash per cast; each hit its own number, stacked 10 px apart. **Slice 42b (owner, 2026-12-03):** now a `line`: 3 thrusts 60 ms apart (L5: 4) along a 160 px line at the nearest enemy, each piercing every enemy on it, no push; one short silver jab streak per thrust. Spear Stab is removed. |
| Sonic Wave (Rune Knight) | A blade wave flies from the weapon toward the target. | Evolution of Bash (slice 19b), `line`: 260 × 40 px, damage lands at once; a pale-blue crescent travels the line over 150 ms. Keeps Fatal Blow. |
| Spear Boomerang | A spear thrown that flies out and returns *(verify)*. | `bounce` (slice 19c): a spinning steel spear thrown at the nearest enemy, flies the full 300 px and comes back, one hit per enemy each way; more spears fan 20° apart. |
| Grand Cross ★ | A **holy cross of light** around the caster; costs the caster HP. | `nova` (cross shape), white-gold; HP cost could stay as a small self-damage (owner call). |
| Shield Boomerang | Shield thrown at a target and back *(verify)*. | `bounce`. |

### Mage family

| Skill | RO look and behaviour | Our variation (kind) |
|---|---|---|
| Cold Bolt / Lightning Bolt | As Fire Bolt, with **icicles** / **lightning strikes** dropping from the sky. | Same sky-drop kind, water / wind palette. |
| Frost Diver | A **line of ice** races along the ground to the target; on a freeze the target is **encased in an ice block**. Freeze chance 38–65 % by level (idRO); bosses and undead don't freeze. | `line` along the ground toward the nearest enemy; freeze with the ice-block look. |
| Fire Wall | **Three fire pillars in a row**, perpendicular to the cast direction (centred on the caster when self-cast); each pillar damages and **knocks back 2 cells** and burns out after its hits run out; bosses must "eat" a pillar's hits to pass. | `wall` placed across the player's movement direction; per-pillar hit charges; knockback; bosses wear pillars down. |
| Storm Gust ★ | A large **blizzard** area: swirling snow and ice, up to 10 hits, pushes enemies in random directions, freezes (third hit, per iRO Wiki; not "always"). | `zone` at the densest crowd: ticks, random small pushes, freeze chance on hit 3. |
| Meteor Storm | **Flaming meteors fall diagonally** onto random spots in the area; explosions; stun chance. | `barrage`: impacts at random points in the area, each telegraphed by a ground circle. |
| Lord of Vermilion | The sky darkens and **lightning hammers the whole area** in a bundle of hits; blind chance. | `zone`: lightning flashes over the area, blind. |
| Jupitel Thunder | A **ball of lightning** shot at the target, many hits, knocks it back. | `projectile` (it does fly from the caster) with multi-hit and knockback. |
| Heaven's Drive / Earth Spike | **Rock spikes burst out of the ground** under the target / across the area. | `zone` / sky-drop variant from below: spikes rising from the ground. |
| Quagmire | A **swamp** on the ground that slows *(verify)*. | `zone`: slow. |

### Archer family

| Skill | RO look and behaviour | Our variation (kind) |
|---|---|---|
| Double Strafe ★ | **Two arrows in quick succession** at one target. | `projectile`: two arrows per shot, slight delay between them. |
| Arrow Shower | **A volley of arrows rains down** on an area, knockback 2 (5×5 by most sources). | `barrage`: arrows falling onto the crowd, knockback. |
| Arrow Repel (Charge Arrow) | One heavy arrow that **knocks the target far back**. | `projectile` with strong knockback. |
| Blitz Beat ★ | The **falcon flies off the Hunter's shoulder, dives** onto the target and strikes several times. | `companion`: a falcon that circles the player and dives at enemies. |
| Ankle Snare / Claymore Trap | Traps on the ground: Ankle Snare **roots** a monster in place; Claymore **explodes** in an area. | `trap`: dropped on the path; root / explosion. |
| Dissonance and songs | The Bard plays; **notes and an aura** around them *(verify)*. | `aura` around the player with floating notes. |

### Thief family

| Skill | RO look and behaviour | Our variation (kind) |
|---|---|---|
| Envenom ★ | A poison strike; the target turns **poisoned** (purple-green). | `strike` + poison with the tint. |
| Double Attack | Normal attacks sometimes **hit twice** (two numbers). | `proc`: two damage numbers. |
| Steal | Tries to take an item; success shows the loot *(verify)*. | `proc`: an extra drop pops out. |
| Hiding | The Thief **sinks out of sight** (only the outline / nothing shows) *(verify)*; can't move in RO. | `buff`: player becomes translucent; enemies lose the target (we allow moving). |
| Sonic Blow ★ | **Eight rapid slashes** on one target, a famous burst *(verify the slash streak look)*. | `strike`: 8 fast hits with slash streaks. |
| Grimtooth | Attacks from Hiding: **spikes erupt from the ground** in front *(verify)*. | `cone`. |
| Venom Dust | A **poison cloud** on the ground. | `zone`: poison. |

3rd-class skills (Rune Knight, Warlock, Ranger, Guillotine Cross…) get their rows when their phase specs are written; most reuse the vocabulary above (sky-drop, ground spikes, bursts, lines).

## 5. How to build it

- **Effect primitives, pooled, data-driven.** A small set covers almost everything: *sky-drop* (bolts, meteors, lightning, arrows from above), *ground circle* (cast flash, area telegraph), *burst* (novas), *ground line* (Frost Diver, Spear Stab), *pillars* (Fire Wall), *area weather* (Storm Gust, Lord of Vermilion), *orbiting orb* (Sight), *status overlays* (ice block, stars, Zzz, tints). Each skill's data names its primitive and palette, so most new skills stay data only.
- **Art now vs later.** Until phase 40 the effects are generated at boot like today's textures (shapes + element palette). Phase 40 may swap in **owner-picked RO effect art** (allowed: ro-migration.md §1). RO effects live in client files (STR animations, SPR sprites), so using them means extracting and converting frames; every file still gets an `ASSETS.md` row.
- **Behaviour first, polish later.** Behaviour (sky-drop instead of travel, knockback, fire bonus) changes balance, so it lands with the class phase that owns the skill. Pure looks (palette, cast circle, status overlays) can land earlier.
- **Performance.** Sky-drop and barrage add short-lived effects; they must be pooled (CLAUDE.md rule 3) and measured with the bench's heavy build.

## 5b. Temporary looks (owner, 2026-12-01)

Until phase 40 every skill ships a **clearly visible temporary look** when it is built, so the owner can see what happens when testing by hand: shapes drawn in code at boot or tiles from the Kenney Tiny Dungeon sheet already in the project (CC0, no new files). Swordman (slice 17b): Bash = sword swing (frame 104) + slash streaks (frame 62) + starburst; Magnum Break = flame-burst ring + an additive fire overlay on the player and a glow during the fire bonus; Bash's slash streaks are tinted yellow; Provoke = filled red ring + a 200 ms red flash on each marked enemy + the Provoke mark; Endure = pulsing aura + shield icon (frame 102). Later class specs list their temporary look per skill next to the RO look.

## 6. Rule for class specs

Every class spec (phases 11–14, 19–26, 31–38) gets, per skill: **RO look** (one line), **RO behaviour** (one line, sourced), **our variation** (what we keep, what we change and why), taken from this file and checked by the owner. Gameplay first: the variation may change RO behaviour (targets, counts, durations, pierce) when that plays better in a survivors run, and says why; the look stays recognisable. The §3 and §4 variations are starting points, not fixed: e.g. whether the sky-drop Fire Bolt keeps any pierce is decided by playtest in phase 12. A QA check per spec: "does each skill read as its RO original?" (manual).

## 7. Decisions (adopted 2026-11-30)

| # | Proposal | Lands in | Cost / risk |
|---|---|---|---|
| A | Adopt §6 (look + behaviour + variation per skill in every class spec). | now (docs) | none |
| B | **Fire Bolt becomes a sky-drop** (bolts fall onto the target in sequence; no pierce). Cold/Lightning Bolt share the kind. | phase 12 (Mage), or a small slice now | New kind; Fire Bolt hits instantly at range, so retune its numbers; seeded e2e targets shift. |
| C | **Sight: fire orbs instead of swords.** | phase 12, or now (art only) | Art only; hit radius unchanged. |
| D | **Magnum Break: flame burst, knockback, short fire bonus.** | phase 11 (Swordman; knockback from phase 10) | Knockback changes balance; the bonus is a timed modifier through the K5 pipeline. |
| E | RO-style damage numbers (hop arc, "Miss"; crit burst once crits exist). | phase 10 (with statuses) or phase 39 (crits) | Small; `feel/` only. |
| F | RO status looks: ice block (frozen), stars (stun), Zzz (sleep), tints (poison, stone). | phase 10 | Built with the statuses anyway. |
| G | Casting circle flash under the player for magic skills; optional skill name call-out. | phase 11 | Small. Since slice 42b2 (owner) every skill with a cast moment calls out (not Sight), at most once per skill per 5 s. |
| H | Element palette in `data/` (one colour set per element) used by every effect. | phase 10 or 11 | Small. |

## 8. Sources

- iRO Wiki: [Fire Bolt](https://irowiki.org/wiki/Firebolt), [Fire Bolt (classic)](https://irowiki.org/classic/Firebolt), [Sight](https://irowiki.org/wiki/Sight), [Sight (classic)](https://irowiki.org/classic/Sight), [Sightrasher (classic)](https://irowiki.org/classic/Sightrasher), [Magnum Break](https://www.irowiki.org/wiki/MB), [Fire Wall](https://www.irowiki.org/wiki/FW), [Storm Gust (classic)](https://irowiki.org/classic/Storm_Gust), [Jupitel Thunder (classic)](https://irowiki.org/classic/Jupitel_Thunder)
- [idRO Wiki: Frost Diver](https://idrowiki.org/klasik/Frost_Diver); [Ragnarok Research Lab: Fire Wall](https://ragnarokresearchlab.github.io/game-mechanics/effects/fire-wall); [Project Alfheim: Arrow Shower](https://projectalfheim.net/wiki/index.php/Arrow_Shower), [Meteor Storm](https://projectalfheim.net/wiki/index.php/Meteor_Storm), [Lord of Vermilion](https://projectalfheim.net/wiki/index.php/Lord_of_Vermilion); [Divine Pride: Fire Bolt](https://www.divine-pride.net/skill/19/twRO)
