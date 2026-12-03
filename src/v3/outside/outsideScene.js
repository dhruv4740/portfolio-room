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
    const f = y / 256, half = 0.12 + (1 - f) * 0.38, a = Math.pow(f, 1.4) * 0.9, l = 0.5 - half, r = 0.5 + half;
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
const WALLS = ['#15213f', '#2a3447', '#2f1f24', '#13303a', '#1b2238'];
const GLOW = [[0.55, '#ffb45a'], [0.8, '#f3e6c0'], [0.9, '#ff8a3d'], [1, '#6f9dff']];
function facadeTextures(style, seed, cell, aniso) {
  const r = rand(seed), W = cell * 8, H = cell * 6, wall = cv(W, H), lit = cv(W, H), a = wall.getContext('2d'), b = lit.getContext('2d');
  const k = cell / 128; a.fillStyle = WALLS[style % WALLS.length]; a.fillRect(0, 0, W, H); b.fillStyle = '#000'; b.fillRect(0, 0, W, H);
  if (style % WALLS.length === 2) { a.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < H; y += 5 * k) a.fillRect(0, y, W, 1); }
  for (let fy = 0; fy < 6; fy++) for (let fx = 0; fx < 8; fx++) {
    const cx = fx * cell, cy = fy * cell, wx = cx + 38 * k, wy = cy + 26 * k, ww = 52 * k, wh = 60 * k;
    a.fillStyle = 'rgba(0,0,0,.35)'; a.fillRect(cx, cy + cell - 6 * k, cell, 6 * k); // floor ledge
    a.fillStyle = '#323d58'; a.fillRect(wx - 4 * k, wy - 4 * k, ww + 8 * k, wh + 8 * k); // frame
    a.fillStyle = '#070b16'; a.fillRect(wx, wy, ww, wh);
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

function signTexture(title, level) {
  const c = cv(1024, 512), x = c.getContext('2d');
  x.fillStyle = '#101b34'; x.fillRect(0, 0, 1024, 512);
  x.strokeStyle = PAL.lamp; x.lineWidth = 14; x.strokeRect(18, 18, 988, 476);
  x.fillStyle = PAL.lamp; x.font = '600 52px sans-serif'; x.textAlign = 'center'; x.fillText(level, 512, 130);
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
  return { car, rig, spin, steer, tail };
}

export function createOutside({ canvas, level, signs, onNear, onMode, onSpeed }) {
  let lv = level;
  const high = lv === 'high', low = lv === 'low';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PR_CEIL[lv] || 1.1));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PAL.fog); scene.fog = new THREE.FogExp2(PAL.fog, low ? 0.017 : 0.0125);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.5, 520);
  scene.add(new THREE.HemisphereLight('#6f86b8', '#1a2236', 1.1));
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

  // Ground, wet road ring, markings.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshLambertMaterial({ color: PAL.ground }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  const roadMat = low ? new THREE.MeshLambertMaterial({ color: '#141b2b' }) : new THREE.MeshStandardMaterial({ color: '#171f30', roughness: high ? 0.25 : 0.4, metalness: 0.15 });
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

  // Buildings: facade textures with small framed windows, ground-floor shopfronts, parapets, balconies.
  const cell = low ? 64 : 96, aniso = low ? 1 : 4;
  const wallMats = WALLS.map((_, i) => { const t = facadeTextures(i, 11 + i * 12, cell, aniso); return new THREE.MeshLambertMaterial({ map: t.map, emissiveMap: t.emissiveMap, emissive: '#ffffff', emissiveIntensity: low ? 0.85 : 1 }); });
  const shopMats = [0, 1, 2].map((i) => new THREE.MeshBasicMaterial({ map: shopTexture(i), color: '#d8d8d8' }));
  const signTex = signStripTextures(), signMats = signTex.map((t) => new THREE.MeshBasicMaterial({ map: t, color: '#e0e0e0' })), signOff = signTex.map((t) => new THREE.MeshBasicMaterial({ map: t, color: '#2c3140' }));
  const roofMat = new THREE.MeshLambertMaterial({ color: '#0f1626' }), railMat = new THREE.MeshLambertMaterial({ color: '#242d44' });
  const bx = { par: new THREE.BoxGeometry(1, 0.6, 1), unit: new THREE.BoxGeometry(2, 1.2, 2), tank: new THREE.CylinderGeometry(1.2, 1.2, 2.2, 8), slab: new THREE.BoxGeometry(1.9, 0.12, 0.9), rail: new THREE.BoxGeometry(1.9, 0.55, 0.06), strip: new THREE.BoxGeometry(3.6, 0.5, 0.16) };
  const r = rand(5); let bi = 0; const colliders = [];
  // (cx, cz) centre, rot = direction the road-facing front looks (front normal = (sin rot, cos rot)), w along the front.
  const place = (cx, cz, rot, w, floors, d, style) => {
    const k = bi++, g = building(w, floors, d, wallMats[style % wallMats.length]), h = g.userData.h;
    g.position.set(cx, 0, cz); g.rotation.y = rot; scene.add(g);
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
    const par = add(bx.par, roofMat, 0, h + 0.3, 0); par.scale.set(w + 0.5, 1, d + 0.5);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(w, 3.4), shopMats[k % 3]); const u = sh.geometry.attributes.uv, n = Math.max(1, Math.round(w / 6));
    for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * n); sh.position.set(0, 1.7, d / 2 + 0.03); g.add(sh);
    const wi = (k * 5 + (r() * 6 | 0)) % 6; add(bx.strip, r() < 0.3 ? signOff[wi] : signMats[wi], (r() - 0.5) * Math.max(0, w - 5), 3.7, d / 2 + 0.1);
    if (low) return;
    if (r() < 0.6) add(bx.unit, roofMat, (r() - 0.5) * (w - 4), h + 1.2, (r() - 0.5) * (d - 4));
    if (r() < 0.3) add(bx.tank, roofMat, (r() - 0.5) * (w - 4), h + 1.7, (r() - 0.5) * (d - 4));
    const cols = Math.max(1, Math.round(w / 3));
    if (floors >= 5) for (let b = 0; b < 3; b++) {
      const fl = 2 + Math.floor(r() * (floors - 3)), c = Math.floor(r() * cols), x = -w / 2 + (c + 0.5) * (w / cols), y = fl * 3.4 + 0.95;
      add(bx.slab, railMat, x, y, d / 2 + 0.45); add(bx.rail, railMat, x, y + 0.33, d / 2 + 0.88);
    }
  };
  const flo = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  // Inner block: rows flush to the inner kerb, facing the road, plus a core.
  let x = -IX, i = 0;
  while (x < IX - 8) { const w = Math.min(IX - x, 12 + 3 * flo(0, 3)); place(x + w / 2, IZ - 6, 0, w, flo(4, 9), 12, i++); x += w; }
  x = -IX; while (x < IX - 8) { const w = Math.min(IX - x, 12 + 3 * flo(0, 3)); place(x + w / 2, -IZ + 6, Math.PI, w, flo(4, 9), 12, i++); x += w; }
  place(IX - 6, 0, Math.PI / 2, 24, flo(5, 9), 12, i++); place(-IX + 6, 0, -Math.PI / 2, 24, flo(5, 9), 12, i++);
  place(0, 0, 0, 44, 10, 24, i++);
  colliders.push({ minX: -IX, maxX: IX, minZ: -IZ, maxZ: IZ });
  // Outer ring walls the street in, facing the centre. The tall one on the south side is the room's own building.
  for (let ox = -OX - 6; ox < OX + 8; ox += 14) {
    place(ox, OZ + 9, Math.PI, 12, flo(4, 10) + (Math.abs(ox) < 8 ? 7 : 0), 14, i++); place(ox, -OZ - 9, 0, 12, flo(4, 10), 14, i++);
  }
  for (let oz = -OZ + 2; oz < OZ; oz += 14) { place(OX + 9, oz, -Math.PI / 2, 12, flo(4, 10), 14, i++); place(-OX - 9, oz, Math.PI / 2, 12, flo(4, 10), 14, i++); }
  colliders.push({ minX: -OX - 40, maxX: OX + 40, minZ: OZ, maxZ: OZ + 40 }, { minX: -OX - 40, maxX: OX + 40, minZ: -OZ - 40, maxZ: -OZ },
    { minX: OX, maxX: OX + 40, minZ: -OZ - 40, maxZ: OZ + 40 }, { minX: -OX - 40, maxX: -OX, minZ: -OZ - 40, maxZ: OZ + 40 });

  // Street lamps along the inner kerb (half as many on Low), each with a soft radial pool on the road.
  const lampPos = [], step = low ? 40 : 20;
  for (let lx = -IX + 8; lx < IX - 4; lx += step) lampPos.push([lx, IZ + 0.8], [lx + step / 2, -IZ - 0.8]);
  for (let lz = -IZ + 8; lz < IZ - 4; lz += step) lampPos.push([IX + 0.8, lz], [-IX - 0.8, lz]);
  // No lamp head close to the spawn camera: up close it fills the corner as an orange blob.
  for (let n = lampPos.length - 1; n >= 0; n--) if (Math.hypot(lampPos[n][0] + 17, lampPos[n][1] - (OZ - 0.6)) < 19) lampPos.splice(n, 1);
  const pole = new THREE.CylinderGeometry(0.1, 0.14, 6, 6), poleMat = new THREE.MeshLambertMaterial({ color: '#1d2740' });
  const head = new THREE.SphereGeometry(0.4, 8, 6), headMat = new THREE.MeshBasicMaterial({ color: PAL.lamp });
  const poolMat = new THREE.MeshBasicMaterial({ map: radialTex('255,154,77'), transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(13, 13), poolMat, lampPos.length), pm = new THREE.Object3D();
  lampPos.forEach(([lx, lz], n) => {
    const p = new THREE.Mesh(pole, poleMat); p.position.set(lx, 3, lz); scene.add(p);
    const h = new THREE.Mesh(head, headMat); h.position.set(lx, 6.2, lz); scene.add(h);
    pm.position.set(lx, 0.05, lz); pm.rotation.set(-Math.PI / 2, 0, 0); pm.updateMatrix(); pools.setMatrixAt(n, pm.matrix);
  });
  scene.add(pools);
  // High only: faint streaks of lamp light on the wet road, pointing at the camera, plus real lights near the car.
  const streaks = [], lights = [];
  if (high) {
    const sm = new THREE.MeshBasicMaterial({ map: radialTex('255,170,100'), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending });
    const sg = new THREE.PlaneGeometry(1.6, 13); sg.rotateX(-Math.PI / 2);
    for (const [lx, lz] of lampPos) { const m = new THREE.Mesh(sg, sm); m.position.set(lx, 0.06, lz); m.userData.b = [lx, lz]; scene.add(m); streaks.push(m); }
    for (let n = 0; n < 4; n++) { const l = new THREE.PointLight('#ff9a4d', 90, 22, 2); l.position.set(0, 6, 0); scene.add(l); lights.push(l); }
  }

  // Billboards on posts along the inner kerb, facing the road, lit by a lamp rail and an emissive frame.
  const spots = [[6, IZ + 1.2, 0], [28, IZ + 1.2, 0], [IX + 1.2, 8, Math.PI / 2], [20, -IZ - 1.2, Math.PI], [-IX - 1.2, -8, -Math.PI / 2]];
  const signPos = [], frameMat = new THREE.MeshBasicMaterial({ color: '#ffb067' });
  signs.slice(0, spots.length).forEach((s, n) => {
    const [sx, sz, rot] = spots[n];
    const g = new THREE.Group(); g.position.set(sx, 0, sz); g.rotation.y = rot;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5.5, 0.3), poleMat); post.position.set(-4, 2.75, 0); const post2 = post.clone(); post2.position.x = 4; g.add(post, post2);
    const back = new THREE.Mesh(new THREE.BoxGeometry(10.4, 5.4, 0.3), poleMat); back.position.set(0, 6.2, 0); g.add(back);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), new THREE.MeshBasicMaterial({ map: signTexture(s.title, s.level) })); board.position.set(0, 6.2, 0.2); g.add(board);
    for (const [w, h, x, y] of [[10.6, 0.14, 0, 8.95], [10.6, 0.14, 0, 3.45], [0.14, 5.5, -5.3, 6.2], [0.14, 5.5, 5.3, 6.2]]) { const f = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), frameMat); f.position.set(x, y, 0.3); g.add(f); }
    for (const x of [-3.5, 0, 3.5]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.3), frameMat); l.position.set(x, 9.3, 0.7); g.add(l); }
    scene.add(g);
    signPos.push({ sign: s, x: sx + Math.sin(rot) * 2, z: sz + Math.cos(rot) * 2 });
  });

  const C = buildCar(), car = C.car; scene.add(car);
  const cone = new THREE.Mesh(new THREE.PlaneGeometry(8, 16), new THREE.MeshBasicMaterial({ map: coneTex(), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  cone.geometry.rotateX(Math.PI / 2); cone.position.set(0, 0.07, 10); car.add(cone);
  const rear = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({ map: radialTex('255,60,30'), transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  rear.rotation.x = Math.PI / 2; rear.position.set(0, 0.07, -3); car.add(rear);
  if (high) { const sl = new THREE.SpotLight('#fff1c9', 160, 34, 0.55, 0.7, 1.5); sl.position.set(0, 0.8, 1.9); sl.target.position.set(0, 0, 14); car.add(sl, sl.target); }
  const S = { x: -10, z: OZ - 2.2, h: Math.PI / 2, vx: 0, vz: 0, steer: 0 };
  const input = { left: 0, right: 0, go: 0, brake: 0 };
  let mode = 'walk', t0 = performance.now(), near = null, disposed = false, raf = 0, last = t0, speedShown = -1, frames = 0, ms = 0, spin = 0, rms = 0, roll = 0, fov = 60;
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

  const tailOff = new THREE.Color('#c4261a'), tailOn = new THREE.Color('#ff5a30');
  function frame(now) {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (mode === 'drive') { frames++; ms += dt * 1000; sim(dt); }
    car.position.set(S.x, 0, S.z); car.rotation.y = S.h;
    const spd = Math.hypot(S.vx, S.vz), vf = S.vx * Math.sin(S.h) + S.vz * Math.cos(S.h), braking = mode === 'drive' && input.brake && vf > 0.5;
    spin += vf * dt / 0.36; C.spin.forEach((w) => { w.rotation.x = spin; });
    C.steer.forEach((p) => { p.rotation.y = S.steer * 0.45; });
    roll += (-S.steer * Math.min(1, spd / 14) * 0.05 - roll) * Math.min(1, dt * 6); C.rig.rotation.z = roll;
    C.rig.rotation.x += ((braking ? 0.025 : 0) - C.rig.rotation.x) * Math.min(1, dt * 8);
    C.tail.color.copy(braking ? tailOn : tailOff); rear.material.opacity = braking ? 0.6 : 0.18;
    if (mode === 'drive') {
      const k = 1 - Math.exp(-dt * 3.4), fx = Math.sin(S.h), fz = Math.cos(S.h);
      want.set(S.x - fx * 7.2, 3.1 + spd * 0.03, S.z - fz * 7.2); wantLook.set(S.x + fx * 5, 1.0, S.z + fz * 5);
      camPos.lerp(want, k); camLook.lerp(wantLook, Math.min(1, k * 1.4));
      const tf = 60 + 9 * Math.min(1, spd / 26); fov += (tf - fov) * Math.min(1, dt * 3);
      if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
      // The card is for the nearest sign that is ahead of the car, roughly in view; it clears once the sign is passed.
      let best = null, bd = 22 * 22;
      for (const p of signPos) {
        const dx = p.x - S.x, dz = p.z - S.z, d2 = dx * dx + dz * dz, ahead = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
        if (ahead > 1.5 && side < 11 && d2 < bd) { bd = d2; best = p.sign; }
      }
      if (best !== near) { near = best; onNear(near); }
      const sp = Math.round(spd * 3.6); if (sp !== speedShown) { speedShown = sp; onSpeed?.(sp); }
    } else {
      // The camera glides out of the window and down to the kerb beside the car.
      const e = Math.min(1, (now - t0) / 2400), k = e * e * (3 - 2 * e);
      camPos.set(THREE.MathUtils.lerp(S.x - 1, S.x - 7, k), THREE.MathUtils.lerp(26, 2.4, k), THREE.MathUtils.lerp(OZ + 6, OZ - 0.6, k));
      camLook.set(S.x + 2, THREE.MathUtils.lerp(6, 0.9, k), THREE.MathUtils.lerp(S.z - 1, S.z, k));
    }
    camera.position.copy(camPos); camera.lookAt(camLook); sky.position.copy(camPos);
    if (high) {
      const sorted = lampPos.map(([x, z]) => [(x - S.x) ** 2 + (z - S.z) ** 2, x, z]).sort((a, b) => a[0] - b[0]);
      lights.forEach((l, n) => l.position.set(sorted[n][1], 6, sorted[n][2]));
      streaks.forEach((m) => { const [bx0, bz0] = m.userData.b, dx = camPos.x - bx0, dz = camPos.z - bz0, d = Math.hypot(dx, dz) || 1; m.rotation.y = Math.atan2(dx, dz); m.position.set(bx0 + dx / d * 5.5, 0.06, bz0 + dz / d * 5.5); });
    }
    const r0 = performance.now(); renderer.render(scene, camera); if (mode === 'drive') rms += performance.now() - r0;
  }
  raf = requestAnimationFrame(frame);

  return {
    input,
    state: S,
    drive() { if (mode === 'drive') return; mode = 'drive'; onMode('drive'); },
    // Average frame time while driving, for the walkthrough script.
    stats() { return { rms, frames, ms, avgMs: frames ? ms / frames : 0, level: lv, pixelRatio: renderer.getPixelRatio(), lights: lights.length, lamps: lampPos.length }; },
    setPixelRatio(l) { lv = l; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PR_CEIL[l] || 1.1)); resize(); },
    dispose() {
      disposed = true; cancelAnimationFrame(raf); window.removeEventListener('resize', resize);
      scene.traverse((o) => { o.geometry?.dispose?.(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach((q) => { q.map?.dispose?.(); q.emissiveMap?.dispose?.(); q.dispose(); }); });
      renderer.dispose(); renderer.forceContextLoss?.();
    },
  };
}
