/* Escape Velocity — Space Arcade Modes (6 Games + Difficulty & Livery Options):
   1. Starfighter Shooter (animated spaceplane vs enemy squadrons)
   2. Asteroid Breaker (360° thrust & split asteroids)
   3. Orbital Defense (protect the center planet)
   4. Warp Runner (high-speed mine & core dodge)
   5. Boss Duel (multi-phase dreadnought battle)
   6. Solar Lander (precision thruster landing) */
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
    let raf = 0;
    let last = 0;
    let clock = 0;
    let keys = {};
    let ptr = { x: 640, y: 360, down: false };
    let state = null;

    save.arcadeBest = save.arcadeBest || { shooter: 0, asteroids: 0, defense: 0, runner: 0, boss: 0, lander: 0 };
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

    function initMode(m) {
      mode = m;
      const d = DIFF[save.arcadeOpts.diff] || DIFF.pilot;
      const W = window.innerWidth, H = window.innerHeight;
      const names = {
        shooter: 'Starfighter Shooter',
        asteroids: 'Asteroid Breaker',
        defense: 'Orbital Defense',
        runner: 'Warp Runner',
        boss: 'Boss Duel',
        lander: 'Solar Lander'
      };
      titleEl.textContent = names[m];
      hudBest.textContent = save.arcadeBest[m] || 0;

      const stars = Array.from({ length: 130 }, () => ({
        x: Math.random() * W, y: Math.random() * H,
        z: 0.3 + Math.random() * 1.2, s: 0.7 + Math.random() * 1.5
      }));

      if (m === 'shooter') {
        state = {
          score: 0, hp: 3 + d.hpBonus, wave: 1, cool: 0, powerT: 0, over: false,
          px: W * 0.5, py: H * 0.82, bank: 0, thrust: 1,
          bullets: [], enemies: [], eBullets: [], pickups: [], parts: [],
          spawnT: 0.4, stars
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
          ang: -Math.PI / 2, bullets: [], threats: [], parts: [],
          spawnT: 0.7, waveT: 0, stars
        };
      } else if (m === 'runner') {
        state = {
          score: 0, hp: 3 + d.hpBonus, speed: 340 * d.spd, over: false,
          px: W * 0.22, py: H * 0.5, bank: 0,
          mines: [], cores: [], parts: [], spawnT: 0.4, stars
        };
      } else if (m === 'boss') {
        state = {
          score: 0, hp: 4 + d.hpBonus, cool: 0, over: false,
          px: W * 0.5, py: H * 0.82, bank: 0,
          boss: { x: W * 0.5, y: 155, vx: 130 * d.spd, hp: 40, maxHp: 40, phase: 1, shootT: 0.8, ang: 0 },
          bullets: [], eBullets: [], parts: [], stars
        };
      } else {
        state = {
          score: 0, fuel: 100, over: false, won: false,
          px: W * 0.2, py: 130, vx: 40, vy: 0, ang: -Math.PI / 2, thrust: 0,
          pad: { x: W * 0.72, y: H - 90, w: 120 },
          parts: [], stars
        };
      }
      updateHud();
    }

    function updateHud() {
      if (!state) return;
      hudScore.textContent = Math.floor(state.score);
      if (mode === 'shooter') hudMeta.textContent = `WAVE ${state.wave} · HULL ${state.hp}`;
      else if (mode === 'asteroids') hudMeta.textContent = `ROCKS ${state.rocks.length} · HULL ${state.hp}`;
      else if (mode === 'defense') hudMeta.textContent = `SHIELD ${state.hp}`;
      else if (mode === 'runner') hudMeta.textContent = `SPEED ${Math.floor(state.speed)} · HULL ${state.hp}`;
      else if (mode === 'boss') hudMeta.textContent = `BOSS ${Math.max(0, state.boss.hp)}/${state.boss.maxHp} · HULL ${state.hp}`;
      else hudMeta.textContent = `FUEL ${Math.max(0, Math.round(state.fuel))}% · VY ${Math.round(state.vy)}`;
    }

    function boom(x, y, col, n) {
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

      for (const s of st.stars) {
        if (mode === 'runner') { s.x -= st.speed * 0.25 * s.z * dt; if (s.x < 0) s.x += W; }
        else if (mode === 'shooter' || mode === 'boss') { s.y += 52 * s.z * dt; if (s.y > H) s.y -= H; }
      }

      for (let i = st.parts.length - 1; i >= 0; i--) {
        const p = st.parts[i];
        p.life += dt;
        if (p.life >= p.max) { st.parts.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt;
      }

      if (st.over) return;

      if (mode === 'shooter') {
        const spd = 440, prevX = st.px;
        if (keys['arrowleft'] || keys['a']) st.px -= spd * dt;
        if (keys['arrowright'] || keys['d']) st.px += spd * dt;
        if (keys['arrowup'] || keys['w']) st.py -= spd * dt;
        if (keys['arrowdown'] || keys['s']) st.py += spd * dt;
        if (ptr.down) { st.px += (ptr.x - st.px) * Math.min(1, dt * 12); st.py += (ptr.y - st.py) * Math.min(1, dt * 12); }
        st.px = clamp(st.px, 28, W - 28);
        st.py = clamp(st.py, 70, H - 36);
        st.bank = clamp((st.px - prevX) * 0.08, -0.45, 0.45);

        st.cool -= dt;
        if (st.powerT > 0) st.powerT -= dt;
        if ((ptr.down || keys[' '] || keys['f']) && st.cool <= 0) {
          st.cool = st.powerT > 0 ? 0.11 : 0.16;
          if (st.powerT > 0) {
            [-0.18, 0, 0.18].forEach(da => st.bullets.push({ x: st.px, y: st.py - 18, vx: Math.sin(da) * 620, vy: -Math.cos(da) * 620 }));
          } else {
            st.bullets.push({ x: st.px - 10, y: st.py - 14, vx: 0, vy: -640 });
            st.bullets.push({ x: st.px + 10, y: st.py - 14, vx: 0, vy: -640 });
          }
        }

        st.spawnT -= dt;
        if (st.spawnT <= 0) {
          st.spawnT = Math.max(0.28, (1.05 - st.wave * 0.06) / d.spd);
          const kind = Math.random() < 0.28 ? 'ace' : 'drone';
          st.enemies.push({
            x: 40 + Math.random() * (W - 80), y: -30,
            vx: (Math.random() - 0.5) * (kind === 'ace' ? 140 : 60) * d.spd,
            vy: ((kind === 'ace' ? 170 : 120) + st.wave * 10) * d.spd,
            hp: kind === 'ace' ? 3 : 1, r: kind === 'ace' ? 20 : 14,
            kind, shootT: 0.9 + Math.random()
          });
        }

        for (let i = st.bullets.length - 1; i >= 0; i--) {
          const b = st.bullets[i]; b.x += b.vx * dt; b.y += b.vy * dt;
          if (b.y < -20 || b.x < -20 || b.x > W + 20) st.bullets.splice(i, 1);
        }

        for (let i = st.enemies.length - 1; i >= 0; i--) {
          const e = st.enemies[i];
          e.x += e.vx * dt; e.y += e.vy * dt;
          if (e.x < 24 || e.x > W - 24) e.vx *= -1;
          e.shootT -= dt;
          if (e.kind === 'ace' && e.shootT <= 0) {
            e.shootT = 1.4 / d.spd;
            const a = Math.atan2(st.py - e.y, st.px - e.x);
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
                st.score += (e.kind === 'ace' ? 250 : 100) * d.mult;
                st.wave = 1 + Math.floor(st.score / 1200);
                if (Math.random() < 0.16) st.pickups.push({ x: e.x, y: e.y, vy: 95 });
                boom(e.x, e.y, '#46e3c8', 14);
                st.enemies.splice(i, 1);
                recordBest(st.score);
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
          } else if (b.y > H + 20 || b.x < -20 || b.x > W + 20) st.eBullets.splice(i, 1);
        }

        for (let i = st.pickups.length - 1; i >= 0; i--) {
          const p = st.pickups[i]; p.y += p.vy * dt;
          if (Math.hypot(p.x - st.px, p.y - st.py) < 22) {
            st.powerT = 8; st.score += 150 * d.mult; st.pickups.splice(i, 1); boom(st.px, st.py, '#f0b84b', 12);
          } else if (p.y > H + 30) st.pickups.splice(i, 1);
        }
      } else if (mode === 'asteroids') {
        if (keys['arrowleft'] || keys['a']) st.ang -= 3.6 * dt;
        if (keys['arrowright'] || keys['d']) st.ang += 3.6 * dt;
        if (ptr.down) st.ang = Math.atan2(ptr.y - st.py, ptr.x - st.px);
        st.thrust = (keys['arrowup'] || keys['w'] || ptr.down) ? 1 : 0;
        if (st.thrust) {
          st.vx += Math.cos(st.ang) * 320 * dt;
          st.vy += Math.sin(st.ang) * 320 * dt;
        }
        st.vx *= Math.pow(0.985, dt * 60);
        st.vy *= Math.pow(0.985, dt * 60);
        st.px = (st.px + st.vx * dt + W) % W;
        st.py = (st.py + st.vy * dt + H) % H;
        if (st.inv > 0) st.inv -= dt;

        st.cool -= dt;
        if ((keys[' '] || ptr.down) && st.cool <= 0) {
          st.cool = 0.2;
          st.bullets.push({ x: st.px + Math.cos(st.ang) * 16, y: st.py + Math.sin(st.ang) * 16, vx: Math.cos(st.ang) * 580, vy: Math.sin(st.ang) * 580, life: 1.2 });
        }
        for (let i = st.bullets.length - 1; i >= 0; i--) {
          const b = st.bullets[i]; b.life -= dt; b.x = (b.x + b.vx * dt + W) % W; b.y = (b.y + b.vy * dt + H) % H;
          if (b.life <= 0) st.bullets.splice(i, 1);
        }
        for (let i = st.rocks.length - 1; i >= 0; i--) {
          const r = st.rocks[i]; r.x = (r.x + r.vx * dt + W) % W; r.y = (r.y + r.vy * dt + H) % H; r.rot += r.vr * dt;
          if (st.inv <= 0 && Math.hypot(r.x - st.px, r.y - st.py) < r.r + 12) {
            st.hp--; st.inv = 1.6; boom(st.px, st.py, '#ff5b2e', 20);
            if (st.hp <= 0) { st.over = true; recordBest(st.score); toast('Hull breached — Click Restart', 'bad'); }
          }
          for (let j = st.bullets.length - 1; j >= 0; j--) {
            const b = st.bullets[j];
            if (Math.hypot(r.x - b.x, r.y - b.y) < r.r + 5) {
              st.bullets.splice(j, 1); st.rocks.splice(i, 1);
              st.score += Math.round(600 / r.r) * 10 * d.mult;
              boom(r.x, r.y, '#f1eadb', 12);
              if (r.r > 22) {
                for (let k = 0; k < 2; k++) {
                  const a = Math.random() * TAU;
                  st.rocks.push({ x: r.x, y: r.y, vx: Math.cos(a) * 140 * d.spd, vy: Math.sin(a) * 140 * d.spd, r: r.r * 0.56, rot: 0, vr: (Math.random() - 0.5) * 2 });
                }
              }
              recordBest(st.score); break;
            }
          }
        }
        if (st.rocks.length === 0) {
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * TAU;
            st.rocks.push({ x: W * 0.5 + Math.cos(a) * W * 0.4, y: H * 0.5 + Math.sin(a) * H * 0.4, vx: (Math.random() - 0.5) * 130 * d.spd, vy: (Math.random() - 0.5) * 130 * d.spd, r: 42, rot: 0, vr: 1 });
          }
        }
      } else if (mode === 'defense') {
        const cx = W * 0.5, cy = H * 0.5;
        st.ang = Math.atan2(ptr.y - cy, ptr.x - cx);
        if (keys['arrowleft'] || keys['a']) st.ang -= 3 * dt;
        if (keys['arrowright'] || keys['d']) st.ang += 3 * dt;
        st.cool -= dt; st.waveT += dt;
        if ((ptr.down || keys[' ']) && st.cool <= 0) {
          st.cool = 0.16;
          st.bullets.push({ x: cx + Math.cos(st.ang) * 64, y: cy + Math.sin(st.ang) * 64, vx: Math.cos(st.ang) * 620, vy: Math.sin(st.ang) * 620 });
        }
        st.spawnT -= dt;
        if (st.spawnT <= 0) {
          st.spawnT = Math.max(0.32, (1.15 - st.waveT * 0.015) / d.spd);
          const a = Math.random() * TAU, R = Math.max(W, H) * 0.65;
          const sp = (110 + Math.min(180, st.waveT * 3)) * d.spd;
          st.threats.push({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, vx: -Math.cos(a) * sp, vy: -Math.sin(a) * sp, r: 14 });
        }
        for (let i = st.bullets.length - 1; i >= 0; i--) {
          const b = st.bullets[i]; b.x += b.vx * dt; b.y += b.vy * dt;
          if (b.x < -30 || b.x > W + 30 || b.y < -30 || b.y > H + 30) st.bullets.splice(i, 1);
        }
        for (let i = st.threats.length - 1; i >= 0; i--) {
          const t = st.threats[i]; t.x += t.vx * dt; t.y += t.vy * dt;
          if (Math.hypot(t.x - cx, t.y - cy) < 56) {
            st.threats.splice(i, 1); st.hp--; boom(t.x, t.y, '#ff5b2e', 18);
            if (st.hp <= 0) { st.over = true; recordBest(st.score); toast('Planet shield lost — Click Restart', 'bad'); }
            continue;
          }
          for (let j = st.bullets.length - 1; j >= 0; j--) {
            const b = st.bullets[j];
            if (Math.hypot(t.x - b.x, t.y - b.y) < t.r + 6) {
              st.bullets.splice(j, 1); st.threats.splice(i, 1); st.score += 120 * d.mult;
              boom(t.x, t.y, '#46e3c8', 12); recordBest(st.score); break;
            }
          }
        }
      } else if (mode === 'runner') {
        st.speed = Math.min(720 * d.spd, st.speed + dt * 8);
        st.score += dt * 40 * d.mult;
        const spd = 380, prevY = st.py;
        if (keys['arrowup'] || keys['w']) st.py -= spd * dt;
        if (keys['arrowdown'] || keys['s']) st.py += spd * dt;
        if (keys['arrowleft'] || keys['a']) st.px -= spd * dt;
        if (keys['arrowright'] || keys['d']) st.px += spd * dt;
        if (ptr.down) { st.px += (ptr.x - st.px) * Math.min(1, dt * 10); st.py += (ptr.y - st.py) * Math.min(1, dt * 10); }
        st.px = clamp(st.px, 30, W * 0.7); st.py = clamp(st.py, 70, H - 40);
        st.bank = clamp((st.py - prevY) * 0.08, -0.45, 0.45);

        st.spawnT -= dt;
        if (st.spawnT <= 0) {
          st.spawnT = Math.max(0.22, 0.65 - (st.speed - 340) / 900);
          st.mines.push({ x: W + 30, y: 70 + Math.random() * (H - 110), r: 15 + Math.random() * 10 });
          if (Math.random() < 0.45) st.cores.push({ x: W + 30, y: 80 + Math.random() * (H - 130) });
        }
        for (let i = st.mines.length - 1; i >= 0; i--) {
          const m = st.mines[i]; m.x -= st.speed * dt;
          if (Math.hypot(m.x - st.px, m.y - st.py) < m.r + 10) {
            st.mines.splice(i, 1); st.hp--; boom(st.px, st.py, '#ff5b2e', 18);
            if (st.hp <= 0) { st.over = true; recordBest(st.score); toast('Crashed in warp — Click Restart', 'bad'); }
          } else if (m.x < -40) st.mines.splice(i, 1);
        }
        for (let i = st.cores.length - 1; i >= 0; i--) {
          const c = st.cores[i]; c.x -= st.speed * dt;
          if (Math.hypot(c.x - st.px, c.y - st.py) < 22) {
            st.cores.splice(i, 1); st.score += 200 * d.mult; boom(st.px, st.py, '#46e3c8', 12); recordBest(st.score);
          } else if (c.x < -40) st.cores.splice(i, 1);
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
          st.cool = 0.14;
          st.bullets.push({ x: st.px - 10, y: st.py - 16, vx: 0, vy: -660 });
          st.bullets.push({ x: st.px + 10, y: st.py - 16, vx: 0, vy: -660 });
        }

        const B = st.boss;
        B.x += B.vx * dt; B.ang += dt * 1.4;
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
            st.bullets.splice(i, 1); B.hp--; st.score += 50 * d.mult;
            boom(b.x, b.y, '#f0b84b', 6); recordBest(st.score);
            if (B.hp <= 0) {
              st.score += 2000 * d.mult; recordBest(st.score);
              boom(B.x, B.y, '#46e3c8', 48);
              st.over = true; toast('Dreadnought destroyed! Victory', 'warn');
            }
          } else if (b.y < -20) st.bullets.splice(i, 1);
        }
        for (let i = st.eBullets.length - 1; i >= 0; i--) {
          const b = st.eBullets[i]; b.x += b.vx * dt; b.y += b.vy * dt;
          if (Math.hypot(b.x - st.px, b.y - st.py) < 14) {
            st.eBullets.splice(i, 1); st.hp--; boom(st.px, st.py, '#ff5b2e', 16);
            if (st.hp <= 0) { st.over = true; recordBest(st.score); toast('Ship destroyed — Click Restart', 'bad'); }
          } else if (b.y > H + 20 || b.x < -20 || b.x > W + 20) st.eBullets.splice(i, 1);
        }
      } else {
        // Solar Lander
        if (keys['arrowleft'] || keys['a']) st.ang -= 2.8 * dt;
        if (keys['arrowright'] || keys['d']) st.ang += 2.8 * dt;
        st.thrust = ((keys['arrowup'] || keys['w'] || keys[' '] || ptr.down) && st.fuel > 0) ? 1 : 0;
        if (ptr.down) st.ang = Math.atan2(ptr.y - st.py, ptr.x - st.px);
        if (st.thrust) {
          st.vx += Math.cos(st.ang) * 260 * dt;
          st.vy += Math.sin(st.ang) * 260 * dt;
          st.fuel = Math.max(0, st.fuel - 16 * dt);
        }
        st.vy += 110 * d.spd * dt; // gravity
        st.px += st.vx * dt; st.py += st.vy * dt;
        if (st.px < 20) { st.px = 20; st.vx *= -0.4; }
        if (st.px > W - 20) { st.px = W - 20; st.vx *= -0.4; }
        if (st.py >= st.pad.y - 16) {
          const onPad = Math.abs(st.px - st.pad.x) < st.pad.w * 0.5;
          const speed = Math.hypot(st.vx, st.vy);
          if (onPad && speed < 95) {
            st.score += Math.round((500 + st.fuel * 10) * d.mult);
            recordBest(st.score);
            st.over = true; st.won = true;
            boom(st.px, st.py, '#46e3c8', 24);
            toast('Touchdown! Safe landing', 'warn');
          } else {
            st.over = true;
            boom(st.px, st.py, '#ff5b2e', 32);
            toast(onPad ? 'Too fast! Crashed' : 'Missed landing pad', 'bad');
          }
        }
      }
      updateHud();
    }

    // Detailed animated spaceplane with swept wings, cockpit glint, banking, and plasma exhaust
    function drawPlane(x, y, ang, bank, thrust) {
      const liv = LIVERY[save.arcadeOpts.livery] || LIVERY.ember;
      const flameLen = thrust ? (16 + Math.sin(clock * 48) * 5 + Math.random() * 5) : (8 + Math.sin(clock * 30) * 2);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.scale(1, 1 - Math.abs(bank || 0) * 0.32);

      // Twin animated plasma afterburner plumes
      [-5.5, 5.5].forEach((ey) => {
        const g = ctx.createLinearGradient(-10, ey, -10 - flameLen, ey);
        g.addColorStop(0, '#fff7d8');
        g.addColorStop(0.35, liv.accent);
        g.addColorStop(1, 'rgba(255,91,46,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-10, ey - 2.6);
        ctx.lineTo(-10 - flameLen, ey);
        ctx.lineTo(-10, ey + 2.6);
        ctx.closePath();
        ctx.fill();
      });

      // Swept main wings
      ctx.fillStyle = '#c8c0b2';
      ctx.beginPath();
      ctx.moveTo(8, 0); ctx.lineTo(-12, -17); ctx.lineTo(-15, -13); ctx.lineTo(-9, 0);
      ctx.lineTo(-15, 13); ctx.lineTo(-12, 17); ctx.closePath();
      ctx.fill();

      // Wingtip accent stripes
      ctx.fillStyle = liv.accent;
      ctx.fillRect(-13, -15, 4, 4);
      ctx.fillRect(-13, 11, 4, 4);

      // Fuselage hull
      ctx.fillStyle = '#f1eadb';
      ctx.beginPath();
      ctx.moveTo(20, 0); ctx.lineTo(-4, -7); ctx.lineTo(-12, -5);
      ctx.lineTo(-12, 5); ctx.lineTo(-4, 7); ctx.closePath();
      ctx.fill();

      // Glass cockpit canopy + teal specular glint
      ctx.fillStyle = '#101420';
      ctx.beginPath();
      ctx.ellipse(5, 0, 6.5, 3, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(70,227,200,0.85)';
      ctx.beginPath();
      ctx.ellipse(6.5, -0.8, 3, 1.1, 0, 0, TAU);
      ctx.fill();

      ctx.restore();
    }

    function drawEnemyPlane(e) {
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.fillStyle = e.kind === 'ace' ? '#ff5b2e' : '#f0b84b';
      ctx.beginPath();
      ctx.moveTo(0, e.r); ctx.lineTo(-e.r, -e.r * 0.7); ctx.lineTo(-e.r * 0.3, -e.r * 0.3);
      ctx.lineTo(e.r * 0.3, -e.r * 0.3); ctx.lineTo(e.r, -e.r * 0.7); ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0c0b14';
      ctx.beginPath(); ctx.arc(0, 2, e.r * 0.25, 0, TAU); ctx.fill();
      ctx.restore();
    }

    function render() {
      const W = window.innerWidth, H = window.innerHeight;
      const st = state;
      const liv = LIVERY[save.arcadeOpts.livery] || LIVERY.ember;
      if (!st) return;
      ctx.fillStyle = '#06070d';
      ctx.fillRect(0, 0, W, H);
      for (const s of st.stars) {
        ctx.fillStyle = 'rgba(241,234,219,' + (0.3 + s.z * 0.4).toFixed(2) + ')';
        ctx.fillRect(s.x, s.y, s.s, s.s);
      }

      if (mode === 'shooter') {
        st.pickups.forEach(p => { ctx.fillStyle = '#f0b84b'; ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, TAU); ctx.fill(); });
        st.bullets.forEach(b => { ctx.fillStyle = liv.bolt; ctx.fillRect(b.x - 2, b.y - 9, 4, 15); });
        st.eBullets.forEach(b => { ctx.fillStyle = '#ff5b2e'; ctx.beginPath(); ctx.arc(b.x, b.y, 4.5, 0, TAU); ctx.fill(); });
        st.enemies.forEach(drawEnemyPlane);
        if (!st.over) drawPlane(st.px, st.py, -Math.PI / 2 + st.bank * 0.35, st.bank, true);
      } else if (mode === 'asteroids') {
        st.bullets.forEach(b => { ctx.fillStyle = liv.bolt; ctx.beginPath(); ctx.arc(b.x, b.y, 3.5, 0, TAU); ctx.fill(); });
        st.rocks.forEach(r => {
          ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.rot);
          ctx.strokeStyle = '#b39270'; ctx.lineWidth = 2;
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * TAU, rad = r.r * (0.8 + (i % 2) * 0.25);
            if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
            else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
          }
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
      } else if (mode === 'runner') {
        st.cores.forEach(c => { ctx.fillStyle = '#46e3c8'; ctx.beginPath(); ctx.arc(c.x, c.y, 8, 0, TAU); ctx.fill(); });
        st.mines.forEach(m => { ctx.fillStyle = '#ff5b2e'; ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, TAU); ctx.fill(); });
        if (!st.over) drawPlane(st.px, st.py, st.bank * 0.35, st.bank, true);
      } else if (mode === 'boss') {
        const B = st.boss;
        ctx.save(); ctx.translate(B.x, B.y);
        ctx.strokeStyle = 'rgba(255,91,46,0.5)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, 52, B.ang, B.ang + Math.PI * 1.4); ctx.stroke();
        ctx.fillStyle = '#2a303b'; ctx.beginPath(); ctx.arc(0, 0, 42, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ff5b2e'; ctx.beginPath(); ctx.arc(0, 0, 16, 0, TAU); ctx.fill();
        ctx.restore();
        st.bullets.forEach(b => { ctx.fillStyle = liv.bolt; ctx.fillRect(b.x - 2, b.y - 9, 4, 15); });
        st.eBullets.forEach(b => { ctx.fillStyle = '#ff5b2e'; ctx.beginPath(); ctx.arc(b.x, b.y, 5, 0, TAU); ctx.fill(); });
        if (!st.over) drawPlane(st.px, st.py, -Math.PI / 2 + st.bank * 0.35, st.bank, true);
      } else {
        // Solar Lander pad + surface
        ctx.fillStyle = '#181a24'; ctx.fillRect(0, st.pad.y, W, H - st.pad.y);
        ctx.fillStyle = '#46e3c8'; ctx.fillRect(st.pad.x - st.pad.w * 0.5, st.pad.y - 4, st.pad.w, 6);
        if (!st.over || st.won) drawPlane(st.px, st.py, st.ang, 0, st.thrust);
      }

      st.parts.forEach(p => {
        ctx.globalAlpha = 1 - p.life / p.max;
        ctx.fillStyle = p.col;
        ctx.beginPath(); ctx.arc(p.x, p.y, 2.5, 0, TAU); ctx.fill();
      });
      ctx.globalAlpha = 1;
    }

    function loop(now) {
      if (!active) return;
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      clock += dt;
      step(dt);
      render();
      raf = requestAnimationFrame(loop);
    }

    function open(m) {
      active = true;
      resize();
      syncArcOptsUI();
      initMode(m || 'shooter');
      show('arcade');
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }

    function close() {
      active = false;
      cancelAnimationFrame(raf);
      show('title');
    }

    window.addEventListener('resize', () => { if (active) resize(); });
    window.addEventListener('keydown', (e) => { keys[e.key.toLowerCase()] = true; if (active && e.key === 'Escape') close(); });
    window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
    cv.addEventListener('pointerdown', (e) => { ptr.down = true; ptr.x = e.clientX; ptr.y = e.clientY; });
    cv.addEventListener('pointermove', (e) => { ptr.x = e.clientX; ptr.y = e.clientY; });
    window.addEventListener('pointerup', () => { ptr.down = false; });

    document.querySelectorAll('#arc-tabs .sec-tab[data-arc]').forEach(btn => {
      btn.onclick = () => {
        document.querySelectorAll('#arc-tabs .sec-tab[data-arc]').forEach(b => b.classList.remove('on'));
        btn.classList.add('on');
        initMode(btn.dataset.arc);
      };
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
