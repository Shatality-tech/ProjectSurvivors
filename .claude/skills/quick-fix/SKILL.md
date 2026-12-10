---
name: quick-fix
description: A light /slice for small fixes and tweaks: plan, test-first fix, verify, short review, docs, commit proposal. The argument is what to do.
disable-model-invocation: true
argument-hint: <what to fix or change>
---

Run one quick fix. **The argument is the task**: what to fix or change, e.g.
`/quick-fix Bash card shows the wrong damage after Sword Mastery`. If there is no argument, ask
for one and stop.

Use this for bug fixes, balance tweaks, small behaviour changes and pool or data edits: about 1–3
`src/` files and no new system. The main session (you) plans and writes the code and tests
itself, with no spec file and no test-author/implementer/QA agents. Every rule in CLAUDE.md and
`docs/code-rules.md` still applies (test-first, never weaken tests, seeded RNG, no hot-path
allocations, rules/ without Phaser).

**Switch to `/slice`** and tell the user why if, during step 1 or later, the task turns out to
need a new system, a new skill kind or entity, new assets, more than ~3 `src/` files, or more than
~4 acceptance criteria.

**Token budget:** read only the files the fix touches, plus `docs/decisions.md` by grep for the
topic. Keep long logs in the scratchpad (`npm run verify > <scratchpad>/verify.log 2>&1`) and
grep for `passed|failed|error|✘|exit`.

1. **Understand.** Find the code involved (grep, then read the relevant parts). For a bug,
   reproduce it in your head from the code, or with a quick unit/e2e run. Grep
   `docs/decisions.md` and `docs/design-numbers.md` for the topic, so the fix doesn't undo a
   decision.
2. **Plan.** Show the user a short plan (max ~10 lines): what changes and in which files, the
   numbers, which tests get added and which existing tests change and why, and any doc updates.
   - **STOP and ask** (one AskUserQuestion, recommended option first) only when it matters: the
     request can be read more than one way, an existing test's expectation must change, or the
     fix alters a recorded decision or design number. Otherwise state your reading and go on.
3. **Test first.** Add or adjust tests that fail before the fix: unit tests for `rules/`,
   `data/` and `shared/`; e2e only when the behaviour lives in Phaser code. Name them after what
   they check (`Regression: ...` for bugs, or the owner request and date). Run them and confirm
   they are red for the right reason.
4. **Implement.** Make the smallest change that makes the tests green, following
   `docs/code-rules.md` (doc comments on exports, readable names). Run `npx prettier --write` on
   the touched files, then the touched unit test files with `npm run test -- <files>`.
5. **Verify.** While fixing, use `npm run verify:related -- <specs>` (the specs covering the
   change). Once green, run one full `npm run verify` (in the background, log to the scratchpad;
   owner, 2026-12-10: the full suite lags the PC, so run it once, not per attempt). If red, fix with
   `verify:related` and run the full one again only at the end. If the fix changes balance or a class's pool, also run one
   `npm run balance -- circle 1 smart --class <id>` and compare with the old code if the result
   looks worse.
6. **Review.** Read your own `git diff` once against `docs/code-rules.md` and the plan: leftover
   debug code, missing doc comments, allocations in `update()`, Phaser imports in `rules/`,
   weakened tests. Fix what you find. Run `/code-review low` only if the fix touches hot paths,
   determinism or more than 3 `src/` files.
7. **Docs.** Only what the fix changes: `docs/decisions.md` (one line, if a decision was made
   or changed), `docs/design-numbers.md` (if a number changed), `docs/code-overview.md` (if a
   module's behaviour or a field changed), the roadmap "Ideas" for out-of-scope findings.
8. **Hand-off.** Max ~10 lines: what changed, tests added or changed (and why), verify result
   (counts), balance result if run, what was not verified (no QA playtest: say what to try by
   hand). Propose a commit message. Do not commit unless the user says so.
