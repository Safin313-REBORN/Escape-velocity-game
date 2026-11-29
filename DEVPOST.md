# Escape Velocity — Devpost Submission

## Inspiration
For the **Out of This World** theme, we wanted a quiet, tactile space puzzle where gravity is the main mechanic rather than an afterthought. Instead of thrust-and-steer arcade flight, every shot is a single ballistic commitment: read the gravity wells, pull back, and let orbital mechanics carry the probe home.

## What it does
*Escape Velocity* is a 20-level gravity-slingshot puzzle game across 6 sectors (`Cradle`, `Drift`, `Deep`, `Beyond`, `Rift`, `Void`).
- Drag back from a stranded probe to aim and set power; a live trajectory preview traces the exact 120 Hz path ahead.
- Chain soft landings on rocky worlds (relative impact speed <= 240 px/s) to reach distant wormholes.
- Navigate around lethal suns, high-pull black holes, orbiting mine walls, rotating rings, spinning windmills, bouncing repulsors, and paired portals.
- Collect optional energy cores and earn up to 3 stars per level, saved locally in `localStorage`.

## How it was built
- **Single-file, zero-asset architecture**: Pure HTML5 Canvas, vanilla JavaScript, and Web Audio API. `build.py` bundles `src/style.css`, `src/sim.js`, `src/levels.js`, and `src/game.js` into one offline-ready `index.html`.
- **Deterministic physics (`src/sim.js`)**: Fixed `1/120` s symplectic Euler step with softened gravity (`soft2 = 900`). Both the live game and the `EV.predict()` aim preview call the exact same `EV.step()` function.
- **Procedural 3D planets (`src/game.js`)**: Equirectangular textures (bands, craters, clouds) are generated on offscreen canvases and mapped onto spinning spheres via `asin` vertical strip projection with upper-left key lighting, terminator shading, limb darkening, rim light, and tilted 4-band rings.
- **Procedural audio**: Web Audio synthesizer generating a 55 / 82.5 / 110 Hz LFO-filtered ambient drone, noise-swept launches, landing thumps, pentatonic core chimes, and win arpeggios.
- **Automated level verification (`tools/solve.js`)**: A Node.js brute-force solver imports `src/sim.js` and `src/levels.js` to prove every level is solvable and compute its par.

## Challenges
- **Preview-to-flight parity**: Any mismatch between the aim dotted line and real flight breaks player trust. Sharing `src/sim.js` between `predict()`, `stepSim()`, and `tools/solve.js` eliminated drift completely.
- **Readable 3D depth without WebGL**: Getting planets to spin smoothly at 60 fps on 2D Canvas required wrapping equirectangular textures with `asin` horizontal strip mapping and pre-cached sector nebula backgrounds.
- **Fair difficulty across 20 levels**: Tuning black hole masses, repulsor bounce factors (`1.7x`), and rotating mine gaps by hand is error-prone; running `tools/solve.js` caught impossible gaps early.

## Accomplishments
- Zero external images, zero audio files, zero frameworks — ~91 KB self-contained `index.html`.
- 20/20 levels mathematically proven solvable by `tools/solve.js`.
- Full keyboard, mouse, and touch support with `prefers-reduced-motion` and trajectory-assist options.

## What we learned
Deterministic fixed-timestep physics unlocks both trustworthy trajectory previews and automated level-solving tools from the exact same codebase.

## What's next
- Community level editor exporting the compact JSON level format.
- Ghost replays of par-beating trajectories.

## Built with
HTML5 Canvas · Vanilla JavaScript · Web Audio API · CSS3 · Python 3 (bundler) · Node.js (physics solver)
