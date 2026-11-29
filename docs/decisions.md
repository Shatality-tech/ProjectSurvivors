# Decisions

One line per decision: `YYYY-MM-DD: decision. Reason.` Read before revisiting a choice; append when making one.

2026-11-29: Pinned Playwright MCP to @playwright/mcp@0.0.86 in `.mcp.json`. Latest on npm at setup time; pinned so the QA agent's browser tooling doesn't change underneath us.
2026-11-29: Added a read-only `critic` agent on Opus for reviewing plans, the Claude setup, specs and product decisions. Owner wanted an independent devil's advocate; Opus because it's used rarely and judgment is the whole job.
2026-11-29: /slice splits models: main session (Opus) does spec, implementation plan, review and docs; new `implementer` agent and `test-author` run on Sonnet. Owner wanted Opus for planning and cheaper Sonnet for development and tests; the plan lives in the spec so the implementer has the context.
2026-11-29: /slice runs `critic` on spec + plan only for slices that add a system, touch >3 files, or on request. A fresh review catches plan mistakes before code is written; skipped on small slices to save an Opus call.
2026-11-29: Each slice ends with a short `## Report` section in its spec file (status, AC results, done vs plan, problems, open items, resume point), also written when a slice stops early. Owner wants reviewable records and a way to resume unfinished work; same file keeps plan and outcome side by side.
