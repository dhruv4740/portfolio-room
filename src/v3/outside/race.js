// Checkpoint race: pure data and helpers (no three.js). The loop is built from road legs, so it never leaves the roads.
import { DISTRICTS, findRoute, snap, pathLen } from './city.js';

const KEY = 'v3:outside-race-best';
// The start line sits on the south road, west of the spawn. The lap runs counter-clockwise: 5, then north up Kiln St and west along the boulevard (the westbound lanes
// are the ones beside the north block, where gate 2 stands) to 2, out to the harbour, east along the waterfront promenade, down Mill St to 3 and 4, then west along the south road to 1.
// Via points keep every leg heading on without a U-turn.
export const RACE_START = { x: -29.5, z: 88.5 };
const STOPS = [
  { d: 4 },
  { d: 1, via: [{ x: -59, z: -22.5 }] },
  { d: 2, via: [{ x: -136, z: -22.5 }, { x: -136, z: -98.5 }, { x: 105, z: -98.5 }] },
  { d: 3 },
  { d: 0, via: [{ x: 105, z: 88.5 }] },
];
export const RACE_RADIUS = 7.5;     // a checkpoint counts when the car is this close to its centre
export const RACE_START_RADIUS = 9; // the start prompt shows inside this

function build() {
  const cps = STOPS.map((s) => ({ x: DISTRICTS[s.d].tx, z: DISTRICTS[s.d].tz, d: s.d })).concat([{ x: RACE_START.x, z: RACE_START.z, d: -1 }]);
  const stops = [...STOPS.map((s, i) => ({ via: s.via || [], to: cps[i] })), { via: [], to: cps[cps.length - 1] }];
  let at = RACE_START; const loop = [], legs = [];
  stops.forEach((s, i) => {
    const pts = [];
    for (const t of [...s.via, s.to]) { const leg = findRoute(at, t); leg.slice(pts.length ? 1 : 0).forEach((q) => pts.push(q)); at = t; }
    legs.push(pts); pts.forEach((q, n) => { if (!(i && !n)) loop.push(q); });
  });
  // Each checkpoint gate spans the road, so it faces along the road it sits on.
  cps.forEach((c) => { c.ry = snap(c.x, c.z).h ? Math.PI / 2 : 0; });
  const startGate = { ...RACE_START, ry: snap(RACE_START.x, RACE_START.z).h ? Math.PI / 2 : 0 };
  return { cps, legs, loop, start: startGate, length: pathLen(loop) };
}
export const RACE = build();

export const fmtTime = (t) => { const c = Math.floor(Math.max(0, t) * 100 + 1e-6), m = Math.floor(c / 6000), s = Math.floor((c % 6000) / 100); return `${m}:${String(s).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`; };
export function readBest() { try { const v = parseFloat(localStorage.getItem(KEY)); return v > 0 ? v : 0; } catch { return 0; } }
export function writeBest(t) { try { localStorage.setItem(KEY, String(t)); } catch { /* storage blocked */ } }
