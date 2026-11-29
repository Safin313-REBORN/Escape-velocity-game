/* Escape Velocity — 20 levels across 6 sectors (1600x900 world). */
(function (root) {
  'use strict';

  const W = { w: 1600, h: 900 };
  const m = (r, k) => (k || 350) * r * r;
  const MR = 17;

  // Vertical wall of mines at x with open gaps centered on gapYs
  function wallV(x, gapYs, gh, step) {
    const out = [];
    const st = step || 42;
    for (let y = -30; y <= 930; y += st) {
      if (gapYs.some(g => Math.abs(y - g) < gh / 2)) continue;
      out.push({ x, y, r: MR });
    }
    return out;
  }

  // Ring of mines; gap centered on gapAng (rad), half-width gapHalf (rad). Rotates if w != 0.
  function ring(cx, cy, R, n, gapAng, gapHalf, w, phase) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const d = Math.atan2(Math.sin(a - gapAng), Math.cos(a - gapAng));
      if (Math.abs(d) < gapHalf) continue;
      if (w) out.push({ r: MR, orbit: { cx, cy, rx: R, w, phase: a + (phase || 0) } });
      else out.push({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, r: MR });
    }
    return out;
  }

  // Spinning windmill of mines: arms spokes from radius r0 to r1
  function mill(cx, cy, arms, r0, r1, w, phase) {
    const out = [];
    for (let k = 0; k < arms; k++) {
      for (let r = r0; r <= r1; r += 38) {
        out.push({ r: MR, orbit: { cx, cy, rx: r, w, phase: (phase || 0) + (k * Math.PI * 2) / arms } });
      }
    }
    return out;
  }

  const portal = (ax, ay, bx, by, r) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by }, r: r || 30 });

  const LEVELS = [
    {
      id: 1, name: 'First Step', sector: 'Cradle',
      hint: 'Drag back from the pod, aim, release. Reach the wormhole.',
      world: W, start: { planet: 0, angle: -0.6 },
      goal: { x: 1340, y: 250, r: 36 },
      planets: [
        { type: 'rock', x: 260, y: 650, r: 64, m: m(64), pal: 'dust' },
        { type: 'rock', x: 800, y: 560, r: 44, m: m(44), pal: 'ice' }
      ],
      cores: [{ x: 700, y: 400 }, { x: 1040, y: 330 }]
    },
    {
      id: 2, name: 'Gravity Well', sector: 'Cradle',
      hint: 'Big worlds bend your path. Let the pull do the work.',
      world: W, start: { planet: 0, angle: -0.4 },
      goal: { x: 1400, y: 450, r: 36 },
      planets: [
        { type: 'rock', x: 210, y: 450, r: 58, m: m(58), pal: 'moss' },
        { type: 'rock', x: 820, y: 450, r: 100, m: m(100, 380), pal: 'ember', ring: true },
        { type: 'rock', x: 1150, y: 760, r: 40, m: m(40), pal: 'ice' }
      ],
      cores: [{ x: 820, y: 250 }, { x: 820, y: 650 }, { x: 1180, y: 520 }]
    },
    {
      id: 3, name: 'Hot Lap', sector: 'Cradle',
      hint: 'Suns are lethal. Sling around them instead.',
      world: W, start: { planet: 0, angle: -0.8 },
      goal: { x: 1390, y: 170, r: 36 },
      planets: [
        { type: 'rock', x: 240, y: 730, r: 56, m: m(56), pal: 'ocean' },
        { type: 'sun', x: 830, y: 430, r: 84, m: m(84, 500), pal: 'sun' },
        { type: 'rock', x: 1260, y: 760, r: 42, m: m(42), pal: 'dust', ring: true }
      ],
      cores: [{ x: 560, y: 250 }, { x: 1120, y: 560 }]
    },
    {
      id: 4, name: 'The Wall', sector: 'Drift',
      hint: 'Mines are lethal. Find the gap, land, then finish the job.',
      world: W, start: { planet: 0, angle: -0.3 },
      goal: { x: 1420, y: 730, r: 36 },
      planets: [
        { type: 'rock', x: 190, y: 480, r: 54, m: m(54), pal: 'moss' },
        { type: 'rock', r: 46, m: m(46), pal: 'ice', orbit: { cx: 1090, cy: 380, rx: 130, ry: 150, w: 0.5, phase: 0.6 } }
      ],
      mines: wallV(760, [170], 150),
      cores: [{ x: 500, y: 300 }, { x: 960, y: 210 }]
    },
    {
      id: 5, name: 'Push Back', sector: 'Drift', par: 3,
      hint: 'Repulsors shove you away. They never hurt, they only redirect.',
      world: W, start: { planet: 0, angle: -0.9 },
      goal: { x: 1400, y: 150, r: 36 },
      planets: [
        { type: 'rock', x: 230, y: 760, r: 56, m: m(56), pal: 'dust' },
        { type: 'repel', x: 1080, y: 430, r: 46, m: -2000000, pal: 'repel' },
        { type: 'rock', x: 1000, y: 770, r: 46, m: m(46), pal: 'ocean' }
      ],
      mines: wallV(700, [730], 140),
      cores: [{ x: 700, y: 730 }, { x: 1290, y: 320 }]
    },
    {
      id: 6, name: 'Airlock', sector: 'Drift',
      hint: 'The exit only opens from above. Find a high perch.',
      world: W, start: { planet: 0, angle: 0.2 },
      goal: { x: 1380, y: 700, r: 34 },
      planets: [
        { type: 'rock', x: 190, y: 230, r: 52, m: m(52), pal: 'ice' },
        { type: 'rock', r: 52, m: m(52), pal: 'ember', orbit: { cx: 860, cy: 430, rx: 190, ry: 120, w: 0.5, phase: 0 } },
        { type: 'rock', x: 1360, y: 380, r: 44, m: m(44), pal: 'moss' }
      ],
      mines: ring(1380, 700, 120, 18, -Math.PI / 2, 0.42),
      cores: [{ x: 700, y: 330 }, { x: 1080, y: 520 }]
    },
    {
      id: 7, name: 'Event Horizon', sector: 'Deep',
      hint: 'Black holes pull hard and forgive nothing. Use the curve.',
      world: W, start: { planet: 0, angle: -0.5 },
      goal: { x: 1400, y: 770, r: 36 },
      planets: [
        { type: 'rock', x: 210, y: 700, r: 54, m: m(54), pal: 'moss' },
        { type: 'hole', x: 780, y: 500, r: 24, m: 3300000, pal: 'hole' },
        { type: 'rock', x: 1380, y: 430, r: 44, m: m(44), pal: 'dust' }
      ],
      mines: wallV(1020, [250], 130).concat(ring(1400, 770, 118, 18, -Math.PI / 2, 0.4)),
      cores: [{ x: 560, y: 330 }, { x: 1020, y: 250 }]
    },
    {
      id: 8, name: 'Stepping Stones', sector: 'Deep',
      hint: 'Three walls, three gaps. Hop from perch to perch.',
      world: W, start: { planet: 0, angle: -0.3 },
      goal: { x: 1450, y: 160, r: 36 },
      planets: [
        { type: 'rock', x: 170, y: 450, r: 50, m: m(50), pal: 'dust' },
        { type: 'rock', x: 620, y: 650, r: 40, m: m(40), pal: 'ice' },
        { type: 'rock', x: 960, y: 225, r: 40, m: m(40), pal: 'moss' },
        { type: 'sun', x: 1110, y: 690, r: 60, m: m(60, 500), pal: 'sun' }
      ],
      mines: wallV(420, [560], 130).concat(wallV(800, [400], 130), wallV(1230, [190], 130)),
      cores: [{ x: 420, y: 560 }, { x: 800, y: 400 }, { x: 1230, y: 190 }]
    },
    {
      id: 9, name: 'Clockwork', sector: 'Deep',
      hint: 'The ring turns. Wait for the gap, then thread it.',
      world: W, start: { planet: 0, angle: -0.1 },
      goal: { x: 1000, y: 450, r: 36 },
      planets: [
        { type: 'rock', x: 190, y: 450, r: 52, m: m(52), pal: 'ocean' },
        { type: 'rock', x: 1400, y: 760, r: 46, m: m(46), pal: 'ember' },
        { type: 'rock', x: 1400, y: 150, r: 42, m: m(42), pal: 'ice' }
      ],
      mines: ring(1000, 450, 210, 32, 0, 0.42, 0.45, 0),
      cores: [{ x: 640, y: 450 }, { x: 1250, y: 450 }]
    },
    {
      id: 10, name: 'Out of This World', sector: 'Beyond',
      hint: 'Everything you learned. One way out.',
      world: W, start: { planet: 0, angle: -0.6 },
      goal: { x: 1400, y: 440, r: 38 },
      planets: [
        { type: 'rock', x: 170, y: 770, r: 52, m: m(52), pal: 'moss' },
        { type: 'hole', x: 700, y: 450, r: 24, m: 2800000, pal: 'hole' },
        { type: 'rock', r: 40, m: m(40), pal: 'ice', orbit: { cx: 700, cy: 450, rx: 330, ry: 250, w: 0.45, phase: 1 } },
        { type: 'sun', x: 1100, y: 170, r: 56, m: m(56, 500), pal: 'sun' },
        { type: 'repel', x: 1130, y: 760, r: 40, m: -1800000, pal: 'repel' },
        { type: 'rock', x: 1440, y: 700, r: 44, m: m(44), pal: 'ember' }
      ],
      mines: ring(1400, 440, 130, 20, Math.PI, 0.5, 0.35, 0),
      cores: [{ x: 430, y: 330 }, { x: 1000, y: 470 }, { x: 1300, y: 250 }]
    },
    {
      id: 11, name: 'Shortcut', sector: 'Rift',
      hint: 'Portals teleport you and keep your speed. The wall is solid. Use the gate.',
      world: W, start: { planet: 0, angle: 0 },
      goal: { x: 1420, y: 450, r: 36 },
      planets: [{ type: 'rock', x: 200, y: 450, r: 54, m: m(54), pal: 'ocean' }],
      mines: wallV(800, [], 0),
      portals: [portal(520, 450, 1080, 450)],
      cores: [{ x: 360, y: 450 }, { x: 1250, y: 450 }]
    },
    {
      id: 12, name: 'Dog Leg', sector: 'Rift',
      hint: 'Where you leave is not where you aim. Plan the exit.',
      world: W, start: { planet: 0, angle: -0.8 },
      goal: { x: 1430, y: 760, r: 36 },
      planets: [
        { type: 'rock', x: 180, y: 780, r: 52, m: m(52), pal: 'moss' },
        { type: 'sun', x: 1180, y: 330, r: 56, m: m(56, 500), pal: 'sun' }
      ],
      mines: wallV(700, [], 0),
      portals: [portal(480, 740, 1000, 170)],
      cores: [{ x: 340, y: 780 }, { x: 1250, y: 560 }]
    },
    {
      id: 13, name: 'Hall of Mirrors', sector: 'Rift', par: 3,
      hint: 'Two gates, two walls. Land in the middle to change direction.',
      world: W, start: { planet: 0, angle: 0 },
      goal: { x: 1450, y: 450, r: 36 },
      planets: [
        { type: 'rock', x: 170, y: 450, r: 50, m: m(50), pal: 'ice' },
        { type: 'rock', x: 860, y: 470, r: 42, m: m(42), pal: 'ember', ring: true }
      ],
      mines: wallV(620, [], 0).concat(wallV(1100, [], 0)),
      portals: [portal(400, 450, 730, 470), portal(960, 650, 1290, 210)],
      cores: [{ x: 300, y: 450 }, { x: 860, y: 640 }]
    },
    {
      id: 14, name: 'Ring Dance', sector: 'Rift',
      hint: 'A rotating tunnel guards the exit. Enter when it faces you.',
      world: W, start: { planet: 0, angle: -0.2 },
      goal: { x: 1380, y: 450, r: 34 },
      planets: [
        { type: 'rock', x: 190, y: 450, r: 52, m: m(52), pal: 'dust' },
        { type: 'rock', x: 1000, y: 150, r: 40, m: m(40), pal: 'ice' },
        { type: 'rock', x: 1000, y: 770, r: 40, m: m(40), pal: 'moss' }
      ],
      mines: ring(1380, 450, 105, 18, Math.PI, 0.6, 0.4, 0).concat(ring(1380, 450, 185, 30, Math.PI, 0.42, 0.4, 0)),
      cores: [{ x: 700, y: 450 }, { x: 1050, y: 450 }]
    },
    {
      id: 15, name: 'Pinball', sector: 'Rift',
      hint: 'Bumpers push you away. Let them steer you through the gap.',
      world: W, start: { planet: 0, angle: 0 },
      goal: { x: 1440, y: 450, r: 36 },
      planets: [
        { type: 'rock', x: 170, y: 450, r: 50, m: m(50), pal: 'ocean' },
        { type: 'repel', x: 640, y: 300, r: 42, m: -900000, pal: 'repel' },
        { type: 'repel', x: 640, y: 600, r: 42, m: -900000, pal: 'repel' },
        { type: 'repel', x: 980, y: 450, r: 42, m: -900000, pal: 'repel' },
        { type: 'rock', x: 1100, y: 130, r: 40, m: m(40), pal: 'ember' },
        { type: 'rock', x: 1100, y: 780, r: 40, m: m(40), pal: 'moss' }
      ],
      mines: wallV(1270, [450], 150),
      cores: [{ x: 800, y: 200 }, { x: 800, y: 720 }]
    },
    {
      id: 16, name: 'Twin Singularity', sector: 'Void',
      hint: 'Two black holes. The gap between them is your road.',
      world: W, start: { planet: 0, angle: 0 },
      goal: { x: 1430, y: 450, r: 36 },
      planets: [
        { type: 'rock', x: 170, y: 450, r: 50, m: m(50), pal: 'moss' },
        { type: 'hole', x: 560, y: 280, r: 24, m: 2600000, pal: 'hole' },
        { type: 'hole', x: 980, y: 640, r: 24, m: 2600000, pal: 'hole' },
        { type: 'rock', x: 780, y: 450, r: 40, m: m(40), pal: 'dust' }
      ],
      mines: wallV(1260, [450], 140),
      cores: [{ x: 780, y: 300 }, { x: 780, y: 620 }]
    },
    {
      id: 17, name: 'Solar Cage', sector: 'Void',
      hint: 'A sun, a moon, a portal. Slow time and ride the moon.',
      world: W, start: { planet: 0, angle: -0.5 },
      goal: { x: 1430, y: 130, r: 36 },
      planets: [
        { type: 'rock', x: 170, y: 770, r: 50, m: m(50), pal: 'ice' },
        { type: 'sun', x: 820, y: 450, r: 66, m: m(66, 500), pal: 'sun' },
        { type: 'rock', r: 36, m: m(36), pal: 'ember', orbit: { cx: 820, cy: 450, rx: 230, ry: 200, w: 0.55, phase: 0.5 } },
        { type: 'rock', x: 1380, y: 600, r: 42, m: m(42), pal: 'moss' }
      ],
      mines: wallV(1160, [600], 150),
      portals: [portal(500, 200, 1250, 320)],
      cores: [{ x: 560, y: 450 }, { x: 1080, y: 450 }]
    },
    {
      id: 18, name: 'Turbine', sector: 'Void',
      hint: 'Two windmills spin in opposite directions. Time your crossing.',
      world: W, start: { planet: 0, angle: 0 },
      goal: { x: 1450, y: 450, r: 34 },
      planets: [
        { type: 'rock', x: 180, y: 450, r: 52, m: m(52), pal: 'ocean' },
        { type: 'rock', x: 830, y: 130, r: 38, m: m(38), pal: 'ember' },
        { type: 'rock', x: 830, y: 780, r: 38, m: m(38), pal: 'ice' }
      ],
      mines: mill(560, 450, 3, 80, 300, 0.45, 0).concat(mill(1110, 450, 3, 80, 300, -0.45, 0.5)),
      cores: [{ x: 830, y: 450 }, { x: 1300, y: 160 }]
    },
    {
      id: 19, name: 'Quantum Leap', sector: 'Void',
      hint: 'The exit is sealed. The gate drops you inside.',
      world: W, start: { planet: 0, angle: -0.3 },
      goal: { x: 1400, y: 450, r: 34 },
      planets: [
        { type: 'rock', x: 180, y: 780, r: 52, m: m(52), pal: 'dust' },
        { type: 'hole', x: 760, y: 720, r: 24, m: 2400000, pal: 'hole' },
        { type: 'repel', x: 1000, y: 250, r: 40, m: -1700000, pal: 'repel' }
      ],
      mines: ring(1400, 450, 135, 22, 0, 0, 0, 0),
      portals: [portal(560, 470, 1330, 510, 26)],
      cores: [{ x: 380, y: 620 }, { x: 960, y: 560 }]
    },
    {
      id: 20, name: 'Escape Velocity', sector: 'Void',
      hint: 'Everything you learned. Find the way out of this world.',
      world: W, start: { planet: 0, angle: -0.6 },
      goal: { x: 1440, y: 440, r: 38 },
      planets: [
        { type: 'rock', x: 170, y: 780, r: 52, m: m(52), pal: 'moss' },
        { type: 'hole', x: 700, y: 450, r: 24, m: 2600000, pal: 'hole' },
        { type: 'rock', r: 38, m: m(38), pal: 'ice', orbit: { cx: 700, cy: 450, rx: 320, ry: 240, w: 0.45, phase: 1 } },
        { type: 'sun', x: 1060, y: 170, r: 54, m: m(54, 500), pal: 'sun' },
        { type: 'repel', x: 1060, y: 740, r: 40, m: -1800000, pal: 'repel' }
      ],
      mines: ring(1440, 440, 135, 20, Math.PI, 0.5, 0.35, 0),
      portals: [portal(430, 220, 1230, 560, 28)],
      cores: [{ x: 430, y: 480 }, { x: 960, y: 450 }, { x: 1240, y: 300 }]
    }
  ];

  LEVELS.forEach(function (L) {
    L.par = L.par || 2;
    L.mines = L.mines || [];
    L.portals = L.portals || [];
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = LEVELS;
  else root.EV_LEVELS = LEVELS;
})(typeof window !== 'undefined' ? window : globalThis);
