# Bosses

The four stage bosses, the iconic RO skills they use, and the boss engine rules. **Status: draft, waiting for owner approval.** Run structure and stages: [ro-migration.md](ro-migration.md) §3. Phases: [roadmap.md](roadmap.md). Numbers are first guesses; exact values go into `docs/design-numbers.md` in each boss's phase.

**Owner check needed:** the "RO inspiration" columns were written from memory, not checked against an RO database. Check them before each boss's slice spec. A wrong inspiration only changes flavour, not the design.

## 1. Bosses match their location

Each boss is an RO MVP from the same kind of place as its stage. Its summons are that stage's enemies.

| Stage | Location | Boss (MVP) | Element / type | Summons |
|---|---|---|---|---|
| 1 | **Prontera Culvert** | **Golden Thief Bug** | fire, insect | Thief Bugs |
| 2 | **Payon Forest** | **Eddga** | fire, beast | Bigfoots |
| 3 | **Sograt Desert** | **Phreeoni** | neutral, beast | Hodes |
| 4 | **Glast Heim** | **Dark Lord** | undead, demon | Wraiths, Ghouls |

RO names are used as they are (fan project, ro-migration.md §1). Bosses fight on the open field: no arena walls (owner, 2026-11-30); the enrage at stage time 5:00 is what stops endless kiting.

## 2. Boss engine rules

- **State machine** per boss, with its timings in a pure `rules/` module and unit tests. States: chase → choose skill → telegraph → act → recover → chase.
- **Two HP phases:** above 50 % HP the boss uses its base skills; below 50 % it adds its phase-2 skills and shortens cooldowns. A boss still alive at stage time 5:00 also **enrages** (+30 % speed and damage, faster regular spawns).
- **Boss skills are data** (`data/bosses.ts`): shape, telegraph time, damage, cooldown, conditions (HP phase, distance to the player). Shapes reuse the player-skill geometry from `skills/rules/` (line, cone, nova, zone, barrage), so collision maths is written once. The boss kinds the player doesn't have are `charge`, `teleport`, `burrow` and `summon`.
- **Fairness rules** (tested):
  1. Every damaging skill shows a **telegraph** (ground marker) at least 700 ms before it hits (1 000 ms for the big ones).
  2. At most one telegraphed skill at a time per boss (Meteor Storm counts as one).
  3. Never cast from off-screen. A boss beyond the camera walks back first.
  4. Summons count against the stage's max alive, and summon count is capped.
  5. The telegraph shows the **exact** hit area (a charge shows its real width, a ring its real radius).
  6. The biggest skills (Meteor Storm, Hell's Judgement, Earthquake) also show a short countdown.
  7. One tell vocabulary for every boss: red ground = leave it, ring around the boss = get out, line = step sideways.
  8. A broken boss (break bar below) never lands a hit; its current telegraph is cancelled.
- **Break bar:** statuses applied to the boss fill it, including the ones it is immune to; a full bar breaks the boss for 3 s (stunned, +30 % damage taken, Punish skills ×2). The bar is shown under the boss HP bar in the top-centre boss HUD bar (slice 16c; numbers in design-numbers §31). Rules: [classes/README.md](classes/README.md) §5. Idea from Midgard Survivors' Poise ([genre-research.md](genre-research.md) P1).
- **Companions vs bosses:** companion and summon damage +50 % against bosses (first guess), or companion routes fall off in boss fights.
- **Status resistance:** see classes/README.md §5 (bosses are immune to freeze, root and blind, and take shorter stun and slow).
- **Player statuses** (new, bosses only, because regular enemies stay simple): `slow` (−40 % speed), `stun` (at most 0.5 s), `burn` (damage over time), `curse` (−30 % damage dealt). Each has a visible icon above the player.
- **Telegraph pool:** markers (lines, circles, cones) are pooled like everything else.
- **No XP drop; MVP reward instead.** A boss kill shows an "MVP!" banner and drops the MVP chest: ready evolutions (at most two), then a card pick 1 of 3 (that boss's card is always one of the three). Then the stage clears. Dark Lord's kill wins the run, with no chest. Rules: [classes/README.md](classes/README.md) §10.

## 3. Golden Thief Bug (stage 1, Prontera Culvert)

Teaches the player to watch the boss. HP ~800 (today's boss).

| Skill | RO inspiration | In the game | Telegraph | Counterplay |
|---|---|---|---|---|
| Golden Rush | charge (not an RO skill; insect rush) | Dashes 300 px along a line toward the player, 25 damage. | line, 900 ms | step sideways |
| Golden Shell | GTB's famous magic resistance | Every 15 s, for 3 s: −75 % magic damage taken, shell glows gold. | glow, 500 ms | physical skills, or wait |
| Summon Brood | Summon Slave (Thief Bugs) | 6 Thief Bugs every 12 s around the boss. | — | area skills |
| Fire Wall *(phase 2)* | Fire Wall | A 200 px wall of fire across the player's path for 3 s; touching it *burns*. | line, 900 ms | walk around |
| Power Up *(phase 2)* | Power Up | +25 % speed for the rest of the fight. | red flash | kite wider |

## 4. Eddga (stage 2, Payon Forest)

Aggressive melee: punishes standing still. HP ~2 500.

| Skill | RO inspiration | In the game | Telegraph | Counterplay |
|---|---|---|---|---|
| Tiger Leap | charge (not an RO skill; tiger pounce) | Leaps to the player's marked spot (up to 350 px). | circle, 1 000 ms | leave the circle |
| Magnum Break | Magnum Break | Fire burst (130 px) around itself right after landing; pushes the player away. | ring, 700 ms | keep moving after the leap |
| Stun Attack | Stun Attack (monster skill) | Claw swipe cone (90°, 90 px), 0.4 s *stun*. | cone, 700 ms | don't stand next to it |
| Summon Bigfoot *(phase 2)* | Summon Slave (Bigfoot) | 3 Bigfoots. | — | kill or kite |
| Fire Pillar *(phase 2)* | Fire Pillar | 4 fire pillars erupt around the player. | circles, 1 000 ms | move between them |

## 5. Phreeoni (stage 3, Sograt Desert)

Hides under the sand: the player can't just stand and shoot. HP ~5 000.

| Skill | RO inspiration | In the game | Telegraph | Counterplay |
|---|---|---|---|---|
| Burrow | Hiding | Dives under the sand for 2 s: untargetable, shows only as a moving sand ripple. Surfaces at the player's marked spot. | ripple + circle, 1 000 ms | leave the circle when it stops |
| Earthquake | Earthquake (MVP skill) | Shock ring (220 px) around itself on surfacing, 30 damage. | ring, 1 200 ms | get out of the ring |
| Earth Spike | Earth Spike | Line of 5 spikes toward the player. | line, 800 ms | step sideways |
| Quagmire | Quagmire | Sand swamp (150 px) under the player for 5 s: *slow*. | circle, 700 ms | step out |
| Summon Hode *(phase 2)* | Summon Slave | 3 Hodes erupt around the player. | circles, 900 ms | area skills |

## 6. Dark Lord (stage 4, Glast Heim, final)

Final exam: everything at once. Undead, so holy skills hit it harder. HP ~10 000. Killing it wins the run.

| Skill | RO inspiration | In the game | Telegraph | Counterplay |
|---|---|---|---|---|
| Meteor Storm | Meteor Storm (Dark Lord's signature) | 8 meteors land at random spots around the player (100 px each), 1 s *stun* on a hit. | circles, 1 000 ms | find the gaps |
| Dark Breath | Dark Breath | Shadow cone (60°, 250 px) toward the player; *curse* for 4 s. | cone, 900 ms | sidestep |
| Teleport | Teleport | Blinks next to the player every 10 s, then casts its next skill. | dark puff, 500 ms | keep distance afterwards |
| Summon Undead | Summon Slave | 4 Wraiths and 2 Ghouls. | — | area skills |
| Hell's Judgement *(phase 2)* | Hell's Judgement (MVP skill) | Huge shadow nova (320 px) around itself, 45 damage. | ring, 1 500 ms | run out of the ring |
| Meteor Storm *(phase 2)* | — | 12 meteors instead of 8, every 6 s. | circles, 1 000 ms | |
