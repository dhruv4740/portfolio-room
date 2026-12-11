// Pedestrians for the outside scene. They walk loops along the kerb of each block, get knocked over by the player's car (and get back up),
// and a carjacked driver waves, then runs off. Every pedestrian is one SkinnedMesh, so the count per tier is the draw-call cost.
import * as THREE from 'three';
import { Actor, CAST } from './characters.js';
import { BLOCKS } from './city.js';

export const PED_CAP = { high: 14, medium: 9, low: 4 };
// A walking loop round every block, 0.4 m from the lamp poles on the road side of the kerb (half sizes hw, hd, length per).
const LOOPS = BLOCKS.map((b) => { const hw = b.w / 2 + 0.4, hd = b.d / 2 + 0.4; return { cx: b.cx, cz: b.cz, hw, hd, per: 4 * (hw + hd) }; });
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const HIDE = 95, RUNSP = 4.5, NEAR_FAST = 8, FAST = 8, SEE_HIT = 12, CALM = 4; // a fast car within 8 m, or a hit within 12 m, makes people run for 4 s

// Point on a block's loop at distance u, going clockwise seen from above (east along the north side first).
function onLoop(lp, u) {
  const { hw, hd, per } = lp; u = ((u % per) + per) % per; const a = 2 * hw, b = 2 * hd;
  const [x, z, h] = u < a ? [-hw + u, -hd, Math.PI / 2] : u < a + b ? [hw, -hd + (u - a), 0] : u < 2 * a + b ? [hw - (u - a - b), hd, -Math.PI / 2] : [-hw, hd - (u - 2 * a - b), Math.PI];
  return { x: lp.cx + x, z: lp.cz + z, h };
}
function nearestU(lp, x, z) {
  const px = x - lp.cx, pz = z - lp.cz, { hw, hd } = lp, a = 2 * hw, b = 2 * hd; let best = 1e9, u = 0;
  [[-hw, -hd, 1, 0, a, 0], [hw, -hd, 0, 1, b, a], [hw, hd, -1, 0, a, a + b], [-hw, hd, 0, -1, b, 2 * a + b]].forEach(([ax, az, dx, dz, len, base]) => {
    const t = Math.max(0, Math.min(len, (px - ax) * dx + (pz - az) * dz)), d = Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
    if (d < best) { best = d; u = base + t; }
  });
  return u;
}
const loopDist = (lp, x, z) => { const q = onLoop(lp, nearestU(lp, x, z)); return Math.hypot(q.x - x, q.z - z); };
const nearLoop = (x, z) => LOOPS.reduce((m, n) => (loopDist(n, x, z) < loopDist(m, x, z) ? n : m));

export function createPeds({ scene, cast, level, collide, poles, r }) {
  const peds = [], ids = CAST[level], tint = new THREE.Color();
  for (let i = 0; i < PED_CAP[level]; i++) {
    const a = new Actor(cast, ids[i % ids.length], { tint: tint.setHSL(r(), 0.4, 0.8).getHex() });
    a.holder.visible = false; scene.add(a.holder);
    peds.push({ a, lp: LOOPS[0], u: 0, dir: 1, speed: 1.35 + r() * 0.4, state: 'walk', x: 0, z: 0, h: 0, vx: 0, vz: 0, t: 0, jack: false, spd: 0, cool: 0, scare: 0, sx: 0, sz: 0, ox: 0, oz: 0 });
  }
  const put = (p, f, dmin, dmax) => {
    for (let k = 0; k < 40; k++) {
      const lp = LOOPS[Math.floor(r() * LOOPS.length)], u = r() * lp.per, q = onLoop(lp, u), d = Math.hypot(q.x - f.x, q.z - f.z);
      if (d < dmin || d > dmax) continue;
      const dir = r() < 0.5 ? 1 : -1; Object.assign(p, { lp, u, dir, x: q.x, z: q.z, h: dir > 0 ? q.h : q.h + Math.PI, state: 'walk', vx: 0, vz: 0, jack: false, t: 0 }); p.a.busy = 0; p.a.holder.position.set(p.x, 0, p.z); p.a.holder.rotation.y = p.h; p.a.holder.visible = d < HIDE; return true;
    }
    return false;
  };
  let sweep = 0;
  // Run away from (tx, tz) along the kerb loop, in the direction that increases the distance. The timer refreshes while the threat is still close.
  const scareFrom = (p, tx, tz) => {
    if (p.scare <= 0) { const a = onLoop(p.lp, p.u), b = onLoop(p.lp, p.u + 1); p.dir = (b.x - a.x) * (p.x - tx) + (b.z - a.z) * (p.z - tz) >= 0 ? 1 : -1; }
    p.scare = CALM;
  };
  const thr = [];
  // Lamp posts stand 0.4 m past the kerb loop, so a walker brushes them. Near one, the body (not the physics position) steps out round it on the road side and back, smoothly.
  const lampSide = (p, dt) => {
    let wx = 0, wz = 0;
    if (poles && p.state === 'walk') {
      const q = onLoop(p.lp, p.u), tx = Math.sin(q.h), tz = Math.cos(q.h);
      for (let n = 0; n < poles.pos.length; n++) {
        const lx = poles.pos[n][0] - p.x; if (lx > 1.8 || lx < -1.8 || poles.down[n]) continue;
        const lz = poles.pos[n][1] - p.z, al = lx * tx + lz * tz, gx = lx - al * tx, gz = lz - al * tz, g = Math.hypot(gx, gz);
        if (g < 0.2 || g > 0.9) continue;
        const t = Math.max(0, Math.min(1, (1.7 - Math.abs(al)) / 0.9)), w = (g + 0.55) * t * t * (3 - 2 * t); // full step-out by 0.8 m before the pole, so the body never crosses its line close to it
        if (w * w > wx * wx + wz * wz) { wx = gx / g * w; wz = gz / g * w; }
      }
    }
    const k = Math.min(1, dt * 10); p.ox += (wx - p.ox) * k; p.oz += (wz - p.oz) * k;
  };
  const move = (p, tx, tz, sp, dt) => {
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz) || 1, st = Math.min(d, sp * dt);
    p.x += dx / d * st; p.z += dz / d * st; p.h += wrap(Math.atan2(dx, dz) - p.h) * Math.min(1, dt * 8);
  };
  return {
    peds,
    scatter(f, dmin = 12, dmax = 80) { peds.forEach((p) => { if (!put(p, f, dmin, dmax)) put(p, f, 0, 1e9); }); },
    // f is the player (x, z); car is the driven car's state or null.
    update(dt, f, car, others) {
      thr.length = 0; if (car && Math.hypot(car.vx, car.vz) > FAST) thr.push(car); if (others) for (const o of others) if (o.v > 11) thr.push(o); // cruising traffic (8.5 m/s) does not scare anyone
      if (++sweep % 20 === 0) { const p = peds[(sweep / 20) % peds.length | 0]; if (p.state === 'walk' && Math.hypot(p.x - f.x, p.z - f.z) > 105) put(p, f, 25, 85); }
      for (const p of peds) {
        const dist = Math.hypot(p.x - f.x, p.z - f.z), show = dist < HIDE; p.a.holder.visible = show;
        if (!show) continue;
        p.cool -= dt; let sp = 0;
        if (p.state === 'walk') {
          if (!p.noScare) for (const t of thr) if (Math.abs(t.x - p.x) < NEAR_FAST && Math.abs(t.z - p.z) < NEAR_FAST && Math.hypot(t.x - p.x, t.z - p.z) < NEAR_FAST) scareFrom(p, t.x, t.z);
          const tgt = onLoop(p.lp, p.u + p.dir * 1.0), run = p.scare > 0; p.scare -= dt;
          const x0 = p.x, z0 = p.z; move(p, tgt.x, tgt.z, run ? RUNSP : p.speed, dt); sp = Math.hypot(p.x - x0, p.z - z0) / dt; p.u = nearestU(p.lp, p.x, p.z);
        } else if (p.state === 'hit') {
          p.x += p.vx * dt; p.z += p.vz * dt; const f2 = Math.exp(-2.4 * dt); p.vx *= f2; p.vz *= f2; collide(p, 0.38);
          if ((p.t -= dt) <= 0) { p.state = 'walk'; p.u = nearestU(p.lp, p.x, p.z); p.scare = 0; scareFrom(p, p.sx, p.sz); } // gets up and runs
        } else if (p.state === 'wave') {
          if (p.a.busy <= 0) { p.state = 'flee'; p.t = 6; }
        } else if (p.state === 'flee') {
          const x0 = p.x, z0 = p.z; p.x += Math.sin(p.fh) * 5.2 * dt; p.z += Math.cos(p.fh) * 5.2 * dt; p.vx = p.vz = 0; collide(p, 0.38);
          p.h += wrap(p.fh - p.h) * Math.min(1, dt * 10); sp = Math.hypot(p.x - x0, p.z - z0) / dt;
          if ((p.t -= dt) <= 0) { p.state = 'walk'; p.u = nearestU(p.lp, p.x, p.z); p.jack = false; }
        }
        if (car && car.y < 1.5 && (p.state === 'walk' || p.state === 'hit')) { // the car never passes through a person: slow = stumble, fast = rolled several metres
          const cs = Math.hypot(car.vx, car.vz);
          // The car is a capsule 1.9 m long; a person is pushed out of it from the nearest point on its axis.
          const fx = Math.sin(car.h), fz = Math.cos(car.h), t = Math.max(-0.95, Math.min(0.95, (p.x - car.x) * fx + (p.z - car.z) * fz));
          const cx = car.x + fx * t, cz = car.z + fz * t, dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz), m = 1.35;
          if (d < m) {
            let nx = dx / (d || 1), nz = dz / (d || 1);
            if (d < 0.05) { const side = (p.vx * fz - p.vz * fx) >= 0 ? 1 : -1; nx = fz * side; nz = -fx * side; }
            p.x = cx + nx * m; p.z = cz + nz * m;
            if (p.state === 'walk' && p.cool <= 0 && cs > 0.8) {
              const kb = Math.max(2.5, cs * 0.9);
              p.state = 'hit'; p.noScare = false; p.t = p.a.play(cs > 7 ? 'Roll' : 'HitRecieve') + 0.5; p.vx = (car.vx / cs) * kb + nx; p.vz = (car.vz / cs) * kb + nz; p.h = Math.atan2(-car.vx, -car.vz); p.cool = 3; p.sx = car.x; p.sz = car.z;
              for (const q of peds) if (q !== p && q.state === 'walk' && q.a.holder.visible && Math.hypot(q.x - p.x, q.z - p.z) < SEE_HIT) scareFrom(q, p.x, p.z);
              car.vx *= 0.93; car.vz *= 0.93;
            }
          }
          collide(p, 0.38);
        }
        p.spd += (sp - p.spd) * Math.min(1, dt * 8); lampSide(p, dt);
        p.a.holder.position.set(p.x + p.ox, 0, p.z + p.oz); p.a.holder.rotation.y = p.h; p.a.update(dt, p.state === 'flee' ? Math.max(p.spd, 4) : p.spd);
      }
    },
    // The nearest walking pedestrian to a car steps out: waves, then runs away from it.
    spawnDriver(veh, toward) {
      let best = null, bd = -1; for (const p of peds) if (p.state === 'walk') { const d = Math.hypot(p.x - veh.x, p.z - veh.z); if (d > bd) { bd = d; best = p; } }
      if (!best) return null;
      const lx = Math.cos(veh.h), lz = -Math.sin(veh.h);
      Object.assign(best, { x: veh.x + lx * 1.9, z: veh.z + lz * 1.9, vx: 0, vz: 0, state: 'wave', jack: true, scare: 0, fh: Math.atan2(lx * 0.45 - Math.sin(veh.h), lz * 0.45 - Math.cos(veh.h)), t: 0, spd: 0 });
      best.h = Math.atan2(toward.x - best.x, toward.z - best.z); best.lp = nearLoop(best.x, best.z);
      best.a.holder.visible = true; best.a.play('Wave'); return best;
    },
    // Test hook: a walking pedestrian on a straight stretch, and the car 7 m west of them on the road, moving east at them.
    rigHit(car, scared = false) {
      const i = peds.findIndex((p) => p.state === 'walk'); if (i < 0) return -1;
      const p = peds[i], X = -30, Z = 29.5;
      p.lp = nearLoop(X, Z); p.u = nearestU(p.lp, X, Z);
      Object.assign(p, { x: X, z: Z, cool: 0, scare: 0, noScare: !scared }); p.a.holder.visible = true;
      Object.assign(car, { x: X - 7, z: Z, h: Math.PI / 2, vx: 9, vz: 0, steer: 0, y: 0, vy: 0, air: false });
      return i;
    },
    // Test hook: puts pedestrian i on the kerb loop nearest (x, z), walking (or running) in direction dir.
    stage(i, x, z, dir, run) {
      const p = peds[i]; if (!p) return false;
      p.lp = nearLoop(x, z); p.u = nearestU(p.lp, x, z);
      const q = onLoop(p.lp, p.u), t = onLoop(p.lp, p.u + dir);
      Object.assign(p, { x: q.x, z: q.z, dir, state: 'walk', scare: run ? 600 : 0, noScare: true, cool: 0, vx: 0, vz: 0, h: Math.atan2(t.x - q.x, t.z - q.z) }); p.a.busy = 0; p.a.holder.visible = true; return true;
    },
    info() { return peds.map((p) => ({ x: p.x, z: p.z, ox: p.ox, oz: p.oz, h: p.h, state: p.state, clip: p.a.clip, id: p.a.id, visible: p.a.holder.visible, jack: p.jack, scare: p.scare, spd: p.spd })); },
    dispose() { peds.forEach((p) => { scene.remove(p.a.holder); p.a.dispose(); }); },
  };
}
