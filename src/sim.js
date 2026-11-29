/* Escape Velocity — deterministic physics core.
   Pure JS, zero DOM dependencies. Shared between the browser game and tools/solve.js. */
(function (root) {
  'use strict';

  const C = {
    dt: 1 / 120,        // fixed simulation timestep (s)
    probeR: 7,          // probe collision radius (px)
    maxSpeed: 470,      // launch velocity at 100% power (px/s)
    crashSpeed: 240,    // max relative speed on rock contact for a safe landing
    grace: 0.3,         // seconds after launch where the origin planet is ignored
    soft2: 900,         // gravitational softening squared (px^2) to prevent singularities
    goalM: 250000,      // subtle gravitational pull of the exit wormhole
    coreR: 19,          // pickup radius for energy cores
    maxFlight: 16,      // maximum flight duration (s) before declared lost
    pad: 260            // out-of-bounds margin beyond world edges (px)
  };

  const EV = { C };

  function posAt(p, t, out) {
    if (p.orbit) {
      const q = p.orbit;
      const a = q.phase + q.w * t;
      out.x = q.cx + Math.cos(a) * q.rx;
      out.y = q.cy + Math.sin(a) * (q.ry || q.rx);
    } else {
      out.x = p.x;
      out.y = p.y;
    }
    return out;
  }

  function velAt(p, t, out) {
    if (p.orbit) {
      const q = p.orbit;
      const a = q.phase + q.w * t;
      out.x = -Math.sin(a) * q.rx * q.w;
      out.y = Math.cos(a) * (q.ry || q.rx) * q.w;
    } else {
      out.x = 0;
      out.y = 0;
    }
    return out;
  }

  EV.posAt = posAt;
  EV.velAt = velAt;

  EV.minePos = function (mn, t, out) {
    if (mn.orbit) {
      const q = mn.orbit;
      const a = q.phase + q.w * t;
      out.x = q.cx + Math.cos(a) * q.rx;
      out.y = q.cy + Math.sin(a) * (q.ry || q.rx);
    } else {
      out.x = mn.x;
      out.y = mn.y;
    }
    return out;
  };

  EV.prepare = function (L) {
    if (L._ready) return L;
    L._pos = L.planets.map(() => ({ x: 0, y: 0 }));
    L._vel = L.planets.map(() => ({ x: 0, y: 0 }));
    L._ready = true;
    return L;
  };

  // Event codes returned by step()
  EV.NONE = 0;
  EV.LAND = 1;
  EV.CRASH = 2;
  EV.WIN = 3;
  EV.LOST = 4;

  EV.newFlight = function (L, planetIdx, ang, power, dirAng, t) {
    const p = L.planets[planetIdx];
    const pp = posAt(p, t, { x: 0, y: 0 });
    const pv = velAt(p, t, { x: 0, y: 0 });
    const nx = Math.cos(ang);
    const ny = Math.sin(ang);
    const R = p.r + C.probeR + 1;
    return {
      x: pp.x + nx * R,
      y: pp.y + ny * R,
      vx: Math.cos(dirAng) * power * C.maxSpeed + pv.x,
      vy: Math.sin(dirAng) * power * C.maxSpeed + pv.y,
      t,
      ft: 0,
      from: planetIdx,
      hit: -1,
      hitMine: -1,
      newCore: -1,
      got: null,
      pcool: 0,
      tele: null
    };
  };

  // Advance simulation by one fixed step dt. Returns an event code.
  EV.step = function (L, s, dt) {
    const ps = L.planets;
    const P = L._pos;
    const V = L._vel;
    const n = ps.length;

    for (let i = 0; i < n; i++) posAt(ps[i], s.t, P[i]);

    // Softened Newtonian gravity from all bodies + faint wormhole pull
    let ax = 0;
    let ay = 0;
    for (let i = 0; i < n; i++) {
      const dx = P[i].x - s.x;
      const dy = P[i].y - s.y;
      const d2 = dx * dx + dy * dy + C.soft2;
      const k = ps[i].m / (d2 * Math.sqrt(d2));
      ax += dx * k;
      ay += dy * k;
    }
    {
      const dx = L.goal.x - s.x;
      const dy = L.goal.y - s.y;
      const d2 = dx * dx + dy * dy + C.soft2;
      const k = C.goalM / (d2 * Math.sqrt(d2));
      ax += dx * k;
      ay += dy * k;
    }

    // Symplectic Euler integration
    s.vx += ax * dt;
    s.vy += ay * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.t += dt;
    s.ft += dt;

    for (let i = 0; i < n; i++) posAt(ps[i], s.t, P[i]);

    // Portals: paired teleporters preserving velocity with 0.35s cooldown
    s.tele = null;
    const pr = L.portals;
    if (pr && pr.length) {
      s.pcool = s.pcool > 0 ? s.pcool - dt : 0;
      if (s.pcool <= 0) {
        for (let k = 0; k < pr.length; k++) {
          const q = pr[k];
          const pairs = [[q.a, q.b], [q.b, q.a]];
          for (let j = 0; j < 2; j++) {
            const a = pairs[j][0];
            const b = pairs[j][1];
            if (Math.hypot(s.x - a.x, s.y - a.y) < q.r) {
              const sp = Math.hypot(s.vx, s.vy) || 1;
              const ux = s.vx / sp;
              const uy = s.vy / sp;
              s.tele = { fx: a.x, fy: a.y, tx: b.x, ty: b.y };
              s.x = b.x + ux * (q.r + C.probeR + 4);
              s.y = b.y + uy * (q.r + C.probeR + 4);
              s.pcool = 0.35;
              k = pr.length;
              break;
            }
          }
        }
      }
    }

    // Wormhole goal check
    if (Math.hypot(s.x - L.goal.x, s.y - L.goal.y) < L.goal.r) return EV.WIN;

    // Optional energy cores
    s.newCore = -1;
    if (s.got) {
      const cs = L.cores;
      for (let k = 0; k < cs.length; k++) {
        if (!s.got[k] && Math.hypot(s.x - cs[k].x, s.y - cs[k].y) < C.coreR) {
          s.got[k] = true;
          s.newCore = k;
        }
      }
    }

    // Planet / body collisions
    for (let i = 0; i < n; i++) {
      const p = ps[i];
      const dx = s.x - P[i].x;
      const dy = s.y - P[i].y;
      const rr = p.r + C.probeR;
      const d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) continue;
      if (i === s.from && s.ft < C.grace) continue;

      s.hit = i;
      if (p.type === 'sun' || p.type === 'hole') return EV.CRASH;

      const d = Math.sqrt(d2) || 1;
      const nx = dx / d;
      const ny = dy / d;
      velAt(p, s.t, V[i]);
      const rvx = s.vx - V[i].x;
      const rvy = s.vy - V[i].y;

      // Repulsor: elastic-amplified bounce (1.7x normal component), never lethal
      if (p.type === 'repel') {
        const vn = rvx * nx + rvy * ny;
        if (vn < 0) {
          s.vx -= 1.7 * vn * nx;
          s.vy -= 1.7 * vn * ny;
        }
        s.x = P[i].x + nx * rr;
        s.y = P[i].y + ny * rr;
        s.hit = -1;
        continue;
      }

      const rel = Math.hypot(rvx, rvy);
      if (rel > C.crashSpeed) return EV.CRASH;
      return EV.LAND;
    }

    // Lethal mines (static or orbiting)
    const mines = L.mines;
    if (mines) {
      for (let k = 0; k < mines.length; k++) {
        const mn = mines[k];
        let mx = mn.x;
        let my = mn.y;
        if (mn.orbit) {
          const q = mn.orbit;
          const a = q.phase + q.w * s.t;
          mx = q.cx + Math.cos(a) * q.rx;
          my = q.cy + Math.sin(a) * (q.ry || q.rx);
        }
        const ddx = s.x - mx;
        const ddy = s.y - my;
        const rr = mn.r + C.probeR - 2;
        if (ddx * ddx + ddy * ddy < rr * rr) {
          s.hit = -2;
          s.hitMine = k;
          return EV.CRASH;
        }
      }
    }

    // Out-of-bounds or flight timeout
    if (s.x < -C.pad || s.x > L.world.w + C.pad || s.y < -C.pad || s.y > L.world.h + C.pad) return EV.LOST;
    if (s.ft > C.maxFlight) return EV.LOST;

    return EV.NONE;
  };

  EV.landAngle = function (L, idx, s) {
    const P = posAt(L.planets[idx], s.t, { x: 0, y: 0 });
    return Math.atan2(s.y - P.y, s.x - P.x);
  };

  // Run identical simulation steps for the live aim trajectory preview
  EV.predict = function (L, planetIdx, ang, power, dirAng, t, steps, stride) {
    const s = EV.newFlight(L, planetIdx, ang, power, dirAng, t);
    const pts = [s.x, s.y];
    let end = EV.NONE;
    for (let i = 1; i <= steps; i++) {
      end = EV.step(L, s, C.dt);
      if (end !== EV.NONE) {
        pts.push(s.x, s.y);
        break;
      }
      if (i % stride === 0) pts.push(s.x, s.y);
    }
    return { pts, end, hit: s.hit };
  };

  // Launch vector must point outward from the surface normal (dot > 0.05)
  EV.canLaunch = function (ang, dirAng) {
    return Math.cos(ang) * Math.cos(dirAng) + Math.sin(ang) * Math.sin(dirAng) > 0.05;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = EV;
  else root.EV = EV;
})(typeof window !== 'undefined' ? window : globalThis);
