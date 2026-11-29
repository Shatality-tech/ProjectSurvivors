# Performance log

One row per measurement. Budget (dev-plan §4.2): benchmark p95 step time ≤ 12 ms on the owner's machine. `step(60000)` is the e2e harness cost (3600 frames on an empty scene; Phase 0b AC-7), timed from Playwright including GPU drain.

| Date | Commit | Machine / renderer | Measurement | p50 | p95 | Total ms | Notes |
|---|---|---|---|---|---|---|---|
| 2026-11-29 | 31ca902 + slice 01 (uncommitted) | Windows 11, headless Chromium, SwiftShader (ANGLE Vulkan) | `step(60000)`, every frame rendered | – | – | 5515–6311 | Over the 5 s limit; led to decision to render only the last stepped frame |
| 2026-11-29 | 31ca902 + slice 01 (uncommitted) | Windows 11, headless Chromium, SwiftShader (ANGLE Vulkan) | `step(60000)`, `headlessStep` + last frame rendered | – | – | 20–24 | AC-7 e2e output |
| 2026-11-29 | 61d7851 + slice 03 (uncommitted) | Windows 11, headed Chromium, NVIDIA RTX 4070 Ti (ANGLE D3D11) | `npm run bench`: 300 walkers in a fixed formation converging on an idle player, 60 warm-up + 600 timed rendered steps; separation none | 0.20 | 0.40 | – | max 1.40 ms. In-page CPU time per step, overlay asleep |
| 2026-11-29 | 61d7851 + slice 03 (uncommitted) | same | same, separation arcade (group self-collider) | 0.50 | 0.80 | – | max 1.40 ms. **Chosen** (rule: arcade if ≤ 8 ms). Mostly the convergence/jam phase: fixed worst case. No projectiles/gems yet (Phases 3/4 extend the bench) |
| 2026-11-29 | 61d7851 + slice 03 after review fixes (uncommitted) | same | re-run, formation now centred on the player; none / arcade | 0.20 / 0.60 | 0.40 / 1.00 | – | max 1.40 / 1.70 ms. Run-to-run noise ±0.2 ms |
| 2026-11-29 | 61d7851 + slice 03 (uncommitted) | Windows 11, headless Chromium, SwiftShader | `step(60000)` e2e harness with the spawner on (≤ 20 enemies) | – | – | 169–193 | `step(600000)` ≈ 1.3 s |
| 2026-11-29 | 3776a7e + slice 04 (uncommitted) | Windows 11, headed Chromium, NVIDIA RTX 4070 Ti (ANGLE D3D11) | `npm run bench`: 300 immortal walkers in formation + ~200 bolts in flight (min 187–188 after each step), 60 warm-up + 600 timed steps; none / arcade | 0.50 / 0.90 | 0.80 / 1.10 | – | max 1.10 / 1.50 ms. Arcade in use; well under the 12 ms budget. Gems join in Phase 4 |
| 2026-11-29 | 6a874b8 + slice 05 (uncommitted) | Windows 11, headed Chromium, NVIDIA RTX 4070 Ti (ANGLE D3D11) | `npm run bench`: 300 immortal walkers + ~200 bolts (min 187/188) + 200 stationary gems (body-less images), 60 warm-up + 600 timed steps; none / arcade | 0.60 / 1.00 | 0.90 / 1.30 | – | max 1.30 / 2.20 ms. Arcade in use; +0.2 ms p95 vs Phase 3; well under 12 ms |
| 2026-11-29 | 6a874b8 + slice 05 after review fixes (uncommitted) | same | re-run (gems moved in `update()`, pickup off during bench); none / arcade | 0.50 / 0.90 | 0.80 / 1.20 | – | max 1.80 / 2.10 ms. Run-to-run noise ±0.2 ms |
