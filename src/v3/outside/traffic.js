// Parked cars and AI traffic for the outside scene. Every car except the one you drive is an instance of one of two InstancedMeshes
// (tinted body parts, untinted trim), so any number of cars costs two draw calls. Traffic follows the road graph in right-hand lanes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NODES, EDGES, NX, RWX, RWZ, LANE, rampHeight, isHor, isBlv, crossHalf, laneOffsets } from './city.js';
import { glow } from './glow.js';

export { LANE };
export const PARK = 4.0; // lateral offsets from a road centre line (ramps sit inside 2.5, lamps stand at 5.2); the boulevard has its own lanes (city.js)
export const CAP = { high: { traffic: 9, parked: 8 }, medium: { traffic: 6, parked: 6 }, low: { traffic: 3, parked: 4 } };
const TINTS = ['#d6453a', '#2fb5a8', '#3f6fd8', '#8a63d2', '#f6e3b0', '#e8a23a', '#6a7280', '#4aa35a', '#d96ba0'];
const nb = Array.from({ length: NODES.length }, () => []);
for (const [a, b] of EDGES) { nb[a].push(b); nb[b].push(a); }
const seg = (a, b) => { const dx = NODES[b][0] - NODES[a][0], dz = NODES[b][1] - NODES[a][1], l = Math.hypot(dx, dz); return { ax: NODES[a][0], az: NODES[a][1], dx: dx / l, dz: dz / l, len: l }; };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const lanePt = (sg, s, off) => [sg.ax + sg.dx * s - sg.dz * off, sg.az + sg.dz * s + sg.dx * off]; // right of travel is (-dz, dx)
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];

// Parking spots on the right-hand side of random road stretches, clear of junctions, lamps and each other.
export function pickParked(level, lampPos, r, keep) {
  const out = [];
  for (let k = 0; k < 400 && out.length < CAP[level].parked; k++) {
    let [a, b] = pick(r, EDGES); if (r() < 0.5) [a, b] = [b, a];
    if (isBlv(a, b)) continue; // the boulevard's lanes stay clear
    const sg = seg(a, b), s = 16 + r() * (sg.len - 32), [x, z] = lanePt(sg, s, PARK);
    if (lampPos.some(([lx, lz]) => Math.hypot(x - lx, z - lz) < 3.4) || out.some((q) => Math.hypot(x - q.x, z - q.z) < 8) || Math.hypot(x - keep.x, z - keep.z) < 9) continue;
    out.push({ x, z, h: Math.atan2(sg.dx, sg.dz) });
  }
  return out;
}

// The detailed car, flattened: body parts get white vertex colours (tinted per instance), everything else keeps its colour.
function bakeCar(car, bodyMat) {
  car.updateMatrixWorld(true);
  const body = [], trim = [], c = new THREE.Color();
  car.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const isBody = o.material === bodyMat; c.set(isBody ? '#ffffff' : o.material.color);
    const col = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < col.length; i += 3) c.toArray(col, i);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); (isBody ? body : trim).push(g);
  });
  return { body: mergeGeometries(body, false), trim: mergeGeometries(trim, false) };
}

export function createVehicles({ scene, level, C, parked, own, r, collide, onHonk }) {
  const baked = bakeCar(C.car, C.body), cap = 1 + parked.length + CAP[level].traffic;
  const bodyMesh = new THREE.InstancedMesh(baked.body, glow(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.3), cap);
  const trimMesh = new THREE.InstancedMesh(baked.trim, glow(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.25), cap);
  for (const m of [bodyMesh, trimMesh]) { m.frustumCulled = false; m.count = 0; scene.add(m); }
  // Light pools on the road, one additive textured quad per moving car (two draw calls for all cars): a warm pool ahead, a red glow behind that brightens on the brakes.
  const poolTex = (rgb, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(0.4, `rgba(${rgb},0.3)`); g.addColorStop(1, `rgba(${rgb},0)`); x.setTransform(1, 0, 0, h / w, 0, 0); x.fillStyle = g; x.fillRect(0, 0, w, w); return new THREE.CanvasTexture(c); };
  const padMat = (rgb, w, h) => new THREE.MeshBasicMaterial({ map: poolTex(rgb, w, h), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const headPool = new THREE.InstancedMesh(new THREE.PlaneGeometry(4.4, 12).rotateX(-Math.PI / 2).translate(0, 0, 8.5), padMat('255,236,190', 64, 128), cap);
  const tailPool = new THREE.InstancedMesh(new THREE.PlaneGeometry(4, 4).rotateX(-Math.PI / 2).translate(0, 0, -2.8), padMat('255,60,30', 64, 64), cap);
  for (const m of [headPool, tailPool]) { m.frustumCulled = false; m.count = 0; m.renderOrder = 2; scene.add(m); }
  const list = [], o = new THREE.Object3D(), col = new THREE.Color();
  const add = (role, x, z, h, color) => { const v = { role, x, z, h, y: 0, color, driven: false, v: 0, a: -1, b: -1, ln: LANE, nln: LANE, next: -1, wait: 0, ghost: 0, jacked: false, vx: 0, vz: 0, stun: 0, blk: 0, honked: false, nh: 0, id: list.length }; list.push(v); return v; };
  const ownV = add('own', own.x, own.z, own.h, own.color);
  parked.forEach((p) => add('parked', p.x, p.z, p.h, pick(r, TINTS)));
  const place = (v, far) => { // put a traffic car on a random road stretch, away from junctions and from `far` (x, z, min distance)
    for (let k = 0; k < 60; k++) {
      let [a, b] = pick(r, EDGES); if (r() < 0.5) [a, b] = [b, a];
      const sg = seg(a, b), s = 14 + r() * (sg.len - 28), ln = pick(r, laneOffsets(a, b)), [x, z] = lanePt(sg, s, ln);
      if (far && Math.hypot(x - far.x, z - far.z) < far.d) continue;
      if (list.some((q) => q !== v && q.role === 'traffic' && Math.hypot(x - q.x, z - q.z) < 12)) continue;
      Object.assign(v, { role: 'traffic', x, z, h: Math.atan2(sg.dx, sg.dz), a, b, ln, nln: ln, next: -1, v: 0, wait: 0, blk: 0, honked: false, ghost: 0, jacked: false, driven: false, vx: 0, vz: 0, stun: 0 }); return true;
    }
    return false;
  };
  for (let i = 0; i < CAP[level].traffic; i++) { const v = add('traffic', 0, 0, 0, pick(r, TINTS)); place(v, { x: own.x, z: own.z, d: 40 }); v.v = 5; }
  list.forEach((v, i) => { bodyMesh.setColorAt(i, col.set(v.color)); }); bodyMesh.instanceColor.needsUpdate = true;
  let off = false, honks = 0, pref = null, pending = 0, respawnT = 0, colorKey = list.map((v) => v.color).join();
  const sg = (v) => seg(v.a, v.b);

  function stepTraffic(v, dt, ob) {
    const g = sg(v); let s = (v.x - g.ax) * g.dx + (v.z - g.az) * g.dz;
    if (v.next < 0 && s > g.len - 16) { const opts = nb[v.b].filter((n) => n !== v.a); v.next = opts.length ? pick(r, opts) : v.a; v.nln = pick(r, laneOffsets(v.b, v.next)); }
    // Onto the next road once past the junction centre (a right turn never gets past it along the old road, so also switch once the car is beside it and ahead on the new one).
    if (v.next >= 0) { const g2 = seg(v.b, v.next); if (s > g.len || (s > g.len - 3 && (v.x - g2.ax) * g2.dx + (v.z - g2.az) * g2.dz > 0)) { v.a = v.b; v.b = v.next; v.next = -1; v.ln = v.nln; return stepTraffic(v, dt, ob); } }
    const L = 5 + v.v * 0.5, ts = s + L; let tx, tz;
    if (ts <= g.len || v.next < 0) [tx, tz] = lanePt(g, ts, v.ln); else [tx, tz] = lanePt(seg(v.b, v.next), ts - g.len, v.nln);
    const dh = wrap(Math.atan2(tx - v.x, tz - v.z) - v.h); v.h += Math.max(-2.2, Math.min(2.2, dh * 4)) * dt;
    const fx = Math.sin(v.h), fz = Math.cos(v.h); let vObs = 99, byCar = false; v.why = 0;
    for (const q of ob) { // the car, person or player ahead in this lane: stop `gap` metres short of it (car length plus clearance)
      if (q === v || (q.cardrv && v.ghost > 0)) continue;
      const rx = q.x - v.x, rz = q.z - v.z, df = rx * fx + rz * fz, dl = rx * -fz + rz * fx;
      if (df > 0 && df < 20 && Math.abs(dl) < q.w) { const lim = Math.sqrt(Math.max(0, df - q.gap) * 12); if (lim < vObs) { vObs = lim; byCar = !!q.cardrv; v.why = q.cardrv ? 10 + q.ref.id : 2; } }
    }
    // Junctions: wait on the stop line (8 m short of the centre) while something is in the box, or a car on another arm is nearer the centre.
    const dn = g.len - s, sd = crossHalf(v.b, isHor(v.a, v.b)) + 2; // the stop line is just short of the crossing road
    if (dn > sd - 0.5 && dn < sd + 16 && v.ghost <= 0) {
      const [nx, nz] = NODES[v.b], bw = RWX[v.b % NX] / 2 + 1, bh = RWZ[(v.b / NX) | 0] / 2 + 1; let hold = 0;
      for (const q of ob) {
        if (q.ref === v) continue;
        if (Math.abs(q.x - nx) < bw && Math.abs(q.z - nz) < bh) hold = Math.max(hold, q.ref ? 2 : 1);
        else if (q.ref && q.ref.b === v.b && q.ref.a !== v.a) { const g2 = seg(q.ref.a, q.ref.b), d2 = g2.len - ((q.x - g2.ax) * g2.dx + (q.z - g2.az) * g2.dz); if (d2 < 24 && (d2 < dn - 0.5 || (d2 <= dn + 0.5 && q.ref.id < v.id))) hold = Math.max(hold, 2); }
      }
      if (hold) { const lim = Math.sqrt(Math.max(0, dn - sd) * 12); if (lim < vObs) { vObs = lim; byCar = hold === 2; v.why = 100 + hold; } }
    }
    const vt = Math.min(8.5 * (1 - 0.55 * Math.min(1, Math.abs(dh))), vObs);
    const pv = v.v; v.v += Math.max(-10 * dt, Math.min(3.5 * dt, vt - v.v)); v.brk = v.v < 0.6 || v.v < pv - 0.02;
    if (v.v < 0.2 && vObs < 1 && byCar) { if ((v.wait += dt) > 20) { v.ghost = 3; v.wait = 0; } } else v.wait = 0;
    // Blocked for more than 2 s: one honk, if the player is within 25 m.
    if (v.v < 0.3 && vObs < 1.2) { if ((v.blk += dt) > 2 && !v.honked && pref && Math.hypot(v.x - pref.x, v.z - pref.z) < 25) { v.honked = true; honks++; v.nh++; onHonk?.(v); } } else if (v.v > 1) { v.blk = 0; v.honked = false; }
    if (v.ghost > 0) v.ghost -= dt;
    v.x += fx * v.v * dt; v.z += fz * v.v * dt;
  }

  return {
    list, ownV,
    // Test hook: traffic cars vanish and stop mattering, so scripted drives are not blocked by them.
    hideTraffic(on) { off = !!on; },
    honkCount: () => honks,
    moving: () => (off ? [] : list.filter((v) => v.role === 'traffic')), // traffic that exists, for pedestrians
    // Test hook: puts traffic car v on the right-hand lane at (x, z) heading h (a road direction), stopped. False if that is not a lane point.
    putTraffic(v, x, z, h) {
      for (const [p, q] of EDGES) for (const [a, b] of [[p, q], [q, p]]) {
        const g = seg(a, b); if (Math.abs(wrap(Math.atan2(g.dx, g.dz) - h)) > 0.1) continue;
        const s = (x - g.ax) * g.dx + (z - g.az) * g.dz, off = -(x - g.ax) * g.dz + (z - g.az) * g.dx;
        const ln = laneOffsets(a, b).find((q) => Math.abs(off - q) < 0.6);
        if (s > 0 && s < g.len && ln !== undefined) { Object.assign(v, { x, z, h, a, b, ln, nln: ln, next: -1, v: 0, wait: 0, ghost: 0, blk: 0, honked: false, stun: 0, vx: 0, vz: 0 }); return true; }
      }
      return false;
    },
    traffic: () => list.filter((v) => v.role === 'traffic'),
    nearest(x, z, rad) { let best = null, bd = rad; for (const v of list) { if (v.driven || v.jacked || (off && v.role === 'traffic')) continue; const d = Math.hypot(v.x - x, v.z - z); if (d < bd) { bd = d; best = v; } } return best; },
    setColor(v, hex) { v.color = hex; },
    // Traffic AI and the instance matrices. `drv` is the driven car's state (or null), `walker` the player on foot (or null).
    step(dt, drv, walker) {
      const ob = []; pref = drv || walker;
      for (const v of list) if (v.role === 'traffic' && !off) ob.push({ x: v.x, z: v.z, w: 2.0, gap: 6.4, cardrv: true, ref: v });
      if (drv) ob.push({ x: drv.x + Math.sin(drv.h) * 0.8, z: drv.z + Math.cos(drv.h) * 0.8, w: 2.3, gap: 5.6 }); else if (walker) ob.push({ x: walker.x, z: walker.z, w: 1.9, gap: 3.4 });
      for (const v of list) if (v.role === 'traffic' && !off && !v.driven && !v.jacked && !(v.stun > 0)) { const me = ob.find((q) => q.ref === v); stepTraffic(v, dt, ob.filter((q) => q !== me)); }
      for (const v of list) { // cars the player has shoved slide on and settle; a hit traffic car waits a moment before driving on
        if (v.stun > 0) v.stun -= dt;
        if (v.vx || v.vz) {
          v.x += v.vx * dt; v.z += v.vz * dt; const f = Math.exp(-2.8 * dt); v.vx *= f; v.vz *= f; collide?.(v);
          if (Math.hypot(v.vx, v.vz) < 0.05) v.vx = v.vz = 0;
        }
      }
      if (pending > 0 && (respawnT -= dt) <= 0) { // a jacked car is replaced by a parked one, far from the player
        const ref = drv || walker, cand = list.filter((v) => v.role === 'parked' && !v.driven && Math.hypot(v.x - ref.x, v.z - ref.z) > 60).sort((p, q) => Math.hypot(q.x - ref.x, q.z - ref.z) - Math.hypot(p.x - ref.x, p.z - ref.z))[0];
        if (cand && place(cand, { x: ref.x, z: ref.z, d: 60 })) { cand.v = 5; pending--; } respawnT = 3;
      }
      let n = 0, m = 0;
      for (const v of list) {
        if (v.role === 'traffic' && !off && !v.driven && !v.jacked) {
          o.position.set(v.x, v.y + 0.07, v.z); o.rotation.set(0, v.h, 0); o.scale.setScalar(1); o.updateMatrix(); headPool.setMatrixAt(m, o.matrix); tailPool.setMatrixAt(m, o.matrix);
          headPool.setColorAt(m, col.setScalar(0.8)); tailPool.setColorAt(m, col.setScalar(v.brk || v.stun > 0 ? 1.8 : 0.6)); m++;
        }
      }
      headPool.count = tailPool.count = m; headPool.instanceMatrix.needsUpdate = tailPool.instanceMatrix.needsUpdate = true; headPool.instanceColor && (headPool.instanceColor.needsUpdate = tailPool.instanceColor.needsUpdate = true);
      for (const v of list) {
        if (v.driven || (off && v.role === 'traffic')) { o.position.set(0, -50, 0); o.scale.setScalar(0.0001); } else { v.y = v.role === 'traffic' ? rampHeight(v.x, v.z) : 0; o.position.set(v.x, v.y, v.z); o.scale.setScalar(1); }
        o.rotation.set(0, v.h, 0); o.updateMatrix(); bodyMesh.setMatrixAt(n, o.matrix); trimMesh.setMatrixAt(n, o.matrix); n++;
      }
      bodyMesh.count = trimMesh.count = n; bodyMesh.instanceMatrix.needsUpdate = trimMesh.instanceMatrix.needsUpdate = true;
      const key = list.map((v) => v.color).join(); if (key !== colorKey) { colorKey = key; list.forEach((v, i) => bodyMesh.setColorAt(i, col.set(v.color))); bodyMesh.instanceColor.needsUpdate = true; }
    },
    // Called when the player takes a traffic car: it stops, and the city replaces it a few seconds later.
    jack(v) { v.jacked = true; v.v = 0; pending++; respawnT = 6; },
    park(v) { v.role = 'parked'; v.jacked = false; v.v = 0; },
    // The driven car against every other car: two circles each, equal mass, so they swap momentum (restitution 0.2). A traffic car stops for ~1.8 s.
    // Returns the hardest closing speed.
    bump(st) {
      let worst = 0; const fx = Math.sin(st.h), fz = Math.cos(st.h);
      for (const v of list) {
        if (v.driven || (off && v.role === 'traffic')) continue;
        for (const k of [-1, 1]) for (const j of [-1, 1]) {
          const cx = v.x + Math.sin(v.h) * k * 0.95, cz = v.z + Math.cos(v.h) * k * 0.95, px = st.x + fx * j * 0.95, pz = st.z + fz * j * 0.95;
          const dx = px - cx, dz = pz - cz, d = Math.hypot(dx, dz); if (d >= 2.0 || d < 1e-6) continue;
          const nx = dx / d, nz = dz / d, pen = 2.0 - d;
          st.x += nx * pen * 0.5; st.z += nz * pen * 0.5; v.x -= nx * pen * 0.5; v.z -= nz * pen * 0.5;
          const rv = (st.vx - v.vx) * nx + (st.vz - v.vz) * nz;
          if (rv < 0) { const q = -1.2 * rv / 2; st.vx += q * nx; st.vz += q * nz; v.vx -= q * nx; v.vz -= q * nz; worst = Math.max(worst, -rv); if (v.role === 'traffic') { v.stun = 1.8; v.v = 0; } }
        }
      }
      return worst;
    },
    // Keeps a circle (a person on foot) out of every other car. Each car counts as two circles along its length.
    pushOut(st, R, kb = 1.5, damp = 0.7) {
      let hit = false;
      for (const v of list) {
        if (v.driven || v === st.ref || (off && v.role === 'traffic')) continue;
        for (const k of [-1, 1]) {
          const cx = v.x + Math.sin(v.h) * k * 0.95, cz = v.z + Math.cos(v.h) * k * 0.95, dx = st.x - cx, dz = st.z - cz, d = Math.hypot(dx, dz), m = R + 1.0;
          if (d >= m || d < 1e-6) continue;
          const nx = dx / d, nz = dz / d; st.x = cx + nx * m; st.z = cz + nz * m; hit = true;
          const vn = (st.vx || 0) * nx + (st.vz || 0) * nz; if (vn < 0) { st.vx -= kb * vn * nx; st.vz -= kb * vn * nz; st.vx *= damp; st.vz *= damp; }
        }
      }
      return hit;
    },
    info() { return list.map((v) => ({ role: v.role, x: v.x, z: v.z, h: v.h, v: v.v, driven: v.driven, jacked: v.jacked, color: v.color })); },
    dispose() { for (const m of [bodyMesh, trimMesh, headPool, tailPool]) { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); m.dispose(); } },
  };
}
