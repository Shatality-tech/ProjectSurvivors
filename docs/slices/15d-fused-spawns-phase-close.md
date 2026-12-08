# Slice 15d: fused spawns at the alive cap, phase 15 close

Phase 15, last slice (split in [15-stage-engine-prontera-culvert.md](15-stage-engine-prontera-culvert.md)). Source: proposal P8 ([genre-research.md](../genre-research.md)), [ro-migration.md](../ro-migration.md) §item 15.

## Goal

A spawn that comes due while the wave row's max alive is reached is no longer dropped: it folds into an existing enemy of the same kind (+HP, slightly bigger, more XP), up to a limit, so late-stage pressure grows without more bodies. Then close phase 15 (bench, soak, balance check).

## Rules (numbers go to design-numbers.md §4)

- **When:** in `Spawner.update`, a due spawn with spawning on, not in the clear phase, and `activeCount() >= row.maxAlive`. Today that spawn is dropped with no RNG draw.
- **Kind:** the role is rolled as for a normal spawn (sole type → no roll), but on a **new stream `fusions` (index 7)**, so the `spawns` sequence stays exactly as today and existing seeded tests and balance runs below the cap don't move.
- **Target:** among active **regular** enemies of that enemy id with fewer than **4** fuses, the one **farthest from the player** (ties: lowest pool index). The boss and the elite never fuse. No target → the spawn is dropped (as today).
- **Effect per fuse** (fuse count `n` after the fuse, 1..4): HP and max HP + **half** the base type's HP (`hpPerFuse` 0.5, owner 2026-12-08 after balance.spec; current HP keeps its damage taken; every roster HP is even, so values stay whole), scale `1 + 0.08 × n` (×1.32 at 4), hit radius scaled the same, gem XP `(n + 1) ×` the base XP (stage `gemXpScale` still applies at the drop). Speed and contact damage unchanged. No tint.
- **Kill:** one kill, one gem with the summed XP, one 1 % pickup roll (unchanged).
- **Recycle** (beyond 900 px): back on the ring at its fused full HP, keeping fuses and scale.
- **New life:** the next `spawn` of that pool slot resets fuses to 0 (scale 1, base def).
- Fusions are not counted as spawns.

## Acceptance criteria

- **AC-1 (fuse at cap):** Given stage 1 at stage time 0:00–0:30 (cap 20, walkers only), invincible, 20 walkers alive, When the next spawn comes due, Then `state().enemies` stays 20, the walker farthest from the player has `fuses` 1, HP + half the walker base HP (+5), max HP likewise, scale 1.08, and `state().fusions.total` is 1.
- **AC-2 (limit and drop):** Unit: `pickFuseTarget` skips candidates with 4 fuses and returns -1 when every same-kind candidate is at 4 (the spawn is then dropped); `buildFusedTable` gives n = 0..4 with hp × (1 + 0.5 n), xp × (n + 1) and radius × (1 + 0.08 n), n = 0 being the base itself. E2E: after a seeded 2:30 Knight run (same test checks the AC-5 elite) with spawning on, `fusions.maxFuses` ≤ 4 and every `enemyList` entry has `fuses` ≤ 4.
- **AC-3 (determinism, `spawns` untouched):** Given seed 1 with spawning on, When two fresh page loads (restarts don't reseed) step the same 1:30 of stage time, Then `fusions.total` is > 0 and equal in both, and the enemy lists are equal; and the type roll at the cap draws from stream `fusions` (unit: `rng` stream index 7 is fixed and distinct; the target rule `pickFuseTarget` is pure: farthest, tie lowest index, skips at-limit and other ids).
- **AC-4 (kill reward and recycle):** Given a walker with 2 fuses, When it dies, Then one gem worth 3 × the walker gem XP (× `gemXpScale`) drops and `kills` grows by 1; Given a fused walker moved beyond 900 px, When it is recycled, Then its HP is its fused def HP (base HP × (1 + 0.5 × fuses); the setup spawns it without an HP override, as recycle restores `def.hp`) and it keeps its fuses and scale.
- **AC-5 (who never fuses):** Given the cap reached, When spawning is off (`setSpawning(false)`), or during the stage clear phase (by construction: `Spawner.update` returns before the fuse code; not e2e-tested, no hook enters 'clear' without a boss kill), Then no fuse happens; the boss and the elite never gain fuses (the target scan covers only regular slots; unit: a candidate past `count` is never picked); a pool slot that dies and respawns starts with 0 fuses and scale 1.
- **AC-6 (phase close):** `npm run bench` p95 ≤ 12 ms and no worse than the last perf.md entry (logged in perf.md); `npm run test:soak` green; balance bot (Knight, circle and roam, seeds 1–2): report level-8 time, fusions total and survival; phase 15 "Done when" target level 8 by the stage 1 boss (4:00) ± 1 min.

## Test plan

| AC | Unit | E2E | Manual |
|---|---|---|---|
| AC-1 | — | `fusedSpawns.spec` (spawn 20 walkers at known distances via `spawn`, step to the next due spawn) | QA: fused walkers look bigger, not jarring |
| AC-2 | `enemies/fusion.test.ts` (fused def table, limit) | `fusedSpawns.spec` | — |
| AC-3 | `fusion.test.ts` (`pickFuseTarget`), `shared/rng.test.ts` (stream index) | `fusedSpawns.spec` (two seeded runs) | — |
| AC-4 | — | `fusedSpawns.spec` | — |
| AC-5 | — | `fusedSpawns.spec` | — |
| AC-6 | — | soak | bench + balance runs, logged in perf.md / decisions.md |

`state()` additions: `fusions: { total: number; alive: number; maxFuses: number }` (fusions this run, fused enemies alive, largest fuse count alive) and `fuses` + `scale` + `maxHp` on each `enemyList` entry.

## Out of scope

A fused look beyond scale (a tint, a number badge, a merge effect), fusing into the elite or boss, per-stage fuse limits, Knight balance changes (phase 45), new wave behaviours (phase 44).

## Open questions

1. **Limit 4 fuses, scale +0.08 each, XP summed** (first guesses; HoT allows 30). With XP summed, the cap no longer throws XP away, so level-ups late in a stage come a bit faster. OK, or keep XP at one enemy's worth so fusion is pure pressure?
2. **Target = farthest same-kind enemy** (usually off screen, so growth rarely pops in the player's face, and recycled ones come back fused). Alternative: the nearest one (pressure where the player is). Farthest proposed.

Owner answers (2026-12-08, spec approved as proposed): limit 4, scale +0.08 per fuse, XP summed; target the farthest same-kind enemy. Amendment (owner, 2026-12-08): each fuse adds half the base HP, not the full base HP, because with full HP balance.spec (slice 09 AC-3) missed its 2:20 level-up (gaps before 15d: 15.8, 14.9, 32.9, 32.2, 44.9 s, then 9.5 s; with full-HP fusion a 54.5 s trailing gap).

## Implementation plan

**Order:** data + rules (with unit tests) → Enemy → EnemyFusion + EnemySystem → Spawner → rng → test state → balance probe → bench / soak / balance runs → docs.

1. **`src/data/enemies.ts`**: `FUSION_TUNING = { maxFuses: 4, scalePerFuse: 0.08, hpPerFuse: 0.5 } as const` with a doc comment (design-numbers §4).
2. **`src/enemies/rules/fusion.ts`** (new, pure, no Phaser, no `data/`):
   - `fusedScale(fuses: number, scalePerFuse: number): number` → `1 + scalePerFuse × fuses`.
   - `buildFusedTable<T extends { hp: number; xp: number; radius: number }>(base: T, tuning: { maxFuses: number; scalePerFuse: number; hpPerFuse: number }): T[]` → index n = 0..maxFuses; index 0 is `base` itself, n ≥ 1 is `{ ...base, hp × (1 + hpPerFuse × n), xp × (n + 1), radius × fusedScale(n) }`. Called at construction only.
   - `interface FuseCandidate { readonly active: boolean; readonly fuses: number; readonly x: number; readonly y: number; readonly def: { readonly id: string } }` (an `Enemy` satisfies it structurally).
   - `pickFuseTarget(candidates: readonly FuseCandidate[], count: number, query: FuseQuery): number` where `FuseQuery = { enemyId: string; maxFuses: number; fromX: number; fromY: number }` (a scratch object reused by the caller, never allocated per call). Scans indices `0..count-1`; skips inactive, other ids, `fuses >= maxFuses`; keeps the largest squared distance with strict `>` (ties → lowest index). Returns the index or -1. No allocation.
3. **`src/enemies/Enemy.ts`**: field `fuses = 0` (doc: merges this life, 0..4), reset in `spawn` (spawn already resets scale and def). Method `fuse(fusedDef: EnemyDef, scale: number, baseHp: number): void`: `hp += baseHp`, `maxHp += baseHp`, `fuses++`, `def = fusedDef`, `setScale(scale)` (Arcade rescales the collision circle from the sprite scale via `halfWidth`, floored; hit checks read `def.radius`, same as `makeElite`). Comment: `StrikeLaunch` caches `def.radius` at launch, so an enemy fused mid-launch keeps its old radius for that launch (accepted). Update the `maxHp` doc: start HP plus the HP added by fuses.
4. **`src/enemies/EnemyFusion.ts`** (new, keeps EnemySystem from growing past its size): class `EnemyFusion` built by EnemySystem with the members array, the regular pool size and the player.
   - constructor precomputes `fusedDefs: Record<EnemyId, EnemyDef[]>` with `buildFusedTable(ENEMIES[id], …)` per id, once per run. Indexing gives `EnemyDef | undefined` (`noUncheckedIndexedAccess`): guard (skip the fuse) rather than `!`.
   - `fuseInto(id: EnemyId): boolean`: fills the scratch `FuseQuery` (player x/y), `pickFuseTarget(members, regularPoolSize, query)`; -1 → false; else `enemy.fuse(fusedDefs[id][enemy.fuses + 1], fusedScale(enemy.fuses + 1, …), ENEMIES[id].hp × hpPerFuse)`, `total++`, true.
   - `total` (fusions this run), `aliveCount()` and `maxFusesAlive()` (scan regular slots; test state only).
   - EnemySystem: `readonly fusion: EnemyFusion` created in its constructor after the pool. Recycle needs no change: `enemy.hp = enemy.def.hp` already restores the fused full HP because the fused def carries hp × (1 + 0.5 n); the fuse count and scale stay. Gem XP needs no change: `CombatSystem` reads `enemy.def.xp` (× `gemXpScale`).
5. **`src/enemies/Spawner.ts`**: in the due loop, `if (!isSpawningEnabled()) continue;` then, when `activeCount() >= row.maxAlive`: role = `soleType(row.mix) ?? pickWeighted(row.mix, gameRng('fusions').float(0, 100))`, `this.enemies.fusion.fuseInto(stage.def.roster[role])`, `continue`. Below the cap: unchanged (`spawns` stream). Update the method doc (draw order, fusions on their own stream).
6. **`src/shared/rng.ts`**: `RngStream` + `'fusions'`, `STREAM_INDEX.fusions = 7` with a doc line.
7. **Test state** (`src/debug/testApi/types.ts`, `state/buildState.ts`, `src/enemies/enemyQueries.ts`): `fusions: { total; alive; maxFuses }` (zeros before ready); `activeEnemyList` entries gain `fuses`, `scale` (`enemy.scaleX`), `maxHp`. No new hook: tests set up the cap with `spawn` + `setSpawning` and seeded stepping.
8. **`scripts/balance-probe.mjs`**: add `fusions` (state total) to the summary line.
9. **Docs**: design-numbers §4 (fusion rule and numbers), code-overview (`enemies/` rows: EnemyFusion, rules/fusion, Spawner at the cap; `shared/rng` streams), decisions, roadmap (phase 15 closed, Next = phase 44), perf.md (bench), ro-migration item 15 marked built.

**E2E setup hint (for test-author):** AC-1's expected target comes from the `enemyList` snapshot on the frame just before `fusions.total` changes (farthest from the player, ties lowest list index), not from the setup distances (walkers chase and separate). AC-3 uses two page loads.  `?test=1&seed=1&class=knight`, `setInvincible(true)`, `setSkills(false)`, `setSpawning(false)`, `spawn` 20 walkers (roster id of the culvert walker role) at known distances, `setMove` none, then `setSpawning(true)` and step to the next due spawn (1 s at 1.0/s, accumulator dependent: step frame by frame until `fusions.total` changes, bounded). AC-4 recycle: fuse, then move the fused enemy beyond 900 px via `setMove` on the player or a far `spawn` + fuse target; test-author picks the simplest within existing hooks and reports any hook it needs.

**Risks:** once a fuse happens, fused enemies live longer, the field sits at the cap more often, and later `spawns` draws shift; existing e2e that reach the cap with spawning on (`balance.spec` slice 09 AC-3 level 5–7 at 2:30, soak, any long seeded `step` spec) can move. The implementer records which specs change, with before/after values; any changed expectation is an intended test change for owner approval, never a silent edit. Performance: one ≤150-slot scan per fused spawn (≤ 7.5/s), no allocation.

## Report
**Status:** DONE · **Date:** 2026-12-08

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/e2e/fusedSpawns.spec.ts "AC-1: …" (2 tests) | pass |
| AC-2 | tests/unit/enemies/fusion.test.ts, tests/unit/data/fusionTuning.test.ts, fusedSpawns.spec "AC-2: …" (2:30 run; 2 walkers saturated at 4) | pass |
| AC-3 | fusion.test.ts `pickFuseTarget`, tests/unit/shared/fusionStream.test.ts, fusedSpawns.spec "AC-3: …" (two page loads, 1:30, total > 0) | pass |
| AC-4 | fusedSpawns.spec "AC-4: …" (kill gem 3×, recycle at fused def HP) | pass |
| AC-5 | fusedSpawns.spec "AC-5: …" (spawning off, elite, respawn reset); clear phase by construction | pass |
| AC-6 | bench, soak, balance bot (manual) | bench p95 1.3–2.2 ms; soak 3 passed; balance below |

**Done vs plan:** as planned, plus owner amendment hpPerFuse 0.5 (`buildFusedTable(base, tuning)`); `EnemyListEntry` type exported from `enemyQueries.ts`.
**Problems:** critic: AC-2 not settable with hooks, AC-3 needs page loads, AC-1 target from a snapshot → spec fixed. Full-HP fuses broke balance.spec slice 09 AC-3 (54.5 s gap; baseline 44.9 s) → owner chose half HP (now 40.2 s). AC-2 drop e2e outlived the 30 s cap window → rewritten with 2 walkers. statusLooks AC-6 golden failed on new enemyList fields → owner-approved projection to {type, x, y, hp}. One full verify broken by an overlapping agent run (shared preview server killed) → re-run clean: 1941 unit, 1129 e2e passed. Review (high): 7 minor; stale comment, casts, probe boss maxHp, test casts fixed.
**Open:** balance: circling Knight bots 0 fusions (died 3:35 L8, 4:11 L10); roaming seed 1 43 fusions, L8 at 4:00; roaming seed 2 399 fusions, L6 at 4:00 and 5:00, 540 kills, 1053 XP uncollected (before: L7 / L9, 653 kills) — owner to judge, phase 45. Pre-existing: an enemy spawned with an HP override recycles to `def.hp`, not `maxHp` (now also after a fuse). QA not checked: recycled fused enemy look, status overlay on a fused enemy, stage clear/boss with fused enemies. Bench spawns no wave enemies, so fusion cost is not benched.
