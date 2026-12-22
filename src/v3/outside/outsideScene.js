// The night street below the room's window. Low-poly, procedural, no assets.
// Loaded lazily from Outside.jsx, so none of this is in the room's startup bytes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildLandmarks } from './landmarks.js';
import { buildPlay } from './play.js';
import { createAudio } from './audio.js';
import { RACE, RACE_RADIUS, RACE_START_RADIUS, readBest, writeBest } from './race.js';
import { createVehicles, pickParked } from './traffic.js';
import { XW, XE, ZN, ZE, XS, ZS, NX, RWX, RWZ, BLV, R, MED, BLOCKS, DISTRICTS, PLACES, DESTS, rampHeight, NODES, EDGES, isBlv, crossHalf, edgeHalf, hasCross, snap, findRoute, pathLen, nearestOnPath, pointAt, nextTurn } from './city.js';

const PAL = { sky: '#0a1224', fog: '#0d1830', ground: '#10192b', road: '#1a2233', kerb: '#8f8a7a', cream: '#e8dcc0', lamp: '#ffb067', win: '#ffc27a', navy: '#16233f' };
const ACCENT = '#FF5F1F';
const ND = DISTRICTS.length;
const RAMP_TOP = 1.85, RAMP_SLOPE = 1.8 / 7;
const CAR_R = 1.25;
const PR_CEIL = { high: 1.25, medium: 1.1, low: 0.85 };
const rand = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const tex = (c, aniso = 1) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t; };
// Soft radial blob for lamp pools, the moon glow and tail-light glow.
function radialTex(rgb, size = 128) {
  const c = cv(size, size), x = c.getContext('2d'), g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(0.35, `rgba(${rgb},0.35)`); g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g; x.fillRect(0, 0, size, size); return new THREE.CanvasTexture(c);
}
// Headlight cone on the road: bright near the car (v=0) widening and fading to v=1.
function coneTex() {
  const c = cv(128, 256), x = c.getContext('2d');
  for (let y = 0; y < 256; y++) {
    const f = y / 256, half = 0.12 + (1 - f) * 0.38, a = Math.pow(f, 2.2) * 0.54, l = 0.5 - half, r = 0.5 + half;
    const g = x.createLinearGradient(0, 0, 128, 0);
    g.addColorStop(Math.max(0, l - 0.06), 'rgba(255,238,190,0)'); g.addColorStop(Math.min(0.49, l + 0.05), `rgba(255,238,190,${a * 0.85})`);
    g.addColorStop(0.5, `rgba(255,244,210,${a})`); g.addColorStop(Math.max(0.51, r - 0.05), `rgba(255,238,190,${a * 0.85})`); g.addColorStop(Math.min(1, r + 0.06), 'rgba(255,238,190,0)');
    x.fillStyle = g; x.fillRect(0, y, 128, 1);
  }
  return new THREE.CanvasTexture(c);
}
function skyTexture() {
  const c = cv(8, 256), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#04070f'); g.addColorStop(0.35, '#08101f'); g.addColorStop(0.5, '#0d1830'); g.addColorStop(0.56, '#122244'); g.addColorStop(0.6, '#0d1830'); g.addColorStop(1, '#0d1830');
  x.fillStyle = g; x.fillRect(0, 0, 8, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Facade tiles: 8 columns x 6 floors, each cell 3 m x 3.4 m with a 1.2 x 1.6 m framed window, mullions and a floor ledge.
const WALLS = ['#25355c', '#3d4a63', '#46313a', '#204855', '#2d3752'];
const GLOW = [[0.55, '#ffb45a'], [0.8, '#f3e6c0'], [0.9, '#ff8a3d'], [1, '#6f9dff']];
function facadeTextures(style, seed, cell, aniso) {
  const r = rand(seed), W = cell * 8, H = cell * 6, wall = cv(W, H), lit = cv(W, H), a = wall.getContext('2d'), b = lit.getContext('2d');
  const k = cell / 128; a.fillStyle = WALLS[style % WALLS.length]; a.fillRect(0, 0, W, H); b.fillStyle = '#16223c'; b.fillRect(0, 0, W, H); // a little self-light, so walls away from the moon are not black
  if (style % WALLS.length === 2) { a.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < H; y += 5 * k) a.fillRect(0, y, W, 1); }
  for (let fy = 0; fy < 6; fy++) for (let fx = 0; fx < 8; fx++) {
    const cx = fx * cell, cy = fy * cell, wx = cx + 38 * k, wy = cy + 26 * k, ww = 52 * k, wh = 60 * k;
    a.fillStyle = 'rgba(0,0,0,.35)'; a.fillRect(cx, cy + cell - 6 * k, cell, 6 * k); // floor ledge
    a.fillStyle = '#323d58'; a.fillRect(wx - 4 * k, wy - 4 * k, ww + 8 * k, wh + 8 * k); // frame
    a.fillStyle = '#070b16'; a.fillRect(wx, wy, ww, wh); b.fillStyle = '#000'; b.fillRect(wx, wy, ww, wh);
    if (r() < 0.25) {
      let col = GLOW[0][1]; const q = r(); for (const [p, c] of GLOW) if (q <= p) { col = c; break; }
      b.globalAlpha = 0.55 + r() * 0.45; b.fillStyle = col; b.fillRect(wx, wy, ww, wh); b.globalAlpha = 1;
      if (r() < 0.4) { b.fillStyle = 'rgba(0,0,0,.5)'; b.fillRect(wx, wy, ww, wh * (0.15 + r() * 0.3)); } // half-drawn blind
      a.fillStyle = '#2b2218'; a.fillRect(wx, wy, ww, wh);
    }
    a.fillStyle = '#323d58'; a.fillRect(wx + ww / 2 - 1.5 * k, wy, 3 * k, wh); a.fillRect(wx, wy + wh / 3, ww, 2.5 * k);
    b.fillStyle = '#000'; b.fillRect(wx + ww / 2 - 1.5 * k, wy, 3 * k, wh); b.fillRect(wx, wy + wh / 3, ww, 2.5 * k);
  }
  return { map: tex(wall, aniso), emissiveMap: tex(lit, aniso) };
}
// Ground-floor shopfront (6 m x 3.4 m repeat): dark glass, lit displays and an awning band.
function shopTexture(seed) {
  const r = rand(seed), c = cv(384, 204), x = c.getContext('2d');
  x.fillStyle = '#0a0f1c'; x.fillRect(0, 0, 384, 204);
  const warm = ['#c98a4a', '#cdbf99', '#6f93c8'][seed % 3];
  for (const [px, pw] of [[14, 120], [150, 90], [262, 108]]) {
    const g = x.createLinearGradient(0, 40, 0, 190); g.addColorStop(0, warm); g.addColorStop(1, '#2a1d12');
    x.globalAlpha = 0.8; x.fillStyle = g; x.fillRect(px, 52, pw, 130); x.globalAlpha = 1;
    x.fillStyle = '#0a0f1c'; x.fillRect(px + pw / 2 - 2, 52, 4, 130);
    x.fillStyle = 'rgba(0,0,0,.45)'; for (let i = 0; i < 4; i++) x.fillRect(px + 8 + r() * (pw - 30), 120 + r() * 40, 14, 40);
  }
  x.fillStyle = '#1b2640'; x.fillRect(0, 0, 384, 40); x.fillStyle = '#2a3552'; for (let i = 0; i < 384; i += 32) x.fillRect(i, 0, 16, 40);
  x.fillStyle = '#0a0f1c'; x.fillRect(0, 196, 384, 8);
  return tex(c, 4);
}

// Slim shopfront signs: short generic words on a warm board (the same textures are reused, some boards left unlit).
const WORDS = [['CAFE', '#c98a4a', '#2a1608'], ['BOOKS', '#cdbf99', '#2a2416'], ['24H', '#6f93c8', '#0b1426'], ['LAUNDRY', '#9a6a4a', '#f3e6c0'], ['NOODLES', '#c9602a', '#fff0cc'], ['PHARMACY', '#5f9a86', '#0d2a22']];
function signStripTextures() {
  return WORDS.map(([word, bg, fg]) => {
    const c = cv(256, 64), x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 256, 64);
    x.strokeStyle = fg; x.globalAlpha = 0.6; x.lineWidth = 3; x.strokeRect(4, 4, 248, 56); x.globalAlpha = 1;
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; let sz = 40; x.font = `700 ${sz}px sans-serif`;
    while (x.measureText(word).width > 220 && sz > 18) { sz -= 2; x.font = `700 ${sz}px sans-serif`; }
    x.fillText(word, 128, 34); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; return t;
  });
}

function building(w, floors, d, wallMat) {
  const h = floors * 3.4, g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, span = [d, d, 0, 0, w, w];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
    const k = f * 4 + i;
    if (f === 2 || f === 3) uv.setXY(k, 0.01, 0.01);
    else uv.setXY(k, uv.getX(k) * Math.max(1, Math.round(span[f] / 3)) / 8, uv.getY(k) * floors / 6);
  }
  const grp = new THREE.Group(), m = new THREE.Mesh(g, wallMat); m.position.y = h / 2; grp.add(m); grp.userData.h = h; return grp;
}

// Paints a geometry one flat colour (vertex colours), so shapes of different colours can share one material and one draw call.
function vcol(g, hex, k = 1) {
  const c = new THREE.Color(hex).multiplyScalar(k), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
function signTexture(title, level, col = PAL.lamp) {
  const c = cv(1024, 512), x = c.getContext('2d');
  x.fillStyle = '#101b34'; x.fillRect(0, 0, 1024, 512);
  x.strokeStyle = col; x.lineWidth = 14; x.strokeRect(18, 18, 988, 476);
  x.fillStyle = col; x.font = '600 52px sans-serif'; x.textAlign = 'center'; x.fillText(level, 512, 130);
  x.fillStyle = PAL.cream; let size = 150; x.font = `700 ${size}px sans-serif`;
  while (x.measureText(title).width > 900 && size > 56) { size -= 6; x.font = `700 ${size}px sans-serif`; }
  x.fillText(title, 512, 330);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// Low-poly car facing +z, with handles for steering, wheel spin, roll and lights.
function buildCar() {
  const car = new THREE.Group(), rig = new THREE.Group(); car.add(rig);
  const body = new THREE.MeshLambertMaterial({ color: '#f6e3b0', emissive: '#7d6840' }), dark = new THREE.MeshLambertMaterial({ color: '#161a24' }), pit = new THREE.MeshBasicMaterial({ color: '#04060c', side: THREE.DoubleSide });
  const rim = new THREE.MeshLambertMaterial({ color: '#b9bec8', emissive: '#30343c' });
  const glass = new THREE.MeshLambertMaterial({ color: '#2a4570', emissive: '#102038' });
  // Side profile points are (z, y), extruded across the width; then plan-view taper rounds the nose and tail.
  const extr = (pts, depth, bev, mat, taper) => {
    const sh = new THREE.Shape(); pts.forEach(([z, y], i) => (i ? sh.lineTo(-z, y) : sh.moveTo(-z, y))); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 3, curveSegments: 1 });
    g.rotateY(Math.PI / 2); g.translate(-depth / 2, 0, 0);
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const y = P.getY(i), z = P.getZ(i); P.setX(i, P.getX(i) * taper(y, z)); }
    g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); rig.add(m); return m;
  };
  extr([[-1.9, 0.5], [-1.95, 0.68], [-1.8, 0.86], [-1.5, 0.98], [1.0, 1.0], [1.55, 0.92], [1.88, 0.76], [1.95, 0.58], [1.8, 0.42], [-1.8, 0.42]], 1.6, 0.1, body,
    (y, z) => 1 - 0.14 * Math.max(0, (Math.abs(z) - 1.3) / 0.75) ** 1.5);
  extr([[-1.2, 0.97], [-0.62, 1.44], [0.2, 1.44], [0.95, 0.97]], 1.4, 0.04, glass, (y) => 1 - 0.3 * Math.max(0, (y - 0.97) / 0.5));
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.07, 0.9), body); roof.position.set(0, 1.47, -0.22); rig.add(roof);
  for (const x of [-0.66, 0.66]) { const pil = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.45, 0.1), body); pil.position.set(x * 0.92, 1.2, -0.25); pil.rotation.z = x < 0 ? -0.2 : 0.2; rig.add(pil); }
  const tire = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 16); tire.rotateZ(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(0.22, 0.22, 0.3, 10); hub.rotateZ(Math.PI / 2);
  const arch = new THREE.CircleGeometry(0.5, 16), spin = [], steer = [];
  for (const [x, z, front] of [[-0.88, 1.28, 1], [0.88, 1.28, 1], [-0.88, -1.2, 0], [0.88, -1.2, 0]]) {
    const piv = new THREE.Group(); piv.position.set(x, 0.38, z); car.add(piv);
    const wh = new THREE.Group(); wh.add(new THREE.Mesh(tire, dark), new THREE.Mesh(hub, rim)); const sp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.34), dark); wh.add(sp); piv.add(wh); spin.push(wh); if (front) steer.push(piv);
    const a = new THREE.Mesh(arch, pit); a.rotation.y = x < 0 ? -Math.PI / 2 : Math.PI / 2; a.position.set(x * 1.03, 0.45, z); rig.add(a);
  }
  const head = new THREE.MeshBasicMaterial({ color: '#fff1c9' }), tail = new THREE.MeshBasicMaterial({ color: '#c4261a' });
  for (const x of [-0.55, 0.55]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.15, 0.1), head); h.position.set(x, 0.64, 2.0); rig.add(h); }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 0.1), tail); bar.position.set(0, 0.74, -2.0); rig.add(bar);
  return { car, rig, spin, steer, tail, body };
}

export function createOutside({ canvas, level, signs, carColor, touch, onStunt, onNear, onMode, onSpeed, onRoute, onRide, onToast, onCarjack, onRace, onFly }) {
  let lv = level;
  const audio = createAudio();
  const TEST = typeof window !== 'undefined' && window.__OUTSIDE_TEST__ === true; // only the walkthrough sets this; production never exposes the test hooks
  const high = lv === 'high', low = lv === 'low';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PR_CEIL[lv] || 1.1));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PAL.fog); scene.fog = new THREE.FogExp2(PAL.fog, low ? 0.013 : 0.009);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.5, 520);
  scene.add(new THREE.HemisphereLight('#8298cc', '#2c3654', 2.1));
  const moon = new THREE.DirectionalLight('#9db4e6', 0.7); moon.position.set(-30, 50, -20); scene.add(moon);

  // Sky dome (gradient matching the fog at the horizon), stars and moon glow; it follows the camera.
  const sky = new THREE.Group(); scene.add(sky);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 16, 10), new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false, depthWrite: false }));
  dome.renderOrder = -2; sky.add(dome);
  const moonPos = new THREE.Vector3(-90, 90, -120);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex('150,175,235'), fog: false, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.scale.setScalar(low ? 90 : 120); glow.position.copy(moonPos); sky.add(glow);
  const mo = new THREE.Mesh(new THREE.SphereGeometry(7, 12, 8), new THREE.MeshBasicMaterial({ color: '#efe6c8', fog: false })); mo.position.copy(moonPos); sky.add(mo);
  if (!low) {
    const sp = new Float32Array(150 * 3), rr = rand(9);
    for (let i = 0; i < 150; i++) { const a = rr() * Math.PI * 2, e = 0.25 + rr() * 1.1; sp.set([Math.cos(a) * Math.cos(e) * 180, Math.sin(e) * 150 + 20, Math.sin(a) * Math.cos(e) * 180], i * 3); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    sky.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: '#cfd8f2', size: 1.4, sizeAttenuation: false, fog: false })));
  }

  // Instanced helper: list of [x, y, z, sx, sy, sz, rotY]. Flat shapes are pre-rotated so rotY is a heading.
  const inst = (geo, mat, list) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)), o = new THREE.Object3D();
    list.forEach(([x, y, z, sx = 1, sy = 1, sz = 1, ry = 0], n) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(sx, sy, sz); o.updateMatrix(); m.setMatrixAt(n, o.matrix); });
    m.count = list.length; m.instanceMatrix.needsUpdate = true; scene.add(m); return m;
  };
  const flat = (w, d) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);

  // Ground, one wet road surface for the whole grid, intersections, kerbs, lane dashes and crossings.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshLambertMaterial({ color: PAL.ground }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  const roadMat = low ? new THREE.MeshLambertMaterial({ color: '#141b2b' }) : new THREE.MeshStandardMaterial({ color: '#171f30', roughness: high ? 0.18 : 0.3, metalness: 0.2 });
  const road = new THREE.Mesh(flat(XE - XW, ZE - ZN), roadMat); road.position.set((XW + XE) / 2, 0.02, (ZN + ZE) / 2); scene.add(road);
  // Intersection patches (a node with no crossing road, where a segment was removed, gets none).
  const dim = NODES.map(([x, z], n) => [n, x, z]).filter(([n]) => hasCross(n, true) && hasCross(n, false)).map(([n, x, z]) => [x, 0.03, z, RWX[n % NX] / 12, 1, RWZ[(n / NX) | 0] / 12, 0]);
  inst(flat(12, 12), new THREE.MeshBasicMaterial({ color: '#1d2639' }), dim);
  const dashes = [];
  for (const [n, m] of EDGES) {
    const [ax, az] = NODES[n], [bx, bz] = NODES[m], hor = az === bz, len = Math.hypot(bx - ax, bz - az), t0 = crossHalf(n, hor) + 4, t1 = len - crossHalf(m, hor) - 4;
    for (const o of isBlv(n, m) ? [-(MED / 2 + 4.25), MED / 2 + 4.25] : [0]) // the boulevard has a dashed line between its two lanes on each side of the median
      for (let t = t0; t < t1; t += 7) dashes.push(hor ? [ax + t + 1.5, 0.04, az + o, 1, 1, 1, 0] : [ax + o, 0.04, az + t + 1.5, 1, 1, 1, Math.PI / 2]);
  }
  inst(flat(3, 0.3), new THREE.MeshBasicMaterial({ color: '#8d8668' }), dashes);
  if (!low) {
    const zebra = [];
    for (const [n, m] of EDGES) for (const [e, o] of [[n, m], [m, n]]) { // one crossing on every arm, just outside the junction
      const [x, z] = NODES[e], dx = Math.sign(NODES[o][0] - x), dz = Math.sign(NODES[o][1] - z), hor = dx !== 0, ch = crossHalf(e, hor) + 2, km = Math.floor((edgeHalf(e, o) - 1.8) / 1.4);
      for (let k = -km; k <= km; k++) { if (isBlv(e, o) && Math.abs(k * 1.4) < MED / 2 + 0.5) continue; zebra.push(hor ? [x + dx * ch, 0.04, z + k * 1.4, 1, 1, 1, 0] : [x + k * 1.4, 0.04, z + dz * ch, 1, 1, 1, Math.PI / 2]); }
    }
    inst(flat(3, 0.6), new THREE.MeshBasicMaterial({ color: '#7d7860' }), zebra);
  }
  const colliders = [], bpad = [], rims = [], plaza = [];
  for (const b of BLOCKS) {
    if (b.plaza) { plaza.push(b); continue; }
    bpad.push([b.cx, 0.125, b.cz, b.w, 0.25, b.d, 0]);
    rims.push([b.cx, 0.14, b.z0 + 0.3, b.w, 0.28, 0.6, 0], [b.cx, 0.14, b.z1 - 0.3, b.w, 0.28, 0.6, 0], [b.x0 + 0.3, 0.14, b.cz, 0.6, 0.28, b.d - 1.2, 0], [b.x1 - 0.3, 0.14, b.cz, 0.6, 0.28, b.d - 1.2, 0]);
  }
  // The waterfront promenade: a raised pavement between the harbour road and the railing.
  bpad.push([(XW + XE) / 2, 0.125, (ZN + ZS[0] - R / 2) / 2, XE - XW, 0.25, ZS[0] - R / 2 - ZN, 0]);
  rims.push([(XW + XE) / 2, 0.14, ZS[0] - R / 2 - 0.3, XE - XW, 0.28, 0.6, 0]);
  const unit = new THREE.BoxGeometry(1, 1, 1);
  // District plazas: open lots with a warm floor and an accent ring (no benches, posts or painted bars).
  inst(flat(1, 1), new THREE.MeshLambertMaterial({ color: '#2b2020' }), plaza.map((b) => [b.cx, 0.035, b.cz, b.w, 1, b.d, 0]));
  // Each plaza is painted in its district colour (instance colours, so still one draw call per kind).
  const dOf = (b) => DISTRICTS.find((D) => D.cx === b.cx && D.cz === b.cz), tint = (m, cols) => { const c = new THREE.Color(); cols.forEach((h, n) => m.setColorAt(n, c.set(h))); m.instanceColor.needsUpdate = true; return m; };
  tint(inst(new THREE.RingGeometry(7.5, 8.5, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff' }), plaza.map((b) => [b.cx, 0.045, b.cz, 1, 1, 1, 0])), plaza.map((b) => dOf(b).accent));
  inst(flat(1, 1), new THREE.MeshBasicMaterial({ map: radialTex('255,95,31'), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }), plaza.map((b) => { const q = Math.min(b.w, b.d) * 0.94; return [b.cx, 0.05, b.cz, q, 1, q, 0]; }));

  // Buildings: facade textures with small framed windows, ground-floor shopfronts, parapets, balconies. All baked into one mesh per material.
  const buckets = new Map();
  const bake = (g) => {
    g.updateMatrixWorld(true);
    g.traverse((o) => { if (!o.isMesh) return; const ge = o.geometry.clone(); ge.applyMatrix4(o.matrixWorld); const a = buckets.get(o.material) || []; a.push(ge); buckets.set(o.material, a); });
  };
  // Merged painted shapes (the race start line) and vertex-coloured trim: two draw calls in total.
  const paintMat = new THREE.MeshBasicMaterial({ vertexColors: true }), trimMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const paintGeos = [];
  // Chequered start line across the road at the race start (flat, painted in the same merged mesh).
  for (let q = 0; q < 12; q++) for (let row = 0; row < 2; row++) {
    const al = !!RACE.start.ry, g = flat(al ? 0.6 : 1, al ? 1 : 0.6); vcol(g, (q + row) % 2 ? '#e8dcc0' : '#1a2233', 0.9); // al: the road runs along x
    g.translate(RACE.start.x + (al ? (row - 0.5) * 0.6 : q - 5.5), 0.075, RACE.start.z + (al ? q - 5.5 : (row - 0.5) * 0.6));
    paintGeos.push(g);
  }
  const paintMesh = new THREE.Mesh(mergeGeometries(paintGeos), paintMat); paintMesh.renderOrder = 1; scene.add(paintMesh);
  const districtNear = (x, z) => { let best = null, bd = 60; for (const D of DISTRICTS) { const d = Math.hypot(x - D.cx, z - D.cz); if (d < bd) { bd = d; best = D; } } return best; };
  const cell = low ? 64 : 96, aniso = low ? 1 : 4;
  const wallMats = WALLS.map((_, i) => { const t = facadeTextures(i, 11 + i * 12, cell, aniso); return new THREE.MeshLambertMaterial({ map: t.map, emissiveMap: t.emissiveMap, emissive: '#ffffff', emissiveIntensity: low ? 0.85 : 1 }); });
  const shopMats = [0, 1, 2].map((i) => new THREE.MeshBasicMaterial({ map: shopTexture(i), color: '#ffffff' }));
  const signTex = signStripTextures(), signMats = signTex.map((t) => new THREE.MeshBasicMaterial({ map: t, color: '#ffffff' })), signOff = signTex.map((t) => new THREE.MeshBasicMaterial({ map: t, color: '#2c3140' }));
  const roofMat = new THREE.MeshLambertMaterial({ color: '#0f1626' }), railMat = new THREE.MeshLambertMaterial({ color: '#242d44' });
  const bx = { par: new THREE.BoxGeometry(1, 0.6, 1), unit: new THREE.BoxGeometry(2, 1.2, 2), tank: new THREE.CylinderGeometry(1.2, 1.2, 2.2, 8), slab: new THREE.BoxGeometry(1.9, 0.12, 0.9), rail: new THREE.BoxGeometry(1.9, 0.55, 0.06), strip: new THREE.BoxGeometry(3.6, 0.5, 0.16) };
  const r = rand(5); let bi = 0;
  // (cx, cz) centre, rot = direction the road-facing front looks (front normal = (sin rot, cos rot)), w along the front.
  const place = (cx, cz, rot, w, floors, d, style, noSign = false) => {
    const k = bi++, g = building(w, floors, d, wallMats[style % wallMats.length]), h = g.userData.h;
    g.position.set(cx, 0, cz); g.rotation.y = rot;
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
    const par = add(bx.par, roofMat, 0, h + 0.3, 0); par.scale.set(w + 0.5, 1, d + 0.5);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(w, 3.4), shopMats[k % 3]); const u = sh.geometry.attributes.uv, n = Math.max(1, Math.round(w / 6));
    for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * n); sh.position.set(0, 1.7, d / 2 + 0.03); g.add(sh);
    const wi = (k * 5 + (r() * 6 | 0)) % 6, sOff = (r() - 0.5) * Math.max(0, w - 5), sUnlit = r() < 0.3; // noSign: the Home doorway sits on this frontage
    if (!noSign) add(bx.strip, sUnlit ? signOff[wi] : signMats[wi], sOff, 3.7, d / 2 + 0.1);
    if (!low) {
      if (r() < 0.6) add(bx.unit, roofMat, (r() - 0.5) * (w - 4), h + 1.2, (r() - 0.5) * (d - 4));
      if (r() < 0.3) add(bx.tank, roofMat, (r() - 0.5) * (w - 4), h + 1.7, (r() - 0.5) * (d - 4));
      const cols = Math.max(1, Math.round(w / 3));
      if (floors >= 5) for (let b = 0; b < 3; b++) {
        const fl = 2 + Math.floor(r() * (floors - 3)), c = Math.floor(r() * cols), x = -w / 2 + (c + 0.5) * (w / cols), y = fl * 3.4 + 0.95;
        add(bx.slab, railMat, x, y, d / 2 + 0.45); add(bx.rail, railMat, x, y + 0.33, d / 2 + 0.88);
      }
    }
    const DN = districtNear(cx, cz); // buildings around a district get a trim stripe over the shopfront and a roof cap in its colour
    if (DN) {
      const tm = (geo, x, y, z, k) => { const m = new THREE.Mesh(vcol(geo, DN.accent, k), trimMat); m.position.set(x, y, z); g.add(m); };
      tm(new THREE.BoxGeometry(w * 0.96, 0.3, 0.14), 0, 4.3, d / 2 + 0.1, 0.65); tm(new THREE.BoxGeometry(w + 0.5, 0.35, 0.35), 0, h + 0.62, d / 2 + 0.3, 0.75);
    }
    bake(g);
  };
  const flo = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  let i = 0;
  const FLOORS = { tall: [12, 20], mid: [6, 10], low: [3, 6] }; // skyline: a tall downtown, medium around it, low towards the edges
  // Each block: rows flush to the kerb on all four sides, facing the road, plus a core. District blocks stay open and the park has no buildings.
  for (const b of BLOCKS) {
    if (b.plaza || b.kind === 'park') continue;
    const [fa, fb] = FLOORS[b.tier], fl = () => flo(fa, fb), { x0, z0, w, d } = b;
    const row = (zc, rot, xa, xb) => { let x = xa; while (x < xb - 8) { let ww = 12 + 3 * flo(0, 3); if (xb - x - ww < 8) ww = xb - x; place(x + ww / 2, zc, rot, ww, fl(), 12, i++); x += ww; } };
    for (const [zc, rot, side] of [[z0 + 6, Math.PI, 'N'], [z0 + d - 6, 0, 'S']]) {
      if (b.place && b.place.front === side) { row(zc, rot, x0, b.cx - 7); row(zc, rot, b.cx + 7, x0 + w); } // the place's own building fills the 14 m gap
      else row(zc, rot, x0, x0 + w);
    }
    if (d - 24 >= 8) { place(x0 + 6, b.cz, -Math.PI / 2, d - 24, fl(), 12, i++); place(x0 + w - 6, b.cz, Math.PI / 2, d - 24, fl(), 12, i++); }
    if (w - 24 >= 8 && d - 24 >= 8) { // the core, in chunks of at most about 26 m
      const nx = Math.ceil((w - 24) / 26), nz = Math.ceil((d - 24) / 26), cw = (w - 24) / nx, cd = (d - 24) / nz;
      for (let a = 0; a < nx; a++) for (let c = 0; c < nz; c++) place(x0 + 12 + (a + 0.5) * cw, z0 + 12 + (c + 0.5) * cd, 0, cw, flo(fa + 1, fb + 2), cd, i++);
    }
    colliders.push({ minX: b.x0, maxX: b.x1, minZ: b.z0, maxZ: b.z1 });
  }
  // The outer ring walls the city in on the south, east and west, facing the centre (the north is open water). The tall one on the south side is the room's own building.
  for (let ox = 4 - 14 * 11; ox < XE + 14; ox += 14) place(ox, ZE + 9, Math.PI, 12, flo(4, 10) + (ox === 4 ? 7 : 0), 14, i++, ox === 4); // no shop sign on the frontage the Home doorway is set into
  for (let oz = ZN + 7; oz < ZE; oz += 14) { place(XE + 9, oz, -Math.PI / 2, 12, flo(4, 10), 14, i++); place(XW - 9, oz, Math.PI / 2, 12, flo(4, 10), 14, i++); }
  colliders.push({ minX: XW - 40, maxX: XE + 40, minZ: ZE, maxZ: ZE + 40 }, { minX: XW - 40, maxX: XE + 40, minZ: ZN - 40, maxZ: ZN },
    { minX: XE, maxX: XE + 40, minZ: ZN - 40, maxZ: ZE + 40 }, { minX: XW - 40, maxX: XW, minZ: ZN - 40, maxZ: ZE + 40 });

  // Street lamps along every block edge (a third as many on Low), each with a soft radial pool on the road.
  const lampPos = [], nLamp = (len) => (low ? 1 : Math.max(2, Math.round(len / 16)));
  for (const b of BLOCKS) {
    const nh = nLamp(b.w), nv = nLamp(b.d), northOk = b.bj !== BLV, southOk = b.bj1 + 1 !== BLV; // no kerb lamps along the boulevard: its lamps stand on the median
    for (let k = 0; k < nh; k++) { const t = ((k + 0.5) / nh - 0.5) * b.w; if (northOk) lampPos.push([b.cx + t, b.z0 - 0.8]); if (southOk) lampPos.push([b.cx - t, b.z1 + 0.8]); }
    for (let k = 0; k < nv; k++) { const t = ((k + 0.5) / nv - 0.5) * b.d; lampPos.push([b.x0 - 0.8, b.cz + t], [b.x1 + 0.8, b.cz - t]); }
  }
  for (let x = XW + 12; x < XE - 8; x += low ? 40 : 20) lampPos.push([x, ZN + 1.6]); // along the waterfront rail
  // ---- Streetscape: the boulevard median, the park and the waterfront. Static pieces (trees, hedges, planters, paths, the fountain) are merged into the same few
  // vertex-coloured meshes as the buildings, so they add no draw calls; kerbs, rail posts and the pavement reuse the instanced unit boxes.
  const greenMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#0c2216' }), greens = [], trimGeos = buckets.get(trimMat) || [];
  buckets.set(greenMat, greens); buckets.set(trimMat, trimGeos);
  const gpush = (list, g, hex, k = 1) => { list.push(vcol(g, hex, k)); };
  const gbox = (w, h, d, x, y, z, hex, k = 1) => gpush(greens, new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex, k);
  const gflat = (w, d, x, y, z, hex) => gpush(greens, flat(w, d).translate(x, y, z), hex);
  const rs = rand(23), CANOPY = ['#1f6b45', '#2a7d4f', '#2f8a55', '#25784a'];
  const tree = (x, z, y0, sc) => { // trunk and two cones, about 6 m tall at scale 1
    gpush(greens, new THREE.CylinderGeometry(0.15 * sc, 0.22 * sc, 1.9 * sc, 5).translate(x, y0 + 0.95 * sc, z), '#4a3322');
    gpush(greens, new THREE.ConeGeometry(1.6 * sc, 3.4 * sc, 7).translate(x, y0 + 3.4 * sc, z), CANOPY[(rs() * 4) | 0]);
    gpush(greens, new THREE.ConeGeometry(1.15 * sc, 2.4 * sc, 7).translate(x, y0 + 5.0 * sc, z), CANOPY[(rs() * 4) | 0], 1.12);
  };
  // The boulevard median: a solid kerbed bed down the middle with trees, planters and lamps. It stops 10 m short of each crossing road.
  for (const [n, m] of EDGES) if (isBlv(n, m)) {
    const z = ZS[BLV], xa = NODES[n][0] + (hasCross(n, true) ? 10 : 0), xb = NODES[m][0] - (hasCross(m, true) ? 10 : 0), mx = (xa + xb) / 2;
    colliders.push({ minX: xa, maxX: xb, minZ: z - MED / 2, maxZ: z + MED / 2 });
    rims.push([mx, 0.2, z, xb - xa, 0.4, MED, 0]);
    gflat(xb - xa - 0.7, MED - 0.7, mx, 0.41, z, '#1d5a3a');
    for (let x = xa + 4; x < xb - 3; x += low ? 16 : 8) tree(x, z, 0.4, 0.8);
    for (let x = xa + 8; x < xb - 3; x += 8) gbox(1.8, 0.7, 1.8, x, 0.75, z, '#2c7a4a'); // a hedge planter between the trees
    for (let x = xa + 12; x < xb - 6; x += 24) lampPos.push([x, z]);
  }
  // The park: grass inside a clipped hedge, two crossing paths, a fountain on Lantern Way's line, solid trees. The hedge has 2.4 m gaps where the paths meet the street: people fit, the car does not.
  const pk = BLOCKS.find((q) => q.kind === 'park'), fx = XS[2], fzc = pk.cz, PY = 0.25;
  gflat(pk.w - 1.8, pk.d - 1.8, pk.cx, PY + 0.012, pk.cz, '#1b4a31');
  gflat(pk.w - 1.8, 3.2, pk.cx, PY + 0.026, fzc, '#6d6858'); gflat(3.2, pk.d - 1.8, fx, PY + 0.026, pk.cz, '#6d6858');
  gpush(greens, new THREE.CircleGeometry(7.5, 28).rotateX(-Math.PI / 2).translate(fx, PY + 0.04, fzc), '#7a7462');
  gpush(greens, new THREE.CylinderGeometry(3.7, 3.7, 0.8, 18).translate(fx, PY + 0.4, fzc), '#9a9484');
  gpush(trimGeos, new THREE.CircleGeometry(3.15, 20).rotateX(-Math.PI / 2).translate(fx, PY + 0.8, fzc), '#3fb6ff');
  gpush(greens, new THREE.CylinderGeometry(0.4, 0.55, 2.6, 8).translate(fx, PY + 1.3, fzc), '#b3ad9a');
  gpush(greens, new THREE.CylinderGeometry(1.5, 0.6, 0.4, 12).translate(fx, PY + 2.5, fzc), '#9a9484');
  gpush(trimGeos, new THREE.ConeGeometry(0.55, 1.5, 8).translate(fx, PY + 3.5, fzc), '#9fdcff');
  colliders.push({ minX: fx - 3.5, maxX: fx + 3.5, minZ: fzc - 3.5, maxZ: fzc + 3.5 });
  const hedge = (x0, z0, x1, z1) => { const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0; gbox(w, 0.9, d, mx, PY + 0.45, mz, '#245c3a'); colliders.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 }); };
  { const g = 1.2, e = 1.0, t = 0.8, X0 = pk.x0 + e, X1 = pk.x1 - e, Z0 = pk.z0 + e, Z1 = pk.z1 - e;
    for (const zz of [Z0, Z1]) { hedge(X0, zz - t / 2, fx - g, zz + t / 2); hedge(fx + g, zz - t / 2, X1, zz + t / 2); }
    for (const xx of [X0, X1]) { hedge(xx - t / 2, Z0 + t / 2, xx + t / 2, fzc - g); hedge(xx - t / 2, fzc + g, xx + t / 2, Z1 - t / 2); } }
  const ptrees = [];
  for (let k = 0; k < 400 && ptrees.length < (low ? 22 : 44); k++) {
    const x = pk.x0 + 4 + rs() * (pk.w - 8), z = pk.z0 + 4 + rs() * (pk.d - 8);
    if (Math.abs(z - fzc) < 3.4 || Math.abs(x - fx) < 3.4 || Math.hypot(x - fx, z - fzc) < 9 || ptrees.some(([q, p]) => Math.hypot(x - q, z - p) < 5)) continue;
    ptrees.push([x, z]); tree(x, z, PY, 0.8 + rs() * 0.5); colliders.push({ minX: x - 0.45, maxX: x + 0.45, minZ: z - 0.45, maxZ: z + 0.45 });
  }
  for (let x = pk.x0 + 10; x < pk.x1 - 6; x += 22) if (Math.abs(x - fx) > 10) lampPos.push([x, fzc + 2.6]);
  // The waterfront: a railing (posts and two rails, the collider is the strip beyond it) and a dark water plane that runs out to the horizon.
  rims.push([(XW + XE) / 2, 1.05, ZN - 0.15, XE - XW, 0.1, 0.16, 0], [(XW + XE) / 2, 0.55, ZN - 0.15, XE - XW, 0.06, 0.1, 0]);
  for (let x = XW + 2; x < XE; x += 3) rims.push([x, 0.55, ZN - 0.15, 0.14, 1.1, 0.14, 0]);
  const waterMat = low ? new THREE.MeshLambertMaterial({ color: '#0d3560', emissive: '#082244' }) : new THREE.MeshStandardMaterial({ color: '#0c3058', emissive: '#06203e', roughness: 0.15, metalness: 0.35 });
  const water = new THREE.Mesh(flat(1000, 330), waterMat); water.position.set(0, 0.04, ZN - 165); scene.add(water);
  inst(unit, new THREE.MeshLambertMaterial({ color: '#262c3c' }), bpad);
  inst(unit, new THREE.MeshLambertMaterial({ color: PAL.kerb }), rims);

  // A lamp must not stand in front of a billboard (its head would poke through the frame from the road): slide it sideways along the kerb, clear of the board.
  for (const D of DISTRICTS) for (const q of lampPos) {
    const dx = q[0] - D.sx, dz = q[1] - D.sz, lat = dx * Math.cos(D.rot) - dz * Math.sin(D.rot), dep = dx * Math.sin(D.rot) + dz * Math.cos(D.rot);
    if (Math.abs(lat) < 8 && Math.abs(dep) < 4) { const s = (lat < 0 ? -1 : 1) * (9.5 - Math.abs(lat)); q[0] += s * Math.cos(D.rot); q[1] -= s * Math.sin(D.rot); }
  }
  // No lamp head close to the spawn camera: up close it fills the corner as an orange blob.
  for (let n = lampPos.length - 1; n >= 0; n--) if (Math.hypot(lampPos[n][0] + 17, lampPos[n][1] - (ZE - 0.6)) < 19) lampPos.splice(n, 1);
  const poleMat = new THREE.MeshLambertMaterial({ color: '#1d2740' });
  // Lamp posts are not solid: the car knocks them over (pole and head are instances that tip about the base), and they stand up again later.
  const lampPole = inst(new THREE.CylinderGeometry(0.1, 0.14, 6, 6), poleMat, lampPos.map(([x, z]) => [x, 3, z]));
  const lampHead = inst(new THREE.SphereGeometry(0.4, 8, 6), new THREE.MeshBasicMaterial({ color: PAL.lamp }), lampPos.map(([x, z]) => [x, 6.2, z]));
  const lampFall = []; // { n, t, dx, dz }
  inst(flat(low ? 13 : 16, low ? 13 : 16), new THREE.MeshBasicMaterial({ map: radialTex('255,154,77'), transparent: true, opacity: low ? 0.4 : 0.5, depthWrite: false, blending: THREE.AdditiveBlending }), lampPos.map(([x, z]) => [x, 0.05, z]));
  // High only: faint streaks of lamp light on the wet road, pointing at the camera, plus real lights near the car.
  let streaks = null; const beamMats = []; const lights = [], nearD = [0, 0, 0, 0], nearI = [0, 0, 0, 0], strk = { x: 1e9, z: 1e9, dirty: true };
  if (high) {
    streaks = inst(flat(1.6, 13), new THREE.MeshBasicMaterial({ map: radialTex('255,170,100'), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }), lampPos.map(([x, z]) => [x, 0.06, z]));
    for (let n = 0; n < 4; n++) { const l = new THREE.PointLight('#ff9a4d', 90, 22, 2); l.position.set(0, 6, 0); scene.add(l); lights.push(l); }
  }

  // One billboard per district, on posts at the plaza edge facing the road. Medium and High add a tall soft light beam you can see from far away.
  const signPos = [], frameMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  signs.slice(0, DISTRICTS.length).forEach((s, n) => {
    const D = DISTRICTS[n], g = new THREE.Group(); g.position.set(D.sx, 0, D.sz); g.rotation.y = D.rot;
    const mesh = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
    const post = new THREE.BoxGeometry(0.3, 5.5, 0.3);
    for (const lx of [-4, 4]) colliders.push({ minX: D.sx + lx * Math.cos(D.rot) - 0.35, maxX: D.sx + lx * Math.cos(D.rot) + 0.35, minZ: D.sz - lx * Math.sin(D.rot) - 0.35, maxZ: D.sz - lx * Math.sin(D.rot) + 0.35 });
    mesh(post, poleMat, -4, 2.75, 0); mesh(post, poleMat, 4, 2.75, 0); mesh(new THREE.BoxGeometry(10.4, 5.4, 0.3), poleMat, 0, 6.2, 0);
    mesh(new THREE.PlaneGeometry(10, 5), new THREE.MeshBasicMaterial({ map: signTexture(s.title, s.level, D.accent) }), 0, 6.2, 0.2);
    for (const [w, h, x, y] of [[10.6, 0.14, 0, 8.95], [10.6, 0.14, 0, 3.45], [0.14, 5.5, -5.3, 6.2], [0.14, 5.5, 5.3, 6.2]]) mesh(vcol(new THREE.BoxGeometry(w, h, 0.12), D.accent), frameMat, x, y, 0.3);
    for (const x of [-3.5, 0, 3.5]) mesh(vcol(new THREE.BoxGeometry(0.5, 0.2, 0.3), D.accent), frameMat, x, 9.3, 0.7);
    bake(g);
    signPos.push({ sign: s, k: n, x: D.sx + Math.sin(D.rot) * 2, z: D.sz + Math.cos(D.rot) * 2 });
  });
  const lm = buildLandmarks({ bake, scene, colliders, signs, low });
  const avoid = [[-10, ZE - 2.2, 8], ...lm.info.landmarks.map((l) => [l.x, l.z, l.r || 12]), ...DISTRICTS.map((D) => [D.sx, D.sz, 8]), ...DISTRICTS.flatMap((D) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [D.cx + a * (D.w / 2 - 3), D.cz + b * (D.d / 2 - 3), 3]))];
  const OWN = { x: -17, z: ZE - 2.2, h: Math.PI / 2 }; // parked along the kerb west of the crossing, facing east towards the first job
  const parkedSpots = pickParked(lv, lampPos, rand(31), OWN);
  avoid.push(...parkedSpots.map((q) => [q.x, q.z, 3.2]));
  const play = buildPlay({ scene, low, lampPos, avoid });
  for (const [mat, geos] of buckets) { const mg = mergeGeometries(geos, false); if (mg) scene.add(new THREE.Mesh(mg, mat)); geos.forEach((q) => q.dispose()); }
  if (!low) {
    const bc = document.createElement('canvas'); bc.width = 8; bc.height = 128; const bctx = bc.getContext('2d'), bg = bctx.createLinearGradient(0, 0, 0, 128);
    bg.addColorStop(0, 'rgba(255,255,255,0)'); bg.addColorStop(0.35, 'rgba(255,255,255,0.05)'); bg.addColorStop(0.7, 'rgba(255,255,255,0.16)'); bg.addColorStop(1, 'rgba(255,255,255,0.38)'); bctx.fillStyle = bg; bctx.fillRect(0, 0, 8, 128);
    const beamTex = new THREE.CanvasTexture(bc), beamMat = (col) => new THREE.MeshBasicMaterial({ color: col, map: beamTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const beamGeo = new THREE.CylinderGeometry(3.2, 3.8, 60, 20, 1, true);
    for (const D of DISTRICTS.slice(0, signPos.length)) { const bm = beamMat(D.accent); beamMats.push(bm); const m = new THREE.Mesh(beamGeo, bm); m.position.set(D.cx, 30, D.cz); scene.add(m); }
  }

  // Waypoint marker and the route ribbon (a glowing accent strip on the road surface).
  const marker = new THREE.Mesh(new THREE.OctahedronGeometry(1.3), new THREE.MeshBasicMaterial({ color: ACCENT, fog: false })); marker.visible = false; scene.add(marker);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 46, 6), new THREE.MeshBasicMaterial({ color: ACCENT, fog: false, transparent: true, opacity: 0.85 })); pin.position.y = 23; pin.visible = false; scene.add(pin);
  // Job marker: a small bobbing diamond above the player's own parked car while the first job is open.
  const jobMark = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshBasicMaterial({ color: ACCENT, fog: false })); jobMark.scale.y = 1.7; jobMark.visible = false; scene.add(jobMark);
  const CHEV_MAX = 90, CHEV_GAP = 8, chevGeo = new THREE.BufferGeometry();
  chevGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.7, -0.6, 0, -0.5, 0, 0, -0.1, 0, 0, 0.7, 0, 0, -0.1, 0.6, 0, -0.5], 3));
  const chev = new THREE.InstancedMesh(chevGeo, new THREE.MeshBasicMaterial({ color: '#fff1de', transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }), CHEV_MAX);
  chev.frustumCulled = false; chev.renderOrder = 2; chev.visible = false; chev.count = 0; scene.add(chev);
  // Chevrons are laid out once per route. Each frame only the ones ahead of the car and a few metres from the camera are drawn.
  let chevAll = [], chevVis = [];
  function layoutChevrons() {
    chevAll = []; if (!route) return;
    for (let k = 1; k * CHEV_GAP < route.total - 4 && chevAll.length < CHEV_MAX; k++) { const q = pointAt(route.pts, k * CHEV_GAP); if (!q) break; chevAll.push({ x: q.x, z: q.z, h: q.h, s: k * CHEV_GAP }); }
  }
  function updateChevrons(along) {
    chevVis = [];
    if (!route) { chev.visible = false; chev.count = 0; return; }
    const fx = Math.sin(F.h), fz = Math.cos(F.h); let n = 0;
    for (const q of chevAll) {
      if (q.s < along + 6 || n >= CHEV_MAX) continue;
      if ((q.x - F.x) * fx + (q.z - F.z) * fz < 3) continue; // beside or behind the car
      if (Math.hypot(q.x - camPos.x, q.z - camPos.z) < 8) continue; // close to the camera
      dummy.position.set(q.x, 0.09, q.z); dummy.rotation.set(0, q.h, 0); dummy.scale.set(1.5, 1, 1.5); dummy.updateMatrix(); chev.setMatrixAt(n++, dummy.matrix); chevVis.push({ x: q.x, z: q.z });
    }
    chev.count = n; chev.visible = n > 0; chev.instanceMatrix.needsUpdate = true;
  }
  const rc = cv(128, 64), rx = rc.getContext('2d'), rimg = rx.createImageData(128, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 128; x++) {
    const edge = Math.exp(-((((y / 63) - 0.5) * 2.5) ** 2)), saw = 0.35 + 0.65 * Math.pow(1 - x / 128, 1.5), core = edge > 0.8 ? 1 : 0, o = (y * 128 + x) * 4;
    rimg.data.set([255, 100 + core * 20, 30 + core * 5, Math.round(255 * edge * saw)], o);
  }
  rx.putImageData(rimg, 0, 0);
  const ribTex = tex(rc, 4); ribTex.wrapT = THREE.ClampToEdgeWrapping;
  const ribMats = [new THREE.MeshBasicMaterial({ map: ribTex, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide })];
  if (!low) ribMats.push(new THREE.MeshBasicMaterial({ map: ribTex, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
  const carU = { value: new THREE.Vector3() };
  ribMats.forEach((m) => { // normal blending, and the strip fades out over the first 6 m in front of the car
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uCar = carU;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform vec3 uCar;').replace('#include <opaque_fragment>', 'gl_FragColor.a *= smoothstep(0.0, 6.0, distance(vW.xz, uCar.xz));\n#include <opaque_fragment>');
    };
  });
  const ribbons = ribMats.map((m, n) => { const q = new THREE.Mesh(new THREE.BufferGeometry(), m); q.visible = false; q.frustumCulled = false; q.userData.hw = n ? 1.4 : 0.6; scene.add(q); return q; });
  function ribbonGeo(pts, hw, y) {
    const pos = [], uv = [], idx = []; let cum = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz); if (len < 0.01) continue;
      const ux = dx / len, uz = dz / len, nx = -uz * hw, nz = ux * hw, s0 = i > 0 ? hw : 0, s1 = i < pts.length - 2 ? hw : 0;
      const ax = a.x - ux * s0, az = a.z - uz * s0, ex = b.x + ux * s1, ez = b.z + uz * s1, k = pos.length / 3;
      pos.push(ax + nx, y, az + nz, ax - nx, y, az - nz, ex + nx, y, ez + nz, ex - nx, y, ez - nz);
      uv.push((cum - s0) / 8, 0, (cum - s0) / 8, 1, (cum + len + s1) / 8, 0, (cum + len + s1) / 8, 1);
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); cum += len;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }

  const C = buildCar(), car = C.car; scene.add(car);
  const veh = createVehicles({ collide: (v) => collide(v, 1.1, 1, 1), scene, level: lv, C, parked: parkedSpots, own: { ...OWN, color: carColor || '#f6e3b0' }, r: rand(41), onHonk: () => audio.horn() });
  let driven = null; // the vehicle the player is driving (null on foot)
  car.visible = false; // the detailed car is drawn only while it is driven; every parked car is an instance
  const paintCar = (hex) => { C.body.color.set(hex); C.body.emissive.set(hex).multiplyScalar(0.45); veh.setColor(driven || veh.ownV, hex); if (!driven || driven === veh.ownV) lm.setCarColor(hex); };
  if (carColor) paintCar(carColor);
  // The driver door swings open on the car being entered or left. One panel on a hinge, drawn only while it moves (instances cannot swing).
  const doorMat = new THREE.MeshLambertMaterial({ color: '#f6e3b0', emissive: '#7d6840' }), doorPiv = new THREE.Group(), doorHinge = new THREE.Group();
  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.62, 1.15), doorMat); doorPanel.position.set(0, 0, -0.58); doorHinge.position.set(0.84, 0.76, 0.52); doorHinge.add(doorPanel); doorPiv.add(doorHinge); doorPiv.visible = false; scene.add(doorPiv);
  const DOOR_OPEN = 1.1; let door = null; // { v, a, dir (+1 opening, -1 closing, 0 held), hold }
  function doorStart(v, open, mir) { doorMat.color.set(v.color); doorMat.emissive.set(v.color).multiplyScalar(0.45); door = { v, m: mir ? -1 : 1, a: open ? DOOR_OPEN : 0, dir: open ? 0 : 1, hold: open ? 0.4 : 0 }; doorPiv.visible = true; }
  function doorClose() { if (door) { door.dir = -1; door.hold = 0; } }
  function doorStep(dt) {
    if (!door) return;
    if (door.dir === 0 && (door.hold -= dt) <= 0) door.dir = -1;
    door.a = Math.max(0, Math.min(DOOR_OPEN, door.a + door.dir * dt / 0.24 * DOOR_OPEN));
    if (door.dir > 0 && door.a >= DOOR_OPEN) door.dir = 99; // fully open: waits for doorClose
    if (door.dir === -1 && door.a <= 0) { door = null; doorPiv.visible = false; return; }
    doorPiv.position.set(door.v.x, door.v.y || 0, door.v.z); doorPiv.rotation.y = door.v.h; doorPiv.scale.x = door.m; doorHinge.rotation.y = -door.a;
  }
  const cone = new THREE.Mesh(new THREE.PlaneGeometry(8, 16), new THREE.MeshBasicMaterial({ map: coneTex(), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  cone.geometry.rotateX(Math.PI / 2); cone.position.set(0, 0.07, 10); car.add(cone);
  const rear = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({ map: radialTex('255,60,30'), transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  rear.rotation.x = Math.PI / 2; rear.position.set(0, 0.07, -3); car.add(rear);
  if (high) { const sl = new THREE.SpotLight('#fff1c9', 160, 34, 0.55, 0.7, 1.5); sl.position.set(0, 0.8, 1.9); sl.target.position.set(0, 0, 14); car.add(sl, sl.target); }
  const S = { x: OWN.x, z: OWN.z, h: OWN.h, vx: 0, vz: 0, steer: 0, y: 0, vy: 0, air: false, impact: 0 };
  // The player on foot: a position, a heading (forward is (sin h, cos h)) and a signed speed. F is whatever the HUD, route and prompts follow.
  const W = { x: OWN.x, z: ZE - 0.6, h: Math.PI, vx: 0, vz: 0, y: 0, sp: 0 };
  let F = W, onFoot = true, trans = null, hint = null, rideKey = '', goT = 0, actor = null, peds = null, cast = null, loadErr = null;
  let airT = 0, riseV = 0, bestAir = 0, lastAir = 0, pitch = 0; car.rotation.order = 'YXZ';
  const input = { left: 0, right: 0, go: 0, brake: 0, run: 0, ax: 0, ay: 0, hb: 0 }; // ax, ay: analog stick (-1..1); hb: handbrake
  // Skid marks and tyre smoke on Medium and High, one draw call each; Low has neither. Marks are a ring buffer of flat quads that fade by alpha.
  const MARKS = high ? 400 : low ? 0 : 200, PUFFS = high ? 60 : low ? 0 : 30, MARK_LIFE = 14, PUFF_LIFE = 1.1;
  const skidMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'attribute float aA; varying float vA; varying vec2 vU; void main() { vA = aA; vU = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float vA; varying vec2 vU; void main() { float e = 1.0 - pow(abs(vU.x - 0.5) * 2.0, 2.0); gl_FragColor = vec4(0.01, 0.012, 0.02, vA * 0.85 * e); }' });
  const smokeTex = radialTex('255,255,255', 64);
  const smokeMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: smokeTex } },
    vertexShader: 'attribute float aA; varying float vA; varying vec2 vU; void main() { vA = aA; vU = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; varying float vA; varying vec2 vU; void main() { gl_FragColor = vec4(0.62, 0.65, 0.72, texture2D(map, vU).a * vA * 0.5); }' });
  const fxMesh = (n, geo, mat, order) => {
    const m = new THREE.InstancedMesh(geo, mat, n), a = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); geo.setAttribute('aA', a);
    m.count = 0; m.visible = false; m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m;
  };
  const mk = { n: 0, i: 0, age: new Float32Array(MARKS), prev: [null, null], acc: 0 };
  const marks = MARKS ? fxMesh(MARKS, new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), skidMat, 1) : null;
  const pf = { i: 0, live: 0, acc: 0, age: new Float32Array(PUFFS), x: new Float32Array(PUFFS), y: new Float32Array(PUFFS), z: new Float32Array(PUFFS), vx: new Float32Array(PUFFS), vy: new Float32Array(PUFFS), vz: new Float32Array(PUFFS), sz: new Float32Array(PUFFS) };
  const puffs = PUFFS ? fxMesh(PUFFS, new THREE.PlaneGeometry(1, 1), smokeMat, 3) : null;
  function effects(dt) {
    if (!marks) return;
    const sp = Math.hypot(S.vx, S.vz), sh = Math.sin(S.h), ch = Math.cos(S.h), vl = -S.vx * ch + S.vz * sh, grounded = !onFoot && !S.air && S.y < 0.15;
    const slide = grounded && sp > 3.5 && ((input.hb && sp > 4) || Math.abs(vl) > 3.2), smoky = grounded && ((input.hb && (sp > 3 || input.go)) || (Math.abs(vl) > 4.5 && sp > 5));
    for (let w = 0; w < 2; w++) {
      if (!slide) { mk.prev[w] = null; continue; }
      const o = w ? 0.88 : -0.88, x = S.x - sh * 1.2 - ch * o, z = S.z - ch * 1.2 + sh * o, q = mk.prev[w];
      if (!q) { mk.prev[w] = [x, z]; continue; }
      const dx = x - q[0], dz = z - q[1], d = Math.hypot(dx, dz); if (d < 0.5) continue;
      dummy.position.set((x + q[0]) / 2, S.y + 0.058, (z + q[1]) / 2); dummy.rotation.set(0, Math.atan2(dx, dz), 0); dummy.scale.set(0.26, 1, d + 0.1); dummy.updateMatrix();
      marks.setMatrixAt(mk.i, dummy.matrix); mk.age[mk.i] = 0; marks.geometry.attributes.aA.setX(mk.i, 1); mk.i = (mk.i + 1) % MARKS; mk.n = Math.min(MARKS, mk.n + 1); mk.prev[w] = [x, z];
      marks.count = mk.n; marks.visible = true; marks.instanceMatrix.needsUpdate = true; marks.geometry.attributes.aA.needsUpdate = true;
    }
    if (mk.n && tick % 3 === 0) {
      const a = marks.geometry.attributes.aA; for (let k = 0; k < mk.n; k++) { mk.age[k] += dt * 3; a.setX(k, Math.max(0, 1 - mk.age[k] / MARK_LIFE)); } a.needsUpdate = true;
    }
    if (!puffs) return;
    pf.acc += dt * (smoky ? PUFFS / PUFF_LIFE * (0.6 + 0.4 * Math.min(1, sp / 8)) : 0);
    while (pf.acc >= 1) {
      pf.acc -= 1; const k = pf.i, o = (k & 1 ? 0.88 : -0.88); pf.i = (k + 1) % PUFFS;
      pf.age[k] = 0.0001; pf.x[k] = S.x - sh * 1.3 - ch * o; pf.z[k] = S.z - ch * 1.3 + sh * o; pf.y[k] = S.y + 0.25;
      pf.vx[k] = S.vx * 0.35 + (Math.random() - 0.5) * 1.2; pf.vz[k] = S.vz * 0.35 + (Math.random() - 0.5) * 1.2; pf.vy[k] = 0.5 + Math.random() * 0.7; pf.sz[k] = 0.7 + Math.random() * 0.5;
    }
    const a = puffs.geometry.attributes.aA; let live = 0;
    for (let k = 0; k < PUFFS; k++) {
      if (pf.age[k] <= 0) { continue; }
      pf.age[k] += dt; const u = pf.age[k] / PUFF_LIFE;
      if (u >= 1) { pf.age[k] = 0; a.setX(k, 0); dummy.scale.set(0, 0, 0); dummy.updateMatrix(); puffs.setMatrixAt(k, dummy.matrix); continue; }
      pf.x[k] += pf.vx[k] * dt; pf.y[k] += pf.vy[k] * dt; pf.z[k] += pf.vz[k] * dt; pf.vx[k] *= 1 - dt * 1.5; pf.vz[k] *= 1 - dt * 1.5; live++;
      dummy.position.set(pf.x[k], pf.y[k], pf.z[k]); dummy.quaternion.copy(camera.quaternion); dummy.scale.setScalar(pf.sz[k] * (1 + 2.2 * u)); dummy.updateMatrix();
      puffs.setMatrixAt(k, dummy.matrix); a.setX(k, Math.pow(1 - u, 1.3) * Math.min(1, u * 8));
    }
    puffs.count = PUFFS; pf.live = live; puffs.visible = live > 0; puffs.instanceMatrix.needsUpdate = true; a.needsUpdate = true;
  }
  // Orbit camera. On foot yaw is absolute; in the car it is an offset from the chase heading (ch). idle counts seconds since the last drag.
  const cam = { yaw: Math.PI / 2, pitch: 0.22, ch: 0, off: 0, poff: 0, idle: 9 };
  let shake = 0;
  // Intro fly-over: about 6 s from high above the harbour, along Meridian Blvd, over Orchard Park, then it blends into the normal camera.
  const FLY_S = 6, V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const flyPos = new THREE.CatmullRomCurve3([V3(-40, 105, -150), V3(-110, 50, -50), V3(-30, 28, -34), V3(50, 26, -30), V3(30, 40, 15), V3(-10, 22, 70)]);
  const flyLook = new THREE.CatmullRomCurve3([V3(-20, 0, -90), V3(-70, 0, -22), V3(0, 0, -22), V3(70, 0, -22), V3(0, 0, 6), V3(-17, 1, 86)]);
  let flyT = -1; const flyA = new THREE.Vector3(), flyB = new THREE.Vector3();
  let mode = 'walk', t0 = performance.now(), near = null, disposed = false, raf = 0, last = t0, speedShown = -1, frames = 0, ms = 0, spin = 0, rms = 0, roll = 0, fov = 60;
  let paused = false, wp = null, route = null, rt = 0, remShown = -1, pinned = -1, tick = 0;
  const camPos = new THREE.Vector3(S.x - 1, 26, ZE + 6), camLook = new THREE.Vector3(S.x + 2, 6, S.z - 1);
  const want = new THREE.Vector3(), wantLook = new THREE.Vector3(), dummy = new THREE.Object3D();

  function resize() {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  resize(); window.addEventListener('resize', resize);

  // Pushes a circle (the car, a person) out of every collider. Returns the closing speed of the hardest hit.
  // Cars (car = true) lose the normal speed, keep most of the tangential speed and rebound only a little (15 %, capped at 0.6 m/s).
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  let hardHits = 0; // closing hits on a wall or other hard collider (test counter)
  function collide(st = S, R = CAR_R, kb = 1, damp = 1, car = false) {
    let hit = 0;
    for (const b of colliders) {
      const cx = Math.max(b.minX, Math.min(st.x, b.maxX)), cz = Math.max(b.minZ, Math.min(st.z, b.maxZ));
      const dx = st.x - cx, dz = st.z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= R * R) continue;
      let n;
      if (d2 > 1e-6) { const d = Math.sqrt(d2); n = [dx / d, dz / d]; st.x = cx + n[0] * R; st.z = cz + n[1] * R; }
      else { // centre inside the box: push out through the nearest face
        const g = [[st.x - b.minX, -1, 0], [b.maxX - st.x, 1, 0], [st.z - b.minZ, 0, -1], [b.maxZ - st.z, 0, 1]].sort((p, q) => p[0] - q[0])[0];
        n = [g[1], g[2]]; st.x += n[0] * (g[0] + R); st.z += n[1] * (g[0] + R);
      }
      if (car) { st.wx = n[0]; st.wz = n[1]; st.wallT = 0.15; }
      const vn = st.vx * n[0] + st.vz * n[1];
      if (vn < 0) {
        if (car) {
          const sp = Math.hypot(st.vx, st.vz) || 1, e = Math.min(0.15 * -vn, 0.6), keep = 1 - 0.15 * Math.min(1, 2 * -vn / sp); // glancing: the sliding speed is scaled by 0.85 at 45 degrees and steeper, by less at shallower angles
          st.vx = (st.vx - vn * n[0]) * keep + e * n[0]; st.vz = (st.vz - vn * n[1]) * keep + e * n[1]; hit = Math.max(hit, -vn); if (-vn > 0.6) hardHits++;
          if (b.maxX - b.minX < 2 && b.maxZ - b.minZ < 2) { // a pole or post: a glancing or head-on hit rolls off to the nearer side instead of sticking
            const tx = -n[1], tz = n[0], vt0 = st.vx * tx + st.vz * tz, sd = Math.abs(vt0) > 0.3 ? Math.sign(vt0) : Math.sign((st.x - (b.minX + b.maxX) / 2) * tx + (st.z - (b.minZ + b.maxZ) / 2) * tz) || 1, vt = vt0 * sd, want = Math.min(2.4, 1.6 + 0.1 * -vn);
            if (vt < want) { st.vx += (want - vt) * tx * sd; st.vz += (want - vt) * tz * sd; }
          }
          if (st.h !== undefined && Math.hypot(st.vx, st.vz) > 1.5) { const sw = wrap(Math.atan2(st.vx, st.vz) - st.h) * (0.25 + 0.6 * Math.min(1, Math.max(0, (1 - -vn / sp) / 0.3))); st.h += sw; st.hLag = (st.hLag || 0) - sw; } // a glancing hit swings the nose along the wall (mostly), a head-on one barely turns it
        } else { st.vx -= kb * vn * n[0]; st.vz -= kb * vn * n[1]; st.vx *= damp; st.vz *= damp; }
      }
    }
    return hit;
  }

  // Lamp posts: the car tips one over (it falls away from the car over ~0.7 s and costs 5 % speed), and it stands up again after 30 s or when far away.
  const lampQ = new THREE.Quaternion(), lampV = new THREE.Vector3(), lampAx = new THREE.Vector3(), lampO = new THREE.Object3D(), lampDown = new Uint8Array(lampPos.length);
  function lampSet(n, a, dx, dz) {
    const [x, z] = lampPos[n]; lampAx.set(dz, 0, -dx); lampQ.setFromAxisAngle(lampAx, a); const s = Math.sin(a);
    for (const [m, h, r] of [[lampPole, 3, 0.14], [lampHead, 6.2, 0.4]]) {
      lampV.set(0, h, 0).applyQuaternion(lampQ); lampO.position.set(x + lampV.x, lampV.y + r * s, z + lampV.z); lampO.quaternion.copy(lampQ); lampO.scale.set(1, 1, 1); lampO.updateMatrix(); m.setMatrixAt(n, lampO.matrix); m.instanceMatrix.needsUpdate = true;
    }
  }
  function lampStep(dt) {
    const sp = Math.hypot(S.vx, S.vz);
    if (!onFoot && sp > 0.5 && S.y < 1.2) for (let n = 0; n < lampPos.length; n++) {
      const dx = lampPos[n][0] - S.x, dz = lampPos[n][1] - S.z; if (lampDown[n] || dx > 1.8 || dx < -1.8 || dz > 1.8 || dz < -1.8 || dx * dx + dz * dz > 1.5 * 1.5) continue;
      lampDown[n] = 1; const l = Math.hypot(dx, dz) || 1, ux = S.vx / sp * 0.7 + dx / l * 0.3, uz = S.vz / sp * 0.7 + dz / l * 0.3, ul = Math.hypot(ux, uz) || 1;
      lampFall.push({ n, t: 0, dx: ux / ul, dz: uz / ul }); S.vx *= 0.95; S.vz *= 0.95; audio.clunk(); if (sp > 10) shake = Math.max(shake, 0.06);
    }
    for (let i = lampFall.length - 1; i >= 0; i--) {
      const f = lampFall[i]; f.t += dt;
      if (f.t > 30 || Math.hypot(lampPos[f.n][0] - F.x, lampPos[f.n][1] - F.z) > 110) { lampSet(f.n, 0, 1, 0); lampDown[f.n] = 0; lampFall.splice(i, 1); continue; }
      if (f.t < 0.9) { const u = Math.min(1, f.t / 0.8); lampSet(f.n, 1.52 * u * u, f.dx, f.dz); }
    }
  }
  // The player on foot still bumps into a lamp post (a 0.3 m circle), unless it is lying down.
  function poleOut(st, R) {
    for (let n = 0; n < lampPos.length; n++) {
      const dx = st.x - lampPos[n][0]; if (dx > 1.2 || dx < -1.2 || lampDown[n]) continue; const dz = st.z - lampPos[n][1], d = Math.hypot(dx, dz), m = R + 0.15;
      if (d < m && d > 1e-6) { st.x = lampPos[n][0] + dx / d * m; st.z = lampPos[n][1] + dz / d * m; }
    }
  }

  // The car. Forward speed: strong pull off the line, easing to about 17.6 m/s (63 km/h). Steering is capped by lateral grip,
  // so the turning circle grows with speed. Velocity is kept in the world frame across the turn and only its sideways part
  // fades (fast when gripping, slowly under the handbrake), which is what lets the car slide.
  const CAR_TOP = 17.6, CAR_A = 6.3, CAR_REV = 6;
  function sim(dt) {
    const fx = Math.sin(S.h), fz = Math.cos(S.h), rx = -Math.cos(S.h), rz = Math.sin(S.h), hb = !!input.hb;
    let vf = S.vx * fx + S.vz * fz;
    const vl = S.vx * rx + S.vz * rz;
    if (input.go) vf += (vf < -0.3 ? 30 : CAR_A * (1 - (vf / CAR_TOP) ** 2)) * dt;
    else if (input.brake) vf += (vf > 0.5 ? -30 : -9 * (1 + vf / CAR_REV)) * dt;
    else if (vf) vf -= Math.sign(vf) * Math.min(Math.abs(vf), (1.5 + 0.006 * vf * vf) * dt);
    if (hb && vf) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 6 * dt);
    vf = Math.max(-CAR_REV, vf);
    const wx = vf * fx + vl * rx, wz = vf * fz + vl * rz;
    const tgt = input.left - input.right; S.steer += (tgt - S.steer) * Math.min(1, dt * (tgt ? 7 : 10));
    const av = Math.abs(vf), wmax = Math.min(av / 4, 18 / Math.max(av, 0.1)); // radius >= 4 m, lateral acceleration <= 18 m/s^2
    let dh = S.steer * wmax * (hb ? 1.45 : 1) * (vf < 0 ? -1 : 1) * dt;
    // Steering into a wall must not turn the nose square onto it (that kills all sliding speed): past ~30 degrees the turn stops.
    if (S.wallT > 0) {
      S.wallT -= dt; const sg = vf < 0 ? -1 : 1, into = sg * (Math.sin(S.h) * S.wx + Math.cos(S.h) * S.wz), into2 = sg * (Math.sin(S.h + dh) * S.wx + Math.cos(S.h + dh) * S.wz);
      if (into2 < into && into2 < -0.5) dh = 0;
    }
    S.h += dh;
    if (S.hLag) { S.hLag *= Math.exp(-dt / 0.1); if (Math.abs(S.hLag) < 1e-3) S.hLag = 0; } // the car body catches up with the nose swing after a hit over about 0.3 s
    const f2x = Math.sin(S.h), f2z = Math.cos(S.h), r2x = -Math.cos(S.h), r2z = Math.sin(S.h);
    const vf2 = wx * f2x + wz * f2z, vl2 = (wx * r2x + wz * r2z) * Math.exp(-(hb ? 1.7 : 9) * dt);
    S.vx = vf2 * f2x + vl2 * r2x; S.vz = vf2 * f2z + vl2 * r2z;
    S.x += S.vx * dt; S.z += S.vz * dt;
    const imp = Math.max(collide(S, CAR_R, 1, 1, true), veh.bump(S));
    S.impact = Math.max(imp, S.impact - 40 * dt); if (imp > 2) audio.thud(imp); if (imp > 8) shake = Math.max(shake, Math.min(0.5, 0.12 + imp * 0.02));
    // Height: the car follows a ramp up, leaves the top edge with the speed it was climbing at, and lands under gravity.
    const g = rampHeight(S.x, S.z);
    if (S.air) {
      S.vy -= 12 * dt; S.y += S.vy * dt; airT += dt;
      if (S.y <= g) { S.y = g; S.air = false; S.vy = 0; lastAir = airT; if (airT >= 0.5) { bestAir = Math.max(bestAir, airT); onStunt?.(airT, bestAir); } }
    } else if (S.y - g > 0.35) { S.air = true; S.vy = Math.min(9, Math.max(0, riseV)); airT = 0; }
    else { const y0 = S.y; S.y = g > S.y ? Math.min(g, S.y + 12 * dt) : g; riseV = S.y > y0 ? (S.y - y0) / dt : 0; }
  }

  // Camera on foot: the fraction (0..1) of the way from the head to the wanted camera spot before it would be inside a building.
  const bigBoxes = colliders.filter((b) => b.maxX - b.minX > 4 || b.maxZ - b.minZ > 4);
  function clipCam(sx, sz, ex, ez) {
    let t = 1; const dx = ex - sx, dz = ez - sz;
    for (const b of bigBoxes) {
      if (sx > b.minX && sx < b.maxX && sz > b.minZ && sz < b.maxZ) continue;
      let t0 = 0, t1 = 1;
      for (const [o, d, lo, hi] of [[sx, dx, b.minX, b.maxX], [sz, dz, b.minZ, b.maxZ]]) {
        if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { t0 = 2; break; } continue; }
        let a = (lo - o) / d, c = (hi - o) / d; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c);
      }
      if (t0 <= t1 && t0 < t) t = t0;
    }
    return Math.max(0.2, t - 0.06);
  }

  // On foot: W/S/A/D (or the stick) move relative to the camera and the character turns to face where it goes. Walk 1.6 m/s, run 4.5 m/s.
  // While getting into a car (trans) the character walks to the driver door by itself.
  const WALK = 1.6, RUN = 4.5;
  function simFoot(dt) {
    if (trans) {
      const k = 1 - Math.exp(-dt / 0.07), v = trans.v;
      if (trans.phase === 'walk') {
        const q = trans.path[trans.i], dx = q[0] - W.x, dz = q[1] - W.z, d = Math.hypot(dx, dz);
        if (d < 0.3) { if (trans.i < trans.path.length - 1) trans.i++; else { trans.phase = 'open'; trans.t2 = 0; doorStart(v, false, trans.mir); audio.door(); actor?.play('Interact'); } }
        else {
          const ex = dx / d * 4.2 - W.vx, ez = dz / d * 4.2 - W.vz, el = Math.hypot(ex, ez), ma = 14 * dt; if (el > ma) { W.vx += ex / el * ma; W.vz += ez / el * ma; } else { W.vx += ex; W.vz += ez; }
          W.h += wrap(Math.atan2(dx, dz) - W.h) * (1 - Math.exp(-dt / 0.06));
        }
        trans.stuck = Math.hypot(W.vx, W.vz) < 0.5 && d >= 0.3 ? (trans.stuck || 0) + dt : 0;
        if (trans.stuck > 0.4 || trans.t > 3.5) { if (trans.jack && !trans.drv) v.jacked = false; trans = null; hint = null; rideKey = ''; W.vx = W.vz = 0; W.sp = 0; actor?.update(dt, 0); return; } // blocked: the walk to the door is cancelled
      } else {
        W.vx -= W.vx * k; W.vz -= W.vz * k; trans.t2 += dt; W.h += wrap(Math.atan2(v.x - W.x, v.z - W.z) - W.h) * Math.min(1, dt * 10);
        if (trans.phase === 'open' && trans.t2 > 0.3) { trans.phase = 'in'; trans.t2 = 0; }
        else if (trans.phase === 'in') { W.vx = (v.x - W.x) * 6; W.vz = (v.z - W.z) * 6; if (trans.t2 > 0.24) { actor.holder.visible = false; doorClose(); trans.phase = 'close'; trans.t2 = 0; } }
        else if (trans.phase === 'close' && trans.t2 > 0.24) { enterCar(v); return; }
      }
      W.x += W.vx * dt; W.z += W.vz * dt; W.sp = Math.hypot(W.vx, W.vz); W.y = rampHeight(W.x, W.z); actor?.update(dt, W.sp); return;
    }
    const analog = !!(input.ax || input.ay);
    let ix = analog ? input.ax : input.right - input.left, iy = analog ? input.ay : input.go - input.brake;
    let mag = Math.hypot(ix, iy); if (mag > 1) { ix /= mag; iy /= mag; mag = 1; }
    if (mag < 0.12) mag = 0;
    const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
    const dx = sy * iy - cy * ix, dz = cy * iy + sy * ix; // forward (sy, cy) and right (-cy, sy) of the camera
    const run = mag > 0 && (analog ? mag > 0.85 : !!input.run), spd = mag === 0 ? 0 : run ? RUN : WALK * (analog ? Math.min(1, mag / 0.45) : 1);
    // Velocity is pulled to the wanted velocity by a limited acceleration (8 m/s^2 speeding up, 12 slowing down: 0 to run in about 0.55 s),
    // and the body turns to face where it goes with a ~0.08 s time constant (95 % of a 90 degree turn in about 0.25 s).
    const dl = Math.hypot(dx, dz) || 1, wx = dx / dl * spd, wz = dz / dl * spd, ex = wx - W.vx, ez = wz - W.vz, el = Math.hypot(ex, ez), sp0 = Math.hypot(W.vx, W.vz), ma = (spd >= sp0 ? 8 : 12) * dt;
    if (el > ma) { W.vx += ex / el * ma; W.vz += ez / el * ma; } else { W.vx = wx; W.vz = wz; }
    if (mag > 0) W.h += wrap(Math.atan2(dx, dz) - W.h) * (1 - Math.exp(-dt / 0.04));
    W.x += W.vx * dt; W.z += W.vz * dt;
    collide(W, 0.38, 1, 1); poleOut(W, 0.38); veh.pushOut(W, 0.38, 1, 1);
    W.sp = Math.hypot(W.vx, W.vz); W.y = rampHeight(W.x, W.z);
    actor?.update(dt, W.sp);
  }
  const pedCollide = (p, R) => collide(p, R, 1, 1);
  function stepWorld(dt) {
    if (trans) {
      trans.t += dt;
      if (trans.jack && !trans.drv && trans.t > 0.25 && peds) { trans.drv = peds.spawnDriver(trans.v, W) || true; }
      if (trans.t > 4) { enterCar(trans.v); doorClose(); }
    }
    if (onFoot) simFoot(dt); else { sim(dt); play.update(dt, S, () => audio.clunk()); } lampStep(dt);
    veh.step(dt, onFoot ? null : S, onFoot ? W : null); doorStep(dt);
    peds?.update(dt, F, onFoot ? null : S, veh.moving());
  }
  function enterCar(v) {
    if (v.role === 'traffic') { veh.jack(v); onCarjack?.(); }
    Object.assign(S, { hLag: 0, x: v.x, z: v.z, h: v.h, vx: 0, vz: 0, steer: 0, y: 0, vy: 0, air: false });
    if (door && door.v !== v) { door = null; doorPiv.visible = false; }
    v.driven = true; if (v.role !== 'own') veh.park(v); v.driven = true; driven = v;
    C.body.color.set(v.color); C.body.emissive.set(v.color).multiplyScalar(0.45);
    car.visible = true; if (actor) actor.holder.visible = false;
    if (actor) audio.door();
    onFoot = false; F = S; trans = null; pitch = 0; cam.ch = v.h; cam.off = 0; cam.poff = 0; onRide?.({ onFoot: false, hint: 'exit' }); rideKey = 'false|exit'; hint = 'exit';
  }
  const free = (x, z) => x > XW + 1 && x < XE - 1 && z > ZN + 1 && z < ZE - 1 && !colliders.some((b) => x > b.minX - 0.45 && x < b.maxX + 0.45 && z > b.minZ - 0.45 && z < b.maxZ + 0.45) && !veh.list.some((q) => !q.driven && Math.hypot(q.x - x, q.z - z) < 1.9);
  const NEAR_CAR = 3; // F reaches a car whose middle is within 3 m
  function exitCar() {
    if (!actor || S.y > 0.3) return false;
    if (Math.hypot(S.vx, S.vz) > 7) { onToast?.('Slow down to get out'); return false; }
    const rx = -Math.cos(S.h), rz = Math.sin(S.h), fx = Math.sin(S.h), fz = Math.cos(S.h);
    // Driver side (the left) first, then the other side, the ends, then a widening ring until something is free.
    const spots = [[-2.1, 0], [-2.1, 2.4], [-2.1, -2.4], [2.1, 0], [2.1, 2.4], [2.1, -2.4], [0, -3.6], [0, 3.6], [-3.4, 0], [3.4, 0]];
    for (let r = 2.6; r <= 6; r += 0.8) for (let a = 0; a < 16; a++) spots.push([-Math.cos(a * Math.PI / 8) * r, Math.sin(a * Math.PI / 8) * r]);
    let q = spots.map(([a, b]) => [S.x + rx * a + fx * b, S.z + rz * a + fz * b]).find(([x, z]) => free(x, z)); if (!q) q = [S.x - rx * 2.1, S.z - rz * 2.1];
    Object.assign(W, { x: q[0], z: q[1], h: S.h, vx: 0, vz: 0, sp: 0, y: 0 });
    const v = driven; v.x = S.x; v.z = S.z; v.h = S.h; v.driven = false; driven = null;
    S.vx = S.vz = 0; S.steer = 0; S.hLag = 0; car.visible = false; actor.holder.visible = true; onFoot = true; F = W; rideKey = ''; actor.busy = 0; cam.yaw = S.h; cam.pitch = 0.22; cam.idle = 9;
    audio.door(); doorStart(v, true); // the door swings open beside the character, then shuts behind them
    if (race) { raceQuit('exit'); onToast?.('Race cancelled'); }
    return true;
  }
  // F: get out of the car, or get into the nearest one. The character walks to the driver door first. A traffic car is carjacked: its driver steps out and runs.
  function carAction() {
    if (mode !== 'drive' || paused || trans || !actor) return false;
    if (!onFoot) return exitCar();
    const v = veh.nearest(W.x, W.z, NEAR_CAR); if (!v) return false;
    const fx = Math.sin(v.h), fz = Math.cos(v.h), lx = Math.cos(v.h), lz = -Math.sin(v.h), door = [v.x + lx * 1.5, v.z + lz * 1.5];
    const side = (W.x - v.x) * lx + (W.z - v.z) * lz, sg = (W.x - v.x) * fx + (W.z - v.z) * fz < 0 ? -1 : 1;
    // Passenger side: go to the near door and slide across (the door swings on that side). If a wall is in the way, walk round to the driver door.
    const pd = [v.x - lx * 1.5, v.z - lz * 1.5], mir = side <= -0.3 && !colliders.some((b) => pd[0] > b.minX - 0.45 && pd[0] < b.maxX + 0.45 && pd[1] > b.minZ - 0.45 && pd[1] < b.maxZ + 0.45);
    const path = mir ? [pd] : side > -0.3 ? [door] : [[v.x + fx * sg * 3.4 + lx * 1.5, v.z + fz * sg * 3.4 + lz * 1.5], door];
    trans = { mir, t: 0, v, jack: v.role === 'traffic', drv: null, path, i: 0, phase: 'walk', t2: 0 };
    if (trans.jack) { v.jacked = true; v.v = 0; }
    return true;
  }
  // Characters load after the street is up, from public/outside/chars. If they fail, the player simply starts in the car.
  Promise.all([import('./characters.js'), import('./people.js')]).then(async ([ch, pe]) => {
    cast = await ch.loadCast(ch.CAST[lv]); if (disposed) return;
    actor = new ch.Actor(cast, ch.PLAYER, { height: 1.78 }); actor.holder.visible = onFoot; scene.add(actor.holder);
    peds = pe.createPeds({ scene, cast, level: lv, collide: pedCollide, poles: { pos: lampPos, down: lampDown }, r: rand(97) }); peds.scatter(W, 14, 70);
    if (mode === 'drive' && !driven && !onFoot) { /* started in the car before the characters arrived */ }
  }).catch((e) => { loadErr = String(e); console.warn('outside characters failed', e); });

  // Waypoint and route. The route is the shortest road path from the car; it is rebuilt when the car leaves it.
  function buildRoute() {
    if (!wp) { route = null; chevAll = []; ribbons.forEach((q) => { q.visible = false; }); marker.visible = false; pin.visible = false; updateChevrons(0); return; }
    const pts = wp.race ? racePath() : findRoute({ x: F.x, z: F.z }, wp); route = { pts, total: pathLen(pts) }; layoutChevrons();
    ribbons.forEach((q) => { q.geometry.dispose(); q.geometry = ribbonGeo(pts, q.userData.hw, 0.07); q.visible = pts.length > 1; });
    marker.position.set(wp.x, 4, wp.z); marker.visible = !wp.race; pin.position.x = wp.x; pin.position.z = wp.z; pin.visible = !wp.race; updateChevrons(0);
  }
  // A race follows its designed leg (with its via points), not the shortest path, which would turn the player back.
  function racePath() {
    const leg = RACE.legs[race.i], pr = nearestOnPath(leg, F.x, F.z), join = pointAt(leg, pr.along);
    let acc = 0;
    const rest = leg.filter((q, i) => { if (i) acc += Math.hypot(q.x - leg[i - 1].x, q.z - leg[i - 1].z); return acc > pr.along + 0.1; });
    const head = pr.d <= 9 ? [{ x: F.x, z: F.z }, join] : findRoute({ x: F.x, z: F.z }, join);
    return head.concat(rest).filter((p, i, a) => i === 0 || Math.hypot(p.x - a[i - 1].x, p.z - a[i - 1].z) > 0.05);
  }
  // "Turn around": the car has faced away from the way ahead for a second. It clears once the car faces it again.
  let back = false, awayT = 0;
  const resetBack = () => { back = false; awayT = 0; };
  const turnNow = (along) => (back ? { type: 'uturn', dist: 0 } : nextTurn(route.pts, along));
  function backTick(dt) {
    if (onFoot || !wp || !route) { if (back) { resetBack(); report(true); } return; }
    const pr = nearestOnPath(route.pts, F.x, F.z), aim = route.total - pr.along > 10 ? pointAt(route.pts, pr.along + 10) : wp;
    const ax = aim.x - F.x, az = aim.z - F.z, len = Math.hypot(ax, az);
    if (len < 4) return;
    const dot = (Math.sin(S.h) * ax + Math.cos(S.h) * az) / len, reversingThere = S.vx * ax + S.vz * az > len;
    if (back) { if (dot > 0) { resetBack(); report(true); } return; }
    awayT = dot < -0.5 && !reversingThere ? awayT + dt : 0;
    if (awayT > 1) { back = true; report(true); }
  }
  function report(force) {
    if (!wp || !route) { if (remShown !== -1) { remShown = -1; onRoute?.(null); } return; }
    const pr = nearestOnPath(route.pts, F.x, F.z), rem = Math.round(Math.max(0, route.total - pr.along) / 5) * 5, turn = turnNow(pr.along), key = rem + (turn ? turn.type + turn.dist : '');
    updateChevrons(pr.along);
    if (force || key !== remShown) { remShown = key; onRoute?.({ remaining: rem, turn, idx: wp.d, name: wp.d != null ? destName(wp.d) : wp.label || null }); }
  }
  const placeObjs = PLACES.map((p) => ({ place: true, id: p.id, title: p.name }));
  const nearObj = (k) => (k < ND ? signs[k] : placeObjs[k - ND]);
  const destName = (k) => (k < ND ? signs[k]?.title : PLACES[k - ND].name);
  function setWaypoint(x, z, d = null, label = null) {
    if (race) return null; // the race owns the route
    const q = d != null && DESTS[d] ? { x: DESTS[d].tx, z: DESTS[d].tz } : snap(x, z);
    wp = { x: q.x, z: q.z, d: d != null && DESTS[d] ? d : null, label }; resetBack(); buildRoute(); report(true); return { ...wp };
  }
  function clearWaypoint() { if (race) return; wp = null; resetBack(); buildRoute(); report(true); }
  function arrive() {
    const d = wp.d; if (onFoot && wp.label === 'Race start') onToast?.('Get in a car to race'); clearWaypoint();
    if (d != null && nearObj(d)) { pinned = d; near = nearObj(d); onNear(near); }
  }

  // Checkpoint race. The gates are one InstancedMesh (start line gate when idle, the next gate and a dimmer one after it while racing).
  const RN = RACE.cps.length;
  let race = null, raceReady = false, snapCam = false;
  const gateGeo = mergeGeometries([[0.32, 5.2, 0.32, -4.6, 2.6], [0.32, 5.2, 0.32, 4.6, 2.6], [9.5, 0.9, 0.12, 0, 4.9], [9.2, 0.06, 0.9, 0, 0.06]].map(([w, h, d, x, y]) => new THREE.BoxGeometry(w, h, d).translate(x, y, 0)));
  const gate = new THREE.InstancedMesh(gateGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }), 2);
  gate.frustumCulled = false; gate.count = 1; scene.add(gate);
  const GCOL = { start: '#d9cda8', next: '#ff8a3d', after: '#5a3322' }, gc = new THREE.Color();
  function setGates() {
    const list = !race ? [[RACE.start, GCOL.start]] : [[RACE.cps[race.i], race.i === RN - 1 ? GCOL.start : GCOL.next], ...(race.i + 1 < RN ? [[RACE.cps[race.i + 1], GCOL.after]] : [])];
    list.forEach(([c, col], n) => { dummy.position.set(c.x, 0, c.z); dummy.rotation.set(0, c.ry, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); gate.setMatrixAt(n, dummy.matrix); gate.setColorAt(n, gc.set(col)); });
    gate.count = list.length; gate.instanceMatrix.needsUpdate = true; gate.instanceColor.needsUpdate = true;
  }
  setGates();
  const emitRace = (extra) => onRace?.({ ready: raceReady, active: !!race, i: race ? race.i : 0, n: RN, best: readBest(), ...extra });
  function raceLeg() { const c = RACE.cps[race.i]; wp = { x: c.x, z: c.z, d: null, race: true }; resetBack(); buildRoute(); report(true); }
  function raceStart() {
    if (race || mode !== 'drive' || onFoot || paused || trans) return false;
    if (Math.hypot(F.x - RACE.start.x, F.z - RACE.start.z) > RACE_START_RADIUS + 3) return false;
    race = { i: 0, t: 0 }; raceReady = false; wp = null; audio.check(); raceLeg(); setGates(); emitRace({ event: 'start' }); return true;
  }
  function raceQuit(why) {
    if (!race) return false;
    race = null; wp = null; resetBack(); buildRoute(); report(true); setGates(); emitRace({ event: 'quit', why }); return true;
  }
  function raceFinish() {
    const t = race.t, prev = readBest(), isBest = !prev || t < prev; if (isBest) writeBest(t);
    race = null; wp = null; resetBack(); buildRoute(); report(true); setGates(); audio.finish(); emitRace({ event: 'finish', time: t, best: isBest ? t : prev, isBest });
  }
  function raceTick(dt) {
    if (race) {
      race.t += dt; const c = RACE.cps[race.i];
      if (!onFoot && (F.x - c.x) ** 2 + (F.z - c.z) ** 2 < RACE_RADIUS ** 2) {
        race.i++;
        if (race.i >= RN) raceFinish(); else { audio.check(); raceLeg(); setGates(); emitRace({ event: 'cp' }); }
      }
    } else {
      const r = !onFoot && !trans && (F.x - RACE.start.x) ** 2 + (F.z - RACE.start.z) ** 2 < RACE_START_RADIUS ** 2;
      if (r !== raceReady) { raceReady = r; emitRace(); }
    }
  }
  // Teleport to the road in front of a destination, facing it. On foot the player stands a little towards the kerb. Not during a race.
  function jumpTo(k) {
    const D = DESTS[k]; if (!D || race || mode !== 'drive' || trans) return false;
    const dx = D.cx - D.tx, dz = D.cz - D.tz, h = Math.atan2(dx, dz), len = Math.hypot(dx, dz) || 1;
    if (onFoot) { Object.assign(W, { x: D.tx + dx / len * 3.5, z: D.tz + dz / len * 3.5, h, vx: 0, vz: 0, sp: 0, y: 0 }); cam.yaw = h; cam.pitch = 0.22; cam.idle = 9; }
    else { Object.assign(S, { hLag: 0, x: D.tx, z: D.tz, h, vx: 0, vz: 0, steer: 0, y: 0, vy: 0, air: false }); cam.ch = h; cam.off = 0; cam.poff = 0; pitch = 0; }
    snapCam = true; pinned = -1; resetBack(); if (wp) buildRoute();
    return true;
  }
  // Puts the car just behind the start line, facing the first leg. A player on foot gets their own car there.
  function jumpToRace() {
    if (race || mode !== 'drive' || trans) return false;
    if (onFoot) enterCar(veh.ownV);
    const st = RACE.start, a = RACE.legs[0].find((q) => Math.hypot(q.x - st.x, q.z - st.z) > 3), h = Math.atan2(a.x - st.x, a.z - st.z);
    Object.assign(S, { hLag: 0, x: st.x - Math.sin(h) * 4, z: st.z - Math.cos(h) * 4, h, vx: 0, vz: 0, steer: 0, y: 0, vy: 0, air: false });
    cam.ch = h; cam.off = 0; cam.poff = 0; pitch = 0; snapCam = true; pinned = -1; resetBack(); if (wp) buildRoute();
    return true;
  }

  const tailOff = new THREE.Color('#c4261a'), tailOn = new THREE.Color('#ff5a30');
  function frame(now) {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000), rdt = Math.min(0.25, (now - last) / 1000); last = now; tick++;
    if (mode === 'drive' && !paused) { frames++; ms += dt * 1000; stepWorld(dt); effects(dt); raceTick(rdt); } else veh.step(0, onFoot ? null : S, onFoot ? W : null);
    car.position.set(S.x, S.y, S.z); car.rotation.y = S.h + (S.hLag || 0);
    if (actor) { actor.holder.position.set(W.x, W.y, W.z); actor.holder.rotation.y = W.h; }
    { const sp0 = Math.hypot(S.vx, S.vz), want0 = S.air ? -Math.atan2(S.vy, Math.max(sp0, 6)) * 0.7 : (S.y > 0.05 && S.y < RAMP_TOP && !S.air ? -Math.atan(RAMP_SLOPE) : 0); pitch += (want0 - pitch) * Math.min(1, dt * 10); car.rotation.x = pitch; }
    const spd = Math.hypot(S.vx, S.vz), vf = S.vx * Math.sin(S.h) + S.vz * Math.cos(S.h), braking = mode === 'drive' && input.brake && vf > 0.5, lit = braking || (mode === 'drive' && vf < -0.5); // brake or reverse lights
    spin += vf * dt / 0.36; C.spin.forEach((w) => { w.rotation.x = spin; });
    C.steer.forEach((p) => { p.rotation.y = S.steer * 0.45; });
    roll += (-S.steer * Math.min(1, spd / 14) * 0.05 - roll) * Math.min(1, dt * 6); C.rig.rotation.z = roll;
    C.rig.rotation.x += ((braking ? 0.025 : 0) - C.rig.rotation.x) * Math.min(1, dt * 8);
    C.tail.color.copy(lit ? tailOn : tailOff); rear.material.opacity = lit ? 0.6 : 0.18;
    carU.value.set(F.x, 0, F.z);
    audio.update({ sp: spd, top: CAR_TOP, throttle: input.go ? 1 : 0, slip: S.vx * -Math.cos(S.h) + S.vz * Math.sin(S.h), hb: !!input.hb, inCar: !onFoot, live: mode === 'drive' && !paused, rev: vf < -0.4 });
    if (onFoot && mode === 'drive' && !paused) audio.foot(actor, W.sp > 0.3);
    if (jobMark.visible) { jobMark.position.set(veh.ownV.x, 1.95 + Math.sin(now / 280) * 0.2, veh.ownV.z); jobMark.rotation.y += dt * 2; }
    if (wp) { marker.rotation.y += dt * 1.6; marker.position.y = 4 + Math.sin(now / 400) * 0.4; ribTex.offset.x -= dt * 0.9; }
    if (mode === 'drive') {
      const k = 1 - Math.exp(-dt * 3.4), fx = Math.sin(F.h), fz = Math.cos(F.h), fspd = Math.hypot(F.vx, F.vz);
      const tall = Math.min(1, Math.max(0, (1.1 - camera.aspect) / 0.6)); // portrait phones: pull the camera back and up
      let tf; cam.idle += dt;
      if (onFoot) {
        // After ~2 s without a drag the camera eases back behind a walking player (not when they walk toward it).
        if (cam.idle > 1.2 && W.sp > 0.8) { const dd = wrap(W.h - cam.yaw); if (Math.abs(dd) < 1.9) cam.yaw += dd * (1 - Math.exp(-dt * 2)); }
        const d = 4.2 + 2.6 * tall, cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
        const t = clipCam(F.x, F.z, F.x - sy * d * cp, F.z - cy * d * cp);
        want.set(F.x - sy * d * cp * t, Math.max(0.6, 1.3 + W.y + d * sp * t + 0.5 * (1 - t) + 1.2 * tall), F.z - cy * d * cp * t); wantLook.set(F.x + sy * 0.8, 1.3 + W.y, F.z + cy * 0.8);
        const kk = snapCam ? 1 : 1 - Math.exp(-dt * 5.5); camPos.lerp(want, kk); camLook.lerp(wantLook, Math.min(1, kk * 1.5)); tf = 60 + 3 * Math.min(1, fspd / 4.5);
        { const t2 = clipCam(F.x, F.z, camPos.x, camPos.z); if (t2 < 0.93) { camPos.x = F.x + (camPos.x - F.x) * t2; camPos.z = F.z + (camPos.z - F.z) * t2; } } // the lagging camera never ends up inside a building
      } else {
        // Chase camera: the heading it follows lags the car a little, it looks into the turn, and a drag swings it round and back after ~1.5 s.
        cam.ch += wrap(S.h - cam.ch) * (1 - Math.exp(-dt * 4.5));
        if (cam.idle > 1.5) { const q = Math.exp(-dt * 3); cam.off *= q; cam.poff *= q; }
        const yaw = cam.ch + cam.off, dist = 7.2 + 4.8 * tall, sy = Math.sin(yaw), cy = Math.cos(yaw);
        want.set(S.x - sy * dist, 3.1 + 2.2 * tall + fspd * 0.03 + cam.poff * 5 + Math.min(S.y * 0.3, 0.6), S.z - cy * dist);
        wantLook.set(S.x + fx * (5 + 3 * tall) + Math.cos(S.h) * S.steer * 2.2, 1.0, S.z + fz * (5 + 3 * tall) - Math.sin(S.h) * S.steer * 2.2);
        const kk = snapCam ? 1 : 1 - Math.exp(-dt * 7); camPos.lerp(want, kk); camLook.lerp(wantLook, Math.min(1, kk * 1.4)); tf = 60 + 6 * Math.min(1, fspd / CAR_TOP);
      }
      if (flyT >= 0) {
        flyT += dt; const u = Math.min(1, flyT / FLY_S), e = u * u * (3 - 2 * u), w = Math.min(1, Math.max(0, (flyT - (FLY_S - 1.1)) / 1.1)), bl = w * w * (3 - 2 * w);
        flyPos.getPoint(e, flyA); flyLook.getPoint(e, flyB); camPos.lerpVectors(flyA, camPos, bl); camLook.lerpVectors(flyB, camLook, bl); tf = 60;
        if (flyT >= FLY_S) { flyT = -1; onFly?.(); }
      }
      snapCam = false;
      fov += (tf - fov) * Math.min(1, dt * 3);
      if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
      const spd = fspd;
      // The prompt is for the district the player is in, or the one they were sent to. Nothing is shown for signs seen on the way.
      let inD = -1; for (const p of signPos) { const D = DISTRICTS[p.k]; if (Math.abs(F.x - D.cx) < D.w / 2 + 3 && Math.abs(F.z - D.cz) < D.d / 2 + 3) inD = p.k; }
      let best = null;
      const ref = (k) => (k < ND ? [DISTRICTS[k].cx, DISTRICTS[k].cz, 45] : [DESTS[k].tx, DESTS[k].tz, 22]);
      if (pinned >= 0 && Math.hypot(F.x - ref(pinned)[0], F.z - ref(pinned)[1]) < ref(pinned)[2]) best = nearObj(pinned);
      else {
        pinned = -1; if (inD >= 0) best = signs[inD];
        else if (spd < 5) PLACES.forEach((q, j) => { if (!best && Math.hypot(F.x - q.tx, F.z - q.tz) < 9) best = placeObjs[j]; });
      }
      if (best !== near) { near = best; onNear(near); }
      const sp = Math.round(spd * 3.6); if (sp !== speedShown) { speedShown = sp; onSpeed?.(sp); }
      if (wp && route) {
        if (!wp.race && Math.hypot(F.x - wp.x, F.z - wp.z) < 10) arrive();
        else if ((rt += dt) > 0.25) { rt = 0; if (nearestOnPath(route.pts, F.x, F.z).d > 9) buildRoute(); report(); }
      }
      backTick(dt);
      // What F would do right now: get in, take a traffic car, or get out.
      let h2 = null;
      if (!trans && !paused) { if (onFoot) { const v = actor ? veh.nearest(W.x, W.z, NEAR_CAR) : null; h2 = v ? (v.role === 'traffic' ? 'jack' : 'enter') : null; } else if (actor) h2 = 'exit'; }
      const key = `${onFoot}|${h2}`; if (key !== rideKey) { rideKey = key; hint = h2; onRide?.({ onFoot, hint: h2 }); }
    } else {
      // The camera glides out of the window and down to the kerb beside the car.
      const e = Math.min(1, (now - t0) / 2400), k = e * e * (3 - 2 * e);
      camPos.set(THREE.MathUtils.lerp(S.x - 1, S.x - 7, k), THREE.MathUtils.lerp(26, 2.4, k), THREE.MathUtils.lerp(ZE + 6, ZE - 0.6, k));
      camLook.set(S.x + 2, THREE.MathUtils.lerp(6, 0.9, k), THREE.MathUtils.lerp(S.z - 1, S.z, k));
    }
    shake *= Math.exp(-dt * 6); if (shake < 0.005) shake = 0;
    camera.position.set(camPos.x + (Math.random() - 0.5) * shake, camPos.y + (Math.random() - 0.5) * shake, camPos.z + (Math.random() - 0.5) * shake); camera.lookAt(camLook); sky.position.copy(camPos);
    lm.update(now); if (wp && route) updateChevrons(nearestOnPath(route.pts, F.x, F.z).along);
    if (beamMats.length) { // up close the additive beam would blow out the view, so it thins out near the camera
      let dn = 1e9; for (const D of DISTRICTS) dn = Math.min(dn, Math.hypot(camPos.x - D.cx, camPos.z - D.cz));
      const o = 0.12 + 0.88 * Math.min(1, Math.max(0, (dn - 6) / 30)); for (const bm of beamMats) bm.opacity = o;
    }
    if (high) {
      if (tick % 4 === 0) { // the four lamps nearest the car get real lights (a top-4 scan, no allocation)
        for (let n = 0; n < 4; n++) nearD[n] = Infinity;
        for (let n = 0; n < lampPos.length; n++) {
          const lp = lampPos[n], d = (lp[0] - F.x) ** 2 + (lp[1] - F.z) ** 2;
          if (d >= nearD[3]) continue;
          let k = 3; while (k > 0 && nearD[k - 1] > d) { nearD[k] = nearD[k - 1]; nearI[k] = nearI[k - 1]; k--; }
          nearD[k] = d; nearI[k] = n;
        }
        lights.forEach((l, n) => { const lp = lampPos[nearI[n]]; if (lp) l.position.set(lp[0], 6, lp[1]); });
      }
      // The light streaks only need turning towards the camera when it has moved a little, and only for lamps in view range.
      if (Math.abs(camPos.x - strk.x) + Math.abs(camPos.z - strk.z) > 0.6 || strk.dirty) {
        strk.x = camPos.x; strk.z = camPos.z; strk.dirty = false;
        for (let n = 0; n < lampPos.length; n++) {
          const lx = lampPos[n][0], lz = lampPos[n][1], dx = camPos.x - lx, dz = camPos.z - lz, d2 = dx * dx + dz * dz;
          if (d2 > 14400) { dummy.scale.set(0, 0, 0); dummy.position.set(lx, -5, lz); } else { const d = Math.sqrt(d2) || 1; dummy.position.set(lx + dx / d * 5.5, 0.06, lz + dz / d * 5.5); dummy.rotation.set(0, Math.atan2(dx, dz), 0); dummy.scale.set(1, 1, 1); }
          dummy.updateMatrix(); streaks.setMatrixAt(n, dummy.matrix);
        }
        streaks.instanceMatrix.needsUpdate = true;
      }
    }
    const r0 = performance.now(); renderer.render(scene, camera); if (mode === 'drive' && !paused) rms += performance.now() - r0;
  }
  raf = requestAnimationFrame(frame);

  return {
    input,
    state: S,
    ...(TEST ? {
      // Test hooks (window.__OUTSIDE_TEST__ must be set before the page loads).
      actorRef() { return actor; },
      // True when a person standing at (x, z) would be inside a building, post or car.
      blocked: (x, z) => !free(x, z),
      hideTraffic(on) { veh.hideTraffic(on); },
      // Puts a pedestrian ahead of the driven car so it will be hit.
      rigPedHit(scared) { const i = peds ? peds.rigHit(S, !!scared) : -1; return i; },
      // Hands the player their own car.
      ownCar() { if (!onFoot) exitCar(); if (trans || !actor) return false; Object.assign(W, { x: veh.ownV.x - 3, z: veh.ownV.z - 1, sp: 0 }); trans = null; enterCar(veh.ownV); return true; },
      // Puts every pedestrian between dmin and dmax metres of (x, z).
      gatherPeds(x, z, dmin = 8, dmax = 40) { peds?.scatter({ x, z }, dmin, dmax); },
      agePropsForTest(sec) { play.ageAll(sec); },
      // Runs n physics steps of dt seconds without rendering (scripted drives); hardHits counts closing hits on walls, since the last reset.
      simSteps(n, dt, each) { for (let i = 0; i < n; i++) { if (each) each(i); stepWorld(dt); } },
      hardHits(reset) { const v = hardHits; if (reset) hardHits = 0; return v; },
      lampsDown: () => lampFall.length,
      doorInfo: () => (door ? { a: door.a, m: door.m } : null),
      // Drive probe: the rendered camera (position and look point), the signed distance from a point to the nearest building box (negative inside).
      camState: () => ({ x: camPos.x, y: camPos.y, z: camPos.z, lx: camLook.x, lz: camLook.z }),
      boxDist: (x, z) => bigBoxes.reduce((m, b) => { const dx = Math.max(b.minX - x, 0, x - b.maxX), dz = Math.max(b.minZ - z, 0, z - b.maxZ), d = dx || dz ? Math.hypot(dx, dz) : -Math.min(x - b.minX, b.maxX - x, z - b.minZ, b.maxZ - z); return d < m ? d : m; }, 1e9),
      honkCount: () => veh.honkCount(),
      carjackToast() { onCarjack?.(); },
      stagePed(i, x, z, dir, run) { return peds ? peds.stage(i, x, z, dir, run) : false; },
      trafficInfo() { return veh.traffic().map((v) => ({ x: v.x, z: v.z, h: v.h, v: v.v, blk: v.blk, nh: v.nh, why: v.why, id: v.id, next: v.next, a: v.a, b: v.b })); },
      putTraffic(i, x, z, h) { const v = veh.traffic()[i]; return v ? veh.putTraffic(v, x, z, h) : false; },
    } : {}),
    cam,
    // Drag to look round: dx, dy in pixels.
    look(dx, dy) { cam.idle = 0; if (onFoot) { cam.yaw -= dx * 0.006; cam.pitch = Math.max(-0.1, Math.min(1.1, cam.pitch + dy * 0.004)); } else { cam.off = Math.max(-3.2, Math.min(3.2, cam.off - dx * 0.006)); cam.poff = Math.max(-0.5, Math.min(1, cam.poff + dy * 0.004)); } },
    shakeNow: () => shake,
    walker: W,
    focus: () => F,
    drive() { audio.start(); if (mode === 'drive') return; mode = 'drive'; onMode('drive'); if (!actor) enterCar(veh.ownV); },
    // F, or the on-screen button: get in, get out, or take over a traffic car.
    carAction,
    startFly() { flyT = 0; Object.keys(input).forEach((k) => { input[k] = 0; }); },
    endFly() { if (flyT >= 0) { flyT = -1; onFly?.(); } },
    setCarMarker(on) { jobMark.visible = !!on; },
    audio: { finish: () => audio.finish(), check: () => audio.check(), debug: () => audio.debug(), setMuted: (m) => audio.setMuted(m), muted: () => audio.muted(), start: () => audio.start() },
    fxInfo() { return { marks: MARKS, puffs: PUFFS, marksLaid: mk.n, puffsLive: pf.live }; },
    setPaused(v) { paused = !!v; if (paused) Object.keys(input).forEach((k) => { input[k] = 0; }); },
    setWaypoint, clearWaypoint, jumpTo, jumpToRace,
    raceStart, raceQuit: () => raceQuit('quit'),
    raceInfo() { return { active: !!race, ready: raceReady, i: race ? race.i : 0, n: RN, time: race ? race.t : 0, best: readBest(), cps: RACE.cps, start: RACE.start, gate: { count: gate.count, visible: gate.visible } }; },
    raceView() { return { start: RACE.start, active: !!race, i: race ? race.i : 0, cps: RACE.cps, loop: RACE.loop }; },
    // Current route for the HUD and the walkthrough script.
    routeInfo() {
      if (!wp || !route) return { wp: null, pts: [], total: 0, along: 0, remaining: 0, off: 0 };
      const pr = nearestOnPath(route.pts, F.x, F.z);
      return { turn: turnNow(pr.along), wp: { ...wp }, pts: route.pts, total: route.total, along: pr.along, remaining: Math.max(0, route.total - pr.along), off: pr.d };
    },
    navDebug(hide) { if (hide) { chev.visible = false; pin.visible = false; } return { chevrons: chev.visible ? chev.count : 0, pin: pin.visible, pts: chevVis.map((q) => ({ ...q })), cam: { x: camPos.x, z: camPos.z } }; },
    landmarkInfo() { return lm.info; },
    propInfo() { return play.info(); },
    playStats() { return { impact: S.impact, bestAir, lastAir, props: play.count, knocked: play.knockedCount() }; },
    ride() { return { onFoot, hint, busy: !!trans, driven: driven ? driven.role : null, ready: !!actor, error: loadErr }; },
    charInfo() { return { ready: !!actor, error: loadErr, player: actor ? { x: W.x, z: W.z, h: W.h, sp: W.sp, visible: actor.holder.visible, clip: actor.clip, id: actor.id } : null, peds: peds ? peds.info() : [], clips: cast ? Object.fromEntries(Object.entries(cast.clips).map(([g, m]) => [g, [...m.keys()]])) : {}, chars: cast ? [...cast.chars.keys()] : [] }; },
    vehicleInfo() { return veh.info(); },
    setCarColor: paintCar,
    carColor() { return '#' + C.body.color.getHexString(); },
    lampAt(n) { const q = lampPos[n]; return q ? { x: q[0], z: q[1] } : null; },
    pathAt(s) { return route ? pointAt(route.pts, s) : null },
    // Average frame time while driving, for the walkthrough script.
    stats() { return { fov: camera.fov, rms, frames, ms, avgMs: frames ? ms / frames : 0, level: lv, pixelRatio: renderer.getPixelRatio(), lights: lights.length, lamps: lampPos.length, calls: renderer.info.render.calls, peds: peds ? peds.peds.length : 0, traffic: veh.traffic().length, parked: veh.list.filter((v) => v.role === 'parked').length, tris: renderer.info.render.triangles, beams: low ? 0 : DISTRICTS.length }; },
    setPixelRatio(l) { lv = l; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PR_CEIL[l] || 1.1)); resize(); },
    dispose() {
      disposed = true; audio.dispose(); skidMat.dispose(); smokeMat.dispose(); smokeTex.dispose(); cancelAnimationFrame(raf); window.removeEventListener('resize', resize);
      scene.traverse((o) => { o.geometry?.dispose?.(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach((q) => { q.map?.dispose?.(); q.emissiveMap?.dispose?.(); q.dispose(); }); });
      peds?.dispose(); veh.dispose(); actor?.dispose();
      renderer.dispose(); renderer.forceContextLoss?.();
    },
  };
}
