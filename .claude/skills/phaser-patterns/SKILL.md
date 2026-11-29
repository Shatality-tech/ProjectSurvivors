---
name: phaser-patterns
description: Phaser 3.90 conventions for this project: scene lifecycle, object pooling with groups, arcade physics overlaps, per-frame performance rules, seeded RNG, and the window.__test hooks. Use when writing or changing anything under src/scenes, src/entities, src/systems or src/debug.
---

- Version: Phaser 3.90.0. Check node_modules/phaser/types/phaser.d.ts before using an API you're unsure of. Do not use Phaser 4 APIs.
- Scene lifecycle: init → preload → create → update(time, delta). Clean up listeners in `shutdown`.
- Pooling: take with `group.get()` + `enableBody(true, x, y, true, true)`; release with `disableBody(true, true)`. `setActive(false)` alone leaves the arcade body colliding. <snippet filled in during Phase 2>
- Overlaps: <physics.add.overlap(group, group, cb) pattern; no per-frame closures>
- Hot path rules: no `new`, no array spread/filter/map in update; reuse Vector2s.
- RNG: import from util/rng.ts. Never Math.random, Phaser.Math.RND / Between / FloatBetween / RandomXY, Phaser.Utils.Array.Shuffle / GetRandom (lint bans them).
- Test hooks: rules in docs/dev-plan.md §3.1 (URL seed, `ready`, whole-frame `step()`, integer `frames`). <API details filled in during Phase 0b>
- Known pitfalls: <add here every time Claude gets something wrong>
