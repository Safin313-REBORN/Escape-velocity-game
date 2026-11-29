#!/usr/bin/env node
/* Escape Velocity — brute-force physics solver using src/sim.js.
   Proves every level is solvable and computes par (min 2). */
'use strict';

const EV = require('../src/sim.js');
const LEVELS = require('../src/levels.js');
const C = EV.C;

function hasMoving(L) {
  return L.planets.some(p => !!p.orbit) || (L.mines && L.mines.some(m => !!m.orbit));
}

function simulateShot(L, planetIdx, ang, power, dirAng, t0) {
  const s = EV.newFlight(L, planetIdx, ang, power, dirAng, t0);
  const maxSteps = Math.ceil(C.maxFlight / C.dt) + 2;
  let ev = EV.NONE;
  for (let i = 0; i < maxSteps; i++) {
    ev = EV.step(L, s, C.dt);
    if (ev !== EV.NONE) break;
  }
  return { ev, s };
}

function solveLevel(L, opts = {}) {
  EV.prepare(L);
  const moving = hasMoving(L);
  const maxDepth = opts.maxDepth || 4;
  const maxStatesPerDepth = opts.maxStates || 45;

  const angleStepDeg = moving ? 4 : 3;
  const powers = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];
  const waits = moving ? [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 7, 8, 9, 10, 11, 12] : [0];

  const startState = { planet: L.start.planet, ang: L.start.angle, t: 0, chain: [] };
  let frontier = [startState];
  const visited = new Set();
  visited.add(`${startState.planet}:${Math.round(startState.ang * 10)}:${Math.round(startState.t * 2)}`);

  for (let depth = 1; depth <= maxDepth; depth++) {
    const nextFrontier = [];
    const stepDeg = depth >= 3 ? Math.max(angleStepDeg, 4) : angleStepDeg;
    const pList = depth >= 3 ? [0.25, 0.4, 0.55, 0.7, 0.85, 1.0] : powers;
    const wList = depth >= 2 && moving ? [0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10] : waits;

    for (const st of frontier) {
      for (const w of wList) {
        const t0 = st.t + w;
        for (let deg = -84; deg <= 84; deg += stepDeg) {
          const dir = st.ang + (deg * Math.PI) / 180;
          if (!EV.canLaunch(st.ang, dir)) continue;

          for (const pwr of pList) {
            const { ev, s } = simulateShot(L, st.planet, st.ang, pwr, dir, t0);
            const shotInfo = { from: st.planet, wait: w, deg, power: pwr, t0, ft: +s.ft.toFixed(2) };

            if (ev === EV.WIN) {
              return {
                id: L.id,
                name: L.name,
                sector: L.sector,
                solvable: true,
                launches: depth,
                par: Math.max(2, depth),
                moving,
                chain: st.chain.concat([shotInfo])
              };
            }

            if (ev === EV.LAND && depth < maxDepth) {
              const landAng = EV.landAngle(L, s.hit, s);
              const key = moving
                ? `${s.hit}:${Math.round(landAng * 8)}:${Math.round(s.t * 2) % 28}`
                : `${s.hit}:${Math.round(landAng * 10)}`;
              if (!visited.has(key)) {
                visited.add(key);
                nextFrontier.push({
                  planet: s.hit,
                  ang: landAng,
                  t: s.t,
                  chain: st.chain.concat([{ ...shotInfo, landed: s.hit }])
                });
              }
            }
          }
        }
      }
    }

    // Prioritize landings closer to the goal for deeper searches
    nextFrontier.sort((a, b) => {
      const pa = EV.posAt(L.planets[a.planet], a.t, { x: 0, y: 0 });
      const pb = EV.posAt(L.planets[b.planet], b.t, { x: 0, y: 0 });
      return Math.hypot(pa.x - L.goal.x, pa.y - L.goal.y) - Math.hypot(pb.x - L.goal.x, pb.y - L.goal.y);
    });
    frontier = nextFrontier.slice(0, maxStatesPerDepth);
    if (frontier.length === 0) break;
  }

  return {
    id: L.id,
    name: L.name,
    sector: L.sector,
    solvable: false,
    launches: null,
    par: null,
    moving,
    chain: []
  };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const onlyArg = args.find(a => a.startsWith('--level='));
  const onlyId = onlyArg ? parseInt(onlyArg.split('=')[1], 10) : null;
  const targets = onlyId ? LEVELS.filter(l => l.id === onlyId) : LEVELS;

  const results = [];
  let allOk = true;
  for (const L of targets) {
    const tStart = Date.now();
    const res = solveLevel(L);
    const ms = Date.now() - tStart;
    res.ms = ms;
    results.push(res);
    if (!res.solvable) allOk = false;
    const status = res.solvable
      ? `OK  launches=${res.launches} par=${res.par} (${ms}ms)`
      : `FAIL (${ms}ms)`;
    console.log(`[${String(L.id).padStart(2, '0')}] ${L.name.padEnd(20)} ${L.sector.padEnd(7)} ${status}`);
  }

  if (args.includes('--json')) {
    console.log(JSON.stringify(results, null, 2));
  }
  process.exit(allOk ? 0 : 1);
}

module.exports = { solveLevel };
