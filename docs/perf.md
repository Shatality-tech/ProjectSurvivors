# Performance log

One row per measurement. Budget (dev-plan §4.2): benchmark p95 step time ≤ 12 ms on the owner's machine. `step(60000)` is the e2e harness cost (3600 frames on an empty scene; Phase 0b AC-7), timed from Playwright including GPU drain.

| Date | Commit | Machine / renderer | Measurement | p50 | p95 | Total ms | Notes |
|---|---|---|---|---|---|---|---|
| 2026-11-29 | 31ca902 + slice 01 (uncommitted) | Windows 11, headless Chromium, SwiftShader (ANGLE Vulkan) | `step(60000)`, every frame rendered | – | – | 5515–6311 | Over the 5 s limit; led to decision to render only the last stepped frame |
| 2026-11-29 | 31ca902 + slice 01 (uncommitted) | Windows 11, headless Chromium, SwiftShader (ANGLE Vulkan) | `step(60000)`, `headlessStep` + last frame rendered | – | – | 20–24 | AC-7 e2e output |
