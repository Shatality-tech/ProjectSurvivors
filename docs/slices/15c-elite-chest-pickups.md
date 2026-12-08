# Slice 15c: elite, chest, pickups

Phase 15 ([roadmap](../roadmap.md), World I), split in [15-stage-engine-prontera-culvert.md](15-stage-engine-prontera-culvert.md). Design: [ro-migration.md](../ro-migration.md) §5 item 12, [genre-research.md](../genre-research.md) P4, decision 2026-12-03 (gem vacuum, Battle Manual).

## Goal

Each stage gets one elite at stage time 2:00 that drops a treasure chest (one free upgrade pick plus a pickup). Floor pickups (Red Potion, Yggdrasil Berry, Awakening Potion, Battle Manual, a gem vacuum) drop from the chest and, rarely, from regular kills.

## Acceptance criteria

- **AC-1 (elite).** Given any stage, when `stageMs` reaches 120000, then exactly one elite spawns on the spawn ring: the stage's brute (stage 1: Thief Bug Male) with HP ×8, sprite scale ×1.5 and a gold tint, same speed and contact damage. It spawns even when the max-alive cap is full, is never recycled for distance (it is moved back onto the spawn ring instead, as the boss), drops no gem and counts as a kill. `state().elite` is `{ spawned: true, alive: true, hp, maxHp }` while it lives, `alive: false` after its death; it resets to `spawned: false` on the next stage and on `setStage(n)`. Only one elite per stage, even if the stage lasts past 2:00 again.
- **AC-2 (chest).** Given the elite dies at (x, y), then a chest lies at (x, y) (`state().chests` lists `{ x, y }`). When the player's centre comes within player radius + 14 px of it, the chest is removed, the run pauses and the level-up overlay opens titled "Treasure chest" with the same draw as a level-up (3 cards, plus the evolution card if one is ready; reroll and banish usable). Picking applies the card as on a level-up, but the level, XP and stat points stay unchanged and the stat row is hidden. On opening, one pickup rolled from the pickup table drops 40 px below the chest spot. If level-ups are pending when the chest opens, the chest pick comes after them in the same overlay sequence.
- **AC-3 (pickup effects).** Given a pickup on the field, when the player's centre comes within player radius + 8 px, it is collected and removed: **Red Potion** +30 HP (capped at max HP); **Yggdrasil Berry** HP to max; **Awakening Potion** every active skill's cooldown ×0.75 for 10000 ms; **Battle Manual** gem XP ×1.5 for 30000 ms (applied after INT, floored to an integer per frame's gem sum, as INT); **gem vacuum** every active gem flies to the player (as if inside the pickup radius). Collecting Awakening or Battle Manual again while active resets its timer to the full length (no stacking). Both timers run on the run clock (stop while paused) and survive a stage transition. `state().pickupBuffs` is `{ awakeningMs, battleManualMs }` (ms left, 0 when off).
- **AC-4 (drops and determinism).** Each regular-enemy kill (not the boss, not the elite) rolls a 1 % pickup drop on a new seeded stream `pickups` (next fixed index); the dropped kind is drawn from the weights Red Potion 50, Awakening Potion 15, Battle Manual 15, gem vacuum 12, Yggdrasil Berry 8 (the chest uses the same table). Pickups and chests are pooled (24 pickups, 4 chests); a drop past the cap is skipped. Pickups and chests never despawn by time. Two runs with the same seed and inputs drop the same pickups at the same places; draws on the other streams are unchanged (same enemies, cards, crits as before this slice, as long as no pickup is collected).
- **AC-5 (transition, hooks).** On a stage clear, pickups, chests and pickup timers stay (enemies and gems are cleared as today). `setStage(n)` releases every pickup and chest and resets the elite. New hook `__test.dropPickup(kind, x, y)` drops a pickup (kinds `redPotion`, `yggdrasilBerry`, `awakeningPotion`, `battleManual`, `gemVacuum`) or a chest (`chest`) through the same path as a real drop; `state().pickups` lists `{ kind, x, y }`.
- **AC-6 (looks, feedback).** Pickups and the chest use temporary generated textures (no new asset files): a red vial, a green berry, a blue vial, a brown book, a cyan swirl for the vacuum, a brown-gold chest; the elite has the gold tint. Collecting a pickup shows its name as a call-out ("Red Potion", "Yggdrasil Berry", "Awakening Potion", "Battle Manual", "Gem vacuum") and plays the existing `pickup` sound; the HUD shows active timers as `Awakening 7s · Manual 24s` (rounded up, hidden when none). Real RO item art comes with phase 40.

## Test plan

| AC | Unit | E2E | Manual / QA |
|---|---|---|---|
| AC-1 | elite timing rule (spawn once at 120000 per stage), elite stats from the roster brute | `elite.spec`: step to 2:00, elite in `state()`, HP ×8, full cap still spawns, no gem, stage reset | gold tint, size |
| AC-2 | chest pick flow in the progression rules (no level / XP / point change, queued after pending levels) | `chest.spec`: kill the elite (or `dropPickup('chest')`), walk in, overlay title, pick, level / XP / points unchanged, pickup dropped | overlay title, no stat row |
| AC-3 | pickup effect rules (heal cap, timers refresh, cooldown factor, XP factor flooring) | `pickups.spec`: each kind via `dropPickup` + `setMove`, `state()` HP, timers, cooldown, XP gain, gems homing | |
| AC-4 | drop roll (1 %, weights, stream), pool cap | same-seed run drops identical `state().pickups`; other stream draws unchanged | |
| AC-5 | | stage clear keeps pickups and timers, `setStage` clears | |
| AC-6 | HUD timer text | call-out text in `state()` | looks of each pickup and the chest |

## Out of scope

Elite modifiers (Swift, Giant, Armored, Summoner) and a second elite at 3:30 from stage 2 on (genre P4; later, with phase 44 behaviours or phase 45 balance); the MVP chest and cards (phase 16); a pickup magnet (pickups are walked over); breakable props; real item art and a chest-open sound (phase 40); fused spawns, bench, soak (15d); balance of drop rates beyond these first guesses.

## Open questions (proposed answers)

1. **Elite = the stage's brute** ×8 HP, ×1.5 size, gold tint, no modifier yet. OK?
2. **Chest = a level-up pick** (same cards and evolution card, reroll/banish allowed, no stat point), not an auto-granted random upgrade as in VS. Keeps one card flow and lets the chest hand out a ready evolution. OK?
3. **Drop rate 1 % per regular kill** (~5–8 pickups in a 5 min run at today's kill counts) and the weights above. OK?
4. **Battle Manual ×1.5 XP for 30 s; Awakening ×0.75 cooldowns for 10 s.** RO's Battle Manual is +50 % EXP for 30 min, so the factor matches. OK?
5. **Gem vacuum name:** RO has no gem vacuum item; plain "Gem vacuum" for now, an RO-flavoured name (or item art) can come in phase 40. OK?
6. **Stage clear keeps pickups and chests** (they're rewards the player earned), while `setStage` clears everything as today. OK?

**Approved 2026-12-08** (spec and proposed answers 1–6 as written).

## Implementation plan

**Plan approved 2026-12-08** (critic applied; status tint over gold, chest plays the level-up sound).

### Data
- `data/pickups.ts` (new): `PickupKind = 'redPotion' | 'yggdrasilBerry' | 'awakeningPotion' | 'battleManual' | 'gemVacuum'`; `PICKUPS: Record<PickupKind, { name, weight, texture }>` (weights 50 / 8 / 15 / 15 / 12; names as AC-6); `PICKUP_TUNING = { killDropChance: 0.01, redPotionHeal: 30, awakeningMs: 10000, awakeningCooldownScale: 0.75, battleManualMs: 30000, battleManualXpBonus: 0.5, pickupRadius: 8, chestRadius: 14, chestPickupOffsetY: 40, pickupPoolSize: 24, chestPoolSize: 4 }`; `ELITE_TUNING = { atStageMs: 120000, hpFactor: 8, scale: 1.5, tint: 0xffc83c }`.
- `data/stages.ts`: no new field; the elite is `roster.brute` and the timing comes from `ELITE_TUNING` (same for every stage).
- `shared/rng.ts`: streams `pickups: 5` (kill roll, kind draw) and `elites: 6` (elite ring angle and its recycle angle), so the `spawns` sequence is untouched by the elite.

### Pure rules
- `progression/rules/pickups.ts` (new, no `data/` import, numbers as arguments):
  - `rollKillDrop(roll: number, chance: number): boolean` (`roll < chance`).
  - `pickKind(weights: readonly { kind, weight }[], roll: number): PickupKind` (cumulative; roll in [0,1)).
  - `PickupTimers` class: `awakeningEndMs`, `battleManualEndMs`; `start(kind, nowMs, durationMs)` sets end = now + duration (refresh, no stack); `remainingMs(kind, nowMs)`; `isActive(kind, nowMs)`. Run-clock ms only (pause stops it because the clock stops).
  - `healAmount(kind, hp, maxHp, potionHeal): number` (Red Potion min(30, max − hp), Berry max − hp, others 0).
- `run/rules/stageFlow.ts`: `StageProgress.eliteSpawned`, reset next to `bossSpawned` in `createStageProgress`, `jumpTo` and `advanceTransition`'s `'loadNext'` branch; `isEliteDue(progress, stageMs, eliteAtMs, spawningEnabled)` = not spawned, spawning enabled, transition not `'clear'`, time reached. Unlike the boss, the elite respects `setSpawning(false)` (it ignores only the alive cap), so existing e2e specs with spawning off never meet it.
- `ui/rules/hudText.ts`: `pickupTimersText(awakeningSeconds, battleManualSeconds): string` → `Awakening 7s · Manual 24s`, parts omitted at 0, `''` when both 0; plus `secondsLeft(ms)` (rounded up). The HUD caches the two whole-second values and calls `setText` only when one changes (no string per frame).

### Enemies (elite slot)
- `EnemySystem`: a second reserved member after the boss slot (`poolSize + 2` members; boss stays at index `poolSize`, elite at `poolSize + 1`; update the constructor check). `spawnElite(id, hpFactor, scale, tint): Enemy | null` spawns on the ring with an angle from `gameRng('elites')`, null while the elite lives; `eliteAlive()`, `get elite()`, `eliteSpawns`. In `update`, the elite's recycle keeps its HP (like the boss) and draws its angle from `elites`. `activeCount` / `activeRegularAt` / `state().enemyList` stay regular-only. `registerPool({ name: 'elite' })`.
- `Enemy.spawn`: `setScale(1)` **before** `setCircle(def.radius, unscaledOffset, unscaledOffset)` (as today); `spawnElite` then calls `setScale(scale)` only: Arcade's `updateBounds` rescales `width` / `halfWidth` (what collision reads, `World.js`) from the sprite scale, so the collision body is ×1.5 without passing a scaled radius (that would scale twice). New fields, reset on every spawn: `isElite`, `maxHp` (spawn HP; `def.hp × 8` for the elite), `hitRadius` (`def.radius`, elite `def.radius × scale`), `baseTint` (null, elite gold). Every gameplay read of `enemy.def.radius` for hit checks switches to `enemy.hitRadius` (`skills/rules/cone.ts`, `line.ts`, `strike.ts`, `OrbitBlades.ts`, `BoomerangThrower.ts`, `StrikeLaunch.ts`, `tauntPull.ts`, `CombatSystem.ts` damage-number offset; grep `def.radius` for the rest). `Enemy.restoreTint()` = `baseTint === null ? clearTint() : setTint(baseTint)`; `StatusLookSystem` and `FeelSystem` call it instead of `clearTint()`, so a status tint or hit flash shows over gold and gold comes back after.
- `spawnElite` takes the elite slot directly (never `spawnAt(brute)`, which would take a regular slot).
- Test-state lists (`debug/testApi/state/statusState.ts`, `statusLookState.ts`) loop the regular slots `0..totalCount()-1` only, then add the boss and the elite as named entries (`statuses.elite`, `looks.elite`), so lists keep `enemyList` order.
- `CombatSystem.damageEnemy` kill branch: boss → `onBossKilled()` (as today); elite → `onEliteKilled(deathX, deathY)` (new part, no gem, kill counted, `kill` sound); regular → gem drop as today, then `onRegularKilled(deathX, deathY)` (new part: the kill pickup roll). Damage numbers use the normal tint for the elite.

### Pickups and chests (Phaser)
- `progression/Pickup.ts` (new): pooled body-less `Image` (as `Gem`): `kind: PickupKind | 'chest'`, `drop(kind, x, y)`, `release()` (setActive/Visible false).
- `progression/PickupSystem.ts` (new): two pools (24 pickups, 4 chests, pre-created like `GemSystem`, registered as pools `pickups` / `chests`). `drop(kind, x, y)` (also `'chest'`) skips when the pool is full. `rollKillDrop(x, y)`: one `pickups` draw for the 1 % roll and, on a hit, a second for the kind. `collect(): void` after physics, only while `isPickupEnabled()`: a touched chest is released and `onChestOpened(x, y)` is called (drops a rolled pickup at (x, y + 40), then asks GameScene to queue a chest pick); a touched pickup is released and `applyPickup(kind)` is called. `releaseAll()` for `setStage`. No allocation in `collect` (index loops).
- Pickup effects live in GameScene's `applyPickup(kind)` (it owns the player, gems, loadout and XP): heal via `player.health.heal(healAmount(...))`; Berry heals max − hp; Awakening `timers.start` + `skills.loadout.setPickupCooldownScale(0.75)`; Battle Manual `timers.start`; vacuum `gems.attractAll()`; then the call-out `skills.castLooks.showText(name)` and `playSfx('pickup')`. Each run frame `PickupTimers` ending turns the cooldown scale back to 1 (check in `update` after the clock: `!isActive('awakeningPotion') && scaleOn`).
- `GemSystem.attractAll()`: sets `attracted = true` on every active gem.
- `SkillLoadout.setPickupCooldownScale(scale)`: stored factor multiplied into `applyGateScale` (`nextFireScale(...) × pickupScale`) only for skills with `plain.cooldownMs > 0` (proc skills' `MIN_GATE_MS` gates stay), applied to every owned skill and new skills. Same next-fire semantics as Frenzy, the intended reading of "cooldown ×0.75 for 10 s": a fire inside the window gets a 25 % shorter gate; a gate already running keeps its length, and a gate started at 9.9 s keeps ×0.75 after the timer ends. Frenzy 0.7 × 0.75 stays in (0, 1].
- Battle Manual XP: a second `XpGain` (`manualXpGain`, bonus 0.5) in GameScene; `creditGemXp` applies INT first, then the manual gain while active (the stage clear's credit goes through the same path). The `grantXp` hook is not boosted.
- Temporary looks: 6 generated textures in `art/generatedTextures.ts` (16 px vials / berry / book / swirl, 24 px chest), keys in `shared/textureKeys.ts`. No asset files.

### Chest pick (progression + overlay)
- `ProgressionSystem.pendingChestPicks` and `queueChestPick()`: increments, rolls the cards if none are showing. `choose / reroll / banish` treat "a pick is open" as `pendingLevelUps + pendingChestPicks > 0`; `choose` decrements `pendingLevelUps` first, then `pendingChestPicks` (so pending levels come first, AC-2). `get isChestPick(): boolean` = `pendingLevelUps === 0 && pendingChestPicks > 0`. No XP, level or stat point change. Same draw path (`roll()`), so the evolution card shows when ready.
- `GameScene.openChest()`: `progression.queueChestPick()`, then `pauseRun('levelUp')` unless already paused for `levelUp` (then emit `choices-changed`); `resumeRun` re-opens on `pendingLevelUps + pendingChestPicks > 0`.
- `LevelUpScene`: heading `Treasure chest` when `isChestPick` (the banish heading still wins while banish is armed), else as today; during a chest pick the stat row is not shown and its keys 5–0 do nothing (toggle visibility and input on `choices-changed`), and `GameScene.spendStat` returns false while `progression.isChestPick` (the `spendStat` hook too). Opening a chest plays the `levelUp` sound through `pauseRun('levelUp')` (accepted; a chest sound comes with phase 40).

### Stage engine
- `StageSystem.update`: after the boss check, `isEliteDue` → `eliteSpawned = true; enemies.spawnElite(def.roster.brute, ...)` (spawns regardless of the spawning flag and cap, like the boss). `eliteSpawned` resets in the rules (above); `beginClear` releases the elite with the field (`enemies.releaseAll` covers every member, the elite slot included). `GameScene.jumpToStage` (the `setStage` path) also calls `pickups.releaseAll()` and resets `PickupTimers` and the cooldown scale (setStage is a clean jump). A stage clear keeps pickups, chests and timers.

### HUD and test API
- `Hud`: one line under the stage name with `pickupTimersText`; hidden when empty.
- `state()`: top-level `elite: { spawned, alive, hp, maxHp, x, y, radius }` (tests use `toMatchObject` for AC-1's shape), `chests: { x, y }[]`, `pickups: { kind, x, y }[]`, `pickupBuffs: { awakeningMs, battleManualMs }`, `levelUp.chest: boolean` (the open pick is a chest pick), `pickupCooldownScale`. Not inside `player` (exact `toEqual`).
- Hook `dropPickup(kind, x, y)` (RangeError for an unknown kind) → `PickupSystem.drop`. Types in `debug/testApi/types.ts`, wiring in `commands.ts`.

### Order of work
1. Data, RNG streams, rules (`pickups.ts`, stageFlow elite, hudText) with unit tests.
2. Elite slot in EnemySystem / Enemy, combat kill branches, StageSystem spawn and resets.
3. PickupSystem + Pickup + textures, `applyPickup`, `attractAll`, cooldown scale, manual XP.
4. Chest pick in ProgressionSystem, GameScene, LevelUpScene.
5. HUD line, `state()` fields, `dropPickup` hook; `npm run verify`.

### Test-plan notes (critic)
- AC-4 "other streams unchanged" is tested on a window before stage 120 s (before the elite exists): after 2:00 the elite draws `crits`, takes kills and its chest draws `upgrades`.
- AC-1 e2e turns spawning on (the elite respects `setSpawning(false)`); it asserts the gold tint through `looks` and that a status tint shows over it.
- AC-3 Awakening e2e checks the next gate's length (`readyAtMs − fire`) after a fire inside the window.

### Risks
- Seeded e2e and soak runs past stage 2:00 now meet the elite (extra enemy, kills, a chest when pickup is on): any assertion that moves is an intended change to report to the owner, never weakened silently. The `elites` stream keeps the `spawns` sequence itself unchanged.
- The 1 % kill roll draws only `pickups`, but a collected pickup changes play (HP, cooldowns, XP), so long same-seed comparisons stay equal only between runs of this build.

### Test-author notes (resolved)
- Elite tint in state: `statuses.looks.elite` shaped like the boss's look entry (`{ tint, ... }` or null); the test also accepts `looks.eliteTint`.
- "Status tint over gold" and the "Treasure chest" title / hidden stat row are manual / QA (`applyStatus` has no elite target; no overlay title field). `levelUp.chest` and `spendStat` → false cover the state side.
- HUD timer line: unit only (`pickupTimersText`), look in QA.
- Battle Manual XP keeps a carry like INT (`XpGain`): two 1-XP gems give 1 + 2.
- Chest evolution card: same `roll()` path as level-ups; covered by existing evolution tests plus QA.

## Report
**Status:** DONE · **Date:** 2026-12-08

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/run/stageFlowElite.test.ts, tests/unit/data/pickups.test.ts, tests/e2e/elite.spec.ts "AC-1: …" | pass; tint/size QA pass |
| AC-2 | tests/unit/progression/chestPick.test.ts, tests/e2e/chest.spec.ts "AC-2: …" | pass; title, hidden stat row, banish heading QA pass |
| AC-3 | tests/unit/progression/pickups.test.ts, tests/e2e/pickups.spec.ts "AC-3: …" | pass |
| AC-4 | tests/unit/progression/pickups.test.ts, tests/unit/shared/pickupStreams.test.ts, tests/e2e/pickupDrops.spec.ts "AC-4: …" | pass ("other streams unchanged" tested before stage 2:00) |
| AC-5 | tests/e2e/pickupDrops.spec.ts, chest.spec.ts "AC-5: …" | pass |
| AC-6 | tests/unit/ui/hudTextPickups.test.ts, tests/e2e/pickups.spec.ts "AC-6: …" | pass; looks QA pass |

**Done vs plan:** elite hit radius is a precomputed scaled elite def per enemy id instead of an `Enemy.hitRadius` field (existing skill rule tests build `{ def: { radius } }`); pickup effects live in a new `progression/PickupEffects.ts`; pickups and chests are collected regardless of the gem pickup switch (test helpers need it); pickup call-outs use their own `CastLooks.showPickupText` (counted, no stat lock).
**Problems:** critic: 1 BLOCKER (gold tint wiped by status looks / hit flash → `baseTint` + `restoreTint`) and 6 MAJOR applied before approval. Implementer: `statusLooks.spec` pool 453 → 456 (elite slot), owner-approved; elite.spec kill test assumed an empty field and an idle player away from the death spot, rewritten by test-author (kiting helper, gem count check). Review (high): elite status overlays unscaled, pickup call-out took the stat lock, timers updated late, `maxHp` default, spread allocation in `makeElite`, dead fields, constant order — all fixed; pickup switch finding kept on purpose (decision logged). One full verify run had a `pause.spec` failure that passed alone and on the final full run (flaky, not related).
**Open:** QA MINOR: a pickup dropped on the player during "Stage clear" collected one step late (cause not confirmed); HUD timer line on narrow windows not checked; status tint over gold not seen on screen (`applyStatus` has no elite target). Not verified: death or blur during a chest pick, chest overlay at 700×900. Ideas added to the roadmap. Drop rates and elite HP are first guesses (balance in phase 45).
