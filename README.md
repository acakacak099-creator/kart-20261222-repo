# Lantern Cove Grand Prix

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/acakacak099-creator/kart-20261222-repo/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/acakacak099-creator/kart-20261222-repo/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

An original top-down kart racer at dusk: eight karts, three laps around a
lantern-lit cove circuit, drift-boost handling, item boxes with a
position-weighted comeback draw (Ember Boost, Comet, Oil Slick, Lantern
Shield, Starlight), boost pads, and a dock-plank shortcut across the
infield dip for racers who go looking.

## Play

Open `game/index.html` in desktop Chrome, or serve it:

```
node serve.ts        # http://localhost:8080
```

- **W A S D / Arrows** drive, **Shift** drift (hold through the bend,
  release for boost — blue flames, then orange), **Space / Click** use item,
  **P** pause, **M** mute, **R** restart.

## Layout

- `game/src/track-geometry.js` — spline circuit, surfaces, grid, pads, boxes
- `game/src/kart-physics.js` — handling, drift charge, hits, kart collisions
- `game/src/ai-drivers.js` — seven rival personalities and item spite
- `game/src/items.js` — comeback item economy, comets and slicks
- `game/src/render-scene.js` — pre-rendered island and the live layer
- `game/src/hud.js` — position, lap counter, item slot, minimap, results
- `game/src/audio.js` — WebAudio synth, no audio files
- `game/src/main.js` — race state, input, camera, game loop
- `main.ts` — hand-in: copies `game/` + `screenshots/` out, writes dossier

Verified locally: a headless eight-kart AI simulation completes three laps
with item pickups and no stuck karts, `node main.ts` writes a dossier under
the size cap, and the four screenshots are real headless-Chrome renders of
the staged grid, drift battle, item chaos and results moments.
