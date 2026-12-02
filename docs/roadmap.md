# Roadmap

The only list of phases and their progress. Architecture and quality rules are in `docs/dev-plan.md`. Each item is one or more slices (`/slice`, except 0a and D) and must meet the Definition of Done (dev-plan §4.3). Check an item when its slice is committed. `[~]` = started but unfinished; the linked spec's `## Report` says where to resume.

## Phases

- [x] **0a. Tooling** *(main session, plan mode, not `/slice`)*: Vite + TS strict, Phaser 3.90.0 pinned, ESLint (`logic/` import ban, banned RNG APIs) + Prettier, Vitest and Playwright configs (`tests/e2e`, `tests/soak` as separate projects), scripts (`verify:fast`, `verify`, `test:soak`), `check-assets.mjs`, `ASSETS.md`, `simple-git-hooks` pre-commit, `.gitignore`. Record the Node and Vite versions in decisions.md.
  Done when: `npm run verify` is green with one trivial unit test and one e2e test that boots the page with no console errors; the pre-commit hook runs `verify:fast`.
- [x] **0b. Test harness** ([spec](slices/01-test-harness.md)): debug overlay (FPS, entity counts, pool sizes), `window.__test` per dev-plan §3.1 (URL seed, `ready`, deterministic `step()`, `setMove`, `state()`), run clock in `logic/`, phaser-patterns skill "Test hooks" section filled in, CLAUDE.md commands updated.
  Done when: e2e boots `?test=1&seed=1`, waits for `ready`, `step(1000)` gives `state().frames === 60` and `elapsedMs === 1000`; two runs with the same seed give identical `state()` after `step(5000)`; a blur/visibility event does not advance `frames`; without `?test=1` the production build has no `window.__test`; `step(60000)` cost on an empty scene measured and logged in `docs/perf.md`.
- [x] **1. Player + deploy** ([spec](slices/02-player-deploy.md)): movement with WASD/arrows (normalized diagonals), camera follow, tiling background, HP model, placeholder art, `Scale.FIT`. GitHub Actions workflow running `verify`, `vite base` set, deploy to GitHub Pages.
  Done when: unit test for movement vector math; e2e `setMove(1, 0)` for `step(1000)` moves x by `speed ± 1px`; the Pages URL loads with no console errors.
- [x] **D. Design numbers** ([doc](design-numbers.md), doc only, owner approves): `docs/design-numbers.md` with player speed and HP, base stats of the 3 enemies and the boss, XP curve formula, wave density targets per minute, recycle radius R, entity caps.
  Done when: owner approves the doc. Later specs take their numbers from it.
- [x] **2. Enemies + game over** ([spec](slices/03-enemies-game-over.md)): pooled enemies (`enableBody`/`disableBody`), spawn ring outside the camera, chase, recycling beyond radius R, separation strategy decided by benchmark, contact damage with invulnerability frames, player death → GameOver screen (time survived, kills, level) → restart. Benchmark mode `?test=1&bench=1` and `npm run bench`.
  Done when: e2e idle player with spawned enemies dies and GameOver shows; e2e restart twice returns enemy count and active pool sizes to baseline with no console errors; enemies beyond R are recycled; `bench` p95 ≤ 12 ms logged in `docs/perf.md`.
- [x] **3. Weapons** ([spec](slices/04-weapons.md)): WeaponSystem reading `data/weapons.ts`, auto-targeted projectile (pooled), enemy HP and death, kill counter.
  Done when: unit tests for cooldown and damage math; e2e with `setInvincible(true)`, 10 enemies spawned at fixed positions within weapon range, `step(10000)`, all dead and `kills === 10`.
- [x] **4. Progression + pause** ([spec](slices/05-progression-pause.md)): XP gems (pooled), magnet, XP curve, one pause mechanism (dev-plan §3 rule 9) used by the level-up overlay, Esc pause and tab-blur pause, 3 seeded unique choices, upgrades applied. Bolt `count > 1` targeting and pierce > 1 with one hit per enemy per bolt (code review, slice 04: today a pierce-2 bolt would hit the same enemy on consecutive overlap frames).
  Done when: unit tests for XP curve and `pickUpgrades` (no dupes, max level, deterministic); e2e `grantXp` opens the overlay and `elapsedMs` stops advancing, `pickUpgrade(0)` changes the stat and the game resumes; e2e Esc pauses and resumes.
- [x] **5. Content, win/lose, menu** (slices [06](slices/06-waves-boss-win-lose.md), [07](slices/07-orbit-pulse-passives.md), [08](slices/08-menu-hud-soak-bench.md)): 3 weapons, 3 enemies, 4 passives, `waves.ts` schedule, boss at 4:00, win screen on boss kill, loss when the timer reaches 5:00, minimal menu (Start button, unlocks audio), HUD complete. Soak spec in `tests/soak`.
  Done when: unit tests for `waveAt(t)`, win/lose rules and data validation; e2e killing the boss wins; e2e reaching 5:00 with the boss alive loses; `test:soak` green (5:00 with invincibility, no errors, entity caps, boss spawns); `bench` re-run and logged.
- [x] **5b. Balance pass** ([spec](slices/09-balance-pass.md)): tune `data/` and `design-numbers.md` against real play.
  Done when (manual / QA): owner plays 3 runs with at least 1 win and at least 1 death, no gap between level-ups longer than 45 s. Seeded e2e: a scripted run with a fixed `setMove` pattern reaches the level range set in the spec by 2:30.
- [x] **6. Art, audio, game feel** (slices [10](slices/10-game-feel.md) game feel, [11](slices/11-art.md) art, [12](slices/12-audio.md) audio + phase close): Kenney/AI art, SFX, music, hit flash, screen shake, damage numbers (pooled).
  Done when: `check:assets` green; QA playtest has no major issues; `test:soak` green; `bench` re-run and p95 ≤ 12 ms.
- [x] **6b. Readability refactor** ([plan](refactor-plan.md), main session in plan mode, not `/slice`): feature-first folders, named keys, split GameScene / WeaponSystem / testHooks / BootScene, conventions in [code-rules.md](code-rules.md). Behaviour unchanged.
  Done when: `verify`, `test:soak` green with no test assertion changed (except as the owner approves); `bench` p95 no worse than the R1 baseline; QA smoke run clean; docs updated.
- [x] **7. Ship** ([spec](slices/13-ship.md)): README updated, final QA pass on the deployed build, fix-up of anything open.
  Done when: on the public URL, a full run plays from menu to win or loss to restart with no console errors; `verify` and `test:soak` green.

### RO migration (post-MVP)

Turns the game into a Ragnarok Online-inspired survivors game: 5 classes picked on the menu (Knight, Crusader, Wizard, Assassin, Hunter) whose skills evolve into transcendent and 3rd-class skills, 4 stages each with a location-matched boss. The what and why: [ro-migration.md](ro-migration.md). Classes and skills: [classes/](classes/README.md). Bosses: [bosses.md](bosses.md). **Every class and every boss is its own phase** (one `/slice` each), so each slice has one focus. **Order (owner, 2026-12-01): all classes first, then the world (stages and bosses), then the finish.** Phase numbers are IDs, not the order: docs and decisions refer to them, so they were kept when the list was reordered.

**Class phase, Done when** (applies to phases 11, 19, 20, 21, 23, 25, plus the extras listed per phase): data validation for the class's skills and evolution recipes (every pool entry is the base of a recipe or half of a union; no pair used twice); unit tests for every new skill kind and every passive's tag modifiers; e2e picking the class gives its starting skill at level 1 and seeded level-ups offer only its pool (no shared passives once its RO kit is built, owner 2026-12-01); a seeded e2e per skill shows it hitting (`state()`); a seeded e2e per evolution shows it offered and replacing its base; `bench` p95 ≤ 12 ms with the heavy build; owner playtest (manual / QA).

**Boss phase, Done when** (applies to 16, 18, 28, 30): unit tests for the state machine (skill choice, cooldowns, HP phase switch, enrage at stage time 5:00); e2e per damaging skill: its telegraph is in `state()` at least the spec's minimum before damage lands; killing the boss clears the stage (`state().stage` advances); per-stage soak green; owner playtest (manual / QA).

#### Foundations

- [x] **8. RO design** (doc only, owner approves): [classes/](classes/README.md) and [ro-migration.md](ro-migration.md). [bosses.md](bosses.md) and the per-class phases were added afterwards; bosses.md is approved with phase 16's spec at the latest.
  Done when: owner approves both; the open questions are answered and logged in decisions.md.
- [x] **9. Skills foundation** ([plan](skills-plan.md), main session in plan mode, like 6b): `weapons/` → `skills/`, `SkillDef` with kind + tags (damage type, element, family), one behaviour module per kind, the tag-based `skillStats` modifier pipeline, separate seeded RNG streams, and room in `SkillDef` for `requires` (prerequisites gate the offer) and `evolution` (partner + evolved skill), validated but not used yet ([genre-research.md](genre-research.md) P2, P6). Bolt/Orbit/Pulse are re-expressed as Fire Bolt/Sight/Magnum Break data. Behaviour unchanged.
  Done when: unit tests for `skillStats` (tag filtering, stacking order) and skill data validation; `verify` and `test:soak` green with no assertion changed except owner-approved renames; `bench` no worse than before.
- [x] **10. Enemy statuses** ([slice 14: engine](slices/14-enemy-statuses.md), [slice 15: looks, palette, RO damage numbers](slices/15-status-looks.md); "Miss" moved to phase 14): RO looks per status (frozen ice block, stun stars, sleep Zzz, poison/stone tints), the element palette in `data/`, RO-style damage numbers (hop arc, "Miss"), all from [skill-look.md](skill-look.md); knockback, slow, root, freeze, stun, poison/burn, blind, vulnerable, weakened; boss resistance; each status has a `breakPower` for the boss break bar (built in phase 16); `__test.applyStatus`.
  Done when: unit tests per status (duration, stacking, boss resistance, freeze breaks after 3 hits); e2e a frozen enemy doesn't move or deal contact damage for its duration; `bench` re-run with statuses on 150 enemies.

#### Classes (one phase each, owner order 2026-12-01: Knight, Crusader, Wizard, Assassin, Hunter)

The class model changed on 2026-12-01 (owner): no job changes; the menu picks a 2nd class whose pool holds its 1st- and 2nd-class skills, and transcendent / 3rd-class skills come only as evolutions ([classes/README.md](classes/README.md) §1, §10). Old phases 12–14 (Mage, Archer, Thief) were merged into 21, 23 and 25; 22 (Sage), 24 (Bard), 26 (Rogue) are parked (Post-MVP); 31–38 (3rd classes) were dropped, their skills are evolutions inside each class phase. IDs were kept.

- [x] **11. Swordman + character select** (slices [16: character select, Swordman, Bash](slices/16-character-select-bash.md), [17: Swordman kit](slices/17-swordman-kit.md), [17b: temporary skill visuals](slices/17b-skill-visuals.md), [18: cast circle, call-out, heavy bench, phase close](slices/18-cast-circle-bench-close.md)): Magnum Break as in RO (flame burst, knockback ~40 px, short fire bonus) and the casting circle + skill name call-out ([skill-look.md](skill-look.md) §3, §7); start-menu class pick (only built classes selectable), kinds `strike` and `buff`, class passives, heavy-build bench scenario. The Swordman kit becomes the Swordman part of the Knight and Crusader pools ([knight.md](classes/knight.md)).
- [ ] **19. Knight + evolution engine** (vertical slice; several slices): the menu's Swordman becomes the Knight; Knight pool skills (Bowling Bash, Pierce, Spear Stab, Brandish Spear, Spear Boomerang, Spear Mastery, Two-Hand Quicken, Peco Peco Ride, Counter Attack); kinds `cone`, `line`, `bounce`, `proc` (when hit); **evolution engine** (`progression/rules/evolutions.ts`: recipes with both entries at Lv 5, skill or passive bases and partners, union, the highlighted 4th level-up card, an evolved entry still counting as its original partner); the Knight's 15 evolutions; reroll and banish; a **dev-only start-level option** for manual testing (debug overlay or URL param, never in production; a 5-minute run reaches only ~level 12 until the world phases make runs longer). Extra: unit tests for recipe readiness, both offer paths and union slot freeing; e2e per evolution (`setSkills` both at Lv 5 → the 4th card appears → picking it replaces the base). [knight.md](classes/knight.md) Progress: slice 19 done ([19-knight-evolution-engine.md](slices/19-knight-evolution-engine.md): Knight rename, recipe data + validation, ready rule, 4th card, Tension Relax, `?level=N`); split 19b–19e in that spec (reroll and banish go into 19e). Slice 19b done ([19b-spear-skills-sonic-wave.md](slices/19b-spear-skills-sonic-wave.md): kind `line`, Spear Stab, Pierce by enemy size, Spear Mastery, Peco Peco Ride, Sonic Wave as the first skill evolution). Slice 19c done ([19c-knight-pool-cone-bounce-proc.md](slices/19c-knight-pool-cone-bounce-proc.md): kinds `cone`, `bounce`, `proc`; Bowling Bash with pass-through launch, Brandish Spear, Spear Boomerang, Counter Attack, Two-Hand Quicken; the Knight pool is complete at 15 entries). Slice 19d done ([19d-spear-passive-evolutions.md](slices/19d-spear-passive-evolutions.md): Clashing Spiral, Hundred Spears, Phantom Thrust; passive evolutions with stat effects that keep their base's Lv 5 effect: Spear Dynamo, Aura Blade, Enchant Blade, Dragon Training; 9 Knight recipes).
- [ ] **20. Crusader**: Holy Cross start, cross-shaped Grand Cross, Heal, block and reflect passives, 15 evolutions. [crusader.md](classes/crusader.md)
- [ ] **21. Wizard** (was 12 Mage + 21 Wizard): Fire Bolt becomes an RO sky-drop (bolts fall onto the target one after another; no pierce; new kind shared by Cold/Lightning Bolt), Sight becomes fire orbs ([skill-look.md](skill-look.md) §3); the MVP Wizard becomes this Wizard; kinds `line` (Frost Diver), `wall` (Fire Wall), `zone` (Storm Gust, Quagmire), `barrage` (Meteor Storm), `chain` (Chain Lightning). [wizard.md](classes/wizard.md)
- [ ] **25. Assassin** (was 14 Thief + 25 Assassin): kind `proc` (Double Attack, Steal, Poison React), Hiding (triggers when hit; skills pause while hidden), dodge with RO "Miss" numbers (moved from phase 10: the first miss source), poison zones. Extra: e2e Hiding stops contact damage for its duration. [assassin.md](classes/assassin.md)
- [ ] **23. Hunter** (was 13 Archer + 23 Hunter): kinds `barrage` (Arrow Shower), `trap` and `companion` (falcon, warg). [hunter.md](classes/hunter.md)

#### World I

- [ ] **15. Stage engine + Prontera Culvert**: `data/stages.ts`, stage transition (clear, banner, new ground, music key, roster), Prontera Culvert roster, stage time and enrage rule, XP curve and gem values redone so level 10 lands at ~5:00 (the MVP boss stands in until phase 16); one elite per stage dropping a chest (free upgrade + pickup), pickups (Red Potion, Yggdrasil Berry, Awakening Potion), fused spawns at the max-alive cap.
  Done when: unit tests for `stageAt`, the transition sequence and the XP curve; e2e killing the stage boss loads stage 2 with a new roster; balance bot reaches level 8 by the stage 1 boss ± 1 min.
- [ ] **16. Golden Thief Bug** (builds the boss engine): state machine, boss skill data, pooled telegraphs, boss kinds `charge` and `summon`, player statuses (slow, stun, burn, curse), break bar, MVP reward ("MVP!" banner, chest, card pick 1 of 3, `data/cards.ts`). [bosses.md §3](bosses.md)
- [ ] **17. Payon Forest**: stage 2 roster, ground, music key.
  Done when: data validation; e2e `setStage(2)` spawns only Payon Forest enemies; balance bot reaches level 10 by ~5:00 ± 1 min.
- [ ] **18. Eddga**: leap, Magnum Break, Stun Attack, summons, Fire Pillar. [bosses.md §4](bosses.md)

#### World II

- [ ] **27. Sograt Desert**: stage 3 roster, ground, music key.
  Done when: data validation; e2e `setStage(3)` spawns only Sograt Desert enemies; balance bot reaches level 25 by ~11:30 ± 1:30.
- [ ] **28. Phreeoni**: boss kind `burrow`, Earthquake, Earth Spike, Quagmire, summons. [bosses.md §5](bosses.md)
- [ ] **29. Glast Heim**: stage 4 roster (undead), ground, music key.
  Done when: data validation; e2e `setStage(4)` spawns only Glast Heim enemies.
- [ ] **30. Dark Lord** (final boss): boss kind `teleport`, Meteor Storm, Dark Breath, Hell's Judgement; killing it wins the run. Extra: e2e `setStage(4)` and a kill wins; full 20-minute soak green in CI. [bosses.md §6](bosses.md)

#### Finish

- [ ] **39. Stats, slot caps, balance**: crit numbers with the RO burst ([skill-look.md](skill-look.md)); STR/AGI/VIT/INT/DEX/LUK replace Swiftness/Might/Haste/Magnet, crit, slot caps (6 active + 6 passive, starting skill free), balance pass for all 5 classes and 4 bosses.
  Done when: unit tests for stat effects and slot caps; balance bot runs every class to the final boss; owner plays one run per class with at least one win and one death overall (manual / QA); `test:soak` and `bench` green.
- [ ] **40. Art and audio**: owner-picked RO effect art may replace the generated effects (STR/SPR extraction, [skill-look.md](skill-look.md) §5); class sprites, skill effects, 4 location tilesets, enemy and boss sprites, music per stage, from owner-chosen sources: RO assets allowed (non-commercial fan use, ro-migration.md §1), or CC0 / AI-generated; every file in `ASSETS.md`.
  Done when: `check:assets` green; QA playtest has no major issues; `bench` re-run.
- [ ] **41. Ship v1**: README, final QA on the deployed build.
  Done when: on the public URL, a full run for each class plays from menu to win or loss with no console errors; `verify` and `test:soak` green.

## Next

Phase 19 slice 19e (`/slice`): Frenzy (first union: frees a slot), Ignition Break, Dragon Breath, Wind Cutter, Storm Blast, Death Bound; reroll and banish; "every entry can evolve" validation for the Knight; bench, soak, phase close; split in [slices/19-knight-evolution-engine.md](slices/19-knight-evolution-engine.md). Slice 19d added Clashing Spiral, Hundred Spears and Phantom Thrust (strike target rules, finisher burst, free throws, line pull) and four passive evolutions with stat effects. Slice 19c completed the Knight pool (kinds `cone`, `bounce`, `proc`: Brandish Spear, Spear Boomerang, Counter Attack; Bowling Bash, Two-Hand Quicken). Slice 19b added kind `line` (Spear Stab), Pierce, Spear Mastery, Peco Peco Ride and Sonic Wave, the first skill evolution (takes Bash's slot). Slice 19 built the evolution engine (passive evolutions only so far: Tension Relax), renamed the Swordman to the Knight (`class=knight`) and added the dev-only `?level=N`. Phase 11 closed with slice 18 (casting circle for magic skills, skill name call-out for Magnum Break / Provoke / Endure, Swordman heavy-build bench, `npm run balance -- … --class <id>`, soak green); owner playtest of the Swordman still open. The class design changed on 2026-12-01 (evolutions instead of job changes, 5 classes; [classes/README.md](classes/README.md), approved). After phase 11 the order is classes first: phases 19, 20, 21, 25, 23, then the world (15–18, 27–30), then 39–41. Slice 17 finished the Swordman kit (Magnum Break as in RO, Provoke, Endure / kind `buff`, Sword Mastery, Increase HP Recovery; Magnum Break left the Wizard); slice 16 added character select, the Swordman, kind `strike` with Bash and per-class pools. Phase 10 (statuses) and phase 9 (skills foundation) are done; `requires` and `evolution` are in `SkillDef` but unused. The MVP shipped in phase 7 (slice 13) and stays the baseline on the Pages URL. Owner, one setting: Settings → Pages → Source = "GitHub Actions". Today Pages also publishes the raw `main` branch, so for about a minute after each push the live page loads `/src/main.ts` and shows nothing, until the CI deploy overwrites it (seen on the slice 13 push). The owner may tune volumes in `data/audio.ts` by ear (slice 12).

## Post-MVP

More characters (now the RO migration, phases 8–41), Sage, Bard/Dancer and Rogue in the evolution model (old phases 22, 24, 26), Acolyte and Merchant families, meta upgrades with `localStorage`, more maps, gamepad, touch controls, volume settings, stripping `__test` hooks from the production build.

## Ideas

Out-of-scope ideas noted during slices. Not implemented unless the user asks.
- GameOver overlay: hide or dim the frozen player sprite, which sits behind the "Time" line (QA, slice 03).
- Debug overlay text doesn't refresh while `?test=1` sleeps the loop between `step()` calls (only the last stepped frame renders) (QA, slice 04).
- Pause title overlaps the player sprite at screen centre; HUD "Lv N" text is faint and small; at 400 px width the level-up cards touch (QA, slice 05).
- 48 px pickup radius leaves many gems behind a moving player; revisit in 5b with Magnet (QA, slice 05).
- Orbit can't hit enemies parked on the player (inside 70 − 8 − enemy radius); Orbit-only builds stall against crowds. Balance in 5b (spec risk + QA, slice 07).
- Pulse ring stays faintly visible (frozen mid-fade) under the level-up/pause overlay (QA, slice 07).
- Late-game level-up gaps reach 50–94 s in bot runs (`xpToNext` keeps rising while kills plateau); the owner accepted the feel in 5b. Revisit if playtests complain (slice 09).
- Damage numbers: 14 px is small on large screens and yellow boss numbers are hard to spot behind enemies; consider 16 px (QA, slice 10).
- Art: ground decoration tiles (12, 24) look a bit like pale ghosts at a glance and repeat every 512 px; gems are small (10 px; now cyan on a green floor); most chosen tiles are front-facing, so flipping barely shows (QA, slice 11).
- Unused placeholder colours (`PLAYER_COLOR`, enemy `color`) could be removed (slice 11).
- `scripts/balance-probe.mjs` uses a fixed port, so runs can't go in parallel; a free-port option would speed up tuning sweeps (slice 09).
- Sound button is small in narrow windows (≈ 20 px icon at 600 px width); `select` is louder (RMS) than other SFX; Start's `select` isn't visible in `state().audio.played` (reset at run start) (QA, slice 12).
- Music has OGG only: older Safari / iOS get no music; an MP3/M4A fallback would fix it (code review, slice 12).
- Saved volume setting across reloads (`localStorage`), separate music/SFX volumes (slice 12).
- Level-up overlay title shows the level being picked for ("Level 2") while the HUD already shows the final level after a multi-level XP gain (QA, refactor 6b).
- Unconfirmed: once, `state().audio.volumeLevel` read 1 after a win and Enter restart without a sound-button click; not reproduced (QA, refactor 6b).
- The stat pipeline allows speed or range 0 from modifiers (novas legitimately have speed 0); add a per-kind minimum if a card can reach it (code review, phase 9).
- Status look polish (QA, slice 15): burn's multiplied fire tint reads olive on the teal slime (an additive glow or `tintFill` blend could read as fire), poison tint is plain green rather than RO purple-green, stun stars (4 px) and the Provoke mark are tiny (the mark reads as a crosshair), the snare ring is thin, and poison tick numbers (`0x8fd14f`) have low contrast on the green ground. Owner to judge; RO effect art may replace these in phase 40.
- Bash L5 card text wraps "+8 damage, 25% stun 1 s" with the "s" alone on line 2 (QA, slice 16); a non-breaking space or wider card text would fix it.
- Damage-number pool headroom (QA MINOR, slice 19d): 48 of 60 numbers active in a 150-enemy crowd with Bash and Hundred Spears (10 numbers per cast); behaviour at a full pool not checked. Watch when more multi-hit skills arrive.
- Slice 19d looks: timing of the drill spin, flurry stagger and Phantom Thrust grow/shrink seen only in single frames; 5 of the 7 evolution cards not seen at full size. Owner to judge.
- Enchant Blade adds two family modifiers (`spear`, `melee`); a skill with both families would get both (a data test guards it). Check when 19e adds unions.
- Slice 19c looks (QA MINOR, enlarged after QA but not re-checked by eye): Bowling Bash's bowling read (dust trail, orange streak on the flying target), Counter Attack's ring, Spear Boomerang's spear size. Owner to judge.
- Line looks (QA, slice 19b): the Spear Stab streak is thin (~6 px) and always draws its full length, overshooting a near target; Pierce's jab has no `state()` counter (checked by eye only). Owner to judge; phase 40 art may replace them.
- A Peco Peco mount look for Peco Peco Ride (needs art; phase 40).
- Bench `knight` scenario: `scripts/bench.mjs` adds `&class=knight`, but `main.ts` ignores `class=` with `bench=1`, so the scenario plays the default class (Wizard stats and sprite) with the Knight skills forced on; let bench honour `class=` or drop the parameter (code review, slice 19; pre-existing since slice 18).
- Bash reads as a quick tap more than a heavy RO blow; the flash now draws above the player (slice 16 fix), but a bigger or longer burst, a screen nudge or a bigger number could sell it (QA, slice 16; revisit with slice 18's cast circle / call-out).
- GameOver "back to menu" option (changing class needs a reload today); class name on the HUD or end screen (slice 16).
- `class=` is ignored when the menu is shown (`menu=1`): the menu always starts on Swordman (code review, slice 16; documented).
- Magnum Break's fire glow under the player is faint behind the flame ring and numbers; Endure's aura is easy to miss when it triggers, so players may not notice it saved them (QA, slice 17). Owner to judge by eye; phase 40 art may replace both.
- Provoke's mark clearing after 3 s, its 6 s cadence and the rings under a pause were checked in tests, not by eye (QA, slice 17).
- Bench: since slice 17 the bench's Magnum Break L5 knocks the immortal walkers out of reach, so the wizard statuses + arcade scenario fires 1 nova and 3 orbit hits; slice 18's swordman scenario resets walkers every 60 frames, the wizard ones could do the same (perf.md, slice 17).
- Swordman balance (slice 18 bot, seed 1): circle dies at 1:53 at level 7 (Wizard: 2:10, level 6); kite and roam survive to 5:00 at level 3 with 23–29 kills, since a melee kit kills little while running. Tune in phase 39 or the Knight phase.
- Call-out text (14 px) gets tiny in small windows (480×640) (QA, slice 18).
- Unexplained: in Swordman runs a rooted brute spawned with hp 100000 left `enemies.active` within ~1 s without a kill (QA, slice 18; maybe Magnum Break's knockback beats the root and pushes it past R, not investigated).
