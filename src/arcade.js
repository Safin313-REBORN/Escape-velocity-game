/* Escape Velocity — Space Arcade & 3D Games (10 famous genres):
   1. shooter   (Starfighter 3D — Spaceship Shooter)
   2. tunnel3d  (Warp Tunnel 3D — 3D First-Person Endless Runner)
   3. racer3d   (Nebula Racer 3D — 3D Gate Racing)
   4. boss      (Boss Duel — Action Boss Battle)
   5. asteroids (Asteroid Breaker — Classic 360° Arcade)
   6. defense   (Orbital Defense — Planetary Tower Defense)
   7. lander    (Solar Lander — Flight / Landing Simulation)
   8. rts       (Sector Command — Real-Time Strategy Fleet Capture)
   9. breakout  (Quantum Breakout — Brick Breaker Arcade)
  10. match     (Star Match — Casual Sequence / Memory Puzzle) */
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function mountArcade(deps) {
    const { $, save, persist, show, toast } = deps;
    const cv = $('arcade-canvas');
    const ctx = cv.getContext('2d');
    const hudScore = $('arc-score');
    const hudMeta = $('arc-meta');
    const hudBest = $('arc-best');
    const titleEl = $('arc-title');

    let active = false;
    let mode = 'shooter';
    let returnScreen = 'hub';
    let raf = 0;
    let last = 0;
    let clock = 0;
    let keys = {};
    let ptr = { x: 640, y: 360, down: false };
    let state = null;

    save.arcadeBest = save.arcadeBest || {};
    save.arcadeOpts = save.arcadeOpts || { diff: 'pilot', livery: 'ember' };

    const DIFF = {
      cadet: { label: 'Cadet', spd: 0.78, mult: 1.0, hpBonus: 1 },
      pilot: { label: 'Pilot', spd: 1.0, mult: 1.0, hpBonus: 0 },
      ace: { label: 'Ace', spd: 1.32, mult: 1.5, hpBonus: 0 }
    };
    const LIVERY = {
      ember: { label: 'Ember', accent: '#ff5b2e', bolt: '#46e3c8' },
      teal: { label: 'Teal', accent: '#46e3c8', bolt: '#f0b84b' },
      gold: { label: 'Gold', accent: '#f0b84b', bolt: '#ff5b2e' }
    };

    const NAMES = {
      shooter: 'Starfighter 3D',
      tunnel3d: 'Warp Tunnel 3D',
      racer3d: 'Nebula Racer 3D',
      boss: 'Boss Duel',
      asteroids: 'Asteroid Breaker',
      defense: 'Orbital Defense',
      lander: 'Solar Lander',
      rts: 'Sector Command (RTS)',
      breakout: 'Quantum Breakout',
      match: 'Star Match'
    };

    function resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.floor(window.innerWidth * dpr);
      cv.height = Math.floor(window.innerHeight * dpr);
      cv.style.width = window.innerWidth + 'px';
      cv.style.height = window.innerHeight + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function recordBest(sc) {
      const val = Math.floor(sc);
      if (val > (save.arcadeBest[mode] || 0)) {
        save.arcadeBest[mode] = val;
        persist();
      }
      hudBest.textContent = save.arcadeBest[mode] || 0;
    }

    function syncArcOptsUI() {
      const d = DIFF[save.arcadeOpts.diff] || DIFF.pilot;
      const l = LIVERY[save.arcadeOpts.livery] || LIVERY.ember;
      if ($('arc-diff')) $('arc-diff').textContent = 'Diff: ' + d.label;
      if ($('arc-livery')) $('arc-livery').textContent = 'Plane: ' + l.label;
    }

    // 3D perspective projection helper
    function proj3D(x, y, z, W, H, fov) {
      const scale = fov / Math.max(20, z + fov);
      return { x: W * 0.5 + x * scale, y: H * 0.52 + y * scale, s: scale };
    }

    function initMode(m) {
      mode = m;
      ptr.moved = false;
      const d = DIFF[save.arcadeOpts.diff] || DIFF.pilot;
      const W = window.innerWidth, H = window.innerHeight;
      titleEl.textContent = NAMES[m] || m;
      hudBest.textContent = save.arcadeBest[m] || 0;

      document.querySelectorAll('#arc-tabs .sec-tab[data-arc]').forEach(b => {
        b.classList.toggle('on', b.dataset.arc === m);
      });

      const stars = Array.from({ length: 140 }, () => ({
        x: (Math.random() - 0.5) * W * 2,
        y: (Math.random() - 0.5) * H * 2,
        z: 50 + Math.random() * 900,
        sx: Math.random() * W,
        sy: Math.random() * H,
        sz: 0.3 + Math.random() * 1.2
      }));

      if (m === 'shooter') {
        state = {
          score: 0, hp: 3 + d.hpBonus, wave: 1, cool: 0, powerT: 0, over: false,
          px: W * 0.5, py: H * 0.82, bank: 0,
          bullets: [], enemies: [], eBullets: [], pickups: [], parts: [], spawnT: 0.4, stars
        };
      } else if (m === 'tunnel3d') {
        state = {
          score: 0, hp: 3 + d.hpBonus, speed: 460 * d.spd, over: false,
          px: 0, py: 0, vx: 0, vy: 0,
          obs: [], spawnT: 0.3, stars
        };
      } else if (m === 'racer3d') {
        state = {
          score: 0, combo: 1, time: 45, speed: 520 * d.spd, over: false,
          px: 0, py: 0, gates: [], spawnT: 0.2, stars
        };
      } else if (m === 'boss') {
        state = {
          score: 0, hp: 4 + d.hpBonus, cool: 0, over: false,
          px: W * 0.5, py: H * 0.82, bank: 0,
          boss: { x: W * 0.5, y: 155, vx: 130 * d.spd, hp: 40, maxHp: 40, shootT: 0.8, ang: 0 },
          bullets: [], eBullets: [], parts: [], stars
        };
      } else if (m === 'asteroids') {
        const rocks = [];
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU;
          rocks.push({
            x: W * 0.5 + Math.cos(a) * Math.min(W, H) * 0.36,
            y: H * 0.5 + Math.sin(a) * Math.min(W, H) * 0.36,
            vx: (Math.random() - 0.5) * 110 * d.spd, vy: (Math.random() - 0.5) * 110 * d.spd,
            r: 42, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 1.4
          });
        }
        state = {
          score: 0, hp: 3 + d.hpBonus, cool: 0, inv: 1.5, over: false,
          px: W * 0.5, py: H * 0.5, vx: 0, vy: 0, ang: -Math.PI / 2, thrust: 0,
          bullets: [], rocks, parts: [], stars
        };
      } else if (m === 'defense') {
        state = {
          score: 0, hp: 5 + d.hpBonus, cool: 0, over: false,
          ang: -Math.PI / 2, bullets: [], threats: [], parts: [], spawnT: 0.7, waveT: 0, stars
        };
      } else if (m === 'lander') {
        state = {
          score: 0, fuel: 100, over: false, won: false,
          px: W * 0.2, py: 130, vx: 40, vy: 0, ang: -Math.PI / 2, thrust: 0,
          pad: { x: W * 0.72, y: H - 90, w: 120 }, parts: [], stars
        };
      } else if (m === 'rts') {
        const nodes = [
          { x: W * 0.22, y: H * 0.55, r: 42, owner: 1, units: 18, max: 40, rate: 1.6 },
          { x: W * 0.45, y: H * 0.3, r: 32, owner: 0, units: 10, max: 30, rate: 1.0 },
          { x: W * 0.52, y: H * 0.72, r: 34, owner: 0, units: 12, max: 30, rate: 1.0 },
          { x: W * 0.78, y: H * 0.48, r: 42, owner: 2, units: 18, max: 40, rate: 1.4 * d.spd }
        ];
        state = { score: 0, over: false, nodes, fleets: [], selected: 0, aiT: 2.2, stars };
      } else if (m === 'breakout') {
        const bricks = [];
        const cols = 9, rows = 4, bw = Math.min(84, (W - 160) / cols), bh = 22;
        const ox = (W - cols * (bw + 8)) / 2;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            bricks.push({ x: ox + c * (bw + 8), y: 120 + r * (bh + 8), w: bw, h: bh, alive: true, row: r });
          }
        }
        state = {
          score: 0, hp: 3 + d.hpBonus, over: false,
          padX: W * 0.5, padW: 118,
          bx: W * 0.5, by: H * 0.7, vx: 260 * d.spd, vy: -310 * d.spd,
          bricks, parts: [], stars
        };
      } else {
        // Star Match: sequence memory puzzle
        const pads = [
          { x: W * 0.5 - 85, y: H * 0.5 - 65, col: '#46e3c8', lit: 0 },
          { x: W * 0.5 + 85, y: H * 0.5 - 65, col: '#ff5b2e', lit: 0 },
          { x: W * 0.5 - 85, y: H * 0.5 + 95, col: '#f0b84b', lit: 0 },
          { x: W * 0.5 + 85, y: H * 0.5 + 95, col: '#78b4ff', lit: 0 }
        ];
        state = {
          score: 0, round: 1, over: false, pads,
          seq: [Math.floor(Math.random() * 4)],
          showIdx: 0, showT: 0.6, phase: 'show', inputIdx: 0, stars
        };
      }
      updateHud();
    }

    function updateHud() {
      if (!state) return;
      hudScore.textContent = Math.floor(state.score);
      if (mode === 'shooter') hudMeta.textContent = `WAVE ${state.wave} · HULL ${state.hp}`;
      else if (mode === 'tunnel3d') hudMeta.textContent = `3D WARP · HULL ${state.hp}`;
      else if (mode === 'racer3d') hudMeta.textContent = `TIME ${Math.ceil(state.time)}s · x${state.combo}`;
      else if (mode === 'boss') hudMeta.textContent = `BOSS ${Math.max(0, state.boss.hp)}/${state.boss.maxHp} · HULL ${state.hp}`;
      else if (mode === 'asteroids') hudMeta.textContent = `ROCKS ${state.rocks.length} · HULL ${state.hp}`;
      else if (mode === 'defense') hudMeta.textContent = `SHIELD ${state.hp}`;
      else if (mode === 'lander') hudMeta.textContent = `FUEL ${Math.max(0, Math.round(state.fuel))}% · VY ${Math.round(state.vy)}`;
      else if (mode === 'rts') {
        const pNodes = state.nodes.filter(n => n.owner === 1).length;
        hudMeta.textContent = `WORLDS ${pNodes}/${state.nodes.length}`;
      } else if (mode === 'breakout') {
        const left = state.bricks.filter(b => b.alive).length;
        hudMeta.textContent = `SHIELDS ${left} · BALLS ${state.hp}`;
      } else {
        hudMeta.textContent = `ROUND ${state.round} · ${state.phase === 'show' ? 'WATCH' : 'REPEAT'}`;
      }
    }

    function boom(x, y, col, n) {
      if (!state.parts) return;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, sp = 40 + Math.random() * 190;
        state.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 0.4 + Math.random() * 0.4, col });
      }
    }

    function step(dt) {
      const W = window.innerWidth, H = window.innerHeight;
      const st = state;
      const d = DIFF[save.arcadeOpts.diff] || DIFF.pilot;
      if (!st) return;

      // 3D starfield update
      for (const s of st.stars) {
        if (mode === 'tunnel3d' || mode === 'racer3d') {
          s.z -= (st.speed || 420) * dt;
          if (s.z < 10) { s.z = 900; s.x = (Math.random() - 0.5) * W * 2; s.y = (Math.random() - 0.5) * H * 2; }
        } else if (mode === 'shooter' || mode === 'boss') {
          s.sy += 52 * s.sz * dt; if (s.sy > H) s.sy -= H;
        }
      }

      if (st.parts) {
        for (let i = st.parts.length - 1; i >= 0; i--) {
          const p = st.parts[i]; p.life += dt;
          if (p.life >= p.max) { st.parts.splice(i, 1); continue; }
          p.x += p.vx * dt; p.y += p.vy * dt;
        }
      }

      if (st.over) return;

      if (mode === 'shooter') {
        const spd = 440, prevX = st.px;
        if (keys['arrowleft'] || keys['a']) st.px -= spd * dt;
        if (keys['arrowright'] || keys['d']) st.px += spd * dt;
        if (keys['arrowup'] || keys['w']) st.py -= spd * dt;
        if (keys['arrowdown'] || keys['s']) st.py += spd * dt;
        if (ptr.down) { st.px += (ptr.x - st.px) * Math.min(1, dt * 12); st.py += (ptr.y - st.py) * Math.min(1, dt * 12); }
        st.px = clamp(st.px, 28, W - 28); st.py = clamp(st.py, 70, H - 36);
        st.bank = clamp((st.px - prevX) * 0.08, -0.45, 0.45);
        st.cool -= dt; if (st.powerT > 0) st.powerT -= dt;
        if ((ptr.down || keys[' '] || keys['f']) && st.cool <= 0) {
          st.cool = st.powerT > 0 ? 0.11 : 0.16;
          if (st.powerT > 0) [-0.18, 0, 0.18].forEach(da => st.bullets.push({ x: st.px, y: st.py - 18, vx: Math.sin(da) * 620, vy: -Math.cos(da) * 620 }));
          else { st.bullets.push({ x: st.px - 10, y: st.py - 14, vx: 0, vy: -640 }); st.bullets.push({ x: st.px + 10, y: st.py - 14, vx: 0, vy: -640 }); }
        }
        st.spawnT -= dt;
        if (st.spawnT <= 0) {
          st.spawnT = Math.max(0.28, (1.05 - st.wave * 0.06) / d.spd);
          const kind = Math.random() < 0.28 ? 'ace' : 'drone';
          st.enemies.push({ x: 40 + Math.random() * (W - 80), y: -30, vx: (Math.random() - 0.5) * (kind === 'ace' ? 140 : 60) * d.spd, vy: ((kind === 'ace' ? 170 : 120) + st.wave * 10) * d.spd, hp: kind === 'ace' ? 3 : 1, r: kind === 'ace' ? 20 : 14, kind, shootT: 0.9 + Math.random() });
        }
        for (let i = st.bullets.length - 1; i >= 0; i--) { const b = st.bullets[i]; b.x += b.vx * dt; b.y += b.vy * dt; if (b.y < -20) st.bullets.splice(i, 1); }
        for (let i = st.enemies.length - 1; i >= 0; i--) {
          const e = st.enemies[i]; e.x += e.vx * dt; e.y += e.vy * dt;
          if (e.x < 24 || e.x > W - 24) e.vx *= -1;
          e.shootT -= dt;
          if (e.kind === 'ace' && e.shootT <= 0) {
            e.shootT = 1.4 / d.spd; const a = Math.atan2(st.py - e.y, st.px - e.x);
            st.eBullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 260 * d.spd, vy: Math.sin(a) * 260 * d.spd });
          }
          if (Math.hypot(e.x - st.px, e.y - st.py) < e.r + 14) {
            st.enemies.splice(i, 1); st.hp--; boom(st.px, st.py, '#ff5b2e', 18);
            if (st.hp <= 0) { st.over = true; recordBest(st.score); toast('Ship destroyed — Click Restart', 'bad'); }
            continue;
          }
          let hit = false;
          for (let j = st.bullets.length - 1; j >= 0; j--) {
            const b = st.bullets[j];
            if (Math.hypot(e.x - b.x, e.y - b.y) < e.r + 6) {
              st.bullets.splice(j, 1); e.hp--; hit = true;
              if (e.hp <= 0) {
                st.score += (e.kind === 'ace' ? 250 : 100) * d.mult; st.wave = 1 + Math.floor(st.score / 1200);
                if (Math.random() < 0.16) st.pickups.push({ x: e.x, y: e.y, vy: 95 });
                boom(e.x, e.y, '#46e3c8', 14); st.enemies.splice(i, 1); recordBest(st.score);
              }
              break;
            }
          }
          if (!hit && e.y > H + 40) st.enemies.splice(i, 1);
        }
        for (let i = st.eBullets.length - 1; i >= 0; i--) {
          const b = st.eBullets[i]; b.x += b.vx * dt; b.y += b.vy * dt;
          if (Math.hypot(b.x - st.px, b.y - st.py) < 14) {
            st.eBullets.splice(i, 1); st.hp--; boom(st.px, st.py, '#ff5b2e', 16);
            if (st.hp <= 0) { st.over = true; recordBest(st.score); toast('Ship destroyed — Click Restart', 'bad'); }
          } else if (b.y > H + 20) st.eBullets.splice(i, 1);
        }
        for (let i = st.pickups.length - 1; i >= 0; i--) {
          const p = st.pickups[i]; p.y += p.vy * dt;
          if (Math.hypot(p.x - st.px, p.y - st.py) < 22) { st.powerT = 8; st.score += 150 * d.mult; st.pickups.splice(i, 1); boom(st.px, st.py, '#f0b84b', 12); }
          else if (p.y > H + 30) st.pickups.splice(i, 1);
        }
      } else if (mode === 'tunnel3d') {
        st.score += dt * 60 * d.mult; st.speed = Math.min(900 * d.spd, st.speed + dt * 10);
        const tx = (ptr.x - W * 0.5) * 0.9, ty = (ptr.y - H * 0.5) * 0.9;
        if (ptr.down) { st.px += (tx - st.px) * Math.min(1, dt * 8); st.py += (ty - st.py) * Math.min(1, dt * 8); }
        if (keys['arrowleft'] || keys['a']) st.px -= 360 * dt;
        if (keys['arrowright'] || keys['d']) st.px += 360 * dt;
        if (keys['arrowup'] || keys['w']) st.py -= 360 * dt;
        if (keys['arrowdown'] || keys['s']) st.py += 360 * dt;
        st.px = clamp(st.px, -280, 280); st.py = clamp(st.py, -190, 190);
        st.spawnT -= dt;
        if (st.spawnT <= 0) {
          st.spawnT = 0.34 / d.spd;
          st.obs.push({ x: (Math.random() - 0.5) * 520, y: (Math.random() - 0.5) * 340, z: 950, core: Math.random() < 0.38 });
        }
        for (let i = st.obs.length - 1; i >= 0; i--) {
          const o = st.obs[i]; o.z -= st.speed * dt;
          if (o.z <= 40 && o.z >= -20) {
            if (Math.hypot(o.x - st.px, o.y - st.py) < 52) {
              st.obs.splice(i, 1);
              if (o.core) { st.score += 200 * d.mult; recordBest(st.score); }
              else { st.hp--; if (st.hp <= 0) { st.over = true; recordBest(st.score); toast('Hull collapsed in 3D Warp', 'bad'); } }
              continue;
            }
          }
          if (o.z < -40) st.obs.splice(i, 1);
        }
        recordBest(st.score);
      } else if (mode === 'racer3d') {
        st.time -= dt;
        if (st.time <= 0) { st.time = 0; st.over = true; recordBest(st.score); toast('Time up! Race finished', 'warn'); return; }
        const tx = (ptr.x - W * 0.5) * 0.9, ty = (ptr.y - H * 0.5) * 0.9;
        if (ptr.down) { st.px += (tx - st.px) * Math.min(1, dt * 9); st.py += (ty - st.py) * Math.min(1, dt * 9); }
        if (keys['arrowleft'] || keys['a']) st.px -= 380 * dt;
        if (keys['arrowright'] || keys['d']) st.px += 380 * dt;
        if (keys['arrowup'] || keys['w']) st.py -= 380 * dt;
        if (keys['arrowdown'] || keys['s']) st.py += 380 * dt;
        st.px = clamp(st.px, -280, 280); st.py = clamp(st.py, -190, 190);
        st.spawnT -= dt;
        if (st.spawnT <= 0) {
          st.spawnT = 0.65 / d.spd;
          st.gates.push({ x: (Math.random() - 0.5) * 380, y: (Math.random() - 0.5) * 240, z: 950 });
        }
        for (let i = st.gates.length - 1; i >= 0; i--) {
          const g = st.gates[i]; g.z -= st.speed * dt;
          if (g.z <= 40 && g.z >= -20) {
            if (Math.hypot(g.x - st.px, g.y - st.py) < 76) {
              st.gates.splice(i, 1); st.score += 150 * st.combo * d.mult; st.combo = Math.min(8, st.combo + 1);
              st.time = Math.min(60, st.time + 1.2); recordBest(st.score); continue;
            } else { st.combo = 1; }
          }
          if (g.z < -40) st.gates.splice(i, 1);
        }
      } else if (mode === 'boss') {
        const spd = 440, prevX = st.px;
        if (keys['arrowleft'] || keys['a']) st.px -= spd * dt;
        if (keys['arrowright'] || keys['d']) st.px += spd * dt;
        if (keys['arrowup'] || keys['w']) st.py -= spd * dt;
        if (keys['arrowdown'] || keys['s']) st.py += spd * dt;
        if (ptr.down) { st.px += (ptr.x - st.px) * Math.min(1, dt * 12); st.py += (ptr.y - st.py) * Math.min(1, dt * 12); }
        st.px = clamp(st.px, 28, W - 28); st.py = clamp(st.py, 220, H - 36);
        st.bank = clamp((st.px - prevX) * 0.08, -0.45, 0.45);
        st.cool -= dt;
        if ((ptr.down || keys[' '] || keys['f']) && st.cool <= 0) {
          st.cool = 0.14; st.bullets.push({ x: st.px - 10, y: st.py - 16, vx: 0, vy: -660 }); st.bullets.push({ x: st.px + 10, y: st.py - 16, vx: 0, vy: -660 });
        }
        const B = st.boss; B.x += B.vx * dt; B.ang += dt * 1.4;
        if (B.x < 120 || B.x > W - 120) B.vx *= -1;
        B.shootT -= dt;
        if (B.shootT <= 0) {
          B.shootT = B.hp < B.maxHp * 0.5 ? 0.55 / d.spd : 0.9 / d.spd;
          const baseA = Math.atan2(st.py - B.y, st.px - B.x);
          [-0.25, 0, 0.25].forEach(da => st.eBullets.push({ x: B.x, y: B.y + 30, vx: Math.cos(baseA + da) * 280 * d.spd, vy: Math.sin(baseA + da) * 280 * d.spd }));
        }
        for (let i = st.bullets.length - 1; i >= 0; i--) {
          const b = st.bullets[i]; b.x += b.vx * dt; b.y += b.vy * dt;
          if (Math.hypot(b.x - B.x, b.y - B.y) < 46) {
            st.bullets.splice(i, 1); B.hp--; st.score += 50 * d.mult; boom(b.x, b.y, '#f0b84b', 6); recordBest(st.score);
            if (B.hp <= 0) { st.score += 2000 * d.mult; recordBest(st.score); boom(B.x, B.y, '#46e3c8', 48); st.over = true; toast('Dreadnought destroyed! Victory', 'warn'); }
          } else if (b.y < -20) st.bullets.splice(i, 1);
        }
        for (let i = st.eBullets.length - 1; i >= 0; i--) {
          const b = st.eBullets[i]; b.x += b.vx * dt; b.y += b.vy * dt;
          if (Math.hypot(b.x - st.px, b.y - st.py) < 14) {
            st.eBullets.splice(i, 1); st.hp--; boom(st.px, st.py, '#ff5b2e', 16);
            if (st.hp <= 0) { st.over = true; recordBest(st.score); toast('Ship destroyed — Click Restart', 'bad'); }
          } else if (b.y > H + 20) st.eBullets.splice(i, 1);
        }
      } else if (mode === 'asteroids') {
        if (keys['arrowleft'] || keys['a']) st.ang -= 3.6 * dt;
        if (keys['arrowright'] || keys['d']) st.ang += 3.6 * dt;
        if (ptr.down) st.ang = Math.atan2(ptr.y - st.py, ptr.x - st.px);
        st.thrust = (keys['arrowup'] || keys['w'] || ptr.down) ? 1 : 0;
        if (st.thrust) { st.vx += Math.cos(st.ang) * 320 * dt; st.vy += Math.sin(st.ang) * 320 * dt; }
        st.vx *= Math.pow(0.985, dt * 60); st.vy *= Math.pow(0.985, dt * 60);
        st.px = (st.px + st.vx * dt + W) % W; st.py = (st.py + st.vy * dt + H) % H;
        if (st.inv > 0) st.inv -= dt;
        st.cool -= dt;
        if ((keys[' '] || ptr.down) && st.cool <= 0) {
          st.cool = 0.2; st.bullets.push({ x: st.px + Math.cos(st.ang) * 16, y: st.py + Math.sin(st.ang) * 16, vx: Math.cos(st.ang) * 580, vy: Math.sin(st.ang) * 580, life: 1.2 });
        }
        for (let i = st.bullets.length - 1; i >= 0; i--) { const b = st.bullets[i]; b.life -= dt; b.x = (b.x + b.vx * dt + W) % W; b.y = (b.y + b.vy * dt + H) % H; if (b.life <= 0) st.bullets.splice(i, 1); }
        for (let i = st.rocks.length - 1; i >= 0; i--) {
          const r = st.rocks[i]; r.x = (r.x + r.vx * dt + W) % W; r.y = (r.y + r.vy * dt + H) % H; r.rot += r.vr * dt;
          if (st.inv <= 0 && Math.hypot(r.x - st.px, r.y - st.py) < r.r + 12) {
            st.hp--; st.inv = 1.6; boom(st.px, st.py, '#ff5b2e', 20);
            if (st.hp <= 0) { st.over = true; recordBest(st.score); toast('Hull breached — Click Restart', 'bad'); }
          }
          for (let j = st.bullets.length - 1; j >= 0; j--) {
            const b = st.bullets[j];
            if (Math.hypot(r.x - b.x, r.y - b.y) < r.r + 5) {
              st.bullets.splice(j, 1); st.rocks.splice(i, 1); st.score += Math.round(600 / r.r) * 10 * d.mult; boom(r.x, r.y, '#f1eadb', 12);
              if (r.r > 22) for (let k = 0; k < 2; k++) { const a = Math.random() * TAU; st.rocks.push({ x: r.x, y: r.y, vx: Math.cos(a) * 140 * d.spd, vy: Math.sin(a) * 140 * d.spd, r: r.r * 0.56, rot: 0, vr: (Math.random() - 0.5) * 2 }); }
              recordBest(st.score); break;
            }
          }
        }
        if (st.rocks.length === 0) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; st.rocks.push({ x: W * 0.5 + Math.cos(a) * W * 0.4, y: H * 0.5 + Math.sin(a) * H * 0.4, vx: (Math.random() - 0.5) * 130 * d.spd, vy: (Math.random() - 0.5) * 130 * d.spd, r: 42, rot: 0, vr: 1 }); }
      } else if (mode === 'defense') {
        const cx = W * 0.5, cy = H * 0.5;
        st.ang = Math.atan2(ptr.y - cy, ptr.x - cx);
        if (keys['arrowleft'] || keys['a']) st.ang -= 3 * dt;
        if (keys['arrowright'] || keys['d']) st.ang += 3 * dt;
        st.cool -= dt; st.waveT += dt;
        if ((ptr.down || keys[' ']) && st.cool <= 0) {
          st.cool = 0.16; st.bullets.push({ x: cx + Math.cos(st.ang) * 64, y: cy + Math.sin(st.ang) * 64, vx: Math.cos(st.ang) * 620, vy: Math.sin(st.ang) * 620 });
        }
        st.spawnT -= dt;
        if (st.spawnT <= 0) {
          st.spawnT = Math.max(0.32, (1.15 - st.waveT * 0.015) / d.spd);
          const a = Math.random() * TAU, R = Math.max(W, H) * 0.65, sp = (110 + Math.min(180, st.waveT * 3)) * d.spd;
          st.threats.push({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, vx: -Math.cos(a) * sp, vy: -Math.sin(a) * sp, r: 14 });
        }
        for (let i = st.bullets.length - 1; i >= 0; i--) { const b = st.bullets[i]; b.x += b.vx * dt; b.y += b.vy * dt; if (b.x < -30 || b.x > W + 30 || b.y < -30 || b.y > H + 30) st.bullets.splice(i, 1); }
        for (let i = st.threats.length - 1; i >= 0; i--) {
          const t = st.threats[i]; t.x += t.vx * dt; t.y += t.vy * dt;
          if (Math.hypot(t.x - cx, t.y - cy) < 56) {
            st.threats.splice(i, 1); st.hp--; boom(t.x, t.y, '#ff5b2e', 18);
            if (st.hp <= 0) { st.over = true; recordBest(st.score); toast('Planet shield lost — Click Restart', 'bad'); }
            continue;
          }
          for (let j = st.bullets.length - 1; j >= 0; j--) {
            const b = st.bullets[j];
            if (Math.hypot(t.x - b.x, t.y - b.y) < t.r + 6) { st.bullets.splice(j, 1); st.threats.splice(i, 1); st.score += 120 * d.mult; boom(t.x, t.y, '#46e3c8', 12); recordBest(st.score); break; }
          }
        }
      } else if (mode === 'lander') {
        if (keys['arrowleft'] || keys['a']) st.ang -= 2.8 * dt;
        if (keys['arrowright'] || keys['d']) st.ang += 2.8 * dt;
        st.thrust = ((keys['arrowup'] || keys['w'] || keys[' '] || ptr.down) && st.fuel > 0) ? 1 : 0;
        if (ptr.down) st.ang = Math.atan2(ptr.y - st.py, ptr.x - st.px);
        if (st.thrust) { st.vx += Math.cos(st.ang) * 240 * dt; st.vy += Math.sin(st.ang) * 240 * dt; st.fuel = Math.max(0, st.fuel - 14 * dt); }
        st.vy += 72 * d.spd * dt; st.px += st.vx * dt; st.py += st.vy * dt;
        if (st.px < 20) { st.px = 20; st.vx *= -0.4; }
        if (st.px > W - 20) { st.px = W - 20; st.vx *= -0.4; }
        if (st.py >= st.pad.y - 16) {
          const onPad = Math.abs(st.px - st.pad.x) < st.pad.w * 0.5, speed = Math.hypot(st.vx, st.vy);
          if (onPad && speed < 95) { st.score += Math.round((500 + st.fuel * 10) * d.mult); recordBest(st.score); st.over = true; st.won = true; boom(st.px, st.py, '#46e3c8', 24); toast('Touchdown! Safe landing', 'warn'); }
          else { st.over = true; boom(st.px, st.py, '#ff5b2e', 32); toast(onPad ? 'Too fast! Crashed' : 'Missed landing pad', 'bad'); }
        }
      } else if (mode === 'rts') {
        st.nodes.forEach(n => { if (n.owner !== 0 && n.units < n.max) n.units = Math.min(n.max, n.units + n.rate * dt); });
        st.aiT -= dt;
        if (st.aiT <= 0) {
          st.aiT = 2.4 / d.spd;
          const aiNodes = st.nodes.filter(n => n.owner === 2 && n.units >= 8);
          const targets = st.nodes.filter(n => n.owner !== 2);
          if (aiNodes.length && targets.length) {
            const src = aiNodes[0], dst = targets[Math.floor(Math.random() * targets.length)];
            const send = Math.floor(src.units * 0.5); src.units -= send;
            const a = Math.atan2(dst.y - src.y, dst.x - src.x);
            st.fleets.push({ x: src.x, y: src.y, vx: Math.cos(a) * 180, vy: Math.sin(a) * 180, dst, owner: 2, units: send });
          }
        }
        for (let i = st.fleets.length - 1; i >= 0; i--) {
          const f = st.fleets[i]; f.x += f.vx * dt; f.y += f.vy * dt;
          if (Math.hypot(f.x - f.dst.x, f.y - f.dst.y) < f.dst.r) {
            if (f.dst.owner === f.owner) f.dst.units += f.units;
            else {
              f.dst.units -= f.units;
              if (f.dst.units < 0) { f.dst.owner = f.owner; f.dst.units = Math.abs(f.dst.units); if (f.owner === 1) st.score += 300 * d.mult; }
            }
            st.fleets.splice(i, 1); recordBest(st.score);
          }
        }
        const pCount = st.nodes.filter(n => n.owner === 1).length;
        if (pCount === st.nodes.length) { st.score += 1000 * d.mult; recordBest(st.score); st.over = true; toast('Sector conquered! Victory', 'warn'); }
        else if (pCount === 0 && !st.fleets.some(f => f.owner === 1)) { st.over = true; toast('Fleet lost — Click Restart', 'bad'); }
      } else if (mode === 'breakout') {
        if (keys['arrowleft'] || keys['a']) st.padX -= 540 * dt;
        if (keys['arrowright'] || keys['d']) st.padX += 540 * dt;
        if (ptr.moved) st.padX = ptr.x;
        st.padX = clamp(st.padX, st.padW * 0.5 + 12, W - st.padW * 0.5 - 12);
        st.bx += st.vx * dt; st.by += st.vy * dt;
        if (st.bx < 12 || st.bx > W - 12) st.vx *= -1;
        if (st.by < 70) st.vy *= -1;
        if (st.by >= H - 64 && st.by <= H - 44 && Math.abs(st.bx - st.padX) < st.padW * 0.5 + 8 && st.vy > 0) {
          st.vy *= -1; st.vx = ((st.bx - st.padX) / (st.padW * 0.5)) * 340 * d.spd;
        }
        st.bricks.forEach(b => {
          if (b.alive && st.bx > b.x && st.bx < b.x + b.w && st.by > b.y && st.by < b.y + b.h) {
            b.alive = false; st.vy *= -1; st.score += 100 * d.mult; boom(st.bx, st.by, '#46e3c8', 8); recordBest(st.score);
          }
        });
        if (st.bricks.every(b => !b.alive)) { st.score += 1000 * d.mult; recordBest(st.score); st.over = true; toast('Shield cleared! Victory', 'warn'); }
        if (st.by > H + 20) {
          st.hp--;
          if (st.hp <= 0) { st.over = true; toast('Out of cores — Click Restart', 'bad'); }
          else { st.bx = W * 0.5; st.by = H * 0.7; st.vy = -310 * d.spd; }
        }
      } else {
        // Star Match sequence memory
        st.pads.forEach(p => { if (p.lit > 0) p.lit = Math.max(0, p.lit - dt * 3.4); });
        if (st.phase === 'show') {
          st.showT -= dt;
          if (st.showT <= 0) {
            if (st.showIdx < st.seq.length) {
              st.pads[st.seq[st.showIdx]].lit = 1;
              st.showIdx++;
              st.showT = 0.65;
            } else {
              st.phase = 'input'; st.inputIdx = 0;
            }
          }
        }
      }
      updateHud();
    }

    function drawPlane(x, y, ang, bank, thrust) {
      const liv = LIVERY[save.arcadeOpts.livery] || LIVERY.ember;
      const flameLen = thrust ? (16 + Math.sin(clock * 48) * 5 + Math.random() * 5) : (8 + Math.sin(clock * 30) * 2);
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.scale(1, 1 - Math.abs(bank || 0) * 0.32);
      [-5.5, 5.5].forEach((ey) => {
        const g = ctx.createLinearGradient(-10, ey, -10 - flameLen, ey);
        g.addColorStop(0, '#fff7d8'); g.addColorStop(0.35, liv.accent); g.addColorStop(1, 'rgba(255,91,46,0)');
        ctx.fillStyle = g; ctx.beginPath();
        ctx.moveTo(-10, ey - 2.6); ctx.lineTo(-10 - flameLen, ey); ctx.lineTo(-10, ey + 2.6); ctx.closePath(); ctx.fill();
      });
      ctx.fillStyle = '#c8c0b2';
      ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-12, -17); ctx.lineTo(-15, -13); ctx.lineTo(-9, 0); ctx.lineTo(-15, 13); ctx.lineTo(-12, 17); ctx.closePath(); ctx.fill();
      ctx.fillStyle = liv.accent; ctx.fillRect(-13, -15, 4, 4); ctx.fillRect(-13, 11, 4, 4);
      ctx.fillStyle = '#f1eadb';
      ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(-4, -7); ctx.lineTo(-12, -5); ctx.lineTo(-12, 5); ctx.lineTo(-4, 7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#101420'; ctx.beginPath(); ctx.ellipse(5, 0, 6.5, 3, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(70,227,200,0.85)'; ctx.beginPath(); ctx.ellipse(6.5, -0.8, 3, 1.1, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }

    function drawEnemyPlane(e) {
      ctx.save(); ctx.translate(e.x, e.y);
      ctx.fillStyle = e.kind === 'ace' ? '#ff5b2e' : '#f0b84b';
      ctx.beginPath(); ctx.moveTo(0, e.r); ctx.lineTo(-e.r, -e.r * 0.7); ctx.lineTo(-e.r * 0.3, -e.r * 0.3); ctx.lineTo(e.r * 0.3, -e.r * 0.3); ctx.lineTo(e.r, -e.r * 0.7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#0c0b14'; ctx.beginPath(); ctx.arc(0, 2, e.r * 0.25, 0, TAU); ctx.fill();
      ctx.restore();
    }

    function render() {
      const W = window.innerWidth, H = window.innerHeight;
      const st = state, liv = LIVERY[save.arcadeOpts.livery] || LIVERY.ember;
      if (!st) return;
      ctx.fillStyle = '#06070d'; ctx.fillRect(0, 0, W, H);

      if (mode === 'tunnel3d' || mode === 'racer3d') {
        // 3D starfield + perspective corridor rings
        for (const s of st.stars) {
          const p = proj3D(s.x, s.y, s.z, W, H, 320);
          ctx.fillStyle = 'rgba(241,234,219,' + clamp(1 - s.z / 950, 0.1, 0.9).toFixed(2) + ')';
          ctx.fillRect(p.x, p.y, 2.5 * p.s, 2.5 * p.s);
        }
        for (let rz = 900; rz >= 80; rz -= 140) {
          const z = (rz - ((clock * st.speed) % 140) + 140) % 900;
          const p = proj3D(0, 0, z, W, H, 320);
          ctx.strokeStyle = 'rgba(70,227,200,' + clamp(0.45 * (1 - z / 950), 0.04, 0.35).toFixed(2) + ')';
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.ellipse(p.x, p.y, 320 * p.s, 210 * p.s, 0, 0, TAU); ctx.stroke();
        }
        if (mode === 'tunnel3d') {
          st.obs.slice().sort((a, b) => b.z - a.z).forEach(o => {
            const p = proj3D(o.x, o.y, o.z, W, H, 320);
            ctx.fillStyle = o.core ? '#46e3c8' : '#ff5b2e';
            ctx.beginPath(); ctx.arc(p.x, p.y, 26 * p.s, 0, TAU); ctx.fill();
          });
        } else {
          st.gates.slice().sort((a, b) => b.z - a.z).forEach(g => {
            const p = proj3D(g.x, g.y, g.z, W, H, 320);
            ctx.strokeStyle = '#f0b84b'; ctx.lineWidth = Math.max(1.5, 4 * p.s);
            ctx.beginPath(); ctx.arc(p.x, p.y, 64 * p.s, 0, TAU); ctx.stroke();
          });
        }
        const sp = proj3D(st.px, st.py, 40, W, H, 320);
        if (!st.over) drawPlane(sp.x, sp.y, -Math.PI / 2, st.px * 0.001, true);
      } else {
        for (const s of st.stars) {
          ctx.fillStyle = 'rgba(241,234,219,' + (0.3 + s.sz * 0.4).toFixed(2) + ')';
          ctx.fillRect(s.sx, s.sy, s.sz, s.sz);
        }
        if (mode === 'shooter') {
          st.pickups.forEach(p => { ctx.fillStyle = '#f0b84b'; ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, TAU); ctx.fill(); });
          st.bullets.forEach(b => { ctx.fillStyle = liv.bolt; ctx.fillRect(b.x - 2, b.y - 9, 4, 15); });
          st.eBullets.forEach(b => { ctx.fillStyle = '#ff5b2e'; ctx.beginPath(); ctx.arc(b.x, b.y, 4.5, 0, TAU); ctx.fill(); });
          st.enemies.forEach(drawEnemyPlane);
          if (!st.over) drawPlane(st.px, st.py, -Math.PI / 2 + st.bank * 0.35, st.bank, true);
        } else if (mode === 'boss') {
          const B = st.boss;
          ctx.save(); ctx.translate(B.x, B.y);
          ctx.strokeStyle = 'rgba(255,91,46,0.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 52, B.ang, B.ang + Math.PI * 1.4); ctx.stroke();
          ctx.fillStyle = '#2a303b'; ctx.beginPath(); ctx.arc(0, 0, 42, 0, TAU); ctx.fill();
          ctx.fillStyle = '#ff5b2e'; ctx.beginPath(); ctx.arc(0, 0, 16, 0, TAU); ctx.fill();
          ctx.restore();
          st.bullets.forEach(b => { ctx.fillStyle = liv.bolt; ctx.fillRect(b.x - 2, b.y - 9, 4, 15); });
          st.eBullets.forEach(b => { ctx.fillStyle = '#ff5b2e'; ctx.beginPath(); ctx.arc(b.x, b.y, 5, 0, TAU); ctx.fill(); });
          if (!st.over) drawPlane(st.px, st.py, -Math.PI / 2 + st.bank * 0.35, st.bank, true);
        } else if (mode === 'asteroids') {
          st.bullets.forEach(b => { ctx.fillStyle = liv.bolt; ctx.beginPath(); ctx.arc(b.x, b.y, 3.5, 0, TAU); ctx.fill(); });
          st.rocks.forEach(r => {
            ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.rot);
            ctx.strokeStyle = '#b39270'; ctx.lineWidth = 2; ctx.beginPath();
            for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, rad = r.r * (0.8 + (i % 2) * 0.25); if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad); else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); }
            ctx.closePath(); ctx.stroke(); ctx.restore();
          });
          if (!st.over && (st.inv <= 0 || Math.floor(st.inv * 10) % 2 === 0)) drawPlane(st.px, st.py, st.ang, 0, st.thrust);
        } else if (mode === 'defense') {
          const cx = W * 0.5, cy = H * 0.5;
          const g = ctx.createRadialGradient(cx - 14, cy - 14, 6, cx, cy, 48);
          g.addColorStop(0, '#85d4ea'); g.addColorStop(0.6, '#2b5c8c'); g.addColorStop(1, '#102238');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, 48, 0, TAU); ctx.fill();
          ctx.strokeStyle = 'rgba(70,227,200,0.4)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, 64, 0, TAU); ctx.stroke();
          drawPlane(cx + Math.cos(st.ang) * 64, cy + Math.sin(st.ang) * 64, st.ang, 0, 1);
          st.bullets.forEach(b => { ctx.fillStyle = liv.bolt; ctx.beginPath(); ctx.arc(b.x, b.y, 3.5, 0, TAU); ctx.fill(); });
          st.threats.forEach(t => { ctx.fillStyle = '#ff5b2e'; ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, TAU); ctx.fill(); });
        } else if (mode === 'lander') {
          ctx.fillStyle = '#181a24'; ctx.fillRect(0, st.pad.y, W, H - st.pad.y);
          ctx.fillStyle = '#46e3c8'; ctx.fillRect(st.pad.x - st.pad.w * 0.5, st.pad.y - 4, st.pad.w, 6);
          if (!st.over || st.won) drawPlane(st.px, st.py, st.ang, 0, st.thrust);
        } else if (mode === 'rts') {
          st.nodes.forEach((n, idx) => {
            ctx.fillStyle = n.owner === 1 ? '#46e3c8' : n.owner === 2 ? '#ff5b2e' : '#555b6b';
            ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, TAU); ctx.fill();
            if (idx === st.selected && n.owner === 1) { ctx.strokeStyle = '#f1eadb'; ctx.lineWidth = 3; ctx.stroke(); }
            ctx.fillStyle = '#06070d'; ctx.font = '700 14px "Space Mono", monospace'; ctx.textAlign = 'center';
            ctx.fillText(Math.floor(n.units), n.x, n.y + 5);
          });
          st.fleets.forEach(f => { ctx.fillStyle = f.owner === 1 ? '#46e3c8' : '#ff5b2e'; ctx.beginPath(); ctx.arc(f.x, f.y, 6, 0, TAU); ctx.fill(); });
          ctx.textAlign = 'left';
        } else if (mode === 'breakout') {
          st.bricks.forEach(b => { if (b.alive) { ctx.fillStyle = b.row % 2 ? '#46e3c8' : '#ff5b2e'; ctx.fillRect(b.x, b.y, b.w, b.h); } });
          ctx.fillStyle = '#f1eadb'; ctx.fillRect(st.padX - st.padW * 0.5, H - 56, st.padW, 12);
          ctx.fillStyle = '#f0b84b'; ctx.beginPath(); ctx.arc(st.bx, st.by, 8, 0, TAU); ctx.fill();
        } else {
          st.pads.forEach(p => {
            ctx.fillStyle = p.col; ctx.globalAlpha = 0.25 + p.lit * 0.75;
            ctx.beginPath(); ctx.arc(p.x, p.y, 52, 0, TAU); ctx.fill();
            ctx.globalAlpha = 1; ctx.strokeStyle = p.col; ctx.lineWidth = 2; ctx.stroke();
          });
        }
      }

      if (st.parts) {
        st.parts.forEach(p => { ctx.globalAlpha = 1 - p.life / p.max; ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, 2.5, 0, TAU); ctx.fill(); });
        ctx.globalAlpha = 1;
      }
    }

    function loop(now) {
      if (!active) return;
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now; clock += dt;
      step(dt); render();
      raf = requestAnimationFrame(loop);
    }

    function open(m, ret) {
      active = true;
      returnScreen = ret || 'hub';
      resize(); syncArcOptsUI();
      initMode(m || 'shooter');
      show('arcade');
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }

    function close() {
      active = false;
      cancelAnimationFrame(raf);
      show(returnScreen);
    }

    window.addEventListener('resize', () => {
      if (!active) return;
      resize();
      if (mode === 'lander' && state?.pad) {
        state.pad.y = window.innerHeight - 90;
        state.pad.x = clamp(state.pad.x, 80, window.innerWidth - 80);
      }
    });
    window.addEventListener('keydown', (e) => {
      keys[e.key.toLowerCase()] = true;
      if (active && (e.key === ' ' || e.key.startsWith('Arrow'))) e.preventDefault();
      if (active && e.key === 'Escape') close();
    });
    window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
    cv.addEventListener('pointerdown', (e) => {
      ptr.down = true; ptr.x = e.clientX; ptr.y = e.clientY; ptr.moved = true;
      if (!active || !state || state.over) return;
      if (mode === 'rts') {
        state.nodes.forEach((n, idx) => {
          if (Math.hypot(e.clientX - n.x, e.clientY - n.y) < n.r + 14) {
            if (n.owner === 1) {
              state.selected = idx;
              return;
            }
            const src = state.nodes[state.selected];
            if (src && src.owner === 1 && src.units >= 2) {
              const send = Math.floor(src.units * 0.5); src.units -= send;
              const a = Math.atan2(n.y - src.y, n.x - src.x);
              state.fleets.push({ x: src.x, y: src.y, vx: Math.cos(a) * 180, vy: Math.sin(a) * 180, dst: n, owner: 1, units: send });
            }
          }
        });
      } else if (mode === 'match' && state.phase === 'input') {
        state.pads.forEach((p, idx) => {
          if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 56) {
            p.lit = 1;
            if (state.seq[state.inputIdx] === idx) {
              state.inputIdx++; state.score += 100; recordBest(state.score);
              if (state.inputIdx >= state.seq.length) {
                state.round++; state.seq.push(Math.floor(Math.random() * 4));
                state.phase = 'show'; state.showIdx = 0; state.showT = 0.7;
              }
            } else { state.over = true; toast('Wrong sequence — Click Restart', 'bad'); }
          }
        });
      }
    });
    cv.addEventListener('pointermove', (e) => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.moved = true; });
    window.addEventListener('pointerup', () => { ptr.down = false; });

    document.querySelectorAll('#arc-tabs .sec-tab[data-arc]').forEach(btn => {
      btn.onclick = () => initMode(btn.dataset.arc);
    });
    if ($('arc-diff')) $('arc-diff').onclick = () => {
      save.arcadeOpts.diff = save.arcadeOpts.diff === 'cadet' ? 'pilot' : save.arcadeOpts.diff === 'pilot' ? 'ace' : 'cadet';
      persist(); syncArcOptsUI(); initMode(mode);
    };
    if ($('arc-livery')) $('arc-livery').onclick = () => {
      save.arcadeOpts.livery = save.arcadeOpts.livery === 'ember' ? 'teal' : save.arcadeOpts.livery === 'teal' ? 'gold' : 'ember';
      persist(); syncArcOptsUI();
    };
    $('arc-restart').onclick = () => initMode(mode);
    $('arc-exit').onclick = close;

    return { open, close };
  }

  window.EV_ARCADE = { mountArcade };
})();
