// Drive probe: scripted manoeuvres that drive like a person (held throttle, partial steering, braking, handbrake, wall clips, reverse, ramp, parked car),
// run in real time through the test hooks. Records camera and car at ~10 fps, flags oddities, and saves contact-sheet strips (12 frames per manoeuvre).
//   GPU=1 BASE=http://localhost:8812 node scripts/drive-probe.mjs [outDir]    (outDir default tmp-shots/overnight/laps)
//   ONLY=wall30,ramp to run a few. Pass 1 records without screenshots (a screenshot stalls frames), pass 2 repeats for the strip.
import { chromium } from 'playwright';
import fs from 'fs';
import { RACE } from '../src/v3/outside/race.js';
import { XW, XE, ZN, ZE } from '../src/v3/outside/city.js';
const BASE = process.env.BASE || 'http://localhost:4173';
const OUT = process.argv[2] || 'tmp-shots/overnight/laps';
fs.mkdirSync(OUT, { recursive: true });
const ARGS = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-gpu-shader-disk-cache'];
const b = await chromium.launch({ channel: 'chromium', args: process.env.GPU ? ARGS : [] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
p.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0, 200)));
await p.addInitScript(() => { try { localStorage.setItem('v3:surface-override', 'scan'); localStorage.setItem('v3:seen-intro', '1'); localStorage.setItem('v3:outside-intro-seen', '1'); sessionStorage.setItem('v3:arrival-seen', '1'); } catch {} window.__OUTSIDE_TEST__ = true; });
await p.goto(`${BASE}/room/#/`);
await p.locator('[data-testid="room-overview"]').waitFor({ timeout: 90000 });
await p.waitForFunction(() => document.querySelector('.workspace-stage')?.dataset.roomRevealed === '1', null, { timeout: 90000 });
await p.waitForTimeout(2000);
await p.locator('[data-launchpad-action="explore-room"]').click();
await p.waitForFunction(() => document.querySelector('.scan-root')?.dataset.seated === 'true', null, { timeout: 15000 });
await p.waitForTimeout(1500);
await p.locator('.workspace-marker[data-object="outside"]').evaluate((el) => el.click());
await p.locator('[data-testid="outside"]').waitFor({ timeout: 20000 });
await p.waitForTimeout(3000); await p.keyboard.press('Enter');
await p.waitForFunction(() => { const r = window.__outside.ride(); return r.ready || r.error; }, null, { timeout: 30000 });
await p.waitForTimeout(500);

// Controllers run once per animation frame inside the page: ctl(t, s, i, o, P, H) sets the input and returns true when the manoeuvre is over.
// H.pursue steers towards a point a little ahead on a polyline with a partial (proportional) steer; i.left and i.right are analog 0..1.
const HELP = `
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const steerTo = (s, i, tx, tz, k = 1.2) => { const e = wrap(Math.atan2(tx - s.x, tz - s.z) - s.h), v = clamp(e * k, -1, 1); i.left = Math.max(0, v); i.right = Math.max(0, -v); };
const holdHeading = (s, i, h, k = 2.5) => { const v = clamp(wrap(h - s.h) * k, -1, 1); i.left = Math.max(0, v); i.right = Math.max(0, -v); };
const pursue = (s, i, pts, P, la) => { let best = P.k || 0, bd = 1e9; for (let n = Math.max(0, (P.k || 0) - 3); n < Math.min(pts.length, (P.k || 0) + 40); n++) { const d = Math.hypot(pts[n].x - s.x, pts[n].z - s.z); if (d < bd) { bd = d; best = n; } } P.k = best;
  let n = best, acc = 0; while (n < pts.length - 1 && acc < la) { acc += Math.hypot(pts[n + 1].x - pts[n].x, pts[n + 1].z - pts[n].z); n++; } steerTo(s, i, pts[n].x, pts[n].z); return n >= pts.length - 1 && bd < 12; };
`;
const D = Math.PI / 180;
const MAN = {
  // 1. The race lap: throttle held the whole way, steer partly towards a point ahead on the loop. Lap start heading along the first leg.
  lap: { max: 110, start: () => ({ x: RACE.loop[0].x, z: RACE.loop[0].z, h: Math.atan2(RACE.loop[1].x - RACE.loop[0].x, RACE.loop[1].z - RACE.loop[0].z) }),
    ctl: (t, s, i, o, P, H, A) => { i.go = 1; i.brake = 0; return t > 3 && P.done !== 2 && pursue(s, i, A.loop, P, 7 + 0.6 * Math.hypot(s.vx, s.vz)) && (P.done = 1); } },
  // 2. Hard brake into a left turn at Kiln St: flat out along Anchor St, brake at x = -92, turn in while still slow.
  brakeTurn: { max: 16, start: () => ({ x: -135, z: 31.3, h: Math.PI / 2 }),
    ctl: (t, s, i, o, P) => { if (!P.b && s.x > -92) P.b = t; const v = Math.hypot(s.vx, s.vz);
      if (!P.b) { i.go = 1; i.brake = 0; steerTo(s, i, -80, 31.3); return false; }
      if (v > 6 && !P.t) { i.go = 0; i.brake = 1; steerTo(s, i, -80, 31.3); } else { P.t = 1; i.brake = 0; i.go = 0.6; if (s.x < -68) steerTo(s, i, -50, 31.3); else steerTo(s, i, -59, -30, 1.6); }
      return s.z < -10 || t > 14; } },
  // 3. Handbrake turn: up to speed on Anchor St, then handbrake with the steering held left for 0.7 s, release, throttle on.
  handbrake: { max: 14, start: () => ({ x: -135, z: 31.3, h: Math.PI / 2 }),
    ctl: (t, s, i, o, P) => { const v = Math.hypot(s.vx, s.vz); i.go = 1; i.brake = 0;
      if (!P.a && v > 12) P.a = t; if (!P.a) { steerTo(s, i, -80, 31.3); return false; }
      const u = t - P.a; if (u < 0.7) { i.hb = 1; i.left = 1; i.right = 0; } else { i.hb = 0; i.left = u < 1.4 ? 0.3 : 0; i.right = 0; }
      return u > 4.5; } },
  // 4 and 5. Clip the north wall of Anchor St at an angle: along the south side, then steer into the wall and hold the heading.
  ...Object.fromEntries([30, 70].map((deg) => [`wall${deg}`, { max: 12, deg, start: () => ({ x: -130, z: 33.5, h: Math.PI / 2 }),
    ctl: (t, s, i, o, P, H, A) => { i.go = 1; i.brake = 0; if (!P.a && t > 3) P.a = t; if (!P.a) { steerTo(s, i, -100, 33.5); return false; } holdHeading(s, i, Math.PI / 2 + A.deg * Math.PI / 180); return t - P.a > 4.5; } }])),
  // 6. Head-on into the wall, throttle held, then reverse (brake key) with the steering held partly left.
  reverse: { max: 10, start: () => ({ x: -96, z: 32, h: Math.PI }),
    ctl: (t, s, i, o, P) => { const v = Math.hypot(s.vx, s.vz); i.left = 0; i.right = 0; if (!P.h && o.hardHits(false) > P.h0) P.h = t; if (P.h0 === undefined) P.h0 = o.hardHits(false);
      if (!P.h || t - P.h < 1.2) { i.go = 1; i.brake = 0; } else { i.go = 0; i.brake = 1; i.left = 0.5; } return P.h && t - P.h > 4; } },
  // 7. Up the stunt ramp on Anchor St (x = 82) at full throttle.
  ramp: { max: 14, start: () => ({ x: 20, z: 29.5, h: Math.PI / 2 }),
    ctl: (t, s, i) => { i.go = 1; i.brake = 0; steerTo(s, i, 200, 29.5); return s.x > 135 || t > 12; } },
  // 8. Straight into the back of a parked car, throttle held (the start spot is picked so the run-up is clear).
  parked: { max: 12, start: (A) => A.parked,
    ctl: (t, s, i, o, P, H, A) => { i.go = 1; i.brake = 0; steerTo(s, i, A.target.x, A.target.z); if (!P.a && Math.hypot(s.x - A.target.x, s.z - A.target.z) < 2.6) P.a = t; return P.a && t - P.a > 2.5; } },
};

async function findParked() {
  return p.evaluate(() => { const o = window.__outside; o.hideTraffic(true);
    for (const v of o.vehicleInfo().filter((q) => q.role === 'parked' && true)) for (const sg of [-1, 1]) {
      const fx = Math.sin(v.h) * sg, fz = Math.cos(v.h) * sg; let ok = true;
      for (let d = 3; d <= 18 && ok; d += 2) { const x = v.x - fx * d, z = v.z - fz * d; if (o.boxDist(x, z) < 1.8 || (d > 3 && o.blocked(x, z))) ok = false; }
      if (ok) return { start: { x: v.x - fx * 18, z: v.z - fz * 18, h: Math.atan2(fx, fz) }, target: { x: v.x, z: v.z } };
    } return null; });
}

// Runs one manoeuvre in real time inside the page; resolves with a frame array. wait: ms of standstill so the camera settles first.
function runInPage(name, ctlSrc, start, A, hz) {
  return p.evaluate(async ({ ctlSrc, start, A, HELP }) => {
    const o = window.__outside, s = o.state, i = o.input, sl = (m) => new Promise((r) => setTimeout(r, m));
    const mk = new Function('o', `${HELP}; return { ctl: (${ctlSrc}), H: { pursue, steerTo, holdHeading } };`)(o);
    if (o.ride().onFoot) o.ownCar(); o.hideTraffic(true); Object.assign(i, { go: 0, brake: 0, left: 0, right: 0, hb: 0 });
    Object.assign(s, { x: start.x, z: start.z, h: start.h, vx: 0, vz: 0, steer: 0, y: 0, vy: 0, air: false }); await sl(1600);
    const fr = [], P = {}, t0 = performance.now(); let done = false;
    await new Promise((res) => {
      const tick = () => { const t = (performance.now() - t0) / 1000, c = o.camState();
        done = !!mk.ctl(t, s, i, o, P, mk.H, A);
        fr.push([t, s.x, s.z, s.h + (s.hLag || 0), Math.hypot(s.vx, s.vz), s.y, c.x, c.y, c.z, Math.atan2(c.lx - c.x, c.lz - c.z), i.go, i.brake, i.left - i.right, i.hb, o.hardHits(false), s.impact, o.boxDist(s.x, s.z), o.boxDist(c.x, c.z)]);
        if (done || t > A.max) res(); else requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    Object.assign(i, { go: 0, brake: 0, left: 0, right: 0, hb: 0 }); await sl(400);
    return fr;
  }, { ctlSrc, start, A, HELP });
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), DEG = 180 / Math.PI;
function analyse(fr) {
  const flags = [], seen = {}, add = (k, t, msg) => { if (seen[k] && t - seen[k] < 1) return; seen[k] = t; flags.push(`${k} t=${t.toFixed(1)}s ${msg}`); };
  let lastHit = -9, lowSince = null, hh = fr[0][14], maxImp = 0;
  const ev = [];
  for (let n = 1; n < fr.length; n++) {
    const f = fr[n], q = fr[n - 1], t = f[0], dt = Math.max(1e-3, t - q[0]);
    if (f[14] > hh) { hh = f[14]; lastHit = t; ev.push({ t: +t.toFixed(2), kind: 'hard-hit', speed: +(q[4]).toFixed(1), impact: +f[15].toFixed(1) }); }
    else if (f[15] > 1.5 && q[15] <= 1.5) { lastHit = t; ev.push({ t: +t.toFixed(2), kind: 'bump', speed: +q[4].toFixed(1), impact: +f[15].toFixed(1) }); }
    maxImp = Math.max(maxImp, f[15]);
    const cj = Math.abs(wrap(f[9] - q[9])) * DEG; if (cj > 25) add('camera-yaw-jump', t, `${cj.toFixed(0)} deg in one frame (car speed ${f[4].toFixed(1)} m/s)`);
    if (f[17] < 0 && t > 1.5) add('camera-in-building', t, `camera ${f[17].toFixed(2)} m inside a building box at (${f[6].toFixed(1)}, ${f[8].toFixed(1)})`);
    if (Math.hypot(f[6] - f[1], f[8] - f[2]) < 2.0) add('camera-in-car', t, `camera ${Math.hypot(f[6] - f[1], f[8] - f[2]).toFixed(2)} m from the car`);
    const yr = Math.abs(wrap(f[3] - q[3])) / dt * DEG; if (yr > 360) add('spin', t, `${yr.toFixed(0)} deg/s${t - lastHit < 0.6 ? ' right after a hit (impact ' + maxImp.toFixed(1) + ')' : ' with no hit'}`);
    if (f[4] * 3.6 < 1 && f[10] > 0.5 && !f[11]) { if (lowSince === null) lowSince = t; if (t - lowSince >= 2) add('stuck', t, `under 1 km/h for ${(t - lowSince).toFixed(1)} s with throttle held`); } else lowSince = null;
    if (f[1] < XW || f[1] > XE || f[2] < ZN || f[2] > ZE) add('off-map', t, `car at (${f[1].toFixed(1)}, ${f[2].toFixed(1)})`);
    if (f[16] < 1.25 - 0.5) add('car-in-building', t, `car centre ${f[16].toFixed(2)} m from a building box (radius 1.25)`);
  }
  const mx = fr.reduce((m, f) => Math.max(m, f[4]), 0), my = fr.reduce((m, f) => Math.max(m, f[5]), 0);
  return { flags, events: ev, topSpeed: +mx.toFixed(1), maxHeight: +my.toFixed(2), duration: +fr[fr.length - 1][0].toFixed(1) };
}

async function strip(name, ctlSrc, start, A, dur) {
  const dir = `${OUT}/_${name}`; fs.mkdirSync(dir, { recursive: true }); const files = [];
  const job = runInPage(name, ctlSrc, start, A);
  await p.waitForTimeout(1600); // the page waits 1.6 s before it starts the clock
  for (let n = 0; n < 12; n++) { const f = `${dir}/${String(n).padStart(2, '0')}.jpg`; await p.screenshot({ path: f, type: 'jpeg', quality: 70 }); files.push(f); await p.waitForTimeout(Math.max(0, dur / 12 * 1000 - 120)); }
  await job;
  const html = `<body style="margin:0;background:#000;display:grid;grid-template-columns:repeat(4,480px)">${files.map((f, n) => `<div style="position:relative"><img width="480" src="data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}"><span style="position:absolute;left:6px;top:4px;color:#fff;font:12px sans-serif">${name} ${n + 1}/12</span></div>`).join('')}</body>`;
  const pg = await p.context().newPage(); await pg.setViewport?.call; await pg.setViewportSize({ width: 1920, height: 900 }); await pg.setContent(html); await pg.waitForTimeout(300);
  await pg.screenshot({ path: `${OUT}/${name}-strip.png` }); await pg.close();
  for (const f of files) fs.unlinkSync(f); fs.rmdirSync(dir);
}

const A0 = { loop: RACE.loop.map((q) => ({ x: q.x, z: q.z })), parked: null, target: null, max: 0 };
const parked = await findParked();
const report = {};
for (const [name, m] of Object.entries(MAN)) {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(name)) continue;
  if (name === 'parked' && !parked) { report[name] = { flags: ['no clear parked car found'], events: [] }; console.log(name + ': no clear parked car found'); continue; }
  const A = { ...A0, max: m.max, deg: m.deg, parked: parked && parked.start, target: parked && parked.target };
  const src = m.ctl.toString(), start = m.start(A);
  const fr = await runInPage(name, src, start, A);
  const r = analyse(fr); report[name] = r;
  fs.writeFileSync(`${OUT}/${name}.json`, JSON.stringify({ ...r, hz10: fr.filter((_, n) => n % 6 === 0).map((f) => ({ t: +f[0].toFixed(2), car: [+f[1].toFixed(1), +f[2].toFixed(1), +(f[3] * DEG).toFixed(0), +f[4].toFixed(1)], cam: [+f[6].toFixed(1), +f[7].toFixed(1), +f[8].toFixed(1), +(f[9] * DEG).toFixed(0)] })) }));
  console.log(`${name}: ${r.duration}s top ${r.topSpeed} m/s, ${r.events.length} collision events, ${r.flags.length} flags`);
  for (const f of r.flags) console.log('   FLAG ' + f);
  if (!process.env.NOSTRIP) await strip(name, src, start, A, r.duration + 1.6);
}
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1));
await b.close();
