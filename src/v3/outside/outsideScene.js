// The night street below the room's window. Low-poly, procedural, no assets.
// Loaded lazily from Outside.jsx, so none of this is in the room's startup bytes.
import * as THREE from 'three';

const PAL = { sky: '#0a1224', fog: '#0d1830', ground: '#10192b', road: '#1a2233', kerb: '#8f8a7a', cream: '#e8dcc0', lamp: '#ffb067', win: '#ffc27a', navy: '#16233f' };
// Road ring between the inner block (I) and the outer wall (O), in metres.
const IX = 34, IZ = 24, OX = 46, OZ = 36;
const MID_X = (IX + OX) / 2, MID_Z = (IZ + OZ) / 2;
const CAR_R = 1.25;
const PR_CEIL = { high: 1.25, medium: 1.1, low: 0.85 };
const rand = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

function windowTextures(seed) {
  const r = rand(seed), mk = () => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; return c; };
  const wall = mk(), lit = mk(), a = wall.getContext('2d'), b = lit.getContext('2d');
  a.fillStyle = '#141d33'; a.fillRect(0, 0, 64, 128); b.fillStyle = '#000'; b.fillRect(0, 0, 64, 128);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
    const px = 6 + x * 14, py = 8 + y * 15;
    a.fillStyle = '#0b1224'; a.fillRect(px, py, 9, 9);
    if (r() < 0.38) { b.fillStyle = r() < 0.8 ? PAL.win : '#e9e2c9'; b.fillRect(px, py, 9, 9); a.fillStyle = '#3a2f22'; a.fillRect(px, py, 9, 9); }
  }
  const t = (c) => { const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.magFilter = THREE.NearestFilter; x.wrapS = x.wrapT = THREE.RepeatWrapping; return x; };
  return { map: t(wall), emissiveMap: t(lit) };
}

function building(w, h, d, mat) {
  const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv;
  const span = [d, d, 0, 0, w, w];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
    const k = f * 4 + i;
    if (f === 2 || f === 3) uv.setXY(k, 0.02, 0.02);
    else uv.setXY(k, uv.getX(k) * Math.max(1, Math.round(span[f] / 5)), uv.getY(k) * Math.max(1, Math.round(h / 8)));
  }
  return new THREE.Mesh(g, mat);
}

function signTexture(title, level) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = PAL.navy; x.fillRect(0, 0, 512, 256);
  x.strokeStyle = PAL.lamp; x.lineWidth = 8; x.strokeRect(10, 10, 492, 236);
  x.fillStyle = PAL.lamp; x.font = '600 26px sans-serif'; x.textAlign = 'center'; x.fillText(level, 256, 70);
  x.fillStyle = PAL.cream; let size = 74; x.font = `700 ${size}px sans-serif`;
  while (x.measureText(title).width > 450 && size > 28) { size -= 4; x.font = `700 ${size}px sans-serif`; }
  x.fillText(title, 256, 160);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

function buildCar() {
  const car = new THREE.Group();
  const body = new THREE.MeshLambertMaterial({ color: PAL.cream }), dark = new THREE.MeshLambertMaterial({ color: '#0f1830' });
  const glass = new THREE.MeshLambertMaterial({ color: '#223a5e', emissive: '#0a1426' });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); car.add(m); return m; };
  add(new THREE.BoxGeometry(1.8, 0.55, 4.0), body, 0, 0.55, 0);
  add(new THREE.BoxGeometry(1.6, 0.5, 2.0), glass, 0, 1.05, -0.2);
  add(new THREE.BoxGeometry(1.5, 0.06, 1.7), body, 0, 1.33, -0.2);
  add(new THREE.BoxGeometry(0.5, 0.04, 4.02), dark, 0, 0.84, 0);
  const wheel = new THREE.CylinderGeometry(0.36, 0.36, 0.3, 10); wheel.rotateZ(Math.PI / 2);
  for (const [x, z] of [[-0.9, 1.3], [0.9, 1.3], [-0.9, -1.3], [0.9, -1.3]]) add(wheel, dark, x, 0.36, z);
  const head = new THREE.MeshBasicMaterial({ color: '#fff1c9' }), tail = new THREE.MeshBasicMaterial({ color: '#ff4a2b' });
  for (const x of [-0.6, 0.6]) { add(new THREE.BoxGeometry(0.4, 0.18, 0.06), head, x, 0.62, 2.02); add(new THREE.BoxGeometry(0.4, 0.14, 0.06), tail, x, 0.66, -2.02); }
  return car;
}

export function createOutside({ canvas, level, signs, onNear, onMode, onSpeed }) {
  let lv = level;
  const high = lv === 'high', low = lv === 'low';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PR_CEIL[lv] || 1.1));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PAL.sky); scene.fog = new THREE.Fog(PAL.fog, 25, low ? 85 : 130);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.5, 220);
  scene.add(new THREE.HemisphereLight('#6f86b8', '#1a2236', 1.1));
  const moon = new THREE.DirectionalLight('#9db4e6', 0.7); moon.position.set(-30, 50, -20); scene.add(moon);

  // Ground, road ring, markings.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: PAL.ground }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  const roadMat = new THREE.MeshLambertMaterial({ color: PAL.road });
  const strip = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), roadMat); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.02, z); scene.add(m); };
  strip(2 * OX, OZ - IZ, 0, MID_Z); strip(2 * OX, OZ - IZ, 0, -MID_Z); strip(OX - IX, 2 * OZ, MID_X, 0); strip(OX - IX, 2 * OZ, -MID_X, 0);
  const kerbMat = new THREE.MeshLambertMaterial({ color: PAL.kerb });
  const kerb = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.25, d), kerbMat); m.position.set(x, 0.12, z); scene.add(m); };
  kerb(2 * IX + 1, 0.6, 0, IZ - 0.3); kerb(2 * IX + 1, 0.6, 0, -IZ + 0.3); kerb(0.6, 2 * IZ, IX - 0.3, 0); kerb(0.6, 2 * IZ, -IX + 0.3, 0);
  kerb(2 * OX, 0.6, 0, OZ + 0.3); kerb(2 * OX, 0.6, 0, -OZ - 0.3); kerb(0.6, 2 * OZ, OX + 0.3, 0); kerb(0.6, 2 * OZ, -OX - 0.3, 0);
  const dash = new THREE.InstancedMesh(new THREE.PlaneGeometry(3, 0.3), new THREE.MeshBasicMaterial({ color: '#8d8668' }), 64);
  const dm = new THREE.Object3D(); let di = 0;
  const put = (x, z, rot) => { if (di >= 64) return; dm.position.set(x, 0.03, z); dm.rotation.set(-Math.PI / 2, 0, rot); dm.updateMatrix(); dash.setMatrixAt(di++, dm.matrix); };
  for (let x = -OX + 4; x < OX - 3; x += 7) { put(x, MID_Z, 0); put(x, -MID_Z, 0); }
  for (let z = -IZ + 3; z < IZ - 2; z += 7) { put(MID_X, z, Math.PI / 2); put(-MID_X, z, Math.PI / 2); }
  dash.count = di; scene.add(dash);

  // Buildings with lit windows. The inner block fills the ring; the outer ring walls it in.
  const mats = [11, 23, 37].map((s) => { const t = windowTextures(s); return new THREE.MeshLambertMaterial({ map: t.map, emissiveMap: t.emissiveMap, emissive: '#ffffff', emissiveIntensity: low ? 0.8 : 1 }); });
  const r = rand(5); const colliders = [];
  const place = (cx, cz, w, d, h, i) => { const b = building(w, h, d, mats[i % 3]); b.position.set(cx, h / 2, cz); scene.add(b); };
  place(-20, 0, 24, 40, 26, 0); place(2, -8, 16, 24, 38, 1); place(20, 6, 22, 30, 20, 2); place(2, 14, 14, 16, 12, 0);
  colliders.push({ minX: -IX, maxX: IX, minZ: -IZ, maxZ: IZ });
  const ring = [];
  for (let x = -OX - 6; x < OX + 8; x += 14) { ring.push([x, OZ + 9, 12, 14]); ring.push([x, -OZ - 9, 12, 14]); }
  for (let z = -OZ + 2; z < OZ; z += 14) { ring.push([OX + 9, z, 14, 12]); ring.push([-OX - 9, z, 14, 12]); }
  // The tall one on the south side is the building the room is in.
  ring.forEach(([x, z, w, d], i) => place(x, z, w, d, 16 + Math.floor(r() * 22) + (Math.abs(x) < 8 && z > 0 ? 24 : 0), i));
  colliders.push({ minX: -OX - 40, maxX: OX + 40, minZ: OZ, maxZ: OZ + 40 }, { minX: -OX - 40, maxX: OX + 40, minZ: -OZ - 40, maxZ: -OZ },
    { minX: OX, maxX: OX + 40, minZ: -OZ - 40, maxZ: OZ + 40 }, { minX: -OX - 40, maxX: -OX, minZ: -OZ - 40, maxZ: OZ + 40 });

  // Street lamps along the inner kerb (half as many on Low).
  const lampPos = [], step = low ? 40 : 20;
  for (let x = -IX + 8; x < IX - 4; x += step) lampPos.push([x, IZ + 0.8], [x + step / 2, -IZ - 0.8]);
  for (let z = -IZ + 8; z < IZ - 4; z += step) lampPos.push([IX + 0.8, z], [-IX - 0.8, z]);
  const pole = new THREE.CylinderGeometry(0.1, 0.14, 6, 6), poleMat = new THREE.MeshLambertMaterial({ color: '#1d2740' });
  const head = new THREE.SphereGeometry(0.4, 8, 6), headMat = new THREE.MeshBasicMaterial({ color: PAL.lamp });
  const pool = new THREE.CircleGeometry(5, 16), poolMat = new THREE.MeshBasicMaterial({ color: '#ff9a4d', transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending });
  for (const [x, z] of lampPos) {
    const p = new THREE.Mesh(pole, poleMat); p.position.set(x, 3, z); scene.add(p);
    const h = new THREE.Mesh(head, headMat); h.position.set(x, 6.2, z); scene.add(h);
    if (!low) { const q = new THREE.Mesh(pool, poolMat); q.rotation.x = -Math.PI / 2; q.position.set(x, 0.05, z); scene.add(q); }
  }
  // Real lights follow the car on High only: the four nearest lamps.
  const lights = [];
  if (high) for (let i = 0; i < 4; i++) { const l = new THREE.PointLight('#ff9a4d', 90, 22, 2); l.position.set(0, 6, 0); scene.add(l); lights.push(l); }
  // Stars and a moon, except on Low.
  if (!low) {
    const sp = new Float32Array(150 * 3), rr = rand(9);
    for (let i = 0; i < 150; i++) { const a = rr() * Math.PI * 2, e = 0.25 + rr() * 1.1; sp.set([Math.cos(a) * Math.cos(e) * 180, Math.sin(e) * 150 + 20, Math.sin(a) * Math.cos(e) * 180], i * 3); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: '#cfd8f2', size: 1.4, sizeAttenuation: false, fog: false })));
    const mo = new THREE.Mesh(new THREE.SphereGeometry(7, 12, 8), new THREE.MeshBasicMaterial({ color: '#efe6c8', fog: false })); mo.position.set(-90, 90, -120); scene.add(mo);
  }

  // Billboards on posts along the inner kerb, facing the road. Driving anticlockwise from the start.
  const spots = [[-14, IZ + 1.2, 0], [16, IZ + 1.2, 0], [IX + 1.2, 8, Math.PI / 2], [20, -IZ - 1.2, Math.PI], [-IX - 1.2, -8, -Math.PI / 2]];
  const signPos = [];
  signs.slice(0, spots.length).forEach((s, i) => {
    const [x, z, rot] = spots[i];
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5.5, 0.3), poleMat); post.position.set(-4, 2.75, 0); const post2 = post.clone(); post2.position.x = 4; g.add(post, post2);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), new THREE.MeshBasicMaterial({ map: signTexture(s.title, s.level) })); board.position.set(0, 6.2, 0.2); g.add(board);
    const back = new THREE.Mesh(new THREE.BoxGeometry(10.3, 5.3, 0.3), poleMat); back.position.set(0, 6.2, 0); g.add(back);
    scene.add(g);
    signPos.push({ sign: s, x: x + Math.sin(rot) * 5, z: z + Math.cos(rot) * 5 });
  });

  const car = buildCar(); scene.add(car);
  const S = { x: -10, z: OZ - 2.2, h: Math.PI / 2, vx: 0, vz: 0, steer: 0 };
  const input = { left: 0, right: 0, go: 0, brake: 0 };
  let mode = 'walk', t0 = performance.now(), near = null, disposed = false, raf = 0, last = t0, speedShown = -1, frames = 0, ms = 0;
  const camPos = new THREE.Vector3(S.x - 1, 26, OZ + 6), camLook = new THREE.Vector3(S.x + 2, 6, S.z - 1);
  const want = new THREE.Vector3(), wantLook = new THREE.Vector3();

  function resize() {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  resize(); window.addEventListener('resize', resize);

  function collide() {
    for (const b of colliders) {
      const cx = Math.max(b.minX, Math.min(S.x, b.maxX)), cz = Math.max(b.minZ, Math.min(S.z, b.maxZ));
      const dx = S.x - cx, dz = S.z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= CAR_R * CAR_R) continue;
      let n;
      if (d2 > 1e-6) { const d = Math.sqrt(d2); n = [dx / d, dz / d]; S.x = cx + n[0] * CAR_R; S.z = cz + n[1] * CAR_R; }
      else { // centre inside the box: push out through the nearest face
        const g = [[S.x - b.minX, -1, 0], [b.maxX - S.x, 1, 0], [S.z - b.minZ, 0, -1], [b.maxZ - S.z, 0, 1]].sort((p, q) => p[0] - q[0])[0];
        n = [g[1], g[2]]; S.x += n[0] * (g[0] + CAR_R); S.z += n[1] * (g[0] + CAR_R);
      }
      const vn = S.vx * n[0] + S.vz * n[1];
      if (vn < 0) { S.vx -= 1.5 * vn * n[0]; S.vz -= 1.5 * vn * n[1]; S.vx *= 0.7; S.vz *= 0.7; }
    }
  }

  function sim(dt) {
    const fx = Math.sin(S.h), fz = Math.cos(S.h), rx = -Math.cos(S.h), rz = Math.sin(S.h);
    let vf = S.vx * fx + S.vz * fz, vl = S.vx * rx + S.vz * rz;
    if (input.go) vf += 15 * dt * (1 - Math.max(0, vf) / 26);
    if (input.brake) vf += (vf > 0.5 ? -30 : -9) * dt;
    if (!input.go && !input.brake) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 5 * dt);
    vf = Math.max(-8, vf);
    vl *= Math.exp(-4.5 * dt); // gentle drift: sideways speed fades rather than vanishing
    S.steer += ((input.left - input.right) - S.steer) * Math.min(1, dt * 8);
    S.h += S.steer * 2.1 * Math.min(1, Math.abs(vf) / 7) * Math.sign(vf || 1) * dt;
    S.vx = Math.sin(S.h) * vf - Math.cos(S.h) * vl; S.vz = Math.cos(S.h) * vf + Math.sin(S.h) * vl;
    S.x += S.vx * dt; S.z += S.vz * dt; collide();
  }

  function frame(now) {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (mode === 'drive') { frames++; ms += dt * 1000; sim(dt); }
    car.position.set(S.x, 0, S.z); car.rotation.y = S.h;
    const spd = Math.hypot(S.vx, S.vz);
    if (mode === 'drive') {
      const k = 1 - Math.exp(-dt * 3.2), fx = Math.sin(S.h), fz = Math.cos(S.h);
      want.set(S.x - fx * 9, 4.4 + spd * 0.04, S.z - fz * 9); wantLook.set(S.x + fx * 5, 1.2, S.z + fz * 5);
      camPos.lerp(want, k); camLook.lerp(wantLook, Math.min(1, k * 1.4));
      let best = null, bd = 16 * 16;
      for (const p of signPos) { const d = (p.x - S.x) ** 2 + (p.z - S.z) ** 2; if (d < bd) { bd = d; best = p.sign; } }
      if (best !== near) { near = best; onNear(near); }
      const sp = Math.round(spd * 3.6); if (sp !== speedShown) { speedShown = sp; onSpeed?.(sp); }
    } else {
      // The camera glides out of the window and down to the kerb beside the car.
      const e = Math.min(1, (now - t0) / 2400), k = e * e * (3 - 2 * e);
      camPos.set(THREE.MathUtils.lerp(S.x - 1, S.x - 7, k), THREE.MathUtils.lerp(26, 2.4, k), THREE.MathUtils.lerp(OZ + 6, OZ - 0.6, k));
      camLook.set(S.x + 2, THREE.MathUtils.lerp(6, 0.9, k), THREE.MathUtils.lerp(S.z - 1, S.z, k));
    }
    camera.position.copy(camPos); camera.lookAt(camLook);
    if (high) {
      const sorted = lampPos.map(([x, z]) => [(x - S.x) ** 2 + (z - S.z) ** 2, x, z]).sort((a, b) => a[0] - b[0]);
      lights.forEach((l, i) => l.position.set(sorted[i][1], 6, sorted[i][2]));
    }
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  return {
    input,
    state: S,
    drive() { if (mode === 'drive') return; mode = 'drive'; onMode('drive'); },
    // Average frame time while driving, for the walkthrough script.
    stats() { return { frames, ms, avgMs: frames ? ms / frames : 0, level: lv, pixelRatio: renderer.getPixelRatio(), lights: lights.length, lamps: lampPos.length }; },
    setPixelRatio(l) { lv = l; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PR_CEIL[l] || 1.1)); resize(); },
    dispose() {
      disposed = true; cancelAnimationFrame(raf); window.removeEventListener('resize', resize);
      scene.traverse((o) => { o.geometry?.dispose?.(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => { x.map?.dispose?.(); x.emissiveMap?.dispose?.(); x.dispose(); }); });
      renderer.dispose(); renderer.forceContextLoss?.();
    },
  };
}
