# Project Survivors

A simple Vampire Survivors-like game: auto-attacking hero, endless waves of enemies, XP gems, level-up upgrade choices, and a survive-as-long-as-you-can loop. Built by vibe coding with Claude Code.

## Core gameplay

- Move with WASD / arrow keys; weapons fire automatically.
- Enemies spawn in escalating waves from outside the screen and chase the player.
- Killed enemies drop XP gems; collecting enough XP triggers a level-up with a choice of 3 random upgrades (new weapon, weapon upgrade, passive stat).
- Run ends on death; the score is survival time and kills.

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

1. Scaffold project, player movement, camera
2. Enemy spawner and chase AI
3. Auto-attack weapons and projectiles
4. XP gems, leveling, upgrade selection UI
5. Waves/difficulty scaling, bosses
6. Audio, polish, menus, game over screen

## License

TBD. Asset licenses are tracked separately in `ASSETS.md`.
