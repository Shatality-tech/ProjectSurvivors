# Slice 15: Status looks, element palette, RO damage numbers (Phase 10, part 2 of 2)

## Goal

Make slice 14's statuses visible the RO way (ice block, stun stars, Zzz, snare, Provoke mark, poison/burn/blind tints), add the element palette to `data/`, and turn damage numbers into RO-style hops, with poison and burn ticks coloured by element. Render only: no physics, run-clock or RNG change, so seeded runs stay identical. Closes phase 10 (bench re-run with looks, `test:soak`).

## Looks

All looks follow the run clock (frozen while paused), follow the enemy every frame, and vanish when the status ends, the enemy dies or is recycled. Generated at boot like today's textures (no new asset files).

| Status | Look (skill-look.md §2, §4) | Slot |
|---|---|---|
| freeze | pale-blue translucent **ice block** encasing the sprite (one texture per enemy draw size: 24, 32, 48 px; the boss is immune) + tint water `light` | body (above the enemy) |
| stun | three small yellow **stars circling** over the head: 4 pre-generated frames, 100 ms each (400 ms cycle) | head |
| sleep | **"Zzz"** over the head, bobbing ±2 px on a 1000 ms sine | head |
| vulnerable | small red **Provoke mark** (angry "!" / vein) over the head | head |
| root | brown **snare ring** at the feet (Ankle Snare) | feet (under the enemy) |
| poison | tint poison `main` (purple-green) | tint |
| burn | tint fire `main` (orange-red) | tint |
| blind | tint shadow `dark` (darkened) | tint |
| slow, weakened, knockback | no look: slow and knockback show as motion; weakened has no RO monster look | – |

- **One head icon** at a time, priority stun > sleep > vulnerable. **One tint**, priority freeze > poison > burn > blind.
- **Hit flash wins**: the 80 ms white flash (slice 10) shows over any status tint; when it ends the status tint returns (today it clears to none).
- Head icons sit with their bottom edge 6 px above the sprite's top (y − draw size / 2, `ENEMY_ART`), so they scale to the boss (a stunned boss shows stars above its 80 px sprite). The snare sits at the sprite's bottom (y + draw size / 2 − 4).

## Damage numbers (RO-style)

- **Hop arc** replaces the linear 30 px rise: vertical offset = −28 px × 4p(1 − p), p = age / 600 ms (peak 28 px above the start at 300 ms, back at the start height at 600 ms when released); horizontal drift 14 px × p, to the right for even spawn order, to the left for odd (no RNG). Fade unchanged (full until 300 ms, 0 at 600 ms). Still drawn at 1:1 font scale (no scale pop: it would blur the bitmap digits).
- **Colours**: skill hits stay white (RO), boss hits yellow `0xffd84a` (slice 10); **poison ticks use poison `main`, burn ticks fire `main`** (also on the boss). `damageEnemy` gets an optional element for this (slice 14 deferred it here).

## Element palette

`src/data/elements.ts`: `ELEMENT_PALETTE: Record<Element, { main; light; dark }>` (24-bit RGB) for the 9 RO elements (skill-look §2): neutral grey-white, fire orange-red, water pale blue-white, wind yellow-white, earth brown, holy white-gold, shadow purple-black, ghost pale violet, poison green-purple. Exact values in the plan; `docs/design-numbers.md` gets a §13.

## Acceptance criteria

Common e2e setup: `/?test=1&seed=1`, `ready`, `setSpawning(false)`, `setSkills(false)`, `setPickup(false)`, player idle at (0, 0), statuses through `__test.applyStatus`. New state: `state().statuses.looks` (below) and `x`, `startX`, `startY`, `ageMs`, `tint` on `state().feel.newest`. Looks update once per frame (after physics), so after an `applyStatus` or `spawn` tests step at least one frame before reading them.

- **AC-1: Element palette.** `ELEMENT_PALETTE` has an entry for every `Element`, each with `main`, `light`, `dark` integers in 0..0xffffff; the 9 `main` colours are distinct; fire `main` is `0xff8a2a` (today's fireball orange) and poison `main` differs from fire `main`.
- **AC-2: Status tints.** Given a walker, when poisoned its tint is poison `main`; burned → fire `main`; blinded → shadow `dark`; frozen → water `light`; poisoned + burned → poison; frozen + poisoned → water `light` (tints read between ticks, e.g. apply + 250 ms, since every tick flashes). Given a poisoned **brute** (50 HP, survives a hit), when a skill hit lands it is drawn with the white flash for 80 ms, then poison `main` again (not none); the same holds after a poison tick's own flash. When the status ends the tint is none. A recycled or respawned enemy has no tint.
- **AC-3: Overlays.** Given a frozen walker, an ice block is shown at its position sized to it (32 px; a brute's 48 px), and it moves with the walker when knocked back. Stun → stars; sleep → Zzz; vulnerable → mark; root → snare; stun + sleep + vulnerable → only stars. A stunned boss shows stars 6 px above its sprite top. Each overlay hides when its status ends, the enemy is killed, or recycled. While paused (level-up held 1000 ms of stepping) the stars' frame and the Zzz offset don't change.
- **AC-4: RO hop.** `damageNumberHop` gives −28 px (±0.5) at 300 ms and is within 0.5 px of 0 at 599 ms (unit). In the game (e2e, readings picked by `newest.ageMs`, never by counting steps: projectile-hit numbers start one frame older than orbit / nova / tick ones): at `ageMs` 300 the number is 28 px (±0.5) above and 7 px (±0.5) sideways from its start; on its last visible frame it is at most 3.1 px above its start; two numbers in a row drift opposite ways; it is released at 600 ms and drawn at font scale 1.
- **AC-5: Tick colours.** A poison tick's number is poison `main`, a burn tick's fire `main` (on the boss too); a skill hit on a walker is white, on the boss yellow `0xffd84a`.
- **AC-6: Cost and determinism.** Overlay images are created once per enemy pool slot (3 per slot, 151 slots incl. the boss), registered as pool `statusLooks` (`total` 453), never created per apply or per frame. Looks change no game state: a fixed seeded script (statuses applied, skills on, 20 s stepped) gives the same game fields (`elapsedMs`, `kills`, player, `enemyList`, `hp`, `statuses.list`) as the build before this slice (values recorded by the test-author on the pre-slice code and pinned as literals); slice 14's two-page determinism test also passes with `looks` included; every existing seeded spec (`balance`, determinism, soak) passes with no assertion changed. `npm run bench` status scenario now also freezes slots 0–49, stuns 50–99, puts 100–149 to sleep and roots all 150 (same refresh cadence), so tints and every overlay draw; the bench reports the minimum visible count per overlay over the timed frames and fails if ice blocks, stars, Zzz or snares ever reach 0; p95 ≤ 12 ms for both scenarios and separations, logged in `docs/perf.md`. `npm run test:soak` green (phase 10 close).

### `state().statuses.looks`

`{ tints: (number | 'flash' | null)[]` (per `enemyList` entry, read from the sprite, not bookkeeping: `'flash'` when drawn with the white tint fill, null when untinted (`tintTopLeft` 0xffffff), else `tintTopLeft`), `bossTint`: same type, `overlays: { iceBlock, stunStars, sleepZ, provokeMark, snare }` (visible counts, boss included), `list: { head: 'stunStars' | 'sleepZ' | 'provokeMark' | null; body: 'iceBlock' | null; feet: 'snare' | null; headX; headY; bodyX; bodyY; bodyWidth; starFrame; zOffsetY }[]` (per `enemyList` entry), `boss`: same shape or null `}`.

## Test plan

| AC | Unit | E2E (`tests/e2e/statusLooks.spec.ts`, `tests/e2e/feel.spec.ts`) | Other |
|---|---|---|---|
| AC-1 | `tests/unit/data/elements.test.ts` | | |
| AC-2 | `tests/unit/feel/statusLooks.test.ts`: tint priority, flash wins | poison/burn/blind/freeze tints, flash then back, end, recycle | |
| AC-3 | head priority, star frame and Zzz offset by time | each overlay, sizes, follows knockback, boss stars, hide on end/kill/recycle, pause holds | manual: looks read as RO (QA screenshot) |
| AC-4 | `tests/unit/feel/feel.test.ts`: hop offset and drift (replaces the linear-rise tests and the `damageNumberRisePx` 30 check) | hop at `ageMs` 300 and on the last visible frame, alternate drift, released at 600, font scale 1 | |
| AC-5 | | poison / burn tick tint, hit white, boss yellow | |
| AC-6 | | pool `statusLooks` total 453; pinned pre-slice game fields; slice 14 two-page test with `looks` | `npm run bench` (per-overlay minimums), perf.md; `npm run test:soak` |

## Out of scope

- **"Miss"** numbers: nothing can miss yet; they come with the first miss source (Thief dodge, phase 14).
- Crit burst (crits come in phase 39). Casting circle, skill name call-out (phase 11).
- Re-colouring existing skill effects from the palette (Magnum Break ring, Fire Bolt): their looks are rebuilt in phases 11 and 12 and take the palette then.
- Stone Curse grey (no class has it yet). Player status looks (phase 16). RO effect art (phase 40).

## Decisions (owner, 2026-11-30)

All four open questions answered with the recommendation: "Miss" waits for phase 14 (Thief dodge, the first miss source); slow, weakened and knockback get no look; skill hits stay white (RO), only poison / burn ticks take the element colour; slice 10's linear-rise unit tests (`damageNumberOffset`, and with it the `FEEL.damageNumberRisePx` 30 data check, which pins the same rise) are replaced by the hop tests (the slice 10 e2e assertions stay unchanged).

## Implementation plan

Order of work: palette + rules + data (unit tests green) → textures → `StatusLookSystem` + tint hand-off with the flash → damage numbers (hop, tick colour) → GameScene wiring → test API → bench. Follow `docs/code-rules.md`; nothing below allocates per frame or per apply. Render only: no change to physics, the run clock, the frame order of game rules or any RNG stream.

### 1. `src/data/elements.ts` (new)

```ts
/** Three shades per element: `main` for effects and tick numbers, `light` / `dark` for highlights, tints and outlines. 24-bit RGB. */
export interface ElementColors { readonly main: number; readonly light: number; readonly dark: number }
export const ELEMENT_PALETTE: Readonly<Record<Element, ElementColors>>
```
Values (first guesses, design-numbers §13):

| Element | main | light | dark |
|---|---|---|---|
| neutral | `0xd8d8d8` | `0xffffff` | `0x8a8a8a` |
| fire | `0xff8a2a` | `0xffe066` | `0xc8402c` (today's fireball colours) |
| water | `0x5aa8ff` | `0xbfe6ff` | `0x2a5a9a` |
| wind | `0xf2e85a` | `0xfffbd0` | `0xa89a2a` |
| earth | `0xa0703a` | `0xd2a868` | `0x5a3a1a` |
| holy | `0xffe9a0` | `0xfffbe8` | `0xc8a040` |
| shadow | `0x6a3a8a` | `0x9a7ab8` | `0x4a3a5a` |
| ghost | `0xc8b8ff` | `0xeee8ff` | `0x7a6aa8` |
| poison | `0x8fd14f` | `0xd0f0a0` | `0x6a3a7a` |

`Element` is imported as a type from `skills/rules/skillTypes.ts`.

### 2. `src/data/statusLooks.ts` (new) and `src/data/statuses.ts`, `src/data/feel.ts`

- `STATUS_LOOKS`: `tints: StatusTintColors` = { freeze: water.light, poison: poison.main, burn: fire.main, blind: shadow.dark } (read from `ELEMENT_PALETTE`); `headGapPx` 6; `snareRaisePx` 4; `starFrameMs` 100; `starFrameCount` 4; `sleepBobPeriodMs` 1000; `sleepBobPx` 2; texture sizes and colours for §5 (ice fill alpha 0.45, star colour `0xffe066`, mark colour `0xe02a2a`, snare colours earth `main` / `dark`).
- `data/statuses.ts`: `TICK_ELEMENTS: Readonly<Record<'poison' | 'burn', Element>>` = { poison: 'poison', burn: 'fire' }.
- `data/feel.ts`: drop `damageNumberRisePx`; add `damageNumberHopPx` 28 and `damageNumberDriftPx` 14. `docs/design-numbers.md` §9 updated and a new §13 (palette + looks), by the main session.

### 3. `src/feel/rules/statusLooks.ts` (new, pure; type-imports `StatusId` from `enemies/rules/statusTypes`)

```ts
/** The part of EnemyStatuses the looks read (EnemyStatuses satisfies it structurally). */
export interface StatusQuery { isActive(status: StatusId, nowMs: number): boolean }
export type HeadIcon = 'stunStars' | 'sleepZ' | 'provokeMark';
export interface StatusTintColors { readonly freeze: number; readonly poison: number; readonly burn: number; readonly blind: number }
/** No status tint: the sprite is drawn untinted. */
export const NO_STATUS_TINT = -1;

export function headIconFor(statuses: StatusQuery, nowMs: number): HeadIcon | null; // stun > sleep > vulnerable
export function statusTintFor(statuses: StatusQuery, nowMs: number, colors: StatusTintColors): number; // freeze > poison > burn > blind, else NO_STATUS_TINT
export function stunStarFrame(nowMs: number, frameMs: number, frameCount: number): number; // floor(nowMs / frameMs) % frameCount
export function sleepBobOffset(nowMs: number, periodMs: number, amplitudePx: number): number; // amplitude × sin(2π nowMs / period)
```
Ice block = `isActive('freeze')`, snare = `isActive('root')`: no function needed. `EnemyStatuses` stays unchanged.

### 4. `src/feel/rules/feel.ts`

Replace `damageNumberOffset` with:
- `damageNumberHop(ageMs, lifetimeMs, peakPx)`: −peak × 4p(1 − p), p = clamp(age / lifetime, 0, 1) (0 at age ≤ 0 and ≥ lifetime, −peak at half).
- `damageNumberDrift(ageMs, lifetimeMs, driftPx, spawnOrder)`: driftPx × p, positive for even `spawnOrder`, negative for odd.

`damageNumberAlpha`, `formatDamage`, `isEffectActive` unchanged.

### 5. `src/art/statusLookTextures.ts` (new), `BootScene`, `shared/textureKeys.ts`

Ice and snare textures are made for every enemy id, the boss included though it is immune to freeze and root: keeps the key tables total over `EnemyId` for two tiny textures.

`createStatusLookTextures(scene)`, called in `BootScene.create` after `createSkillTextures`. Drawn with Graphics / canvas from `STATUS_LOOKS` and `ELEMENT_PALETTE`; keys in `textureKeys.ts`:
- Ice block per enemy id (`ICE_BLOCK_TEXTURE_KEYS: Record<EnemyId, string>` via `keyPerId(ENEMIES, 'status-ice-')`), a square of `ENEMY_ART[id].size`: water `light` fill at alpha 0.45, 1 px water `main` outline, two short white highlight strokes top-left.
- Snare per enemy id (`SNARE_TEXTURE_KEYS`, `'status-snare-'`): an elliptical ring `size × 0.9` wide, `size × 0.3` tall, earth `main` stroke with earth `dark` notches.
- Stun stars: `STUN_STAR_TEXTURE_KEYS` = 4 keys `status-stun-0..3`, each 24 × 10: three 4 px yellow stars on an ellipse (rx 10, ry 3), star k at angle k × 120° + frame × 30° (a 120° turn per cycle loops seamlessly since the stars look alike); stars on the far half at alpha 0.6.
- `status-sleep`: "Zzz" (bold, rising sizes 7 / 8 / 10 px) white with a 2 px dark outline on a canvas, ~20 × 14.
- `status-provoke`: 10 × 10 red anger mark (four short curved strokes in a cross) with a dark outline.

Origins at use: head icons (0.5, 1); ice (0.5, 0.5); snare (0.5, 0.5).

### 6. `src/feel/StatusLookSystem.ts` (new)

```ts
export class StatusLookSystem {
  constructor(scene: Phaser.Scene, enemies: EnemySystem)
  update(nowMs: number): void
  visibleCount(): number                               // pool registry and state()
  totalCount(): number                                 // 3 × enemies.members().length
  /** Per member index (same order as `enemies.members()`); read-only views for the test API and bench. */
  readonly heads: readonly Phaser.GameObjects.Image[]
  readonly bodies: readonly Phaser.GameObjects.Image[]
  readonly feet: readonly Phaser.GameObjects.Image[]
  destroy(): void
}
```
- Constructor creates, per member index (boss slot included), three hidden images: `heads[i]` (depth 3: above projectiles 2, below damage numbers 5), `bodies[i]` (ice, depth 0.7: above enemies 0 and the nova ring 0.6), `feet[i]` (snare, depth −1: above the ground −10, below gems and enemies). Registers pool `statusLooks` (active = visible images, total = 3 × members).
- `update(nowMs)` for every member: inactive → hide its three images (only those visible, so it costs nothing at rest); active → `head = headIconFor`, ice = freeze active, snare = root active; texture (stars: `STUN_STAR_TEXTURE_KEYS[stunStarFrame(...)]`; ice / snare by `enemy.def.id`), position from the sprite (`x`, `y`, draw size `ENEMY_ART[enemy.def.id].size`: head bottom at y − size / 2 − `headGapPx` (+ `sleepBobOffset` for Zzz), snare at y + size / 2 − `snareRaisePx`), visibility. `setTexture` only when the key changes (cache the last key per image).
- **Tint hand-off with the flash.** Per active member, every frame: if `enemy.flashStartMs >= 0` leave the tint alone (the flash owns it); else `statusTintFor(...)` → `clearTint()` for `NO_STATUS_TINT`, otherwise `setTint(colour)`. No cached tint, no new field on `Enemy`, `FeelSystem` unchanged: `setTint` only writes four fields (Tint.js), so re-applying it for 151 / 301 members per frame costs nothing, and there is no bookkeeping that can disagree with the sprite. `FeelSystem.update` clears an ended flash in `update()`; the look update in `POST_UPDATE` of the same frame re-applies the status tint, so no untinted frame is drawn.
- **When it runs: `POST_UPDATE`**, registered in `GameScene.listenForInputAndShutdown`, removed on `SHUTDOWN`. Arcade writes body positions back to the sprites in its own `POST_UPDATE` listener (`World.postUpdate` → `Body.postUpdate`, `gameObject.x += dx`), registered at plugin boot before `create`, so it runs first. In `update()` the sprites are still one step behind their bodies, and a knocked-back enemy (≈ 4.4 px per frame) would leave its ice block behind. `POST_UPDATE` does not fire while the scene is paused, so looks freeze with the run. It reads `clock.elapsedMs` (post-advance). After the run ended it keeps the last state (the clock no longer advances).
- The snapshot for `state()` is built in `debug/testApi/state/` from those arrays (code-rules: `state()` builders live in `debug/`): per entry `{ head: HeadIcon | null; body: 'iceBlock' | null; feet: 'snare' | null; headX; headY; bodyX; bodyY; bodyWidth; starFrame; zOffsetY }` (image positions; `head` from the head image's texture key; `headY` = icon bottom incl. the Zzz offset; `starFrame` −1 unless stars, from the key's index in `STUN_STAR_TEXTURE_KEYS`; `zOffsetY` = headY minus the un-bobbed head position, 0 unless Zzz; `bodyWidth` 0 without ice) and the visible counts `{ iceBlock, stunStars, sleepZ, provokeMark, snare }`. `StatusLookSystem` keeps no extra state for this: everything is read off the images.

### 7. Damage numbers

- `DamageNumber`: new fields `startX`, `driftSign` (+1 even spawn order, −1 odd); `show(x, y, text, tint, startMs, spawnOrder)` sets them.
- `DamageNumberSystem.update`: `x = startX + damageNumberDrift(...)`, `y = startY + damageNumberHop(...)`; fade unchanged.
- `DamageNumberSystem.show(x, y, amount, tint, nowMs)` (tint passed in) plus `tintFor(isBoss: boolean, element: Element | null): number`: element → `ELEMENT_PALETTE[element].main`; else boss → `FEEL.damageNumberBossColor`; else `FEEL.damageNumberColor`.
- `newest()` returns `{ x, y, startX, startY, ageMs, alpha, fontScale, tint }` (`tint` = `tintTopLeft`; `ageMs` = time of the last `update` − `startMs`). Existing fields keep their meaning (the slice 10 pause test compares whole objects across a pause; the new fields freeze too).
- `CombatSystem.damageEnemy(enemy, rawAmount, source = 'hit', element: Element | null = null)`: `damageNumbers.show(..., damageNumbers.tintFor(isBoss, element), nowMs)`. `deliverTicks` passes `TICK_ELEMENTS[status]`. Skill callbacks unchanged (white / boss yellow).

### 8. `src/run/GameScene.ts`

- `createSystems`: `this.statusLooks = new StatusLookSystem(this, this.enemies)` right after `damageNumbers` (pool registration is append-only; no RNG involved). Public readonly-by-convention field (like `feel`) for the test API.
- `listenForInputAndShutdown`: `this.events.on(POST_UPDATE, this.onPostUpdate)` with `onPostUpdate = () => this.statusLooks.update(this.clock.elapsedMs)`; off and `statusLooks.destroy()` on `SHUTDOWN`.

### 9. Test API

- `types.ts`: `TestState.statuses.looks` per the spec section; `feel.newest` gains `x`, `startX`, `startY`, `ageMs`, `tint`.
- `state/statusState.ts`: `looks` built in the same member loop as `list` (same order as `enemyList`): `tints[i]` from the sprite (`tintFill` → `'flash'`; `tintTopLeft === 0xffffff` → null; else `tintTopLeft`); `list[i]` from `statusLooks.heads/bodies/feet[memberIndex]` (§6); the boss likewise; overlay counts. `emptyStatusState()` gets an empty `looks`. Put the looks part in `state/statusLookState.ts` (also used by the bench's overlay counts) so `statusState.ts` stays small.

### 10. Bench (`src/debug/bench.ts`, `scripts/bench.mjs`)

Status scenario: slots 0–49 also get `freeze`, 50–99 `stun`, 100–149 `sleep`, and all 150 `root` (2000 ms, same stagger and 60-frame refresh, applied with the other four). `BenchResult.overlayMin: { iceBlock, stunStars, sleepZ, provokeMark, snare }`: the lowest visible count of each after each timed frame (all 0 without statuses; counting is untimed, between frames). `bench.mjs` prints it and fails when, in the status scenario, any of iceBlock, stunStars, sleepZ or snare has minimum 0 (Provoke marks are on all 150 and would hide a missing overlay). Bench bolts pierce everything and every surviving hit counts toward freeze and sleep, so ice and Zzz on the inner ring end fast; the 60-frame refresh keeps the formation slots covered. If ice or Zzz still reaches 0, report it rather than changing the scenario silently. **Resolved during implementation:** Zzz reached 0 (every pierce hit wakes a sleeper), so sleep on slots 100–149 and freeze on slots 0–49 (ice minimum was 1, too close to flaking) are reapplied before every frame (untimed) instead of every 60 frames. All four rows logged in `docs/perf.md` (the status scenario is a new baseline, not comparable with slice 14's).

### Tests (test-author)

- `tests/unit/data/elements.test.ts`: AC-1.
- `tests/unit/feel/statusLooks.test.ts`: tint priority (every pair of freeze / poison / burn / blind), `NO_STATUS_TINT` with nothing or only non-tint statuses; head priority; `stunStarFrame` (0 at 0, 1 at 100, 3 at 399, 0 at 400); `sleepBobOffset` (0 at 0, +2 at 250, ≈0 at 500, −2 at 750, period 1000). A fake `StatusQuery` (set of active ids).
- `tests/unit/feel/feel.test.ts`: replace the `damageNumberOffset` block with `damageNumberHop` (0 at 0, −28 at 300, −21 at 150 and 450, within 0.5 of 0 at 599, 0 at 600, clamped outside) and `damageNumberDrift` (+7 / −7 at 300 for spawn order 0 / 1, ±14 at 600); replace the `FEEL.damageNumberRisePx` 30 check (~lines 109–113) with `damageNumberHopPx` 28, `damageNumberDriftPx` 14, lifetime 600 and boss colour `0xffd84a`. Owner-approved replacement (Decisions); no other existing assertion changes.
- `tests/e2e/statusLooks.spec.ts`: AC-2, AC-3, AC-5, AC-6 (pool total 453; the pinned pre-slice game fields: **record them by running the script on the current, pre-slice build before writing the assertion**, and say in the report how). Slice 14's two-page determinism test (`tests/e2e/statuses.spec.ts`, AC-6) compares whole `state()`, so it covers `looks` once they exist; confirm, don't duplicate. Tints compare against this plan's palette values written as literals. Flash: a poisoned brute; own Magnum Break as slice 14's `takeUpgrade` helper does, or use a projectile; after the hit `tints[i]` is `'flash'` for 80 ms, then poison `main`. Read status tints between ticks (apply + 250 ms and similar), since each tick flashes. Knockback follow: after a 40 px knockback on a frozen walker, `looks.list[0].bodyX/bodyY` equal `enemyList[0].x/y` (±0.01) at every step during the push.
- `tests/e2e/feel.spec.ts`: AC-4 tests added; slice 10 assertions untouched.

### Risks

- `POST_UPDATE` listener order relies on the Arcade plugin registering before `create`; the knockback-follow e2e guards it.
- One sprite tint, written by `spawn` (clear), the flash (`FeelSystem`) and the looks (every frame unless flashing). AC-2 reads the sprite itself, so a missing call fails the test.
- Cost: 3 × 151 hidden images in the display list (453; 903 in the bench's larger pool). The renderer skips hidden images; the status bench scenario measures the visible case.

## Report
**Status:** DONE · **Date:** 2026-11-30

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/data/elements.test.ts "AC-1: …" | pass |
| AC-2 | tests/unit/feel/statusLooks.test.ts "AC-2: …" (tint priority); tests/e2e/statusLooks.spec.ts "AC-2: …" (6 tints at apply + 250 ms, boss, end, brute flash → poison, tick flash, respawn and recycle untinted) | pass |
| AC-3 | unit "AC-3: …" (head priority, star frame, Zzz bob); e2e "AC-3: …" (ice sizes 24/32/48, follows knockback every frame, head icons and priority, boss stars at y − 46, hide on end / kill / recycle × 5 overlays, pause holds) | pass; manual RO read: QA, see Open |
| AC-4 | tests/unit/feel/feel.test.ts "AC-4: …" (hop, drift, data); tests/e2e/feel.spec.ts "AC-4: RO hop (slice 15)" (ageMs 300 for tick and Bolt numbers, per-frame formula, last frame ≤ 3.1 px, alternating drift, release at 600, font scale 1) | pass |
| AC-5 | e2e "AC-5: …" (poison / burn ticks on walker and boss, hit white, boss yellow) | pass |
| AC-6 | e2e "AC-6: …" (pool 453, active = visible, pinned pre-slice game fields, slice 14 two-page test covers `looks`); `npm run bench` ×2; `npm run test:soak` | pass; bench p95 ≤ 4.0 ms all rows (docs/perf.md); soak 2 passed, balance identical to slice 14 (won, level 14, longest gap 32.1 s) |

`npm run verify`: 56 unit files / 675 tests, 395 e2e, all green. Existing assertions changed only where the owner approved (slice 10's `damageNumberOffset` block and `damageNumberRisePx` 30 check).

**Done vs plan:** as planned, plus `STATUS_LOOKS` holds every texture size, colour and line width (review); the bench reapplies freeze and sleep before every frame (piercing bench bolts broke them at once: Zzz min was 0, ice min 1).
**Problems:**
- Critic (before plan approval): 2 BLOCKERs (flash AC untestable on a 10 HP walker → poisoned brute, read between ticks; 599 ms unreachable in e2e → readings by `ageMs`), MAJORs (tints read off the sprite, no tint cache, `damageNumberRisePx` test named, per-overlay bench minimums); all fixed in the plan.
- Implementer stopped on 5 test issues (an unneeded cast, an unused import, a hop loop reading frames before the 500 ms tick, `[]` for a recycled enemy that stays in `enemyList`, stars expected 1 after all stuns ended); all verified against the code and fixed by test-author with equal strictness.
- Bench Zzz / ice minimums → freeze and sleep reapplied every frame (decision logged).
- Code review: no bugs; 4 nits (file order, duplicated `newest` type, inline texture numbers, stale CLAUDE.md / roadmap status), all fixed.
**Open:**
- QA verdict SHIP, no BLOCKER / MAJOR. MINOR (roadmap Ideas): burn tint reads olive on the teal slime, poison is plain green, stars and Provoke mark tiny, snare thin, poison tick numbers low contrast on the green ground.
- Not verified: real-time (unstepped) play, tab blur with looks shown, frame-by-frame look of the star rotation and Zzz bob (state values only).
