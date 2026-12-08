// City layout and road graph for the outside scene. Pure data and maths (no three.js), shared by the scene, the minimap and the map.
// x runs east, z runs south. The room's building and the car spawn sit on the south edge (z = ZE).
export const B = 47; // block size, metres
export const R = 12; // road width
export const XS = [-118, -59, 0, 59, 118]; // road centre lines running north-south
export const ZS = [-88.5, -29.5, 29.5, 88.5]; // road centre lines running east-west
export const BX = [-88.5, -29.5, 29.5, 88.5]; // block centres
export const BZ = [-59, 0, 59];
export const XE = 124, ZE = 94.5; // outer road edges
const FRONT = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] };
const ROT = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 };

// Accent colour of each district, in sign order: it tints the billboard, plaza paint, light beam, landmark trim and nearby awnings.
export const DISTRICT_COLORS = ['#ff7a1a', '#a77bff', '#3ddc84', '#ff4560', '#3fb6ff'];
// One district per project sign, in sign order. The plot is a whole block left open as a plaza.
export const DISTRICTS = [
  { bi: 2, bj: 2, front: 'S' },
  { bi: 0, bj: 0, front: 'S' },
  { bi: 2, bj: 0, front: 'N' },
  { bi: 3, bj: 1, front: 'W' },
  { bi: 0, bj: 2, front: 'E' },
].map((d, k) => {
  const cx = BX[d.bi], cz = BZ[d.bj], [fx, fz] = FRONT[d.front];
  return { ...d, k, accent: DISTRICT_COLORS[k], cx, cz, rot: ROT[d.front], sx: cx + fx * (B / 2 - 1.2), sz: cz + fz * (B / 2 - 1.2), tx: cx + fx * (B / 2 + R / 2), tz: cz + fz * (B / 2 + R / 2) };
});

// Places that are not projects. Each has a building at the road edge of a free block and a stop point on the road in front of it.
// `home` is the room's own building on the south ring. The pin sits on the building, the stop point is where the car parks.
const PLACE_DEFS = [
  { id: 'resume', name: 'Résumé office', bi: 0, bj: 1, front: 'S' },
  { id: 'post', name: 'Post office', bi: 1, bj: 0, front: 'S' },
  { id: 'ask', name: 'Ask kiosk', bi: 1, bj: 2, front: 'N' },
  { id: 'garage', name: 'Garage', bi: 2, bj: 1, front: 'N' },
];
export const PLACES = [
  ...PLACE_DEFS.map((d) => {
    const cx = BX[d.bi], cz = BZ[d.bj], [fx, fz] = FRONT[d.front];
    return { ...d, cx, cz, rot: ROT[d.front], px: cx, pz: cz + fz * (B / 2 - 6), tx: cx, tz: cz + fz * (B / 2 + R / 2) };
  }),
  { id: 'home', name: 'Home', home: true, cx: 4, cz: ZE + 9, rot: Math.PI, px: 4, pz: ZE - 4, tx: 4, tz: ZE - 2.2 },
];
// Every place the map can route to: the 5 project districts first, then the places.
export const DESTS = [...DISTRICTS.map((d) => ({ ...d, name: null, px: d.cx, pz: d.cz })), ...PLACES.map((p, i) => ({ ...p, k: DISTRICTS.length + i }))];
export const isPlaceBlock = (bi, bj) => PLACES.some((p) => p.bi === bi && p.bj === bj);
export const isPlaza = (bi, bj) => DISTRICTS.some((d) => d.bi === bi && d.bj === bj);
export const BLOCKS = BX.flatMap((cx, bi) => BZ.map((cz, bj) => ({ bi, bj, cx, cz, plaza: isPlaza(bi, bj), place: PLACES.find((p) => p.bi === bi && p.bj === bj) || null })));

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const nid = (i, j) => i + 5 * j;
const nodeXZ = (n) => [XS[n % 5], ZS[(n / 5) | 0]];
const ADJ = Array.from({ length: 20 }, () => []);
for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) {
  if (i < 4) { ADJ[nid(i, j)].push([nid(i + 1, j), 59]); ADJ[nid(i + 1, j)].push([nid(i, j), 59]); }
  if (j < 3) { ADJ[nid(i, j)].push([nid(i, j + 1), 59]); ADJ[nid(i, j + 1)].push([nid(i, j), 59]); }
}
export const NODES = Array.from({ length: 20 }, (_, n) => nodeXZ(n));
export const EDGES = ADJ.flatMap((a, n) => a.filter(([m]) => m > n).map(([m]) => [n, m]));

// Nearest point on the road network, and the two intersections that bound its road segment.
export function snap(x, z) {
  let best = null;
  for (let j = 0; j < 4; j++) { const qx = clamp(x, XS[0], XS[4]), d = (x - qx) ** 2 + (z - ZS[j]) ** 2; if (!best || d < best.d) best = { d, x: qx, z: ZS[j], h: true, line: j }; }
  for (let i = 0; i < 5; i++) { const qz = clamp(z, ZS[0], ZS[3]), d = (x - XS[i]) ** 2 + (z - qz) ** 2; if (d < best.d) best = { d, x: XS[i], z: qz, h: false, line: i }; }
  if (best.h) { const s = clamp(Math.floor((best.x - XS[0]) / 59), 0, 3); best.n0 = nid(s, best.line); best.n1 = nid(s + 1, best.line); best.seg = `h${best.line}:${s}`; }
  else { const s = clamp(Math.floor((best.z - ZS[0]) / 59), 0, 2); best.n0 = nid(best.line, s); best.n1 = nid(best.line, s + 1); best.seg = `v${best.line}:${s}`; }
  return best;
}

// Shortest path over the intersection graph (Dijkstra, 20 nodes). Returns a polyline from `from` along the roads to `to`.
export function findRoute(from, to) {
  const a = snap(from.x, from.z), b = snap(to.x, to.z), pts = [{ x: from.x, z: from.z }, { x: a.x, z: a.z }];
  if (a.seg === b.seg) pts.push({ x: b.x, z: b.z });
  else {
    const dist = Array(20).fill(Infinity), prev = Array(20).fill(-1), done = Array(20).fill(false);
    const dn = (p, n) => Math.hypot(p.x - NODES[n][0], p.z - NODES[n][1]);
    dist[a.n0] = dn(a, a.n0); dist[a.n1] = dn(a, a.n1);
    for (;;) {
      let u = -1; for (let n = 0; n < 20; n++) if (!done[n] && dist[n] < Infinity && (u < 0 || dist[n] < dist[u])) u = n;
      if (u < 0) break; done[u] = true;
      for (const [v, w] of ADJ[u]) if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prev[v] = u; }
    }
    const e = dist[b.n0] + dn(b, b.n0) <= dist[b.n1] + dn(b, b.n1) ? b.n0 : b.n1, chain = [];
    for (let n = e; n >= 0; n = prev[n]) chain.push(n);
    chain.reverse().forEach((n) => pts.push({ x: NODES[n][0], z: NODES[n][1] }));
    pts.push({ x: b.x, z: b.z });
  }
  return pts.filter((p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) > 0.05);
}

export const pathLen = (pts) => pts.reduce((s, p, i) => s + (i ? Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) : 0), 0);

// Distance from (x, z) to the polyline, and how far along the line the nearest point is.
export function nearestOnPath(pts, x, z) {
  let best = { d: Infinity, along: 0 }, acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1e-9;
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (len * len), 0, 1), d = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t));
    if (d < best.d) best = { d, along: acc + t * len };
    acc += len;
  }
  return best;
}

// The point (and heading, in the car's convention) at distance s along the polyline.
export function pointAt(pts, s) {
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z);
    if (s <= acc + len || i === pts.length - 2) { const t = clamp((s - acc) / (len || 1), 0, 1); return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, h: Math.atan2(b.x - a.x, b.z - a.z) }; }
    acc += len;
  }
  return null;
}

// The next manoeuvre ahead of distance `along` on the route: a left or right corner, or the arrival. Near-straight corners are ignored.
// Corner 1 is skipped because it joins the car's own hop onto the road, not a real turn.
export function nextTurn(pts, along) {
  if (!pts || pts.length < 2) return null;
  let acc = 0;
  const cum = pts.map((p, i) => (acc += i ? Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) : 0));
  for (let i = 2; i < pts.length - 1; i++) {
    if (cum[i] <= along + 1) continue;
    const ux = pts[i].x - pts[i - 1].x, uz = pts[i].z - pts[i - 1].z, vx = pts[i + 1].x - pts[i].x, vz = pts[i + 1].z - pts[i].z;
    const cr = (ux * vz - uz * vx) / ((Math.hypot(ux, uz) * Math.hypot(vx, vz)) || 1);
    if (Math.abs(cr) > 0.5) return { type: cr > 0 ? 'right' : 'left', dist: Math.max(0, Math.round((cum[i] - along) / 10) * 10) };
  }
  return { type: 'arrive', dist: Math.max(0, Math.round((cum[cum.length - 1] - along) / 10) * 10) };
}

// Stunt ramps on straight road stretches, in the middle of the road so the lamps at the kerbs stay clear. h is the travel direction up the ramp.
export const RAMP = { L: 7, W: 5, H: 1.8 };
export const RAMPS = [[-71.5, -29.5, Math.PI / 2], [46.5, 29.5, -Math.PI / 2], [0, -42, 0], [59, 42, Math.PI], [60, 88.5, Math.PI / 2], [-59, 17, 0]].map(([x, z, h]) => ({ x, z, h }));
// Height of the ramp surface under (x, z), or 0 off the ramps.
export function rampHeight(x, z) {
  for (const r of RAMPS) {
    const dx = x - r.x, dz = z - r.z, u = dx * Math.sin(r.h) + dz * Math.cos(r.h) + RAMP.L / 2, lat = dx * Math.cos(r.h) - dz * Math.sin(r.h);
    if (u >= 0 && u <= RAMP.L && Math.abs(lat) <= RAMP.W / 2) return RAMP.H * u / RAMP.L;
  }
  return 0;
}
