---
name: phaser-patterns
description: Phaser 3.90 conventions for this project: scene lifecycle, object pooling with groups, arcade physics overlaps, per-frame performance rules, seeded RNG, and the window.__test hooks. Use when writing or changing anything under src/scenes, src/entities, src/systems or src/debug.
---

- Version: Phaser 3.90.0. Check node_modules/phaser/types/phaser.d.ts before using an API you're unsure of. Do not use Phaser 4 APIs.
- Scene lifecycle: init → preload → create → update(time, delta). Clean up listeners in `shutdown`.
- Pooling: <group.get() / setActive / setVisible / body.enable snippet>
- Overlaps: <physics.add.overlap(group, group, cb) pattern; no per-frame closures>
- Hot path rules: no `new`, no array spread/filter/map in update; reuse Vector2s.
- RNG: import from util/rng.ts; never Math.random / Phaser.Math.Between.
- Test hooks: <API of window.__test and how step() works>
- Known pitfalls: <add here every time Claude gets something wrong>
