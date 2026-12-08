// Landmarks for the five project districts and buildings for the places (résumé office, post office, ask kiosk, garage, home).
// Low-poly and procedural. Static parts are baked into a few merged meshes by the scene; only a handful of moving parts stay separate.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DISTRICTS, PLACES, B } from './city.js';

const ROWS = DISTRICTS.length + PLACES.length;
const lam = (color, emissive) => new THREE.MeshLambertMaterial({ color, emissive: emissive || '#000000' });
const bas = (color) => new THREE.MeshBasicMaterial({ color });

function atlas(names) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128 * ROWS; const x = c.getContext('2d');
  names.forEach((name, i) => {
    const y = i * 128, land = i < DISTRICTS.length;
    x.fillStyle = '#101b34'; x.fillRect(0, y, 1024, 128);
    x.strokeStyle = land ? DISTRICTS[i].accent : '#46d6c9'; x.lineWidth = 8; x.strokeRect(6, y + 6, 1012, 116);
    x.fillStyle = '#e8dcc0'; x.textAlign = 'center'; x.textBaseline = 'middle'; let sz = 76; x.font = `700 ${sz}px sans-serif`;
    while (x.measureText(name).width > 940 && sz > 30) { sz -= 4; x.font = `700 ${sz}px sans-serif`; }
    x.fillText(name, 512, y + 68);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function buildLandmarks({ bake, scene, colliders, signs, low }) {
  // Fixed colours are painted into vertex colours, so all of them share two materials (lit and unlit) and merge into two draw calls.
  const litMat = new THREE.MeshLambertMaterial({ vertexColors: true }), glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const pal = (c, glow = false) => ({ pal: true, glow, color: new THREE.Color(c) });
  const M = {
    stone: pal('#5a6a94'), brick: pal('#9a4a40'), teal: pal('#2a7f86'), slate: pal('#38456f'), metal: pal('#aab3c8'), cream: pal('#e0d7be'), wicker: pal('#c19650'),
    warm: pal('#e8b878', true), red: pal('#d9523a', true), accent: pal('#FF5F1F', true), glowTeal: pal('#46d6c9', true), dark: pal('#1b2036', true),
    gold: lam('#e6b34a', '#6a4a10'),
  };
  const R = { dark: bas('#1b2036'), accent: bas('#FF5F1F'), metal: lam('#9aa3b8', '#20242c') };
  const blinkWin = bas('#9cc3ff'), swatch = bas('#f6e3b0'), beacon = bas('#ff4a3a');
  const atlasMat = new THREE.MeshBasicMaterial({ map: atlas([...DISTRICTS.map((_, i) => signs[i]?.title || ''), ...PLACES.map((p) => p.name)]) });
  const anim = [], info = { landmarks: [], places: [] };
  const geo = { box: (w, h, d) => new THREE.BoxGeometry(w, h, d) };

  const paint = (g3, c) => { const q = g3.clone(), n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q; };
  const put = (g) => (g3, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = mat.pal ? new THREE.Mesh(paint(g3, mat.color), mat.glow ? glowMat : litMat) : new THREE.Mesh(g3, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
  const label = (add, row, w, h, x, y, z) => {
    const g3 = new THREE.PlaneGeometry(w, h), uv = g3.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (row + 1) / ROWS + uv.getY(i) / ROWS);
    add(geo.box(w + 0.4, h + 0.4, 0.2), M.slate, x, y, z - 0.12); add(g3, atlasMat, x, y, z);
  };
  // Axis-aligned collider for a box given in the group's local frame (the group is turned by a multiple of 90 degrees).
  let S = 1; // scale of the landmark being built; collider extents follow it
  const coll = (cx, cz, rot, lx, lz, hx, hz) => {
    lx *= S; lz *= S; hx *= S; hz *= S;
    const wx = cx + lx * Math.cos(rot) + lz * Math.sin(rot), wz = cz - lx * Math.sin(rot) + lz * Math.cos(rot), sw = Math.abs(Math.sin(rot)) > 0.5;
    const ex = sw ? hz : hx, ez = sw ? hx : hz;
    colliders.push({ minX: wx - ex, maxX: wx + ex, minZ: wz - ez, maxZ: wz + ez });
  };
  const frame = (cx, cz, rot) => {
    const g = new THREE.Group(), ga = new THREE.Group();
    g.position.set(cx, 0, cz); g.rotation.y = rot; ga.position.copy(g.position); ga.rotation.y = rot; scene.add(ga);
    return { g, ga, add: put(g), addA: put(ga) };
  };

  // ---- Landmarks, one per district, built at the plaza centre and facing the road ----
  const L = [];
  // 0 Blink: a startup office with a growth chart on the roof and windows that pulse.
  L[0] = (f, D) => {
    const { add } = f;
    add(geo.box(14, 13, 9), M.slate, 0, 6.5, 0);
    for (const y of [7.4, 9.9, 12.2]) for (const x of [-5, -1.7, 1.7, 5]) add(geo.box(2.2, 1.4, 0.1), blinkWin, x, y, 4.55);
    for (const y of [7.4, 9.9]) for (const z of [-2.5, 2.5]) for (const s of [-1, 1]) add(geo.box(0.1, 1.4, 2.2), blinkWin, s * 7.05, y, z);
    add(geo.box(3, 3.2, 0.2), M.dark, -3.5, 1.6, 4.55); add(geo.box(3.6, 3.8, 0.1), M.warm, -3.5, 1.9, 4.5);
    add(geo.box(14.6, 0.5, 9.6), M.metal, 0, 13.25, 0);
    [2, 3.5, 5, 7].forEach((h, i) => add(geo.box(1.4, h, 1), D.acc, -3 + i * 2, 13.5 + h / 2, 0));
    add(geo.box(14.6, 0.35, 9.6), D.acc, 0, 10.7, 0); add(geo.box(15, 0.5, 0.6), D.acc, 0, 0.3, 4.8);
    label(f.add, D.k, 8, 1.6, 2.2, 4.4, 4.62);
    coll(D.cx, D.cz, D.rot, 0, 0, 7.2, 4.7);
  };
  // 1 FocusLock: a clock tower with four faces and moving hands.
  L[1] = (f, D) => {
    const { add, addA } = f;
    add(geo.box(9, 4, 9), M.stone, 0, 2, 0); add(geo.box(6, 16, 6), M.stone, 0, 12, 0);
    for (const y of [9, 17]) add(geo.box(7, 0.5, 7), D.acc, 0, y, 0);
    add(geo.box(7.4, 6, 7.4), M.slate, 0, 23, 0);
    const roof = new THREE.ConeGeometry(5.4, 6, 4); roof.rotateY(Math.PI / 4); add(roof, D.acc, 0, 29, 0);
    add(geo.box(0.3, 3, 0.3), M.metal, 0, 33, 0);
    const faces = [[0, 3.75, 0], [Math.PI, -3.75, 0], [Math.PI / 2, 0, 3.75], [-Math.PI / 2, 0, -3.75]];
    const disc = new THREE.CircleGeometry(2.6, 20);
    for (const [ry] of faces) {
      const nx = Math.sin(ry), nz = Math.cos(ry);
      add(disc, M.warm, nx * 3.72, 23, nz * 3.72, 0, ry, 0);
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; add(geo.box(0.22, 0.5, 0.05), M.dark, nx * 3.76 + Math.cos(ry) * Math.sin(a) * 2.2, 23 + Math.cos(a) * 2.2, nz * 3.76 - Math.sin(ry) * Math.sin(a) * 2.2, 0, ry, 0); }
    }
    const hand = geo.box(0.22, 1, 0.1); hand.translate(0, 0.5, 0);
    const hands = new THREE.InstancedMesh(hand, R.dark, 8); hands.frustumCulled = false; f.ga.add(hands);
    const o = new THREE.Object3D();
    anim.push((t) => {
      const min = (t / 1000) * (Math.PI * 2 / 24), hr = min / 12; let n = 0;
      for (const [ry] of faces) for (const [ang, len] of [[hr, 1.4], [min, 2.1]]) {
        o.position.set(Math.sin(ry) * 3.85, 23, Math.cos(ry) * 3.85); o.rotation.set(0, ry, -ang); o.scale.set(1, len, 1); o.updateMatrix(); hands.setMatrixAt(n++, o.matrix);
      }
      hands.instanceMatrix.needsUpdate = true;
    });
    label(f.add, D.k, 7, 1.4, 0, 2, 4.62);
    coll(D.cx, D.cz, D.rot, 0, 0, 4.7, 4.7);
  };
  // 2 Expense Tracker: a bank with columns and a gold coin that turns on the roof.
  L[2] = (f, D) => {
    const { add, addA } = f;
    add(geo.box(15, 0.8, 10), M.stone, 0, 0.4, 0); add(geo.box(12, 8, 6), M.cream, 0, 4.8, -1.5);
    const col = new THREE.CylinderGeometry(0.55, 0.55, 7, 8);
    for (let i = 0; i < 6; i++) add(col, M.cream, -5 + i * 2, 4.3, 3.4);
    add(geo.box(13.4, 1.2, 2.8), D.acc, 0, 8.4, 2.6);
    const ped = new THREE.CylinderGeometry(7.5, 7.5, 2.6, 3); ped.rotateX(-Math.PI / 2); ped.scale(1, 0.32, 1); add(ped, M.stone, 0, 11, 2.6);
    add(geo.box(0.3, 3.4, 0.3), M.metal, 0, 11.7, -1.5);
    const coin = new THREE.CylinderGeometry(1.8, 1.8, 0.4, 20); coin.rotateZ(Math.PI / 2);
    const cm = addA(coin, M.gold, 0, 14.4, -1.5);
    anim.push((t) => { cm.rotation.y = t / 700; });
    label(f.add, D.k, 9, 1.1, 0, 8.4, 4.04);
    coll(D.cx, D.cz, D.rot, 0, 0.5, 7.6, 5.2);
  };
  // 3 DarkSentinel: a security tower with a turning scanner and a red beacon.
  L[3] = (f, D) => {
    const { add } = f;
    add(new THREE.CylinderGeometry(3.2, 4, 18, 8), M.slate, 0, 9, 0); add(new THREE.CylinderGeometry(5, 4, 2.2, 8), D.acc, 0, 19, 0);
    add(new THREE.CylinderGeometry(4.2, 4.2, 1.8, 8), beacon, 0, 21, 0); add(new THREE.CylinderGeometry(3.6, 4.4, 0.8, 8), M.metal, 0, 22.3, 0);
    add(geo.box(5, 3.5, 3), M.metal, 0, 1.75, 5.2); add(geo.box(1.6, 2.4, 0.1), M.warm, 0, 1.3, 6.75);
    const shield = new THREE.Shape(); shield.moveTo(-1.5, 1.8); shield.lineTo(1.5, 1.8); shield.lineTo(1.5, 0); shield.quadraticCurveTo(1.2, -1.4, 0, -2.1); shield.quadraticCurveTo(-1.2, -1.4, -1.5, 0); shield.closePath();
    add(new THREE.ShapeGeometry(shield), D.acc, 0, 2.4 + 2.2, 6.78);
    for (const x of [-3.6, 3.6]) add(geo.box(0.3, 5.5, 0.3), M.metal, x, 2.75, 6.2);
    label(f.add, D.k, 7.4, 1.5, 0, 6.6, 6.35);
    const arm = geo.box(5.6, 0.3, 0.5); const dish = geo.box(0.4, 1.6, 2); dish.translate(2.7, 0.5, 0);
    const radar = new THREE.Group(); radar.position.y = 23.2; f.ga.add(radar);
    const a = new THREE.Mesh(mergeGeometries([arm, dish]), R.metal); radar.add(a);
    if (!low) {
      const bm = new THREE.Mesh(new THREE.PlaneGeometry(16, 2.4), new THREE.MeshBasicMaterial({ color: '#ff5a4a', transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      bm.rotation.x = -Math.PI / 2; bm.position.x = 9; radar.add(bm);
    }
    anim.push((t) => { radar.rotation.y = t / 900; beacon.color.setRGB(0.6 + 0.4 * Math.sin(t / 260), 0.17, 0.12); });
    coll(D.cx, D.cz, D.rot, 0, 0, 4.7, 4.7); coll(D.cx, D.cz, D.rot, 0, 5.2, 2.7, 1.7);
  };
  // 4 BasketProof: a grocery shop with a striped awning, crates and a giant basket on the roof.
  L[4] = (f, D) => {
    const { add } = f;
    add(geo.box(14, 5, 9), M.teal, 0, 2.5, 0); add(geo.box(14.6, 0.4, 9.6), M.metal, 0, 5.2, 0);
    for (let i = 0; i < 7; i++) add(geo.box(2, 0.18, 3.2), i % 2 ? M.cream : D.acc, -6 + i * 2, 3.3, 6.1, 0.45, 0, 0);
    add(geo.box(3, 2.6, 0.2), M.dark, 3.5, 1.3, 4.55); add(geo.box(3, 2.4, 0.1), M.warm, -3.8, 1.5, 4.55);
    for (const [x, z] of [[-5.5, 5.3], [-4.3, 5.4], [5.2, 5.3], [6.1, 5.2]]) add(geo.box(0.9, 0.7, 0.9), x < 0 ? M.brick : M.wicker, x, 0.35, z);
    const basket = new THREE.CylinderGeometry(3, 2.2, 2.2, 12); add(basket, M.wicker, 0, 6.5, 0);
    const handle = new THREE.TorusGeometry(2.7, 0.22, 6, 16, Math.PI); add(handle, D.acc, 0, 7.5, 0, 0, 0, 0);
    for (const [x, z, m] of [[-1, 0.4, M.red], [0.9, -0.5, M.cream], [0.2, 1.2, M.brick]]) add(new THREE.SphereGeometry(0.9, 8, 6), m, x, 7.7, z);
    label(f.add, D.k, 8, 1.4, 0, 4.3, 4.62);
    coll(D.cx, D.cz, D.rot, 0, 0.5, 7.2, 5.2);
  };

  // ---- Place buildings: 14 m wide, 12 m deep, front at local +z, built flush with the kerb in a free block ----
  const P = {};
  P.resume = (f, p, row) => {
    const { add } = f;
    add(geo.box(14, 8, 12), M.cream, 0, 4, 0); add(geo.box(14.6, 0.5, 12.6), M.metal, 0, 8.2, 0);
    add(geo.box(2.6, 3.2, 0.2), M.dark, -4, 1.6, 6.05); add(geo.box(3.2, 3.6, 0.1), M.warm, -4, 1.8, 6.0);
    for (const x of [-1, 3, 5.5]) add(geo.box(1.8, 1.8, 0.1), M.warm, x, 1.9, 6.05);
    for (const x of [-4.5, -1.5, 1.5, 4.5]) add(geo.box(2, 1.6, 0.1), M.warm, x, 6.9, 6.05);
    add(geo.box(0.4, 3.6, 0.4), M.metal, -2.2, 10.2, 0); add(geo.box(0.4, 3.6, 0.4), M.metal, 2.2, 10.2, 0);
    add(geo.box(5.6, 7.2, 0.5), M.cream, 0, 12.6, 0); add(geo.box(5.6, 0.4, 0.2), M.accent, 0, 15.8, 0.3);
    [-2.2, -1, 0.2, 1.4, 2.6].forEach((y, i) => add(geo.box(i === 4 ? 2 : 3.8, 0.28, 0.1), M.slate, i === 4 ? -0.9 : 0, 13.3 + y, 0.3));
    label(f.add, row, 9, 1.4, 1.2, 4.5, 6.13);
    f.g.userData.d = 6;
  };
  P.post = (f, p, row) => {
    const { add } = f;
    add(geo.box(14, 7, 12), M.brick, 0, 3.5, 0); add(geo.box(14.6, 0.5, 12.6), M.slate, 0, 7.2, 0);
    add(geo.box(2.6, 3.2, 0.2), M.dark, 4, 1.6, 6.05); add(geo.box(3.2, 3.6, 0.1), M.warm, 4, 1.8, 6.0);
    for (const x of [-5, -2.2, 0.6]) add(geo.box(2, 1.8, 0.1), M.warm, x, 1.9, 6.05);
    for (const x of [-4.5, -1.5, 1.5, 4.5]) add(geo.box(2, 1.5, 0.1), M.warm, x, 5.8, 6.05);
    add(geo.box(6.4, 4.4, 0.6), M.cream, 0, 9.9, 0);
    add(geo.box(3.7, 0.2, 0.12), M.brick, -1.6, 10.9, 0.36, 0, 0, -0.55); add(geo.box(3.7, 0.2, 0.12), M.brick, 1.6, 10.9, 0.36, 0, 0, 0.55);
    add(new THREE.CylinderGeometry(0.5, 0.5, 1.7, 10), M.red, 5.9, 0.85, 6.7);
    label(f.add, row, 9, 1.4, -2, 4.4, 6.13);
  };
  P.ask = (f, p, row) => {
    const { add } = f;
    add(geo.box(14, 6, 12), M.slate, 0, 3, 0); add(geo.box(14.6, 0.5, 12.6), M.metal, 0, 6.2, 0);
    add(geo.box(3.2, 3.2, 0.2), M.dark, -4, 1.6, 6.05); add(geo.box(3.8, 3.6, 0.1), M.glowTeal, -4, 1.8, 6.0);
    for (const x of [0, 3.6, 6]) add(geo.box(2, 1.8, 0.1), M.glowTeal, x, 1.9, 6.05);
    add(geo.box(0.4, 3, 0.4), M.metal, -2, 8, 0); add(geo.box(0.4, 3, 0.4), M.metal, 2, 8, 0);
    add(geo.box(7.2, 4.4, 0.9), M.glowTeal, 0, 11.2, 0);
    const tail = new THREE.CylinderGeometry(1.2, 1.2, 0.9, 3); tail.rotateX(Math.PI / 2); add(tail, M.glowTeal, -1.8, 8.6, 0);
    for (const x of [-1.6, 0, 1.6]) add(geo.box(0.8, 0.8, 0.1), M.slate, x, 11.2, 0.5);
    label(f.add, row, 9, 1.4, 2.4, 4.5, 6.13);
  };
  P.garage = (f, p, row) => {
    const { add } = f;
    add(geo.box(14, 7, 12), M.stone, 0, 3.5, 0); add(geo.box(14.6, 0.5, 12.6), M.metal, 0, 7.2, 0);
    add(geo.box(8, 4.2, 0.2), M.metal, -1.5, 2.1, 6.05);
    for (const y of [0.8, 1.6, 2.4, 3.2, 4]) add(geo.box(8, 0.1, 0.05), M.slate, -1.5, y, 6.2);
    add(geo.box(8, 0.8, 0.2), swatch, -1.5, 4.9, 6.05);
    add(geo.box(2.2, 3.2, 0.2), M.dark, 5.2, 1.6, 6.05);
    const gearParts = [new THREE.CylinderGeometry(1.9, 1.9, 0.7, 10)];
    for (let k = 0; k < 8; k++) { const t = geo.box(0.8, 0.8, 0.7); t.translate(2.3, 0, 0); t.rotateY(k * Math.PI / 4); gearParts.push(t); }
    const gear = new THREE.Mesh(mergeGeometries(gearParts), R.accent); gear.rotation.x = Math.PI / 2; gear.position.set(0, 10.6, 0); f.ga.add(gear);
    add(geo.box(0.4, 3.4, 0.4), M.metal, 0, 8.9, 0);
    anim.push((t) => { gear.rotation.y = t / 1500; });
    label(f.add, row, 9, 1.2, 0, 6.2, 6.13);
  };
  P.home = (f, p, row) => {
    const { add } = f;
    add(geo.box(3.2, 3.8, 0.1), M.warm, 0, 1.9, 7.06); add(geo.box(2.6, 3.2, 0.2), M.dark, 0, 1.6, 7.12);
    const roof = new THREE.CylinderGeometry(2.4, 2.4, 0.5, 3); roof.rotateX(-Math.PI / 2); roof.scale(1, 0.5, 1); add(roof, M.warm, 0, 6.4, 7.12);
    label(f.add, row, 6, 1.3, 0, 4.9, 7.22);
  };

  // The landmark stands off to one side and a little behind the billboard, so the billboard never hides it from the road.
  // Each is scaled up (SCALE) so it rises over the surrounding blocks and reads from 100 m or more; the side offset keeps it inside its block.
  const SCALE = [1.9, 1.7, 2.0, 1.8, 2.2], HALF_W = [7.3, 4.7, 7.6, 4.7, 7.3];
  DISTRICTS.forEach((D, k) => {
    S = SCALE[k]; const off = Math.min(10, B / 2 - 2.5 - HALF_W[k] * S), dz = -5;
    const wx = D.cx + off * Math.cos(D.rot) + dz * Math.sin(D.rot), wz = D.cz - off * Math.sin(D.rot) + dz * Math.cos(D.rot);
    const f = frame(wx, wz, D.rot); f.g.scale.setScalar(S); f.ga.scale.setScalar(S);
    L[k](f, { ...D, cx: wx, cz: wz, acc: pal(D.accent, true) }); bake(f.g); info.landmarks.push({ k, name: signs[k]?.title || '', x: wx, z: wz, r: HALF_W[k] * S + 4 });
  });
  S = 1;
  PLACES.forEach((p, i) => {
    const f = frame(p.px, p.pz, p.rot); P[p.id](f, p, DISTRICTS.length + i); bake(f.g); info.places.push({ id: p.id, name: p.name, x: p.px, z: p.pz });
  });
  return {
    info,
    update(t) { for (const fn of anim) fn(t); blinkWin.color.setRGB(0.5, 0.62 + 0.18 * Math.sin(t / 700), 1); },
    setCarColor(hex) { swatch.color.set(hex); },
  };
}
