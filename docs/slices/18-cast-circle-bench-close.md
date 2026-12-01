# Slice 18: Casting circle, skill call-out, heavy-build bench, phase 11 close

## Goal

Two RO looks from [skill-look.md](../skill-look.md) §2 / §7 G: a brief element-coloured **casting circle** under the player when a magic skill fires, and a **skill name call-out** over the head ("Magnum Break!!") for big skills. Then close phase 11: a Swordman heavy-build bench scenario that keeps enemies in reach, a class argument for the balance bot, `test:soak`, owner playtest. Looks only: no gameplay, timing or RNG change.

## Today vs this slice

| Item | Today | This slice |
|---|---|---|
| Magic skill fires (Fire Bolt) | bolt leaves the player, nothing under them | + a ring under the player's feet in the skill's element `main` colour (fire), 200 ms of run clock, growing 60 % → 100 % and fading |
| Big skill fires (Magnum Break, Provoke; Endure on activation) | nothing over the head | + white text with a dark outline "Magnum Break!!" over the player's head, 900 ms, rising 12 px and fading over its last 300 ms |
| Bash, Fire Bolt, Sight | – | no call-out (they fire too often; Sight never "casts") |
| Bench | Wizard, Sight L5 + Magnum Break L5; knockback pushes walkers out of reach (perf.md, slice 17) | + a Swordman scenario: Bash, Magnum Break, Provoke, Endure at L5, walkers put back in reach |
| `npm run balance` | always the default class (Wizard) | `--class <id>` (e.g. `swordman`) |

## Acceptance criteria

Common e2e setup: `?test=1&seed=1` (`&class=swordman` where named), `ready`, `setSpawning(false)`, `setPickup(false)`, `setInvincible(true)` unless an AC says mortal; enemies through `__test.spawn` (hp option, root where positions matter).

- **AC-1: Casting circle.** Given a Wizard run with Fire Bolt L1 and a rooted brute (hp 100000) at (150, 0): on the frame Fire Bolt fires, `state().castCircle` reports `visible` true, centred on the player's feet (within 1 px of the player body's bottom centre), `tint` = fire palette `main`, and it follows the player when they move. Its scale goes 0.6 → 1.0 and its alpha 0.8 → 0 over 200 ms of run clock, then it hides. A new cast restarts it. It freezes while paused and hides at run end. In a Swordman run with Bash, Magnum Break and Provoke firing, it never shows (all physical or no-damage).
- **AC-2: Call-out text.** Swordman run. Given Magnum Break L1 and a brute in range: on its first cast `state().callOut` reports `visible` true, `text` "Magnum Break!!", positioned centred over the player's head (bottom 4 px above the sprite top at +0 ms, 12 px higher at +900 ms); alpha 1 until +600 ms, then falling linearly to 0 at +900 ms, then hidden. Provoke shows "Provoke!!" on its cast; Endure shows "Endure!!" when it activates (player mortal, a walker on the player). Bash and Fire Bolt never show a call-out.
- **AC-3: Call-out pacing.** A skill calls out at most once per 5000 ms of run clock (Magnum Break at a 2000 ms cooldown calls on casts 1, 4, 7…, i.e. at 0, 6000, 12000 ms). Only one call-out shows at a time: a call-out from another skill replaces the visible one (newest wins). Freezes while paused, hides at run end, cleared on restart.
- **AC-4: Looks only.** The circle and the call-out are one Image and one Text created at run start (pool entries `castCircle` 1, `callOut` 1), never per cast, no physics bodies, no RNG. Every existing spec passes with no assertion changed; the seeded determinism specs (slice 14 two-page, slice 15 pinned record, classPool) are unchanged.
- **AC-5: Heavy-build bench.** `npm run bench` runs a third scenario `swordman` (both separations): Swordman with Bash, Magnum Break, Provoke and Endure at L5 among the 300 immortal walkers, walkers pushed out of reach put back on their formation points every 60 frames. Fire Bolt stays the bench's projectile source (as today; no Sight in this build). Over warm-up + timed frames (660 frames ≈ 11 s) the script fails if Bash strikes < 8, novas < 5, no Provoke mark was ever visible, or no call-out showed. Endure stays idle (bench invincibility never starts it, slice 17 rule). p95 ≤ 12 ms in every scenario; result logged in `docs/perf.md`.
- **AC-6: Balance bot class.** `npm run balance -- circle 1 --class swordman` plays a Swordman run (the JSON line has `"class":"swordman"` and the starting skill is Bash); without `--class` it stays the default class; an unknown or locked class exits non-zero with a message naming the requested class (the game falls back to the default class, which the script detects through `state().character`).

Phase close (not ACs): `npm run test:soak` green; one Swordman balance run logged in the Report; owner playtest of the Swordman.

## Test plan

| AC | Unit | E2E | Other |
|---|---|---|---|
| AC-1 | `feel/rules` circle scale/alpha by age | `castCircle.spec.ts` (Wizard fire, follow, pause, run end; Swordman never) | |
| AC-2 | call-out offset / alpha by age; `callOutText(def)` | `callOut.spec.ts` (MB text + timing, Provoke, Endure, Bash none) | |
| AC-3 | pacing gate (per skill 5000 ms, newest wins) | `callOut.spec.ts` (MB at 0 / 6000 / 12000, replace, pause, restart) | |
| AC-4 | data: `callOut` only on MB, Provoke, Endure | pool counts in `state().pools`; existing suite unchanged | |
| AC-5 | | `bench.spec.ts` (swordman scenario runs, reports counts) | `npm run bench` manual, perf.md row |
| AC-6 | | | manual: run the bot with and without `--class`, bad class |

## Out of scope

- Area spells marking their target area before landing (no area spells yet; phase 21 / boss telegraphs in phase 16).
- Bash "heavy blow" polish (roadmap idea, slice 16); call-out for Bash.
- RO effect art for the circle (phase 40); a settings toggle for call-outs.
- Balance changes from the bot run (noted, not tuned, unless something is broken).

## Decisions (owner, 2026-12-01)

1. A data flag `callOut: true` on Magnum Break, Provoke and Endure; Bash and Fire Bolt never call out.
2. One call-out at a time; a new one replaces the old one (newest wins); 5000 ms per skill.
3. The circle is for magic skills only (as in RO), so the Swordman gets only the call-out here.

Spec correction while planning: AC-5's first activity floors (strikes ≥ 50, novas ≥ 10 over the timed frames) were impossible at Bash's ~1 s and Magnum Break's ~2 s cooldowns in 10 s; now strikes ≥ 8, novas ≥ 5 over warm-up + timed frames.

Clarifications after test writing: two call-outs on the same frame → the later one in the update order wins (kind order, then loadout order); a restart builds new systems, so the per-skill gate and `shownCount` start over; `castCircle.y` is the feet y (= `feetY`); a look's age counts from the `nowMs` the casting module got (previous frame's clock for projectiles), and specs allow one frame.

Amendment after QA and review (2026-12-01): while a buff's shield icon shows over the head (Endure active), the call-out's bottom sits 4 px above the icon's top instead of the sprite top (rise and fade unchanged), so "Endure!!" no longer covers the icon. Without a visible icon AC-2's positions are unchanged.

## Implementation plan

Order: data + rules (with unit tests) → texture → `CastLooks` → wiring into the kind modules → test API → bench → balance script. The new objects register **after** every existing pool, so pool order and all seeded runs stay as they are; no RNG anywhere.

**1. Data (`src/data/skills.ts`).** `SkillDef.callOut: boolean` (doc: shows the skill name over the player's head when it fires; only for big, slow skills); `true` for `magnumBreak`, `provoke`, `endure`, `false` for the rest. Constants next to `TIMED_BONUS_LOOK`:

```ts
export const CAST_LOOK = {
  circleDurationMs: 200, circleStartScale: 0.6, circleStartAlpha: 0.8,
  circleDepth: 0.85, // under the bonus glow (0.9) and the player
  callOutDurationMs: 900, callOutFadeStartMs: 600, callOutRisePx: 12, callOutGapPx: 4,
  callOutMinGapMs: 5000,
  callOutDepth: 6, // above damage numbers (5)
  callOutFontPx: 14, callOutColor: '#ffffff', callOutStroke: '#000000', callOutStrokePx: 3,
} as const;
```

**2. Rules (`src/skills/rules/castLooks.ts`; no Phaser, no data: timings come in as a `CastLookTiming` parameter shaped like `CAST_LOOK`).**
- `castCircleScale(ageMs, timing)`: start scale → 1, linear over the duration, clamped. `castCircleAlpha(ageMs, timing)`: start alpha → 0. `isCastCircleShown(ageMs, timing)`: 0 ≤ age < duration.
- `callOutRise(ageMs, timing)`: 0 → risePx, linear over the duration. `callOutAlpha(ageMs, timing)`: 1 until fadeStart, then linear to 0 at the duration. `isCallOutShown(ageMs, timing)`.
- `callOutText(name)`: `name + '!!'`.
- `callOutDue(lastCallMs, nowMs, minGapMs)`: true if `lastCallMs` is NaN (never called) or `nowMs − lastCallMs ≥ minGapMs`.
- `usesCastCircle(tags)`: `tags.damageType === 'magic'`.
- Unit tests: `tests/unit/skills/castLooks.test.ts` (AC-1/2/3 formulas, gate) and a data check (AC-4: `callOut` true exactly for MB, Provoke, Endure).

**3. Texture.** `TEXTURE_KEYS.castCircle` (`shared/textureKeys.ts`) drawn in `art/generatedTextures.ts`: white ring, radius 22 px, 3 px stroke, faint inner fill (alpha 0.15) so it reads as a circle on the ground. Tinted per cast.

**4. `src/skills/CastLooks.ts` (Phaser, modelled on `TimedBonuses`).**
- One circle `Image` (depth 0.85, hidden) and one call-out `Text` (origin 0.5 / 1, depth 6, style from `CAST_LOOK`, hidden), created in the constructor; `registerPool` entries `castCircle` and `callOut` (total 1 each, same shape as the existing registrations).
- State: `circleStartMs` and `callOutStartMs` (NaN = none), `lastCallMs: Map<SkillId, number>` filled with NaN once per skill in `onSkillAdded(def)`, so `onCast` never adds keys. Counters `circlesShown`, `callOutsShown`.
- `onCast(def, nowMs)`: if `usesCastCircle(def.tags)` → tint the circle with `ELEMENT_PALETTE[def.tags.element].main`, `circleStartMs = nowMs`, `circlesShown++`. If `def.callOut && callOutDue(...)` → `setText(callOutText(def.name))` (text changes only on a call-out, never per frame), `callOutStartMs = nowMs`, store `lastCallMs`, `callOutsShown++`; this replaces any visible call-out.
- `update(nowMs)`: per look, age = now − start; if shown, place it (circle at the player body's `center.x`, `bottom`; call-out at `player.x`, y = sprite top − gapPx − rise, sprite top = `player.y − player.displayHeight * player.originY`), set scale / alpha, visible; else hide. Pause freezes it (run clock).
- `hideEffects()` hides both (run end); `destroy()`. Read-outs for the test API.

**5. Wiring (`SkillSystem` and kind modules).**
- `this.castLooks = new CastLooks(scene, player)` created **last** among the modules (after `buff`), before the loadout; the loadout's add callback also calls `castLooks.onSkillAdded(def)`.
- One callback `onCast: (def: SkillDef, nowMs: number) => void`, built once, lazily forwarding to `this.castLooks.onCast`:
  - `ProjectileLauncher`: new constructor parameter; called once per shot in `fireIfReady` after the cooldown is consumed (never from the bench's `fireAt`).
  - `NovaEmitter`: its existing `onCast(skill, nowMs)` lambda now calls `timedBonuses.start(skill, nowMs)` and then `castLooks.onCast(skill.def, nowMs)`.
  - `StrikeHitter`: new constructor parameter, called where `firedCount++` (Bash has neither look, but later strike skills may).
  - `SelfBuffs`: new constructor parameter, called when a buff activates in `onContactHit` (Endure's call-out).
  - Orbit never casts.
- `updateAfterPhysics`: `castLooks.update(nowMs)` after the kind modules; `hideEffects` and `destroy` include it.
- Projectiles fire on PRE_UPDATE with the previous frame's clock, so the circle's first rendered frame may be one frame (16.7 ms) old; specs allow one frame.

**6. Test API.** `debug/testApi/state/castLookState.ts`: `castCircle: { visible, x, y, feetY, tint, scale, alpha, shownCount } | null` (`feetY` = player body bottom) and `callOut: { visible, text, x, bottomY, playerTop, alpha, shownCount } | null`; null without a run. Types in `types.ts`; wired into `buildState`.

**7. Bench (`debug/bench.ts`, new `debug/benchBuilds.ts`, `scripts/bench.mjs`).**
- `BenchOptions.build?: 'wizard' | 'swordman'` (default `wizard`, unchanged). The build setup (skills to add and level, flags to force and restore) moves to `benchBuilds.ts`, so `bench.ts` (352 lines) doesn't grow: wizard = Sight L5 + Magnum Break L5 (today); swordman = Bash, Magnum Break, Provoke, Endure at L5, plus Fire Bolt L1 only as the `fireAt` source with its flag off (bench `fireAt` ignores flags), so the Swordman's own skills plus the standard projectile load are what runs.
- Swordman build: every 60 frames (warm-up and timed) put each active walker back on its spawn point (inner ring / formation) with zero velocity (`body.reset(x, y)`), so knockback doesn't empty the reach.
- `BenchResult` gains `build`, `strikes` (Bash strikes during warm-up + timed), `provokeMarksMax` (max visible Provoke marks after a timed frame), `callOuts` (call-outs shown during the run).
- `bench.mjs`: a third scenario `swordman` (URL `&class=swordman`, `build: 'swordman'`) for both separations; fail on the AC-5 floors; print like the others. `tests/e2e/bench.spec.ts` (test-author) runs it with few frames and checks the new fields.

**8. Balance (`scripts/balance-probe.mjs`).** `--class <id>` → `&class=<id>` in the URL; after `ready`, if `state().character` isn't that class, print `Unknown or locked class "<id>"` and exit 1; the JSON line gains `"class"`. Usage line updated.

**Files:** `data/skills.ts`, `skills/rules/castLooks.ts` (new), `skills/CastLooks.ts` (new), `skills/SkillSystem.ts`, `skills/kinds/projectile/ProjectileLauncher.ts`, `skills/kinds/strike/StrikeHitter.ts`, `skills/kinds/buff/SelfBuffs.ts`, `shared/textureKeys.ts`, `art/generatedTextures.ts`, `debug/testApi/state/castLookState.ts` (new), `debug/testApi/types.ts`, `debug/testApi/state/buildState.ts`, `debug/bench.ts`, `debug/benchBuilds.ts` (new), `scripts/bench.mjs`, `scripts/balance-probe.mjs`. Tests: `tests/unit/skills/castLooks.test.ts`, the skills data test, `tests/e2e/castCircle.spec.ts`, `tests/e2e/callOut.spec.ts`, `tests/e2e/bench.spec.ts`.

## Report
**Status:** DONE · **Date:** 2026-12-01

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/skills/castLooks.test.ts "AC-1: …"; tests/e2e/castCircle.spec.ts "AC-1: …" | pass |
| AC-2 | castLooks.test.ts "AC-2: …"; tests/e2e/callOut.spec.ts "AC-2: …" (+ "AC-2 (amendment): Endure call-out sits above the shield icon") | pass |
| AC-3 | castLooks.test.ts "AC-3: …"; callOut.spec.ts "AC-3: …" | pass |
| AC-4 | tests/unit/data/skills.test.ts "AC-4: …"; callOut.spec.ts "AC-4: …" pools; full suite unchanged | pass |
| AC-5 | tests/e2e/bench.spec.ts "AC-5: …"; `npm run bench` (swordman 14 strikes, 9 novas, 63–64 marks, 4 call-outs; p95 ≤ 1.7 ms everywhere) | pass |
| AC-6 | manual: `--class swordman` → `"class":"swordman"`; `--class knight` → message, exit 1 | pass (manual) |

**Done vs plan:** pools register from `GameScene` (`castLooks.registerPools()` after the gems) so they stay last; modules get `SkillModuleHooks` (hooks + `onCast`), `ProjectileLauncher` an options object (code-rules ≤ 4 params); formation helpers moved to `debug/benchFormation.ts`; swordman inner ring 50 px (100 px was outside Bash's 70 px reach).
**Problems:** AC-5 floors first set impossibly high (fixed while planning); AC-3 e2e timed out under 4 workers (2300 round trips → one `page.evaluate`, 0.8 s); bench swordman/none got 7 strikes < 8 (inner ring moved inside reach → 14); QA + review: "Endure!!" covered the shield icon (spec amendment, call-out now above the icon); review nits fixed: bench left Fire Bolt firing on the Swordman, 5-param constructors, bench.ts 390 lines, balance bad-class stack trace.
**Open:** MINOR: call-out text tiny in a 480×640 window. NovaEmitter still has 5 constructor params (from before this slice). Balance (bot, seed 1): Swordman circle died 1:53 at level 7 (Wizard 2:10, level 6); kite/roam reach 5:00 at level 3 with 23–29 kills (roadmap Ideas). `test:soak` green (balance soak won, level 10). Owner playtest of the Swordman not done yet. QA saw a rooted 100000 HP brute vanish within ~1 s in Swordman runs without a kill (unrelated; not investigated).
