# Slice 12: Audio: generated SFX, CC0 music, Phase 6 close (Phase 6, part 3 of 3)

## Goal

Give every key game event a short sound, and give the game three music tracks that flow into each other with no hard cut: town on the menu, battle during the run, a boss battle once the boss appears. Sound effects come from a script in the repo (no new dependency, deterministic output, so we own them); music comes from one CC0 pack the owner downloaded. Audio never touches game state, the run clock or `gameRng()`, so seeded runs stay identical. Then close Phase 6: `test:soak` green, `bench` p95 ≤ 12 ms logged, roadmap item 6 checked.

## Assets

- **SFX:** `scripts/gen-sfx.mjs` (new, plain Node, no dependency) synthesises each sound (square/triangle/noise oscillators, pitch slides, ADSR envelope, a fixed-seed noise generator) and writes 16-bit mono PCM WAV at 22 050 Hz to `public/assets/audio/sfx/<key>.wav`. The files are committed. Each one gets an `ASSETS.md` row: source `scripts/gen-sfx.mjs (this repo)`, author `Project Survivors (generated)`, license `CC0 1.0`. Sound recipes live in the script, not in `src/data/`.
- **Music:** [15 Melodic RPG Chiptunes](https://opengameart.org/content/15-melodic-rpg-chiptunes) by Aureolus_Omicron (OpenGameArt; the owner downloaded it into `assets-sources/15_melodic_rpg_chiptunes_ogg.zip`). Three files are copied unmodified to `public/assets/audio/music/`, one `ASSETS.md` row each (CC0 1.0 per the OpenGameArt page, confirmed by the owner; the zip has no license file). `assets-sources/` is added to `.gitignore`; only the 3 used OGGs go into the repo.

| Track | File | Length | Size | Loops |
|---|---|---|---|---|
| `menu` | `rpgchip03_town.ogg` | 1:47.7 | 2.8 MB | yes |
| `battle` | `rpgchip13_battle_1.ogg` | 2:17.1 | 4.2 MB | yes |
| `boss` | `rpgchip14_battle_2.ogg` | 1:47.4 | 2.8 MB | yes |

All three are OGG Vorbis, 44.1 kHz stereo, 256 kbps: 9.8 MB in total, about 124 MB once decoded. There's no ffmpeg on this machine to re-encode them. OGG doesn't play in some older Safari versions; accepted for the MVP.

**Music loads in the background** (critic): Boot loads only the SFX (small) and the art. The music loads afterwards in a non-blocking loader, so neither the first screen nor `ready` waits for 9.8 MB. `state().audio.loaded` fills in as tracks arrive. A track requested before it has loaded (e.g. menu music while town is still loading) starts with its normal fade once it arrives, if it is still the current track. Boot time and the `verify` duration are measured before and after and logged in the Report.

## Music flow

Crossfades are equal-power: the outgoing gain is `cos(p·π/2)`, the incoming gain `sin(p·π/2)` (`p` = fade progress 0..1), each multiplied by the track volume. In a crossfade from a track at full volume, the loudness doesn't dip in the middle: the old track drains away while the new one rises, with no hard cut. An interrupted fade (e.g. Start pressed during the menu fade-in) continues smoothly from the current gains but isn't exactly equal-power.

An incoming track starts from its beginning, unless it is still audible because it's fading out. In that case it rises again from where it is, which is smoother than jumping back to the start. Example: a restart within 1.5 s of GameOver. Fades run on game steps (frame delta, `FRAME_MS` under `step()`), not on the run clock, so they continue through level-up and the Esc pause and stay deterministic in tests.

**Frame rule:** a requested track starts playing at once (volume 0). Fades advance on `POST_STEP`, after the scene updates, so a fade requested in a scene's `update()` moves on that same frame. *(Changed during implementation from `STEP`, which runs before the scene updates: with `STEP`, a restart during a fade-out applied one more fade-out frame before the reversal, so music.spec "no jump" failed by a one-frame dip.)*

| When | From → to | Fade |
|---|---|---|
| Menu shown | silence → `menu` | fade in 1.5 s |
| Run starts (Start, or restart after GameOver) | `menu` or silence → `battle` | crossfade 2.5 s |
| Boss spawns (4:00 since the owner's change after hand-off; 3:30 before) | `battle` → `boss` | crossfade 4.0 s |
| Run ends (any outcome) | current → silence, then the `win`/`lose` jingle | fade out 1.5 s; the jingle starts when the fade starts |

A transition that starts mid-fade continues from the current gains, with no jump. Example: dying 1 s into the boss crossfade fades both tracks out from where they are. Music volume is 0.35 for every track (the owner tunes it after QA). Tab blur: Phaser's `pauseOnBlur` pauses all sound and resumes it on focus.

## Sounds

| Key | Event | Character | Max length | Min gap (run clock) |
|---|---|---|---|---|
| `shoot` | a Fireball (Bolt) shot fires (once per shot, not per bolt) | short soft "fwip", falling pitch | 0.15 s | 60 ms |
| `hit` | any weapon damages an enemy without killing it | short click/thud | 0.10 s | 50 ms |
| `kill` | a regular enemy dies | short pop, a bit lower | 0.20 s | 50 ms |
| `pickup` | a gem is collected | short high blip, rising | 0.12 s | 40 ms |
| `pulse` | Pulse fires | low "whum" | 0.35 s | 0 |
| `hurt` | the player takes damage | harsh low buzz | 0.25 s | 0 (the 500 ms hit window spaces it) |
| `levelUp` | the level-up overlay opens | rising 3-note arpeggio | 0.6 s | 0 |
| `select` | a level-up card is picked, or Start is pressed on the menu | UI click | 0.10 s | 0 |
| `bossSpawn` | the boss spawns | long low growl/rumble | 1.2 s | 0 |
| `win` | the run ends with `won` | short major jingle | 2.0 s | 0 |
| `lose` | the run ends with `died` or `timeUp` | short falling minor jingle | 2.0 s | 0 |

The min gap keeps crowd hits from turning into noise: a sound blocked by the gate is skipped, not queued. Per-key volumes, gaps, music tracks and fade times go in `data/audio.ts` (new) and `docs/design-numbers.md` §11 (new). SFX volumes start at 0.2–0.6 by ear, then QA and the owner tune them.

## Acceptance criteria

Common e2e setup unless stated: `/?test=1&seed=1`, `ready`, `setSpawning(false)`, `setPickup(false)`, player idle at (0, 0). New state goes in a top-level `state().audio` (existing tests check exact shapes).

**AC-1: Audio data, SFX gate and crossfade math (unit).**
- `data/audio.ts` has one entry per SFX key in the table above: a file path under `assets/audio/`, `volume` in (0, 1], `minGapMs` ≥ 0 matching the table. It also has the three music tracks (`menu`, `battle`, `boss`), each with a path, `volume` 0.35 and `loop: true`, and the four fade durations from the Music flow table.
- `logic/sfxGate.ts` `SfxGate` (typed arrays, no allocation in `tryPlay`): `tryPlay(keyIndex, nowMs)` returns true and records `nowMs` when the key has never played or `nowMs − last ≥ minGapMs`; otherwise it returns false. Keys don't affect each other; `reset()` forgets every key (new run). Examples with `hit` (50 ms): plays at 0 → true, 30 → false, 50 → true, 99 → false, 100 → true.
- `logic/crossfade.ts`: `fadeInGain(p) = sin(p·π/2)` and `fadeOutGain(p) = cos(p·π/2)`, with `p` clamped to [0, 1]; `fadeInGain² + fadeOutGain² = 1` for any `p` (within 1e-9); `fadeProgress(elapsedMs, durationMs)` clamps to [0, 1] and returns 1 for duration 0.
- `logic/musicMixer.ts` `MusicMixer` (pure, no Phaser): per-track gain 0..1; `play(track, fadeMs)`, `stopAll(fadeMs)`, `advance(deltaMs)`. A request mid-fade starts from the current gains, so no gain jumps. Tracks that are fading out never rise. A track whose gain reaches 0 at the end of a fade is reported stopped, and a newly requested track is reported as started from the beginning. Examples: `play('menu', 1500)`, `advance(750)` → menu gain `sin(π/4)`; `play('battle', 2500)`, `advance(2500)` → battle 1, menu 0 and stopped.

**AC-2: Generated SFX are reproducible and well-formed (unit).**
- Generating the sounds in memory reproduces the committed `public/assets/audio/sfx/*.wav`, one file per SFX key and no others: identical headers and sample count, every sample within ±1 LSB. The ±1 LSB allows for `Math.sin`/`exp` results changing between Node/V8 versions (local vs CI Node 22.22.0); V8's bundled fdlibm doesn't depend on the OS. The script exports its generator; running it as a CLI writes the files.
- Each file is a valid RIFF/WAVE, PCM, mono, 16-bit, 22 050 Hz.
- Its duration is within the table's max length and at least 0.04 s.
- Its peak is at most −1 dBFS (no clipping) and at least −20 dBFS (not silent).
- It starts and ends within ±1 % of full scale (no click).
- `npm run check:assets` passes with every new file (SFX and music) listed in `ASSETS.md`.

**AC-3: Sounds load (e2e).**
- First, `state().audio.contextState === 'running'`, so a machine where autoplay is blocked fails with a clear message.
- After `ready`, `state().audio.loaded` lists every SFX key. Within 15 s of real time (`waitForFunction`; music loads in the background), it also lists the three music tracks, each present in Phaser's audio cache.
- The page logged no console errors, also with `&menu=1` before Start.

**AC-4: Game events play SFX (e2e).** `state().audio.played` = the per-key count of sounds that passed the gate and were handed to Phaser this run. Our audio system counts them, so the count doesn't depend on whether headless Chromium actually outputs sound. Each case starts from a fresh run with zero counts:
- Bolt on, one brute at (100, 0) (survives a 10-dmg bolt): step until its HP drops → `shoot ≥ 1`, `hit ≥ 1`, `kill === 0`; keep stepping until it dies → `kill === 1`.
- Gate: take Pulse (`setUpgradePool(['pulse'])`, `grantXp`, `pickUpgrade(0)`) with no enemies near, Bolt off; spawn 5 brutes within 60 px; `step(17)` → all 5 HP dropped on that frame, `pulse === 1`, `hit === 1` (not 5).
- `dropGem` on the player with pickup on, `step(100)` → `pickup ≥ 1`. `grantXp` to the next level, `step(17)` → `levelUp === 1`; `pickUpgrade(0)` → `select === 1`.
- `setInvincible(false)`, Bolt off, walker on the player, `step(17)` → `hurt === 1`.
- `spawn` the boss → `bossSpawn === 1` after the next step. Killing it → `win === 1`, `lose === 0`. Dying (brute on the player, invincibility off) → `lose === 1`. `step` to 5:00 with spawning and weapons off → `lose === 1` (outcome `timeUp`).
- While paused (Esc) for `step(1000)` with enemies in range: counts don't change.
- Restart after GameOver resets `played` to all zero.

**AC-5: Music flow and mute (e2e).** `state().audio.music` = `{ current, fading, tracks: { menu, battle, boss } }`. Each track is `{ playing, volume, phaserVolume }`:
- `playing` comes from Phaser's `isPlaying`.
- `volume` is the volume the director set (mixer gain × track volume).
- `phaserVolume` is `sound.currentConfig.volume`, which Phaser writes synchronously. Web Audio `gain.value` lags a render quantum and isn't used (critic).
- `current` is the track being faded to, or `null` for silence.

Playwright's Chromium runs with `--autoplay-policy=no-user-gesture-required`, so the audio context isn't locked. Every music test first waits until `state().audio.loaded` includes the tracks it uses. Fade timings follow the frame rule (Music flow).
- Menu (`&menu=1`): wait (`waitForFunction`; the pre-`ready` drive steps one frame per `setTimeout(0)`, not in real time) until `current === 'menu'` and `fading === false` → `menu.playing`, `menu.volume ≈ 0.35` (±0.01), `phaserVolume` equal, the other tracks not playing.
- Start (after the menu fade has finished): at `ready`, `current === 'battle'` and both `menu` and `battle` are playing (battle at volume 0). 1.25 s into the fade, both volumes are within (0.05, 0.34) and `menu.volume² + battle.volume² ≈ 0.35²` (±2 %). After 2.5 s plus one frame, `battle.volume ≈ 0.35` and `menu.playing === false`.
- With plain `?test=1` (no menu), the run starts with `battle` fading in from silence: `battle.volume ≈ 0.35` after `step(2517)`.
- Boss (battle at full volume first: `step(2600)` before the spawn): `spawn` the boss, `step(17)` → `current === 'boss'` (the switch happens on the next game frame). `step(2000)` → both `battle` and `boss` playing, with the equal-power sum as above. `step(2100)` more → `boss.volume ≈ 0.35`, `battle.playing === false`.
- The fade continues during level-up: `grantXp` 1 s into a crossfade, `step(1000)` with the overlay open → volumes moved.
- Mid-fade change: with battle at full volume, Bolt off and invincibility off, spawn the boss on the player (30 dmg per hit, so 100 HP is gone in about 1.5 s, inside the 4 s fade). Step in 100 ms chunks until GameOver → at that point `current === null` and both the battle and boss volumes are still > 0. From then on, neither volume ever goes up (each reading ≤ the previous), and after 1.5 s plus one frame all tracks have stopped. The jingle counts as in AC-4.
- Run end from full battle: 1.5 s (plus one frame) after GameOver, all tracks have stopped. Restart → `current === 'battle'`, with `battle` fading in from its start.
- Restart while battle is still fading out (0.5 s after GameOver) → battle doesn't jump: its first reading after the restart is ≥ the last one before it, and it rises to 0.35.

**AC-6: Volume button, mute key and click-to-begin (e2e).** A speaker button (generated icon, 32 px, hit area 40 × 40) sits in the bottom-right corner on every screen: menu, run, level-up, pause, GameOver. It lives in its own always-on-top `SoundButton` scene, so overlays never cover it. `state().audio` adds `volumeLevel` (index), `volume` (master volume as the director set it from `volumeControl`, not read back from Web Audio), `muted` (same source; `game.sound.mute` is set to match) and `button` (`{ x, y, visible }` in screen px).
- Volume levels `[1, 0.6, 0.3, 0]` in `data/audio.ts`; the level starts at 0 (100 %). Each click on the button moves to the next level and wraps around: 1 → 0.6 → 0.3 → muted → 1. The icon shows 3 / 2 / 1 sound waves, or a speaker with an X when muted (frame per level; `state().audio.button.frame`).
- `muted` is true at the muted level (index 3) or after **M**. M toggles mute: muting keeps the current level, unmuting goes back to it (and from the muted level 3, to 100 %). A click while muted by M unmutes at the current level; it doesn't step down. `game.sound.mute` and `game.sound.volume` follow. The rules live in a pure `logic/volumeControl.ts` (unit-tested: cycle, toggle, click while muted, muted level).
- A click on the button only changes the volume: on the menu it doesn't start the run, on GameOver it doesn't restart, and during a run it doesn't pause or pick a card (`state().scene`, `overlay`, `frames` unchanged by the click).
- The setting survives restarts in the same page load; it isn't saved across reloads (saved settings are Post-MVP). The menu's hint line adds "M: mute".
- **Click to begin** (production only; `?test=1` skips it, `&menu=1` starts on the menu as before): Boot shows a blank screen with "Click to begin"; the first click or key press unlocks audio and opens the menu, where town fades in (once loaded). Exceptions: M (mutes, doesn't open the menu) and a click on the sound button (changes the volume; Phaser still unlocks audio on it). Unit test on the boot decision (`wantsClickToBegin(search)`: true without `test=1`, false with it).

**AC-7: Sound and Phase 6 close (manual / QA + commands).**
- QA, in a headed browser on the production build starting from the menu:
  - Sounds fit their events; nothing clips or drowns the music.
  - Crowd fights don't turn into a buzz.
  - Each music loop has no audible gap or click at the loop point.
  - Crossfades sound smooth (no dip, no jump, no cut).
  - No sound before the first gesture, and no console audio warnings.
- The owner listens and sets the final volumes.
- Phase close: `npm run test:soak` green; `npm run bench` p95 ≤ 12 ms for both separations, logged in `docs/perf.md`; roadmap item 6 checked.

## Test plan

| AC | Type | Where |
|---|---|---|
| AC-1 | unit | `tests/unit/audio.test.ts`, `tests/unit/sfxGate.test.ts`, `tests/unit/crossfade.test.ts`, `tests/unit/musicMixer.test.ts` |
| AC-2 | unit + `check:assets` | `tests/unit/sfxGen.test.ts` (imports `scripts/gen-sfx.mjs`) |
| AC-3, AC-4, AC-5 | e2e | `tests/e2e/audio.spec.ts`, `tests/e2e/music.spec.ts` (+ autoplay flag in `playwright.config.ts`) |
| AC-6 | e2e + unit | `tests/e2e/soundButton.spec.ts`, `tests/unit/launchParams.test.ts` |
| AC-7 | manual / QA + `test:soak`, `bench` | qa-playtester, owner, main session |

## Out of scope

- Volume sliders, separate music/SFX volumes, saving the volume across reloads (Post-MVP).
- Ducking music under overlays, re-encoding the tracks, music on the GameOver screen (after the jingle it stays silent until restart).
- Pitch variation on repeated SFX, positional/stereo SFX.
- MP3 copies for old Safari versions.
- Any gameplay or balance change.

## Open questions

All resolved 2026-11-30, owner chose the recommended answers:
1. Music license: CC0 per the OpenGameArt page (owner confirmed).
2. Production gets a "Click to begin" boot screen so the town track is heard (AC-6).
3. `assets-sources/` goes into `.gitignore`.
4. Mute on M: yes. Music keeps playing through level-up and Esc: yes. Win/lose jingles: generated by the SFX script.
5. Owner request: an easy way to lower or mute the sound, so a volume button that's always visible (AC-6). Volume steps 100 / 60 / 30 % / muted chosen by Claude; not saved across reloads.

## Implementation plan

**Resolved with test-author (2026-11-30):**
- `new MusicMixer(tracks)`.
- The Phaser cache keys of the music are the track names `menu` / `battle` / `boss`; the SFX cache keys are the SFX keys.
- `button.frame = muted ? 3 : volumeLevel`.
- While muted by M, `state().audio.volume` keeps the level's volume (`muted` is the flag).
- A track requested before it loads is started (and only then starts fading) when it arrives.
- Input from Playwright is processed on the next `step()`.
- The timed boss (3:30, now 4:00) spawns even with spawning off (existing behaviour); tests run invincible unless a case turns it off.

### Order of work
1. Assets:
   - add `assets-sources/` to `.gitignore`;
   - copy the 3 OGGs from the zip (unmodified, original names) to `public/assets/audio/music/`;
   - write `scripts/gen-sfx.mjs`, run it (`npm run gen:sfx`, a new `package.json` script) and commit the 11 WAVs;
   - add 14 `ASSETS.md` rows.
2. Pure logic + data, unit tests first: `data/audio.ts`, `logic/sfxGate.ts`, `logic/crossfade.ts`, `logic/musicMixer.ts`, `logic/volumeControl.ts`, `wantsClickToBegin` in `util/launchParams.ts`.
3. `systems/AudioDirector.ts` (game-scoped), loading and creation in Boot, `SoundButtonScene`, `BeginScene`.
4. Event hooks in MenuScene, GameScene and WeaponSystem.
5. `state().audio`, the Playwright autoplay flag, e2e.
6. Docs, `test:soak`, `bench`.

### Files

| File | Change |
|---|---|
| `scripts/gen-sfx.mjs` (new) | Plain Node, no dependency. **Exports:** `SFX_RECIPES` (key → recipe), `renderSfx(recipe): Int16Array`, `encodeWav(samples, sampleRate): Buffer`, `generateAll(): Map<string, Buffer>`. Run as the main module, it writes `public/assets/audio/sfx/<key>.wav`. **Synth:** oscillator (`square` with duty, `triangle`, `sine`, `noise`); start and end frequency with a linear or exponential slide; optional arpeggio (note list, step ms); ADSR envelope; final gain normalised to a −3 dBFS peak; 5 ms fade-in and 10 ms fade-out (no click). Noise comes from the script's own mulberry32 with a fixed seed per recipe. Keys and lengths from the Sounds table. |
| `src/data/audio.ts` (new) | `SFX_KEYS` (readonly tuple in table order) and `type SfxKey`. `SFX: Record<SfxKey, { path, volume, minGapMs, voices }>`, where `voices` = preallocated Phaser sound instances used round-robin: shoot 3, hit 4, kill 4, pickup 3, others 1–2. `MUSIC_TRACKS = ['menu','battle','boss']` and `type MusicTrack`. `MUSIC: Record<MusicTrack, { key, path, volume: 0.35, loop: true }>`. `MUSIC_FADES = { menuInMs: 1500, toBattleMs: 2500, toBossMs: 4000, outMs: 1500 }`. `VOLUME_LEVELS = [1, 0.6, 0.3, 0]`. `SOUND_BUTTON = { x: 932, y: 512, iconSize: 32, hitSize: 40 }` (screen px, bottom-right). Paths are relative (`assets/audio/...`), so they work with `base: './'`. |
| `src/logic/sfxGate.ts` (new) | `class SfxGate { constructor(minGapsMs: readonly number[]); tryPlay(index, nowMs): boolean; reset(): void }`. A `Float64Array` of last play times; `NaN` = never played. |
| `src/logic/crossfade.ts` (new) | `fadeProgress`, `fadeInGain`, `fadeOutGain` (AC-1). |
| `src/logic/musicMixer.ts` (new) | `class MusicMixer<T extends string>`. **State per track:** an angle θ ∈ [0, π/2] (gain = sin θ), a target (0 or π/2) and a rate in rad/ms = (π/2) / fadeMs. **Methods:** `play(track, fadeMs)` sets target π/2 for `track` and 0 for the others, all at that fade's rate; it's a no-op if `track` is already current. `stopAll(fadeMs)` sets every target to 0 and `current = null`. `advance(deltaMs)` moves each θ toward its target at its rate (clamped). **Start/stop flags:** a track whose θ was 0 and is now asked to rise is flagged `started` (play from the beginning); one that reaches θ = 0 with target 0 is flagged `stopped`. `takeStarted(track)` / `takeStopped(track)` read and clear the flags. **Read-outs:** `gain(track)`, `current`, `fading` (any θ ≠ its target). **Behaviour:** a clean crossfade gives exactly `sin(pπ/2)` / `cos(pπ/2)`. A mid-fade reversal continues from the current angle at the new rate, so no gain ever jumps. A track that is fading out but not yet silent and becomes current again rises from where it is, without restarting. Fixed arrays per track; no allocation in `advance`. |
| `src/logic/volumeControl.ts` (new) | `interface VolumeState { level: number; mutedByKey: boolean }`; `clickVolume(s, levelCount)`, `toggleMuteKey(s, levelCount)`, `isMuted(s, levelCount)`, `effectiveVolume(s, levels)`. Pure functions that return new values; they run on input only, so allocation is fine. Rules as in AC-6. |
| `src/util/launchParams.ts` | `wantsClickToBegin(search)`: true unless `test=1`. A separate function, because a test checks the exact shape of `LaunchParams`. |
| `src/systems/runOptions.ts` | `setStartWithClickToBegin` / `getStartWithClickToBegin`. A separate value, because a test checks the exact shape of `RunOptions`. |
| `src/systems/AudioDirector.ts` (new) | **Scope:** game-wide; created once in Boot and survives scene restarts. Module accessor `getAudio(): AudioDirector \| null` in the same file. **Constructor** (takes `game`): adds `voices` sound instances per SFX key and one looping instance per music track (`game.sound.add`, never destroyed); creates the `SfxGate` and the `MusicMixer`; subscribes to `game.events` `STEP` (`time, delta`). **Starting a track:** `playMusic` applies `takeStarted` immediately, so a requested track is playing (volume 0) in the same call (frame rule). A track that isn't loaded yet is remembered and started with its fade when its `filecomplete` arrives, if it's still current. **On each STEP:** `mixer.advance(delta)`, then for each track: `takeStarted` → `sound.play(PRECOMPUTED_LOOP_CONFIG)` at volume 0; `setVolume(gain × MUSIC[t].volume)`; `takeStopped` → `sound.stop()`. **Background music loading:** after Boot, the director queues the 3 music files on the always-running `SoundButton` scene's loader and starts it; on each `filecomplete` it adds that track's sound instance. **Snapshot:** built from the director's own values (mixer gains × track volume, the `volumeControl` state), plus `phaserVolume = sound.currentConfig.volume` and `contextState = game.sound.context.state`; never from Web Audio `gain.value`. **Why STEP:** it fires in both `game.step` and `headlessStep`, so fades advance under `__test.step()` and keep running while Game is paused (level-up, Esc). On tab hidden the loop stops, so the fade freezes while Phaser's `pauseOnBlur` pauses the sounds. **API:** `playSfx(key, nowMs)` (gate → next voice `.play()` → `played[key]++`); `resetRun()` (gate reset, `played` zeroed); `playMusic(track)` (fade time from the table: menu → `menuInMs`, battle → `toBattleMs`, boss → `toBossMs`); `stopMusic()` (`outMs`); `clickVolume()` and `toggleMute()` (apply `game.sound.volume` / `mute`); `snapshot()` for `state().audio`. `played` is a `Uint32Array` indexed by `SFX_KEYS`. |
| `src/scenes/BootScene.ts` | **`preload`:** `load.audio` for every SFX key (music loads later in the background, see AudioDirector). **`create`:** generates the 4 speaker icon textures (`sound-icon-0..3`, Graphics: speaker with 3/2/1 waves, X when muted); creates the AudioDirector; `scene.launch('SoundButton')`; then starts `Begin` (when both click-to-begin and the menu are on), `Menu` or `Game`. |
| `src/scenes/BeginScene.ts` (new) | Shows "Click to begin". The first pointerdown or keydown (repeats ignored, the M key ignored, guarded to fire once) starts Menu. A click on the sound button never reaches it (captured by the top scene). Phaser unlocks WebAudio on that gesture. |
| `src/scenes/SoundButtonScene.ts` (new) | Last in the `main.ts` scene list, so it's on top for both rendering and input. Never paused. **Button:** an Image at `SOUND_BUTTON` with a 40 × 40 interactive zone. pointerdown → `getAudio().clickVolume()` + `this.input.stopPropagation()`, so no lower scene (Menu Start, GameOver restart, level-up card) gets the click. Phaser's `globalTopOnly` already stops at a hit; `stopPropagation` makes it explicit. **M key:** repeats ignored, and any event whose `event.timeStamp` is ≤ the last handled one is ignored too: the sleeping test loop replays queued key events. Then calls `toggleMute()`. **Icon:** the texture updates when the level or mute changes. |
| `src/scenes/MenuScene.ts` | `create`: `playMusic('menu')`. Start: `playSfx('select', 0)` before `scene.start('Game')`. Hint: `'WASD / arrows to move · Esc to pause · M: mute'`. |
| `src/scenes/GameScene.ts` | **`create`:** `audio.resetRun()`, `playMusic('battle')`; remember `lastShotCount`, `lastPulseCount`, `lastBossSpawns`. **Hit sounds:** `damageEnemy` plays `kill` on a regular kill (a boss kill plays `win` via `endRun`), otherwise `hit`. **Other events:** contact damage that lands → `hurt`; `pauseRun('levelUp')` when the overlay actually opens → `levelUp`; `chooseUpgrade` when a pick is applied → `select`. **In `update()`, after `updateAreaWeapons`:** `weapons.shotCount` grew → `shoot` once; `pulseCount()` grew → `pulse` once; `enemies.bossSpawns` grew → `bossSpawn` + `playMusic('boss')`; gem collected (`collectedXp > 0`) → `pickup`. **`endRun`:** `stopMusic()`, then `win` or `lose`. Every `nowMs` is the run clock's `elapsedMs`. Audio must never throw into the game loop: a missing director is a no-op. |
| `src/systems/WeaponSystem.ts` | `shotCount`: incremented once per projectile-weapon shot, not per bolt. |
| `src/main.ts` | Scene list adds `BeginScene` and `SoundButtonScene` (last, after `DebugOverlay`). Calls `setStartWithClickToBegin(wantsClickToBegin(search))`. |
| `src/debug/testHooks.ts` | The `scene` union adds `'Begin'`. **New `state().audio`** (top level; `null` until Boot creates the director; available on the menu too, before `ready`): `loaded: string[]` (keys in Phaser's audio cache); `played: Record<SfxKey, number>`; `music: { current, fading, tracks: Record<MusicTrack, { playing, volume, phaserVolume }> }`; `contextState`; `volumeLevel`; `volume`; `muted`; `button: { x, y, visible, frame }`. |
| `playwright.config.ts`, `scripts/bench.mjs`, `scripts/balance-probe.mjs` | `--autoplay-policy=no-user-gesture-required` in the Chromium launch args: both projects in the config, and both scripts, which launch their own Chromium (so the bench measures with real playback). |
| `ASSETS.md`, `docs/design-numbers.md` §11, `docs/code-overview.md`, `CLAUDE.md` (status line, `npm run gen:sfx`), `docs/decisions.md`, `docs/roadmap.md` | Docs step. |

### Notes and risks
- **Allocation:** SFX use preallocated voices (`sound.add` once). Phaser's `WebAudioSound.play` still creates an `AudioBufferSourceNode` per play: Phaser-internal and unavoidable, and the gates bound it (≤ ~25 plays/s per key). We never call `game.sound.play(key)`, which would create and destroy a sound object per call.
- **Determinism:** audio reads the run clock and never writes game state or calls `gameRng()`, so `?test=1` runs give identical `state()` with and without sound.
- **Bench:** sound plays during the bench, because bench hits go through `damageEnemy`. The gates cap it; the p95 is re-measured at the phase close.
- **Load size:** 9.8 MB of music (about 124 MB decoded) loads in the background, so it doesn't block boot or `ready`. Measure boot-to-`ready` time and the `verify` duration before and after (Report). If e2e time grows a lot, consider a test-only way to skip music loading, recorded in decisions.md. Re-encoding is out of scope.
- **Existing tests:**
  - The menu test only records `audioLocked` before the gesture as a note, without asserting it; the autoplay flag will make it false earlier.
  - `boot.spec` and `build.spec` without `test=1` now land on `Begin`. They check console errors and that `__test` is absent, not the scene.
  - The implementer reports any test that needs an expected-value change instead of editing it.

## Report
**Status:** DONE · **Date:** 2026-11-30

| AC | Test | Result |
|---|---|---|
| AC-1 | `tests/unit/audio.test.ts`, `sfxGate.test.ts`, `crossfade.test.ts`, `musicMixer.test.ts` "AC-1: ..." | pass |
| AC-2 | `tests/unit/sfxGen.test.ts` "AC-2: ..." + `check:assets` (16 files) | pass |
| AC-3 | `tests/e2e/audio.spec.ts` "AC-3: ..." | pass |
| AC-4 | `tests/e2e/audio.spec.ts` "AC-4: ..." | pass |
| AC-5 | `tests/e2e/music.spec.ts` "AC-5: ..." | pass |
| AC-6 | `tests/e2e/soundButton.spec.ts`, `tests/unit/volumeControl.test.ts`, `beginInput.test.ts`, `launchParams.test.ts` "AC-6: ..." | pass; Click-to-begin flow: QA (dev server), no e2e (production has no hooks) |
| AC-7 | QA + `test:soak` (2 passed) + `bench` (p95 1.10 / 1.60 ms) | pass; listening: manual, not checked (owner) |

**Done vs plan:** as planned, plus: fades advance on `POST_STEP` instead of `STEP` (one-frame dip on restart during fade-out); `loaded` sorted (decode order varies between pages); the mixer snaps angles within 1e-9 to their target and stops a track cancelled at gain 0; `playMusic` for a not-yet-loaded track fades the current one out (review); Begin key filter moved to `logic/beginInput.ts` by keyCode (review).
**Problems:**
- OpenGameArt blocked automated fetching (403); the owner downloaded the pack and confirmed CC0.
- e2e `audio.spec` Pulse gate test picked card 0 assuming Pulse (seed 1 gives it as card 2): setup fixed to pick by id, assertions unchanged.
- e2e `music.spec` restart-during-fade-out failed by a one-frame dip with `STEP`: fixed in code (`POST_STEP`).
- Review: cross-page `state()` comparisons (`harness`, `enemies`, `weapons`) could flake on music load timing → setup waits for music on both pages; Begin M check by `event.key` failed on non-Latin layouts and Esc/modifiers opened the menu without unlocking audio → `startsBegin(keyCode)` + unit test; town kept playing if battle wasn't loaded yet → fade out while waiting. OGG-only music on old Safari: accepted (Ideas).
**Open:**
- QA MINOR: sound button small at narrow widths; `select` hotter (RMS −7.6 dBFS vs −12..−14.5); Start's `select` not visible in `played` (reset at run start, by design); favicon 404 (pre-existing). Added to roadmap Ideas.
- Not verified: actual listening (balance, jingles, loop seams, crossfade smoothness); "fade out while the next track loads" has no automated test (load timing isn't deterministic); boot time on a slow network; real tab-blur during a crossfade.
- e2e timing: verify e2e ~1.2 min (299 tests) after; no clean baseline (the first baseline run included the 43 then-failing new tests).
