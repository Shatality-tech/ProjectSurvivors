# Slice 42b2: call-outs for every skill, Bash overhead chop, blunt Bowling Bash trail

Owner request, 2026-12-03. A side slice inside phase 42 (between 42b and 42c); looks and data only,
no new system, no balance change.

## Goal

Every skill with a cast moment calls its name over the hero. Bash gets its own look (an overhead
chop) so it no longer looks like Bowling Bash. Bowling Bash, a sword skill, loses the pointed
spear-like shape of its launch trail and streak.

## Acceptance criteria

- **AC-1 (data):** Given `SKILLS`, then `callOut` is `true` for every skill except Sight (`false`:
  an always-on orbit has no cast moment). Replaces the slice-18 rule "only Magnum Break, Provoke,
  Endure, …" (decision 2026-12-01).
- **AC-2 (strikes and bolts call out):** Given a Knight with only Bash (1000 ms cooldown) and a
  brute parked in reach, when strikes happen at 0, 1000, 2000 … ms, then the call-out reads
  `"Bash!!"` on strikes 1, 6 and 11 (at about 0, 5000 and 10000 ms; the 5 s per-skill gate is
  unchanged) and `shownCount` is 3 after 10.5 s. Given a Wizard with Fire Bolt and a brute in
  range, then the first bolt shows `"Fire Bolt!!"`.
- **AC-3 (procs call out on a block):** Given a Knight with Counter Attack L5 (40 %) and walkers
  touching the player (as in `counter.spec.ts`), while rolls happen without a block `callOut.shownCount`
  stays 0; on the frame `procs.blocks` first becomes 1 the call-out reads `"Counter Attack!!"`; a
  later block less than 5 s after it adds no call-out. Same for Death Bound's block
  (`"Death Bound!!"`, 40 %). Ignition Break's block-fired extra burst still shows no call-out.
- **AC-4 (Bash chop):** Given Bash strikes a target at (tx, ty), then on the strike frame the
  chop sword is visible directly above the target, blade pointing down (sprite angle 180°), its
  x = tx, its y moving from `ty - 40` to `ty - 8` over `STRIKE_CHOP_MS` = 100 ms, hidden from
  100 ms on. No sword swings at the player for Bash (`swingVisible` false). Damage, the impact
  flash and the slash still happen on the strike frame (unchanged timing).
- **AC-5 (Bowling Bash keeps the swing):** Given Bowling Bash strikes, then the sideways sword
  swing at the player shows (strike angle −60° → +60° over 150 ms, orange tint, 1.3× size), as
  before. Storm Blast likewise (mint). The old slice-16 Bash swing e2e checks move to Bowling Bash.
- **AC-6 (blunt trail):** Given Bowling Bash launches a target, then the dust trail and the orange
  motion streak use the new `launchBand` texture (a flat band with rounded ends, 64 × 8 px, the
  same size as `lineThrust` so the scaling math is unchanged), not `lineThrust`. Pierce and the
  other spear lines still use `lineThrust`.

## Test plan

| AC | Test |
|---|---|
| AC-1 | unit `tests/unit/data/skills.test.ts`: the two slice-18 `callOut` tests are rewritten to the new rule (owner request) |
| AC-2 | e2e `tests/e2e/callOut.spec.ts`: "Bash never" / "Fire Bolt never" become "Bash calls out on strikes 1, 6, 11" / "Fire Bolt calls out on its first bolt" |
| AC-3 | e2e `callOut.spec.ts`: Counter Attack and Death Bound blocks |
| AC-4 | unit `tests/unit/skills/skillLooks.test.ts` for the chop position rule; e2e `skillVisuals.spec.ts` reads the chop sword from `state().strikes` (new fields `chopVisible`, `chopX`, `chopY`, `chopAngle`) |
| AC-5 | e2e `skillVisuals.spec.ts`: the existing AC-1 swing checks run on Bowling Bash instead of Bash |
| AC-6 | e2e: `state().strikes.launchTrailTexture` (or a texture-key readout) equals `launchBand`; manual / QA: no pointed tip visible |

Manual / QA: call-outs feel (constant text over the hero with a full kit), the chop reads as a
heavy downward blow, Bash and Bowling Bash look clearly different.

## Out of scope

Sight call-out; Death Bound calling out when its reflect window opens (owner: on block only); a
look per passive; delaying damage to the moment the chop lands; real RO sprite effects.

## Open questions

1. With every skill calling out, a full Knight kit shows a call-out almost all the time (one text,
   newest replaces old). Keep the 5 s per-skill gate as is (recommended), or add a global gap?
2. The chop sword lands 100 ms after the flash and slash appear (damage stays on the strike frame
   so no test or balance timing moves). Recommended; the alternative is to delay the flash and
   slash to the landing.

## Implementation plan

Owner approved the spec as written (2026-12-03): 5 s per-skill gate only, no global gap; the chop
lands 100 ms after the flash and slash, damage timing unchanged.

**Data (`src/data/skills.ts`)**
- `callOut: true` on every entry except `sight` (stays `false`).
- `SkillLook` gains `'chop'`; `bash.look = 'chop'` (doc comment: Bash's overhead chop).
- New constants next to the swing ones: `STRIKE_CHOP_MS = 100`, `STRIKE_CHOP_START_RISE_PX = 40`,
  `STRIKE_CHOP_END_RISE_PX = 8` (px above the target centre), each with a doc comment.

**Rule (`src/skills/rules/skillLooks.ts`)**
- `chopRisePx(elapsedMs, durationMs, startRisePx, endRisePx): number`: linear from start to end
  over `durationMs`, clamped (uses `progressOf`). The sprite's y = target y − rise.

**Strike looks (`src/skills/kinds/strike/StrikeLooks.ts`, `StrikeHitter.ts`)**
- `StrikeWeaponLook` gains `'chop'`. `StrikeHitter.weaponLookOf`: `def.look === 'chop'` → `'chop'`
  (before the spear check).
- The chop reuses the slot's sword image (a slot holds one skill, so a slot either swings or chops;
  no new pool, `strikeSwings` counts the sword image either way). Per slot add `chopUntilMs`
  (Float64Array), `chopTargetX`, `chopTargetY` (Float64Array) and `isChop` (Uint8Array).
  `start`: weapon `'chop'` sets `swingUntilMs = 0`, `chopUntilMs = now + STRIKE_CHOP_MS`, stores the
  target, tint/scale as the swing does. `update` calls a new private `updateChop(slot, nowMs)` that
  places the sword at (targetX, targetY − chopRisePx(...)), angle 180 (tile blade points up), and
  hides it when over. `updateSword` must not hide a chopping slot's sword: give it a guard
  (`if (isChop[slot]) return;`) and let `updateChop` own visibility; `hide()` clears `chopUntilMs`.
  `refreshCounts` counts a slot's sword as visible while either window is open.
- Readouts: `swingVisible` = latest slot's sword visible and not chop; new getters `chopVisible`,
  `chopX`, `chopY`, `chopAngle` (latest slot; 0/false before the first strike).
- Update the class doc comment (Bash chops, Bowling Bash / Storm Blast swing, spears jab).

**Blunt trail (`src/shared/textureKeys.ts`, `src/art/generatedTextures.ts`, `LaunchTrails.ts`)**
- `TEXTURE_KEYS.launchBand = 'launch-band'`; drawn in `drawLineTextures` as
  `fillRoundedRect(0, 0, LINE_ART.thrustWidth, LINE_ART.thrustHeight, LINE_ART.thrustHeight / 2)`
  in white (same size as `lineThrust`, so `LaunchTrails`' scale math is unchanged).
- `LaunchTrails`: both the trail and streak images use `TEXTURE_KEYS.launchBand`. New readout
  `textureKey(): string` (the trail images' texture key) for the test API.

**Proc call-outs (`src/skills/kinds/proc/CounterProcs.ts`, `src/skills/SkillSystem.ts`)**
- `CounterProcOptions.onBlock` becomes `(def: SkillDef, nowMs: number) => void`; `tryBlock` passes
  the blocking skill's def. `SkillSystem` wires it to `this.nova.fireOnBlock(...)` then
  `onCast(def, nowMs)`. `fireOnBlock` stays without a call-out. No new RNG draw, no allocation
  (`onCast` is the existing prebuilt closure).

**Test API (`src/debug/testApi/types.ts`, `state/buildState.ts`)**
- `strikes` gains `chopVisible: boolean`, `chopX`, `chopY`, `chopAngle: number`,
  `launchTrailTexture: string`.

**Order:** data + rule (unit tests green) → StrikeLooks/StrikeHitter chop → texture + trails →
proc wiring → test API → e2e. Pool registration order and RNG draws are unchanged, so seeded runs
and the balance bot give the same numbers (check one `npm run balance -- circle 1 smart --class knight`
against the 42b result is not needed: no gameplay change).

**Tests to change (owner request):** `tests/unit/data/skills.test.ts` slice-18 `callOut` tests;
`tests/e2e/callOut.spec.ts` "Bash never" / "Fire Bolt never"; `tests/e2e/skillVisuals.spec.ts` AC-1
swing checks move from Bash to Bowling Bash (same formula, orange tint, 1.3× scale).

**Docs:** `docs/design-numbers.md` (Bash chop look, Bowling Bash trail band, call-outs for all),
`docs/decisions.md` (supersedes the 2026-12-01 call-out line), `docs/skill-look.md` row G if it
says "only big skills", `docs/code-overview.md` if it lists call-out skills.

## Report
**Status:** DONE · **Date:** 2026-12-03

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/data/skills.test.ts "AC-1: callOut is true for every skill except Sight", "AC-1: every skill has a boolean callOut and only Sight …" | pass |
| AC-2 | tests/e2e/callOut.spec.ts "AC-2: Bash calls out "Bash!!" on strikes 1, 6 and 11 …", "AC-2: Fire Bolt shows "Fire Bolt!!" on its first bolt" | pass |
| AC-3 | callOut.spec.ts "AC-3: Counter Attack L5 calls out … on its first block only …", "AC-3: Death Bound calls out …"; "Regression (slice 42b2 review): a proc block that kills the boss ends the run without adding a call-out" | pass |
| AC-4 | tests/unit/skills/skillLooks.test.ts `chopRisePx` (5); skills.test.ts "AC-4: Bash uses the chop look", "AC-4: chop constants …"; tests/e2e/skillVisuals.spec.ts AC-4 chop tests (strike frame, rise over 100 ms, target at the left, Bowling Bash does not chop) | pass |
| AC-5 | skillVisuals.spec.ts "AC-5: Bowling Bash swing and slash" (the slice-16 swing checks, moved from Bash) | pass |
| AC-6 | skillVisuals.spec.ts "AC-6: after a Bowling Bash launch the trail texture is launch-band"; QA screenshot: flat band, no tip | pass |

**Done vs plan:** as planned, plus: the `slashTint` readout now reads the latest strike's slot (it read slot 0, wrong once Bowling Bash sits in slot 1); call-out texts are built once per skill in `CastLooks.onSkillAdded` (review: no string per call-out); `chopX/Y/Angle` read 0 unless the latest strike chopped.
**Problems:** `knightKit.test.ts` still expected Bash's plain look, so it was moved to `'chop'` (owner request); the moved run-end AC-5 test couldn't end the run because Bowling Bash launches the lone walker, so it now spawns a fresh walker on the player every 500 ms (hide assertions unchanged); review: a killing proc block recorded a call-out after the run ended, so a regression test was added and `onCast` is skipped once the run ended; review comment/doc nits fixed (broken StrikeLooks class doc, misplaced field doc, constant docs, texture doc, code-overview rows).
**Verify:** unit 1625/1625, e2e 906/906. Bench (two runs plus a same-day baseline on 8041d9a): knight p95 1.80 / 2.00 ms vs baseline 1.70 / 2.00, no measurable cost (docs/perf.md).
**Open:** QA MINOR 1: Endure's (and likely the procs') call-out is replaced by the next strike's call-out within a frame, so it can't be read. MINOR 2: with a full kit a call-out shows about every 2 s and overlaps damage numbers (both in roadmap Ideas; owner-approved design, no global gap). MINOR 3 (tooling): Playwright MCP screenshots save only inside the repo. Not seen by QA: the Wizard/Fire Bolt and Sight by eye, the chop from every side, Counter Attack/Death Bound blocks by eye (e2e covers them), restart and tab blur.
