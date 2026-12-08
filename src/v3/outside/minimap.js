// 2D canvas drawing for the circular minimap and the full city map. No three.js; reads the car state and the current route.
import { B, XS, ZS, XE, ZE, BLOCKS, DISTRICTS, PLACES } from './city.js';

const ACCENT = '#FF5F1F';
const COL = { road: '#3a4560', block: '#171e31', plaza: '#4a2a1c', bg: '#0b1222', rim: '#e8dcc0' };

function path(ctx, pts) { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z))); }

// World layer in world units (the caller sets the transform): roads, blocks, plazas.
function world(ctx) {
  ctx.fillStyle = COL.road; ctx.fillRect(-XE, -ZE, 2 * XE, 2 * ZE);
  for (const b of BLOCKS) { ctx.fillStyle = b.plaza ? COL.plaza : COL.block; ctx.fillRect(b.cx - B / 2, b.cz - B / 2, B, B); }
}
function routeLine(ctx, pts, w, scale) {
  if (!pts || pts.length < 2) return;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; path(ctx, pts);
  ctx.strokeStyle = 'rgba(255,95,31,0.35)'; ctx.lineWidth = w * 2.4 / scale; ctx.stroke();
  ctx.strokeStyle = ACCENT; ctx.lineWidth = w / scale; ctx.stroke();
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
  // Markers in screen space, clamped to the rim when out of range.
  const toScr = (x, z) => { const dx = x - S.x, dz = z - S.z; return [c + (dx * cos - dz * sin) * k, c + (dx * sin + dz * cos) * k]; };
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
  if (info?.wp && !info.wp.race) mark(info.wp.x, info.wp.z, 6, (x, y, r) => waypointMark(ctx, x, y, r));
  if (race) { const g = race.active ? race.cps[race.i] : race.start; mark(g.x, g.z, 6.5, (x, y, r) => gateMark(ctx, x, y, r, race.active ? 'next' : 'start')); }
  ctx.translate(c, c); arrow(ctx, 8); ctx.restore();
  ctx.strokeStyle = COL.rim; ctx.globalAlpha = 0.7; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(c, c, rad, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
  // North tick on the rim, so the rotation reads.
  const nx = c + Math.sin(th) * rad, ny = c - Math.cos(th) * rad;
  ctx.fillStyle = COL.rim; ctx.font = `700 ${Math.round(px * 0.075)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('N', c + (nx - c) * 0.86, c + (ny - c) * 0.86);
  canvas.dataset.view = view.toFixed(1); canvas.dataset.edge = JSON.stringify(edge); canvas.dataset.places = String(shown);
}

// Whole city. Returns the transform so clicks can be mapped back to world metres.
export function mapTransform(canvas) { const m = canvas.width * 0.03, s = (canvas.width - 2 * m) / (2 * XE); return { m, s, ox: canvas.width / 2, oz: canvas.height / 2 }; }
export function drawFull(canvas, S, info, race) {
  const ctx = canvas.getContext('2d'), { s, ox, oz } = mapTransform(canvas);
  ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.fillStyle = COL.bg; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save(); ctx.translate(ox, oz); ctx.scale(s, s); world(ctx);
  ctx.strokeStyle = '#8d8668'; ctx.globalAlpha = 0.35; ctx.lineWidth = 0.5; ctx.setLineDash([3, 4]);
  for (const x of XS) { ctx.beginPath(); ctx.moveTo(x, ZS[0]); ctx.lineTo(x, ZS[3]); ctx.stroke(); }
  for (const z of ZS) { ctx.beginPath(); ctx.moveTo(XS[0], z); ctx.lineTo(XS[4], z); ctx.stroke(); }
  ctx.setLineDash([]); ctx.globalAlpha = 1;
  if (race?.active) { ctx.strokeStyle = 'rgba(232,220,192,0.55)'; ctx.lineWidth = 2 / s; ctx.setLineDash([6 / s, 6 / s]); path(ctx, race.loop); ctx.stroke(); ctx.setLineDash([]); }
  routeLine(ctx, info?.pts, 4, s); ctx.restore();
  const dpr = canvas.width / (canvas.clientWidth || canvas.width), pr = 11 * dpr;
  for (const D of DISTRICTS) pin(ctx, ox + D.cx * s, oz + D.cz * s, pr, String(D.k + 1));
  for (const P of PLACES) placeIcon(ctx, P.id, ox + P.px * s, oz + P.pz * s, pr);
  if (race) {
    if (race.active) race.cps.forEach((c, n) => { if (n >= race.i) gateMark(ctx, ox + c.x * s, oz + c.z * s, pr * (n === race.i ? 0.85 : 0.6), n === race.i ? 'next' : 'rest'); });
    else gateMark(ctx, ox + race.start.x * s, oz + race.start.z * s, pr * 0.8, 'start');
  }
  if (info?.wp && !info.wp.race) waypointMark(ctx, ox + info.wp.x * s, oz + info.wp.z * s, pr * 0.8);
  ctx.save(); ctx.translate(ox + S.x * s, oz + S.z * s); ctx.rotate(Math.PI - S.h); arrow(ctx, 9 * dpr); ctx.restore();
}
// Pixel position of a district marker on the full map, and the world point under a canvas pixel.
export function mapToWorld(canvas, px, py) { const { s, ox, oz } = mapTransform(canvas); return { x: (px - ox) / s, z: (py - oz) / s }; }
