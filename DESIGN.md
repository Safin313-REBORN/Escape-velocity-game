# DESIGN.md — Escape Velocity
Paste this file into your project root (Antigravity, Cursor, any agent). It is the single source of truth for look, motion, layout and rules.

## 1. Concept
A stranded probe hops between worlds in a 1600 x 900 space. The player drags back, aims along a live predicted path, and launches. Gravity bends the flight. Land softly on rocks to chain launches. Reach the wormhole. 20 levels in 6 sectors, 3 stars each. Theme: **Out of This World**.

Feel: calm, cinematic, precise. Never cartoon, never neon-gradient "AI" look. Warm bone-white text on deep void, one hot accent (ember), one cool accent (teal). Real physics, real shading.

## 2. Tokens
### Colour
| Token | Hex | Use |
|---|---|---|
| void | #06070d | page + canvas base |
| void-2 | #0c0b14 | gradient bottom |
| bone | #f1eadb | primary text, probe hull, trajectory dots |
| bone-dim | rgba(241,234,219,.62) | secondary text |
| line | rgba(241,234,219,.14) | borders |
| panel | rgba(14,15,24,.72) | glass panels (+ blur 8px) |
| ember | #ff5b2e | primary button, launch power, danger, mines |
| teal | #46e3c8 | wormhole, cores, success, kicker text |
| gold | #f0b84b | stars, soft-landing marker |
| portal-a | #78b4ff | portal entrance |
| portal-b | #ff8c3c | portal exit |

### Sector nebula palettes (3 blob colours, RGB)
Cradle 70,227,200 / 255,91,46 / 90,70,160 · Drift 90,160,255 / 255,140,60 / 120,70,170 · Deep 170,90,255 / 255,70,120 / 40,80,170 · Beyond 255,200,90 / 255,70,50 / 60,40,120 · Rift 70,255,190 / 200,90,255 / 30,110,160 · Void 255,60,90 / 110,70,255 / 25,25,80

### Type
- UI + display: **Space Grotesk** 400/600/700. Title 118px max, tracking -0.045em, line-height .88.
- Data/labels: **Space Mono** 400/700, 11-13px, uppercase, tracking .18-.34em.
- Scale: 11 / 12 / 15 / 18 / 20 / 36 / 54-118.

### Shape, space, depth
Radius: pill 999px (buttons, toasts), 16px cards, 24px panels. Spacing: 4/8/12/16/24/34. Borders 1px `line`. Panels: glass blur 7-10px. No drop-shadow cards.

## 3. 3D look (canvas, procedural, no image assets)
- **Rock planets**: procedural equirectangular texture (bands, blotches, craters, wrapped), mapped onto an orthographic sphere by drawing vertical strips with `asin` mapping, rotating slowly. Light: key light upper-left, terminator to lower-right, limb darkening, 1.5px rim light, soft atmosphere halo in the planet's palette. Optional tilted ring (4 bands, back half behind, front half over).
- **Palettes** (base/mid/dark/accent): dust #b39270/#8d6d4e/#5e4733/#e0c79f · ice #c4e5f1/#92c1d8/#5f90b0/#f2fbff · moss #74935d/#4f7047/#2f4b35/#bdd68c · ember #cb5a3d/#9c3d2e/#5f2321/#ffb872 · ocean #3d7baa/#2b5c8c/#193c60/#85d4ea
- **Sun**: radial core #fff7d8 > #ffc24a > #ff6a24 > #d93a14, 16 pulsing flares (additive), dashed danger ring at r+14.
- **Black hole**: black disc, tilted accretion disc (7 additive ellipses, back half behind, front half over), lensed arc over the top, orbiting hot spot, orange glow.
- **Repulsor**: dark core with rotating teal arcs, 3 expanding teal rings.
- **Wormhole (goal)**: five spiral arms (teal/gold, additive) rotating, white-teal core, dashed bone ring counter-rotating.
- **Portals**: pair, blue (in) and orange (out), three contracting ellipses, black centre, faint dotted link.
- **Mine**: spiky dark sphere sprite, pulsing red LED + glow. **Core**: teal rotating diamond with glow, bobbing.
- **Probe**: bone ellipse, ember tail, dark canopy with teal glint, glow; flame for first 0.45s.
- **Background**: cached canvas: vertical void gradient + 3 sector blobs + 7 random soft blobs + diagonal dust lane; 260 twinkling stars on mouse parallax; occasional comet; vignette overlay.

## 4. Motion
| Event | Motion |
|---|---|
| Orbits | deterministic, 120 Hz fixed step |
| Aiming | world slows to 0.18x, teal inner vignette |
| Launch | 22 ember particles, shake 2-5px, rising noise whoosh |
| Land | dust puff, shake 2.5, low thump |
| Crash | 46 ember + 18 bone particles, ring burst, shake 11, 0.9s then respawn at last perch |
| Core | teal ring + 24 particles, rising pentatonic chime |
| Portal | blue + orange ring bursts, trail cleared |
| Win | ring + particles, probe spirals into wormhole, teal-white radial warp flash, 1.15s then results |
| Sector card | 2.4s: rise 18px, tracking tightens, fade out |
| Panels | 0.45s pop (cubic-bezier .2,1.3,.4,1); stars scale in with 0.22s stagger |
| Buttons | lift 2px, 0.18s |
Respect `prefers-reduced-motion`.

## 5. Screens
1. **Title**: left column (kicker, 2-line title "Escape" bone / "Velocity" ember, one-line pitch, Launch + Select sector, 3 control hints). Right: big ringed ocean planet with two moons and a satellite probe orbiting.
2. **Mission select**: heading "Twenty sectors. One way out.", auto-fill grid min 210px, 16:9 thumbnail drawn from level data, name, sector, 3 stars, locked state, Unlock-all toggle.
3. **Play HUD**: top-left sector (teal mono), level name, LAUNCHES x / PAR y, CORES a/b. Top-right round buttons: restart, mute, pause. Bottom hint pill (fades after 6.5s). Bottom-right key legend. Toast under the HUD for Mine / Burned up / Swallowed / Too fast to land / Lost in space.
4. **Result panel**: sector kicker, level name, 3 stars, launches/par, cores, message, Next / Replay / All sectors.
5. **Pause panel**: Resume, Trajectory Long/Short/Off, Restart, All sectors.

## 6. Rules and physics (px, seconds)
- Fixed dt 1/120. Probe radius 7. Max launch speed 470 at 100% power. Pull length 10-170 world px maps to 0-100%.
- Gravity: a = m·d / (d²+900)^1.5 summed over all bodies; the wormhole adds a faint pull (m 250000).
- Rock m = 350·r² (sun 500·r², big rock 380·r²). Hole 2.4M-3.3M. Repulsor negative m.
- Rock contact: relative speed <= 240 lands, else crash. Sun, hole, mine: crash. Repulsor: bounce 1.7x, never harmful.
- Launch must point away from the surface (dot product > 0.05). Origin planet ignored for 0.3s.
- Portal: radius r; on entry teleport to partner, keep velocity, 0.35s cooldown.
- Mines: static or orbiting (rings, windmills, walls). Out of bounds by 260px or 16s flight = lost.
- Stars: <= par launches 3, <= par+2 two, else one. Save in localStorage `ev_save_v1`.
- Level N unlocks when N-1 has >= 1 star.

## 7. Level data format
```js
{ id, name, sector, hint, par?, world:{w:1600,h:900}, start:{planet:0, angle:-0.6},
  goal:{x,y,r}, planets:[{type:'rock|sun|hole|repel', x,y,r,m,pal, ring?, orbit?:{cx,cy,rx,ry?,w,phase}}],
  mines:[{x,y,r} | {r, orbit}], portals:[{a:{x,y}, b:{x,y}, r}], cores:[{x,y}] }
```
Every level must be proven solvable by `tools/solve.js` using the same `sim.js` as the game.

## 8. Level list
1 First Step · 2 Gravity Well · 3 Hot Lap (Cradle) · 4 The Wall · 5 Push Back · 6 Airlock (Drift) · 7 Event Horizon · 8 Stepping Stones · 9 Clockwork (Deep) · 10 Out of This World (Beyond) · 11 Shortcut · 12 Dog Leg · 13 Hall of Mirrors · 14 Ring Dance · 15 Pinball (Rift) · 16 Twin Singularity · 17 Solar Cage · 18 Turbine · 19 Quantum Leap · 20 Escape Velocity (Void)

## 9. Audio (Web Audio only, no files)
Ambient drone 55/82.5/110 Hz low-passed with a slow LFO. Launch: filtered noise sweep + triangle rise. Land: sine thump. Crash: low-pass noise + saw drop. Core: sine + fifth, pitch climbs per core. Win: 5-note triangle arpeggio. Portal: sine sweep up then down. Mute with M, persisted.

## 10. Accessibility
Keyboard: Space slow, Shift fast, R retry, M mute, Esc pause, N next. Buttons have aria-labels, focus ring 2px teal. Trajectory assist Long/Short/Off. Reduced motion respected. Text contrast >= 7:1 on void.

## 11. Don'ts
No purple-blue gradient hero, no emoji, no stock icons, no glassmorphism cards stacked on cards, no generic sans-serif default, no placeholder lorem, no external images or audio.
