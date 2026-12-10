# Slice 16: boss engine + Golden Thief Bug (rush, shell, brood, phase 2)

Phase 16, first slice. Source: [roadmap.md](../roadmap.md) phase 16, [bosses.md](../bosses.md) §2–3.

**Phase 16 split** (the phase is too big for one slice, like phase 15):

| Slice | Content |
|---|---|
| **16 (this)** | Boss state machine, `data/bosses.ts`, pooled telegraphs, boss kinds `charge` and `summon`, the Golden Thief Bug with Golden Rush, Golden Shell, Summon Brood, the 50 % HP phase 2 (shorter cooldowns, Power Up) |
| 16b | Player statuses (slow, stun, burn, curse) with icons above the player; Fire Wall (phase 2), which burns |
| 16c | Break bar (statuses fill it, 3 s broken: stunned, +30 % damage taken, telegraph cancelled, Punish ×2) |
| 16d | MVP reward ("MVP!" banner, no XP, MVP chest: ready evolutions up to 2, then a card pick 1 of 3, `data/cards.ts`); bench, soak, phase 16 close |

## Goal

The stage 1 boss becomes the **Golden Thief Bug**, a boss with skills instead of a plain chaser. It runs on a data-driven boss engine: a state machine (chase → choose → telegraph → act → recover → chase) and pooled ground telegraphs, which later bosses reuse.

## Rules

- **The boss.** New enemy `goldenThiefBug` (role `boss`): HP 800, speed 75, contact 30, radius 40 (today's boss numbers). Stage 1's `bossId` becomes `goldenThiefBug`. The placeholder stage 2 keeps the MVP `boss`, a plain chaser, until phase 17. The reserved boss slot takes any role-`boss` enemy. Temporary look: the culvert Thief Bug art at boss size with a gold tint (RO art in phase 40).
- **Boss skills are data** (`data/bosses.ts`): per boss an ordered skill list. Each skill has an id, a kind (`charge`, `summon`, `self`), a telegraph time, a cooldown, a first-use delay after spawn, conditions (HP phase, distance to the player, on screen) and kind numbers.
- **State machine** (pure, in `enemies/rules/`, on the run clock): in **chase** the boss walks at the player as today. Each frame in chase, the first skill in list order whose cooldown is ready and whose conditions hold is chosen. The choice is deterministic: a fixed priority, no RNG. Then **telegraph** (the boss stands still, except for `self` skills), then **act**, then **recover** (stands still), then back to chase. The chosen skill's cooldown starts when its act starts. Only one skill runs at a time (fairness rule 2).
- **Fairness** (bosses.md §2): every damaging skill has a telegraph of at least 700 ms. A skill starts only while the boss is fully inside the camera view (960 × 540 around the player); a boss outside it keeps chasing. The telegraph shows the exact hit area.
- **Statuses vs skills:** during telegraph and act the boss ignores pushes and pulls (super armour), so the telegraphed area stays exact. A stun (or any hold status the boss is not immune to) **cancels** the current skill: no hit, telegraph hidden, the skill stays on cooldown, the boss goes to recover. In chase, statuses work on the boss as today.
- **Golden Rush** (kind `charge`): chosen when the player is 120–450 px away (centre to centre). Telegraph **900 ms**: a red ground rectangle from the boss toward the player, 300 px long (plus the boss radius at each end) and 80 px wide (the boss's diameter), on a direction locked at the start of the telegraph. Act: the boss dashes 300 px along the locked direction in 500 ms (600 px/s). If the player's body overlaps the boss during the dash, the player takes **25 damage**, at most once per rush, through the normal contact-damage path (DEF, VIT cut, buff cuts, invincibility, hurt shake). Normal contact damage is off during the dash. Recover 600 ms. Cooldown 6 000 ms, first use 3 000 ms after spawn.
- **Golden Shell** (kind `self`): cooldown 15 000 ms, first use 8 000 ms after spawn, no distance condition. Telegraph 500 ms: a gold glow pulse on the boss (it keeps walking). Act: for **3 000 ms** the boss takes **−75 % damage from skills with `damageType: 'magic'`** (physical and status ticks are unchanged), and stays gold-tinted while the shell is up. The machine returns to chase at once, so a Golden Rush can run while the shell is up.
- **Summon Brood** (kind `summon`): cooldown 12 000 ms, first use 5 000 ms after spawn. Telegraph 500 ms (the boss stops; it is not damaging, so there is no ground marker). Act: up to **6 Thief Bugs** spawn evenly on a circle of 90 px around the boss, the first at angle 0, with no RNG. They are ordinary regular enemies: they count against the stage row's max alive (fairness rule 4) and take only free regular slots below it. No fusing, never more than **18 summoned Thief Bugs alive** at once, and anything over the room is skipped. They drop gems as usual. Recover 300 ms.
- **Phase 2** (HP ≤ 50 %, checked on each damage): from then on every cooldown is **×0.7**. The first choice in phase 2 is **Power Up** (kind `self`, once per fight): telegraph 500 ms red flash on the boss (it keeps walking), act: **+25 % speed** for the rest of the fight. Fire Wall (also phase 2) comes in slice 16b.
- **Priority order** for GTB: Power Up, Golden Shell, Summon Brood, Golden Rush.
- **Enrage** (stage time 5:00, unchanged): ×1.3 speed and contact damage, and also ×1.3 on Golden Rush damage. It stacks with Power Up.
- **Telegraph pool** (`feel/` or `enemies/`, planner decides): a small preallocated pool of ground markers (rectangle line, circle, ring shapes; circle and ring are used from 16b on), drawn below enemies, released on act, on cancel, at the stage clear and at restart.

## Acceptance criteria

- **AC-1 (data, state machine rules):** `data/bosses.ts` holds GTB's four skills with the numbers above. A validation unit test checks that every damaging skill has `telegraphMs ≥ 700`, cooldowns are > 0, and every boss id in `STAGES` with skills is a role-`boss` enemy. A pure unit test of the machine checks:
  - the state sequence and durations (chase → telegraph 900 → act 500 → recover 600 → chase for a rush);
  - the priority choice;
  - the distance and on-screen conditions (no rush at 119 px or 451 px, none while off screen);
  - cooldown start at act and first-use delays;
  - phase 2 at exactly 50 % HP: cooldowns ×0.7, Power Up first and once;
  - a cancel on a stun (recover, cooldown kept), also while a push is running;
  - phase-2 cooldowns rounded to whole ms (`Math.round(cooldownMs × 0.7)`);
  - the rush hit test: player centre within `bossRadius` of the swept part of the dash (locked origin → the boss's current centre) hits, just outside does not, and a point ahead of the boss is not hit yet;
  - no skill is picked while the boss is held or pushed in chase;
  - a hook spawn with hp 400 (of def HP 800) is in phase 2.
  - (No allocation per frame: review and bench, not a unit test.)
- **AC-2 (Golden Rush):** Given stage 1, skills off, spawning off, the player still, and GTB spawned by the hook 525 px east of the player (it chases at 75 px/s, so it is about 300 px away when the first-use delay ends; it only needs to be on screen when the skill is chosen), When 3 000 ms have passed since `state().boss.startedAtMs`, Then `state().boss.skill` is `goldenRush` in `telegraph`, a telegraph of shape `line`, 80 px wide, aimed at the player, is active, and the boss does not move for 900 ms. Then it moves 300 ± 2 px along the locked direction in 500 ms, and the player loses exactly 25 HP before class DEF (the Knight's ×0.75 makes it 18.75; neutral stats) once, read right after the act ends (before the 600 ms recover lets normal contact damage land). The rush hits when the player's centre comes within the boss radius (40 px) of the path the boss has swept so far, so only the red band can be hit (its square corners, about 16 px past the capsule, are slightly generous to the player; accepted). If the player steps out of the line during the telegraph (`setMove` north), the dash still goes along the locked line, the player takes no damage, and the telegraph is gone after the act.
- **AC-3 (Golden Shell):** Given GTB alive, When the shell is up (`state().boss.shell` true), Then a Fire Bolt hit deals 25 % of its normal damage (as `applyDamage` rounds HP) and a Bash hit deals 100 %. After 3 000 ms, `shell` is false and magic damage is normal again. The gold glow is on while the shell is up: manual / QA. (The e2e uses `setBossSkills(['goldenShell'])`.)
- **AC-4 (Summon Brood):** Given GTB alive at 5 000 ms after spawn, a free pool and spawning off, When the brood act runs, Then 6 Thief Bugs are spawned 90 ± 1 px from the boss at angles k × 60° ± 0.5°, counted in `state().bossSummons.alive`. When the stage row's max alive leaves room for only 2 (fill with `spawn` up to `state().stage.maxAlive − 2`), only 2 spawn and `skipped` counts 4. Summoned bugs alive never exceed 18. (The e2e uses `setBossSkills(['summonBrood'])`.)
- **AC-5 (phase 2, cancel, super armour):**
  - When GTB's HP drops to ≤ 400 (via the spawn hook's `hp` or damage), its next skill is Power Up; after it, the boss speed is 75 × 1.25 (`state().boss.speed`), and later rush and brood cooldowns are 4 200 and 8 400 ms (`state().boss.readyAtMs[id]` minus the act start).
  - A stun applied during a rush telegraph cancels it: no dash, telegraph hidden, `boss.state` `recover`. A stun during the dash cancels it with no hit.
  - A knockback during the telegraph does not move the boss.
  - The placeholder stage 2 boss still only chases (no skills).
- **AC-6 (look, regression):** the telegraph line, gold shell glow, Power Up flash, brood spawn and GTB look: manual / QA. Existing boss tests that assume the stage 1 boss is a plain chaser are updated, and the list goes to the owner for approval (the MVP `boss` spawned by the hook is unchanged). `npm run bench` with GTB alive on the standard field: p95 ≤ 12 ms, logged in perf.md. `npm run balance` Knight circle and roam, seeds 1–2 (stats `str,vit,str,dex`): report boss kill time / HP left at 5:00 and deaths against slice 44b. There is no target: Knight balance is phase 45.

## Test plan

| AC | Unit | E2E | Manual |
|---|---|---|---|
| AC-1 | `tests/unit/data/bosses.test.ts`, `tests/unit/enemies/bossMachine.test.ts` | | |
| AC-2 | | `tests/e2e/goldenThiefBug.spec.ts` | |
| AC-3 | `bossMachine` (shell factor) | `goldenThiefBug.spec.ts` | gold tint |
| AC-4 | summon circle points | `goldenThiefBug.spec.ts` | |
| AC-5 | covered in AC-1 rules | `goldenThiefBug.spec.ts` | |
| AC-6 | | updated boss specs | looks; bench, balance logged |

New `state()` fields: `boss.type`, `boss.state` (`chase | telegraph | act | recover`), `boss.skill` (id or null), `boss.shell`, `boss.phase` (1 | 2), `boss.speed`, `boss.startedAtMs` (run ms the brain was reset at spawn), `boss.readyAtMs` (per skill id); `stage.maxAlive` (current wave row); `telegraphs` (active list: shape, x, y, angle, length, width, radius); `bossSummons` (`alive`, `spawned`, `skipped`).

## Out of scope

Fire Wall and player statuses (16b), break bar (16c), the MVP reward, banner, cards and the "no XP drop" (16d), boss call-outs and RO art and sound (phase 40), bosses for stages 2–4 (phases 18, 28, 30), the `teleport` and `burrow` kinds, and countdowns for the biggest skills.

## Open questions

1. **Phase split** as in the table above: OK?
2. **Skill choice:** a fixed priority with no RNG (recommended: predictable, readable, no new stream), or a seeded random pick among the ready skills?
3. **Super armour** during telegraph and act (pushes ignored, stun cancels; recommended, so the telegraph stays exact and Magnum Break can't cancel every rush), or cancel on any push like the Thief Bug Male charge?
4. **bosses.md approval:** the roadmap says bosses.md is approved with phase 16's spec at the latest, and its "RO inspiration" column was written from memory. Do you approve it as it stands (with these rules for GTB)?

**Owner answers (2026-12-09):** split approved; fixed priority, no RNG; super armour (pushes ignored during telegraph and act, a hold status cancels); bosses.md approved as it stands.

## Implementation plan

Read first: `docs/code-rules.md`, the `phaser-patterns` skill. Files the implementer needs: `src/enemies/{Enemy,EnemyMotion,EnemySystem,EnemyFusion}.ts`, `src/enemies/rules/{chargeBehaviour,fusion,waveSchedule}.ts`, `src/run/{CombatSystem,GameScene,StageSystem}.ts`, `src/feel/ChargeLookSystem.ts` (pattern for a pooled ground image), `src/data/{enemies,stages,art,skills}.ts`, `src/debug/testApi/{types,state…}.ts`, `scripts/bench.mjs`.

### Data
1. `data/enemies.ts`: `EnemyId` gains `'goldenThiefBug'`; entry `{ role: 'boss', hp: 800, speed: 75, contactDamage: 30, xp: 0, radius: 40, size: 'large', behaviour: 'chase' }`, colour gold. `data/art.ts`: `ENEMY_ART.goldenThiefBug` reuses the Thief Bug texture at boss draw size, gold base tint (`0xe0b030`, through `Enemy.baseTint` like the elite).
2. `data/stages.ts`: `bossId: EnemyId` (doc: must be a role-`boss` enemy); stage 1 `'goldenThiefBug'`, stage 2 `'boss'`.
3. Types live in `enemies/rules/bossTypes.ts` (`rules/` never imports `data/`; `enemyId: string` there, narrowed to `EnemyId` in data). `data/bosses.ts` (new) imports them and holds `BOSSES: Partial<Record<EnemyId, BossDef>>` (only `goldenThiefBug`).
   ```ts
   interface BossSkillBase { id: BossSkillId; telegraphMs; recoverMs; cooldownMs; firstUseMs;
     minPhase: 1 | 2; once: boolean; damaging: boolean; walksDuringTelegraph: boolean }
   interface ChargeSkill extends BossSkillBase { kind: 'charge'; minRangePx: 120; maxRangePx: 450;
     dashPx: 300; dashMs: 500; widthPx: 80; damage: 25 }
   interface SummonSkill extends BossSkillBase { kind: 'summon'; enemyId: 'thiefBug'; count: 6;
     circleRadiusPx: 90; maxSummonedAlive: 18 }
   interface SelfSkill extends BossSkillBase { kind: 'self'; effect: 'shell' | 'powerUp';
     durationMs (shell 3000; powerUp 0 = rest of fight); magicDamageFactor 0.25 | speedFactor 1.25 }
   interface BossDef { skills: readonly BossSkillDef[] /* priority order */; phase2HpFraction: 0.5;
     phase2CooldownFactor: 0.7 }
   ```
   GTB order: powerUp (minPhase 2, once, cooldown 0, telegraph 500, recover 0, walks; a stun-cancelled Power Up is not marked used and is picked again at the next chase pick), goldenShell (telegraph 500, cd 15000, first 8000, walks, recover 0), summonBrood (telegraph 500, recover 300, cd 12000, first 5000), goldenRush (telegraph 900, recover 600, cd 6000, first 3000, damaging). Act length: charge = `dashMs`, others 0 (act lasts one step).
   Validation (`tests/unit/data/bosses.test.ts`): damaging skills `telegraphMs ≥ 700`; `cooldownMs > 0` except `once` skills; `skills.length ≤ 8` (the brain's typed arrays).
   Also `BOSS_VIEW = { widthPx: 960, heightPx: 540 }` for the on-screen rule (the camera follows the player, centred).
4. `data/skills.ts` (or a `skills/rules` helper fed from data by the caller): `MAGIC_SKILL_IDS: ReadonlySet<string>`, built once at module load from every skill whose `tags.damageType === 'magic'`, for the shell check by `tallyKey`. Status ticks are keyed by status id, so they are never magic.

### Rules (pure, `enemies/rules/bossMachine.ts`, unit-tested, no Phaser, no `data/` import: defs are passed in)
- `class BossBrain` (preallocated, one per boss slot): `def: BossDef | null`, `state: 'chase'|'telegraph'|'act'|'recover'`, `skillIndex` (-1 none), `phaseEndMs`, `readyAtMs: Float64Array(8)` (per skill index), `usedOnce: Uint8Array(8)`, `phase: 1|2`, `poweredUp`, `shellEndMs`, `dirX/dirY` (locked charge direction), `originX/originY` (telegraph start, for the line), `rushHitLanded`.
- `resetBrain(brain, def, nowMs)`: chase, phase 1, every `readyAtMs = nowMs + firstUseMs`, flags cleared. Called on boss spawn (`def` from `BOSSES[id] ?? null`; null = plain chaser) and on stage clear, restart and `setStage`.
- `BossInput` (caller-owned, filled per frame): `dx, dy` (player − boss, from **body centres**), `onScreen`, `hpFraction` = `boss.hp / boss.def.hp` (def HP, not `maxHp`: a hook spawn with `hp` sets `maxHp = hp`), `bossX/bossY` (current body centre, for the swept hit test), `bossRadius`, `pushed` (status motion mode `pushed`), `held` = `boss.statuses.holdsPlace(nowMs)` (not `motionMode`, which reports `pushed` first and would miss a stun during a push; on the boss only stun can hold: root, freeze, sleep are immune).
- `cancelSkill(brain, nowMs)`: the same cancel as a `held` cancel, for callers outside `stepBoss` (boss recycle); sets `cancelPending` so the next `stepBoss` returns `'cancel'` once (the system hides the telegraph then).
- `startedAtMs` stored by `resetBrain` (for `state()`). Power Up has `firstUseMs: 0`.
- `stepBoss(brain, input, nowMs): BossEvent` (`'none'|'telegraph'|'act'|'recover'|'chase'|'cancel'`), one transition per call, except that a zero-length phase passes straight through (a `self` act with recover 0 goes to chase in the same call; the returned event is the last one, plus the act's effect applied; no new skill is picked in that same call). Phase ends are scheduled from the previous phase end (no drift):
  - phase 2 latch first: `hpFraction <= phase2HpFraction` sets `phase = 2` (once);
  - order inside one call: (a) `held` cancel, (b) the rush hit test while in a charge act, including the call where the act ends (result in `brain.rushHitThisStep`, read by the system; `rushHitLanded` latches it, so at most one hit per rush), (c) time transitions;
  - `held` in telegraph or act → `cancel`: state recover (`phaseEndMs = now + recoverMs`), the skill's cooldown starts now (×0.7 in phase 2) if it had not started;
  - chase: no pick while `held` or `pushed`; otherwise first skill in order with `now >= readyAtMs`, `phase >= minPhase`, not (`once` and used), `onScreen`, and for charge `minRange <= dist <= maxRange` → telegraph (lock `dir` and `origin` for a charge);
  - telegraph end → act: cooldown starts (`readyAtMs = phaseEnd + Math.round(cooldownMs × factor)`), `once` marked, `rushHitLanded = false`; for `self` effects apply here (`shellEndMs = now + durationMs`, `poweredUp = true`);
  - act end (after `actMs`, 0 = the next step) → recover; recover end (`recoverMs`, 0 = straight on) → chase.
- Helpers: `isArmoured(brain)` (telegraph or act), `isDashing(brain)` (act of a charge), `shellActive(brain, nowMs)`, `bossSpeedFactor(brain)` (1.25 once powered up, else 1), `bossDamageTakenFactor(brain, nowMs, isMagic)` (0.25 with shell + magic), `isFullyOnScreen(bx, by, radius, px, py, view)`, `rushHits(originX, originY, bossX, bossY, px, py, radius)` (distance from the player to the swept segment ≤ radius), `summonPoint(cx, cy, count, radius, index, out)` (angle `index × 2π / count`, first at 0).

### Phaser side
- `Enemy.ts`: `brain: BossBrain | null = null` (only the boss slot gets one, in the EnemySystem constructor); `summoned = false`, reset on every spawn, kept through a recycle.
- `EnemySystem` gets a read-only run clock (constructor parameter, `{ readonly elapsedMs: number }`). `spawnAt`: the boss slot takes any def with `role === 'boss'` (not only id `'boss'`; also the `bossSpawns++` and `enrageFactor` checks at EnemySystem.ts ~109/125 switch to `role === 'boss'`); after `place` (which clears `baseTint`, so GTB's gold base tint is applied after it), `resetBrain(boss.brain, BOSSES[id] ?? null, clock.elapsedMs)`: eager, so timers start at the spawn frame exactly. On a boss recycle (beyond 900 px) call `cancelSkill(brain, nowMs)` when armoured (no hit; telegraph hidden at the next step). Recycled summons draw their ring angle from `spawns` like any regular enemy (deterministic; note it).
- `EnemySystem.update`: `body.immovable/pushable` also true/false while `isArmoured(boss.brain)` (super armour against separation shoves); facing uses `brain.dirX` while armoured in a charge.
- `EnemyMotion.setVelocity`: if `enemy.brain?.def` is set, call `setBossVelocity(enemy, mode, nowMs)`: telegraph → 0 unless the skill `walksDuringTelegraph` (then chase); act of a charge → `dir × dashPx / dashMs × 1000` whatever the status mode (pushes ignored; a hold is cancelled by the machine the next update, so its frame of motion is at most one); act of another kind and recover → 0; chase → today's status modes, chase speed × `bossSpeedFactor`. The MVP boss (def null) is unchanged.
- `enemies/BossSkillSystem.ts` (new, ~150 lines): built in GameScene with `{ enemies, player, telegraphs, bossLooks, stage view (row maxAlive), combat hit callback }`. `update(nowMs)` from `GameScene.update` after `combat.tickStatuses` and its `runEnded` check, before `stages.update`:
  1. no boss alive or `brain.def` null → return (hide its telegraph if any);
  Positions: use `body.center` for boss and player everywhere here (sprites are written back from bodies only on POST_UPDATE, so they lag one frame in `GameScene.update`).
  2. fill the preallocated `BossInput`; `stepBoss` **first** (so a stun this frame cancels before any hit);
  3. if `brain.rushHitThisStep` (the machine latched `rushHitLanded` before the hit, so a hit blocked by the hit window or Counter Attack still uses the rush up) → `combat.bossSkillHit(boss, damage × enrageFactor)`; if that ended the run or the boss is no longer active (Death Bound reflect / Counter Attack can kill it), return; on `telegraph` of a charge → `telegraphs.showLine(originX − dir × r, …, angle, dashPx + 2r, widthPx)`; on `act` of summon → `summon()`; on `act`/`cancel` → hide the telegraph; `bossLooks` gets the state for the glow/flash.
  4. on a `cancelPending` cancel (recycle) the same telegraph hide and cancel count.
  5. `summon()` (ignores `isSpawningEnabled()`: it is a boss skill, not the stream): room = max(0, min(count, `row.maxAlive − enemies.streamAliveCount()`, `maxSummonedAlive − summonedAlive()` (pool scan, only at the act), free regular slots)); spawn the first `room` points with `spawnAt(enemyId, x, y)`, mark `summoned = true`, count `spawned` / `skipped`.
  - Counters for `state()`: `summonsSpawned`, `summonsSkipped`, `rushes`, `cancels`.
- `StageSystem`: expose `currentMaxAlive()` from the same row and time the Spawner uses (`frameStartMs`, Spawner.ts ~43), so the two never disagree on a row boundary. No StageSystem → BossSkillSystem link (StageSystem is built first): step 1 already hides the telegraph once the boss is inactive (stage clear); `GameScene.jumpToStage` calls `bossSkills.reset()` (the hook runs while the loop sleeps, so `state().telegraphs` would be stale); restart builds new systems.
- Fusion (`rules/fusion.ts`: `FuseCandidate` gains `summoned`, the candidate filter skips it) (summons never fuse, like `fromEvent`).
- `CombatSystem`:
  - split `onEnemyContact`'s tail into `private landContactHit(enemy, baseDamage)` (hit window, Counter Attack block, `contactDamage` cuts, `tryDamage`, shake, sound, outcome, reflect); `onEnemyContact` skips the boss while `isDashing(boss.brain)`; new `bossSkillHit(enemy, baseDamage)` = `landContactHit` with `contactDamageMultiplier` applied like `onEnemyContact` (weakened cuts the rush too; no status gate: a stun cancels the rush before it can hit).
  - `damageEnemy`: for the boss, `amount *= bossDamageTakenFactor(brain, nowMs, MAGIC_SKILL_IDS.has(tallyKey))` before vulnerable/crit.
- `feel/TelegraphSystem.ts` (new): pool of 8 images (`registerPool('telegraphs')`, constructed in GameScene **before** `this.skills.registerPools()`, right after `ChargeLookSystem`: the cast circle and call-out must stay the last two pools; existing `state().pools` comparisons that list every pool gain `telegraphs`, list them in the report), depth −0.5 (under enemies, above the ground), red `0xff3030` alpha 0.35; `showLine(x, y, angle, length, width): slot` (`launchBand` texture, origin (0, 0.5), display size length × width), `showCircle`/`showRing` stubs are **not** added yet (16b adds them); `hide(slot)`, `hideAll()`, `activeList()` for tests (scan, tests only). First free slot; a full pool returns -1 and the skill still runs (logged in state as `telegraphSkipped`; never expected with one boss).
- `feel/BossLooks.ts` (new, render only, POST_UPDATE like status looks): one glow image (`TEXTURE_KEYS.bonusGlow`, as TimedBonuses uses; no pool registration) behind the boss: gold pulse during a shell telegraph, steady gold while the shell is up; red pulse during the Power Up telegraph; hidden otherwise. A separate image, so it never fights the hit-flash / status tint.
- `GameScene`: construct `TelegraphSystem`, `BossLooks`, `BossSkillSystem`; the update call above followed by `if (this.runEnded) return;` (a lethal rush stops the frame like every other hit source); reset on restart.
- `debug/testApi`: `state().boss` gains `type` (def id), `state`, `skill`, `shell`, `phase`, `speed` (`def.speed × bossSpeedFactor`, no enrage or status), `startedAtMs`, `actStartedAtMs` (run ms the last act started), `readyAtMs` (`Record<skillId, ms>`); `state().stage.maxAlive` (StageSystem `currentMaxAlive()`); `state().telegraphs` (`activeList()`: shape, x, y, angle, length, width); `state().bossSummons` (`alive` by pool scan of `summoned`, `spawned`, `skipped`). `spawn('goldenThiefBug', 1, at, { hp })` works through the generalised `spawnAt`. New hook `__test.setBossSkills(ids | null)`: only the listed skill ids can be picked (null = all, `[]` = none; survives until the next call, applied as a mask in the brain's pick; owner approval needed, CLAUDE.md hook list updated). AC-3 and AC-4 e2e use it to isolate the shell and the brood.
- Bench: scenario `goldenThiefBug` in `scripts/bench.mjs`, `src/debug/bench.ts` and its type in `debug/testApi/types.ts` = standard field + GTB spawned at 300 px at the start of the timed part. Log in `docs/perf.md`, noting the 300-walker field leaves no summon room, so summons are not measured.

### Order of work
data (1–4) → `bossMachine` + unit tests green → Enemy/EnemySystem/EnemyMotion boss hooks → TelegraphSystem, BossLooks → BossSkillSystem + Combat changes → StageSystem stage-1 boss id and resets → testApi → fix existing boss tests that relied on the stage 1 boss being a plain chaser, plus `tests/unit/data/stages.test.ts` (~69, expects every `bossId` `'boss'`) (list them in the report; assertions change only with owner approval) → bench scenario → `npm run verify`.

### Hot path
`stepBoss`, `setBossVelocity`, the rush check and `damageEnemy`'s factor allocate nothing. `BossInput` and scratch vectors are preallocated. The pool scans (`summonedAlive`, `activeList`) run only at a summon act or in tests.

## Report
**Status:** DONE · **Date:** 2026-12-10

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/data/bosses.test.ts (15), tests/unit/enemies/bossMachine.test.ts (~56) "AC-1: ..." | pass |
| AC-2 | tests/e2e/goldenThiefBug.spec.ts "AC-2: ..." (telegraph, dash 300 px + 18.75 HP, sidestep) | pass |
| AC-3 | goldenThiefBug.spec.ts "AC-3: ..." (Fire Bolt 25 %, Bash 100 %); gold glow | pass; manual: glow seen by QA |
| AC-4 | goldenThiefBug.spec.ts "AC-4: ..." (6 on the circle, 2 + 4 skipped, cap 18) | pass; ring look not checked by eye |
| AC-5 | goldenThiefBug.spec.ts "AC-5: ..." + "AC-5 (review): ..." (phase 2, Power Up, cooldowns, stun cancels, knockback, stage 2 chaser, brain reset, setBossSkills validation, recover push) | pass |
| AC-6 | goldenThiefBug.spec.ts "AC-6: ..."; looks manual / QA; bench + balance logged | pass; QA confirmed band, glow, flash, GTB look |

**Done vs plan:** gold tint from an optional `ENEMY_ART.tint` in `Enemy.spawn` (not in `spawnAt`); the `setBossSkills` mask lives on the brain (`skillMask`); an act always lasts at least one `stepBoss` call; `currentMaxAlive(tickedFrames)`; the brain is reset in `EnemySystem.kill()` for the boss slot (covers kill, stage clear, setStage, recycle).
**Problems:** critic: 6 MAJOR (types in data, hpFraction base, rush hit on whole segment, picks while stunned, pool order, test isolation) fixed in the plan, new hook `setBossSkills` (owner). Verify after implementation: 6 e2e + typecheck/lint failures all in tests; owner approved the test changes (see decisions 2026-12-10). Bench GTB scenario first measured an empty field (boss killed → stage clear); fixed with bench HP. Review (high): 7 nits, all fixed with 4 regression tests (stale boss state, unknown skill ids, push in recover, facing; plus glow hide on setStage, comments).
**Open:** QA MINOR: the red telegraph band and Power Up glow are low-contrast on the culvert ground (alpha 0.35; consider an outline, phase 40 looks). Not verified by eye: brood ring, shell pulse vs steady, enrage × Power Up in motion, the exact lethal-rush frame. The facing test cannot tell a locked from a live direction (guard only). No Knight bot kills the GTB by 5:00; circling seed 2 dies 4:10 (phase 45).
