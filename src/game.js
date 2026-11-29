/* Escape Velocity — renderer, input, particles, audio, HUD, screens, save data. */
(function () {
  'use strict';

  const EV = window.EV;
  const LEVELS = window.EV_LEVELS;
  const C = EV.C;
  const TAU = Math.PI * 2;
  const $ = (id) => document.getElementById(id);
  const cv = $('game');
  const ctx = cv.getContext('2d');
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------------ utils */
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

  /* ------------------------------------------------------------------- save */
  const SAVE_KEY = 'ev_save_v1';
  let save = { best: {}, assist: 'long', muted: false, unlockAll: false, pilot: '', music: 'on', sfx: true, shake: true, aimSlow: 0.18 };
  try {
    const r = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (r) save = Object.assign(save, r);
  } catch (e) { /* ignore storage errors */ }

  function persist() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch (e) { /* ignore storage errors */ }
  }

  const isUnlocked = (i) =>
    save.unlockAll ||
    i === 0 ||
    (save.best[LEVELS[i - 1].id] && save.best[LEVELS[i - 1].id].stars > 0);

  /* ------------------------------------------------------------------ audio */
  const Snd = {
    ctx: null,
    master: null,
    musicGain: null,
    sfxGain: null,
    musicFilter: null,
    musicTimer: null,
    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = save.muted ? 0 : 0.8;
      this.master.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = save.sfx ? 1 : 0;
      this.sfxGain.connect(this.master);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = save.music === 'off' ? 0 : save.music === 'soft' ? 0.45 : 1;
      this.musicGain.connect(this.master);

      // Smooth warm ambient pad + soft chord progression (pure sine, zero harsh buzz)
      const g = this.ctx.createGain();
      g.gain.value = 0.028;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      this.musicFilter = lp;

      [65.41, 130.81].forEach((f, i) => {
        const o = this.ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = f;
        const og = this.ctx.createGain();
        og.gain.value = i === 0 ? 0.55 : 0.28;
        o.connect(og);
        og.connect(lp);
        o.start();
      });
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 0.05;
      const lg = this.ctx.createGain();
      lg.gain.value = 0.008;
      lfo.connect(lg);
      lg.connect(g.gain);
      lfo.start();
      lp.connect(g);
      g.connect(this.musicGain);

      // Gentle consonant ambient chords (Cmaj9 -> Fmaj7 -> Am9 -> G6)
      const chords = [
        [261.63, 329.63, 392.00, 493.88],
        [174.61, 261.63, 329.63, 440.00],
        [220.00, 261.63, 329.63, 493.88],
        [196.00, 293.66, 329.63, 440.00]
      ];
      let chordIdx = 0;
      const playChord = () => {
        if (this.ctx && !save.muted && save.music !== 'off' && this.ctx.state === 'running') {
          const t = this.ctx.currentTime;
          const chord = chords[chordIdx % chords.length];
          chordIdx++;
          chord.forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            const ng = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t);
            const start = t + idx * 0.28;
            ng.gain.setValueAtTime(0.0001, start);
            ng.gain.linearRampToValueAtTime(0.015, start + 1.4);
            ng.gain.exponentialRampToValueAtTime(0.0001, start + 5.6);
            osc.connect(ng);
            ng.connect(lp);
            osc.start(start);
            osc.stop(start + 5.8);
          });
        }
        this.musicTimer = setTimeout(playChord, 4800);
      };
      this.musicTimer = setTimeout(playChord, 400);
    },
    setSlow(on) {
      if (!this.musicFilter || !this.ctx) return;
      this.musicFilter.frequency.setTargetAtTime(on ? 240 : 440, this.ctx.currentTime, 0.2);
    },
    hover() {
      if (!this.ctx || save.muted) return;
      this.tone(580, 620, 0.025, 'sine', 0.014);
    },
    setMuted(m) {
      save.muted = m;
      persist();
      if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05);
    },
    syncPrefs() {
      if (!this.ctx) return;
      if (this.musicGain) this.musicGain.gain.setTargetAtTime(save.music === 'off' ? 0 : save.music === 'soft' ? 0.45 : 1, this.ctx.currentTime, 0.05);
      if (this.sfxGain) this.sfxGain.gain.setTargetAtTime(save.sfx ? 1 : 0, this.ctx.currentTime, 0.05);
    },
    tone(f0, f1, dur, type, vol, delay) {
      if (!this.ctx || !save.sfx) return;
      const t = this.ctx.currentTime + (delay || 0);
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(f0, t);
      if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(this.sfxGain || this.master);
      o.start(t);
      o.stop(t + dur + 0.05);
    },
    noise(dur, f0, f1, vol, type) {
      if (!this.ctx || !save.sfx) return;
      const t = this.ctx.currentTime;
      const n = Math.floor(this.ctx.sampleRate * dur);
      const b = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const s = this.ctx.createBufferSource();
      s.buffer = b;
      const f = this.ctx.createBiquadFilter();
      f.type = type || 'bandpass';
      f.Q.value = 0.9;
      f.frequency.setValueAtTime(f0, t);
      f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      const g = this.ctx.createGain();
      g.gain.value = vol;
      s.connect(f);
      f.connect(g);
      g.connect(this.sfxGain || this.master);
      s.start(t);
    },
    launch(p) {
      this.noise(0.38, 500, 2600, 0.12 + p * 0.2);
      this.tone(160, 420 + p * 300, 0.22, 'triangle', 0.1);
    },
    land() {
      this.tone(130, 55, 0.28, 'sine', 0.3);
      this.noise(0.12, 900, 200, 0.12, 'lowpass');
    },
    crash() {
      this.noise(0.7, 1500, 80, 0.4, 'lowpass');
      this.tone(100, 28, 0.6, 'sawtooth', 0.14);
    },
    core(n) {
      const b = 660 * Math.pow(1.122, n * 2);
      this.tone(b, b, 0.16, 'sine', 0.16);
      this.tone(b * 1.5, b * 1.5, 0.22, 'sine', 0.12, 0.07);
    },
    portal() {
      this.tone(300, 900, 0.18, 'sine', 0.14);
      this.tone(900, 300, 0.22, 'sine', 0.10, 0.1);
    },
    win() {
      [392, 494, 587, 784, 988].forEach((f, i) => this.tone(f, f, 0.5, 'triangle', 0.16, i * 0.09));
    },
    click() {
      this.tone(520, 620, 0.06, 'sine', 0.1);
    },
    lost() {
      this.tone(300, 70, 0.7, 'sine', 0.14);
    }
  };

  /* ---------------------------------------------------------------- palettes */
  const PAL = {
    dust: { base: '#b39270', mid: '#8d6d4e', dark: '#5e4733', accent: '#e0c79f', atmo: '255,205,150' },
    ice: { base: '#c4e5f1', mid: '#92c1d8', dark: '#5f90b0', accent: '#f2fbff', atmo: '170,232,255' },
    moss: { base: '#74935d', mid: '#4f7047', dark: '#2f4b35', accent: '#bdd68c', atmo: '176,240,150' },
    ember: { base: '#cb5a3d', mid: '#9c3d2e', dark: '#5f2321', accent: '#ffb872', atmo: '255,140,90' },
    ocean: { base: '#3d7baa', mid: '#2b5c8c', dark: '#193c60', accent: '#85d4ea', atmo: '120,195,255' },
    repel: { base: '#3b4350', mid: '#2a303b', dark: '#171b23', accent: '#46e3c8', atmo: '70,227,200' }
  };

  /* ------------------------------------------------------------ view / state */
  let VW = 0;
  let VH = 0;
  let DPR = 1;
  const view = { s: 1, ox: 0, oy: 0 };

  const G = {
    screen: 'title',
    gameMode: 'campaign',
    gauntletTime: 0,
    sbTool: 'launch',
    li: 0,
    L: null,
    T: 0,
    acc: 0,
    clock: 0,
    shake: 0,
    mode: 'landed',
    planet: 0,
    ang: 0,
    flight: null,
    last: { planet: 0, ang: 0 },
    got: [],
    launches: 0,
    aim: null,
    slow: false,
    fast: false,
    paused: false,
    deadT: 0,
    wonT: 0,
    trail: [],
    mouse: { x: 0, y: 0 },
    cursor: { x: 0, y: 0 }
  };

  let particles = [];
  let bgCanvas = null;
  let stars = [];
  let mineSprite = null;

  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    VW = window.innerWidth;
    VH = window.innerHeight;
    cv.width = Math.floor(VW * DPR);
    cv.height = Math.floor(VH * DPR);
    cv.style.width = VW + 'px';
    cv.style.height = VH + 'px';
    buildBackground();
    layoutView();
  }

  function layoutView() {
    const w = (G.L || TITLE).world;
    const padTop = G.screen === 'play' ? 64 : 0;
    const padBot = G.screen === 'play' ? 40 : 0;
    const s = Math.min(VW / w.w, (VH - padTop - padBot) / w.h);
    view.s = s;
    view.ox = (VW - w.w * s) / 2;
    view.oy = padTop + (VH - padTop - padBot - w.h * s) / 2;
  }

  const toScreen = (o) => ({ x: o.x * view.s + view.ox, y: o.y * view.s + view.oy });
  const toWorld = (px, py) => ({ x: (px - view.ox) / view.s, y: (py - view.oy) / view.s });

  const SEC = {
    Cradle: ['70,227,200', '255,91,46', '90,70,160'],
    Drift: ['90,160,255', '255,140,60', '120,70,170'],
    Deep: ['170,90,255', '255,70,120', '40,80,170'],
    Beyond: ['255,200,90', '255,70,50', '60,40,120'],
    Rift: ['70,255,190', '200,90,255', '30,110,160'],
    Void: ['255,60,90', '110,70,255', '25,25,80']
  };

  function buildBackground() {
    bgCanvas = document.createElement('canvas');
    bgCanvas.width = Math.max(1, Math.floor(VW));
    bgCanvas.height = Math.max(1, Math.floor(VH));
    const g = bgCanvas.getContext('2d');
    const r = rng(7);

    const bg = g.createLinearGradient(0, 0, 0, VH);
    bg.addColorStop(0, '#06070d');
    bg.addColorStop(1, '#0c0b14');
    g.fillStyle = bg;
    g.fillRect(0, 0, VW, VH);

    const sc = SEC[(G.L && G.screen !== 'title' && G.screen !== 'levels' && G.L.sector) || 'Cradle'] || SEC.Cradle;
    const nr = rng(((G.L && G.L.id) || 0) * 977 + 3);
    const blobs = [
      [0.15, 0.8, 0.55, sc[0], 0.07],
      [0.85, 0.15, 0.6, sc[1], 0.08],
      [0.55, 0.5, 0.7, sc[2], 0.06]
    ];
    for (let i = 0; i < 7; i++) {
      blobs.push([nr(), nr(), 0.16 + nr() * 0.26, sc[i % 3], 0.025 + nr() * 0.035]);
    }
    for (const b of blobs) {
      const R = Math.max(VW, VH) * b[2];
      const gr = g.createRadialGradient(VW * b[0], VH * b[1], 0, VW * b[0], VH * b[1], R);
      gr.addColorStop(0, 'rgba(' + b[3] + ',' + b[4] + ')');
      gr.addColorStop(1, 'rgba(' + b[3] + ',0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, VW, VH);
    }

    // Diagonal dust lane
    g.save();
    g.translate(VW * 0.5, VH * 0.5);
    g.rotate(-0.45);
    const lane = g.createLinearGradient(0, -VH * 0.18, 0, VH * 0.18);
    lane.addColorStop(0, 'rgba(241,234,219,0)');
    lane.addColorStop(0.5, 'rgba(241,234,219,0.035)');
    lane.addColorStop(1, 'rgba(241,234,219,0)');
    g.fillStyle = lane;
    g.fillRect(-VW, -VH * 0.18, VW * 2, VH * 0.36);
    g.restore();

    stars = [];
    for (let i = 0; i < 260; i++) {
      stars.push({
        x: r(),
        y: r(),
        z: 0.15 + r() * 0.85,
        s: 0.4 + r() * 1.3,
        tw: r() * TAU,
        sp: 0.5 + r() * 2
      });
    }
  }

  /* ----------------------------------------------------------- sprite assets */
  function buildMineSprite() {
    const S = 64;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    g.translate(S / 2, S / 2);
    g.fillStyle = '#2a2630';
    g.strokeStyle = '#2a2630';
    g.lineWidth = 5;
    g.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      g.beginPath();
      g.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
      g.lineTo(Math.cos(a) * 27, Math.sin(a) * 27);
      g.stroke();
    }
    const gr = g.createRadialGradient(-6, -7, 2, 0, 0, 20);
    gr.addColorStop(0, '#5a5463');
    gr.addColorStop(0.55, '#2e2a35');
    gr.addColorStop(1, '#17151b');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, 18, 0, TAU);
    g.fill();
    g.strokeStyle = 'rgba(241,234,219,0.18)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(0, 0, 17, Math.PI * 1.05, Math.PI * 1.6);
    g.stroke();
    mineSprite = c;
  }

  function makeTexture(p, seed) {
    const pal = PAL[p.pal] || PAL.dust;
    const r = rng(seed);
    const h = Math.ceil(p.r * 2);
    const w = Math.max(512, Math.ceil(p.r * TAU));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');

    g.fillStyle = pal.base;
    g.fillRect(0, 0, w, h);

    let y = 0;
    const bandy = p.pal === 'ocean' || p.pal === 'ice';
    while (y < h) {
      const bh = 3 + r() * h * (bandy ? 0.1 : 0.16);
      g.globalAlpha = 0.22 + r() * 0.3;
      g.fillStyle = [pal.mid, pal.dark, pal.accent][Math.floor(r() * 3)];
      g.fillRect(0, y, w, bh);
      y += bh * (0.55 + r() * 0.8);
    }

    const nb = Math.floor(w / 46);
    for (let i = 0; i < nb; i++) {
      const cx = r() * w;
      const cy = r() * h;
      const rx = 14 + r() * 56;
      const ry = 6 + r() * 22;
      g.globalAlpha = 0.25 + r() * 0.35;
      g.fillStyle = r() < 0.55 ? pal.dark : (r() < 0.5 ? pal.mid : pal.accent);
      for (const o of [-w, 0, w]) {
        g.beginPath();
        g.ellipse(cx + o, cy, rx, ry, r() * 0.6 - 0.3, 0, TAU);
        g.fill();
      }
    }

    if (!bandy) {
      const nc = Math.floor(w / 28);
      for (let i = 0; i < nc; i++) {
        const cx = r() * w;
        const cy = r() * h;
        const cr = 3 + r() * (p.r * 0.14);
        g.globalAlpha = 0.5;
        for (const o of [-w, 0, w]) {
          g.fillStyle = pal.dark;
          g.beginPath();
          g.arc(cx + o, cy, cr, 0, TAU);
          g.fill();
          g.globalAlpha = 0.35;
          g.strokeStyle = pal.accent;
          g.lineWidth = 1.2;
          g.beginPath();
          g.arc(cx + o - cr * 0.12, cy - cr * 0.12, cr, Math.PI * 0.95, Math.PI * 1.6);
          g.stroke();
          g.globalAlpha = 0.5;
        }
      }
    } else {
      for (let i = 0; i < nb; i++) {
        const cy = r() * h;
        g.globalAlpha = 0.18 + r() * 0.22;
        g.fillStyle = '#ffffff';
        const cx = r() * w;
        const rx = 30 + r() * 90;
        for (const o of [-w, 0, w]) {
          g.beginPath();
          g.ellipse(cx + o, cy, rx, 2 + r() * 5, 0, 0, TAU);
          g.fill();
        }
      }
    }
    g.globalAlpha = 1;
    return c;
  }

  /* ------------------------------------------------------------- level load */
  const TITLE = {
    world: { w: 1600, h: 900 },
    _title: true,
    planets: [
      { type: 'rock', x: 1130, y: 520, r: 170, m: 380 * 170 * 170, pal: 'ocean', spin: 0.07, ring: true },
      { type: 'rock', r: 34, m: 350 * 34 * 34, pal: 'ember', orbit: { cx: 1130, cy: 520, rx: 330, ry: 120, w: 0.32, phase: 1.2 } },
      { type: 'rock', r: 22, m: 350 * 22 * 22, pal: 'ice', orbit: { cx: 1130, cy: 520, rx: 270, ry: 250, w: -0.2, phase: 3.4 } },
      { type: 'rock', x: 1500, y: 130, r: 52, m: 350 * 52 * 52, pal: 'dust' }
    ],
    mines: [],
    cores: [],
    goal: { x: -999, y: -999, r: 1 }
  };
  let titleProbes = [];
  let titleAim = null;

  function prepLevel(L) {
    EV.prepare(L);
    L.planets.forEach((p, i) => {
      if (!p._tex && p.type === 'rock') {
        p._tex = makeTexture(p, (L.id || 99) * 131 + i * 17 + 5);
        p._spin = (p.spin || (0.1 + ((i * 37) % 7) * 0.02)) * (i % 2 ? -1 : 1);
      }
    });
  }
  prepLevel(TITLE);

  function loadLevel(i) {
    G.li = i;
    G.L = LEVELS[i];
    prepLevel(G.L);
    G.T = 0;
    G.acc = 0;
    G.mode = 'landed';
    G.planet = G.L.start.planet;
    G.ang = G.L.start.angle;
    G.last = { planet: G.planet, ang: G.ang };
    G.flight = null;
    G.launches = 0;
    G.aim = null;
    G.got = new Array(G.L.cores.length).fill(false);
    G.trail = [];
    G.slow = false;
    G.fast = false;
    particles = [];
    G.shake = 0;
    clearTimeout(toastTimer);
    if (hud.toast) hud.toast.className = '';
    buildBackground();
    layoutView();
    updateHud();
    showHint(G.L.hint);
    sectorCard();
  }

  /* ---------------------------------------------------------------- particles */
  function emit(x, y, n, o) {
    const count = reducedMotion ? Math.ceil(n * 0.35) : n;
    for (let i = 0; i < count; i++) {
      const a = o.a != null ? o.a + (Math.random() - 0.5) * (o.spread || TAU) : Math.random() * TAU;
      const sp = (o.sp || 60) * (0.3 + Math.random() * 0.9);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * sp + (o.vx || 0),
        vy: Math.sin(a) * sp + (o.vy || 0),
        life: 0,
        max: (o.life || 0.8) * (0.6 + Math.random() * 0.6),
        size: (o.size || 2) * (0.6 + Math.random() * 0.8),
        col: o.col || '255,240,220',
        add: o.add !== false,
        drag: o.drag || 0.9
      });
    }
  }

  function ringFx(x, y, col, max, life) {
    particles.push({ x, y, vx: 0, vy: 0, life: 0, max: life || 0.7, size: 4, col, add: true, ring: max, drag: 1 });
  }

  /* -------------------------------------------------------------------- HUD */
  const hud = {
    name: $('hud-name'),
    sector: $('hud-sector'),
    launches: $('hud-launches'),
    par: $('hud-par'),
    cores: $('hud-cores'),
    hint: $('hint'),
    toast: $('toast')
  };

  function updateHud() {
    if (!G.L || G.screen !== 'play') return;
    hud.name.textContent = String(G.L.id).padStart(2, '0') + ' · ' + G.L.name;
    hud.sector.textContent = G.L.sector;
    hud.launches.textContent = G.launches;
    hud.par.textContent = G.L.par;
    hud.cores.textContent = G.got.filter(Boolean).length + '/' + G.L.cores.length;
    hud.launches.classList.toggle('over', G.launches > G.L.par);
  }

  let hintTimer = 0;
  function showHint(t) {
    hud.hint.textContent = t;
    hud.hint.classList.add('show');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => hud.hint.classList.remove('show'), 6500);
  }

  let toastTimer = 0;
  function toast(t, kind) {
    hud.toast.textContent = t;
    hud.toast.className = 'show ' + (kind || '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { hud.toast.className = ''; }, 1500);
  }

  function sectorCard() {
    const el = $('sector-card');
    if (!el) return;
    el.innerHTML =
      '<div class="sc-k">Sector ' + G.L.sector + ' &middot; ' + String(G.L.id).padStart(2, '0') + ' / ' + LEVELS.length + '</div>' +
      '<div class="sc-n">' + G.L.name + '</div>';
    el.classList.remove('go');
    void el.offsetWidth;
    el.classList.add('go');
  }

  /* ----------------------------------------------------------------- screens */
  const screens = { boot: $('boot'), hub: $('hub'), title: $('title'), levels: $('levels'), guide: $('sector-guide'), howto: $('howto-modal'), win: $('win'), pause: $('pause'), options: $('options'), confirm: $('confirm-modal'), arcade: $('arcade') };
  let optionsReturn = 'title';

  function show(name) {
    G.screen = name;
    for (const k in screens) screens[k].classList.toggle('on', k === name);
    document.body.dataset.screen = (name === 'pause' || name === 'options') && optionsReturn === 'play' ? 'play' : (name === 'pause' ? 'play' : name);
    const inGame = name === 'play' || name === 'pause' || name === 'win' || (name === 'options' && optionsReturn === 'play');
    $('hud').classList.toggle('on', inGame);
    $('sandbox-bar').classList.toggle('on', name === 'play' && G.gameMode === 'sandbox');
    $('hud-timer-wrap').style.display = G.gameMode === 'gauntlet' ? '' : 'none';
    if (name !== 'play') {
      hud.hint.classList.remove('show');
      if ($('sector-card')) $('sector-card').classList.remove('go');
    }
    layoutView();
  }

  function makeProceduralLevel(seed, isSandbox) {
    const r = rng(seed);
    const pals = ['dust', 'ice', 'moss', 'ember', 'ocean'];
    const sectors = ['Cradle', 'Drift', 'Deep', 'Beyond', 'Rift', 'Void'];
    const planets = [
      { type: 'rock', x: 200, y: 240 + r() * 440, r: 54, m: 350 * 54 * 54, pal: pals[Math.floor(r() * pals.length)] }
    ];
    const count = isSandbox ? 2 : (2 + Math.floor(r() * 2));
    for (let i = 0; i < count; i++) {
      const px = 520 + i * 310 + (r() - 0.5) * 90;
      const py = 180 + r() * 540;
      const roll = r();
      if (roll < 0.28) planets.push({ type: 'sun', x: px, y: py, r: 58, m: 500 * 58 * 58, pal: 'sun' });
      else if (roll < 0.52) planets.push({ type: 'hole', x: px, y: py, r: 24, m: 2600000, pal: 'hole' });
      else if (roll < 0.72) planets.push({ type: 'repel', x: px, y: py, r: 42, m: -1700000, pal: 'repel' });
      else {
        const rad = 40 + Math.floor(r() * 24);
        planets.push({ type: 'rock', x: px, y: py, r: rad, m: 350 * rad * rad, pal: pals[Math.floor(r() * pals.length)], ring: r() < 0.35 });
      }
    }
    const gy = 180 + r() * 540;
    return {
      id: seed % 1000,
      name: isSandbox ? 'Gravity Sandbox' : 'Daily #' + (seed % 10000),
      sector: sectors[Math.floor(r() * sectors.length)],
      hint: isSandbox ? 'Pick a tool below to add bodies, or Launch to test trajectories.' : 'Procedural sector. Reach the wormhole.',
      par: 2,
      world: { w: 1600, h: 900 },
      start: { planet: 0, angle: -0.2 },
      goal: { x: 1410, y: gy, r: 38 },
      planets,
      mines: [],
      portals: [],
      cores: isSandbox ? [] : [{ x: 640 + r() * 200, y: 200 + r() * 500 }, { x: 1020 + r() * 180, y: 200 + r() * 500 }]
    };
  }

  function loadCustomLevel(L, mode) {
    G.gameMode = mode;
    G.L = L;
    prepLevel(G.L);
    G.T = 0;
    G.acc = 0;
    G.mode = 'landed';
    G.planet = G.L.start.planet;
    G.ang = G.L.start.angle;
    G.last = { planet: G.planet, ang: G.ang };
    G.flight = null;
    G.launches = 0;
    G.aim = null;
    G.got = new Array(G.L.cores.length).fill(false);
    G.trail = [];
    G.slow = false;
    G.fast = false;
    particles = [];
    G.shake = 0;
    clearTimeout(toastTimer);
    if (hud.toast) hud.toast.className = '';
    G.paused = false;
    buildBackground();
    layoutView();
    show('play');
    updateHud();
    showHint(G.L.hint);
    sectorCard();
  }

  function startLevel(i) {
    Snd.init();
    if (G.gameMode !== 'gauntlet') G.gameMode = 'campaign';
    G.paused = false;
    loadLevel(i);
    show('play');
    updateHud();
    Snd.click();
  }

  let sectorFilter = 'All';

  function buildLevelGrid() {
    const tabs = $('sec-tabs');
    const grid = $('grid');
    const sectors = ['All', 'Cradle', 'Drift', 'Deep', 'Beyond', 'Rift', 'Void'];
    tabs.innerHTML = '';
    sectors.forEach((sec) => {
      const count = sec === 'All' ? LEVELS.length : LEVELS.filter(L => L.sector === sec).length;
      const b = document.createElement('button');
      b.className = 'sec-tab' + (sectorFilter === sec ? ' on' : '');
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(sectorFilter === sec));
      b.textContent = `${sec} (${count})`;
      b.onclick = () => { sectorFilter = sec; Snd.click(); buildLevelGrid(); };
      tabs.appendChild(b);
    });

    let totalStars = 0, totalCores = 0, maxCores = 0;
    LEVELS.forEach((L) => {
      maxCores += L.cores.length;
      const best = save.best[L.id];
      if (best) {
        totalStars += best.stars || 0;
        totalCores += best.cores || 0;
      }
    });
    $('lv-summary').textContent = `STARS ${totalStars} / ${LEVELS.length * 3} · CORES ${totalCores} / ${maxCores}`;

    grid.innerHTML = '';
    LEVELS.forEach((L, i) => {
      if (sectorFilter !== 'All' && L.sector !== sectorFilter) return;
      const b = document.createElement('button');
      b.className = 'card';
      const unlocked = isUnlocked(i);
      if (!unlocked) b.classList.add('locked');
      const best = save.best[L.id];
      const st = best ? best.stars : 0;
      b.setAttribute('aria-label', `Level ${L.id}: ${L.name}, Sector ${L.sector}, ${st} of 3 stars${unlocked ? '' : ', locked'}`);
      b.innerHTML =
        '<canvas width="240" height="135"></canvas>' +
        '<span class="num">' + String(L.id).padStart(2, '0') + '</span>' +
        '<span class="nm">' + L.name + '</span>' +
        '<span class="sc">' + L.sector + '</span>' +
        '<span class="stars">' + [1, 2, 3].map(k => '<i class="' + (k <= st ? 'f' : '') + '"></i>').join('') + '</span>' +
        (unlocked ? '' : '<span class="lock">LOCKED</span>');
      drawThumb(b.querySelector('canvas'), L);
      b.addEventListener('click', () => {
        if (unlocked) startLevel(i);
        else {
          Snd.init();
          Snd.tone(200, 120, 0.15, 'square', 0.06);
        }
      });
      grid.appendChild(b);
    });
    $('unlockAll').textContent = save.unlockAll ? 'Relock levels' : 'Unlock all levels';
  }

  function drawThumb(c, L) {
    const g = c.getContext('2d');
    const s = c.width / L.world.w;
    g.fillStyle = '#0a0b12';
    g.fillRect(0, 0, c.width, c.height);
    g.save();
    g.scale(s, s);
    (L.mines || []).forEach(mn => {
      const p = EV.minePos(mn, 0, { x: 0, y: 0 });
      g.fillStyle = '#e0452e';
      g.beginPath();
      g.arc(p.x, p.y, 13, 0, TAU);
      g.fill();
    });
    L.planets.forEach(p => {
      const q = EV.posAt(p, 0, { x: 0, y: 0 });
      if (p.orbit) {
        g.strokeStyle = 'rgba(241,234,219,.15)';
        g.lineWidth = 5;
        g.beginPath();
        g.ellipse(p.orbit.cx, p.orbit.cy, p.orbit.rx, p.orbit.ry || p.orbit.rx, 0, 0, TAU);
        g.stroke();
      }
      g.fillStyle = p.type === 'sun' ? '#ffb43b' : p.type === 'hole' ? '#000' : p.type === 'repel' ? '#46e3c8' : (PAL[p.pal] || PAL.dust).base;
      g.beginPath();
      g.arc(q.x, q.y, p.type === 'hole' ? p.r * 1.6 : p.r, 0, TAU);
      g.fill();
      if (p.type === 'hole') {
        g.strokeStyle = '#ff9a4a';
        g.lineWidth = 8;
        g.stroke();
      }
    });
    (L.portals || []).forEach(pt => {
      [pt.a, pt.b].forEach((cn, k) => {
        g.strokeStyle = k ? '#ff8c3c' : '#78b4ff';
        g.lineWidth = 8;
        g.beginPath();
        g.arc(cn.x, cn.y, pt.r, 0, TAU);
        g.stroke();
      });
    });
    g.strokeStyle = '#46e3c8';
    g.lineWidth = 9;
    g.beginPath();
    g.arc(L.goal.x, L.goal.y, L.goal.r + 8, 0, TAU);
    g.stroke();
    g.restore();
  }

  /* ------------------------------------------------------------ game actions */
  function launchProbe(dir, power) {
    const L = G.L;
    const t = G.T;
    const s = EV.newFlight(L, G.planet, G.ang, power, dir, t);
    s.got = G.got;
    G.flight = s;
    G.mode = 'flying';
    G.launches++;
    G.trail = [];
    G.last = { planet: G.planet, ang: G.ang };
    emit(s.x, s.y, 22, { a: dir, spread: 1.2, sp: 90 + power * 200, life: 0.6, size: 2.4, col: '255,170,90' });
    Snd.launch(power);
    if (!reducedMotion && save.shake) G.shake = Math.max(G.shake, 2 + power * 3);
    updateHud();
    hud.hint.classList.remove('show');
  }

  function respawn() {
    G.mode = 'landed';
    G.planet = G.last.planet;
    G.ang = G.last.ang;
    G.flight = null;
    G.trail = [];
  }

  function crashFx(x, y) {
    emit(x, y, 46, { sp: 260, life: 0.9, size: 2.6, col: '255,120,70' });
    emit(x, y, 18, { sp: 120, life: 1.2, size: 3.5, col: '241,234,219' });
    ringFx(x, y, '255,160,100', 60, 0.6);
    if (!reducedMotion && save.shake) G.shake = 11;
    Snd.crash();
  }

  function winSequence() {
    G.mode = 'won';
    G.wonT = 0;
    ringFx(G.L.goal.x, G.L.goal.y, '70,227,200', 150, 1.0);
    emit(G.L.goal.x, G.L.goal.y, 60, { sp: 240, life: 1.1, size: 2.4, col: '70,227,200' });
    Snd.win();
    if (!reducedMotion && save.shake) G.shake = 6;
  }

  function finishLevel() {
    const L = G.L;
    const stars = G.launches <= L.par ? 3 : G.launches <= L.par + 2 ? 2 : 1;
    const cores = G.got.filter(Boolean).length;
    if (G.gameMode === 'campaign' || G.gameMode === 'gauntlet') {
      const prev = save.best[L.id] || { stars: 0, launches: 999, cores: 0 };
      save.best[L.id] = {
        stars: Math.max(prev.stars, stars),
        launches: Math.min(prev.launches, G.launches),
        cores: Math.max(prev.cores, cores)
      };
      persist();
    }

    $('win-title').textContent = L.name;
    $('win-sector').textContent = G.gameMode === 'gauntlet'
      ? `Gauntlet · ${G.gauntletTime.toFixed(1)}s`
      : 'Sector ' + L.sector + ' · Level ' + L.id;
    $('win-launches').textContent = G.launches + ' / ' + L.par;
    $('win-cores').textContent = cores + ' / ' + L.cores.length;
    const sl = $('win-stars').children;
    for (let k = 0; k < 3; k++) {
      sl[k].className = k < stars ? 'f' : '';
      sl[k].style.animationDelay = (0.25 + k * 0.22) + 's';
    }
    $('win-msg').textContent =
      G.gameMode === 'gauntlet'
        ? `Gauntlet clock: ${G.gauntletTime.toFixed(1)}s. Keep pushing!`
        : stars === 3
          ? 'Clean exit. Textbook escape.'
          : stars === 2
            ? 'Out of this world. Par is ' + L.par + ' if you want the third star.'
            : 'You made it. Try for par ' + L.par + '.';
    const last = G.gameMode === 'daily' || G.gameMode === 'sandbox' || G.li >= LEVELS.length - 1;
    $('win-next').style.display = last ? 'none' : '';
    $('win-final').style.display = last ? '' : 'none';
    show('win');
    document.body.dataset.screen = 'play';
  }

  /* ------------------------------------------------------------------- input */
  function aimPower(a) {
    const dx = a.cx - a.sx;
    const dy = a.cy - a.sy;
    const len = Math.hypot(dx, dy) / view.s;
    return { len, power: clamp((len - 10) / 160, 0, 1), dir: Math.atan2(-dy, -dx) };
  }

  cv.addEventListener('pointerdown', (e) => {
    Snd.init();
    if (G.screen === 'title') {
      const w = toWorld(e.clientX, e.clientY);
      cv.setPointerCapture(e.pointerId);
      titleAim = { sx: w.x, sy: w.y, cx: w.x, cy: w.y, id: e.pointerId };
      return;
    }
    if (G.screen !== 'play' || G.paused || G.mode !== 'landed') return;
    if (G.gameMode === 'sandbox' && G.sbTool !== 'launch') {
      const w = toWorld(e.clientX, e.clientY);
      const pals = ['dust', 'ice', 'moss', 'ember', 'ocean'];
      const pal = pals[G.L.planets.length % pals.length];
      if (G.sbTool === 'rock') G.L.planets.push({ type: 'rock', x: w.x, y: w.y, r: 46, m: 350 * 46 * 46, pal });
      else if (G.sbTool === 'sun') G.L.planets.push({ type: 'sun', x: w.x, y: w.y, r: 58, m: 500 * 58 * 58, pal: 'sun' });
      else if (G.sbTool === 'hole') G.L.planets.push({ type: 'hole', x: w.x, y: w.y, r: 24, m: 2600000, pal: 'hole' });
      else if (G.sbTool === 'repel') G.L.planets.push({ type: 'repel', x: w.x, y: w.y, r: 40, m: -1700000, pal: 'repel' });
      G.L._ready = false;
      prepLevel(G.L);
      Snd.click();
      return;
    }
    cv.setPointerCapture(e.pointerId);
    G.aim = { sx: e.clientX, sy: e.clientY, cx: e.clientX, cy: e.clientY, id: e.pointerId };
  });

  cv.addEventListener('pointermove', (e) => {
    G.cursor.x = e.clientX;
    G.cursor.y = e.clientY;
    G.mouse.x = e.clientX / VW - 0.5;
    G.mouse.y = e.clientY / VH - 0.5;
    if (titleAim && e.pointerId === titleAim.id) {
      const w = toWorld(e.clientX, e.clientY);
      titleAim.cx = w.x;
      titleAim.cy = w.y;
    }
    if (G.aim && e.pointerId === G.aim.id) {
      G.aim.cx = e.clientX;
      G.aim.cy = e.clientY;
    }
  });

  function endAim(fire) {
    const a = G.aim;
    G.aim = null;
    if (!a || !fire || G.mode !== 'landed') return;
    const ap = aimPower(a);
    if (ap.len < 14) return;
    if (!EV.canLaunch(G.ang, ap.dir)) {
      toast('Aim away from the ground', 'warn');
      Snd.tone(200, 120, 0.12, 'square', 0.05);
      return;
    }
    launchProbe(ap.dir, Math.max(0.12, ap.power));
  }

  cv.addEventListener('pointerup', (e) => {
    if (titleAim && e.pointerId === titleAim.id) {
      const dx = titleAim.sx - titleAim.cx;
      const dy = titleAim.sy - titleAim.cy;
      const len = Math.hypot(dx, dy);
      if (len > 10) {
        const sp = clamp((len - 10) / 160, 0.15, 1) * C.maxSpeed;
        const dir = Math.atan2(dy, dx);
        titleProbes.push({
          x: titleAim.sx, y: titleAim.sy,
          vx: Math.cos(dir) * sp, vy: Math.sin(dir) * sp,
          trail: [], life: 0
        });
        if (titleProbes.length > 8) titleProbes.shift();
        Snd.launch(sp / C.maxSpeed);
      }
      titleAim = null;
      return;
    }
    if (G.aim && e.pointerId === G.aim.id) endAim(true);
  });
  cv.addEventListener('pointercancel', () => { titleAim = null; endAim(false); });

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === 'shift' || k === 'f') G.fast = true;
    if (k === ' ') {
      G.slow = true;
      if (G.screen === 'play') e.preventDefault();
    } else if (k === 'r' && G.screen === 'play') {
      loadLevel(G.li);
      Snd.click();
    } else if (k === 'm') {
      toggleMute();
    } else if (k === 'escape' || k === 'p') {
      if (G.screen === 'play') pause(true);
      else if (G.screen === 'pause') pause(false);
      else if (G.screen === 'levels') show('title');
      else if (G.screen === 'guide') show(guideReturn);
      else if (G.screen === 'howto') { $('howto-video').pause(); show(howToReturn); }
      else if (G.screen === 'options') $('opt-close').click();
    } else if (k === 'enter' && G.screen === 'title') {
      startLevel(firstUnfinished());
    } else if (k === 'enter' && G.screen === 'howto') {
      $('howto-start').click();
    } else if (k === 'n' && G.screen === 'win' && G.li < LEVELS.length - 1) {
      startLevel(G.li + 1);
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.key === ' ') G.slow = false;
    if (e.key === 'Shift' || e.key.toLowerCase() === 'f') G.fast = false;
  });

  window.addEventListener('blur', () => {
    G.slow = false;
    G.fast = false;
    G.aim = null;
    titleAim = null;
  });

  function pause(on) {
    G.paused = on;
    G.aim = null;
    G.slow = false;
    G.fast = false;
    if (on) show('pause');
    else show('play');
    $('pause-assist').textContent = 'Trajectory: ' + ({ long: 'Long', short: 'Short', off: 'Off' })[save.assist];
  }

  function toggleMute() {
    Snd.init();
    Snd.setMuted(!save.muted);
    $('btn-mute').classList.toggle('off', save.muted);
    $('btn-mute').setAttribute('aria-pressed', String(save.muted));
  }

  function firstUnfinished() {
    for (let i = 0; i < LEVELS.length; i++) {
      if (!(save.best[LEVELS[i].id] && save.best[LEVELS[i].id].stars > 0)) return i;
    }
    return 0;
  }

  function syncOptionsUI() {
    $('opt-assist').textContent = 'Trajectory: ' + ({ long: 'Long', short: 'Short', off: 'Off' })[save.assist];
    $('opt-slow').textContent = 'Aim Slow-Mo: ' + save.aimSlow + 'x';
    $('opt-music').textContent = 'Music: ' + ({ on: 'On', soft: 'Soft', off: 'Off' })[save.music];
    $('opt-sfx').textContent = 'Sound FX: ' + (save.sfx ? 'On' : 'Off');
    $('opt-shake').textContent = 'Screen Shake: ' + (save.shake ? 'On' : 'Off');
  }
  function openOptions(ret) {
    optionsReturn = ret;
    syncOptionsUI();
    show('options');
  }

  let guideReturn = 'title';
  let guideFilter = 'All';
  const SECTOR_VIDEOS = [
    { id: 'cradle', name: 'Cradle', lvIdx: 0, sub: 'Levels 01–03 · Gravity & Suns', group: 'Sectors' },
    { id: 'drift', name: 'Drift', lvIdx: 3, sub: 'Levels 04–06 · Mines & Repulsors', group: 'Sectors' },
    { id: 'deep', name: 'Deep', lvIdx: 6, sub: 'Levels 07–09 · Black Holes & Rings', group: 'Sectors' },
    { id: 'beyond', name: 'Beyond', lvIdx: 9, sub: 'Level 10 · Moving Orbits', group: 'Sectors' },
    { id: 'rift', name: 'Rift', lvIdx: 10, sub: 'Levels 11–15 · Portals & Pinball', group: 'Sectors' },
    { id: 'void', name: 'Void', lvIdx: 15, sub: 'Levels 16–20 · Windmills & Finale', group: 'Sectors' }
  ];

  function buildGuideGrid() {
    const tabs = $('guide-tabs');
    const grid = $('guide-grid');
    const arcadeGuides = HUB_GAMES.filter(g => g.id !== 'ev').map(g => ({
      id: g.id,
      name: g.title,
      sub: (HOWTO[g.id] && HOWTO[g.id].ctrl) || g.cat,
      video: (HOWTO[g.id] && HOWTO[g.id].video) || 'videos/cradle.mp4',
      group: 'Arcade Games'
    }));
    const allItems = [
      ...SECTOR_VIDEOS.map(s => ({ ...s, video: `videos/${s.id}.mp4`, isSector: true })),
      ...arcadeGuides
    ];

    const groups = ['All', 'Sectors', 'Arcade Games'];
    tabs.innerHTML = '';
    groups.forEach((grp) => {
      const count = grp === 'All' ? allItems.length : allItems.filter(x => x.group === grp).length;
      const b = document.createElement('button');
      b.className = 'sec-tab' + (guideFilter === grp ? ' on' : '');
      b.textContent = `${grp} (${count})`;
      b.onclick = () => { guideFilter = grp; Snd.click(); buildGuideGrid(); };
      tabs.appendChild(b);
    });

    grid.innerHTML = '';
    allItems.forEach((item) => {
      if (guideFilter !== 'All' && item.group !== guideFilter) return;
      const card = document.createElement('div');
      card.className = 'guide-card';
      card.innerHTML =
        `<video src="${item.video}" autoplay loop muted playsinline preload="metadata"></video>` +
        `<div class="guide-foot"><div><span class="hub-cat">${item.sub}</span><span class="hub-title">${item.name}</span></div>` +
        `<button class="btn primary" style="padding:9px 16px;font-size:13px">Play</button></div>`;
      card.querySelector('button').onclick = () => {
        Snd.init(); Snd.click();
        if (item.isSector) {
          if (!isUnlocked(item.lvIdx)) { save.unlockAll = true; persist(); }
          G.gameMode = 'campaign';
          startLevel(item.lvIdx);
        } else {
          arcadeMgr.open(item.id, 'guide');
        }
      };
      grid.appendChild(card);
    });
  }

  function openSectorGuide(ret) {
    guideReturn = ret || 'title';
    buildGuideGrid();
    show('guide');
  }

  $('btn-guide').onclick = () => { Snd.init(); Snd.click(); openSectorGuide('title'); };
  if ($('title-reel-btn')) $('title-reel-btn').onclick = () => { Snd.init(); Snd.click(); openSectorGuide('title'); };
  $('levels-guide').onclick = () => { Snd.init(); Snd.click(); openSectorGuide('levels'); };
  $('guide-back').onclick = () => { Snd.click(); show(guideReturn); };

  const arcadeMgr = window.EV_ARCADE.mountArcade({ $, save, persist, show, toast });
  let hubFilter = 'All';
  const HUB_GAMES = [
    { id: 'ev', title: 'Escape Velocity', cat: 'Physics Puzzle', group: 'Strategy & Puzzle', desc: '20-level gravity slingshot puzzle, Gauntlet, Daily Sector, and Sandbox.' },
    { id: 'shooter', title: 'Starfighter 3D', cat: 'Space Shooter', group: 'Shooter & Action', desc: 'Animated swept-wing spaceplane vs alien squadrons and power-up cores.' },
    { id: 'tunnel3d', title: 'Warp Tunnel 3D', cat: '3D Endless Runner', group: '3D & Racing', desc: 'True 3D perspective starfield tunnel—dodge mines and grab cores.' },
    { id: 'racer3d', title: 'Nebula Racer 3D', cat: '3D Racing', group: '3D & Racing', desc: 'Fly through 3D perspective boost gates at hyper-speed before time runs out.' },
    { id: 'boss', title: 'Boss Duel', cat: 'Action Boss', group: 'Shooter & Action', desc: 'Battle a multi-phase dreadnought with rotating shields and plasma volleys.' },
    { id: 'asteroids', title: 'Asteroid Breaker', cat: 'Classic Arcade', group: 'Arcade & Sim', desc: '360° thrust-and-rotate combat against splitting orbital asteroids.' },
    { id: 'defense', title: 'Orbital Defense', cat: 'Tower Defense', group: 'Arcade & Sim', desc: 'Defend a spinning 3D ocean planet from 360° incoming threats.' },
    { id: 'lander', title: 'Solar Lander', cat: 'Flight Simulation', group: 'Arcade & Sim', desc: 'Precision thruster landing on an orbital pad under planetary gravity.' },
    { id: 'rts', title: 'Sector Command', cat: 'Strategy / RTS', group: 'Strategy & Puzzle', desc: 'Send starfighter fleets between worlds to conquer the entire sector.' },
    { id: 'breakout', title: 'Quantum Breakout', cat: 'Brick Breaker', group: 'Arcade & Sim', desc: 'Deflect an energy core with your paddle to shatter orbital shields.' },
    { id: 'match', title: 'Star Match', cat: 'Casual Puzzle', group: 'Strategy & Puzzle', desc: 'Watch and repeat escalating orbital light-core sequences.' }
  ];

  function drawMiniPlane(g, x, y, ang, accent) {
    g.save(); g.translate(x, y); g.rotate(ang);
    const fl = 11 + Math.sin(G.clock * 32) * 3;
    const fg = g.createLinearGradient(-7, 0, -7 - fl, 0);
    fg.addColorStop(0, '#fff7d8'); fg.addColorStop(0.4, accent || '#ff5b2e'); fg.addColorStop(1, 'transparent');
    g.fillStyle = fg; g.beginPath(); g.moveTo(-7, -3); g.lineTo(-7 - fl, 0); g.lineTo(-7, 3); g.fill();
    g.fillStyle = '#c8c0b2';
    g.beginPath(); g.moveTo(6, 0); g.lineTo(-9, -13); g.lineTo(-11, -10); g.lineTo(-7, 0); g.lineTo(-11, 10); g.lineTo(-9, 13); g.closePath(); g.fill();
    g.fillStyle = '#f1eadb';
    g.beginPath(); g.moveTo(15, 0); g.lineTo(-3, -5); g.lineTo(-9, -3.5); g.lineTo(-9, 3.5); g.lineTo(-3, 5); g.closePath(); g.fill();
    g.fillStyle = '#46e3c8'; g.beginPath(); g.ellipse(4.5, -0.5, 2.2, 0.9, 0, 0, TAU); g.fill();
    g.restore();
  }

  function drawHubThumb(c, id, t) {
    const g = c.getContext('2d'), W = c.width, H = c.height;
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#070912'); bg.addColorStop(1, '#100e1c');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const k = (t % 4) / 4; // 4-second seamless loop
    for (let i = 0; i < 42; i++) {
      const sx = (((i * 73 + t * (12 + (i % 4) * 6)) % W) + W) % W;
      const sy = (i * 47) % H;
      g.fillStyle = 'rgba(241,234,219,' + (0.2 + (i % 4) * 0.16) + ')';
      g.fillRect(sx, sy, 1.4, 1.4);
    }
    const cx = W * 0.5, cy = H * 0.52;
    if (id === 'ev') {
      const px = W * 0.3, py = H * 0.56;
      const halo = g.createRadialGradient(px, py, 20, px, py, 74);
      halo.addColorStop(0, 'rgba(133,212,234,0.35)'); halo.addColorStop(1, 'transparent');
      g.fillStyle = halo; g.beginPath(); g.arc(px, py, 74, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(133,212,234,0.45)'; g.lineWidth = 4;
      g.beginPath(); g.ellipse(px, py, 64, 16, -0.3, Math.PI, TAU); g.stroke();
      const pg = g.createRadialGradient(px - 14, py - 14, 4, px, py, 36);
      pg.addColorStop(0, '#85d4ea'); pg.addColorStop(0.55, '#2b5c8c'); pg.addColorStop(1, '#091424');
      g.fillStyle = pg; g.beginPath(); g.arc(px, py, 36, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(133,212,234,0.55)'; g.lineWidth = 4;
      g.beginPath(); g.ellipse(px, py, 64, 16, -0.3, 0, Math.PI); g.stroke();
      // Wormhole
      const gx = W * 0.78, gy = H * 0.38;
      g.save(); g.translate(gx, gy);
      for (let arm = 0; arm < 5; arm++) {
        g.strokeStyle = arm % 2 ? '#f0b84b' : '#46e3c8'; g.lineWidth = 1.8; g.beginPath();
        for (let s = 0; s <= 1; s += 0.08) {
          const rad = 3 + s * 22, a = arm * TAU / 5 + t * 2.2 + s * 4;
          if (s === 0) g.moveTo(Math.cos(a) * rad, Math.sin(a) * rad); else g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        g.stroke();
      }
      g.restore();
      // Animated probe along arc
      g.strokeStyle = 'rgba(241,234,219,0.28)'; g.setLineDash([3, 6]); g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(px + 28, py - 24); g.quadraticCurveTo(W * 0.54, H * 0.16, gx, gy); g.stroke(); g.setLineDash([]);
      const u = k, mu = 1 - u;
      const bx = mu * mu * (px + 28) + 2 * mu * u * (W * 0.54) + u * u * gx;
      const by = mu * mu * (py - 24) + 2 * mu * u * (H * 0.16) + u * u * gy;
      drawMiniPlane(g, bx, by, -0.25 + u * 0.4, '#ff5b2e');
    } else if (id === 'shooter') {
      const sx = cx + Math.sin(t * 2.1) * 58, sy = H * 0.74;
      for (let i = 0; i < 3; i++) {
        const by = ((H * 0.65 - (t * 140 + i * 48)) % (H * 0.65) + H * 0.65) % (H * 0.65);
        g.fillStyle = '#46e3c8'; g.fillRect(sx - 10, by, 3, 11); g.fillRect(sx + 7, by, 3, 11);
      }
      [85, 160, 235].forEach((ex, i) => {
        const ey = 36 + Math.sin(t * 2.5 + i) * 10;
        drawMiniPlane(g, ex, ey, Math.PI / 2, '#f0b84b');
      });
      drawMiniPlane(g, sx, sy, -Math.PI / 2 + Math.cos(t * 2.1) * 0.15, '#ff5b2e');
    } else if (id === 'tunnel3d') {
      for (let i = 0; i < 5; i++) {
        const p = (i / 5 + k) % 1;
        const sc = 0.18 + p * 0.9;
        g.strokeStyle = 'rgba(70,227,200,' + (0.65 * (1 - p)).toFixed(2) + ')'; g.lineWidth = 1.8;
        g.beginPath(); g.ellipse(cx, cy, 130 * sc, 82 * sc, 0, 0, TAU); g.stroke();
      }
      const ox = cx + Math.cos(t * 2) * 38 * k, oy = cy + Math.sin(t * 2) * 20 * k;
      g.fillStyle = '#ff5b2e'; g.beginPath(); g.arc(ox, oy, 3 + k * 9, 0, TAU); g.fill();
      drawMiniPlane(g, cx + Math.sin(t * 2.4) * 32, cy + 28, -Math.PI / 2, '#46e3c8');
    } else if (id === 'racer3d') {
      for (let i = 0; i < 4; i++) {
        const p = (i / 4 + k) % 1;
        const sc = 0.2 + p * 0.85;
        g.strokeStyle = 'rgba(240,184,75,' + (0.85 * (1 - p * 0.5)).toFixed(2) + ')'; g.lineWidth = 1.5 + p * 2.5;
        g.beginPath(); g.arc(cx + Math.sin(i + t) * 18, cy - 8, 76 * sc, 0, TAU); g.stroke();
      }
      drawMiniPlane(g, cx + Math.sin(t * 2) * 28, H * 0.72, -Math.PI / 2, '#ff5b2e');
    } else if (id === 'boss') {
      const bx = cx + Math.sin(t * 1.4) * 44, by = 56;
      g.strokeStyle = 'rgba(255,91,46,0.65)'; g.lineWidth = 3;
      g.beginPath(); g.arc(bx, by, 34, t * 2, t * 2 + 4.2); g.stroke();
      const bg2 = g.createRadialGradient(bx - 8, by - 8, 4, bx, by, 26);
      bg2.addColorStop(0, '#5a6270'); bg2.addColorStop(1, '#181b22');
      g.fillStyle = bg2; g.beginPath(); g.arc(bx, by, 26, 0, TAU); g.fill();
      g.fillStyle = '#ff5b2e'; g.beginPath(); g.arc(bx, by, 9 + Math.sin(t * 6) * 2, 0, TAU); g.fill();
      drawMiniPlane(g, cx - Math.sin(t * 1.8) * 38, H * 0.78, -Math.PI / 2, '#46e3c8');
    } else if (id === 'asteroids') {
      [[85, 62, 24], [232, 54, 19], [238, 128, 16]].forEach(([ax, ay, ar], idx) => {
        g.save(); g.translate(ax + Math.sin(t + idx) * 8, ay + Math.cos(t + idx) * 6); g.rotate(t * (idx % 2 ? -0.8 : 0.8));
        g.strokeStyle = '#b39270'; g.lineWidth = 2; g.beginPath();
        for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, rr = ar * (0.8 + (i % 2) * 0.25); if (i === 0) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
        g.closePath(); g.stroke(); g.restore();
      });
      drawMiniPlane(g, cx, cy, t * 0.9, '#ff5b2e');
    } else if (id === 'defense') {
      const pg = g.createRadialGradient(cx - 10, cy - 10, 4, cx, cy, 30);
      pg.addColorStop(0, '#85d4ea'); pg.addColorStop(0.6, '#2b5c8c'); pg.addColorStop(1, '#102238');
      g.fillStyle = pg; g.beginPath(); g.arc(cx, cy, 30, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(70,227,200,0.45)'; g.lineWidth = 1.8; g.beginPath(); g.arc(cx, cy, 46, 0, TAU); g.stroke();
      const ta = t * 1.6;
      drawMiniPlane(g, cx + Math.cos(ta) * 46, cy + Math.sin(ta) * 46, ta, '#46e3c8');
      g.fillStyle = '#ff5b2e';
      g.beginPath(); g.arc(cx + Math.cos(ta + 2.2) * (90 - k * 45), cy + Math.sin(ta + 2.2) * (90 - k * 45), 6, 0, TAU); g.fill();
    } else if (id === 'lander') {
      g.fillStyle = '#181a24'; g.fillRect(0, H - 34, W, 34);
      g.fillStyle = '#46e3c8'; g.fillRect(cx + 12, H - 38, 72, 5);
      const ly = 44 + Math.sin(k * Math.PI) * 54;
      drawMiniPlane(g, 118 + k * 76, ly, -Math.PI / 2, '#f0b84b');
    } else if (id === 'rts') {
      g.strokeStyle = 'rgba(241,234,219,0.22)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(76, 105); g.lineTo(160, 56); g.lineTo(244, 96); g.stroke();
      [[76, 105, 22, '#46e3c8'], [160, 56, 16, '#555b6b'], [244, 96, 22, '#ff5b2e']].forEach(([nx, ny, nr, col]) => {
        const ng = g.createRadialGradient(nx - 6, ny - 6, 3, nx, ny, nr);
        ng.addColorStop(0, col); ng.addColorStop(1, '#101420');
        g.fillStyle = ng; g.beginPath(); g.arc(nx, ny, nr, 0, TAU); g.fill();
      });
      g.fillStyle = '#46e3c8'; g.beginPath(); g.arc(76 + k * 84, 105 - k * 49, 4, 0, TAU); g.fill();
    } else if (id === 'breakout') {
      for (let r = 0; r < 3; r++) for (let col = 0; col < 6; col++) {
        g.fillStyle = (r + col) % 2 ? '#46e3c8' : '#ff5b2e';
        g.fillRect(42 + col * 40, 28 + r * 16, 34, 10);
      }
      const px = cx + Math.sin(t * 2.2) * 52;
      g.fillStyle = '#f0b84b'; g.beginPath(); g.arc(px, 110 - Math.abs(Math.sin(t * 3.5)) * 40, 5.5, 0, TAU); g.fill();
      g.fillStyle = '#f1eadb'; g.fillRect(px - 34, H - 28, 68, 8);
    } else {
      const active = Math.floor(t * 1.5) % 4;
      [[cx - 34, cy - 22, '#46e3c8'], [cx + 34, cy - 22, '#ff5b2e'], [cx - 34, cy + 28, '#f0b84b'], [cx + 34, cy + 28, '#78b4ff']].forEach(([px, py, col], idx) => {
        g.fillStyle = col; g.globalAlpha = idx === active ? 0.95 : 0.28;
        g.beginPath(); g.arc(px, py, 20, 0, TAU); g.fill();
        g.globalAlpha = 1; g.strokeStyle = col; g.lineWidth = 2; g.stroke();
      });
    }
  }

  let hubCanvases = [];

  function buildHub() {
    $('hub-pilot').textContent = save.pilot || 'GUEST';
    const tabs = $('hub-tabs');
    const grid = $('hub-grid');
    const groups = ['All', '3D & Racing', 'Shooter & Action', 'Strategy & Puzzle', 'Arcade & Sim'];
    tabs.innerHTML = '';
    groups.forEach((grp) => {
      const count = grp === 'All' ? HUB_GAMES.length : HUB_GAMES.filter(g => g.group === grp).length;
      const b = document.createElement('button');
      b.className = 'sec-tab' + (hubFilter === grp ? ' on' : '');
      b.textContent = `${grp} (${count})`;
      b.onclick = () => { hubFilter = grp; Snd.click(); buildHub(); };
      tabs.appendChild(b);
    });
    grid.innerHTML = '';
    hubCanvases = [];
    HUB_GAMES.forEach((gm) => {
      if (hubFilter !== 'All' && gm.group !== hubFilter) return;
      const card = document.createElement('button');
      card.className = 'hub-card' + (gm.id === 'ev' && hubFilter === 'All' ? ' featured' : '');
      const best = gm.id === 'ev'
        ? `★ ${Object.values(save.best || {}).reduce((a, b) => a + (b.stars || 0), 0)}/60`
        : `BEST ${(save.arcadeBest && save.arcadeBest[gm.id]) || 0}`;
      card.innerHTML = `<canvas width="320" height="180"></canvas><span class="hub-best">${best}</span><div class="hub-info"><div><span class="hub-cat">${gm.cat}</span><span class="hub-title">${gm.title}</span></div><span class="hub-play">PLAY →</span></div>`;
      const cvs = card.querySelector('canvas');
      drawHubThumb(cvs, gm.id, G.clock);
      hubCanvases.push({ cvs, id: gm.id });
      card.onclick = () => {
        Snd.init(); Snd.click();
        if (gm.id === 'ev') openHowTo('ev', 'hub');
        else openHowTo(gm.id, 'hub');
      };
      grid.appendChild(card);
    });
  }

  const HOWTO = {
    ev: { title: 'Escape Velocity', cat: 'Physics Puzzle · 20 Sectors', video: 'videos/cradle.mp4', text: 'Drag back from the probe, read the predicted 120 Hz path, and release to launch. Land softly on rocks to chain launches and reach the wormhole.', ctrl: 'DRAG aim · SPACE slow-mo · SHIFT fast · R retry' },
    shooter: { title: 'Starfighter 3D', cat: 'Space Shooter', video: 'videos/void.mp4', text: 'Pilot your swept-wing spaceplane through descending alien squadrons. Collect gold power cores for triple-spread plasma cannons.', ctrl: 'MOUSE / WASD / ARROWS move · CLICK / SPACE shoot' },
    tunnel3d: { title: 'Warp Tunnel 3D', cat: '3D Endless Runner', video: 'videos/rift.mp4', text: 'Fly down a high-speed 3D perspective corridor. Dodge red mines and grab teal energy cores as warp speed climbs.', ctrl: 'MOUSE DRAG / WASD / ARROWS steer' },
    racer3d: { title: 'Nebula Racer 3D', cat: '3D Gate Racing', video: 'videos/beyond.mp4', text: 'Thread glowing 3D boost gates before the timer expires. Each gate increases your score combo and adds bonus time.', ctrl: 'MOUSE DRAG / WASD / ARROWS steer' },
    boss: { title: 'Boss Duel', cat: 'Action Boss Battle', video: 'videos/deep.mp4', text: 'Confront the dreadnought carrier. Weave between 3-way plasma volleys and destroy its core.', ctrl: 'MOUSE / WASD / ARROWS move · CLICK / SPACE shoot' },
    asteroids: { title: 'Asteroid Breaker', cat: 'Classic Arcade', video: 'videos/drift.mp4', text: 'Rotate and thrust in 360° zero-gravity space. Blast large asteroids into smaller fragments while avoiding collisions.', ctrl: 'A/D rotate · W thrust · SPACE / CLICK shoot' },
    defense: { title: 'Orbital Defense', cat: 'Tower Defense', video: 'videos/cradle.mp4', text: 'Orbit an ocean planet and intercept incoming meteoroids from all directions before planetary shields fail.', ctrl: 'MOUSE aim · CLICK / SPACE fire' },
    lander: { title: 'Solar Lander', cat: 'Flight Simulation', video: 'videos/drift.mp4', text: 'Counteract planetary gravity with controlled thruster bursts and touch down gently on the teal landing pad.', ctrl: 'W / UP / CLICK thrust · A/D rotate' },
    rts: { title: 'Sector Command', cat: 'Strategy / RTS', video: 'videos/beyond.mp4', text: 'Grow your orbital fleets and conquer neutral and enemy worlds until every planet in the sector is yours.', ctrl: 'CLICK your planet to select · CLICK target to send 50% fleet' },
    breakout: { title: 'Quantum Breakout', cat: 'Brick Breaker', video: 'videos/rift.mp4', text: 'Move your deflector paddle to bounce the energy core and shatter every orbital shield block.', ctrl: 'MOUSE / A / D move paddle' },
    match: { title: 'Star Match', cat: 'Casual Puzzle', video: 'videos/deep.mp4', text: 'Watch the sequence of glowing orbital light cores, then click the pads in the exact same order.', ctrl: 'CLICK pads to repeat sequence' }
  };

  let pendingHowTo = null;
  let howToReturn = 'hub';

  function openHowTo(id, ret) {
    const h = HOWTO[id] || HOWTO.ev;
    pendingHowTo = id;
    howToReturn = ret || 'hub';
    $('howto-cat').textContent = h.cat;
    $('howto-title').textContent = h.title;
    $('howto-text').textContent = h.text;
    $('howto-ctrl').textContent = h.ctrl;
    const vid = $('howto-video');
    vid.src = h.video;
    vid.play().catch(() => {});
    show('howto');
  }

  $('howto-start').onclick = () => {
    Snd.init(); Snd.click();
    $('howto-video').pause();
    const id = pendingHowTo;
    if (id === 'ev') { G.gameMode = 'campaign'; startLevel(firstUnfinished()); }
    else arcadeMgr.open(id, 'hub');
  };
  $('howto-back').onclick = () => {
    Snd.click();
    $('howto-video').pause();
    show(howToReturn);
  };

  $('hub-options').onclick = () => { Snd.init(); Snd.click(); openOptions('hub'); };
  if ($('hub-back')) $('hub-back').onclick = () => { Snd.click(); show('title'); };
  $('btn-start').onclick = () => { Snd.init(); Snd.click(); buildHub(); show('hub'); };
  $('btn-levels').onclick = () => { G.gameMode = 'campaign'; Snd.init(); Snd.click(); buildLevelGrid(); show('levels'); };
  $('btn-options').onclick = () => { Snd.init(); Snd.click(); openOptions('title'); };
  // Remove unused title mode listeners safely if not in DOM
  if ($('mode-gauntlet')) $('mode-gauntlet').onclick = () => { G.gameMode = 'gauntlet'; G.gauntletTime = 0; startLevel(0); };
  if ($('mode-daily')) $('mode-daily').onclick = () => {
    Snd.init(); Snd.click();
    const d = new Date();
    const seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    loadCustomLevel(makeProceduralLevel(seed, false), 'daily');
  };
  if ($('mode-sandbox')) $('mode-sandbox').onclick = () => {
    Snd.init(); Snd.click();
    G.sbTool = 'launch';
    document.querySelectorAll('#sandbox-bar .sb-tool[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === 'launch'));
    loadCustomLevel(makeProceduralLevel(Math.floor(Math.random() * 99999), true), 'sandbox');
  };
  document.querySelectorAll('#sandbox-bar .sb-tool[data-tool]').forEach(btn => {
    btn.onclick = () => {
      G.sbTool = btn.dataset.tool;
      document.querySelectorAll('#sandbox-bar .sb-tool[data-tool]').forEach(b => b.classList.toggle('on', b === btn));
      Snd.click();
    };
  });
  $('sb-newseed').onclick = () => {
    Snd.click();
    loadCustomLevel(makeProceduralLevel(Math.floor(Math.random() * 99999), G.gameMode === 'sandbox'), G.gameMode);
  };
  $('sb-exit').onclick = () => { G.gameMode = 'campaign'; Snd.click(); show('title'); };
  $('btn-rand-sector').onclick = () => {
    Snd.init(); Snd.click();
    loadCustomLevel(makeProceduralLevel(Math.floor(Math.random() * 99999), false), 'daily');
  };
  $('levels-back').onclick = () => { Snd.click(); show('title'); };
  $('unlockAll').onclick = () => { save.unlockAll = !save.unlockAll; persist(); buildLevelGrid(); };
  $('btn-pause').onclick = () => pause(true);
  $('btn-restart').onclick = () => {
    if (G.gameMode === 'daily' || G.gameMode === 'sandbox') loadCustomLevel(G.L, G.gameMode);
    else loadLevel(G.li);
    Snd.click();
  };
  $('btn-mute').onclick = toggleMute;
  $('pause-resume').onclick = () => pause(false);
  $('pause-options').onclick = () => { Snd.click(); openOptions('play'); };
  $('pause-restart').onclick = () => {
    if (G.gameMode === 'daily' || G.gameMode === 'sandbox') loadCustomLevel(G.L, G.gameMode);
    else loadLevel(G.li);
    show('play'); G.paused = false;
  };
  $('pause-levels').onclick = () => { G.paused = false; G.gameMode = 'campaign'; buildLevelGrid(); show('levels'); };
  $('pause-assist').onclick = () => {
    save.assist = save.assist === 'long' ? 'short' : save.assist === 'short' ? 'off' : 'long';
    persist();
    $('pause-assist').textContent = 'Trajectory: ' + ({ long: 'Long', short: 'Short', off: 'Off' })[save.assist];
  };
  $('opt-assist').onclick = () => {
    save.assist = save.assist === 'long' ? 'short' : save.assist === 'short' ? 'off' : 'long';
    persist(); syncOptionsUI(); Snd.click();
  };
  $('opt-slow').onclick = () => {
    save.aimSlow = save.aimSlow === 0.18 ? 0.35 : save.aimSlow === 0.35 ? 1 : 0.18;
    persist(); syncOptionsUI(); Snd.click();
  };
  $('opt-music').onclick = () => {
    save.music = save.music === 'on' ? 'soft' : save.music === 'soft' ? 'off' : 'on';
    persist(); Snd.syncPrefs(); syncOptionsUI(); Snd.click();
  };
  $('opt-sfx').onclick = () => {
    save.sfx = !save.sfx;
    persist(); Snd.syncPrefs(); syncOptionsUI(); Snd.click();
  };
  $('opt-shake').onclick = () => {
    save.shake = !save.shake;
    persist(); syncOptionsUI(); Snd.click();
  };
  $('opt-backup').onclick = () => {
    try {
      const blob = new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'escape-velocity-backup.json';
      a.click();
      URL.revokeObjectURL(a.href);
      toast('Save backup exported', 'good');
    } catch (e) { toast('Backup export failed', 'warn'); }
    Snd.click();
  };
  $('opt-logout').onclick = () => {
    save.pilot = '';
    persist();
    $('pilot-name').textContent = 'GUEST';
    if ($('pilot-input')) $('pilot-input').value = '';
    show('boot');
    toast('Signed out of pilot session', 'good');
    Snd.click();
  };
  $('opt-reset').onclick = () => {
    Snd.click();
    show('confirm');
  };
  $('confirm-cancel').onclick = () => {
    Snd.click();
    openOptions(optionsReturn);
  };
  $('confirm-yes').onclick = () => {
    try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem('ev_consent_v1'); } catch (e) {}
    save = { best: {}, assist: 'long', muted: false, unlockAll: false, pilot: '', music: 'on', sfx: true, shake: true, aimSlow: 0.18, arcadeBest: {}, arcadeOpts: { diff: 'pilot', livery: 'ember' } };
    $('pilot-name').textContent = 'GUEST';
    openOptions(optionsReturn);
    toast('All local data deleted', 'warn');
    Snd.click();
  };
  $('opt-close').onclick = () => {
    Snd.click();
    if (optionsReturn === 'play') pause(true);
    else if (optionsReturn === 'hub') { buildHub(); show('hub'); }
    else show('title');
  };
  $('win-next').onclick = () => startLevel(G.li + 1);
  $('win-retry').onclick = () => startLevel(G.li);
  $('win-levels').onclick = () => { buildLevelGrid(); show('levels'); };
  $('win-final').onclick = () => { buildLevelGrid(); show('levels'); };
  $('btn-mute').classList.toggle('off', save.muted);
  $('btn-mute').setAttribute('aria-pressed', String(save.muted));
  // Button hover audio & tactile feedback
  document.querySelectorAll('.btn, .ibtn').forEach((el) => {
    el.addEventListener('pointerenter', () => Snd.hover());
  });

  /* ------------------------------------------------------------------- update */
  function stepSim() {
    const L = G.L;
    G.T += C.dt;
    if (G.mode !== 'flying') return;
    const s = G.flight;
    const ev = EV.step(L, s, C.dt);
    G.T = s.t;

    if (s.tele) {
      const q = s.tele;
      emit(q.fx, q.fy, 26, { sp: 200, life: 0.7, size: 2.2, col: '140,190,255' });
      emit(q.tx, q.ty, 26, { sp: 200, life: 0.7, size: 2.2, col: '255,160,90' });
      ringFx(q.fx, q.fy, '140,190,255', 50, 0.5);
      ringFx(q.tx, q.ty, '255,160,90', 50, 0.5);
      Snd.portal();
      G.trail.length = 0;
    }

    if (s.newCore >= 0) {
      const c = L.cores[s.newCore];
      emit(c.x, c.y, 24, { sp: 160, life: 0.8, size: 2.2, col: '70,227,200' });
      ringFx(c.x, c.y, '70,227,200', 44, 0.5);
      Snd.core(G.got.filter(Boolean).length);
      updateHud();
    }

    if (G.trail.length === 0 || Math.round(s.ft / C.dt) % 3 === 0) {
      G.trail.push(s.x, s.y);
      if (G.trail.length > 260) G.trail.splice(0, 2);
    }

    if (ev === EV.LAND) {
      G.mode = 'landed';
      G.planet = s.hit;
      G.ang = EV.landAngle(L, s.hit, s);
      G.last = { planet: G.planet, ang: G.ang };
      G.flight = null;
      const p = EV.posAt(L.planets[s.hit], G.T, { x: 0, y: 0 });
      const R = L.planets[s.hit].r;
      emit(p.x + Math.cos(G.ang) * R, p.y + Math.sin(G.ang) * R, 16, {
        a: G.ang, spread: 2.2, sp: 80, life: 0.6, size: 2.2, col: '230,215,190', add: false
      });
      Snd.land();
      if (!reducedMotion) G.shake = 2.5;
    } else if (ev === EV.CRASH) {
      crashFx(s.x, s.y);
      G.mode = 'dead';
      G.deadT = 0;
      toast(
        s.hit === -2
          ? 'Mine!'
          : L.planets[s.hit].type === 'sun'
            ? 'Burned up'
            : L.planets[s.hit].type === 'hole'
              ? 'Swallowed'
              : 'Too fast to land',
        'bad'
      );
    } else if (ev === EV.LOST) {
      G.mode = 'dead';
      G.deadT = 0.2;
      G.flight.lostFlag = true;
      toast('Lost in space', 'bad');
      Snd.lost();
    } else if (ev === EV.WIN) {
      G.flight.x = L.goal.x;
      G.flight.y = L.goal.y;
      winSequence();
    }
  }

  function updateTitleProbes(dt) {
    const sub = 4;
    const h = dt / sub;
    for (let i = titleProbes.length - 1; i >= 0; i--) {
      const pr = titleProbes[i];
      pr.life += dt;
      let hit = false;
      for (let s = 0; s < sub; s++) {
        let ax = 0, ay = 0;
        for (const p of TITLE.planets) {
          const q = EV.posAt(p, G.T, { x: 0, y: 0 });
          const dx = q.x - pr.x, dy = q.y - pr.y;
          const d2 = dx * dx + dy * dy + C.soft2;
          if (d2 < (p.r + 6) * (p.r + 6)) { hit = true; break; }
          const k = p.m / (d2 * Math.sqrt(d2));
          ax += dx * k; ay += dy * k;
        }
        if (hit) break;
        pr.vx += ax * h; pr.vy += ay * h;
        pr.x += pr.vx * h; pr.y += pr.vy * h;
      }
      if (hit || pr.life > 16 || pr.x < -300 || pr.x > 1900 || pr.y < -300 || pr.y > 1200) {
        if (hit) emit(pr.x, pr.y, 18, { sp: 160, life: 0.7, size: 2, col: '255,150,90' });
        titleProbes.splice(i, 1);
        continue;
      }
      pr.trail.push(pr.x, pr.y);
      if (pr.trail.length > 140) pr.trail.splice(0, 2);
    }
  }

  function update(dt) {
    G.clock += dt;
    if (G.screen === 'boot' || G.screen === 'hub' || G.screen === 'title' || G.screen === 'levels') {
      G.T += dt;
      if (G.screen === 'title') updateTitleProbes(dt);
    }
    if (G.screen === 'play' || G.screen === 'win' || G.screen === 'pause') {
      if (!G.paused && G.screen !== 'win' && G.screen !== 'options') {
        if (G.gameMode === 'gauntlet' && (G.mode === 'flying' || G.mode === 'landed')) {
          G.gauntletTime += dt;
          $('hud-timer').textContent = G.gauntletTime.toFixed(1) + 's';
        }
        const scale = G.aim ? save.aimSlow : (G.slow ? 0.3 : (G.fast && G.mode === 'flying' ? 3 : 1));
        G.acc += dt * scale;
        let n = 0;
        while (G.acc >= C.dt && n < 120) {
          G.acc -= C.dt;
          n++;
          if (G.mode === 'flying') stepSim();
          else G.T += C.dt;
          if (G.mode !== 'flying' && G.mode !== 'landed') break;
        }
        if (G.mode === 'dead') {
          G.deadT += dt;
          if (G.deadT > 0.9) {
            respawn();
            updateHud();
          }
        }
        if (G.mode === 'won') {
          G.wonT += dt;
          if (G.wonT > 1.15) finishLevel();
        }
      } else if (G.screen === 'win') {
        G.T += dt * 0.5;
      }
    }

    if (G.screen === 'play' && G.mode === 'flying' && G.flight) {
      emit(G.flight.x, G.flight.y, 1, {
        a: Math.atan2(G.flight.vy, G.flight.vx) + Math.PI,
        spread: 0.6,
        sp: 40,
        life: 0.45,
        size: 1.8,
        col: '255,170,90'
      });
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.max) {
        particles.splice(i, 1);
        continue;
      }
      const k = Math.pow(p.drag, dt * 60);
      p.vx *= k;
      p.vy *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    G.shake = Math.max(0, G.shake - dt * 22);
  }

  /* ------------------------------------------------------------------- render */
  let comet = null;
  let cometAt = 4;

  function drawComet(dt) {
    if (reducedMotion) return;
    cometAt -= dt;
    if (!comet && cometAt < 0) {
      const a = Math.random() * 0.5 + 0.2;
      const sx = Math.random() * VW * 0.7;
      const sy = Math.random() * VH * 0.4;
      comet = { x: sx, y: sy, vx: Math.cos(a) * 900, vy: Math.sin(a) * 900, life: 0 };
      cometAt = 6 + Math.random() * 8;
    }
    if (!comet) return;
    comet.life += dt;
    comet.x += comet.vx * dt;
    comet.y += comet.vy * dt;
    const k = 1 - comet.life / 0.9;
    if (k <= 0) {
      comet = null;
      return;
    }
    const g = ctx.createLinearGradient(comet.x, comet.y, comet.x - comet.vx * 0.18, comet.y - comet.vy * 0.18);
    g.addColorStop(0, 'rgba(255,248,230,' + (0.9 * k).toFixed(2) + ')');
    g.addColorStop(1, 'rgba(255,248,230,0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(comet.x, comet.y);
    ctx.lineTo(comet.x - comet.vx * 0.18, comet.y - comet.vy * 0.18);
    ctx.stroke();
  }

  function drawBackground(dt) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.drawImage(bgCanvas, 0, 0, VW, VH);
    drawComet(dt);
    const px = reducedMotion ? 0 : G.mouse.x;
    const py = reducedMotion ? 0 : G.mouse.y;
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const drift = reducedMotion ? 0 : G.clock * 4 * s.z;
      const x = (((s.x * VW - px * 36 * s.z - drift) % VW) + VW) % VW;
      const y = (((s.y * VH - py * 26 * s.z) % VH) + VH) % VH;
      const tw = reducedMotion ? 1 : (0.6 + 0.4 * Math.sin(G.clock * s.sp + s.tw));
      const a = (0.35 + 0.65 * s.z) * tw;
      const col = i % 11 === 0 ? '133,212,234' : i % 17 === 0 ? '255,195,140' : '241,234,219';
      ctx.fillStyle = 'rgba(' + col + ',' + a.toFixed(3) + ')';
      ctx.fillRect(x, y, s.s, s.s);
      if (s.z > 0.85 && s.s > 1.35) {
        ctx.fillStyle = 'rgba(' + col + ',' + (a * 0.25).toFixed(3) + ')';
        ctx.fillRect(x - 1.5, y + s.s * 0.3, s.s + 3, s.s * 0.4);
      }
    }
  }

  function drawRing(p, x, y, back) {
    const r = p.r;
    const pal = PAL[p.pal] || PAL.dust;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.32);
    const bands = [[1.55, 0.52, 0.34], [1.72, 0.32, 0.5], [1.9, 0.2, 0.3], [2.05, 0.12, 0.22]];
    for (const b of bands) {
      ctx.strokeStyle = 'rgba(' + pal.atmo + ',' + b[1].toFixed(2) + ')';
      ctx.lineWidth = r * b[2] * 0.34;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * b[0], r * b[0] * 0.3, 0, back ? Math.PI : 0, back ? TAU : Math.PI);
      ctx.stroke();
    }
    // Orbiting 3D ring ice/dust glints
    if (!reducedMotion) {
      for (let i = 0; i < 12; i++) {
        const a = (G.clock * (0.28 + (i % 3) * 0.08) + i * 0.52) % TAU;
        const isBack = a > Math.PI;
        if (isBack !== back) continue;
        const rad = r * (1.52 + (i % 4) * 0.15);
        ctx.fillStyle = 'rgba(241,234,219,' + (0.35 + 0.35 * Math.sin(G.clock * 3 + i)).toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * rad, Math.sin(a) * rad * 0.3, 1.3, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawSphere(p, x, y, rot) {
    const r = p.r;
    const tex = p._tex;
    const Tw = tex.width;
    const Th = tex.height;
    const pal = PAL[p.pal] || PAL.dust;

    // Soft atmosphere halo
    let gr = ctx.createRadialGradient(x, y, r * 0.92, x, y, r * 1.5);
    gr.addColorStop(0, 'rgba(' + pal.atmo + ',0.42)');
    gr.addColorStop(1, 'rgba(' + pal.atmo + ',0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.5, 0, TAU);
    ctx.fill();

    if (p.ring) drawRing(p, x, y, true);

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.clip();

    // Orthographic strip mapping via asin so the equirectangular texture wraps in 3D
    const step = Math.max(1.5, r / 42);
    for (let dx = -r; dx < r; dx += step) {
      const x0 = clamp(dx / r, -1, 1);
      const x1 = clamp((dx + step) / r, -1, 1);
      const a0 = Math.asin(x0);
      const a1 = Math.asin(x1);
      const sx = (((a0 + rot) * r) % Tw + Tw) % Tw;
      const sw = Math.max(0.5, (a1 - a0) * r);
      const w = Math.min(sw, Tw - sx);
      ctx.drawImage(tex, sx, 0, Math.max(0.5, w), Th, x + dx, y - r, step + 0.6, 2 * r);
      if (sw > w + 0.2) {
        const frac = w / sw;
        ctx.drawImage(tex, 0, 0, Math.max(0.5, sw - w), Th, x + dx + step * frac, y - r, step * (1 - frac) + 0.6, 2 * r);
      }
    }

    // Specular highlight & upper-left key light / lower-right terminator
    const lx = x - r * 0.46;
    const ly = y - r * 0.5;
    gr = ctx.createRadialGradient(lx, ly, 0, lx, ly, r * 1.95);
    gr.addColorStop(0, 'rgba(255,248,232,0.36)');
    gr.addColorStop(0.28, 'rgba(255,244,222,0.06)');
    gr.addColorStop(0.62, 'rgba(4,6,18,0.40)');
    gr.addColorStop(1, 'rgba(2,3,12,0.94)');
    ctx.fillStyle = gr;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);

    // Limb darkening
    gr = ctx.createRadialGradient(x, y, r * 0.55, x, y, r);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(0,0,10,0.45)');
    ctx.fillStyle = gr;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    ctx.restore();

    // Rim light
    const rl = ctx.createLinearGradient(x - r, y - r, x + r * 0.6, y + r * 0.6);
    rl.addColorStop(0, 'rgba(255,246,228,0.7)');
    rl.addColorStop(0.5, 'rgba(255,246,228,0.05)');
    rl.addColorStop(1, 'rgba(255,246,228,0)');
    ctx.strokeStyle = rl;
    ctx.lineWidth = Math.max(1.2, r * 0.03);
    ctx.beginPath();
    ctx.arc(x, y, r - 0.5, 0, TAU);
    ctx.stroke();

    if (p.ring) drawRing(p, x, y, false);
  }

  function drawPortal(pt, t) {
    [[pt.a, pt.b, 0], [pt.b, pt.a, 1]].forEach(function (pr) {
      const c = pr[0];
      const R = pt.r;
      const col = pr[2] ? '255,140,60' : '120,180,255';
      const g = ctx.createRadialGradient(c.x, c.y, R * 0.3, c.x, c.y, R * 2.6);
      g.addColorStop(0, 'rgba(' + col + ',0.35)');
      g.addColorStop(1, 'rgba(' + col + ',0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(c.x, c.y, R * 2.6, 0, TAU);
      ctx.fill();

      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.7 + i / 3) % 1;
        ctx.strokeStyle = 'rgba(' + col + ',' + (0.8 * (1 - k)).toFixed(2) + ')';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, R * (1.25 - k * 0.95), R * (1.25 - k * 0.95) * 0.82, t * (pr[2] ? -1 : 1), 0, TAU);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#04050a';
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.42, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(' + col + ',0.95)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TAU);
      ctx.stroke();
      ctx.restore();
    });

    ctx.strokeStyle = 'rgba(241,234,219,0.08)';
    ctx.setLineDash([2, 10]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pt.a.x, pt.a.y);
    ctx.lineTo(pt.b.x, pt.b.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawSun(p, x, y, t) {
    const r = p.r;
    let g = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 3.2);
    g.addColorStop(0, 'rgba(255,150,50,0.38)');
    g.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 3.2, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.translate(x, y);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + t * 0.08;
      const len = r * (1.25 + 0.35 * Math.sin(t * 1.3 + i * 1.7));
      const gg = ctx.createLinearGradient(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, Math.cos(a) * len, Math.sin(a) * len);
      gg.addColorStop(0, 'rgba(255,170,60,0.55)');
      gg.addColorStop(1, 'rgba(255,100,30,0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a - 0.09) * r * 0.9, Math.sin(a - 0.09) * r * 0.9);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx.lineTo(Math.cos(a + 0.09) * r * 0.9, Math.sin(a + 0.09) * r * 0.9);
      ctx.fill();
    }
    ctx.restore();

    g = ctx.createRadialGradient(x - r * 0.2, y - r * 0.25, r * 0.1, x, y, r);
    g.addColorStop(0, '#fff7d8');
    g.addColorStop(0.4, '#ffc24a');
    g.addColorStop(0.85, '#ff6a24');
    g.addColorStop(1, '#d93a14');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.clip();
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = '#b52b0f';
    for (let i = 0; i < 6; i++) {
      const a = i * 1.7 + t * 0.12;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r * 0.5, y + Math.sin(a * 1.3) * r * 0.5, r * (0.14 + 0.05 * Math.sin(t + i)), 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(255,120,60,' + (0.25 + 0.15 * Math.sin(t * 3)) + ')';
    ctx.setLineDash([6, 8]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, r + 14, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawHole(p, x, y, t) {
    const r = p.r;
    const g = ctx.createRadialGradient(x, y, r, x, y, r * 4.2);
    g.addColorStop(0, 'rgba(255,150,70,0.30)');
    g.addColorStop(1, 'rgba(255,100,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 4.2, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.28);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) {
      const k = 1.6 + i * 0.26;
      ctx.strokeStyle = 'rgba(255,' + (150 + i * 12) + ',' + (70 + i * 18) + ',' + (0.55 - i * 0.06) + ')';
      ctx.lineWidth = 2.8 - i * 0.22;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * k, r * k * 0.3, 0, Math.PI, TAU);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,214,160,0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, r + 1, 0, TAU);
    ctx.stroke();

    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) {
      const k = 1.6 + i * 0.26;
      ctx.strokeStyle = 'rgba(255,' + (160 + i * 12) + ',' + (80 + i * 18) + ',' + (0.7 - i * 0.07) + ')';
      ctx.lineWidth = 3 - i * 0.25;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * k, r * k * 0.3, 0, 0, Math.PI);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,200,140,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.1, r * 1.55, r * 1.35, 0, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();

    // Orbiting hot spots in 3D accretion disc
    for (let i = 0; i < 6; i++) {
      const a = t * (1.8 + i * 0.35) + i * 1.1;
      const rad = r * (1.65 + (i % 3) * 0.35);
      ctx.fillStyle = 'rgba(255,240,200,' + (0.55 + 0.35 * Math.sin(a)).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rad, Math.sin(a) * rad * 0.3, 1.6 + (i % 2) * 0.8, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawRepel(p, x, y, t) {
    const r = p.r;
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.55 + i / 3) % 1;
      ctx.strokeStyle = 'rgba(70,227,200,' + (0.5 * (1 - k)).toFixed(3) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r + k * r * 2.4, 0, TAU);
      ctx.stroke();
    }
    let g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, '#59626f');
    g.addColorStop(0.6, '#2a303b');
    g.addColorStop(1, '#10131a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(t * 0.6);
    ctx.strokeStyle = 'rgba(70,227,200,0.95)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.66, (i * TAU) / 4 + 0.15, (i * TAU) / 4 + 1.05);
      ctx.stroke();
    }
    ctx.restore();

    g = ctx.createRadialGradient(x, y, 0, x, y, r * 0.35);
    g.addColorStop(0, 'rgba(70,227,200,0.9)');
    g.addColorStop(1, 'rgba(70,227,200,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.35, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,246,228,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, r - 0.5, Math.PI * 1.05, Math.PI * 1.75);
    ctx.stroke();
  }

  function drawGoal(goal, t) {
    const x = goal.x;
    const y = goal.y;
    const R = goal.r;
    let g = ctx.createRadialGradient(x, y, R * 0.2, x, y, R * 3.2);
    g.addColorStop(0, 'rgba(70,227,200,0.30)');
    g.addColorStop(1, 'rgba(70,227,200,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, R * 3.2, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.translate(x, y);
    ctx.globalCompositeOperation = 'lighter';
    for (let arm = 0; arm < 5; arm++) {
      ctx.strokeStyle = 'rgba(' + (arm % 2 ? '240,184,75' : '70,227,200') + ',0.8)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let s = 0; s <= 1.001; s += 0.04) {
        const rad = R * (0.12 + s * 1.05);
        const a = (arm * TAU) / 5 + t * 1.6 + s * 4.6;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    g = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.5);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.4, 'rgba(160,255,240,0.6)');
    g.addColorStop(1, 'rgba(70,227,200,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.5, 0, TAU);
    ctx.fill();

    ctx.rotate(-t * 0.5);
    ctx.strokeStyle = 'rgba(241,234,219,0.8)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, R * 1.3, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    // 3D perspective depth ring pulsing inward
    const pRing = (t * 0.65) % 1;
    ctx.strokeStyle = 'rgba(70,227,200,' + (0.55 * (1 - pRing)).toFixed(2) + ')';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, R * (1.45 - pRing * 1.1), R * (1.45 - pRing * 1.1) * 0.45, t * 0.4, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  function drawCore(c, t, got, i) {
    const bob = Math.sin(t * 2 + i) * 3;
    ctx.save();
    ctx.translate(c.x, c.y + bob);
    if (got) {
      ctx.strokeStyle = 'rgba(70,227,200,0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, TAU);
      ctx.stroke();
      ctx.restore();
      return;
    }
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 26);
    g.addColorStop(0, 'rgba(70,227,200,0.55)');
    g.addColorStop(1, 'rgba(70,227,200,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, TAU);
    ctx.fill();

    ctx.rotate(t * 1.2);
    ctx.fillStyle = '#46e3c8';
    ctx.strokeStyle = '#eafffb';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(8, 0);
    ctx.lineTo(0, 11);
    ctx.lineTo(-8, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawMine(mn, t, i) {
    const p = EV.minePos(mn, t, { x: 0, y: 0 });
    const s = mn.r * 2.9;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(t * 0.6 + i);
    ctx.drawImage(mineSprite, -s / 2, -s / 2, s, s);
    ctx.restore();

    const a = 0.45 + 0.55 * Math.max(0, Math.sin(t * 3 + i * 0.9));
    ctx.fillStyle = 'rgba(255,70,50,' + a.toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,70,50,' + (a * 0.25).toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 10, 0, TAU);
    ctx.fill();
  }

  function drawProbe(x, y, rot, flame) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    if (flame) {
      const g = ctx.createLinearGradient(-8, 0, -26 - Math.random() * 6, 0);
      g.addColorStop(0, 'rgba(255,200,110,0.9)');
      g.addColorStop(1, 'rgba(255,80,30,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-6, -3.5);
      ctx.lineTo(-28, 0);
      ctx.lineTo(-6, 3.5);
      ctx.fill();
    }
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 20);
    g.addColorStop(0, 'rgba(241,234,219,0.28)');
    g.addColorStop(1, 'rgba(241,234,219,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, TAU);
    ctx.fill();

    ctx.fillStyle = '#f1eadb';
    ctx.beginPath();
    ctx.ellipse(0, 0, 9, 6.6, 0, 0, TAU);
    ctx.fill();

    ctx.fillStyle = '#ff5b2e';
    ctx.beginPath();
    ctx.ellipse(-3.5, 0, 2.6, 6.2, 0, 0, TAU);
    ctx.fill();

    ctx.fillStyle = '#10131a';
    ctx.beginPath();
    ctx.ellipse(3.4, -0.2, 3.1, 2.8, 0, 0, TAU);
    ctx.fill();

    ctx.fillStyle = 'rgba(70,227,200,0.9)';
    ctx.beginPath();
    ctx.ellipse(3.8, -0.8, 1.4, 1, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawWorld(L, time, play) {
    ctx.save();
    ctx.translate(view.ox, view.oy);
    ctx.scale(view.s, view.s);
    const sh = G.shake;
    if (sh > 0 && !reducedMotion) ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);

    // Orbit paths
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 9]);
    ctx.strokeStyle = 'rgba(241,234,219,0.14)';
    for (const p of L.planets) {
      if (p.orbit) {
        ctx.beginPath();
        ctx.ellipse(p.orbit.cx, p.orbit.cy, p.orbit.rx, p.orbit.ry || p.orbit.rx, 0, 0, TAU);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);

    if (L.goal && L.goal.x > -100) drawGoal(L.goal, time);

    for (let i = 0; i < L.planets.length; i++) {
      const p = L.planets[i];
      const q = EV.posAt(p, time, { x: 0, y: 0 });
      if (p.type === 'rock') drawSphere(p, q.x, q.y, time * p._spin);
      else if (p.type === 'sun') drawSun(p, q.x, q.y, time);
      else if (p.type === 'hole') drawHole(p, q.x, q.y, time);
      else if (p.type === 'repel') drawRepel(p, q.x, q.y, time);
    }

    (L.portals || []).forEach(pt => drawPortal(pt, G.clock));
    (L.mines || []).forEach((mn, i) => drawMine(mn, time, i));
    (L.cores || []).forEach((c, i) => drawCore(c, G.clock, play && G.got[i], i));
  }

  function drawTrail() {
    const tr = G.trail;
    if (tr.length < 4) return;
    ctx.lineCap = 'round';
    for (let i = 2; i < tr.length; i += 2) {
      const a = i / tr.length;
      ctx.strokeStyle = 'rgba(255,184,110,' + (a * 0.55).toFixed(3) + ')';
      ctx.lineWidth = 1 + a * 3;
      ctx.beginPath();
      ctx.moveTo(tr[i - 2], tr[i - 1]);
      ctx.lineTo(tr[i], tr[i + 1]);
      ctx.stroke();
    }
  }

  function drawAim() {
    const a = G.aim;
    if (!a || G.mode !== 'landed') return;
    const L = G.L;
    const ap = aimPower(a);
    const ok = EV.canLaunch(G.ang, ap.dir) && ap.len >= 14;
    const p = EV.posAt(L.planets[G.planet], G.T, { x: 0, y: 0 });
    const R = L.planets[G.planet].r + C.probeR;
    const px = p.x + Math.cos(G.ang) * R;
    const py = p.y + Math.sin(G.ang) * R;

    // Power gauge ring around the probe
    ctx.save();
    ctx.translate(px, py);
    ctx.strokeStyle = ok ? 'rgba(241,234,219,0.25)' : 'rgba(255,91,46,0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = ok ? '#ff5b2e' : '#8a4a3c';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 26, ap.dir - Math.PI * ap.power, ap.dir + Math.PI * ap.power);
    ctx.stroke();
    ctx.restore();

    // Rubber band from probe to pull point
    const wx = toWorld(a.cx, a.cy);
    ctx.strokeStyle = 'rgba(241,234,219,0.35)';
    ctx.setLineDash([2, 6]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(wx.x, wx.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(241,234,219,0.7)';
    ctx.beginPath();
    ctx.arc(wx.x, wx.y, 4, 0, TAU);
    ctx.fill();
    if (ap.len >= 14) {
      ctx.font = '700 11px "Space Mono", monospace';
      ctx.fillStyle = ok ? 'rgba(241,234,219,0.88)' : 'rgba(255,91,46,0.9)';
      ctx.fillText(Math.round(Math.max(0.12, ap.power) * 100) + '%', wx.x + 10, wx.y - 8);
    }

    if (!ok || save.assist === 'off') return;
    const steps = save.assist === 'short' ? 150 : 400;
    const pr = EV.predict(L, G.planet, G.ang, Math.max(0.12, ap.power), ap.dir, G.T, steps, 5);
    const pts = pr.pts;
    const n = pts.length / 2;
    for (let i = 1; i < n; i++) {
      const f = 1 - i / n;
      ctx.fillStyle = 'rgba(241,234,219,' + (0.15 + f * 0.75).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(pts[i * 2], pts[i * 2 + 1], 1.2 + f * 2.2, 0, TAU);
      ctx.fill();
    }
    const ex = pts[pts.length - 2];
    const ey = pts[pts.length - 1];
    if (pr.end === EV.WIN) {
      ctx.strokeStyle = '#46e3c8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ex, ey, 10, 0, TAU);
      ctx.stroke();
    } else if (pr.end === EV.CRASH) {
      ctx.strokeStyle = '#ff5b2e';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ex - 7, ey - 7);
      ctx.lineTo(ex + 7, ey + 7);
      ctx.moveTo(ex + 7, ey - 7);
      ctx.lineTo(ex - 7, ey + 7);
      ctx.stroke();
    } else if (pr.end === EV.LAND) {
      ctx.strokeStyle = '#f0b84b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ex, ey, 8, 0, TAU);
      ctx.stroke();
    }
  }

  function drawParticles() {
    for (const p of particles) {
      const k = 1 - p.life / p.max;
      if (p.ring) {
        ctx.strokeStyle = 'rgba(' + p.col + ',' + (k * 0.8).toFixed(3) + ')';
        ctx.lineWidth = 2 + k * 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, ease(p.life / p.max) * p.ring, 0, TAU);
        ctx.stroke();
        continue;
      }
      ctx.globalCompositeOperation = p.add ? 'lighter' : 'source-over';
      ctx.fillStyle = 'rgba(' + p.col + ',' + (k * 0.9).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + k * 0.8), 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawProbeState() {
    const L = G.L;
    if (G.mode === 'landed') {
      const p = EV.posAt(L.planets[G.planet], G.T, { x: 0, y: 0 });
      const R = L.planets[G.planet].r + C.probeR - 1;
      let rot = G.ang;
      if (G.aim) rot = aimPower(G.aim).dir;
      drawProbe(p.x + Math.cos(G.ang) * R, p.y + Math.sin(G.ang) * R, rot, false);
    } else if (G.mode === 'flying' && G.flight) {
      const s = G.flight;
      drawProbe(s.x, s.y, Math.atan2(s.vy, s.vx), G.flight.ft < 0.45);
    } else if (G.mode === 'won') {
      const k = ease(G.wonT / 1.1);
      const g = L.goal;
      const sc = 1 - k * 0.95;
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(k * 9);
      ctx.scale(sc, sc);
      drawProbe(0, 0, 0, false);
      ctx.restore();
    }
  }

  function render(dt) {
    drawBackground(dt);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (G.screen === 'hub' && !reducedMotion) {
      for (let i = 0; i < hubCanvases.length; i++) drawHubThumb(hubCanvases[i].cvs, hubCanvases[i].id, G.clock);
    }
    if (G.screen === 'boot' || G.screen === 'hub' || G.screen === 'title' || G.screen === 'levels') {
      const L = TITLE;
      drawWorld(L, G.T, false);
      const big = L.planets[0];
      const q = EV.posAt(big, G.T, { x: 0, y: 0 });
      const a = G.T * 0.5;
      drawProbe(q.x + Math.cos(a) * (big.r + 70), q.y + Math.sin(a) * (big.r + 70) * 0.55, a + Math.PI / 2, false);
      if (G.screen === 'title') {
        for (const pr of titleProbes) {
          for (let i = 2; i < pr.trail.length; i += 2) {
            const al = i / pr.trail.length;
            ctx.strokeStyle = 'rgba(70,227,200,' + (al * 0.55).toFixed(3) + ')';
            ctx.lineWidth = 1 + al * 2.2;
            ctx.beginPath();
            ctx.moveTo(pr.trail[i - 2], pr.trail[i - 1]);
            ctx.lineTo(pr.trail[i], pr.trail[i + 1]);
            ctx.stroke();
          }
          drawProbe(pr.x, pr.y, Math.atan2(pr.vy, pr.vx), pr.life < 0.45);
        }
        if (titleAim) {
          const dx = titleAim.sx - titleAim.cx, dy = titleAim.sy - titleAim.cy;
          const len = Math.hypot(dx, dy);
          ctx.strokeStyle = 'rgba(241,234,219,0.4)';
          ctx.setLineDash([3, 6]);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(titleAim.sx, titleAim.sy);
          ctx.lineTo(titleAim.cx, titleAim.cy);
          ctx.stroke();
          ctx.setLineDash([]);
          if (len > 10) {
            const sp = clamp((len - 10) / 160, 0.15, 1) * C.maxSpeed;
            const dir = Math.atan2(dy, dx);
            let px = titleAim.sx, py = titleAim.sy, vx = Math.cos(dir) * sp, vy = Math.sin(dir) * sp;
            for (let step = 0; step < 180; step++) {
              let ax = 0, ay = 0;
              for (const p of TITLE.planets) {
                const pq = EV.posAt(p, G.T + step * C.dt, { x: 0, y: 0 });
                const ddx = pq.x - px, ddy = pq.y - py;
                const d2 = ddx * ddx + ddy * ddy + C.soft2;
                const k = p.m / (d2 * Math.sqrt(d2));
                ax += ddx * k; ay += ddy * k;
              }
              vx += ax * C.dt; vy += ay * C.dt;
              px += vx * C.dt; py += vy * C.dt;
              if (step % 5 === 0) {
                const f = 1 - step / 180;
                ctx.fillStyle = 'rgba(241,234,219,' + (0.15 + f * 0.7).toFixed(3) + ')';
                ctx.beginPath();
                ctx.arc(px, py, 1.2 + f * 2, 0, TAU);
                ctx.fill();
              }
            }
          }
        }
        drawParticles();
      }
      ctx.restore();
    } else if (G.L) {
      drawWorld(G.L, G.T, true);
      drawTrail();
      drawAim();
      drawProbeState();
      drawParticles();
      ctx.restore();
    }

    // Vignette
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const vg = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.45, VW / 2, VH / 2, Math.max(VW, VH) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, VW, VH);

    // Teal-white warp flash on win
    if (G.screen === 'play' && G.mode === 'won') {
      const k = clamp(G.wonT / 1.1, 0, 1);
      const gw = toScreen(G.L.goal);
      const R = Math.max(VW, VH) * k * k * 1.2;
      const fg = ctx.createRadialGradient(gw.x, gw.y, 0, gw.x, gw.y, Math.max(1, R));
      fg.addColorStop(0, 'rgba(210,255,248,' + (0.9 * k).toFixed(3) + ')');
      fg.addColorStop(1, 'rgba(70,227,200,0)');
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, VW, VH);
    }
  }

  /* ------------------------------------------------------------------- main */
  let last = performance.now();
  function drawCursorReticle() {
    if (reducedMotion || !G.cursor.x && !G.cursor.y) return;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const x = G.cursor.x;
    const y = G.cursor.y;
    const active = !!(G.aim || titleAim);
    const r = active ? 14 : 9;
    ctx.strokeStyle = active ? 'rgba(70,227,200,0.7)' : 'rgba(241,234,219,0.32)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = active ? '#46e3c8' : 'rgba(241,234,219,0.65)';
    ctx.beginPath();
    ctx.arc(x, y, 1.8, 0, TAU);
    ctx.fill();
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render(dt);
    drawCursorReticle();
    const slowNow = G.screen === 'play' && (!!G.aim || G.slow);
    document.body.classList.toggle('slowmo', slowNow);
    Snd.setSlow(slowNow);
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  buildMineSprite();
  resize();

  // Boot sequence & pilot callsign login
  function runBootSequence() {
    const fill = $('boot-fill');
    const status = $('boot-status');
    const form = $('boot-form');
    const input = $('pilot-input');
    const pilotLabel = $('pilot-name');
    const togglePin = $('toggle-pin');

    try {
      const sp = new URLSearchParams(location.search);
      const utm = sp.get('utm_source');
      if (utm) sessionStorage.setItem('ev_utm', JSON.stringify({ source: utm, medium: sp.get('utm_medium') || '', campaign: sp.get('utm_campaign') || '' }));
      const stats = JSON.parse(sessionStorage.getItem('ev_analytics') || '{}');
      stats.gameViews = (stats.gameViews || 0) + 1;
      sessionStorage.setItem('ev_analytics', JSON.stringify(stats));
      window.addEventListener('error', (ev) => {
        const errs = JSON.parse(sessionStorage.getItem('ev_errors') || '[]');
        errs.push({ msg: ev.message, at: Date.now() });
        sessionStorage.setItem('ev_errors', JSON.stringify(errs.slice(-10)));
      });
      window.addEventListener('unhandledrejection', (ev) => {
        const errs = JSON.parse(sessionStorage.getItem('ev_errors') || '[]');
        errs.push({ msg: String(ev.reason), at: Date.now() });
        sessionStorage.setItem('ev_errors', JSON.stringify(errs.slice(-10)));
      });
    } catch (e) {}

    if (togglePin) {
      togglePin.onclick = () => {
        const masked = input.type === 'password';
        input.type = masked ? 'text' : 'password';
        togglePin.textContent = masked ? 'Hide' : 'Show';
      };
    }

    if (save.pilot) {
      input.value = save.pilot;
      if ($('boot-consent')) $('boot-consent').checked = true;
    }
    pilotLabel.textContent = save.pilot || 'GUEST';

    const completeLogin = (name) => {
      Snd.init();
      Snd.click();
      const clean = (name || '').trim().toUpperCase().slice(0, 16);
      save.pilot = clean;
      persist();
      pilotLabel.textContent = clean || 'GUEST';
      show('title');
    };

    form.onsubmit = (e) => {
      e.preventDefault();
      if ($('boot-consent') && !$('boot-consent').checked) {
        toast('Confirm 13+ consent or use Guest', 'warn');
        return;
      }
      completeLogin(input.value || 'ORBIT-01');
    };
    $('boot-guest').onclick = () => completeLogin('');

    // Equal-weight cookie / localStorage consent banner
    const banner = $('consent-banner');
    let hasConsent = false;
    try { hasConsent = !!localStorage.getItem('ev_consent_v1'); } catch (e) {}
    if (banner && !hasConsent) banner.classList.add('on');
    const setConsent = (val) => {
      try { localStorage.setItem('ev_consent_v1', val); } catch (e) {}
      if (banner) banner.classList.remove('on');
      Snd.click();
    };
    if ($('consent-accept')) $('consent-accept').onclick = () => setConsent('accepted');
    if ($('consent-essential')) $('consent-essential').onclick = () => setConsent('essential');
    const openSwitchPilot = () => {
      Snd.init();
      Snd.click();
      show('boot');
      fill.style.width = '100%';
      status.textContent = 'Pilot link ready';
      form.classList.add('ready');
      setTimeout(() => input.focus(), 60);
    };
    $('btn-switch-pilot').onclick = openSwitchPilot;
    if ($('btn-account')) $('btn-account').onclick = openSwitchPilot;
    if ($('btn-exit')) $('btn-exit').onclick = () => {
      Snd.click();
      toast('Session closed', 'warn');
      openSwitchPilot();
    };
    $('hub-switch').onclick = openSwitchPilot;

    show('boot');
    const delay = reducedMotion ? 50 : 850;
    requestAnimationFrame(() => {
      fill.style.width = '100%';
    });
    setTimeout(() => {
      status.textContent = save.pilot ? `Welcome back, ${save.pilot}` : 'Telemetry online';
      form.classList.add('ready');
      input.focus();
    }, delay);
  }

  runBootSequence();

  window.__EV = { G, loadLevel, startLevel, launchProbe, LEVELS, save, show, EV };
  requestAnimationFrame(frame);
})();
