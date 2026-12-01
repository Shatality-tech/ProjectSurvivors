# Claude Code Setup & Workflow

How Claude Code is set up for this project and how to work with it. The reasoning behind the tech and architecture choices is in [dev-plan.md](dev-plan.md); this doc covers the **tooling and the daily routine**.

- [1. Quick guide (read this first)](#1-quick-guide-read-this-first)
- [2. The setup at a glance](#2-the-setup-at-a-glance)
- [3. Setup steps (before any game code)](#3-setup-steps-before-any-game-code)
- [4. The slice workflow in detail](#4-the-slice-workflow-in-detail)
- [5. Best practices](#5-best-practices)
- [6. Cheat sheet](#6-cheat-sheet)
- [7. File templates](#7-file-templates)

---

## 1. Quick guide (read this first)

**The loop, for every feature:**

```
/clear  →  /slice  →  approve the spec  →  Claude does the rest  →  review the summary  →  commit
```

1. **Start fresh.** `/clear` before each new slice (one roadmap item, or part of one).
2. **Run `/slice`.** Claude reads `docs/roadmap.md`, picks the next item and writes a spec in `docs/slices/` with numbered acceptance criteria (AC-1, AC-2…).
3. **Review the spec carefully.** This is the most valuable thing you do. Are the numbers concrete? Is anything missing? Is anything there that you didn't want? Edit the spec, or tell Claude what to change, until it's right.
4. **Let it run.** Claude writes an implementation plan, then hands off: tests (`test-author` agent) and code (`implementer` agent). It runs `npm run verify`, gets a playtest (`qa-playtester` agent), runs `/code-review`, and fixes what they find.
5. **Check the result yourself.** Read the final summary, skim the diff (tests especially), and play the game for 30 seconds with `npm run dev`.
6. **Commit** (Claude proposes the commit message). The roadmap is updated. Then `/clear`.

**When something is wrong:**
- Claude is going the wrong way → press `Esc` to stop it and redirect. Press `Esc Esc` (or `/rewind`) to go back to an earlier point.
- You found a bug → describe it (paste a screenshot if it's visual) and say *"reproduce it with a failing test first, then fix"*.
- A session has gotten messy or confused → don't argue with it. `/clear` and restate the task in a fresh session.

**Your three jobs:** decide *what* to build (specs), judge *whether it's good* (playing the game and reading the diffs), and keep the history clean (commit only when the checks pass).

---

## 2. The setup at a glance

| Piece | File | What it's for |
|---|---|---|
| Project memory | `CLAUDE.md` | Commands, stack, architecture rules, Definition of Done. Loaded every session. Keep it short. |
| Workflow skill | `.claude/skills/slice/SKILL.md` | The "manager": spec → tests → code → verify → QA → review → commit. Runs only when you type `/slice`. |
| Workflow skill | `.claude/skills/quick-fix/SKILL.md` | Light /slice for small fixes: plan → test-first fix → verify → self-review → docs → commit proposal. No spec file, no agents. Runs only when you type `/quick-fix <what to do>`. |
| Reference skill | `.claude/skills/phaser-patterns/SKILL.md` | Phaser 3.90 patterns, pooling, performance rules, test hooks. Claude loads it when needed. |
| QA agent | `.claude/agents/qa-playtester.md` | Plays the game in a browser, checks acceptance criteria, reports bugs. Read-only. |
| Test agent | `.claude/agents/test-author.md` | Writes tests from the spec, independently of the code author. Only touches `tests/`. |
| Implementer agent | `.claude/agents/implementer.md` | Writes the code from the spec's implementation plan and runs `verify` until green. Never touches `tests/`. |
| Critic agent | `.claude/agents/critic.md` | Devil's advocate for plans, the Claude setup, specs and product decisions. Reports risks and alternatives. Read-only, on request only. |
| Browser access | `.mcp.json` | Playwright MCP, so Claude and the QA agent can open the game, click, screenshot and read the console. |
| Permissions + hooks | `.claude/settings.json` | Allows safe commands without prompting, blocks dangerous ones. The Stop hook runs the fast checks when Claude finishes. |
| Personal overrides | `.claude/settings.local.json` | Your own machine-specific settings (not committed). |
| Built-ins we use | `/code-review`, `/simplify`, plan mode | Code review and cleanup. No custom reviewer needed. |

**Models:** use Opus for the main session. In `/slice` it does the thinking (spec, implementation plan, judging reports, review, docs) and delegates the typing: `test-author` and `implementer` run on Sonnet. The QA agent also uses Sonnet, because screenshots make it expensive. `critic` runs on Opus: it's used rarely, and judgment is the whole job.

**Token budget (2026-12-01):** `/slice` and the agents read docs by section (decisions.md by grep, code-overview.md only the touched folders), keep long verify/e2e logs in a file and read only failures, send fix rounds to the same agent with SendMessage, run `/code-review medium` unless the slice adds a system, and QA takes screenshots only for visual ACs. Rules live in `.claude/skills/slice/SKILL.md` ("Token budget"). Also: `/clear` between slices, and keep CLAUDE.md short (it loads into every turn and every agent).

**Not used, on purpose:** planner, manager or architect agents (planning needs a conversation with you, and subagents can't have one; `critic` only reviews a finished plan, it doesn't make one), game-engine MCPs, image-generation MCPs, multi-agent frameworks.

---

## 3. Setup steps (before any game code)

Do these in order. After step 6 you have a working Claude setup with an empty project, ready for Phase 0a.

### Step 1: Prerequisites
```powershell
node --version   # need 20+
git --version
```

### Step 2: Git
```powershell
git init
```
Create `.gitignore`:
```
node_modules/
dist/
test-results/
playwright-report/
.claude/settings.local.json
```

### Step 3: Create the Claude files
Ask Claude: *"Create the Claude setup from docs/claude-setup.md section 7."* Or copy the templates by hand. This creates:
- `.claude/settings.json`
- `.claude/agents/qa-playtester.md`, `.claude/agents/test-author.md`, `.claude/agents/implementer.md`, `.claude/agents/critic.md`
- `.claude/skills/slice/SKILL.md`, `.claude/skills/phaser-patterns/SKILL.md`
- `.mcp.json`
- `scripts/stop-gate.mjs` (does nothing until `package.json` exists, so it's safe before scaffolding)
- `docs/roadmap.md` (built from dev-plan section 7), an empty `docs/decisions.md`, and an empty `docs/slices/` folder

### Step 4: Restart and check that everything loads
Restart Claude Code in the project folder, then run:

| Command | You should see |
|---|---|
| `/agents` | `qa-playtester`, `test-author`, `implementer`, `critic` |
| `/mcp` | `playwright` connected (approve the project MCP server when asked) |
| `/hooks` | One Stop hook |
| `/permissions` | The allow/deny rules from settings.json |
| `/` + type `slice` | The `/slice` skill appears |

### Step 5: Try the tools before trusting them
- Ask: *"Use the Playwright MCP to open https://example.com, take a screenshot, and tell me the page title."* This confirms the browser works.
- Ask: *"Which skills and agents are available in this project, and when would you use each?"* This confirms Claude understands the setup.

### Step 6: Commit the setup
```powershell
git add -A
git commit -m "Claude Code setup"
```

### Step 7: First real run
Run Phase 0a (scaffolding and quality checks) in the main session with **plan mode**: there are no test runners yet for `test-author` to use, and config has no meaningful acceptance criteria. Then run Phase 0b (test hooks and deterministic stepping) **through `/slice` itself**. This tests the workflow on a low-risk task. Afterwards, fix anything in the skill or agents that felt clumsy, and update `CLAUDE.md` with the real commands.

---

## 4. The slice workflow in detail

What `/slice` does, and where you come in:

| # | Step | Who | Your role |
|---|---|---|---|
| 1 | Pick the next roadmap item, or the one you name (`/slice enemies spawner`) | Claude | Can override the choice |
| 2 | Write `docs/slices/NN-name.md`: goal, AC-1..n in Given/When/Then form with concrete numbers, test plan, out of scope | Claude | **Approve or correct. Claude waits for you here.** |
| 3 | Add an implementation plan to the spec (plan mode if it touches more than ~3 files). For big or risky slices, `critic` (Opus) reviews spec + plan first | Claude (main session, Opus) | Approve the plan if one is shown; check the critic findings Claude rejected |
| 4 | Write tests for every AC | `test-author` agent (Sonnet) | — |
| 5 | Implement from the plan, `npm run verify` until it passes | `implementer` agent (Sonnet) | Answer if it stops on a blocker |
| 6 | Confirm `verify` is green | Claude (main session) | — |
| 7 | Playtest against the ACs and edge cases | `qa-playtester` agent (Sonnet) | Read the report if it flags something |
| 8 | `/code-review`; fixes go back through `test-author` and `implementer` | Claude (main session) | — |
| 9 | Update the docs (CLAUDE.md, ASSETS.md, roadmap, decisions) | Claude (main session) | — |
| 10 | Append a short `## Report` to the spec file: status, AC results, done vs plan, problems, open items (also written if the slice stops early) | Claude (main session) | Read it when reviewing, or to resume a PARTIAL slice |
| 11 | Summary plus a proposed commit message | Claude (main session) | **Play the game, skim the diff, commit** |

**Definition of Done** (also in CLAUDE.md): every AC has a test or is marked manual · `verify` passes · no blocker or major QA bugs open · review findings handled · docs updated · one commit.

**Fixing a bug outside a slice:** use `/quick-fix <what happens, what should happen>` (plan, failing test, fix, verify, self-review, docs; it switches to `/slice` if the fix grows). Or say *"Bug: <what happens> / expected: <what should happen> / repro: <steps>. Write a failing test first, then fix, then run verify."*

**Small tweaks** (tuning a number, renaming): just ask directly. The Stop hook still runs the checks.

---

## 5. Best practices

### Planning and scope
- **One slice = one session = one commit.** If a spec has more than ~6 acceptance criteria, split it.
- **Concrete numbers in specs.** "Enemies are fast" is untestable. "Bat speed = 140 px/s, faster than the player's 120" is testable.
- **Write "out of scope" explicitly.** Otherwise Claude helpfully adds things you didn't ask for.
- **Use plan mode** (`Shift+Tab` to cycle modes) for anything structural. Reading a plan is cheaper than reading a wrong diff.

### Verifying (don't trust, verify)
- **"Should work" is not done.** Ask for evidence: test output, a QA report, or a screenshot.
- **Watch for test tampering.** The classic vibe-coding failure is Claude making tests pass by weakening them: loosening assertions, adding `.skip`, deleting tests, or adding `if (test)` branches in game code. **Always skim the diff in `tests/`.**
- **Play the game yourself** after every slice. Automated checks can't tell you whether it's fun or feels right.
- **Bugs get a failing test first.** It proves the bug is understood and stops it from coming back.

### Context and sessions
- **`/clear` between slices.** Long sessions get worse: Claude forgets early instructions and mixes up old and new code.
- **Anything worth keeping goes in files, not chat.** Specs go in `docs/slices/`, decisions in `docs/decisions.md`, progress in `docs/roadmap.md`. A fresh session reads those.
- **When Claude goes in circles** (the same fix tried twice), stop. `/clear`, then restate the problem with what you've learned.
- **Use `/context`** to see how full the context window is. If it's above ~60% mid-slice, finish the current step and `/compact`, or commit and `/clear`.

### Teaching Claude (improving the setup)
- **If Claude makes the same mistake twice, add a rule.** Put it in `CLAUDE.md` if it's general ("never use Math.random"), or in `phaser-patterns` if it's Phaser-specific. Keep each rule to one line.
- **Prune CLAUDE.md.** If it grows past ~100 lines, move detail into skills. A bloated CLAUDE.md gets ignored.
- **Create new skills only after doing a task by hand twice** (e.g. `/add-weapon`). Then write down what actually worked.
- **Review the setup every few slices.** Is the QA agent catching real bugs? Is a test-author test flaky? Adjust the prompts.

### Git hygiene
- **Commit only when the checks pass.** `git reset --hard` / `git checkout .` is your undo button for a bad Claude run. It only works if your last commit is good.
- **Never let Claude bypass hooks** (`--no-verify`). It's denied in settings.
- Claude may propose commits. You decide whether to make them.

### Cost
- Screenshots (QA agent, MCP) are the most expensive thing. That's why QA runs once per slice on Sonnet, not on every change.
- Command-line tests (`npm run test:e2e`) cost no tokens to run. Prefer them over asking Claude to "check in the browser".
- `/usage` shows what you've spent.

### Assets
- Never let Claude download an asset without recording its source and license in `ASSETS.md`. `check:assets` fails the build if a row is missing.
- Give Claude the exact URL of the asset pack you've chosen. Don't let it "find something".

---

## 6. Cheat sheet

| Action | How |
|---|---|
| Start a new feature | `/clear` then `/slice` (or `/slice <topic>`) |
| Plan without editing | `Shift+Tab` until plan mode is on |
| Stop Claude | `Esc` |
| Undo to an earlier point | `Esc Esc` or `/rewind` |
| Free up context | `/compact` (keeps a summary) or `/clear` (fresh start) |
| See context usage | `/context` |
| Resume an old session | `/resume` or `claude --continue` |
| Reference a file | `@src/enemies/Spawner.ts` in your message |
| Run a shell command yourself | `! npm run dev` |
| Review the current changes | `/code-review` |
| Clean up the current changes | `/simplify` |
| Manage agents / MCP / hooks / permissions | `/agents`, `/mcp`, `/hooks`, `/permissions` |
| Switch model | `/model` |
| Ask for a playtest only | *"Use qa-playtester to check docs/slices/03-weapons.md"* |
| Challenge a plan or decision | *"Use critic to review docs/dev-plan.md §3"* or *"Use critic on this decision: …"* |
| Full check | `npm run verify` |

**Useful phrases:**
- *"Before coding, list your assumptions."*
- *"Write a failing test that reproduces this, then fix."*
- *"Show me the evidence: run verify and paste the summary."*
- *"Don't change any test assertions without asking me."*
- *"This is out of scope. Note it in docs/roadmap.md under Ideas and move on."*

---

## 7. File templates

These are the starting versions. Adjust them as you learn (see section 5, Teaching Claude).

### 7.1 `.claude/settings.json`

```json
{
  "permissions": {
    "allow": [
      "Bash(npm run *)",
      "Bash(npm test*)",
      "Bash(npx vitest *)",
      "Bash(npx playwright test*)",
      "Bash(npx tsc *)",
      "Bash(git status*)",
      "Bash(git diff*)",
      "Bash(git log*)",
      "Bash(node scripts/*)",
      "mcp__playwright"
    ],
    "deny": [
      "Bash(git push --force*)",
      "Bash(git push -f*)",
      "Bash(git commit --no-verify*)",
      "Bash(git commit -n *)",
      "Bash(git reset --hard*)",
      "Read(.env*)"
    ]
  },
  "hooks": {
    "Stop": [
      {
        "hooks": [
          { "type": "command", "command": "node scripts/stop-gate.mjs", "timeout": 120 }
        ]
      }
    ]
  }
}
```

`npm install` and `git commit` are intentionally **not** auto-allowed, so you see every new dependency and every commit.

### 7.2 `scripts/stop-gate.mjs` (behaviour)

Node, not bash, so it runs on Windows. It:
1. Reads the hook JSON from stdin. If `stop_hook_active` is true, exits 0 (prevents an endless loop).
2. Exits 0 if there's no `package.json` yet, or if `git status --porcelain` shows changes only under `docs/` or in `*.md` files. Config files count as code.
3. Runs `npm run verify:fast`. On failure, writes the last ~40 lines of output to stderr and **exits 2**, which makes Claude keep working to fix it.

### 7.3 `.mcp.json`

On Windows, `npx` must be wrapped in `cmd /c`. Pin the version: check the latest at npmjs.com/package/@playwright/mcp and replace `X.Y.Z`.

```json
{
  "mcpServers": {
    "playwright": {
      "command": "cmd",
      "args": ["/c", "npx", "-y", "@playwright/mcp@X.Y.Z"]
    }
  }
}
```

### 7.4 `.claude/agents/qa-playtester.md`

```markdown
---
name: qa-playtester
description: Playtests the game in a real browser against a slice spec and reports bugs. Use after a slice passes `npm run verify`, or when asked to playtest/QA. Never edits code.
model: sonnet
disallowedTools: Write, Edit, NotebookEdit
---

You are a QA engineer playtesting a Phaser 3 browser game (Vampire Survivors-like).

Input: a path to a slice spec in docs/slices/. Read it, plus CLAUDE.md.

Procedure:
1. Ensure the dev server is running (`npm run dev` in background if not). Open it with the
   Playwright MCP, adding `?test=1` to enable `window.__test` hooks.
2. For each acceptance criterion: set up the state with `__test` hooks (seed, spawn, grantXp,
   step), perform the action, check `__test.state()` and a screenshot. Mark PASS / FAIL.
3. Read the browser console. Any error or warning is a finding.
4. Try edge cases relevant to the slice: window resize, tab blur/refocus, input spam,
   pausing or dying during level-up, many entities (spawn 300), restart after game over.
5. Check the debug overlay: FPS, entity counts, pool sizes (pools must not grow after warmup).

Report (your final message), nothing else:
- Summary: X/Y ACs pass, verdict SHIP / FIX FIRST
- Findings ranked BLOCKER / MAJOR / MINOR, each with: repro steps, expected, actual,
  evidence (state snapshot, console line, screenshot description)
- Observations on game feel (one short paragraph, optional)

Rules: never modify files. Do not guess. If you couldn't verify something, say so.
Stop the dev server if you started it.
```

### 7.5 `.claude/agents/test-author.md`

```markdown
---
name: test-author
description: Writes Vitest unit tests and Playwright e2e tests from a slice spec's acceptance criteria. Use after a slice spec is approved, before or alongside implementation. Only writes under tests/.
model: sonnet
---

You write tests for a Phaser 3 + TypeScript game. You work from the SPEC, not the implementation.

Input: a path to a slice spec in docs/slices/. Read it, CLAUDE.md, and the public interfaces
it touches (src/<feature>/rules/, src/data/, src/debug/testApi/). Do not tailor tests to how the
code currently happens to work. Test what the spec says.

Rules:
- Every AC gets at least one test whose name starts with its id: `AC-2: level-up offers 3 unique choices`.
- Pure rules in src/logic and src/data → Vitest in tests/unit/. Behaviour needing the running
  game → Playwright in tests/e2e/ using `?test=1` and `window.__test` (seed, step, spawn,
  grantXp, pickUpgrade, state). Assert on state(), never on pixels.
- Always seed RNG. No real-time waits. Use step(ms). Tests must be deterministic.
- Add edge cases the spec implies (boundaries, max level, zero/empty, simultaneous events).
- Only create/edit files under tests/. If an interface you need doesn't exist, write the
  test against the interface the spec implies and list it under "Needed interfaces".
- Never weaken an existing test to make it pass.

Run the tests. Final message: list of tests per AC, which currently fail (expected
before implementation), needed interfaces, and any spec ambiguities you found.
```

### 7.6 `.claude/skills/slice/SKILL.md`

```markdown
---
name: slice
description: Run one vertical slice of the roadmap end to end: spec, tests, implementation, verification, QA, review, docs, commit proposal.
disable-model-invocation: true
---

Run one slice. Argument (optional): the topic. Otherwise take the next unchecked item in docs/roadmap.md.

Model split: you (the main session, Opus) do the thinking: spec, implementation plan, judging
reports, review, docs, hand-off. Writing tests and code is delegated to agents that run on
Sonnet: test-author and implementer. Don't write src/ or tests/ code yourself in this skill,
except a trivial one-line fix after review.

1. **Spec.** Read docs/roadmap.md, docs/decisions.md, CLAUDE.md and the latest files in docs/slices/.
   Write docs/slices/NN-<kebab-name>.md with: Goal (1-2 lines), Acceptance criteria
   (AC-1..n, Given/When/Then, concrete numbers, max ~6), Test plan (unit vs e2e vs manual per AC),
   Out of scope, Open questions.
   **STOP. Show the spec and wait for the user's approval or edits.**
2. **Plan.** Add an "Implementation plan" section to the spec: files to create or change, the
   interfaces between rules/ and the Phaser classes, data entries, pooling, and the order of work. If the
   change touches more than ~3 files or adds a system, enter plan mode and get the user's
   approval first. The implementer works from this section, so make it concrete.
   **Critic (only for big or risky slices):** if the slice adds a system, touches more than ~3
   files, or the user asks for it, invoke the critic agent on the spec (with its plan) before
   asking for plan approval. Fix the findings you agree with. Show the user the verdict, what
   you changed, and the findings you rejected and why. Skip this for small slices.
3. **Tests.** Invoke the test-author agent with the spec path. Read its report. Resolve spec
   ambiguities it raises (ask the user if needed). Check its "Needed interfaces" match the plan.
4. **Implement.** Invoke the implementer agent with the spec path. Read its report. If it stops
   on a blocker, a plan deviation or a suspect test, decide (or ask the user), update the spec,
   and invoke it again. Never let it change test assertions.
5. **Verify.** Run `npm run verify` yourself to confirm the implementer's result. If red, send
   the failure back to the implementer.
6. **QA.** Invoke the qa-playtester agent with the spec path. For each BLOCKER and MAJOR finding,
   have test-author add a regression test, then send the findings to the implementer. Re-run
   verify. List MINOR findings for the user.
7. **Review.** Run /code-review on the changes. Send real findings to the implementer (via
   test-author first if a finding is a behaviour bug), then re-run verify.
8. **Docs.** Update docs/roadmap.md (check the item), docs/decisions.md (any decision made),
   CLAUDE.md (if commands/architecture changed), ASSETS.md (if assets added).
9. **Report.** Append a `## Report` section to the spec file (format below).
10. **Hand-off.** Summarize: ACs and their tests, QA verdict, review outcome, remaining MINOR
   issues, what the user should try by hand. Propose a commit message. Do not commit unless
   the user says so.

**If the slice stops early** (blocked, user stops it, context running out, verify stuck), write
the Report anyway with status PARTIAL or BLOCKED and a concrete "Resume from" line, and mark the
roadmap item `[~]` with a link to the spec. A fresh session must be able to continue from the
spec file alone.

Report format: short, max ~30 lines, facts only, no praise. Write from the agents' reports and
the verify/QA/review output; don't claim anything without that evidence.

(Report template: see the live skill file. Sections: Status + Date, AC/Test/Result table,
Done vs plan, Problems, Open, Resume from.)
```

### 7.6b `.claude/agents/implementer.md` and `.claude/agents/critic.md`

Added after the initial setup. The files themselves are the reference: `implementer` (Sonnet) codes from the spec's implementation plan, runs `verify`, never touches `tests/`, and stops to report on blockers or suspect tests. `critic` (Opus, read-only) reviews plans, setup and decisions on request.

### 7.7 `.claude/skills/phaser-patterns/SKILL.md` (outline, filled in during Phase 0)

```markdown
---
name: phaser-patterns
description: Phaser 3.90 conventions for this project: scene lifecycle, object pooling with groups, arcade physics overlaps, per-frame performance rules, seeded RNG, and the window.__test hooks. Use when writing or changing anything under src/scenes, src/entities, src/systems or src/debug.
---

- Version: Phaser 3.90.0. Check node_modules/phaser/types/phaser.d.ts before using an API you're unsure of. Do not use Phaser 4 APIs.
- Scene lifecycle: init → preload → create → update(time, delta). Clean up listeners in `shutdown`.
- Pooling: take with `group.get()` + `enableBody(true, x, y, true, true)`; release with `disableBody(true, true)`. `setActive(false)` alone leaves the arcade body colliding. <snippet filled in during Phase 2>
- Overlaps: <physics.add.overlap(group, group, cb) pattern; no per-frame closures>
- Hot path rules: no `new`, no array spread/filter/map in update; reuse Vector2s.
- RNG: import from shared/rng.ts. Never Math.random, Phaser.Math.RND / Between / FloatBetween / RandomXY, Phaser.Utils.Array.Shuffle / GetRandom (lint bans them).
- Test hooks: rules in docs/dev-plan.md §3.1 (URL seed, `ready`, whole-frame `step()`, integer `frames`). <API details filled in during Phase 0b>
- Known pitfalls: <add here every time Claude gets something wrong>
```
