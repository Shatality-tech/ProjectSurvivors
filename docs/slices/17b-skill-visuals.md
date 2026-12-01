# Slice 17b: Temporary skill visuals (Phase 11, between 17 and 18)

## Goal

Make every Swordman skill easy to see when testing by hand (owner: Bash read as invisible). Looks only: drawn in code at boot or taken from the Kenney Tiny Dungeon sheet already in the project (CC0, no new files, no `ASSETS.md` change). No gameplay, timing or RNG change. Owner-picked RO effect art may replace these in phase 40.

## Today vs this slice

| Skill | Today | This slice |
|---|---|---|
| Bash | a white-orange starburst at the target, 150 ms | + a **sword swing** at the player toward the target (sheet frame 104, the sword Sight already uses, 32 px, sweeping 120° across the strike direction over 150 ms) + **slash streaks** at the target (sheet frame 62, three white diagonal stripes, drawn at splash diameter, rotated across the strike direction, fading over 250 ms) |
| Magnum Break fire bonus | a faint soft disc under the player (radius 24, alpha 0.15–0.35) | glow radius 36, alpha 0.30 / 0.45 / 0.60, **and the player sprite tinted fire light (`0xffe066`)** while the bonus is on |
| Provoke | thin red ring (3 px) growing; 10 px red mark over each vulnerable enemy (slice 15) | ring 5 px with a translucent red fill (alpha 0.2); **every enemy Provoke marks flashes red for 200 ms** (the hit flash, in red) |
| Endure | thin pale ring (2 px, radius 24) while active | ring 4 px, radius 28, **pulsing** (scale 0.9–1.1, 400 ms sine on the run clock) + a **shield icon** over the player's head (sheet frame 102, 16 px) while active |

Candidate tiles: `C:\Users\kakha\AppData\Local\Temp\claude\564ff60ed8249426\9c3fe0c0-c1ac-4718-9381-d2a51b593e6d\scratchpad\sheet.png` (the whole sheet at 4×; frame n is row ⌊n / 12⌋, column n mod 12). Frame 62 = white slash streaks, 104 = sword, 102 = round shield.

## Acceptance criteria

Common e2e setup: `?test=1&seed=1&class=swordman`, `ready`, `setSpawning(false)`, `setPickup(false)`, `setInvincible(true)` unless an AC says mortal; enemies through `__test.spawn` (hp option, root where positions matter).

- **AC-1: Bash swing and slash.** Given Bash L1 and a rooted brute (hp 100000) at (50, 0): on the strike frame `state().strikes` reports the swing visible at the player and the slash visible at the target (`slashX/Y` = the flash position), the slash rotated across the strike direction (`slashAngle` = strike angle + 90°, in degrees). The swing's angle goes from strike angle − 60° to + 60° over 150 ms of run clock (the formula gives ≈ strike angle + 6° at +83 ms; e2e allows ± 13° for the one-frame clock offset of the strike frame, and ± 5° of the formula otherwise), then hides; the slash alpha falls linearly and hides at +250 ms. Both freeze while paused and hide at run end. The pool `strikeFlashes` still totals 6, and new pools `strikeSwings` and `strikeSlashes` total 6 each, created at run start, never per strike.
- **AC-2: Fire bonus reads.** Given Magnum Break L1 and a brute in range: while the bonus is on, the glow shows at radius 36 and the player sprite's tint is `0xffe066` (`state().timedBonuses[0].playerTinted` true, read off the sprite); on the frame the bonus ends the tint is cleared (`0xffffff`). The hurt flicker (alpha 0.5 inside the hit window) still works while tinted. At run end and after a restart the player is untinted.
- **AC-3: Provoke reads.** Given Provoke L1 and rooted walkers at (100, 0) and (0, 140): on the Provoke frame both enemies flash red (tint fill in Provoke red `0xe02a2a`) for 200 ms of run clock (`state().feel.statusFlashing` 2), then their status tint returns (none for vulnerable). The ring draws with its fill (`state().novas` entry for Provoke reports `look: 'filledRing'`; its texture key stays `nova-provoke`). A damage hit during the red flash shows the normal white hit flash (a damage flash wins).
- **AC-4: Endure reads.** Player mortal. Given Endure L1 and a walker on the player: when Endure starts, the aura shows with a scale that moves between 0.9 and 1.1 (sampled at +0, +100, +200 ms) and the shield icon shows over the player's head (`state().buffs[0].iconVisible`, icon bottom 6 px above the sprite top); both hide when Endure ends, at run end and on restart.
- **AC-5: Looks only.** Every existing spec passes with no assertion changed; the seeded determinism specs (slice 14 two-page, slice 15 pinned record, classPool) are unchanged; the new images have no physics bodies and draw no RNG; `npm run bench` p95 ≤ 12 ms.

## Test plan

| AC | Unit | E2E | Other |
|---|---|---|---|
| AC-1 | swing-angle and slash-alpha formulas (pure, `skills/rules/skillLooks.ts`) | `tests/e2e/skillVisuals.spec.ts` | manual: Bash reads as a sword blow (QA screenshot) |
| AC-2 | | `skillVisuals.spec.ts` | manual: buffed state is obvious (QA) |
| AC-3 | flash colour/duration choice (pure, in `feel/rules/feel.ts`) | `skillVisuals.spec.ts` | manual (QA) |
| AC-4 | pulse formula (pure) | `skillVisuals.spec.ts` | manual (QA) |
| AC-5 | | all existing specs; `npm run bench` | |

## Out of scope

- Casting circle and skill name call-out (slice 18). RO effect art (phase 40). Other classes (their slices ship their own visible looks, decisions 2026-12-01).
- Sounds, damage numbers, status overlays other than the red Provoke flash.

## Decisions (owner, 2026-12-01)

1. Tiles: sword frame 104 for the swing, slash frame 62 at the target, shield frame 102 for Endure.
2. The player sprite is tinted fire light while the fire bonus is on (temporary; may be toned down later).

## Implementation plan

Looks only. No physics bodies, no RNG, no change to damage, timing or statuses. Every new image is preallocated at run start (CLAUDE.md rule 3) and animated on the run clock, so a pause freezes it. Follow `docs/code-rules.md`; nothing in a frame allocates.

### 1. Rules (pure, unit-tested)

**`skills/rules/skillLooks.ts`** (new):
- `swingAngleDeg(strikeAngleDeg, elapsedMs, durationMs, sweepDeg)` = strikeAngle − sweep/2 + sweep × clamp(elapsed / duration, 0, 1).
- `fadeAlpha(elapsedMs, durationMs)` = 1 − clamp(elapsed / duration, 0, 1) (the slash fade).
- `pulseScale(elapsedMs, periodMs, min, max)` = midpoint + half-range × sin(2π × elapsed / period); starts at the midpoint (1.0).

**`feel/rules/feel.ts`**: `statusFlashAllowed(damageFlashActive: boolean): boolean` → `!damageFlashActive` (a status flash never replaces a damage flash). A damage flash always replaces a status flash.

### 2. Data

- **`data/art.ts`**: `STRIKE_LOOK_ART = { swordFrame: 104, swordSize: 32, slashFrame: 62, slashSize: 32 }` and `BUFF_ICON_ART: Readonly<Record<'endure', { frame: number; size: number }>> = { endure: { frame: 102, size: 16 } }`.
- **`data/skills.ts`**:
  - `STRIKE_SWING_MS = 150`, `STRIKE_SWING_SWEEP_DEG = 120`, `STRIKE_SWING_OFFSET_PX = 18` (the sword sits that far from the player centre along its current angle, blade pointing out), `STRIKE_SLASH_MS = 250`.
  - Provoke `look: 'filledRing'` (the `look` union gains it; `plain` stays for future novas).
  - `BUFF_AURA = { strokePx: 4, radius: 28, pulseMs: 400, minScale: 0.9, maxScale: 1.1, iconGapPx: 6 }`.
  - `TIMED_BONUS_LOOK = { glowRadius: 36, alphas: [0.30, 0.45, 0.60], playerTint: 0xffe066 }` (the tint lives here, so a later bonus can use another colour field).
- **`data/feel.ts`**: `statusFlashMs: 200`.
- Stay as they are: `STRIKE_FLASH_MS` (150, asserted by slice 16) and Endure's texture key `aura-endure`.

### 3. Textures

- **`art/sheetTextures.ts`**: three new sheet textures, `TEXTURE_KEYS.strikeSword` (frame 104, 32 px), `TEXTURE_KEYS.strikeSlash` (frame 62, 32 px) and `BUFF_ICON_TEXTURE_KEYS.endure` = `'buff-icon-endure'` (frame 102, 16 px). They go through the existing `drawSpriteTexture`, so they show up in `state().art` source frames and are NEAREST.
- **`art/generatedTextures.ts`**:
  - Provoke's `filledRing` is a 5 px stroke plus a fill at alpha 0.2 in the skill colour.
  - The Endure aura is a 4 px ring at radius 28.
  - The bonus glow is radius 36 with the new alphas.

### 4. Skill modules

**`skills/kinds/strike/StrikeHitter.ts`**
- Per slot: a sword Image (depth 1.6), a slash Image (depth 1.55) and `strikeStartMs` / `strikeAngleDeg` arrays.
- Two new pools: `strikeSwings` (6) and `strikeSlashes` (6).
- On a strike (run not ended):
  - record the start and the angle from player to target (`Math.atan2`, degrees);
  - place the slash at the target with rotation angle + 90°, scaled to splash diameter (`2 × area / slashSize`).
- Each frame:
  - **Sword:** visible while `now − start < STRIKE_SWING_MS`, at `player centre + offset` along `swingAngleDeg(...)`, rotated so the blade points outward (the tile's blade points up: rotation = angle + 90°).
  - **Slash:** visible while `now − start < STRIKE_SLASH_MS`, alpha `fadeAlpha`.
- `hideEffects` hides both.
- Public getters for the latest strike: `swingVisible`, `swingAngleDeg`, `slashVisible`, `slashX/Y`, `slashAngleDeg`, `slashAlpha`.

**`skills/TimedBonuses.ts`**: on start → `player.setTint(TIMED_BONUS_LOOK.playerTint)`; when the last active bonus ends, in `hideEffects` and on run end → `player.clearTint()`. The hurt flicker uses alpha, so it still works while the player is tinted. Add `isPlayerTinted()`, read off the sprite (`player.isTinted && player.tintTopLeft === tint`).

**`skills/kinds/nova/NovaEmitter.ts`**: for a nova with damage 0 (Provoke), after `applyOnHitStatus`, an `'applied'` outcome calls the new hook `hooks.statusFlash(enemy, def.color)`. For this, `applyOnHitStatus` returns the outcome next to the roll flag, e.g. `{ rolled, outcome }` written into a reused result object; StrikeHitter ignores the outcome.

**`skills/kinds/skillKind.ts`**: `SkillHooks.statusFlash(enemy, color)`. **`run/GameScene.ts`** wires it to `feel.flashEnemyStatus(enemy, clock.elapsedMs, color)`.

**`feel/FeelSystem.ts`**:
- `Enemy` gains `flashDurationMs` (default `FEEL.flashMs`) and `flashIsStatus` (false), both reset on spawn like `flashStartMs`.
- `flashEnemy` (damage) sets duration 80 and `flashIsStatus` false.
- New `flashEnemyStatus(enemy, now, color)`: if `statusFlashAllowed(damage flash active)`, it starts a `setTintFill(color)` flash of `FEEL.statusFlashMs` with `flashIsStatus` true.
- `update` uses each enemy's own duration.
- `statusFlashingCount()` for `state().feel.statusFlashing`.
- StatusLookSystem keeps skipping enemies with `flashStartMs >= 0`, so the status tint returns after either flash.

**`skills/kinds/buff/SelfBuffs.ts`**: the aura scale is `pulseScale(now − activation, …)` while active. A shield icon Image per slot (`BUFF_ICON_TEXTURE_KEYS[id]`, depth 1.1) sits over the player while active: bottom edge = sprite top − `iconGapPx`, centred on x. Hidden when inactive, at run end and on restart. Getters: `auraScaleAt`, `isIconVisibleAt`, `iconBottomYAt`.

### 5. Test API

`state()` additions (debug readers only):
- `strikes` gains `swingVisible`, `swingAngle`, `slashVisible`, `slashX`, `slashY`, `slashAngle`, `slashAlpha`.
- `timedBonuses[]` gains `playerTinted`.
- `buffs[]` gains `iconVisible`, `iconBottomY`, `auraScale`.
- `novas[]` gains `look`.
- `feel` gains `statusFlashing`.
- Pools `strikeSwings` and `strikeSlashes` are listed by the registry.

### Files

- **New:** `skills/rules/skillLooks.ts`.
- **Changed:**
  - `data/{art,skills,feel}.ts`
  - `shared/textureKeys.ts`
  - `art/{sheetTextures,generatedTextures}.ts`
  - `skills/kinds/{skillKind.ts,onHitStatus.ts,nova/NovaEmitter.ts,strike/StrikeHitter.ts,buff/SelfBuffs.ts}`
  - `skills/TimedBonuses.ts`
  - `feel/{FeelSystem.ts,rules/feel.ts}`
  - `enemies/Enemy.ts`
  - `run/GameScene.ts`
  - `debug/testApi/{types.ts,state/buildState.ts,state/skillEffectsState.ts}`
- **Docs step:** code-overview, skill-look (temporary looks note), roadmap, decisions, perf.

### Verification

- `npm run verify` green with no existing assertion changed.
- New unit tests for `skillLooks` and `statusFlashAllowed`; e2e `tests/e2e/skillVisuals.spec.ts`.
- `npm run bench`: p95 ≤ 12 ms.
- QA screenshots: the Bash swing and slash, the tinted player during the fire bonus, red Provoke flashes, the Endure aura and shield.

## Amendments after QA (owner, 2026-12-01)

QA (verdict SHIP, 3 MINOR readability findings) showed three looks don't read well. The owner approved all three fixes; they replace the matching values above, and the 17b tests change with them.

1. **Bash slash streaks:** drawn **above** the starburst (slash depth 1.65; sword 1.6; starburst 1.5) and tinted **bright yellow `0xffe600`** (`STRIKE_LOOK_ART.slashTint`), so they stand out from the white hit flash. Timing (250 ms fade), rotation and size unchanged. `state().strikes.slashTint` reports the tint.
2. **Fire bonus:** the player sprite is **no longer multiply-tinted** (that turned the grey-blue knight olive). Instead an **additive overlay** shows while the bonus is on: a second Image of the player's own texture on top of the player (depth 1.05), same position, `flipX` and alpha, `BlendModes.ADD`, tinted fire main `0xff8a2a` at alpha 0.6 (`TIMED_BONUS_LOOK.overlayColor`, `overlayAlpha`; `playerTint` removed). The glow (radius 36) stays. AC-2 becomes: while the bonus is on, `state().timedBonuses[0].overlayVisible` is true, `playerTinted` is false (the player sprite stays untinted); on the frame the bonus ends the overlay hides; it hides at run end and after a restart; the hurt flicker still works (the overlay copies the player's alpha). `playerTinted` stays in state() as a guard that nothing tints the sprite.
3. **Endure shield icon:** **24 px** instead of 16 (`BUFF_ICON_ART.endure.size`); its bottom edge stays 6 px above the sprite top (`iconBottomY` unchanged).

**Code review (6 nits), fixed in the same pass:**
- The aura pulse uses a stored per-slot activation time (`activeSinceMs`), not `untilMs − duration`, so levelling Endure mid-buff doesn't jump the pulse.
- Every `buff` skill must have a `BUFF_ICON_ART` entry: the type is keyed by buff skill ids, or a data test checks it.
- `TimedBonuses` only removes its own overlay. Nothing clears player tints it didn't set.
- `StrikeHitter` moves the swing and slash looks into `skills/kinds/strike/StrikeLooks.ts` (file ≤ ~250 lines, ≤ 4 parameters).
- Provoke's filled-ring numbers move to `data/skills.ts` (`PROVOKE_RING = { strokePx: 5, fillAlpha: 0.2 }`).
- The spec's test-map module name is fixed (done).

## Report
**Status:** DONE · **Date:** 2026-12-01

| AC | Test | Result |
|---|---|---|
| AC-1 | `tests/unit/skills/skillLooks.test.ts`, `tests/unit/data/skillVisualsData.test.ts`, `tests/e2e/skillVisuals.spec.ts` "AC-1: …" | pass |
| AC-2 | `skillVisuals.spec.ts` "AC-2: …" (overlay, untinted sprite, pause, hurt, run end/restart) | pass |
| AC-3 | `tests/unit/feel/statusFlash.test.ts`, `skillVisuals.spec.ts` "AC-3: …" | pass |
| AC-4 | `skillLooks.test.ts` (pulse), `skillVisuals.spec.ts` "AC-4: …", data test (every buff has an icon) | pass |
| AC-5 | full `npm run verify` (966 unit, 539 e2e) with no earlier assertion changed except the one stale slice 17 look check (decisions); `npm run bench` before the amendments | pass |

**Done vs plan:** as planned, plus the "Amendments after QA": yellow slash above the starburst, an additive fire overlay instead of the multiply tint, a 24 px shield, `StrikeLooks.ts` split out, `activeSinceMs`, `PROVOKE_RING` in data.
**Problems:** the session hit its usage limit partway through the amendments (types and state wiring half done); resumed and finished in the main session.
**Open:** QA wasn't re-run on the amended looks (overlay, yellow slash, 24 px shield): owner to check by hand. Bench not re-run after the amendments (one extra preallocated image, hidden in the bench scenario).
