# Slice 16: Character select, Swordman, Bash (Phase 11, part 1 of 3)

## Goal

Make the Swordman playable: a start-menu class pick (only built classes selectable), the Swordman character (more HP, a bit slower) starting with **Bash** ★, the new `strike` skill kind, per-class level-up pools, and the `combat` RNG stream for Bash's Lv 5 stun. The Wizard plays exactly as today, so every existing seeded spec stays green.

## Split of phase 11 (owner, 2026-11-30)

| Slice | Content |
|---|---|
| **16 (this)** | character select, Swordman, kind `strike` + Bash, class pools, `combat` RNG stream, `area` stat |
| 17 | the rest of the Swordman kit: Magnum Break as in RO (flame burst, knockback ~40 px, fire bonus), Provoke (debuff nova, own ring texture), Endure (kind `buff`), Sword Mastery and Increase HP Recovery (class passives) |
| 18 | casting circle + skill name call-out (skill-look §7 G), heavy-build bench scenario, balance bot class argument, `test:soak`, owner playtest (phase close) |

## Skill: Bash ★ (skill-look §6)

- **RO look:** a heavy weapon strike on one target with a big impact flash *(verify)*.
- **RO behaviour:** single-target melee hit with high damage multiplier; with the Fatal Blow quest skill, Bash Lv 6–10 get a small chance to stun the target *(verify: iRO Wiki, Bash)*.
- **Our variation:** `strike` on the nearest enemy within 70 px (centre to centre), an impact flash at the target, one big number per enemy hit. Survivors change: a 30 px **splash** around the target so a melee class can thin crowds; Fatal Blow at Lv 5 rolls for every enemy Bash hits, not only the target.

## Numbers (new `docs/design-numbers.md` §14)

**Swordman** (classes/README §7): max HP 140, speed 150 px/s, body radius 14 px, invulnerability 500 ms, gem pickup radius 100 px, starts with Bash L1. Art: an armoured knight tile from the same Kenney sheet, drawn at 32 px (no new asset file).

**Bash** (id `bash`, kind `strike`, tags physical / neutral / `melee`; colour white-orange):

| L1 | L2 | L3 | L4 | L5 |
|---|---|---|---|---|
| 20 dmg, 1000 ms cooldown, reach 70 px, splash 30 px | +6 dmg | −20 % cooldown | +15 px splash | +8 dmg, *Fatal Blow*: 25 % stun for 1000 ms on each enemy hit |

- **Strike rule:** when the cooldown is ready and an active enemy is within reach, hit the nearest (ties: lowest pool index, boss included), then every other active enemy whose edge is within splash of the target's centre (centre distance ≤ splash + that enemy's radius; owner 2026-11-30, critic: Arcade separation keeps touching enemies ≥ 28 px apart centre to centre), all for the full damage, through `damageEnemy` (source `hit`). No enemy in reach: the cooldown stays ready and Bash fires on the first frame one is. Runs after physics, after the nova kind (`KIND_ORDER` = projectile, orbit, nova, strike).
- **Impact flash:** a generated white-orange starburst at the target, drawn at splash diameter, fading over 150 ms of run-clock time; one preallocated image per strike slot (`MAX_STRIKE_SKILLS` = 6).
- **Fatal Blow** rolls `gameRng('combat')` once per enemy hit, target first, then splash enemies in pool order, and applies stun through `CombatSystem.applyStatus` (boss: half duration, slice 14 rules).
- `area` is a new skill stat (splash radius for `strike`, 0 for every other skill today; DEX targets it in phase 39). Nova radius stays `range`.

## Acceptance criteria

Common e2e setup: `?test=1&seed=1`, `ready`, `setSpawning(false)`, `setPickup(false)`, player idle at (0, 0), enemies through `__test.spawn`, `setInvincible(true)` for AC-4 and AC-5. New: URL param `class=<id>` (test mode only) and `state().character`, `state().menu`.

- **AC-1: Character data.** `CHARACTERS.swordman` has max HP 140, speed 150, radius 14, invulnerability 500, pickup 100, starting skill `bash`; `CHARACTERS.wizard` is unchanged. Every character's starting skill is in its own pool, every pool entry is a skill id, and `SKILLS.bash` passes `skillDataProblems`. The menu list `CHARACTER_PICKS` is, in order, Swordman (`swordman`), Wizard (`wizard`), Archer (locked), Thief (locked); every unlocked pick names a character.
- **AC-2: Character select.** Given `?test=1&seed=1&menu=1`, the menu shows the 4 cards in that order with Swordman highlighted, Archer and Thief locked. Clicking a locked card changes nothing; clicking Wizard highlights it; Left/Right (and A/D) move the highlight, skipping locked cards and stopping at the ends (e2e: Right, Right, Left ends on Swordman; skipping a locked card between two unlocked ones is a unit test). Start (button, Enter or Space) begins the run with the highlighted class: Swordman → `state().character` `swordman`, `player.maxHp` 140, speed 150, `skills` = [bash L1]; Wizard → `wizard`, 100, 160, [fireBolt L1]. The Start button stays at (480, 300) and every slice 08 menu test passes unchanged. After a death, the GameOver restart keeps the same class.
- **AC-3: Test launch.** `?test=1&seed=1&class=swordman` starts straight into a Swordman run; `class=wizard`, an absent or an unknown or locked value (`class=archer`, `class=toString`) gives the Wizard. Without `test=1` the param is ignored (production always goes through the menu; unit test of the URL parse, since production has no `__test`).
- **AC-4: Bash strikes.** Given a Swordman (Bash L1) and a walker at (60, 0), the first stepped frame kills it (20 ≥ 10 HP) and shows one 20 damage number. With every placed enemy **rooted** first (`applyStatus(i, 'root')`, so separation can't move them): a brute at (60, 0) and a walker at (100, 0) both take 20 from one strike (40 ≤ 30 + 14); a walker at (110, 0) instead is not hit (50 > 44); a walker at (75, 0) alone is never hit. Strikes land 1000 ms apart against a brute (hp 100000) parked at (50, 0); with no enemy in reach for 3000 ms, a walker then placed at (40, 0) is hit on the next frame. The impact flash is visible at the target (`strikes.flashX/Y`) for 150 ms of run-clock time (frozen while paused), then hidden; pool `strikeFlashes` total 6, created at run start, never per strike. Unit: target choice and splash collection in `skills/rules/strike.ts` (nearest, tie, reach edge inclusive, boss in reach, splash edge rule inclusive, no allocation: a caller-owned index buffer).
- **AC-5: Bash levels and Fatal Blow.** `skillStats` for Bash L1..L5 gives damage 20/26/26/26/34, cooldown 1000/1000/800/800/800, reach 70, area 30/30/30/45/45 (unit); upgrade card text names the splash ("+15 px splash"). `RngStream` gains `combat` at index 2; `spawns` and `upgrades` draw the same sequences as before (unit). At L5 the card text adds "25% stun 1 s". At L5, each enemy hit rolls once: in a seeded e2e (seed 1, Bash L5, 6 brutes with hp 100000 parked in reach, 10 s), some brutes get stunned and some hits don't stun (`strikes.rolls` > 0), and two page loads give identical `statuses.list`, `strikes` and enemy HP. On one rooted brute stepped frame by frame, each stun ends 1000 ms after the strike frame that started it. Below L5 nothing rolls: after an L4 run with hits, `strikes.rolls` is 0. (Boss half duration is covered by slice 14.)
- **AC-6: Class pools.** A Swordman's level-up cards only ever show `bash`, `magnumBreak`, the 4 passives or Heal (seed 1, 40 level-ups through `grantXp` and `pickUpgrade(0)`). A Wizard's catalog is unchanged (Fire Bolt, Sight, Magnum Break, 4 passives, in that order), so `balance`, determinism, `soak` and every other existing seeded spec pass with no e2e assertion changed; the only unit-test edits are the owner-approved ones in the plan (§6: `area` fields, the catalog list and count in `sightMagnumBreakData.test.ts`, the limits object in `kindLimits.test.ts`). `setUpgradePool` still narrows the class pool. Unit: the pool filter (class pool ∩ test pool, passives always in, catalog order kept, no RNG touched).

### `state()` additions

`character: CharacterId` (the run's class; `null` before a run exists); `menu: { cards: { name: string; character: CharacterId | null; locked: boolean }[]; selected: number } | null` (null outside the Menu scene); every `skills` entry gains `area`; `strikes: { fired: number; rolls: number; flashVisible: number; flashX: number; flashY: number } | null` (strikes fired this run, Fatal Blow rolls drawn, visible impact flashes, position of the latest flash; null before a run). `__test.spawn(type, count, at?, { hp? })`: optional starting HP (owner approved).

## Test plan

| AC | Unit | E2E | Other |
|---|---|---|---|
| AC-1 | `tests/unit/data/characters.test.ts`, `tests/unit/data/skills.test.ts` (bash validation) | | |
| AC-2 | `tests/unit/ui/characterPick.test.ts` | `tests/e2e/characterSelect.spec.ts` (clicks via canvas coordinates, keys, restart keeps class) | manual: cards read clearly (QA screenshot) |
| AC-3 | `tests/unit/app/launchParams.test.ts` (`class` parse helper, separate from `LaunchParams` like `wantsMenu`) | `characterSelect.spec.ts` | |
| AC-4 | `tests/unit/skills/strike.test.ts` | `tests/e2e/bash.spec.ts` | manual: Bash reads as a heavy RO blow (QA) |
| AC-5 | `tests/unit/skills/skillStats.test.ts`, `describeSkillUpgrade.test.ts`, `strike.test.ts` (`describeStatusOnHit`), `tests/unit/shared/rng.test.ts` (pinned pre-slice draws) | `bash.spec.ts` (Fatal Blow, two-page determinism) | |
| AC-6 | `tests/unit/progression/classPool.test.ts` | `tests/e2e/classPool.spec.ts`; all existing seeded specs | |

## Out of scope

- Magnum Break's RO version, Provoke, Endure, Sword Mastery, Increase HP Recovery (slice 17). Casting circle, skill name call-out, heavy-build bench, balance bot class argument, phase close (slice 18).
- Renaming the Wizard to Mage and its new kit (phase 12). Archer and Thief (phases 13, 14).
- A "back to menu" option on GameOver (changing class needs a page reload); class shown on the HUD or end screen; remembering the last pick across reloads.
- Swordman balance beyond first-guess numbers (slice 18 runs the bot; phase 39 balances all classes).

## Decisions (owner, 2026-11-30)

All six questions answered with the recommendation.


1. **Split** phase 11 into slices 16–18 as in the table above? *Recommended: yes* (each fits ~6 ACs; phase 10 was split the same way).
2. **Wizard card:** keep the MVP Wizard as a selectable "Wizard" card, unchanged, until phase 12 turns it into the Mage; Archer and Thief show as locked "Coming soon" cards. *Recommended: yes.*
3. **Wizard pool keeps Magnum Break** until phase 12 (it is a Swordman skill, but removing it would change every Wizard seeded run now and again in phase 12). *Recommended: keep.*
4. **Bash numbers:** 20 dmg / 1000 ms / 70 px reach / 30 px splash at full damage, upgrades as in the table, Fatal Blow rolling for every enemy hit (not only the target). *Recommended: as written; tuned in slice 18 with the bot.*
5. **New `area` stat** in `SkillStats` (and `areaAdd` in upgrades) instead of a strike-only field: DEX's "+8 % range and area" will target it. Existing exact-shape unit tests (`levelStats` / `skillStats` `toEqual`) gain `area: 0`, no value changes. *Recommended: yes.*
6. **Default highlighted card:** Swordman (first in RO order), so new players meet the new class first; production players today always get the Wizard. *Recommended: Swordman.*

## Implementation plan

Approved by the owner 2026-11-30 after a critic review (verdict: sound with changes; findings applied, owner answered its three questions: splash measured to the enemy edge, the test edits in §6 approved, the AC-5 test API approved). The ACs above already include the amendments.

Order of work: data + rules (unit green) → strike kind module → character choice + GameScene wiring → menu → test API → docs numbers. Follow `docs/code-rules.md`; nothing per frame allocates.

### 1. Rules and data (pure, unit-tested)

**`src/skills/rules/skillStats.ts`**
- `SkillStats` gains `readonly area: number` (px; strike splash radius; 0 for skills that don't use it). `SkillUpgrade` gains `areaAdd?: number`. `levelStats` adds it; `skillStats` returns `area: scaledStat('area', …)` (modifiers can target `area` like `range`).
- `UpgradeLabels` gains `area: string`; `DEFAULT_LABELS.area = 'area'`. `describeSkillUpgrade` part order: count, range, **area** (`+15 px splash`), damage, pierce, cooldown, speed.

**`src/skills/rules/skillTypes.ts`**: `SkillKind` adds `'strike'`. New type:
```ts
/** A status a skill may put on each enemy it hits, from `fromLevel` on (Bash Lv 5: Fatal Blow). */
export interface SkillStatusOnHit<Status extends string = string> {
  readonly status: Status;
  readonly chancePercent: number; // 0 < x ≤ 100
  readonly durationMs: number;    // > 0
  readonly fromLevel: number;     // 1..max level
}
```

**`src/skills/rules/strike.ts`** (new):
- `collectSplash(targetIndex, candidates: readonly SplashCandidate[], area, out: number[]): number` — writes into caller-owned `out` the indices of every other active candidate whose **edge** is within `area` of the target's centre (`distance ≤ area + candidate.def.radius`, inclusive, squared distances), in index order; returns the count (capped at `out.length`). Owner 2026-11-30: with Arcade separation a centre-to-centre rule could never reach a neighbour touching a brute. `SplashCandidate` is a local structural type (`x`, `y`, `active`, `def: { radius }`) that `Enemy` satisfies; no import from `enemies/` or `data/`. Target choice reuses `findNearestInRange` (`skills/rules/targeting.ts`) with reach = `stats.range` (centre to centre).
- `rollsStatus(chancePercent, roll01): boolean` — `roll01 < chancePercent / 100` (RNG stays outside the rule).
- `describeStatusOnHit(statusOnHit | null, level): string` — `"25% stun 1 s"` when `level === fromLevel`, else `''`. `LevelUpScene.describeChoice` appends it after `describeSkillUpgrade`, so the L5 card reads "+8 damage, 25% stun 1 s". Local shape, not `SkillDef`.

**`src/skills/rules/skillValidation.ts`**: `skillDataProblems` also checks: a `strike` skill has `base.area > 0`; `statusOnHit` (if set) has chance in (0, 100], duration > 0, `fromLevel` in 1..max level (the status id is checked by the type).

**`src/progression/rules/classPool.ts`** (new):
```ts
/** Catalog entries a class may be offered: its skills plus every passive, minus what the test pool excludes. Catalog order kept; touches no RNG. Allocates (roll time). */
export function classCatalog<T extends { id: string; kind: 'skill' | 'passive' }>(
  catalog: readonly T[], classSkills: ReadonlySet<string>, testPool: ReadonlySet<string> | null): T[]
```

**`src/shared/rng.ts`**: `RngStream = 'spawns' | 'upgrades' | 'combat'`, `STREAM_INDEX.combat = 2`.

**`src/data/skills.ts`**
- `SkillId` adds `'bash'`. `SkillDef` gains `readonly statusOnHit: SkillStatusOnHit<StatusId> | null` (null for the three existing skills); every def's `base` gains `area: 0`, `labels` gains `area: 'area'`.
- `bash`: kind `strike`, name "Bash", description "Hits the nearest enemy within 70 px for 20, 30 px splash", colour `0xffd9a0`, radius 32 (flash texture radius, scaled to `area`), labels `{ count: 'hit', range: 'reach', speed: 'speed', area: 'splash' }`, tags `{ damageType: 'physical', element: 'neutral', families: ['melee'] }`, base `{ damage: 20, cooldownMs: 1000, count: 1, pierce: 0, speed: 0, range: 70, area: 30 }`, upgrades `[{ damageAdd: 6 }, { cooldownPercent: -20 }, { areaAdd: 15 }, { damageAdd: 8 }]`, statusOnHit `{ status: 'stun', chancePercent: 25, durationMs: 1000, fromLevel: 5 }`, requires `[]`, evolution null.
- `STRIKE_FLASH_MS = 150`, `MAX_STRIKE_SKILLS = 6`, `MAX_SKILLS_OF_KIND` gains `strike: MAX_STRIKE_SKILLS`. Fix only the `STARTING_SKILL` doc comment (Wizard's skill); don't move it (`skills.test.ts` imports it).

**`src/data/upgrades.ts`**: `skillEntry('bash')` **first** (the HUD lists skills in catalog order, so a Swordman reads "Bash 1 Magnum Break 1"; the Wizard's filtered catalog stays the same 7 entries in the same order).

**`src/data/characters.ts`**
- `CharacterId = 'wizard' | 'swordman'`. `CharacterDef` gains `readonly skillPool: readonly SkillId[]` (skills its level-ups may offer; passives always offered).
- `wizard.skillPool = ['fireBolt', 'sight', 'magnumBreak']` (decision 3). New `swordman`: name "Swordman", stats from new `SWORDMAN` in `data/player.ts` (`speed 150, maxHp 140, radius 14, invulnerabilityMs 500, gemPickupRadius 100`), art `SWORDMAN_ART`, startingSkill `'bash'`, skillPool `['bash', 'magnumBreak']`.
- `CHARACTER_PICKS: readonly { name: string; character: CharacterId | null }[]` = Swordman/`swordman`, Wizard/`wizard`, Archer/null, Thief/null (null = locked "Coming soon"). `DEFAULT_PICK_INDEX = 0`. `DEFAULT_CHARACTER` stays `'wizard'` (runs that never pass the menu: test mode without `class=`). `isCharacterId(value)` (own keys only).

**`src/data/art.ts`**: `SWORDMAN_ART = { frame: <knight tile>, size: 32, facesRight: <per tile> }`. Implementer crops frames 84–107 of `tilemap_packed.png` upscaled into the scratchpad, picks the armoured knight/warrior tile and reports the candidates; the owner confirms before the commit. `shared/textureKeys.ts`: `CHARACTER_TEXTURE_KEYS.swordman = 'player-swordman'` (Boot draws one texture per character; the `artState` NEAREST check picks it up).

**`src/data/ui.ts`**: `MENU_CARDS = { y: 190, width: 170, height: 140, spacing: 190 }` (centres x 195, 385, 575, 765); title moves to y 70. `MENU_START_BUTTON` unchanged (480, 300); (100, 60) stays empty (slice 08 test clicks there). `UI_COLORS` gains `cardFill`, `cardSelected` (stroke), `cardLocked` (alpha 0.4).

### 2. Strike kind module

**`SkillHooks`** (in `skills/kinds/skillKind.ts`): `{ hitEnemy(enemy, damage), applyStatus(enemy, status, application): StatusOutcome | null, isRunEnded(): boolean }`, one object built once in GameScene. `SkillSystem(scene, player, enemies, projectilePoolSize, hooks)` replaces its two callbacks with it (code-rules §5, ≤ 4–5 params); Orbit/Nova may take the hooks object or keep their callbacks (implementer's choice, behaviour unchanged).

**`src/skills/kinds/strike/StrikeHitter.ts`** (new, implements `SkillKindBehaviour`, mirrors `NovaEmitter`):
- Constructor `(scene, player, enemies, hooks)`; preallocates `MAX_STRIKE_SKILLS` flash Images (`TEXTURE_KEYS.strikeFlash`, depth 0.6, hidden), `Float64Array visibleUntilMs`, `splashBuffer: number[]` sized to `enemies.members().length`, and one reused `StatusApplication`. Registers pool `strikeFlashes` (`active` = visible flashes, `total` = 6). It registers inside `SkillSystem`, so it lands before `gems` in the pool list (harmless: specs look pools up by name).
- `updateAfterPhysics(skills, tickedFrames, nowMs)`: slot per owned strike skill in order taken (like nova). On a ticked frame, enabled (`isSkillEnabled`), cooldown ready, run not ended: `target = findNearestInRange(player.x, player.y, enemies.members(), stats.range)`; none → keep ready. Else `cooldown.tryFire`, `firedCount++`, collect splash **before** any damage (positions at strike time), remember target x/y, hit target then splash indices in order with `hooks.hitEnemy(enemy, stats.damage)`; after each hit, if `statusOnHit` and `skill.level >= fromLevel`: `roll = gameRng('combat').next()`, `rolls++`, and if `rollsStatus(...)` → `hooks.applyStatus(enemy, status, application)` (null for an enemy the hit killed: the roll still counts). Stop when `isRunEnded()`. Then (run not ended) place the flash at the target's strike position, `setScale(stats.area / def.radius)`, `visibleUntilMs = nowMs + STRIKE_FLASH_MS`, store `lastFlashX/Y`. Each frame: visible while `nowMs < visibleUntilMs`, alpha = remaining / 150 (run clock → frozen while paused).
- Application: `durationMs` from def, `strength` 0, `sourceX/Y` = player position.
- `hideEffects()` hides all; `destroy()` destroys images. Public `firedCount`, `rolls`, `lastFlashX/Y`, `visibleFlashCount()`.

**`src/art/generatedTextures.ts`**: `strikeFlash` texture (`TEXTURE_KEYS.strikeFlash = 'strike-flash'`): white-orange 8-point starburst, radius 32, drawn with Graphics like the nova ring.

**`src/skills/SkillSystem.ts`**: `KIND_ORDER = ['projectile', 'orbit', 'nova', 'strike']`; public `strike: StrikeHitter` created after `nova`.

**`src/run/runOverrides.ts`**: `skillEnabledById.bash = true`.

### 3. Character choice and run wiring

**`src/shared/characterChoice.ts`** (new; page-load state like `launchOptions`): `chooseCharacter(id: CharacterId)`, `chosenCharacter(): CharacterId` (default `DEFAULT_CHARACTER`). Set by the menu on Start and by `main.ts` from the URL in test mode; GameScene reads it in `create()`, so the GameOver restart keeps the class with no scene-data plumbing.

**`src/app/launchParams.ts`**: `characterFromUrl(search): CharacterId | null` — needs `test=1` and a `class` value naming a character of an unlocked `CHARACTER_PICKS` entry, else null (separate from `LaunchParams`, like `wantsMenu`). `main.ts`: `if (picked !== null) chooseCharacter(picked)`.

**`src/run/GameScene.ts`**: `new Player(this, 0, 0, CHARACTERS[chosenCharacter()])`; builds the `SkillHooks` object (`applyStatus` → `this.combat.applyStatus`).

**`src/progression/ProgressionSystem.ts`**: `roll()` uses `classCatalog(UPGRADES, this.classSkills, getUpgradePool())` (a `Set` built once in the constructor from `player.character.skillPool`), then the existing `hasRoomFor` filter. No RNG change.

### 4. Menu

**`src/ui/MenuScene.ts`**: title at y 70; 4 cards from `CHARACTER_PICKS` (rectangle + character sprite, name, "HP 140 · Speed 150", "★ Bash"; locked: dimmed, "Coming soon", no hand cursor). Public `selectedIndex` (reset to `DEFAULT_PICK_INDEX` in `create()`); no Phaser objects exposed. Click on an unlocked card selects it (stroke highlight). `keydown-LEFT/RIGHT/A/D` move to the next unlocked card, stopping at the ends, via pure `nextUnlockedIndex(picks: readonly { character: string | null }[], from, direction)` in `src/ui/rules/characterPick.ts` (local shape, no `data/` import). `start()` reads the pick, throws a clear Error if missing or locked (no `!`), calls `chooseCharacter`, then `scene.start(game)`. Start button, Enter/Space and the `starting` guard unchanged. Card drawing moves to `src/ui/CharacterCard.ts` if the scene passes ~200 lines.

### 5. Test API

- `types.ts` / `buildState.ts`: `character: CharacterId | null` (`run?.player.character.id ?? null`); `menu` from new `state/menuState.ts` (`CHARACTER_PICKS` + Menu's `selectedIndex` while Menu is active: `{ cards: { name, character, locked }[], selected }`, else null); `strikes: { fired, rolls, flashVisible, flashX, flashY } | null`; `SkillDescription` gains `area`.
- `commands.ts` + `install.ts` (its 3-argument wrapper) + `TestApi` type: `spawn(type, count, at?, options?: { hp?: number })` (`count` stays required), passing `hp` to the existing `EnemySystem.spawnAt(id, x, y, hp)`; TypeError for unknown option keys or a non-positive / non-finite hp.
- Update the phaser-patterns skill "Test hooks" list and CLAUDE.md rule 6 / commands (spawn hp, `class=`).

### 6. Test edits the owner approved (2026-11-30)

Test-author may change exactly these, besides adding tests: `area: 0` / `labels.area` in skill stat and label fixtures and exact-shape checks (`skillStats`, `SkillLoadout`, `skills`, `describeSkillUpgrade` tests); `sightMagnumBreakData.test.ts` catalog list (gains `bash` first) and skill-entry count (3 → 4); `kindLimits.test.ts` limits object (gains `strike: 6`). No e2e assertion changes. Specs starting from `menu=1` (`audio`, `hud`, `music`, `soundButton`, `menu`) now start a Swordman; none depends on the Wizard, but check there first if they fail. The `rng` "same sequences as before" test pins literal seed-1 draws recorded from the pre-slice code.

### Files

New: `skills/rules/strike.ts`, `skills/kinds/strike/StrikeHitter.ts`, `progression/rules/classPool.ts`, `shared/characterChoice.ts`, `ui/rules/characterPick.ts`, `debug/testApi/state/menuState.ts`. Changed: `data/{skills,characters,player,art,ui,upgrades}.ts`, `skills/rules/{skillStats,skillTypes,skillValidation}.ts`, `skills/{SkillSystem.ts,kinds/skillKind.ts}`, `shared/{rng,textureKeys}.ts`, `art/generatedTextures.ts`, `app/launchParams.ts`, `main.ts`, `run/{GameScene,runOverrides}.ts`, `progression/ProgressionSystem.ts`, `ui/{MenuScene,LevelUpScene}.ts`, `debug/testApi/{types,commands,install}.ts`, `debug/testApi/state/buildState.ts`.

### Determinism guards

Wizard: same filtered catalog, no `combat` draws (Bash not owned), the strike module creates images only (no physics bodies, no RNG). `combat` draws happen only on Bash L5 hits, one per enemy hit, in hit order.

### Verification

- `npm run verify` green; `npm run test:soak` green (Wizard run unchanged).
- New tests: unit `strike`, `classPool`, `characterPick`, plus additions to `characters`, `skills`, `skillStats`, `describeSkillUpgrade`, `rng`, `launchParams`, `skillValidation`; e2e `characterSelect.spec.ts`, `bash.spec.ts`, `classPool.spec.ts`.
- QA (qa-playtester): menu screenshot, pick Swordman, play ~2 min, Bash reads as a heavy blow, restart keeps the class, Wizard still plays as before.
- `npm run bench` once to confirm no regression from the extra kind module; log in `docs/perf.md`.
- Owner: pick the Swordman tile from the candidates; play a Swordman run.

## Report
**Status:** DONE · **Date:** 2026-11-30

| AC | Test | Result |
|---|---|---|
| AC-1 | `tests/unit/data/characters.test.ts`, `tests/unit/data/skills.test.ts`, `tests/unit/skills/skillValidation.test.ts` "AC-1: …" | pass |
| AC-2 | `tests/e2e/characterSelect.spec.ts`, `tests/unit/ui/characterPick.test.ts`, `tests/unit/shared/characterChoice.test.ts` "AC-2: …" | pass; manual: cards readable at 960 and 600 px (QA screenshots) |
| AC-3 | `tests/unit/app/launchParams.test.ts`, `tests/e2e/characterSelect.spec.ts` "AC-3: …" | pass; QA: `class=` ignored in production |
| AC-4 | `tests/unit/skills/strike.test.ts`, `tests/e2e/bash.spec.ts` "AC-4: …" | pass; manual skill look: reads as a hit, not yet a heavy blow (MINOR) |
| AC-5 | `tests/unit/skills/skillStats.test.ts`, `describeSkillUpgrade.test.ts`, `tests/unit/shared/rng.test.ts`, `tests/e2e/bash.spec.ts` "AC-5: …" | pass |
| AC-6 | `tests/unit/progression/classPool.test.ts`, `tests/e2e/classPool.spec.ts` "AC-6: …"; all existing seeded specs | pass (no e2e assertion changed) |

**Done vs plan:** as planned, plus: `ui/CharacterCard.ts` split out of the menu; a second menu hint "Left / Right: choose class"; locked cards dimmed by a translucent overlay; Orbit and Nova keep their callbacks (only Strike takes `SkillHooks`, plan allowed it); `SkillShape` in validation has optional `kind`/`base`/`upgrades`/`statusOnHit` so older validation fixtures still type-check. Swordman art: frame 96 (owner pick).
**Problems:**
- Critic (before plan approval): the 30 px centre-to-centre splash could never reach an enemy touching a brute under Arcade separation → owner chose the edge rule; AC-4/AC-5 placements root enemies; approved unit-test edits listed (plan §6); `spawn` hp option and `strikes.rolls` added.
- Implementer blocked on an unused helper (`stepUntil`) in `bash.spec.ts` failing lint → removed by the main session (dead code, no assertion).
- Code review: `spawn(…, undefined, { hp })` ignored hp on ring spawns (regression e2e added, fixed via `spawnOnRing(id, hp)`); fractional `statusOnHit.fromLevel` accepted (regression unit test, fixed); a Fatal Blow roll after the hit that ended the run (fixed); level-1 status text never shown (fixed); `class=` broke the bench (ignored with `bench=1`); `class=` with `menu=1` overwritten by the menu (documented).
- QA MINOR: flash hidden under the player in crowds → drawn at depth 1.5.
**Open:** QA MINOR: L5 card text wraps "1 s" onto two lines; Bash looks like a quick tap more than a heavy blow; stun stars tiny (slice 15 idea); the knight tile is front-facing, so facing barely shows. All in roadmap Ideas. Not verified: real-time keyboard play and audio by a human; owner playtest of a Swordman run. `verify` green (445 e2e), `test:soak` green (won, level 14, same as before), `bench` p95 ≤ 1.8 ms (perf.md).
