# Design numbers

Balance numbers that slice specs and `src/data/` take their values from. **Status: approved by the owner 2026-11-29.** First guesses from the sanity math in §8, tuned in Phase 5b against real play.

**Rules.** This doc is the source; `src/data/*.ts` holds the same values as typed constants. A change to a number updates both in the same commit and adds a line to `decisions.md` if the change is deliberate (not a 5b tuning pass). Units: pixels at the 960×540 internal resolution, milliseconds, "/s" = per second of run-clock time.

## 1. Player

| Stat | Value | Notes |
|---|---|---|
| Move speed | 160 px/s | Faster than every enemy, so kiting always works. Unchanged from Phase 1. |
| Max HP | 100 | No regen. Unchanged from Phase 1. |
| Body radius | 14 px | |
| Invulnerability after a hit | 500 ms | All damage ignored during it. No knockback. |
| Gem pickup radius | 100 px | Gems inside fly to the player at 300 px/s and keep flying until collected (within player radius + gem radius = 19 px). Magnet passive raises it. Gem: radius 5 px, cyan `0x5ce1ff` (green `0x5cff8a` until slice 11). |
| Starting weapon | Bolt L1 | |

## 2. Enemies

All enemies chase the player in a straight line, except the chargers (`behaviour: 'charge'`, tuning per enemy in `EnemyDef.charge`). The Wolf (slice 17) leaps: ready 1000 ms after spawn, then 3000 ms after each leap; at 40-160 px a 400 ms wind-up, then 450 px/s × 300 ms (135 px); crossing-swarm wolves never leap. The Thief Bug Male (slice 44) charges: when ready (1500 ms after spawn, then 4000 ms after each dash or cancelled charge) and 60-200 px from the player it stops for a 600 ms wind-up (direction locked), then dashes 500 ms at 360 px/s (180 px), then chases again. Pushes, holds and blind cancel it. The boss and every other enemy chase. (`THIEF_BUG_MALE_CHARGE` and `WOLF_LEAP` in `data/enemies.ts`.)

All enemies chase the player in a straight line. Contact damage is dealt once on touch, then the player's 500 ms invulnerability applies. No HP scaling over time: difficulty comes from density and mix (§4).

| Id | Role | HP | Speed px/s | Contact dmg | XP | Radius px |
|---|---|---|---|---|---|---|
| `walker` | baseline | 10 | 70 | 8 | 1 | 14 |
| `swarmer` | fast, fragile | 6 | 115 | 5 | 1 | 10 |
| `brute` | slow, tanky | 50 | 50 | 15 | 4 | 22 |
| `boss` | one-off at 4:00 | 800 | 75 | 30 | 0 | 40 |
| `spore` (stage 2 walker, slice 17) | walker | 24 | 65 | 10 | 1 | 14 |
| `wolf` (stage 2 swarmer, leaps) | swarmer | 14 | 120 | 7 | 1 | 11 |
| `bigfoot` (stage 2 brute; elite 880 HP) | brute | 110 | 55 | 18 | 4 | 24 |

- Walker and swarmer die to one L1 Bolt hit (10 dmg); brute takes five.
- Boss: a plain chaser in the MVP (no special attacks). The first bolt of every shot aims at the boss while it is alive and within range; the other bolts take regular enemies. A bolt aimed at the boss passes through regular enemies and hits only the boss (slice 09). Never recycled; if it is beyond R it is moved onto the spawn ring instead. Killing it wins the run, so it drops no XP.

## 3. XP and levels

- **XP to go from level L to L+1** (slice 15b, 2026-12-04; was `5 + 4·(L−1) + (L−1)²`): L1–9 from a table, then +10 per level.

| L | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10+ |
|---|---|---|---|---|---|---|---|---|---|---|
| xpToNext | 5 | 10 | 25 | 50 | 60 | 170 | 190 | 210 | 240 | 240 + 10·(L − 9) |

- Cumulative XP to reach level 5 / 8 / 10 / 19 / 25 / 40: 90 / 510 / 960 / 3 570 / 5 760 / 12 810. Targets (ro-migration §3): level ~8 at the stage 1 boss (4:00), 10 at ~5:00, 19 at ~9:00, 25 at ~11:30, 40 at ~19:00. L3–6 were smoothed so the slice 09 scripted Wizard run (2:30) keeps every level-up gap ≤ 45 s.
- **Gem XP per stage:** a regular enemy's gem is worth `enemy.xp × StageDef.gemXpScale` (scaled once, at the drop). Prontera Culvert ×1, placeholder stage 2 ×3 (first guess: level 19 by 9:00 needs ~2.6× stage 1's income; retune in phase 17).
- No level cap. Each level-up offers 3 unique choices (seeded). When fewer than 3 upgrades remain, empty slots are filled with **Heal: +30 HP** (capped at max HP).
- One gem per kill, worth the enemy's XP. Excess XP carries over; several level-ups from one gem open the overlay once per level.

## 4. Waves (density targets)

The spawner spawns at the given rate while fewer than *max alive* enemies are active, choosing the type by the weighted mix with the seeded RNG. Spawns land on the spawn ring (§5) at a random angle.

| Run time | Spawns/s | Max alive | Mix walker / swarmer / brute (%) |
|---|---|---|---|
| 0:00–0:30 | 1.0 | 20 | 100 / 0 / 0 |
| 0:30–1:00 | 1.5 | 35 | 70 / 30 / 0 |
| 1:00–2:00 | 3.0 | 70 | 50 / 50 / 0 |
| 2:00–3:00 | 3.5 | 100 | 40 / 40 / 20 |
| 3:00–4:00 | 5.0 | 150 | 30 / 45 / 25 |
| 4:00–5:00 | 5.0 | 150 | 30 / 50 / 20, plus the boss once at 4:00 (not counted in max alive; was 3:30 in slices 09–12) |

**Fused spawns (slice 15d):** a spawn due while the row's max alive is reached (spawning on, not in the stage clear) folds into an active regular enemy of the rolled kind (role roll on stream `fusions`, index 7; none for a sole type): the one farthest from the player with fewer than **4** fuses (ties: lowest pool index). Each fuse adds **0.5 ×** the base HP to HP and max HP, **+0.08** to its scale and hit radius (×1.32 at 4), and its gem is worth **(fuses + 1) ×** the base XP (× `gemXpScale`). Speed and contact damage unchanged; boss and elite never fuse; no candidate → the spawn is dropped. A recycle restores the fused HP; the slot's next life starts unfused. `FUSION_TUNING` in `data/enemies.ts`.

**Wave events (slice 44b):** each stage has a schedule (`StageDef.events`, `data/waveEvents.ts`); an event fires when the after-tick stage time reaches its time, is dropped (not queued) while spawning is off, never fires during the stage clear. Prontera Culvert (stage 2 reuses it):

| Stage time | Event | Role | Count | Layout |
|---|---|---|---|---|
| 1:00 | swarm | swarmer | 12 | 2 rows × 6 |
| 1:45 | ring | walker | 20 | circle |
| 2:45 | swarm | swarmer | 20 | 2 rows × 10 |
| 3:30 | ring | walker | 24 | circle |

- **Closing ring:** evenly on the 600 px spawn ring around the player (first at angle 0), then plain chasers. No RNG.
- **Crossing swarm:** one angle on stream `events` (index 8); band front 600 px out at that angle, moving through the player's spot at **240 px/s** (× slow), no steering; rows perpendicular to the direction, **32 px** apart both ways. Statuses win, then the direction resumes. Beyond the recycle radius (900 px) a member leaves: released, no kill, gem or XP. Swarm roles must be chasers.
- **Cap:** event enemies (`fromEvent`) take free regular slots but are outside the stream's max alive; with a full pool a due stream spawn fuses instead. Event enemies are never fusion targets; a recycled ring member draws its angle from `events`. Missing slots are `skipped`.
- **Warning:** the stage banner shows "Surrounded!" / "Swarm!" for **1500 ms**.

Since slice 15 the rows are keyed by **stage time** and each stage runs the table from 0:00; 5:00 with the boss alive is no longer a loss but enrage (§28).

## 5. World and recycling

| Number | Value | Why |
|---|---|---|
| Spawn ring radius | 600 px from the player | Camera half-diagonal is 551 px; 600 plus enemy radius keeps spawns off screen. |
| Recycle radius R | 900 px | An enemy further than R is returned to the pool and respawned on the ring. No kill, no XP. |
| Gems beyond R | kept | Gems are capped (§6), not recycled. |

## 6. Entity caps (pool sizes)

Pools are preallocated to these sizes and never grow. The benchmark (300 / 200 / 200, dev-plan §4.2) is above the caps, so passing it leaves headroom.

| Pool | Cap | When full |
|---|---|---|
| Enemies | 150 + 1 boss slot | The spawner stops at *max alive* (§4), which never exceeds 150. |
| Projectiles | 100 | The weapon skips that shot. |
| XP gems | 200 | The new gem's XP is added to the oldest active gem instead. |
| Damage numbers (Phase 6) | 60 | The oldest is reused. |

## 7. Weapons and passives (draft for Phases 3 to 5)

Each weapon and passive has 5 levels. Taking a new weapon counts as its L1.

| Weapon | L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|
| **Fire Bolt** (id `fireBolt`; was Bolt / Fireball until phase 9): projectile at the nearest enemy; speed 400 px/s, range 400 px, pierce 1 (= hits 1 enemy), body radius 4 px, orange `0xff8a2a` (cyan `0x5ad1ff` until slice 11) | 10 dmg, 800 ms cooldown, 1 bolt | +1 bolt | +5 dmg | −20% cooldown | +1 bolt, +1 pierce |
| **Sight** (id `sight`, kind orbit; was Orbit until phase 9): blades circle the player at 70 px, 1 turn / 2 s (clockwise, first blade at +x when taken); each enemy is hit at most once per 500 ms per blade (Haste shortens this); blade radius 8 px, silver `0xe0e6f0` | 1 blade, 8 dmg | +1 blade | +4 dmg | +1 blade | +20 px radius, +25% turn speed |
| **Magnum Break** (id `magnumBreak`, kind nova; was Pulse until phase 9): damages every enemy whose centre is within the radius; fires only with an enemy in range; orange ring `0xff9f43` shown 250 ms | 12 dmg, 90 px, 2000 ms cooldown | +15 px | +6 dmg | −20% cooldown | +15 px, +6 dmg |

| Passive | Per level (additive) | At L5 |
|---|---|---|
| Swiftness | +8% move speed | 224 px/s |
| Might | +10% damage | +50% |
| Haste | −8% weapon cooldowns | −40% |
| Magnet | +30% pickup radius | 250 px |

## 8. Measured play (slice 09, 2026-11-29)

The first-guess sanity math (player kills ~80% of spawns, level 5 at 1:00, boss at 2000 HP takes 20–30 s) did not hold up in play: bolts kill at up to 400 px, and the 48 px pickup left most XP on the ground. Numbers below come from `npm run balance` (bot runs on the production build, `?test=1`, seeded). Bots don't seek gems or the boss on purpose, so they are a lower bound on a careful player.

Round 1 (pickup 100, boss 800 at 4:00, boss priority):

| Bot | Level at 1:00 / 2:30 / 4:00 | Longest gap | Outcome | Boss HP left |
|---|---|---|---|---|
| circle, card 0, invincible (AC-3/AC-4 pattern), seed 1 | 4 / 7 / 9 | 53 s (~3:00) | time-up | 377–523 |
| roam + dodge, smart picks, seeds 1–4 | 3 / 6–7 / 7–10 | 45–89 s (late) | all time-up, min HP 65–100 | 408–650 |
| kite, smart picks, seeds 1–3 | 2 / 5 / 6 | 43–71 s (late) | all time-up, min HP 25–77 | 755–800 |
| circle / idle, no dodging | 4 / 7 / – | 26–50 s | died at 2:04–2:14 | – |

Round 2 (adds boss-seeking bolts and the boss at 3:30; owner run 1 on round 1: 5:00, level 14, 957 kills, boss alive, "blocked by other enemies"):

| Bot | Outcome | Boss HP left | Longest gap |
|---|---|---|---|
| circle, card 0, invincible (soak pattern), seed 1 | won at ~3:48 | 0 | 47 s |
| roam + dodge, smart picks, seeds 1–4 | 1 won at 4:28, 3 time-up | 0 / 34 / 52 / 118 | 33–94 s |
| kite, smart picks, seeds 1–2 | died at 4:59 / time-up | 720 / 448 | 68–71 s |

- Early gaps are 10–35 s; late gaps (after ~2:30) grow to 50–89 s because `xpToNext` keeps rising while kills per minute plateau.
- Players who don't dodge die around 2:00; players who dodge rarely drop below 25 HP.
- The boss loses ~200–400 HP in its first minute against bots. The owner playtest (slice 09 AC-5) decides whether a careful player kills it in time.

## 9. Game feel (slice 10, 2026-11-30)

Values live in `src/data/feel.ts`. Flash and damage numbers run on the run clock; the shake runs on Phaser's frame delta.

| Effect | Value |
|---|---|
| Enemy hit flash | white tint fill for 80 ms after every damaging hit (a new hit restarts it) |
| Damage numbers | pool of 60 (oldest reused, §6); text = damage rounded, at least 1; RO-style hop (slice 15): offset −28 px × 4p(1 − p), p = age / 600 ms (peak 28 px at 300 ms, back at the start at 600 ms), drift 14 px × p sideways (right for even spawn order, left for odd); full alpha until 300 ms then fade to 0; white digits with black outline (bold 14 px monospace, generated at boot); boss hits tinted yellow `0xffd84a`; poison / burn ticks in poison / fire `main` (§13) |
| Hurt shake | 200 ms at intensity 0.006 (≈ 6 px horizontal, 3 px vertical) when the player takes damage; none on enemy hits or the boss kill; stopped by any pause and by the run end |

## 10. Art (slice 11, 2026-11-30)

Values live in `src/data/art.ts`. One CC0 pack: Kenney Tiny Dungeon (16×16 tiles). Each frame is drawn nearest-neighbour into its own texture at the drawn size at boot; sprites stay at scale 1, so body radii (§1, §2) are unchanged.

| Entity | Sheet frame | Tile | Drawn size | Unflipped faces |
|---|---|---|---|---|
| Player | 84 | wizard | 32 px | left |
| Walker | 108 | slime | 32 px | left |
| Swarmer | 121 | ghost | 24 px | left |
| Brute | 109 | cyclops | 48 px | right |
| Boss | 110 | red demon | 80 px | right |
| Orbit blade | 104 | sword (points outward) | 28 px (hit circle stays r 8) | n/a |
| Ground | 0, with 12 and 24 | dirt floor recoloured forest green (floor `0x2c4a34`, rock outline `0x1a2c22`, highlight `0x4a6e46`; grey rocks kept) | 32 px per tile, fixed 16×16 table (512 px repeat) | n/a |

- Gem: 10 px pixel diamond, fill `0x5ce1ff`, outline `0x143a5a`. Pulse ring stays generated.
- Fireball (Bolt): generated 8 × 6 pixel pattern at 2 px per pixel (16 × 12 texture; yellow core `0xffe066`, orange `0xff8a2a`, red tail `0xc8402c`), rotated to its flight direction; body circle stays radius 4, centred.
- Facing: creatures flip toward their target (player: move direction; enemies: the player) when the horizontal distance is at least 4 px.

## 11. Audio (slice 12, 2026-11-30)

Values live in `src/data/audio.ts`. SFX are generated by `scripts/gen-sfx.mjs` (`npm run gen:sfx`): 16-bit mono WAV at 22 050 Hz with a −3 dBFS peak. Music is 15 Melodic RPG Chiptunes (Aureolus_Omicron, CC0), loaded in the background after Boot.

| SFX | Event | Volume | Min gap (run clock) | Voices |
|---|---|---|---|---|
| shoot | Fireball shot (once per shot) | 0.35 | 60 ms | 3 |
| hit | enemy damaged, not killed | 0.4 | 50 ms | 4 |
| kill | regular enemy killed | 0.5 | 50 ms | 4 |
| pickup | gem collected | 0.3 | 40 ms | 3 |
| pulse | Pulse fires | 0.6 | 0 | 2 |
| hurt | player damaged | 0.5 | 0 | 2 |
| levelUp | level-up overlay opens | 0.5 | 0 | 1 |
| select | card picked / Start | 0.4 | 0 | 2 |
| bossSpawn | boss spawns | 0.6 | 0 | 1 |
| win / lose | run ends won / died or time up | 0.5 | 0 | 1 |

| Music | Track | Volume | When |
|---|---|---|---|
| menu | `rpgchip03_town.ogg` | 0.35 | menu (fade in 1.5 s) |
| battle | `rpgchip13_battle_1.ogg` | 0.35 | run start (crossfade 2.5 s) |
| boss | `rpgchip14_battle_2.ogg` | 0.35 | boss spawn (crossfade 4.0 s) |

- Crossfades are equal-power: gain = sin θ, with θ moving linearly at (π/2) / fade time, so interrupted fades never jump. Fades run on game steps (`POST_STEP`), not the run clock, and keep running through level-up and the Esc pause.
- Run end: all music fades out over 1.5 s while the win/lose jingle plays.
- Master volume steps (sound button, bottom-right): 100 % → 60 % → 30 % → muted; starts at 60 % on each load; M toggles mute. Not saved across reloads.

## 12. Enemy statuses (slice 14, 2026-11-30)

Values live in `src/data/statuses.ts`. First guesses (owner approved as such); skills pass their own duration and strength from phase 11 on, the defaults below are what `__test.applyStatus` uses. Times are run-clock ms. Rules: [slices/14-enemy-statuses.md](slices/14-enemy-statuses.md) "Status rules".

| Status | Effect | Default | Strength range | Boss | `breakPower` |
|---|---|---|---|---|---|
| knockback | pushed away from the source over 150 ms | 40 px | (0, 500] px | ¼ distance | 5 |
| slow | speed × (1 − s) | 2000 ms, 0.3 | (0, 0.9] | half duration | 10 |
| root | can't move | 2000 ms | – | immune | 15 |
| freeze | can't move or hit; ends on the 3rd skill hit | 2000 ms | – | immune | 25 |
| stun | can't move or hit | 1000 ms | – | half duration | 20 |
| poison | s damage every 500 ms (first tick 500 ms after applying) | 3000 ms, 2 | (0, 1000] | full | 5 |
| burn | as poison, own timer | 3000 ms, 2 | (0, 1000] | full | 5 |
| blind | wanders sideways at × 0.5 speed | 3000 ms | – | immune | 15 |
| vulnerable | damage taken × (1 + s) | 3000 ms, 0.2 | (0, 1] | full | 10 |
| weakened | contact damage × (1 − s) | 3000 ms, 0.3 | (0, 1] | half effect | 10 |
| sleep | can't move or hit; ends on the first skill hit | 3000 ms | – | immune | 25 |

`breakPower` is counted per application, immune ones included; bar size, drain and the break: §31.

## 13. Element palette and status looks (slice 15, 2026-11-30)

Values live in `src/data/elements.ts` and `src/data/statusLooks.ts`. First guesses; colours are 24-bit RGB. Every effect takes its colours from the palette (skill effects switch to it when their looks are rebuilt in phases 11 and 12).

| Element | main | light | dark |
|---|---|---|---|
| neutral | `0xd8d8d8` | `0xffffff` | `0x8a8a8a` |
| fire | `0xff8a2a` | `0xffe066` | `0xc8402c` |
| water | `0x5aa8ff` | `0xbfe6ff` | `0x2a5a9a` |
| wind | `0xf2e85a` | `0xfffbd0` | `0xa89a2a` |
| earth | `0xa0703a` | `0xd2a868` | `0x5a3a1a` |
| holy | `0xffe9a0` | `0xfffbe8` | `0xc8a040` |
| shadow | `0x6a3a8a` | `0x9a7ab8` | `0x4a3a5a` |
| ghost | `0xc8b8ff` | `0xeee8ff` | `0x7a6aa8` |
| poison | `0x8fd14f` | `0xd0f0a0` | `0x6a3a7a` |

| Status | Look |
|---|---|
| freeze | ice block the size of the sprite (water `light` fill at 0.45 alpha, water `main` outline, white highlights) + tint water `light` |
| stun | 3 yellow (fire `light`) 4 px stars on a 10 × 3 px ellipse over the head, 4 frames × 100 ms |
| sleep | "Zzz" over the head, bobbing ±2 px on a 1000 ms sine |
| vulnerable | red Provoke mark (`0xe02a2a`, 10 px) over the head |
| root | snare ring at the feet, 0.9 × 0.3 of the draw size, earth `main` / `dark` |
| poison / burn / blind | tint poison `main` / fire `main` / shadow `dark` |
| slow, weakened, knockback | no look |

- One head icon (stun > sleep > vulnerable), bottom edge 6 px above the sprite top; one tint (freeze > poison > burn > blind). The 80 ms hit flash shows over any tint; the status tint returns when it ends.

## 14. Knight (was Swordman) and Bash (slice 16, 2026-11-30)

Values live in `src/data/player.ts` (`KNIGHT`), `src/data/characters.ts` and `src/data/skills.ts`. First guesses; tuned in slice 18 with the balance bot and in phase 39.

| Knight | Value |
|---|---|
| Max HP | 140 |
| Move speed | 150 px/s |
| Body radius | 14 px |
| Invulnerability after a hit | 500 ms |
| Gem pickup radius | 100 px |
| Starting skill | Bash L1 |
| Level-up pool | Bash, Magnum Break + the shared passives (Swiftness, Might, Haste, Magnet); grown in slice 17 (§15) |
| Art | Kenney Tiny Dungeon frame 96 (full-helmet knight), drawn at 32 px |

| Bash (id `bash`, kind `strike`, physical / neutral / `melee`) | L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|
| | 20 dmg, 1000 ms cooldown, reach 70 px, splash 30 px | +6 dmg | −20 % cooldown | +15 px splash | +8 dmg, Fatal Blow: 25 % stun 1000 ms per enemy hit |

- **Reach** is centre to centre (nearest active enemy, ties to the lowest pool index, boss included). **Splash** counts an enemy whose edge is within the splash radius of the target's centre (centre distance ≤ splash + its radius). Every enemy hit takes the full damage.
- No enemy in reach: the cooldown stays ready. Impact flash: white-orange starburst at the target, splash diameter, fades over 150 ms of run-clock time; 6 preallocated (`MAX_STRIKE_SKILLS`).
- Fatal Blow draws one number from the `combat` RNG stream per enemy hit (target first, then splash in pool order); bosses get half the stun (slice 14).
- The Wizard kept Magnum Break until slice 17, which removed it (§15).

## 15. Knight kit (slice 17, 2026-12-01)

Values live in `src/data/skills.ts`, `src/data/passives.ts` and `src/data/characters.ts`. First guesses; tuned in slice 18 with the balance bot and in phase 39.

| Magnum Break (Knight only) | L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|
| | 12 dmg, 2000 ms, 90 px, knockback 40 px, fire bonus | +15 px radius | +6 dmg | −20 % cooldown | +15 px radius, +6 dmg, burn 3000 ms / 2 per tick |

- Fire bonus: +20 % damage (adds up with Might and Sword Mastery) to `physical` skills for half of Magnum Break's current cooldown after each blast (1000 ms at L1–L2, 800 ms from L3, less with Haste); never boosts Magnum Break's own blast. Ring grows from 30 % to full over 250 ms.

| Provoke (`provoke`, nova, no damage) | L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|
| | every 6000 ms, 150 px, vulnerable +15 % for 3000 ms | +30 px radius | +5 % vulnerable | +1000 ms | +30 px radius, +5 % vulnerable |

| Endure (`endure`, buff) | L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|
| | starts on a contact hit: −50 % contact damage for 2000 ms, cooldown 12 000 ms from activation | +1000 ms | −20 % cooldown | +1000 ms | +200 ms hit window for the rest of the run |

| Class passive (Knight only) | Per level | Max |
|---|---|---|
| Sword Mastery | +8 % damage to `melee` skills (Bash, Magnum Break) | L5 |
| Increase HP Recovery | +0.5 HP/s (run clock) | L5 |

Level-up pools: Knight = Bash, Magnum Break, Provoke, Endure, Sword Mastery, Increase HP Recovery (the 4 shared passives left on 2026-12-01, §17); Wizard = Fire Bolt, Sight, 4 shared passives (Magnum Break removed). Heal fills empty cards.

## 16. Knight evolutions (slice 19, 2026-12-01)

Values live in `src/data/evolutions.ts`, `src/data/ui.ts` (`LEVEL_UP_CARDS`) and the launch parsing in `src/app/launchParams.ts`. First guesses.

| Item | Value |
|---|---|
| Tension Relax (Increase HP Recovery L5 + Sword Mastery L5) | +3 HP/s on top of the regen; the whole rate x3 once 2000 ms of run clock passed since the last damage that landed (a player never hit counts from 0 ms) |
| Increase HP Recovery after evolving | replaced: level 0, never offered again; Sword Mastery stays at L5 |
| Level-up cards with an evolution ready | 3 normal cards + a gold 4th: 4 x 200 px wide, 16 px gap (848 px of 960), gold stroke 3 px, same height (180) and vertical centre as the 3-card layout (240 px wide, 30 px gap) |
| Dev start level (`?test=1&level=N`, or the dev server) | integer 2..100; N-1 level-ups queued, XP toward the next level 0 |

## 17. Level-up offers (owner, 2026-12-01)

Values live in `src/data/upgrades.ts` (`OFFER_WEIGHTS`) and `src/data/characters.ts` (`sharedPassives`).

| Item | Value |
|---|---|
| Offer weight of an owned entry (level 1+, not maxed) | 130 |
| Offer weight of an entry not owned yet | 100 (so owned entries come up 30% more often) |
| Shared passives (Swiftness, Might, Haste, Magnet) | offered only to classes with `sharedPassives`: the Wizard until its class slice; the Knight has only its Ragnarok entries |

With Bash owned and nothing else, a Knight level-up shows Bash about 37% of the time (30% unweighted: 3 cards of 10; was 58% with the 6-entry pool before slice 19b).

## 18. Spear skills and Sonic Wave (slice 19b, 2026-12-01)

Values live in `src/data/skills.ts`, `src/data/passives.ts`, `src/data/evolutions.ts`, `src/data/enemies.ts` and `src/data/feel.ts`. First guesses.

| Spear Stab (`spearStab`, kind `line`, physical / neutral / `spear`; **removed in slice 42b**) | L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|
| | 15 dmg, 1500 ms, length 200 px, width 30 px, push 30 px along the line | +5 dmg | +40 px length | −20 % cooldown | +1 thrust (second-nearest enemy) |

| Pierce (`pierce`, kind `strike`, physical / neutral / `spear`; **superseded by §25**) | L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|
| | 8 dmg per hit, 1200 ms, reach 90 px, no splash; hits by size small 1 / medium 2 / large 3 | +3 dmg | −20 % cooldown | +3 dmg | +1 hit on every size |

| Item | Value |
|---|---|
| Enemy sizes | walker, swarmer small; brute medium; boss large |
| Spear Mastery (Knight passive) | +8 % damage to `spear` skills per level |
| Peco Peco Ride (Knight passive) | +5 % move speed and +6 % range of `spear` skills per level (L5: 187.5 px/s; Pierce 208 px at L1, 260 px at L5 since slice 42b) |
| Sonic Wave (Bash L5 + Sword Mastery L5, skill evolution, kind `line`, `melee`) | 40 dmg, 800 ms, 260 × 40 px line, Fatal Blow 25 % stun 1000 ms, no levels; takes Bash's slot |
| Line looks | thrust streak grows over 100 ms, gone by 250 ms; Sonic Wave crescent travels 150 ms, gone by 250 ms, height 2 × width |
| Multi-hit damage numbers | each later number at the same spot in the same frame starts 10 px higher |

## 19. Knight pool: Bowling Bash, Brandish Spear, Spear Boomerang, Counter Attack, Two-Hand Quicken (slice 19c, 2026-12-02)

Values live in `src/data/skills.ts`, `src/data/passives.ts` and `src/data/skillLooks.ts`. First guesses.

| Bowling Bash (`bowlingBash`, kind `strike` with `launch`, physical / neutral / `melee`) | L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|
| | 25 dmg, 1600 ms, reach 80 px, no splash; target launched 160 px away from the player, every enemy on the path (within target radius + its radius of the path) takes the same damage and is pushed 40 px | +8 dmg | +40 px launch (200) | −20 % cooldown | launches the 2 nearest enemies |

| Brandish Spear (`brandishSpear`, kind `cone`, physical / neutral / `spear`) | L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|
| | 18 dmg, 1800 ms, range 110 px, angle 120° (in `area`), along the last move direction (right at run start), push 40 px away from the player | +20 px range | +6 dmg | −20 % cooldown | +6 dmg, +20 px range |

| Spear Boomerang (`spearBoomerang`, kind `bounce`, physical / neutral / `spear`) | L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|
| | 14 dmg, 2000 ms, range 300 px, speed 500 px/s, 1 spear, hit radius 10 px; hits each enemy once out and once back | +5 dmg | +1 spear (fan 20° apart) | +60 px range | +1 spear, +5 dmg |

| Counter Attack (`counterAttack`, kind `proc`, physical / neutral / `melee`) | L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|
| | when a contact hit is about to land: 8 % chance to block it (no damage, no Endure, the hit window still starts) and strike the enemy for 40; no cooldown | 16 % | 24 % | 32 % | 40 % |

| Item | Value |
|---|---|
| Two-Hand Quicken (Knight passive) | −5 % cooldown of `melee` skills per level, added to the other cooldown cuts (L5: Bash 1000 → 750 ms, Bowling Bash 1600 → 1200 ms) |
| Boss launched or pushed by a launch | ¼ as far; Bowling Bash's path for a boss target is ¼ as long |
| Limits | `MAX_SKILLS_OF_KIND` cone 6, bounce 2, proc 2; 8 pooled spears; 2 launched targets per cast |
| RNG | new stream `procs` (index 3), one draw per contact hit that reaches a proc skill |
| Looks | Bowling Bash: the sideways sword swing at the player and the starburst tinted orange at 1.3× size, a brown dust trail 1.2× the target's diameter wide (alpha 0.7, fading over 250 ms) and an orange motion streak (70 px, 0.9× diameter) behind the launched target while it flies, both drawn with the blunt `launchBand` texture (64 × 8 rounded band, slice 42b2; Bowling Bash is a sword skill, no spear tip); Bash (slice 42b2): an overhead chop, the sword above the target blade down, dropping from 40 px to 8 px above it over 100 ms (`STRIKE_CHOP_*`), no swing at the player, flash and slash on the strike frame as before; Brandish Spear: silver fan (alpha 0.35, drawn per cone angle, any angle up to 360°) fading by 250 ms and a streak sweeping the cone over 120 ms; Spear Boomerang: spinning 50 px silver-steel streak (0xb8c4d0), 720 °/s; Counter Attack: white ring (radius 40 px, stroke 4, drawn above the flash, 0.7× to 1.2× over 150 ms) and a yellow starburst |
| Knight pool | 15 entries (10 skills and passives before, plus these 5): with Bash owned a level-up shows Bash about 25 % of the time (20 % unweighted: 3 cards of 15) |

## 20. Spear and passive evolutions (slice 19d, 2026-12-02)

Values live in `src/data/skills.ts`, `src/data/evolutions.ts`, `src/data/characters.ts` and `src/data/skillLooks.ts`. First guesses. Burst and splash damage are multiples of one hit's final damage (flat adds and bonuses included).

| Evolution | Values |
|---|---|
| Clashing Spiral (Pierce L5 + Spear Mastery L5; strike, `spear`) | 5 hits × 18 dmg, 1000 ms, reach 150 px, toughest target (boss first, else highest current HP, ties nearer); then every other enemy whose edge is within 60 px of the target's cast-time position takes 5/3 of a hit (30 base) and is pushed 30 px away from it (fires even if the target died) |
| Hundred Spears (Spear Boomerang L5 + Spear Mastery L5; strike, `spear`) | 10 stabs × 7 dmg, 1600 ms, reach 200 px, boss or nearest; every other enemy whose edge is within 50 px of the target takes one hit of 5 stabs (35 base), no push; each landed stab rolls `procs` once: 10 % throws one free spear (Spear Boomerang L5 stats with current modifiers, no timed bonus) toward the target's cast-time position, skipped when all 8 spears fly |
| Phantom Thrust (Pierce L5 + Peco Peco Ride L5 since slice 42b, §25; was Spear Stab; line, `spear`) | 30 dmg, 1200 ms, 260 × 40 px, 2 thrusts (slice 42b: 2 lines × 3 thrusts × 14 dmg, 1000 ms); each hit enemy pulled along its thrust to 30 px from the player (knockback status, bosses scaled; never pushed outward) |
| Spear Dynamo (Two-Hand Quicken L5 + Spear Mastery L5; passive) | keeps Two-Hand Quicken L5 (−25 % `melee` cooldowns); +15 % damage and −10 % cooldown on every skill |
| Aura Blade (Sword Mastery L5 + Two-Hand Quicken L5; passive) | keeps Sword Mastery L5 (+40 % `melee` damage); `melee` skills +5 flat damage and +25 % |
| Enchant Blade (Spear Mastery L5 + Sword Mastery L5; passive) | keeps Spear Mastery L5 (+40 % `spear`); `spear` and `melee` skills +4 flat damage and +15 % (no skill has both families) |
| Dragon Training (Peco Peco Ride L5 + Spear Mastery L5; passive) | keeps Peco Peco Ride L5 (+25 % speed, +30 % `spear` range); +20 % move speed, +20 % `spear` range, +15 % `spear` damage |
| Looks | Clashing Spiral: gold (0xffd34d) jab streak spinning 720° over 150 ms, gone by 250 ms, plus the strike flash at the burst radius; Hundred Spears: 3 jab streaks 15° apart, shown 50 ms apart, each 150 ms, plus Pierce's flash; Phantom Thrust: pale-violet (0xc8a8ff) streak growing over 100 ms, then shrinking back toward the player over 150 ms. Pools `drillStreaks` (6), `flurryStreaks` (18) |
| Knight recipes | 9 (Tension Relax, Sonic Wave, then these 7 in knight.md order) |

## 21. Union, Frenzy, Ignition Break, Death Bound (slice 19e, 2026-12-02)

Values live in `src/data/skills.ts`, `src/data/evolutions.ts`, `src/data/characters.ts` and `src/data/skillLooks.ts`. First guesses. Contact cuts multiply (Frenzy × Death Bound × Endure only while Endure is still owned, which it is not once Frenzy exists): 0.5 × 0.5 = 0.25.

| Evolution | Values |
|---|---|
| Frenzy (Provoke L5 + Endure L5, a **union**; buff, no damage type / neutral / no family) | starts on its own cooldown, 15000 ms (first cast as soon as owned, as other skills), active 6000 ms. While active: +0.40 to every other skill's damage bonus sum; +0.30 to the cooldown-reduction sum for cooldowns **started** while active (cap applies; a running cooldown is not shortened); contact damage ×0.5; a pulse at the start, +2 s and +4 s: enemies whose centre is within 150 px get `vulnerable` 0.25 for 3000 ms (Provoke L5 strength). Endure L5's +200 ms hit window stays for the run. |
| Ignition Break (Magnum Break L5 + Counter Attack L5; nova, physical / fire / `melee`) | 36 dmg, 1600 ms, radius 160, inner radius 60 takes ×2 (72), knockback 50, burn 100 % 3000 ms strength 3, keeps Magnum Break's timed bonus (+20 % physical damage for half its cooldown). Block-fired: one extra Ignition Break around the player per successful Counter Attack / Death Bound block, at most one per 500 ms, no in-range check, no cooldown change, no timed bonus, no call-out. |
| Death Bound (Counter Attack L5 + Increase HP Recovery L5; proc, physical / neutral / `melee`) | blocks as Counter Attack L5: 40 % chance, 40 dmg strike on the toucher. Window: every 10000 ms (first as soon as owned), open 3000 ms. While open: contact damage ×0.5; each contact hit that lands (not blocked, not inside the hit window, not lethal) deals 5 × the hit's **raw** contact damage (before the player's cuts; no skill modifiers) to every enemy whose centre is within 100 px of the player, physical, no push, one number each. Bosses take it (their damage cuts apply as for any hit). |
| Looks | Frenzy: red aura pulsing on the player (as Endure's, colour 0xff3b3b) with Endure's shield icon washed in red, and Provoke's filled red ring on each pulse (grows over 250 ms), call-out "Frenzy!!"; Ignition Break: Magnum Break's flame burst at radius 160 with a white inner ring at 60/160 of the radius, call-out "Ignition Break!!"; Death Bound: dark-violet (0x7a3dd1) ring at the reflect radius on the player while the window is open (alpha 0.5), and a violet ring burst (300 ms) on each reflect. Pools `buffPulseRings` (6) and `reflectLooks` (4), registered after the evolution pools and before the cast looks |
| Union | the evolution takes the base's slot, the partner leaves the loadout (one skill fewer, one more free slot of its kind), both read level 0 and are never offered again |
| Knight recipes | 12 (the 9 above, then Ignition Break, Frenzy, Death Bound in knight.md order) |
| Side effect (accepted) | while Frenzy's cooldown cut is on, `OrbitBlades`' re-hit interval and Ignition Break's timed-bonus length shrink with the cooldown (no Knight orbit skill; the +20 % lasts 30 % shorter when cast in Frenzy) |

## 22. Dragon Breath, Wind Cutter, Storm Blast, "every entry can evolve" (slice 19f, 2026-12-02)

Values live in `src/data/skills.ts`, `src/data/evolutions.ts`, `src/data/characters.ts` and `src/data/skillLooks.ts`. First guesses. All three keep their base's tags (neutral element); Dragon Breath's fire is its burn and its colour.

| Evolution | Values |
|---|---|
| Dragon Breath (Brandish Spear L5 + Peco Peco Ride L5; cone, physical / neutral / `spear`) | 70 dmg, 4000 ms, range 180 px, angle 60 deg, no push; burn 100 % 3000 ms strength 4. Aim: of the enemies whose centre is within range, the one whose direction gives the cone with the most enemies (ties: the nearer candidate, then the lower pool index); casts only when an enemy is within range. Spear modifiers apply (Peco Peco Ride stays owned, so +30 % range at Lv 5; Dragon Training +20 %) |
| Wind Cutter (Bowling Bash L5 + Two-Hand Quicken L5; nova, physical / neutral / `melee`) | 28 dmg x 2 hits, 1400 ms, radius 120 px (centre distance), knockback 80 px. Both hits land on the cast frame, each its own hit; an enemy killed by the first takes no second. Melee modifiers apply per hit |
| Storm Blast (Bowling Bash L5 + Sword Mastery L5; strike with launch, physical / neutral / `melee`) | 40 dmg, 1600 ms, reach 100 px, the 3 nearest launched 200 px, path enemies hit and pushed 40 px. Landing blast per launched target when its push ends: every other enemy whose centre is within 80 px takes 0.6 x the cast's hit damage (24 at base) and is pushed 40 px away. A target killed by the cast blasts at once where it stood; one that dies or is released in flight blasts at its last position. Boss launched 1/4 as far, still blasts |
| Limits | `MAX_LAUNCH_TARGETS` 3 (was 2), `MAX_PENDING_LANDINGS` 9 (3 targets x up to 3 casts in flight) |
| Skipped evolution card | the next level-up shows the next ready recipe after the skipped one in data order (wrapping); no RNG |
| Looks | Dragon Breath: orange-red (0xff4d1a) 60 deg fan with a bright core streak (0xffe8a0) on its centre line, fading by 400 ms, call-out "Dragon Breath!!"; Wind Cutter: pale-mint (0xbff5d0) ring with two crescent arcs turning one full turn over 250 ms, call-out "Wind Cutter!!"; Storm Blast: Bowling Bash's swing tinted pale mint (0xbff5d0) and a mint ring burst (80 px, 250 ms) at each landing, call-out "Storm Blast!!". Pool `landingBursts` (9), registered after the evolution pools and before the cast looks |
| Knight recipes | 15 (the 12 above, then Dragon Breath, Wind Cutter, Storm Blast in knight.md order); every Knight pool entry is the base of a recipe or half of a union (checked by data validation for `COMPLETE_EVOLUTION_CLASSES`) |

## 23. Reroll and banish (slice 19g, 2026-12-02)

| Item | Value |
|---|---|
| Rerolls per run (`LEVEL_UP_CONTROLS.rerolls`) | 3 (redraw the 3 normal cards; the evolution card stays) |
| Banishes per run (`LEVEL_UP_CONTROLS.banishes`) | 2 (one card's entry leaves the run; only that card is redrawn) |
| Refills | none yet (chests, phase 39) |

## 24. Knight rework: DEF, Bash reach, Provoke taunt, Brandish aim (slice 42, 2026-12-03)

Values live in `src/data/player.ts` (`contactDamageTaken`) and `src/data/skills.ts` (`PROVOKE_TAUNT`, Bash, Brandish Spear).

| Item | Value |
|---|---|
| Knight DEF (`KNIGHT.contactDamageTaken`) | 0.75: every contact hit ×0.75, multiplied with Endure, Frenzy and Death Bound cuts (walker 8 → 6, with Endure 3); Wizard 1. Death Bound reflects the raw hit |
| Bash reach | 110 px (was 70); splash and levels unchanged |
| Provoke and Frenzy taunt (`PROVOKE_TAUNT`) | each pulse pulls every enemy in its radius 60 px toward the player, never closer than max(40, player radius + enemy radius) centre to centre (pull = max(0, min(60, distance − stop)); walker and brute stop at 40, the boss at 54); boss ¼ (knockback status); runs after the mark; an enemy already being pushed (Magnum Break, Brandish Spear…) is not pulled |
| Brandish Spear | aims at the densest group within range + enemy radius (`coneAim: 'densest'`); with no enemy in reach it stays ready |

## 25. Pierce line, Spear Stab removed, Phantom Thrust re-based (slice 42b, 2026-12-03)

Values live in `src/data/skills.ts`, `src/data/characters.ts`, `src/data/evolutions.ts`.

| Item | Value |
|---|---|
| Line model | `lineTargets` = lines per cast (line k at the k-th nearest enemy, cast-time directions), `count` = thrusts per line, `LINE_THRUST_GAP_MS` 60 apart (first on the cast frame); caps `MAX_LINE_TARGETS` 2, `MAX_LINE_THRUSTS` 4; no recast while thrusts are pending; pending thrusts dropped at run end and when a line skill is added or removed |
| Pierce (`pierce`, kind `line`, physical / neutral / `spear`) | L1: 7 dmg per thrust, 1200 ms, 160 × 30 px, 3 thrusts, 1 line, no push. L2 +3 dmg · L3 +40 px · L4 −20 % cooldown · L5 +1 thrust (4 × 10, 200 px, 960 ms) |
| Phantom Thrust | Pierce L5 + Peco Peco Ride L5; 14 dmg, 1000 ms, 260 × 40 px, 2 lines × 3 thrusts; each hit pulls to 30 px along its line, except a later thrust of the same cast skips an enemy still being pushed |
| Sonic Wave | 1 line, 1 thrust (unchanged) |
| Plain spear streak | grows over 40 ms, gone by 90 ms (was 100 / 250), so each thrust reads as its own jab |
| Knight pool / recipes | 14 entries / 15 recipes |

## 26. Passive evolution looks, damage table, Knight balance check (slice 42d, 2026-12-03)

Values live in `src/data/skills.ts` (`PASSIVE_LOOKS`), `src/data/ui.ts` (`END_SCREEN_DAMAGE`), `src/skills/rules/passiveLooks.ts` (the two tints).

| Item | Value |
|---|---|
| Aura Blade tint | `0x9fd8ff` on sword / chop swords and their slash streaks |
| Enchant Blade tint | `0xb48cff` on spear jabs, Pierce thrusts, Brandish's sweep streak, boomerang spears |
| Spear Dynamo ring | `0xff5a4a`, alpha 0.35, 56 px, scale 0.9–1.0 over 1200 ms |
| Dragon Training mount | `0x3f6e4a` oval, 44 × 18 px, under the player's feet |
| Tension Relax glow | `0x7dff9a`, additive, alpha 0.2–0.4 over 800 ms, while the rest regen is on |
| Damage table | 8 rows + `Other`; shares rounded, so they may sum to 100 ± (rows − 1) % |
| Knight balance (bot, smart picks, `dist/`) | roam seed 1: 811 kills, level 11, alive at 5:00; roam 2: 531 kills, level 10, alive. circle 1: died 2:32, level 9; circle 2: died 3:14, level 10. Baseline 2026-12-03: roam 15–32 kills, level 3–4; circle died 2:33. Targets: roam > 32 met; circle past 2:33 met on seed 2, missed by 1 s on seed 1 (owner: accepted, revisit in phase 45) |

## 27. Stats (phase 43)

Values live in `src/data/stats.ts` and `CharacterDef.baseStats` (`src/data/characters.ts`). A stat's effects count `value - 1` points.

| Item | Value |
|---|---|
| Stats | STR AGI VIT INT DEX LUK, integers 1..99 |
| Points | +1 per level gained, banked at the gain; spent only on the level-up overlay |
| Raise cost | 1 point below 10, 2 from 10 to 19, 3 from 20; none at 99 |
| Knight base stats | STR 5, AGI 2, VIT 5, INT 1, DEX 2, LUK 1 (Wizard: none, no effects) |
| STR (all classes) | +1.5 % damage per point, every skill |
| AGI | +1.5 % move speed per point |
| VIT | +6 max HP and +0.1 HP/s per point |
| INT | +2 % gem XP per point (integer maths, the fraction carries) |
| DEX | -1.5 % cooldown per point (75 % cap kept) |
| LUK | +5 % gem pickup radius per point |
| Knight STR | +3 % damage per point for physical skills, on top of the 1.5 % |
| Knight VIT | -0.3 contact damage per point, flat, after the multipliers; floor 1, never raises a hit |
| Starting Knight | +18 % physical damage, x1.015 speed (152), 164 max HP, +0.4 HP/s, -1.5 % cooldowns, -1.2 contact damage |
| STR knockback (all) | +2 % per point on every skill push distance (pulls unchanged); launch paths scale the same; boss scale after |
| INT durations (all) | +2 % per point on on-hit status durations and `buff` active times (Endure, Frenzy); boss scale after |
| LUK crit (all) | +1 % per point; crit x1.5 (last multiplier), rolled per skill hit on stream `crits` (none at 0 %); ticks and reflects never crit; Counter Attack's answer is a sure crit |
| Crit look | number in a 1.3x larger crisp font, 28 px yellow-orange starburst behind it (temporary) |
| Knight STR melee area | +2 % per point on `range` and `area` of `melee` skills (additive with other bonuses) |
| Knight INT | Enchant Blade flat add 4 + 0.4 per INT point |
| Every-10 step | per full 10 of the value: STR +4 % damage, AGI +4 % speed, VIT +20 max HP, INT +4 % XP, DEX -4 % cooldown (cap kept), LUK +2 % crit |
| Starting Knight (43b) | also +8 % knockback and +8 % melee range/area; no crit, no step |
| Overlay row | `Points: N` at y 432, six 100 x 44 px buttons (12 px gap) centred at y 485; keys 5 6 7 8 9 0 |

## 28. Stages (slice 15, 2026-12-04)

| Number | Value |
|---|---|
| Stages (slice 15, 17) | 1 Prontera Culvert (Tarou / Thief Bug / Thief Bug Male = walker / swarmer / brute numbers), 2 Payon Forest (slice 17: Spore / Wolf / Bigfoot, §2; forest ground, `forest` music, stage 1 waves and events, gem XP ×3, placeholder MVP boss until phase 18) |
| Stage boss | MVP boss (800 HP) at stage time 4:00, until phase 16 |
| Enrage | stage time 5:00 with the boss alive: boss speed and contact damage ×1.3, spawns/s ×1.5 (max alive unchanged); no time loss |
| Transition | boss kill → enemies and gems released (gem XP credited through the gem path, INT applies), "Stage clear" 2000 ms, then the next stage loads (stage time 0) with its name banner for 1500 ms while spawning runs |
| Win | the last stage's boss kill |

## 29. XP curve balance (slice 15b, 2026-12-04)

| Item | Value |
|---|---|
| Knight balance (bot, smart picks, `--stats str,vit,str,dex`, `dist/`) | level 8 reached at circle 1 3:24, circle 2 3:24, roam 1 3:50, roam 2 never (level 7 at 5:00): median 3:37 (target 3:00–5:00 met). Level 2 at 0:15 / 0:13 / 0:38 / 0:34 (roam bots kill nothing early; same as before). Circle 1 died 3:24 at level 8, circle 2 died 4:00 at level 9 (before: both alive at 5:00, levels 14 / 12); roam 1 level 9, 847 kills; roam 2 level 7, 648 kills, both alive. Reported to the owner (phase 45). |
| Wizard roam 1 | stage 1 boss killed, stage 2 by 5:00, level 8, 455 kills (before: level 14, 829 kills) |
| Slice 09 scripted run (2:30) | level 6, gaps 15.8 / 14.9 / 32.9 / 32.2 / 44.9 / 9.5 s (limit 45 s) |

## 30. Player statuses and Fire Wall (slice 16b, 2026-12-10)

Values live in `src/data/playerStatuses.ts` and `src/data/bosses.ts` (`fireWall`). First guesses; times are run-clock ms. Only bosses apply them (regular enemies stay simple).

| Status | Effect | Hook default | Strength range |
|---|---|---|---|
| slow | move speed × (1 − s) | 2000 ms, 0.4 | (0, 0.9] |
| stun | can't move, skills keep firing; capped at 500 ms; ignored while stunned and for 1 500 ms after it ends | 500 ms | – |
| burn | s damage every 500 ms, first tick 500 ms after applying, straight to HP (no DEF / VIT / buff cut, no hit gate, shake or sound) | 3000 ms, 4 | (0, 1000] |
| curse | damage dealt to enemies × (1 − s) | 4000 ms, 0.3 | (0, 0.9] |

Reapply (slow, burn, curse): later end, larger strength, burn keeps its tick schedule. Icons: 10 px, 14 px apart, bottom edge 6 px above the sprite, order slow, stun, burn, curse; burn tints the player fire `main`.

**Fire Wall** (GTB phase 2, priority after Golden Shell): telegraph 900 ms (red line = the wall), act 0 ms, recover 300 ms, cooldown 10 000 ms (7 000 in phase 2), wall 200 × 24 px centred 120 px ahead of the player's last move direction (boss → player if it never moved), lasts 3 000 ms; each frame the player's body touches it: burn 3 000 ms, 4 per tick. Pool 2 walls, 6 pillar images.

## 31. Break bar and Punish (slice 16c, 2026-12-10)

Values live in `src/data/breakBar.ts` (rules: `enemies/rules/breakBar.ts`). First guesses (owner approved). Every stage boss has a bar; regular enemies and the elite do not.

| Value | Number |
|---|---|
| First bar size | 100 |
| Size after each break | × 1.5 (100, 150, 225, …) |
| Drain | 4 per second, from 2 000 ms after the last fill; floor 0 |
| Break | 3 000 ms: held (pushes still move it), no contact, no new skill, a skill in telegraph / act cancelled at the break (cooldown kept) |
| Damage taken while broken | × 1.3 (hits and ticks; after curse, vulnerable and the shell, before the crit) |
| Punish | × 2 on top (2.6 in all), hits keyed by a Punish skill only; ticks never |

- Fill: each status application on the boss adds the status's `breakPower` (§12), counted before the boss's resistance, so immune statuses fill too. Fills while broken are ignored.
- Punish skills (`PUNISH_SKILL_IDS`, derived): skills that hit (buffs excluded) and whose definition can apply no status at any level (no `statusOnHit`, `knockbackPx` 0, no launch, no finisher push, no `pullToPx`, no taunt, no buff pulse). Knight: Pierce, Spear Boomerang, Counter Attack, Hundred Spears, Death Bound; Wizard: Fire Bolt, Sight.
- HUD: XP bar 160 × 8 at top 48 under the HP text, "Lv N" right of it; boss bar at the top centre while a stage boss is alive: HP bar 300 × 12 (top 10, red), break bar 300 × 5 (top 24, yellow; white and draining over the 3 s while broken), name under them (`BOSS_NAMES`). "Break!" text above the boss for 1 000 ms and stun stars while broken.

## 32. MVP reward and cards (slice 16d, 2026-12-11)

Values live in `src/data/cards.ts` (rules: `progression/rules/cards.ts`, `cardOffer.ts`). First guesses (owner approved).

| Card | Effect (added to the passive bonuses) |
|---|---|
| Golden Thief Bug Card (stage 1 MVP card) | Magic damage taken × 0.5 (today: burn ticks 4 → 2) |
| Thief Bug Card | +10 % move speed (of base speed) |
| Tarou Card | −8 % cooldowns (all skills, inside the cooldown cap) |
| Thief Bug Male Card | +10 % damage (all skills) |

- MVP chest: opens when the 2 000 ms "MVP!" clear phase ends, on every stage but the last; applies up to 2 ready evolutions in data order, then offers 3 cards: the stage's `mvpCard` first, 2 drawn uniformly from the unowned rest on stream `cards` (index 9). An owned card is never offered; an empty offer resolves the pick at once.

## Resolved questions

1. Boss is a plain chaser in the MVP (no special attacks); revisit in 5b.
2. When fewer than 3 upgrades remain, empty choices are filled with Heal +30 HP.
