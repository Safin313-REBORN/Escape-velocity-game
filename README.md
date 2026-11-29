# Escape Velocity

A gravity-slingshot puzzle game built for **BCSS Game Jam 2026** (theme: *Out of This World*).

Drag back from a stranded probe, read the live predicted trajectory, and launch. Gravity from planets, suns, black holes, and repulsors bends your flight. Land softly on worlds to chain launches, slip past mines, thread portals, collect optional energy cores, and reach the wormhole.

Play offline by opening `index.html` directly in any modern browser.

## Controls

| Input | Action |
|---|---|
| **Drag** (mouse or touch) | Pull back from the probe to aim and set launch power; release to fire |
| **Space** | Hold for slow-motion time dilation |
| **Shift** / **F** | Hold to fast-forward flight |
| **R** | Restart current level |
| **M** | Mute / unmute Web Audio synthesizer |
| **Esc** / **P** | Pause menu (toggle trajectory assist: Long / Short / Off) |
| **N** | Next level on the result screen |

## Development

- `src/sim.js` — pure deterministic 120 Hz physics core (no DOM; shared with the solver)
- `src/levels.js` — 20 levels across 6 sectors (`Cradle`, `Drift`, `Deep`, `Beyond`, `Rift`, `Void`)
- `src/game.js` — procedural 3D sphere renderer, starfield, particles, Web Audio synth, input, HUD, save data (`ev_save_v1`)
- `src/style.css` — UI styling using tokens from `DESIGN.md`
- `build.py` — bundles `src/*` into a single self-contained `index.html`
- `tools/solve.js` — Node.js brute-force solver that proves all 20 levels solvable

Rebuild `index.html`:

```bash
python3 build.py
```

Run the physics solver on all 20 levels:

```bash
node tools/solve.js
```

## Solver Results

Every level is verified solvable using `tools/solve.js` against `src/sim.js`. Par is the solver's minimum launch count (minimum 2).

| # | Level | Sector | Min Launches | Par |
|---:|---|---|---:|---:|
| 01 | First Step | Cradle | 1 | 2 |
| 02 | Gravity Well | Cradle | 1 | 2 |
| 03 | Hot Lap | Cradle | 1 | 2 |
| 04 | The Wall | Drift | 1 | 2 |
| 05 | Push Back | Drift | 3 | 3 |
| 06 | Airlock | Drift | 2 | 2 |
| 07 | Event Horizon | Deep | 2 | 2 |
| 08 | Stepping Stones | Deep | 2 | 2 |
| 09 | Clockwork | Deep | 1 | 2 |
| 10 | Out of This World | Beyond | 1 | 2 |
| 11 | Shortcut | Rift | 1 | 2 |
| 12 | Dog Leg | Rift | 1 | 2 |
| 13 | Hall of Mirrors | Rift | 3 | 3 |
| 14 | Ring Dance | Rift | 1 | 2 |
| 15 | Pinball | Rift | 2 | 2 |
| 16 | Twin Singularity | Void | 1 | 2 |
| 17 | Solar Cage | Void | 1 | 2 |
| 18 | Turbine | Void | 1 | 2 |
| 19 | Quantum Leap | Void | 1 | 2 |
| 20 | Escape Velocity | Void | 1 | 2 |

## Credits & License

- All game code, procedural planet/nebula rendering, and Web Audio synthesis are original and written for BCSS Game Jam 2026.
- Typography: **Space Grotesk** and **Space Mono** via Google Fonts, licensed under the [SIL Open Font License (OFL)](https://scripts.sil.org/OFL), with local system-font fallbacks for offline play.
- **AI Disclosure**: Generative AI (Antigravity / Gemini) was used during development for physics solver scaffolding, level tuning, and code/documentation authoring.
- **License**: MIT License.
