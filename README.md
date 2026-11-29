# Project Survivors

A simple Vampire Survivors-like game: auto-attacking hero, escalating waves of enemies, XP gems, level-up upgrade choices, and a 5-minute run that ends with a boss. Built by vibe coding with Claude Code.

## Core gameplay

- Move with WASD / arrow keys; weapons fire automatically.
- Enemies spawn in escalating waves from outside the screen and chase the player.
- Killed enemies drop XP gems; collecting enough XP triggers a level-up with a choice of 3 random upgrades (new weapon, weapon upgrade, passive stat).
- A boss arrives at 4:00. Kill it before the timer reaches 5:00 to win; dying or running out of time loses. The end screen shows time survived, kills and level.

## Tech stack (planned)

- **TypeScript** + **Vite** for tooling
- **Phaser 3** for rendering, input, and arcade physics
- Runs in the browser; no backend

## Getting started

Not scaffolded yet. Once the project exists:

```bash
npm install
npm run dev      # local dev server
npm run build    # production build
```

## Assets policy

All art, sound, and music must be either AI-generated or free to use. Track every asset in [`ASSETS.md`](ASSETS.md) with its source and license.

- **Art:** [Kenney](https://kenney.nl/assets) (CC0), [OpenGameArt](https://opengameart.org) (check each license), or AI-generated sprites
- **SFX:** [jsfxr / sfxr](https://sfxr.me) (generated), [Freesound](https://freesound.org) (CC0 only), Kenney audio packs
- **Music:** AI-generated (e.g. Suno, Udio; check the terms for commercial use) or CC0 tracks from OpenGameArt

## Roadmap

See [`docs/roadmap.md`](docs/roadmap.md). The full plan is in [`docs/dev-plan.md`](docs/dev-plan.md).

## License

TBD. Asset licenses are tracked separately in `ASSETS.md`.
