// Ramps and knockable props for the outside scene. Ramps are one instanced mesh; each prop type is one instanced mesh.
import * as THREE from 'three';
import { NODES, EDGES, isBlv, DISTRICTS, RAMP, RAMPS } from './city.js';

const rand = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const TYPES = [
  { id: 'cone', geo: () => new THREE.ConeGeometry(0.35, 0.8, 8), h: 0.4, color: '#ff7a1a', n: 20 },
  { id: 'bin', geo: () => new THREE.CylinderGeometry(0.4, 0.34, 0.9, 8), h: 0.45, color: '#3f7a5c', n: 18 },
  { id: 'hydrant', geo: () => new THREE.CylinderGeometry(0.24, 0.3, 0.8, 8), h: 0.4, color: '#d33a2c', n: 10 },
  { id: 'barrier', geo: () => new THREE.BoxGeometry(1.6, 0.7, 0.3), h: 0.35, color: '#eae6d8', n: 8 },
];
const G = 20, RESET_S = 30, FAR = 110;

export function buildPlay({ scene, low, lampPos, avoid }) {
  // Ramps: a wedge extruded across the ramp width, instanced at each ramp.
  const pos = [], col = [], cc = new THREE.Color();
  const tri = (a, b, c, hex) => { cc.set(hex); for (const v of [a, b, c]) { pos.push(...v); col.push(cc.r, cc.g, cc.b); } };
  const quad = (a, b, c, d, hex) => { tri(a, b, c, hex); tri(a, c, d, hex); };
  const w = RAMP.W / 2, L = RAMP.L, H = RAMP.H, hy = (u) => H * u / L;
  quad([-w, 0, 0], [w, 0, 0], [w, H, L], [-w, H, L], '#59616d');
  quad([-w, 0, L], [w, 0, L], [w, H, L], [-w, H, L], '#2a2f37');
  tri([-w, 0, 0], [-w, 0, L], [-w, H, L], '#3a404a'); tri([w, 0, 0], [w, 0, L], [w, H, L], '#3a404a');
  const n = 7; for (let k = 0; k < n; k++) { const u0 = L * (k + 0.1) / n, u1 = L * (k + 0.9) / n, e = 0.03, c = k % 2 ? '#f2c230' : '#15171b';
    quad([-w + 0.25, hy(u0) + e, u0], [w - 0.25, hy(u0) + e, u0], [w - 0.25, hy(u1) + e, u1], [-w + 0.25, hy(u1) + e, u1], c); }
  for (const sx of [-1, 1]) quad([sx * (w - 0.05), 0, 0], [sx * (w - 0.05), 0, L], [sx * (w - 0.05), H + 0.35, L], [sx * (w - 0.05), 0.35, 0], '#f2f0e6');
  const wedge = new THREE.BufferGeometry(); wedge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wedge.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); wedge.computeVertexNormals();
  const rm = new THREE.InstancedMesh(wedge, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), RAMPS.length), o = new THREE.Object3D();
  RAMPS.forEach((r, i) => { o.position.set(r.x - Math.sin(r.h) * RAMP.L / 2, 0.02, r.z - Math.cos(r.h) * RAMP.L / 2); o.rotation.set(0, r.h, 0); o.scale.set(1, 1, 1); o.updateMatrix(); rm.setMatrixAt(i, o.matrix); });
  rm.frustumCulled = false; scene.add(rm);

  // Prop homes: on the kerb strip (5.5 m from a road centre line, clear of the 3.9 m the driving lanes reach) and inside plazas, away from lamps, ramps, billboards and the landmarks.
  const r = rand(77), homes = [];
  const free = (x, z) => !lampPos.some(([lx, lz]) => Math.hypot(x - lx, z - lz) < 2.5) && !RAMPS.some((q) => Math.hypot(x - q.x, z - q.z) < 7) && !avoid.some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar);
  const spot = () => {
    for (let k = 0; k < 30; k++) {
      let x, z;
      if (r() < 0.7) { // a kerb: 5.5 m from a road centre line, not near a junction (the boulevard's lanes stay clear)
        const [n, m] = EDGES[Math.floor(r() * EDGES.length)]; if (isBlv(n, m)) continue;
        const [ax, az] = NODES[n], [bx, bz] = NODES[m], len = Math.hypot(bx - ax, bz - az), t = 12 + r() * (len - 24), sd = r() < 0.5 ? -5.5 : 5.5;
        x = ax + (bx - ax) / len * t + (az === bz ? 0 : sd); z = az + (bz - az) / len * t + (az === bz ? sd : 0);
      } else { const D = DISTRICTS[Math.floor(r() * DISTRICTS.length)]; x = D.cx + (r() - 0.5) * (D.w - 10); z = D.cz + (r() - 0.5) * (D.d - 10); }
      if (free(x, z)) return [x, z];
    }
    return null;
  };
  const props = [], meshes = [];
  for (const T of TYPES) {
    const n = low ? Math.ceil(T.n / 2) : T.n, list = [];
    for (let i = 0; i < n; i++) { const p = spot(); if (p) list.push({ type: T.id, h: T.h, hx: p[0], hz: p[1], x: p[0], y: T.h, z: p[1], vx: 0, vy: 0, vz: 0, rx: 0, ry: r() * 6.28, rz: 0, wx: 0, wz: 0, awake: false, t: 0, knocked: false }); }
    const m = new THREE.InstancedMesh(T.geo(), new THREE.MeshLambertMaterial({ color: T.color, emissive: new THREE.Color(T.color).multiplyScalar(0.45) }), Math.max(1, list.length));
    m.frustumCulled = false; m.count = list.length; scene.add(m); meshes.push([m, list]); props.push(...list);
  }
  const put = (m, p, i) => { o.position.set(p.x, p.y, p.z); o.rotation.set(p.rx, p.ry, p.rz); o.scale.set(1, 1, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); };
  const flush = () => { for (const [m, list] of meshes) { list.forEach((p, i) => put(m, p, i)); m.instanceMatrix.needsUpdate = true; } };
  flush();

  const reset = (p) => { Object.assign(p, { x: p.hx, y: p.h, z: p.hz, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, wx: 0, wz: 0, awake: false, knocked: false, t: 0 }); };
  return {
    count: props.length,
    // Moves awake props, knocks over any the car touches, and puts old or far-away ones back. S is the car state; its speed drops a little per hit.
    update(dt, S, hit) {
      const sp = Math.hypot(S.vx, S.vz); let dirty = new Set();
      for (const [m, list] of meshes) list.forEach((p, i) => {
        const dx = p.x - S.x, dz = p.z - S.z;
        if (!p.knocked && S.y < 1.2 && Math.abs(dx) < 2.2 && Math.abs(dz) < 2.2 && dx * dx + dz * dz < 1.9 * 1.9) {
          const d = Math.hypot(dx, dz) || 1, k = 1 + sp * 0.12;
          p.knocked = p.awake = true; p.t = 0; p.vx = S.vx * 0.9 + (dx / d) * 3 * k * 0.5; p.vz = S.vz * 0.9 + (dz / d) * 3 * k * 0.5; p.vy = 3.5 + sp * 0.28;
          p.wx = (r() - 0.5) * 18; p.wz = (r() - 0.5) * 18; S.vx *= 0.94; S.vz *= 0.94; hit?.(p);
        }
        if (p.knocked) {
          p.t += dt;
          if (p.t > RESET_S || Math.hypot(p.x - S.x, p.z - S.z) > FAR) { reset(p); put(m, p, i); dirty.add(m); return; }
        }
        if (!p.awake) return;
        p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; p.vy -= G * dt; p.rx += p.wx * dt; p.rz += p.wz * dt;
        if (p.y <= p.h) {
          p.y = p.h; if (p.vy < -1.2) p.vy = -p.vy * 0.4; else p.vy = 0;
          const f = Math.exp(-3 * dt); p.vx *= f; p.vz *= f; p.wx *= f; p.wz *= f;
          if (!p.vy && Math.hypot(p.vx, p.vz) < 0.25 && Math.abs(p.wx) + Math.abs(p.wz) < 0.8) { p.awake = false; p.vx = p.vz = 0; }
        }
        put(m, p, i); dirty.add(m);
      });
      dirty.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
    },
    info() { return props.map((p) => ({ type: p.type, x: p.x, y: p.y, z: p.z, hx: p.hx, hz: p.hz, awake: p.awake, knocked: p.knocked })); },
    knockedCount() { return props.filter((p) => p.knocked).length; },
    ageAll(s) { props.forEach((p) => { if (p.knocked) p.t += s; }); },
  };
}
