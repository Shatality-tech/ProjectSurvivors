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

**Token budget (owner, 2026-12-01: quality first, but don't waste).**
- Read docs by section, not whole: roadmap "Next" + the phase's line; `docs/decisions.md` via
  grep for the topic plus its last ~15 lines; `docs/code-overview.md` only the folders the slice
  touches; only the previous slice spec. Tell agents the exact files/sections they need in the
  prompt, so they don't re-explore.
- Never let long logs into context: `npm run verify > <scratchpad>/verify.log 2>&1`, then grep
  the summary and failures (`passed|failed|error|✘`). Same for agents.
- Fix rounds (QA, review, verify failures) go to the **same** agent with SendMessage (its context
  is kept), not a new spawn. A new spawn only if the agent is gone.
- Critic only for slices that add a system (step 2). `/code-review medium` by default; `high`
  only for slices that add a system or touch hot paths/determinism.
- QA: one pass; it focuses on manual/visual ACs and edge cases (e2e already covers state()).

1. **Spec.** Read (by section, see Token budget) docs/roadmap.md, docs/decisions.md and the previous spec in docs/slices/.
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
5. **Verify.** Run the full `npm run verify` yourself (in the background) to confirm the
   implementer's result. If red, send the failure back to the implementer. **Full-suite budget
   (owner, 2026-12-10: it lags the PC):** at most two full `verify` runs per slice, this one and
   one before the hand-off if `src/` or `tests/` changed after it. Every other check (fix rounds,
   re-runs) is `npm run verify:related -- <specs>` with the specs the change touches. Never run
   bench, balance, QA or a second e2e suite at the same time as an e2e run.
6. **QA.** Invoke the qa-playtester agent with the spec path. For each BLOCKER and MAJOR finding,
   have test-author add a regression test, then send the findings to the implementer (it runs
   `verify:related`). List MINOR findings for the user.
7. **Review.** Run `/code-review medium` on the changes (`high` for systems, see Token budget). Send real findings to the implementer (via
   test-author first if a finding is a behaviour bug); the implementer runs `verify:related`.
   Then the second (final) full `npm run verify` if anything changed since step 5.
8. **Docs.** Update docs/roadmap.md (check the item), docs/decisions.md (any decision made),
   docs/code-overview.md (if modules, entities or key mechanisms changed),
   CLAUDE.md (if commands/architecture changed), ASSETS.md (if assets added).
9. **Report.** Append a `## Report` section to the spec file (format below).
10. **Hand-off.** Summarize: ACs and their tests, QA verdict, review outcome, remaining MINOR
   issues, what the user should try by hand. Propose a commit message. Do not commit unless
   the user says so.

**If the slice stops early** (blocked, user stops it, context running out, verify stuck), write
the Report anyway with status PARTIAL or BLOCKED and a concrete "Resume from" line, and mark the
roadmap item `[~]` with a link to the spec. A fresh session must be able to continue from the
spec file alone.

Report format: short, max ~20 lines, facts only, no praise. Write from the agents' reports and
the verify/QA/review output; don't claim anything without that evidence.

```markdown
## Report
**Status:** DONE | PARTIAL | BLOCKED · **Date:** YYYY-MM-DD

| AC | Test | Result |
|---|---|---|
| AC-1 | tests/unit/xp.test.ts "AC-1: ..." | pass / fail / manual: not checked |

**Done vs plan:** what differs from the Implementation plan and why (or "as planned").
**Problems:** each problem hit (agent blocker, verify failure, QA/review finding, spec gap)
and how it was resolved, one line each.
**Open:** MINOR findings, deferred items, ideas added to the roadmap, things not verified.
**Resume from:** (PARTIAL/BLOCKED only) the exact next step.
```
