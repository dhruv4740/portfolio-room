// City layout and road graph for the outside scene. Pure data and maths (no three.js), shared by the scene, the minimap and the map.
// x runs east, z runs south. The room's building and the car spawn sit on the south edge (z = ZE). Everything stays axis-aligned:
// uneven road spacing (so blocks differ in width and depth), one wide boulevard, two removed road segments (T junctions and two long blocks) and water to the north.
export const R = 12;  // ordinary road width
export const RB = 20; // boulevard width: a 3 m planted median and two lanes each way
export const XS = [-136, -59, -13, 59, 105, 155]; // road centre lines running north-south
export const ZS = [-98.5, -22.5, 29.5, 88.5];      // road centre lines running east-west (0 = waterfront promenade, 1 = boulevard)
export const NX = XS.length, NZ = ZS.length, BLV = 1;
export const RWX = XS.map(() => R), RWZ = ZS.map((_, j) => (j === BLV ? RB : R)); // road width of each line
export const MED = 3;                // median width (the solid planted strip down the boulevard)
export const BLV_LANES = [3.6, 7.9]; // lane centre offsets from the boulevard centre line (inner, outer)
export const LANE = 1.8;             // lane offset on an ordinary road
export const XW = XS[0] - R / 2, XE = XS[NX - 1] + R / 2; // outer road edges west and east
export const ZN = ZS[0] - R / 2 - 5, ZE = ZS[NZ - 1] + R / 2; // the railing along the water (north) and the south edge
const FRONT = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] };
const ROT = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 };
const nid = (i, j) => i + NX * j;

// Original street names: north-south roads west to east, east-west roads north to south.
export const STREETS_X = ['Quarry Ln', 'Kiln St', 'Lantern Way', 'Foundry Ave', 'Mill St', 'Drover Rd'];
export const STREETS_Z = ['Harbour Rd', 'Meridian Blvd', 'Anchor St', 'Tanner Row'];
// Two road segments are taken out of the grid (both on Lantern Way, north of Anchor St): the nodes at their ends become T junctions or straight runs
// and the blocks either side join into one long block each (downtown above the boulevard, the park below it).
export const REMOVED = [[nid(2, 0), nid(2, 1)], [nid(2, 1), nid(2, 2)]];

// Block cells between road lines, and groups of cells joined where a road segment was removed.
const cellRect = (bi, bj) => ({ x0: XS[bi] + RWX[bi] / 2, x1: XS[bi + 1] - RWX[bi + 1] / 2, z0: ZS[bj] + RWZ[bj] / 2, z1: ZS[bj + 1] - RWZ[bj + 1] / 2 });
const grp = Array.from({ length: NX - 1 }, (_, i) => Array.from({ length: NZ - 1 }, (_, j) => i + (NX - 1) * j));
for (const [a, b] of REMOVED) {
  const ai = a % NX, aj = (a / NX) | 0, bi = b % NX, bj = (b / NX) | 0;
  const [c1, c2] = ai === bi ? [[ai - 1, Math.min(aj, bj)], [ai, Math.min(aj, bj)]] : [[Math.min(ai, bi), aj - 1], [Math.min(ai, bi), aj]];
  const g1 = grp[c1[0]][c1[1]], g2 = grp[c2[0]][c2[1]]; grp.forEach((col) => col.forEach((g, k) => { if (g === g2) col[k] = g1; }));
}
const KIND = { '1,0': 'downtown', '1,1': 'park' };
export const BLOCKS = [...new Set(grp.flat())].map((g) => {
  const cells = []; grp.forEach((col, i) => col.forEach((q, j) => { if (q === g) cells.push([i, j]); }));
  const rs = cells.map(([i, j]) => cellRect(i, j)), x0 = Math.min(...rs.map((r) => r.x0)), x1 = Math.max(...rs.map((r) => r.x1)), z0 = Math.min(...rs.map((r) => r.z0)), z1 = Math.max(...rs.map((r) => r.z1));
  const bi = Math.min(...cells.map((c) => c[0])), bj = Math.min(...cells.map((c) => c[1])), bi1 = Math.max(...cells.map((c) => c[0])), bj1 = Math.max(...cells.map((c) => c[1]));
  return { bi, bj, bi1, bj1, x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, kind: KIND[`${bi},${bj}`] || 'block' };
});
// Skyline: tall around the downtown block, medium around it, low towards the edges. The park has no buildings.
{ const dt = BLOCKS.find((b) => b.kind === 'downtown');
  for (const b of BLOCKS) { const d = Math.hypot(b.cx - dt.cx, b.cz - dt.cz); b.tier = b.kind === 'downtown' ? 'tall' : d < 100 ? 'mid' : 'low'; } }
export const blockAt = (bi, bj) => BLOCKS.find((b) => bi >= b.bi && bi <= b.bi1 && bj >= b.bj && bj <= b.bj1);

// The front of a block: half extent along the front normal (hf), half extent along the road (lat), and the half width of the road it faces.
// A stop point on a boulevard sits in the near carriageway (4.2 m from the kerb), not on the median.
function frontOf(b, side) {
  const [fx, fz] = FRONT[side], ns = side === 'N' || side === 'S';
  const hf = ns ? b.d / 2 : b.w / 2, lat = ns ? b.w / 2 : b.d / 2;
  const rh = (side === 'S' ? RWZ[b.bj1 + 1] : side === 'N' ? RWZ[b.bj] : side === 'E' ? RWX[b.bi1 + 1] : RWX[b.bi]) / 2;
  return { fx, fz, hf, lat, rh, so: rh > 8 ? 4.2 : rh };
}

// Accent colour of each district, in sign order: it tints the billboard, plaza paint, light beam, landmark trim and nearby awnings.
export const DISTRICT_COLORS = ['#ff7a1a', '#a77bff', '#3ddc84', '#ff4560', '#3fb6ff'];
// One district per project sign, in sign order. The plot is a whole block left open as a plaza.
export const DISTRICTS = [
  { bi: 2, bj: 2, front: 'S' },
  { bi: 0, bj: 0, front: 'S' },
  { bi: 4, bj: 0, front: 'W' },
  { bi: 4, bj: 1, front: 'W' },
  { bi: 0, bj: 2, front: 'E' },
].map((d, k) => {
  const b = blockAt(d.bi, d.bj), f = frontOf(b, d.front);
  return { ...d, k, accent: DISTRICT_COLORS[k], cx: b.cx, cz: b.cz, w: b.w, d: b.d, lat: f.lat, rot: ROT[d.front], sx: b.cx + f.fx * (f.hf - 1.2), sz: b.cz + f.fz * (f.hf - 1.2), tx: b.cx + f.fx * (f.hf + f.so), tz: b.cz + f.fz * (f.hf + f.so) };
});

// Places that are not projects. Each has a building at the road edge of a free block and a stop point on the road in front of it.
// `home` is the room's own building on the south ring. The pin sits on the building, the stop point is where the car parks.
const PLACE_DEFS = [
  { id: 'resume', name: 'Résumé office', bi: 0, bj: 1, front: 'S' },
  { id: 'post', name: 'Post office', bi: 3, bj: 0, front: 'S' },
  { id: 'ask', name: 'Ask kiosk', bi: 1, bj: 2, front: 'N' },
  { id: 'garage', name: 'Garage', bi: 3, bj: 2, front: 'N' },
];
export const PLACES = [
  ...PLACE_DEFS.map((d) => {
    const b = blockAt(d.bi, d.bj), f = frontOf(b, d.front);
    return { ...d, cx: b.cx, cz: b.cz, rot: ROT[d.front], px: b.cx, pz: b.cz + f.fz * (f.hf - 6), tx: b.cx, tz: b.cz + f.fz * (f.hf + f.so) };
  }),
  { id: 'home', name: 'Home', home: true, cx: 4, cz: ZE, rot: Math.PI, px: 4, pz: ZE - 4, tx: 4, tz: ZE - 2.2 },
];
// Every place the map can route to: the 5 project districts first, then the places.
export const DESTS = [...DISTRICTS.map((d) => ({ ...d, name: null, px: d.cx, pz: d.cz })), ...PLACES.map((p, i) => ({ ...p, k: DISTRICTS.length + i }))];
export const isPlaceBlock = (bi, bj) => PLACES.some((p) => p.bi === bi && p.bj === bj);
export const isPlaza = (bi, bj) => DISTRICTS.some((d) => d.bi === bi && d.bj === bj);
for (const b of BLOCKS) { b.plaza = isPlaza(b.bi, b.bj); b.place = PLACES.find((p) => p.bi === b.bi && p.bj === b.bj) || null; }
export const BX = BLOCKS.map((b) => b.cx), BZ = BLOCKS.map((b) => b.cz);

// Named areas for the map labels (district names, not roads).
export const AREAS = [
  { name: 'DOWNTOWN', x: BLOCKS.find((b) => b.kind === 'downtown').cx, z: BLOCKS.find((b) => b.kind === 'downtown').cz },
  { name: 'ORCHARD PARK', x: BLOCKS.find((b) => b.kind === 'park').cx, z: BLOCKS.find((b) => b.kind === 'park').cz },
  { name: 'HARBOUR', x: (XW + XE) / 2, z: ZN - 22 },
  { name: 'EASTGATE', x: 130, z: -45 },
  { name: 'WESTEND', x: -97.5, z: 5.5 },
  { name: 'SOUTHSIDE', x: 82, z: 59 },
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hasEdge = (a, b) => !REMOVED.some(([p, q]) => (p === a && q === b) || (p === b && q === a));
export const NODES = Array.from({ length: NX * NZ }, (_, n) => [XS[n % NX], ZS[(n / NX) | 0]]);
const NN = NODES.length;
// Horizontal edges first, then vertical (snap prefers a horizontal road on a tie).
export const EDGES = [];
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX - 1; i++) if (hasEdge(nid(i, j), nid(i + 1, j))) EDGES.push([nid(i, j), nid(i + 1, j)]);
for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX; i++) if (hasEdge(nid(i, j), nid(i, j + 1))) EDGES.push([nid(i, j), nid(i, j + 1)]);
const ADJ = Array.from({ length: NN }, () => []);
for (const [a, b] of EDGES) { const w = Math.hypot(NODES[a][0] - NODES[b][0], NODES[a][1] - NODES[b][1]); ADJ[a].push([b, w]); ADJ[b].push([a, w]); }
// Road facts per edge: horizontal or not, boulevard or not, half width of the road itself and of the road crossing it at each end.
export const isHor = (a, b) => NODES[a][1] === NODES[b][1];
export const isBlv = (a, b) => isHor(a, b) && ((a / NX) | 0) === BLV;
export const edgeHalf = (a, b) => (isHor(a, b) ? RWZ[(a / NX) | 0] : RWX[a % NX]) / 2;
export const crossHalf = (n, hor) => (hor ? RWX[n % NX] : RWZ[(n / NX) | 0]) / 2; // half width of the road that crosses a road of direction `hor` at node n
export const laneOffsets = (a, b) => (isBlv(a, b) ? BLV_LANES : [LANE]);
export const hasCross = (n, hor) => EDGES.some(([a, b]) => (a === n || b === n) && isHor(a, b) !== hor);

// Nearest point on the road network, and the two intersections that bound its road segment.
export function snap(x, z) {
  let best = null;
  for (const [n, m] of EDGES) {
    const [ax, az] = NODES[n], [bx, bz] = NODES[m], qx = clamp(x, Math.min(ax, bx), Math.max(ax, bx)), qz = clamp(z, Math.min(az, bz), Math.max(az, bz)), d = (x - qx) ** 2 + (z - qz) ** 2;
    if (!best || d < best.d) best = { d, x: qx, z: qz, h: az === bz, n0: n, n1: m, seg: `${n}-${m}`, line: az === bz ? (n / NX) | 0 : n % NX };
  }
  return best;
}

// Shortest path over the intersection graph (Dijkstra). Returns a polyline from `from` along the roads to `to`.
export function findRoute(from, to) {
  const a = snap(from.x, from.z), b = snap(to.x, to.z), pts = [{ x: from.x, z: from.z }, { x: a.x, z: a.z }];
  if (a.seg === b.seg) pts.push({ x: b.x, z: b.z });
  else {
    const dist = Array(NN).fill(Infinity), prev = Array(NN).fill(-1), done = Array(NN).fill(false);
    const dn = (p, n) => Math.hypot(p.x - NODES[n][0], p.z - NODES[n][1]);
    dist[a.n0] = dn(a, a.n0); dist[a.n1] = dn(a, a.n1);
    for (;;) {
      let u = -1; for (let n = 0; n < NN; n++) if (!done[n] && dist[n] < Infinity && (u < 0 || dist[n] < dist[u])) u = n;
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
export const RAMPS = [[82, 29.5, Math.PI / 2], [-59, 3.5, 0], [59, 55, Math.PI], [105, 3.5, Math.PI], [82, 88.5, Math.PI / 2], [-60, -98.5, Math.PI / 2]].map(([x, z, h]) => ({ x, z, h }));
// Height of the ramp surface under (x, z), or 0 off the ramps.
export function rampHeight(x, z) {
  for (const r of RAMPS) {
    const dx = x - r.x, dz = z - r.z, u = dx * Math.sin(r.h) + dz * Math.cos(r.h) + RAMP.L / 2, lat = dx * Math.cos(r.h) - dz * Math.sin(r.h);
    if (u >= 0 && u <= RAMP.L && Math.abs(lat) <= RAMP.W / 2) return RAMP.H * u / RAMP.L;
  }
  return 0;
}
