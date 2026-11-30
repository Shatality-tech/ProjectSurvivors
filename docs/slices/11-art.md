# Slice 11: Art: Kenney Tiny Dungeon sprites and ground (Phase 6, part 2 of 3)

## Goal

Replace the placeholder circles with pixel-art sprites from one CC0 pack, [Kenney Tiny Dungeon](https://kenney.nl/assets/tiny-dungeon) (132 tiles, 16×16, CC0 1.0), and a pixel ground. Gameplay doesn't change: same hitboxes, same numbers, same seeded runs. Every existing test passes unchanged.

Preview (fetched pack, labelled tile sheet and a mock at real screen scale), in the session scratchpad:
- tile sheet with indices: `td_sheet.png`
- proposed look: `mock_c.png` (alternatives: `mock.png` sand ground, `mock_b.png` denser floor)

## Asset

One file in the game: `public/assets/kenney-tiny-dungeon/tilemap_packed.png` (192×176, 12×11 tiles of 16×16, no spacing), plus the pack's `License.txt` next to it. Two rows in `ASSETS.md` (source `https://kenney.nl/assets/tiny-dungeon`, author Kenney, CC0 1.0, 2026-11-30, "unmodified").

## Sprite mapping (frame = tile index in the sheet, row-major from 0)

| Entity | Frame | Tile | Scale | Drawn size | Body radius (unchanged) |
|---|---|---|---|---|---|
| Player | 84 | wizard | 2 | 32 px | 14 |
| Walker | 108 | green slime | 2 | 32 px | 14 |
| Swarmer | 121 | ghost | 1.5 | 24 px | 10 |
| Brute | 109 | cyclops | 3 | 48 px | 22 |
| Boss | 110 | red demon | 5 | 80 px | 40 |
| Orbit blade | 104 | sword | 1.75 | 28 px | 8 (hit circle; owner accepted the longer drawn sword) |
| Ground | 0, with 12 and 24 sprinkled | dirt floor | 2 | 32 px per tile | n/a |

Bolt, Pulse ring and gems stay generated (the pack has no projectile, ring or gem); the gem becomes a 5 px-radius pixel diamond in the same green. Mapping, sizes and the ground layout live in `data/art.ts` (new) and `docs/design-numbers.md` §10 (new).

## Acceptance criteria

Common e2e setup unless stated: `/?test=1&seed=1`, `ready`, `setSpawning(false)`, `setPickup(false)`, player idle at (0, 0). New state goes in a top-level `state().art` (not inside `player` or `enemyList`: existing exact-shape tests).

**AC-1: Art data is valid (unit).** `data/art.ts` has one entry per player, enemy type (all 4) and orbit blade: `frame` an integer in 0..131, `size` (drawn px) a positive integer; the player and the 4 enemy types use 5 distinct frames; for player and each enemy, `size` is between `2 × radius` and `2 × radius + 12` and `size − 2 × radius` is even (body offset `size/2 − radius` is a whole pixel); the ground layout is a fixed 16×16 table of frames from {0, 12, 24} (no RNG), at least 90% frame 0. `logic/facing.ts` `faceFlipX(dx, facesRight, currentFlipX)`: `dx` = target x − own x; `dx ≤ −4` → face left, `dx ≥ 4` → face right, `|dx| < 4` → keep `currentFlipX` (dead zone `FACING_DEAD_ZONE_PX = 4` in `data/art.ts`; the player controller passes `4 × sign(dir.x)`); "face left" is `flipX = facesRight`, "face right" is `flipX = !facesRight`. `facingOf(flipX, facesRight)` returns `'left'` / `'right'` accordingly.

**AC-2: The sheet loads in the built game (e2e).** After `ready`: `state().art.sheetFrames === 132` (texture `dungeon`, frames of 16×16), every art texture (`player`, `enemy-*`, `orbit-blade`, `ground`, `gem`) is uploaded with the NEAREST filter (`state().art.nearest === true`, read from the WebGL texture's `magFilter`, not only `TextureSource.scaleMode`), the Game camera has `roundPixels` on (`state().art.cameraRoundPixels === true`), and the page logged no console errors. `npm run check:assets` passes with the two new files.

**AC-3: Every entity shows its sprite (e2e).** Setup: `setWeapons(false, 'bolt')`, `setWeapons(false, 'pulse')`; take Orbit with `setUpgradePool(['orbit'])`, `grantXp` and `pickUpgrade(0)`; `__test.spawn` one walker, swarmer, brute and boss at ±300 px (outside Orbit reach); `step(100)` (bodies and sprites are read only after at least one step following a spawn). `state().art.sprites` lists the player, each active enemy and the visible orbit blades with `kind`, `x`, `y`, `texture`, `sourceFrame` (the sheet frame the texture was drawn from), `displayWidth` and `rotation`: player `player`/84/32, walker `enemy-walker`/108/32, swarmer `enemy-swarmer`/121/24, brute `enemy-brute`/109/48, boss `enemy-boss`/110/80, every orbit blade `orbit-blade`/104/28. Each blade's `rotation` points the sword away from the player: `rotation ≡ atan2(blade.y − player.y, blade.x − player.x) + π/2` modulo 2π (Phaser wraps rotation into [−π, π)), within 1°. Pool reuse: with Bolt on, spawn walkers and step until `kills` says they are dead, then turn Bolt off, spawn a brute and step once: it shows `enemy-brute`/109/48 and its body radius is 22.

**AC-4: Hitboxes are unchanged (e2e).** Same setup as AC-3: for the player and every active enemy, `state().art.bodies` gives `radius` (the body's `halfWidth`, what Arcade uses for circle overlap) equal to the data radius exactly (walker 14, swarmer 10, brute 22, boss 40, player 14) and `centreOffset` (distance from body centre to sprite x/y) ≤ 0.5 px. Orbit blades still hit on circle contact with radius 8. All existing unit and e2e tests pass with no assertion changes (contact damage, Bolt hits, Orbit/Pulse ranges, seeded balance run levels).

**AC-5: Facing (e2e).** Setup: `setWeapons(false)`; read after at least one step. `state().art.sprites` entries carry `flipX` and `facing` (`'left' | 'right'`, from `flipX` and the entry's `facesRight`; `null` for blades). `setMove(-1, 0)` for `step(200)` → player `facing === 'left'`; `setMove(1, 0)` → `'right'`; then `setMove(0, 1)` → stays `'right'`; `setMove(-1, 1)` (diagonal) → `'left'`. An enemy faces the player: a walker spawned at (200, 0) faces `'left'`, one at (−200, 0) faces `'right'` after `step(100)`. Which way each tile looks unflipped (`facesRight` in `data/art.ts`: wizard false, slime false, ghost false, cyclops true, demon true) is checked by QA against the sheet.

**AC-6: Look and feel (manual / QA).** On the built game: the ground tiles with no visible seams while walking in all directions; sprites are crisp (no blur) at 960×540 (in a scaled window the browser softens the whole canvas: accepted by the owner); no sprite shimmer or pixel crawl against the ground while moving; the visible creature matches its hitbox (contact damage only when sprites touch); enemies stay readable against the ground (boss and brute distinct from walkers); the white hit flash covers the sprite shape; damage numbers, HUD and overlays still render as before (smooth text, not pixelated); no console errors from menu to run end.

## Test plan

| AC | Type | Where |
|---|---|---|
| AC-1 | unit | `tests/unit/art.test.ts`, `tests/unit/facing.test.ts` |
| AC-2 | e2e + `check:assets` (in `verify:fast`) | `tests/e2e/art.spec.ts` |
| AC-3, AC-4, AC-5 | e2e | `tests/e2e/art.spec.ts` |
| AC-6 | manual / QA | qa-playtester |

## Out of scope

- UI art (HUD bars, menu, level-up cards, pixel font): stays as is.
- Animation (Tiny Dungeon tiles are single frames), death effects, particles, shadows.
- Art for Bolt and Pulse (no fitting tile in the pack; mixing in Kenney Particle Pack would break the pixel style).
- Audio, `test:soak` and `bench` re-run: slice 12.
- Any change to hitboxes, stats, waves or balance.

## Open questions

1. **Mapping and ground** OK as in the table and `mock_c.png`? Alternatives: swarmer = bat (120) (low contrast on the floor), walker = rat (123) or spider (122), ground = sand (48, `mock.png`, bright, low contrast with brute/bats), player = knight (96).
2. **Non-integer scales** (swarmer 1.5, blade 1.75): nearest-neighbour filtering makes some pixels 1 px and some 2 px wide. Accept, or use integer scales (swarmer ×2 = 32 px for a 20 px body, blade ×1 = 16 px)? Recommend accept: the size match matters more at this resolution.
3. **Gem** as a generated pixel diamond (recommended), or a pack item (green potion 114)?

Owner approved the recommended answers: mapping and ground as in `mock_c.png`, non-integer scales accepted, gem as a generated pixel diamond.

## Changes after approval (found while planning)

Critic review (2026-11-30), owner answers: accept CSS softening under `Scale.FIT` (no `antialias: false`); keep the 28 px sword with hit radius 8; blade rotation, 4 px facing dead zone and Game-camera `roundPixels` approved. Opaque pixel bounds measured: all five creatures are centred in their cells (≤ 0.8 px off) and fill the drawn size (walker 28×24 for a 28 px body), so no per-entry body offsets.

- **Camera `roundPixels`** on the Game camera (`cam.setRoundPixels(true)`): NEAREST sprites at fractional camera scroll shimmer against the whole-pixel ground. Phaser floors `scrollX/Y`, so `state().camera` moves by < 1 px; existing camera tests allow ±1 px. Render only; physics and the run clock are untouched.
- **Pre-scaled textures instead of scaled sprites.** Arcade circle overlap uses `body.halfWidth = floor(sourceWidth × scale / 2)`; with `setCircle(22 / 3)` on a ×3 sprite that is `floor(21.999…) = 21`, so scaled sprites would shrink some hitboxes by 1 px and break exact numbers. Boot instead draws each sheet frame, nearest-neighbour, into its own canvas texture at the drawn size and keeps the existing keys (`player`, `enemy-<id>`, `orbit-blade`); sprites stay at scale 1 and bodies keep integer radii with offset `size/2 − radius`. AC-1/3 now speak of `size` and `sourceFrame` instead of `scale` and texture `dungeon`. Drawn sizes are the same as in the approved table.
- **Sword orientation.** The sword tile points up; each blade is rotated to point away from the player (AC-3).
- **Facing as a pure function** (`logic/facing.ts`, unit-tested) with a 4 px dead zone so an enemy straight above or below the player doesn't flicker; `facing` added to `state().art.sprites` so tests don't depend on which way the tile looks.

## Implementation plan

### Files

**New**
- `public/assets/kenney-tiny-dungeon/tilemap_packed.png`, `public/assets/kenney-tiny-dungeon/License.txt`: copied unmodified from the downloaded pack (main session, before the agents start; zip from `https://kenney.nl/assets/tiny-dungeon`, v1.0). Rows in `ASSETS.md`.
- `src/data/art.ts`:
  ```ts
  export const SHEET = { key: 'dungeon', path: 'assets/kenney-tiny-dungeon/tilemap_packed.png', tileSize: 16, frameCount: 132 } as const;
  export interface SpriteArt { readonly frame: number; readonly size: number; readonly facesRight: boolean; }
  export const PLAYER_ART: SpriteArt = { frame: 84, size: 32, facesRight: false };
  export const ENEMY_ART: Readonly<Record<EnemyId, SpriteArt>> = {
    walker: { frame: 108, size: 32, facesRight: false }, swarmer: { frame: 121, size: 24, facesRight: false },
    brute: { frame: 109, size: 48, facesRight: true }, boss: { frame: 110, size: 80, facesRight: true } };
  export const ORBIT_BLADE_ART = { frame: 104, size: 28 } as const;   // tile points up
  export const GROUND_ART = { tileFrames: [0, 12, 24], drawnTileSize: 32, layout: /* fixed 16x16 table (512 px drawn, repeats less visibly), ~94% frame 0, a few 12/24 spread out irregularly */ };
  export const GEM_ART = { outline: 0x145a28 }; // diamond fill stays GEM.color
  /** Registry key: Record<textureKey, sheetFrame> written by Boot, read by state(). */
  export const ART_SOURCE_FRAMES_KEY = 'artSourceFrames';
  export const FACING_DEAD_ZONE_PX = 4;
  ```
  `data/` may import `data/enemies` for `EnemyId`.
- `src/logic/facing.ts`: `faceFlipX(dx, facesRight, currentFlipX): boolean` (AC-1 rule) and `facingOf(flipX, facesRight): 'left' | 'right'`. No allocation.
- Tests (test-author): `tests/unit/art.test.ts`, `tests/unit/facing.test.ts`, `tests/e2e/art.spec.ts`.

**Changed**
- `src/scenes/BootScene.ts`:
  - `preload()`: `this.load.spritesheet(SHEET.key, SHEET.path, { frameWidth: 16, frameHeight: 16 })`.
  - `create()`: replace the player, enemy and orbit-blade Graphics with `makeArtTexture(key, frame, size)`: `textures.createCanvas(key, size, size)`, `ctx.imageSmoothingEnabled = false`, `drawImage(sheetSource, frame.cutX, frame.cutY, 16, 16, 0, 0, size, size)` (frame from `textures.getFrame(SHEET.key, n)`), `refresh()`, then `setFilter(Phaser.Textures.FilterMode.NEAREST)` (must come after `refresh()`/`generateTexture`: a refresh re-uploads with LINEAR while antialias is on; comment this), record `key → frame` in the source-frames map (registry). If the sheet texture is missing (load failed), throw an Error naming the path (a console error; no silent fallback).
  - Ground: canvas `ground`, 16 × 32 = 512 px square, from `GROUND_ART.layout` (each tile drawn 16 → 32 nearest), NEAREST filter. TileSprite in GameScene unchanged (already whole-pixel tile positions).
  - Gem: replace the circle with a pixel diamond in the same 10×10 texture (fill `GEM.color`, 1 px outline `GEM_ART.outline`), drawn with `fillRect` rows (no anti-aliasing), NEAREST filter. Gem radius/pickup unchanged.
  - Projectile and pulse-ring generation unchanged; damage font unchanged. Remove the `orbit` branch from the WEAPONS loop (otherwise `createCanvas('orbit-blade')` returns null because the key exists); `makeArtTexture` throws on a null `createCanvas`, like `createDamageDigitFont`.
  - Do **not** set game-wide `pixelArt` / `roundPixels`: text and the damage font must stay smooth (AC-6).
- `src/scenes/GameScene.ts` `create()`: `cam.setRoundPixels(true)` after `startFollow`.
- `src/entities/Player.ts`: `setCircle(PLAYER.radius, offset, offset)` with `offset = PLAYER_ART.size / 2 − PLAYER.radius` (2).
- `src/systems/PlayerController.ts`: after computing `d`, `player.setFlipX(faceFlipX(FACING_DEAD_ZONE_PX * Math.sign(d.x), PLAYER_ART.facesRight, player.flipX))`, so diagonals (|d.x| ≈ 0.707) turn too; vertical-only (0) keeps the facing.
- `src/entities/Enemy.ts`: `spawn` keeps `setTexture(`enemy-${def.id}`)`, then `setCircle(def.radius, off, off)` with `off = ENEMY_ART[def.id].size / 2 − def.radius`; `setFlipX(false)` on spawn.
- `src/systems/EnemySystem.ts` `update()`: after setting velocity, `enemy.setFlipX(faceFlipX(playerX − enemy.x, ENEMY_ART[enemy.def.id].facesRight, enemy.flipX))`. No allocation.
- `src/systems/OrbitBlades.ts` `update()`: keep the `bladeAngle(...)` value in a local and `blade.setRotation(angle + Math.PI / 2)`. Hit math unchanged (circle radius `WEAPONS.orbit.radius` = 8).
- `src/debug/testHooks.ts`: new top-level `art` in `TestState` (null before ready):
  ```ts
  art: { sheetFrames: number; nearest: boolean; cameraRoundPixels: boolean;
         sprites: { kind: 'player' | EnemyId | 'orbitBlade'; x: number; y: number; texture: string; sourceFrame: number; displayWidth: number;
                    rotation: number; flipX: boolean; facing: 'left' | 'right' | null }[];   // facing null for blades
         bodies: { kind: 'player' | EnemyId; radius: number; centreOffset: number }[] } | null
  ```
  `sheetFrames` = `textures.get('dungeon').frameTotal − 1` (Phaser adds `__BASE`); `nearest` = every art key's `source[0].glTexture.magFilter === renderer.gl.NEAREST` under WebGL (fall back to `source[0].scaleMode === Phaser.ScaleModes.NEAREST` on the Canvas renderer); `cameraRoundPixels` = Game `cameras.main.roundPixels`; sprites = player, active enemies (regular + boss), visible blades; bodies = player + active enemies (`radius` = `body.halfWidth`, `centreOffset` = hypot(body.center − sprite x/y)). Built by small allocating helpers (state only), e.g. `EnemySystem.artList()`, `OrbitBlades.artList()`.
- `ASSETS.md`: two rows. `docs/design-numbers.md` §10 Art (mapping table). `docs/code-overview.md`, `docs/decisions.md`, roadmap at the end (main session).

### Interfaces logic/ ↔ scenes
Only `logic/facing.ts` is new logic: numbers in, booleans out. `data/art.ts` is constants. No Phaser in either.

### Pooling
No new pools. Enemy and blade pools reuse their members; spawn swaps texture and body offset (already the pattern).

### Risks to watch
- Body offset: with origin 0.5 and scale 1, `position = x − size/2 + offset`, so centre = x exactly. AC-4 checks all sizes (24, 32, 48, 80).
- Bench: larger textures cost a little fill rate; bench re-run is in slice 12.
- `setTintFill` on canvas textures works like on generated textures; slice 10 flash tests keep covering it.

### Order of work
1. Main session: copy the two asset files, add ASSETS.md rows (so `check:assets` passes from the start).
2. test-author: unit + e2e tests from this spec.
3. implementer: `data/art.ts`, `logic/facing.ts` → BootScene (preload, textures, ground, gem) → Player/Enemy offsets → facing in controller and EnemySystem → blade rotation → `state().art` → `npm run verify`.

## Owner change after hand-off (2026-11-30): green ground, cyan gems

Owner: "background color more chill, like dark green". Chosen from mocks (`mock_green_compare.png`, option A) and a gem colour question.

**AC-7: Recoloured ground and gem (unit + e2e).**
- `GROUND_ART.recolor` in `data/art.ts` maps the three floor colours of tiles 0/12/24 to forest greens: `0x763b36 → 0x2c4a34` (floor), `0x3f2631 → 0x1a2c22` (dark rock outline), `0xbd6c4a → 0x4a6e46` (rock highlight). Other colours (grey rocks) stay. Unit: the three source colours are exactly the ones in tiles 0, 12 and 24 apart from the greys (`0xc0cbdc`, `0x8b9bb4`), the targets are distinct, and the floor target is dark (each channel ≤ 0x60).
- Boot draws the ground as before, then swaps colours pixel by pixel (`getImageData` / `putImageData`, exact RGB match, alpha kept) before `refresh()` and `setFilter(NEAREST)`. e2e: `state().art.groundSample` = the RGB of the ground texture's pixel (0, 0) (a frame-0 cell) is `0x2c4a34`.
- Gem: `GEM.color` `0x5cff8a → 0x5ce1ff` (cyan), `GEM_ART.outline` `0x145a28 → 0x143a5a`. The slice 05 unit test "AC-2: gem colour is 0x5cff8a…" changes only its expected value to `0x5ce1ff` (requirement change by the owner, not a weakened test; the distinctness checks stay). The XP bar and level-up card accents keep `0x5cff8a` (UI, out of scope).

## Owner change 2 (2026-11-30): Bolt becomes Fireball

Owner: "bolt and gems same color. Let bolt be orange/fire like … call it Fire ball". Tiny Dungeon has no fireball and the Particle Pack is not pixel art, so the fireball is a generated pixel sprite. Display name "Fireball" (one word, usual spelling); the internal id stays `bolt` (test hooks, `setWeapons('bolt')`, state ids, code names).

**AC-8: Fireball (unit + e2e).**
- `data/weapons.ts`: `WEAPONS.bolt.name = 'Fireball'`, `labels.count = 'fireball'` (card text "+1 fireball"), `color = 0xff8a2a`. Stats, radius 4 and id unchanged. Unit: name and noun; colour has red channel > blue channel and differs from `GEM.color`.
- `data/art.ts`: `FIREBALL_ART = { pixelSize: 2, palette: Record<string, number>, rows: readonly string[] }`: a pixel pattern pointing right (+x), 8 columns × 6 rows, drawn at 2 px per pixel → 16 × 12 texture `projectile-bolt`, NEAREST. Pattern (`.` transparent, `D` dark outline `0x3f2631`, `R` red `0xc8402c`, `O` orange `0xff8a2a`, `Y` yellow `0xffe066`):
  ```
  ...RRO..
  .RROOYO.
  ROOYYYYO
  ROOYYYYO
  .RROOYO.
  ...RRO..
  ```
  (Unit: 6 rows of 8 chars, only those letters plus `.`, every letter in the palette.)
- `Projectile.launch`: `setCircle(def.radius, off.x, off.y)` with `off = (width/2 − r, height/2 − r)` = (4, 2) so the body circle stays radius 4, centred on the sprite; `setRotation(Math.atan2(vy, vx))` so the fireball flies head first. Release unchanged.
- e2e `state().art.projectiles`: one entry per active projectile `{ texture, displayWidth, displayHeight, rotation, vx, vy, bodyRadius, centreOffset }` (separate list, so `sprites` counts don't change). With one walker at (200, 0) and Orbit/Pulse off, after the first shot: texture `projectile-bolt`, 16 × 12, `bodyRadius === 4`, `centreOffset ≤ 0.5`, `rotation ≡ atan2(vy, vx)` within 1°; a walker at (0, −200) gives rotation ≈ −90°. `state().hud.weapons === 'Fireball 1'` at run start.
- The slice 08 HUD e2e expectations `'Bolt 1'` and `'Bolt 1  Orbit 1'` change only their expected text to `'Fireball 1'` / `'Fireball 1  Orbit 1'` (owner requirement, not a weakened test).
- All other existing tests pass unchanged (Bolt hit/pierce/range/boss-targeting tests use the id).

## Report
**Status:** DONE · **Date:** 2026-11-30

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/art.test.ts "AC-1: …" (data, ground layout, 12 tests); tests/unit/facing.test.ts "AC-1: faceFlipX / facingOf" (9 tests) | pass |
| AC-2 | tests/e2e/art.spec.ts "AC-2: 132 sheet frames, NEAREST art textures, roundPixels camera, no console errors"; `check:assets` in `verify:fast` | pass |
| AC-3 | tests/e2e/art.spec.ts "AC-3: …" (5 tests: frames/sizes, blade rotation ×3, pool reuse as brute) | pass |
| AC-4 | tests/e2e/art.spec.ts "AC-4: …" (3 tests: radii + centring, while moving, Orbit hit r 8); all existing tests unchanged | pass |
| AC-5 | tests/e2e/art.spec.ts "AC-5: …" (9 tests) | pass |
| AC-6 | manual / QA | pass (qa-playtester, 3 MINOR) |
| AC-7 | tests/unit/art.test.ts "AC-7: …" (4 tests); tests/unit/weapons.test.ts "AC-2: gem colour is 0x5ce1ff…"; tests/e2e/art.spec.ts "AC-7: the ground texture is recoloured" | pass; screenshot of the built game checked by the main session |
| AC-8 | tests/unit/fireball.test.ts "AC-8: …" (10 tests); tests/e2e/art.spec.ts "AC-8: Fireball" (4 tests); hud.spec.ts expected 'Fireball 1' | pass; screenshot of the built game checked by the main session |

`npm run verify`: 38 unit files / 410 tests, 253 e2e, all pass (run by the main session after AC-8).

**Done vs plan:** as planned, plus: `bladeAngle` returns degrees, so rotation converts to radians; `FACING_DEAD_ZONE_PX` lives in `logic/facing.ts` and `data/art.ts` re-exports it (logic must not import data); `GEM_ART` also carries `fill`; enemies get their facing at spawn too (review).
**Problems:**
- Critic (before plan approval): CSS scaling blurs under `Scale.FIT` → owner accepted soft scaling; added Game camera `roundPixels` against shimmer; `nearest` reads the GL `magFilter`; e2e setups spelled out; dead zone 1 → 4 px; ground table 8×8 → 16×16; `loadErrors`/`playerFlipX` dropped from state; old `orbit-blade` generation removed. Opaque-pixel bounds measured: creatures centred, no body offsets needed.
- Code review (all nits): duplicated dead-zone constant, one-frame wrong facing at spawn, hard-coded enemy texture keys in state, stale ground comment, unused `artList().facesRight` → fixed. roundPixels makes damage numbers rise in whole-pixel steps → accepted (decisions.md). Orbit sprite vs hit point one frame apart → pre-existing, decided in slice 07.
- Stop hook failed between test-author and implementer (new tests import missing modules): expected in test-first order.
- Owner change after hand-off (AC-7): green ground and cyan gems; one slice 05 test changed its expected gem colour (owner requirement). Not re-checked by QA or code review (small data + boot change; screenshot checked).
- Owner change 2 (AC-8): Bolt shown as Fireball, orange generated pixel sprite rotated to its velocity. The implementer stopped on two older unit tests asserting the old colour and labelled card text; the main session changed only their expected values (owner requirement; decisions.md). Not re-checked by QA or code review (screenshot checked).
**Open:**
- QA MINOR: most tiles are front-facing so `facesRight` is hard to confirm and flips barely show; decoration tiles (12, 24) resemble ghosts and repeat every 512 px; gems are small on the red-brown floor. Added to roadmap Ideas.
- Not verified by QA: contact-vs-sprite by hand (covered by AC-4 e2e), game over/restart, pause/blur with new art. `test:soak` and `bench` not run (slice 12).
- Unused `PLAYER_COLOR` / enemy `color` fields left in place (roadmap Ideas).
