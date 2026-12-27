// 2D canvas drawing for the circular minimap and the full city map. No three.js; reads the car state and the current route.
import { XW, XE, ZN, ZE, ZS, NX, BLV, MED, BLOCKS, DISTRICTS, PLACES, EDGES, NODES, AREAS, STREETS_X, STREETS_Z, isBlv, isHor } from './city.js';

const ACCENT = '#FF5F1F';
const COL = { road: '#3a4560', block: '#171e31', plaza: '#4a2a1c', tall: '#2a3350', park: '#1d4a2d', median: '#2f6b3d', quay: '#4b5675', water: '#14508a', bg: '#0b1222', rim: '#e8dcc0', route: '#ffd23f', text: '#f3ecd8' };

function path(ctx, pts) { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z))); }

// World layer in world units (the caller sets the transform): water, roads, the boulevard median, blocks, the park, centre lines.
function world(ctx) {
  ctx.fillStyle = COL.water; ctx.fillRect(XW - 90, ZN - 170, XE - XW + 180, 170);
  ctx.fillStyle = COL.road; ctx.fillRect(XW, ZN, XE - XW, ZE - ZN);
  ctx.fillStyle = COL.quay; ctx.fillRect(XW, ZN, XE - XW, ZS[0] - 6 - ZN);
  for (const b of BLOCKS) { ctx.fillStyle = b.kind === 'park' ? COL.park : b.plaza ? COL.plaza : b.kind === 'downtown' ? COL.tall : COL.block; ctx.fillRect(b.x0, b.z0, b.w, b.d); }
  const pk = BLOCKS.find((b) => b.kind === 'park');
  if (pk) { ctx.strokeStyle = '#cdbf8e'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(pk.x0 + 4, pk.cz); ctx.lineTo(pk.x1 - 4, pk.cz); ctx.moveTo(-13, pk.z0 + 3); ctx.lineTo(-13, pk.z1 - 3); ctx.stroke(); ctx.fillStyle = '#3fb6ff'; ctx.beginPath(); ctx.arc(-13, pk.cz, 4, 0, 7); ctx.fill(); }
  ctx.fillStyle = COL.median;
  for (const [n, m] of EDGES) if (isBlv(n, m)) ctx.fillRect(Math.min(NODES[n][0], NODES[m][0]), ZS[BLV] - MED / 2, Math.abs(NODES[n][0] - NODES[m][0]), MED);
  ctx.strokeStyle = '#8d8668'; ctx.globalAlpha = 0.4; ctx.lineWidth = 0.5; ctx.setLineDash([3, 4]);
  for (const [n, m] of EDGES) { if (isBlv(n, m)) continue; ctx.beginPath(); ctx.moveTo(NODES[n][0], NODES[n][1]); ctx.lineTo(NODES[m][0], NODES[m][1]); ctx.stroke(); }
  ctx.setLineDash([]); ctx.globalAlpha = 1;
}
// Text with a dark halo so it reads on any fill.
function label(ctx, txt, x, y, fs, rot, col) {
  ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.font = `600 ${fs}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = fs * 0.3; ctx.strokeStyle = 'rgba(11,18,34,0.92)'; ctx.strokeText(txt, 0, 0); ctx.fillStyle = col || COL.text; ctx.fillText(txt, 0, 0); ctx.restore();
}
const edgeName = (n, m) => (isHor(n, m) ? STREETS_Z[(n / NX) | 0] : STREETS_X[n % NX]);
function routeLine(ctx, pts, w, scale) {
  if (!pts || pts.length < 2) return;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; path(ctx, pts);
  ctx.strokeStyle = 'rgba(11,18,34,0.9)'; ctx.lineWidth = w * 1.9 / scale; ctx.stroke();
  ctx.strokeStyle = COL.route; ctx.lineWidth = w / scale; ctx.stroke();
}
function arrow(ctx, s) {
  ctx.fillStyle = '#fff3d6'; ctx.strokeStyle = '#0b1222'; ctx.lineWidth = 1.5; ctx.beginPath();
  ctx.moveTo(0, -s); ctx.lineTo(s * 0.7, s * 0.8); ctx.lineTo(0, s * 0.4); ctx.lineTo(-s * 0.7, s * 0.8); ctx.closePath(); ctx.fill(); ctx.stroke();
}
function pin(ctx, x, y, r, label) {
  ctx.fillStyle = ACCENT; ctx.strokeStyle = '#0b1222'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
  if (label) { ctx.fillStyle = '#0b1222'; ctx.font = `700 ${Math.round(r * 1.25)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, x, y + 0.5); }
}

// Place icon: a teal disc with a small white glyph, so it never reads as one of the numbered orange project pins.
function placeIcon(ctx, id, x, y, r) {
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = '#2aa9a0'; ctx.strokeStyle = '#0b1222'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.stroke();
  const u = r / 10; ctx.scale(u, u); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (id === 'resume') { ctx.beginPath(); ctx.rect(-4, -5.5, 8, 11); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-2, -2); ctx.lineTo(2, -2); ctx.moveTo(-2, 0.5); ctx.lineTo(2, 0.5); ctx.moveTo(-2, 3); ctx.lineTo(1, 3); ctx.stroke(); }
  else if (id === 'post') { ctx.beginPath(); ctx.rect(-5.5, -4, 11, 8); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-5.5, -4); ctx.lineTo(0, 1); ctx.lineTo(5.5, -4); ctx.stroke(); }
  else if (id === 'ask') { ctx.beginPath(); ctx.moveTo(-5.5, -4.5); ctx.lineTo(5.5, -4.5); ctx.lineTo(5.5, 2.5); ctx.lineTo(0, 2.5); ctx.lineTo(-3, 6); ctx.lineTo(-3, 2.5); ctx.lineTo(-5.5, 2.5); ctx.closePath(); ctx.stroke(); ctx.beginPath(); ctx.arc(0, -1, 0.9, 0, 7); ctx.fill(); }
  else if (id === 'garage') { ctx.beginPath(); ctx.moveTo(-6, 3); ctx.lineTo(-5, -1); ctx.lineTo(-2.5, -3.5); ctx.lineTo(2.5, -3.5); ctx.lineTo(5, -1); ctx.lineTo(6, 3); ctx.closePath(); ctx.stroke(); ctx.beginPath(); ctx.arc(-3, 3.5, 1.6, 0, 7); ctx.arc(3, 3.5, 1.6, 0, 7); ctx.fill(); }
  else { ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(0, -6); ctx.lineTo(6, 0); ctx.lineTo(4.5, 0); ctx.lineTo(4.5, 5); ctx.lineTo(-4.5, 5); ctx.lineTo(-4.5, 0); ctx.closePath(); ctx.stroke(); }
  ctx.restore();
}
export { placeIcon };
// Race gate: a ring, filled for the next checkpoint, hollow for the rest, cream for the start and finish.
function gateMark(ctx, x, y, r, kind) {
  ctx.fillStyle = kind === 'next' ? '#ffb067' : 'rgba(11,18,34,0.85)'; ctx.strokeStyle = kind === 'start' ? '#e8dcc0' : '#ffb067'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - r * 0.45, y + r * 0.5); ctx.lineTo(x - r * 0.45, y - r * 0.55); ctx.lineTo(x + r * 0.5, y - r * 0.25); ctx.lineTo(x - r * 0.45, y + r * 0.05); ctx.strokeStyle = kind === 'next' ? '#0b1222' : ctx.strokeStyle; ctx.lineWidth = 1.6; ctx.stroke();
}
// Race start: a chequered flag on a cream disc, unlike the numbered pins and the teal places.
function flagMark(ctx, x, y, r) {
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = '#f3ecd8'; ctx.strokeStyle = '#0b1222'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.stroke();
  const u = r / 10; ctx.scale(u, u); ctx.fillStyle = '#0b1222'; ctx.fillRect(-5.2, -6.5, 1.6, 13);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { ctx.fillStyle = (i + j) % 2 ? '#FF5F1F' : '#0b1222'; ctx.fillRect(-3.6 + i * 3.1, -6 + j * 3.4, 3.1, 3.4); }
  ctx.restore();
}
function waypointMark(ctx, x, y, r) {
  ctx.fillStyle = '#fff3d6'; ctx.strokeStyle = ACCENT; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill(); ctx.stroke();
}

// Circular minimap, rotated so the car's heading points up. Targets beyond the circle clamp to the rim.
export function drawMini(canvas, S, info, race) {
  const ctx = canvas.getContext('2d'), px = canvas.width, c = px / 2, rad = c - 3;
  // Zoom out smoothly with speed: about 60 m of radius when stopped, 115 m at 65 km/h (about the car's top speed).
  const target = 60 + 55 * Math.min(1, Math.hypot(S.vx || 0, S.vz || 0) * 3.6 / 65);
  canvas.__view = canvas.__view ? canvas.__view + (target - canvas.__view) * 0.15 : 75;
  const view = canvas.__view, k = rad / view, edge = [];
  ctx.clearRect(0, 0, px, px); ctx.save();
  ctx.beginPath(); ctx.arc(c, c, rad, 0, 7); ctx.clip(); ctx.fillStyle = COL.bg; ctx.fillRect(0, 0, px, px);
  const th = -Math.PI / 2 - Math.atan2(Math.cos(S.h), Math.sin(S.h)), cos = Math.cos(th), sin = Math.sin(th);
  ctx.save(); ctx.translate(c, c); ctx.rotate(th); ctx.scale(k, k); ctx.translate(-S.x, -S.z);
  world(ctx); routeLine(ctx, info?.pts, 3.4, k); ctx.restore();
  const cs = canvas.clientWidth || px;
  // Markers in screen space, clamped to the rim when out of range.
  const toScr = (x, z) => { const dx = x - S.x, dz = z - S.z; return [c + (dx * cos - dz * sin) * k, c + (dx * sin + dz * cos) * k]; };
  if (cs >= 140) { // street names: each street once, at the visible stretch nearest the car; never over the arrow, the N marker or each other
    const fs = Math.round(px * 0.064), nxs = c + Math.sin(th) * rad * 0.86, nys = c - Math.cos(th) * rad * 0.86, best = new Map();
    for (const [n, m] of EDGES) {
      const ax = NODES[n][0], az = NODES[n][1], bx = NODES[m][0], bz = NODES[m][1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
      const t = Math.max(0.12, Math.min(0.88, ((S.x - ax) * dx + (S.z - az) * dz) / L2)), [sx, sy] = toScr(ax + dx * t, az + dz * t), name = edgeName(n, m), d = Math.hypot(sx - c, sy - c);
      if (d > rad * 0.8 || (best.get(name) && best.get(name).d <= d)) continue;
      best.set(name, { sx, sy, d });
    }
    const boxes = [[c, c, fs * 0.9, fs * 0.9], [nxs, nys, fs * 0.8, fs * 0.8]];
    for (const [name, q] of [...best].sort((u, v) => u[1].d - v[1].d)) {
      const hw = name.length * fs * 0.3, hh = fs * 0.6; if (boxes.some((o) => Math.abs(o[0] - q.sx) < o[2] + hw && Math.abs(o[1] - q.sy) < o[3] + hh)) continue;
      boxes.push([q.sx, q.sy, hw, hh]); label(ctx, name, q.sx, q.sy, fs, 0, '#d8cfae');
    }
  }
  else { // the small phone map: just the name of the street the car is on, below the arrow, or above it if the N marker is there
    let best = 1e9, name = '';
    for (const [n, m] of EDGES) {
      const ax = NODES[n][0], az = NODES[n][1], dx = NODES[m][0] - ax, dz = NODES[m][1] - az, t = Math.max(0, Math.min(1, ((S.x - ax) * dx + (S.z - az) * dz) / (dx * dx + dz * dz))), d = Math.hypot(S.x - ax - dx * t, S.z - az - dz * t);
      if (d < best) { best = d; name = edgeName(n, m); }
    }
    let fs = Math.round(px * 0.09); ctx.font = `600 ${fs}px system-ui, sans-serif`; const tw = ctx.measureText(name).width, lim = rad * 1.5; if (tw > lim) fs = Math.floor(fs * lim / tw);
    const hw = Math.min(tw, lim) / 2, hh = fs * 0.6, nxs = c + Math.sin(th) * rad * 0.86, nys = c - Math.cos(th) * rad * 0.86;
    const clash = (y) => Math.abs(nxs - c) < hw + fs * 0.8 && Math.abs(nys - y) < hh + fs * 0.8, y = clash(c + rad * 0.5) ? c - rad * 0.5 : c + rad * 0.5;
    label(ctx, name, c, y, fs, 0, '#d8cfae'); canvas.dataset.street = name; canvas.dataset.streetBox = JSON.stringify([c / px, y / px, hw / px, hh / px]);
  }
  const mark = (x, z, r, draw) => {
    let [sx, sy] = toScr(x, z); const dx = sx - c, dy = sy - c, d = Math.hypot(dx, dy), lim = rad - r - 2;
    const out = d > lim;
    if (out) { sx = c + dx / d * lim; sy = c + dy / d * lim; r *= 0.7; }
    draw(sx, sy, r, out, dx / (d || 1), dy / (d || 1));
    return out ? [sx, sy] : null;
  };
  for (const D of DISTRICTS) {
    const e = mark(D.cx, D.cz, 6, (x, y, r, out, ux, uy) => {
      pin(ctx, x, y, r, String(D.k + 1));
      if (out) { ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.moveTo(x + ux * (r + 4), y + uy * (r + 4)); ctx.lineTo(x + ux * (r + 0.5) - uy * 3, y + uy * (r + 0.5) + ux * 3); ctx.lineTo(x + ux * (r + 0.5) + uy * 3, y + uy * (r + 0.5) - ux * 3); ctx.closePath(); ctx.fill(); }
    });
    if (e) edge.push({ k: D.k, x: e[0] / px, y: e[1] / px });
  }
  let shown = 0;
  for (const P of PLACES) { const e = mark(P.px, P.pz, 6, (x, y, r, out) => { if (!out) { placeIcon(ctx, P.id, x, y, r); shown++; } }); void e; }
  if (info?.wp && !info.wp.race && info.wp.label !== 'Race start') mark(info.wp.x, info.wp.z, 6, (x, y, r) => waypointMark(ctx, x, y, r));
  if (race) { const g = race.active ? race.cps[race.i] : race.start; mark(g.x, g.z, race.active ? 9 : 8 * px / cs, (x, y, r) => (race.active ? gateMark(ctx, x, y, r, 'next') : flagMark(ctx, x, y, r))); }
  ctx.translate(c, c); arrow(ctx, 8); ctx.restore();
  ctx.strokeStyle = COL.rim; ctx.globalAlpha = 0.7; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(c, c, rad, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
  // North tick on the rim, so the rotation reads.
  const nx = c + Math.sin(th) * rad, ny = c - Math.cos(th) * rad;
  ctx.fillStyle = COL.rim; ctx.font = `700 ${Math.round(px * 0.075)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('N', c + (nx - c) * 0.86, c + (ny - c) * 0.86);
  canvas.dataset.north = JSON.stringify([(c + (nx - c) * 0.86) / px, (c + (ny - c) * 0.86) / px]); canvas.dataset.view = view.toFixed(1); canvas.dataset.edge = JSON.stringify(edge); canvas.dataset.places = String(shown);
}

// Whole city. Returns the transform so clicks can be mapped back to world metres.
export function mapTransform(canvas) { const m = canvas.width * 0.03, s = (canvas.width - 2 * m) / (XE - XW); return { m, s, ox: canvas.width / 2 - (XW + XE) / 2 * s, oz: canvas.height / 2 - (ZN - 14 + ZE) / 2 * s }; }
export function drawFull(canvas, S, info, race) {
  const ctx = canvas.getContext('2d'), { s, ox, oz } = mapTransform(canvas);
  ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.fillStyle = COL.bg; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save(); ctx.translate(ox, oz); ctx.scale(s, s); world(ctx);
  if (race?.active) { ctx.strokeStyle = 'rgba(232,220,192,0.55)'; ctx.lineWidth = 2 / s; ctx.setLineDash([6 / s, 6 / s]); path(ctx, race.loop); ctx.stroke(); ctx.setLineDash([]); }
  routeLine(ctx, info?.pts, 4, s); ctx.restore();
  const fs = Math.round(canvas.width / (canvas.clientWidth || canvas.width) * 9.5);
  const dprF = canvas.width / (canvas.clientWidth || canvas.width), sp = (t) => (canvas.clientWidth < 520 ? t : t.split('').join(String.fromCharCode(8202)));
  for (const A of AREAS) {
    if (A.name === 'ORCHARD PARK') { label(ctx, sp('ORCHARD'), ox + 20 * s, oz + (A.z - 8) * s, fs * 1.15, 0, 'rgba(243,236,216,0.62)'); label(ctx, sp('PARK'), ox + 20 * s, oz + (A.z + 9) * s, fs * 1.15, 0, 'rgba(243,236,216,0.62)'); continue; }
    label(ctx, sp(A.name), ox + A.x * s, oz + A.z * s, fs * 1.15, 0, A.name === 'HARBOUR' ? '#8fd0ff' : 'rgba(243,236,216,0.62)');
  }
  { // street names: the longest stretch of each street, slid along the road if the arrow or the route would sit under the text
    const best = new Map(); for (const [n, m] of EDGES) { const len = Math.abs(NODES[n][0] - NODES[m][0]) + Math.abs(NODES[n][1] - NODES[m][1]), k = edgeName(n, m); if (!best.has(k) || best.get(k).len < len) best.set(k, { n, m, len }); }
    const px0 = ox + S.x * s, pz0 = oz + S.z * s, rp = (info?.pts || []).flatMap((q, i, a) => (i ? [0.25, 0.5, 0.75, 1].map((f) => ({ x: a[i - 1].x + (q.x - a[i - 1].x) * f, z: a[i - 1].z + (q.z - a[i - 1].z) * f })) : [q]));
    for (const [name, e] of best) {
      const hor = isHor(e.n, e.m), hw = (name.length * fs * 0.3) * (hor ? 1 : 0) + fs * 0.7, hh = hor ? fs * 0.7 : name.length * fs * 0.3;
      let pos = null;
      for (const t of [0.5, 0.3, 0.7, 0.18, 0.82]) {
        const x = ox + (NODES[e.n][0] + (NODES[e.m][0] - NODES[e.n][0]) * t) * s, y = oz + (NODES[e.n][1] + (NODES[e.m][1] - NODES[e.n][1]) * t) * s;
        const hit = (Math.abs(px0 - x) < hw + fs * 1.2 && Math.abs(pz0 - y) < hh + fs * 1.2) || rp.some((q) => Math.abs(ox + q.x * s - x) < hw + 3 * dprF && Math.abs(oz + q.z * s - y) < hh + 3 * dprF);
        if (!hit) { pos = [x, y]; break; }
      }
      if (pos) label(ctx, name, pos[0], pos[1], fs, hor ? 0 : -Math.PI / 2, '#d8cfae'); // no clear stretch: the name is skipped rather than drawn under the arrow or the route
    }
  }
  const dpr = canvas.width / (canvas.clientWidth || canvas.width), pr = 11 * dpr;
  for (const D of DISTRICTS) pin(ctx, ox + D.cx * s, oz + D.cz * s, pr, String(D.k + 1));
  for (const P of PLACES) placeIcon(ctx, P.id, ox + P.px * s, oz + P.pz * s, pr);
  if (race) {
    if (race.active) race.cps.forEach((c, n) => { if (n >= race.i) gateMark(ctx, ox + c.x * s, oz + c.z * s, pr * (n === race.i ? 0.85 : 0.6), n === race.i ? 'next' : 'rest'); });
    else { const x = ox + race.start.x * s, y = oz + race.start.z * s; flagMark(ctx, x, y, pr * 1.15); label(ctx, 'RACE', x, y - pr * 1.9, fs * 1.15, 0, '#ffb067'); }
  }
  if (info?.wp && !info.wp.race && info.wp.label !== 'Race start') waypointMark(ctx, ox + info.wp.x * s, oz + info.wp.z * s, pr * 0.8);
  ctx.save(); ctx.translate(ox + S.x * s, oz + S.z * s); ctx.rotate(Math.PI - S.h); arrow(ctx, 9 * dpr); ctx.restore();
}
// Pixel position of a district marker on the full map, and the world point under a canvas pixel.
export function mapToWorld(canvas, px, py) { const { s, ox, oz } = mapTransform(canvas); return { x: (px - ox) / s, z: (py - oz) / s }; }
