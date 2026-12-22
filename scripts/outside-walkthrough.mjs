// Step outside -> drive -> minimap, map, waypoint, route, arrival card -> back to the room, at 1440x900 and 390x844, plus frame time and draw calls per tier.
//   GPU=1 for the real GPU (AGENTS.md). Screenshots default to scripts/shots/city-r1b (untracked).
//   BASE=http://localhost:4173 node scripts/outside-walkthrough.mjs [outDir]
import { chromium } from 'playwright';
import fs from 'fs';
import { STREETS_X, STREETS_Z, DISTRICTS, DESTS, snap, XS, ZS, XW, XE, ZN, ZE, EDGES, NODES, isBlv, BLV_LANES } from '../src/v3/outside/city.js';
import { RACE } from '../src/v3/outside/race.js';
const BASE = process.env.BASE || 'http://localhost:4173';
const OUT = process.argv[2] || 'scripts/shots/city-r1b';
fs.mkdirSync(OUT, { recursive: true });
const ARGS = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-gpu-shader-disk-cache'];
const b = await chromium.launch({ channel: 'chromium', args: process.env.GPU ? ARGS : [] });
const lampsBy = {}, perTier = [];
// Draw calls measured before the character round, per run. Each tier may add at most 25.
const BASE_CALLS = { '1440': 92, '390': 87, high: 93, medium: 92, low: 81 }, CAP_ADD = 25;
// Measured on this machine (GPU args) before the sound and skid round: draw calls and 4x-CPU frame ms per tier. Each tier may add at most 10 %.
// Re-measured at P2 (1c61a20) for the look round: msX4 33.75 / 32.13 / 21.50; calls 95 / 95 / 83. P3 must stay within 10 % of these.
const BEFORE = { high: { calls: 95, msX4: 33.75, ms: 16.67 }, medium: { calls: 95, msX4: 32.13, ms: 16.66 }, low: { calls: 83, msX4: 21.50, ms: 16.66 } };
// Only the walkthrough sets this; the scene exposes its test hooks (hideTraffic, rigPedHit, ownCar, ...) only when it is true.
const TEST_FLAG = () => { window.__OUTSIDE_TEST__ = true; };
const FX_CAP = { high: [400, 60], medium: [200, 30], low: [0, 0] };
const PED_MIN = { high: 10, medium: 6, low: 3 };
let failed = 0;
const must = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) failed++; };

// Map, waypoint, route, arrival. The car is placed or stepped along the route through __outside.state; the route, off-route and arrival logic run for real.
async function features(p, tag, shot) {
  const touch = false;
  const info = () => p.evaluate(() => window.__outside.routeInfo());
  const mapVisible = () => p.locator('[data-testid="outside-map"]').isVisible();
  await p.evaluate(() => { const s = window.__outside.state; s.x = -100; s.z = 29.5; s.h = Math.PI / 2; s.vx = s.vz = 0; });
  await p.waitForTimeout(500);
  const mini = () => p.evaluate(() => { const c = document.querySelector('[data-testid="outside-minimap"] canvas'); return { view: +c.dataset.view, edge: JSON.parse(c.dataset.edge || '[]') }; });
  const m0 = await mini();
  must(m0.edge.length > 0 && m0.edge.every((e) => { const d = Math.hypot(e.x - 0.5, e.y - 0.5); return d > 0.36 && d < 0.5; }), `${tag} off-screen district icons sit on the minimap edge (${m0.edge.length} icons)`);
  await p.keyboard.down('ArrowUp'); await p.waitForTimeout(3500); const m1 = await mini(); await p.keyboard.up('ArrowUp');
  must(m1.view > m0.view + 10, `${tag} minimap zooms out at speed (view ${m0.view} m stopped, ${m1.view} m moving)`);
  await p.evaluate(() => { const s = window.__outside.state; s.x = -100; s.z = 29.5; s.h = Math.PI / 2; s.vx = s.vz = 0; });
  await p.waitForTimeout(500);
  await p.keyboard.press('m'); await p.locator('[data-testid="outside-map"]').waitFor({ timeout: 3000 });
  must(await mapVisible(), `${tag} M opens the map`);
  const xa = await p.evaluate(() => window.__outside.state.x); await p.keyboard.down('ArrowUp'); await p.waitForTimeout(600); await p.keyboard.up('ArrowUp');
  must(Math.abs((await p.evaluate(() => window.__outside.state.x)) - xa) < 0.3, `${tag} driving is paused while the map is open`);
  const cv = p.locator('[data-testid="outside-map-canvas"]'), bb = await cv.boundingBox();
  const at = (x, z) => ({ x: bb.x + (600 + x * ((1200 - 72) / 248)) * bb.width / 1200, y: bb.y + (457.5 + z * ((1200 - 72) / 248)) * bb.width / 1200 });
  let q = at(30, 29.5); await p.mouse.click(q.x, q.y);
  let ri = await info(); must(ri.wp && ri.wp.d === null && ri.pts.length >= 2, `${tag} clicking a road point sets a waypoint (${ri.pts.length} route points)`);
  q = at(-88.5, 59); await p.mouse.click(q.x, q.y);
  ri = await info(); must(ri.wp && ri.wp.d === 4, `${tag} clicking a district marker sets that waypoint (district ${ri.wp && ri.wp.d})`);
  await p.locator('[data-testid="map-dest-3"]').click();
  ri = await info(); must(ri.wp && ri.wp.d === 3 && ri.total > 100, `${tag} destination button sets a route to district 3 (${Math.round(ri.total)} m)`);
  must(/Route set/.test(await p.locator('[data-testid="outside-map-note"]').textContent()), `${tag} map shows the route status`);
  await p.waitForTimeout(400); await shot('6-map');
  await p.keyboard.press('Escape'); await p.waitForTimeout(250);
  must(!(await mapVisible()) && await p.locator('[data-testid="outside"]').isVisible() && await p.locator('[data-testid="outside"]').getAttribute('data-mode') === 'drive', `${tag} Escape closes the map first and stays outside`);
  await p.keyboard.press('m'); await p.waitForTimeout(200); const o1 = await mapVisible(); await p.keyboard.press('m'); await p.waitForTimeout(200);
  must(o1 && !(await mapVisible()), `${tag} M toggles the map`);
  await p.waitForTimeout(400);
  must(await p.locator('[data-testid="outside-route"]').isVisible(), `${tag} remaining distance shown: ${await p.locator('[data-testid="outside-route"]').textContent()}`);
  const turnEl = p.locator('[data-testid="outside-turn"]'), t0 = await turnEl.textContent().catch(() => '');
  must(/^(Turn (left|right) (in \d+ m|now)|Arrive in \d+ m|Arrive now)$/.test(t0) && !/[—:]/.test(t0), `${tag} turn instruction shown: "${t0}"`);
  const callsR = await p.evaluate(() => window.__outside.stats().calls); console.log(`INFO ${tag} routed calls=${callsR}`);
  const nd = await p.evaluate(() => window.__outside.navDebug()); must(nd.chevrons > 3 && nd.pin, `${tag} chevrons (${nd.chevrons}) and destination pin exist while routed`);
  // Follow the route: place the car a few metres further along it every 40 ms.
  const follow = (frac) => p.evaluate(async (frac) => {
    const o = window.__outside, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), first = o.routeInfo(); let prev = first.remaining, ok = true, n = 0;
    while (o.routeInfo().wp && n < 900) {
      const i = o.routeInfo(); if (i.along >= frac * i.total) break;
      if (i.remaining > prev + 8) ok = false; prev = Math.min(prev, i.remaining);
      const t = o.pathAt(Math.min(i.total, i.along + 3)); if (!t) break;
      Object.assign(o.state, { x: t.x, z: t.z, h: t.h, vx: Math.sin(t.h) * 14, vz: Math.cos(t.h) * 14 }); await sleep(40); n++;
    }
    return { ok, n, total: first.total };
  }, frac);
  let badMax = 0, seenN = 0; for (let n = 0; n < 6; n++) { const c = await chevBad(p); badMax = Math.max(badMax, c.bad); seenN = Math.max(seenN, c.n); await p.keyboard.down('ArrowUp'); await p.waitForTimeout(250); await p.keyboard.up('ArrowUp'); }
  must(seenN > 0 && badMax === 0, `${tag} no chevron behind the car or within 7 m of the camera while driving (${seenN} drawn, ${badMax} bad)`);
  const half = await follow(0.45); await p.waitForTimeout(300); await shot('7-route');
  const t1 = await turnEl.textContent().catch(() => ''); must(t1 !== t0 && t1.length > 0, `${tag} turn instruction changes along the route: "${t0}" -> "${t1}"`);
  must(half.ok && (await info()).remaining < half.total * 0.7, `${tag} remaining distance falls along the route`);
  await follow(2);
  await p.evaluate(() => { const s = window.__outside.state; s.vx = s.vz = 0; });
  await p.waitForTimeout(400);
  ri = await info(); must(ri.wp === null, `${tag} arrival clears the waypoint`);
  const prompt = p.locator(touch ? '[data-testid="outside-open"]' : '[data-testid="outside-prompt"]'); await prompt.waitFor({ timeout: 3000 });
  must(await prompt.isVisible() && (await prompt.textContent()).length > 6, `${tag} arrival shows the open prompt: ${await prompt.textContent()}`);
  must(!(await p.locator('[data-testid="outside-route"]').isVisible()), `${tag} route pill clears on arrival`);
  must((await p.locator('[data-testid="outside-job"]').getAttribute('data-found')) === '1', `${tag} job counter shows 1 done`);
  await shot('8-arrival');
  // E (or the tap button) opens the in-game panel and pauses the car; Esc closes it and driving resumes.
  if (touch) await prompt.tap(); else await p.keyboard.press('e');
  await p.locator('[data-testid="outside-panel"]').waitFor({ timeout: 3000 });
  const ptxt = await p.locator('[data-testid="outside-panel"]').textContent();
  must(/Full page/.test(ptxt) && (await p.locator('[data-testid="outside-fullpage"]').getAttribute('target')) === '_blank' && /^\/projects\/[a-z0-9-]+\/$/.test(await p.locator('[data-testid="outside-fullpage"]').getAttribute('href')), `${tag} panel opens with a full-page link`);
  must(/Close/.test(ptxt) && !(await p.locator('[data-testid="outside-prompt"]').count()), `${tag} panel has Close and the prompt hides`);
  await shot('8-panel');
  const xp = await p.evaluate(() => window.__outside.state.x); if (!touch) { await p.keyboard.down('ArrowUp'); await p.waitForTimeout(500); await p.keyboard.up('ArrowUp'); }
  must(Math.abs((await p.evaluate(() => window.__outside.state.x)) - xp) < 0.3, `${tag} car is paused while the panel is open`);
  if (touch) await p.locator('[data-testid="outside-panel-close"]').tap(); else await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  must(!(await p.locator('[data-testid="outside-panel"]').count()) && await p.locator('[data-testid="outside"]').getAttribute('data-mode') === 'drive', `${tag} ${touch ? 'Close' : 'Esc'} closes the panel and stays outside`);
  if (!touch) { await p.keyboard.press('e'); await p.locator('[data-testid="outside-panel"]').waitFor({ timeout: 2000 }); await p.keyboard.press('e'); await p.waitForTimeout(250); must(!(await p.locator('[data-testid="outside-panel"]').count()), `${tag} E closes the panel too`); }
  { const lamp = await p.evaluate(async () => { const o = window.__outside, s = o.state, sl = (m) => new Promise((r) => setTimeout(r, m)); let L = null; for (let n = 0; n < 300 && !L; n++) { const q = o.lampAt(n); if (!q) break; const zr = [-88.5, -29.5, 29.5, 88.5].find((z) => Math.abs(q.z - z) < 8), xs = [-118, -59, 0, 59, 118]; if (zr != null && q.x > -80 && q.x < 80 && xs.every((x) => Math.abs(q.x - x) > 18) && window.__DIST.every(([cx, cz]) => Math.abs(q.x - cx) > 34 || Math.abs(q.z - cz) > 29)) L = q; } if (!L) return null;
      Object.assign(s, { x: L.x - 12, z: L.z, h: Math.PI / 2, vx: 0, vz: 0 }); o.input.go = 1; await sl(2500); o.input.go = 0; return { dx: s.x - L.x, dz: s.z - L.z, v: Math.hypot(s.vx, s.vz) }; });
    must(lamp && lamp.dx > 0.5 && lamp.v > 6, `${tag} a street lamp is knocked over and does not stop the car (${lamp && lamp.dx.toFixed(1)}, ${lamp && lamp.dz.toFixed(1)}, speed ${lamp && lamp.v.toFixed(1)})`); }
  // Collision: a billboard post stops the car.
  if (!touch) {
    const hit = await p.evaluate(async () => {
      const o = window.__outside, s = o.state, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      // District 1 faces the boulevard (south). Its billboard post stands at (-101.5, -33.7); drive at it from inside the plaza.
      Object.assign(s, { x: -101.5, z: -45.7, h: 0, vx: 0, vz: 0 }); o.input.go = 1; await sleep(2500); o.input.go = 0;
      return { z: s.z, x: s.x, v: Math.hypot(s.vx, s.vz) };
    });
    must(hit.z < -34.9 && hit.v < 6, `${tag} billboard post stops the car (z=${hit.z.toFixed(1)}, speed ${hit.v.toFixed(1)})`);
  }
  await p.waitForTimeout(2700); // let the arrival toast clear
  // Entering a plaza for the first time counts it and shows a short toast.
  await p.evaluate(() => { const s = window.__outside.state; s.x = -88.5; s.z = 59; s.vx = s.vz = 0; });
  await p.locator('[data-testid="outside-toast"]').waitFor({ timeout: 3000 });
  must(/Next:/.test(await p.locator('[data-testid="outside-toast"]').textContent()), `${tag} next-job toast: ${await p.locator('[data-testid="outside-toast"]').textContent()}`);
  must((await p.locator('[data-testid="outside-job"]').getAttribute('data-found')) === '3', `${tag} counter ticks to 3/5 (2 earlier plus this one)`);
  await p.evaluate(() => { const s = window.__outside.state; s.x = -59; s.z = 10; s.vx = s.vz = 0; }); await p.waitForTimeout(300);
  must(!(await p.locator('[data-testid="outside-prompt"]').count()), `${tag} prompt clears when leaving the plaza`);
  await p.evaluate(() => { const s = window.__outside.state; s.x = -88.5; s.z = 59; s.vx = s.vz = 0; }); await p.waitForTimeout(300);
  must((await p.locator('[data-testid="outside-job"]').getAttribute('data-found')) === '3', `${tag} re-entering does not count twice`);
  // Off route: the route is rebuilt from the car's new position.
  await p.evaluate(() => { window.__outside.setWaypoint(0, 0, 1); });
  const r0 = await info();
  await p.evaluate(() => { const s = window.__outside.state; s.x = 118; s.z = 29.5; s.h = 0; s.vx = s.vz = 0; });
  await p.waitForTimeout(800);
  const r1 = await info(); must(Math.hypot(r1.pts[0].x - 118, r1.pts[0].z - 29.5) < 8 && Math.hypot(r0.pts[0].x - r1.pts[0].x, r0.pts[0].z - r1.pts[0].z) > 20, `${tag} route recomputes when the car leaves it`);
  await p.evaluate(() => window.__outside.clearWaypoint()); await p.waitForTimeout(300);
  const nd2 = await p.evaluate(() => window.__outside.navDebug()); must(nd2.chevrons === 0 && !nd2.pin && !(await p.locator('[data-testid="outside-turn"]').count()), `${tag} chevrons, pin and turn prompt gone after clear`);
}
// Skid marks and smoke: laid while sliding, capped per tier, none on Low; draw calls stay within +10 % while they are on screen.
async function fxChecks(p, tag, quality) {
  const r = await p.evaluate(async () => {
    const o = window.__outside, s = o.state, sl = (m) => new Promise((q) => setTimeout(q, m)), i = o.input;
    if (o.ride().onFoot) o.ownCar(); o.hideTraffic(true); await sl(300);
    Object.assign(s, { x: -100, z: 29.5, h: Math.PI / 2, vx: 12, vz: 0 }); i.go = 1; await sl(1000); i.hb = 1; i.left = 1; await sl(1300);
    const out = { fx: o.fxInfo(), calls: o.stats().calls, tris: o.stats().tris }; i.go = 0; i.hb = 0; i.left = 0; o.hideTraffic(false); return out;
  });
  const [mc, pc] = FX_CAP[quality], B0 = BEFORE[quality];
  must(r.fx.marks === mc && r.fx.puffs === pc, `${tag} caps: ${r.fx.marks} marks and ${r.fx.puffs} smoke puffs (expected ${mc}/${pc})`);
  if (quality === 'low') must(r.fx.marksLaid === 0 && r.fx.puffsLive === 0, `${tag} Low lays no marks and no smoke`);
  else must(r.fx.marksLaid > 4 && r.fx.marksLaid <= mc && r.fx.puffsLive > 3 && r.fx.puffsLive <= pc, `${tag} handbrake slide lays ${r.fx.marksLaid} marks (cap ${mc}) and ${r.fx.puffsLive} smoke puffs (cap ${pc})`);
  must(r.calls <= Math.floor(B0.calls * 1.1), `${tag} draw calls while sliding with marks and smoke: ${r.calls} (before ${B0.calls}, limit ${Math.floor(B0.calls * 1.1)})`);
}
// Walls: steering and throttle held into a building side must slide along it, a lamp pole must not hold the car, and reverse must free it within 1 s.
async function wallChecks(p, tag) {
  const r = await p.evaluate(async () => {
    const o = window.__outside, s = o.state, sl = (m) => new Promise((q) => setTimeout(q, m)), out = {}, i = o.input;
    if (o.ride().onFoot) o.ownCar(); o.hideTraffic(true); await sl(300);
    // 1. The block north of the z=29.5 road, between two lamps: shallow angle, throttle and steer both held into the wall.
    Object.assign(s, { x: -86, z: 27, h: Math.PI / 2 + 0.2, vx: 8, vz: 0 }); i.go = 1; i.left = 1; await sl(1000);
    out.slide = { vx: s.vx, dx: s.x + 86, z: s.z }; i.go = 0; i.left = 0; await sl(300);
    // 2. Hugging the same wall into a lamp pole with the throttle held.
    let L = null; for (let n = 0; n < 400 && !L; n++) { const q = o.lampAt(n); if (!q) break; if (Math.abs(q.z - 24.75) < 1.3 && q.x > -128 && q.x < -66) L = q; } out.poleAt = L ? L.x : -999;
    Object.assign(s, { x: (L ? L.x : -84) - 11, z: 24.75, h: Math.PI / 2, vx: 6, vz: 0 }); i.go = 1; await sl(3000); out.pole = { x: s.x, z: s.z }; i.go = 0; await sl(300);
    // 3. Head on into the wall, throttle and steer held until it stops, then S (steer still held).
    Object.assign(s, { x: -96.3, z: 28, h: Math.PI, vx: 0, vz: -10 }); i.go = 1; await sl(1500);
    out.pin = { z: s.z, v: Math.hypot(s.vx, s.vz) }; i.go = 0; i.left = 1; i.brake = 1; const z0 = s.z; await sl(1000);
    out.rev = { away: s.z - z0, vz: s.vz }; i.brake = 0; i.left = 0; o.hideTraffic(false);
    return out;
  });
  must(r.slide.vx > 2 && r.slide.dx > 4, `${tag} steering and throttle held into a wall at a shallow angle keep sliding along it (${r.slide.vx.toFixed(1)} m/s, ${r.slide.dx.toFixed(1)} m along)`);
  must(r.poleAt > -999 && r.pole.x > r.poleAt + 1, `${tag} a lamp pole on the wall line does not hold the car (x=${r.pole.x.toFixed(1)}, pole at ${r.poleAt.toFixed(1)})`);
  must(r.pin.v < 1 && r.rev.away > 1.5 && r.rev.vz > 1, `${tag} reverse frees a car pinned head-on within 1 s (stopped at ${r.pin.v.toFixed(2)} m/s, ${r.rev.away.toFixed(1)} m away, ${r.rev.vz.toFixed(1)} m/s)`);
}
// Checkpoint race and Jump. Cars are placed through __outside.state (the race and jump logic run for real).
async function raceChecks(p, tag, shot) {
  const ev = (f, a) => p.evaluate(f, a);
  const put = (x, z, h = Math.PI / 2) => ev(([x, z, h]) => { const s = window.__outside.state; Object.assign(s, { x, z, h, vx: 0, vz: 0, y: 0 }); }, [x, z, h]);
  const hud = () => p.locator('[data-testid="outside-race"]').count();
  const cpText = async () => (await p.locator('[data-testid="outside-race-cp"]').textContent());
  await ev(() => { const o = window.__outside; o.clearWaypoint(); o.hideTraffic(true); if (o.ride().onFoot) o.ownCar(); try { localStorage.removeItem('v3:outside-race-best'); } catch {} });
  await p.waitForTimeout(400);
  // The loop: on roads, no U-turns, a checkpoint in or beside each district.
  const L = RACE.loop;
  must(L.every((q) => snap(q.x, q.z).d < 0.01), `${tag} race loop stays on the road network (${L.length} points, ${Math.round(RACE.length)} m)`);
  let rev = 0; for (let i = 1; i < L.length - 1; i++) { const ax = L[i].x - L[i - 1].x, az = L[i].z - L[i - 1].z, bx = L[i + 1].x - L[i].x, bz = L[i + 1].z - L[i].z; if ((ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz)) < -0.5) rev++; }
  must(rev === 0, `${tag} race loop has no U-turns`);
  const lonely = DISTRICTS.filter((D) => !RACE.cps.some((c) => Math.hypot(c.x - D.cx, c.z - D.cz) < 45)).map((D) => D.k);
  must(lonely.length === 0 && RACE.cps.length >= 6, `${tag} the race has a checkpoint beside each of the 5 districts (${RACE.cps.length} checkpoints${lonely.length ? ', missing ' + lonely : ''})`);
  must(L[L.length - 1].x === RACE.start.x && L[L.length - 1].z === RACE.start.z, `${tag} the race returns to the start`);
  // Start prompt.
  await put(-70, 88.5); await p.waitForTimeout(400);
  must(!(await p.locator('[data-testid="outside-race-prompt"]').count()), `${tag} no race prompt away from the start`);
  await put(RACE.start.x - 3, RACE.start.z); await p.waitForTimeout(500);
  const pr = p.locator('[data-testid="outside-race-prompt"]');
  must(await pr.isVisible() && /^Press R to start the race$/.test((await pr.textContent()).trim()), `${tag} race start prompt "${(await pr.textContent().catch(() => '')).trim()}"`);
  must(!(await ev(() => window.__outside.raceInfo().active)), `${tag} standing at the start does not start the race`);
  await shot('10-race-prompt');
  const calls0 = await ev(() => window.__outside.stats().calls);
  await p.keyboard.press('r'); await p.waitForTimeout(300);
  must(await hud() === 1 && (await cpText()) === `0/${RACE.cps.length}`, `${tag} R starts the race, HUD shows ${await cpText().catch(() => '?')}`);
  must(!(await p.locator('[data-testid="outside-race-prompt"]').count()), `${tag} start prompt hides while racing`);
  const ri = await ev(() => { const o = window.__outside, r = o.routeInfo(); return { wp: r.wp, pts: r.pts.length, gate: o.raceInfo().gate }; });
  must(ri.wp && ri.wp.race && ri.pts >= 2 && ri.gate.count === 2, `${tag} race routes to the next checkpoint with two gates drawn (route ${ri.pts} points, gates ${ri.gate.count})`);
  await ev(() => { window.__outside.setWaypoint(0, 0, 1); });
  must(await ev(() => window.__outside.routeInfo().wp.race === true), `${tag} the race keeps its route when a waypoint is requested`);
  // The next checkpoint ahead on the road.
  await put(14, 88.5); await p.waitForTimeout(900); await shot('11-checkpoint-ahead');
  const tx = await p.locator('[data-testid="outside-race-time"]').textContent();
  await p.waitForTimeout(700);
  const tx2 = await p.locator('[data-testid="outside-race-time"]').textContent();
  must(/^\d:\d\d\.\d\d$/.test(tx2) && tx2 !== tx, `${tag} race time runs in m:ss.cc (${tx} then ${tx2})`);
  must(/^(none|\d:\d\d\.\d\d)$/.test(await p.locator('[data-testid="outside-race-best"]').textContent()), `${tag} HUD shows the best time`);
  const sc = await ev(() => window.__outside.audio.debug().checks);
  // Pass the checkpoints in order. A wrong one does nothing.
  await put(RACE.cps[3].x, RACE.cps[3].z); await p.waitForTimeout(250);
  must((await cpText()) === `0/${RACE.cps.length}`, `${tag} passing a later checkpoint first does not count`);
  for (let i = 0; i < RACE.cps.length - 1; i++) {
    await put(RACE.cps[i].x, RACE.cps[i].z); await p.waitForTimeout(260);
    must((await cpText()) === `${i + 1}/${RACE.cps.length}`, `${tag} checkpoint ${i + 1} advances the counter (${await cpText()})`);
    if (i === 2) { await put(RACE.cps[2].x - 12, RACE.cps[2].z + 0.01); await ev(() => { const s = window.__outside.state; s.vx = -10; }); await p.waitForTimeout(700); await shot('12-race-hud'); }
  }
  const sc2 = await ev(() => window.__outside.audio.debug().checks);
  must(sc2 - sc >= 5, `${tag} each checkpoint plays a sound (${sc2 - sc} pings)`);
  const fin0 = await ev(() => window.__outside.audio.debug().finishes);
  const mu = await ev(() => { const o = window.__outside; o.audio.setMuted(true); return o.audio.debug().checks; });
  const lastC = RACE.cps[RACE.cps.length - 1];
  await put(lastC.x, lastC.z); await p.waitForTimeout(500);
  const sc3 = await ev(() => { const o = window.__outside, c = o.audio.debug(); o.audio.setMuted(false); return c; });
  must(sc3.checks === mu && sc3.finishes === fin0, `${tag} muted race plays no ping (${mu} -> ${sc3.checks}, finish sounds ${sc3.finishes - fin0})`);
  // Finish.
  await p.locator('[data-testid="outside-race-done"]').waitFor({ timeout: 3000 });
  must(await hud() === 0, `${tag} the race HUD clears at the finish`);
  const stored = await ev(() => parseFloat(localStorage.getItem('v3:outside-race-best')));
  const shownT = await p.locator('[data-testid="outside-race-done-time"]').textContent(), shownB = await p.locator('[data-testid="outside-race-done-best"]').textContent();
  must(stored > 0 && /^\d:\d\d\.\d\d$/.test(shownT) && shownT === shownB, `${tag} finishing stores the best time (${stored.toFixed(2)} s, card shows ${shownT} and best ${shownB})`);
  must(await ev(() => { const w = window.__outside.routeInfo().wp, n = +document.querySelector('[data-testid="outside-job"]').dataset.job; return !!w && !w.race && w.d === n - 2; }), `${tag} the job route is back at the finish`);
  await shot('13-race-finish');
  await p.keyboard.press('Escape'); await p.waitForTimeout(250);
  must(!(await p.locator('[data-testid="outside-race-done"]').count()) && await p.locator('[data-testid="outside"]').count() === 1, `${tag} Escape closes the finish card and stays outside`);
  // A slower run keeps the old best; a faster one replaces it.
  await ev(() => { localStorage.setItem('v3:outside-race-best', '0.5'); });
  await put(RACE.start.x - 2, RACE.start.z); await p.waitForTimeout(400); await p.keyboard.press('r'); await p.waitForTimeout(200);
  for (const c of RACE.cps) { await put(c.x, c.z); await p.waitForTimeout(220); }
  await p.locator('[data-testid="outside-race-done"]').waitFor({ timeout: 3000 });
  must((await ev(() => parseFloat(localStorage.getItem('v3:outside-race-best')))) === 0.5, `${tag} a slower run keeps the stored best`);
  await p.locator('[data-testid="outside-race-done-close"]').click(); await p.waitForTimeout(200);
  // Quit with Esc and with the button; getting out of the car cancels too.
  const start = async () => { await put(RACE.start.x - 2, RACE.start.z); await p.waitForTimeout(450); await p.keyboard.press('r'); await p.waitForTimeout(250); };
  await start(); must(await hud() === 1, `${tag} race running again`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(250);
  must(await hud() === 0 && await ev(() => { const w = window.__outside.routeInfo().wp, n = +document.querySelector('[data-testid="outside-job"]').dataset.job; return !!w && !w.race && w.d === n - 2; }) && await p.locator('[data-testid="outside"]').count() === 1, `${tag} Esc quits the race, clears the HUD, brings the job route back, and stays outside`);
  await start(); await p.locator('[data-testid="outside-race-quit"]').click(); await p.waitForTimeout(250);
  must(await hud() === 0 && !(await ev(() => window.__outside.raceInfo().active)), `${tag} the Quit race button clears the HUD`);
  await start(); await ev(() => window.__outside.carAction()); await p.waitForTimeout(500);
  must(await hud() === 0 && await ev(() => window.__outside.ride().onFoot), `${tag} getting out of the car cancels the race`);
  await ev(() => { window.__outside.ownCar(); }); await p.waitForTimeout(300);
  must(!(await ev(() => window.__outside.raceInfo().active)), `${tag} no race left running`);
  // Race cost: draw calls stay within the per-tier cap while the gates are on screen.
  await start(); await put(2, 88.5); await p.waitForTimeout(600);
  const cr = await ev(() => window.__outside.stats().calls); console.log(`INFO ${tag} draw calls idle ${calls0}, racing ${cr}`);
  must(cr <= BASE_CALLS[tag] + CAP_ADD, `${tag} draw calls while racing ${cr} (limit ${BASE_CALLS[tag] + CAP_ADD})`);
  // Jump is off during a race.
  await p.keyboard.press('m'); await p.locator('[data-testid="outside-map"]').waitFor({ timeout: 3000 });
  must(await p.locator('[data-testid="map-jump-0"]').isDisabled() && await p.locator('[data-testid="map-jump-home"]').isDisabled(), `${tag} Jump buttons are disabled while racing`);
  must((await ev(() => window.__outside.jumpTo(0))) === false, `${tag} jumpTo refuses during a race`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200); await p.keyboard.press('Escape'); await p.waitForTimeout(250);
  must(await hud() === 0, `${tag} race ended before the jump checks`);
  // Jump: each district and Home, by button, in the car.
  const faced = (k) => ev(([k, tx, tz, cx, cz]) => { const s = window.__outside.state; return { d: Math.hypot(s.x - tx, s.z - tz), dot: Math.sin(s.h) * (cx - s.x) + Math.cos(s.h) * (cz - s.z) }; }, [k, DESTS[k].tx, DESTS[k].tz, DESTS[k].cx, DESTS[k].cz]);
  await put(-70, 29.5); await p.waitForTimeout(400);
  await p.keyboard.press('m'); await p.locator('[data-testid="outside-map"]').waitFor({ timeout: 3000 });
  must(await p.locator('[data-testid="map-jump-0"]').isEnabled(), `${tag} Jump buttons are enabled outside a race`);
  await p.waitForTimeout(300); await shot('14-map-jump');
  await p.keyboard.press('Escape'); await p.waitForTimeout(250);
  const targets = [...DISTRICTS.map((D) => [String(D.k), D.k]), ['home', DESTS.findIndex((d) => d.id === 'home')]];
  for (const [id, k] of targets) {
    await p.keyboard.press('m'); await p.locator('[data-testid="outside-map"]').waitFor({ timeout: 3000 });
    await p.locator(`[data-testid="map-jump-${id}"]`).click(); await p.waitForTimeout(100);
    const fading = await p.locator('.outside-fade.on').count();
    await p.waitForTimeout(450);
    const f = await faced(k);
    must(!(await p.locator('[data-testid="outside-map"]').count()) && f.d < 2 && f.dot > (id === 'home' ? 2 : 10), `${tag} Jump to ${id === 'home' ? 'Home' : 'district ' + (+id + 1)} moves the car to the road in front of it, facing it, and closes the map (${f.d.toFixed(1)} m off, fade ${fading ? 'seen' : 'not seen'})`);
  }
  // On foot.
  await ev(() => window.__outside.carAction()); await p.waitForTimeout(500);
  await p.keyboard.press('m'); await p.locator('[data-testid="outside-map"]').waitFor({ timeout: 3000 });
  await p.locator('[data-testid="map-jump-2"]').click(); await p.waitForTimeout(550);
  const wk = await ev(() => ({ x: window.__outside.walker.x, z: window.__outside.walker.z, foot: window.__outside.ride().onFoot }));
  must(wk.foot && Math.hypot(wk.x - DESTS[2].tx, wk.z - DESTS[2].tz) < 6, `${tag} Jump works on foot (${wk.x.toFixed(1)}, ${wk.z.toFixed(1)})`);
  await ev(() => { window.__outside.ownCar(); }); await p.waitForTimeout(300);
}
// Touch: the Race button appears at the start and starts and quits the race without overlapping the other HUD.
async function raceTouch(p, tag, shot) {
  await p.evaluate(() => { const o = window.__outside; o.clearWaypoint(); o.hideTraffic(true); if (o.ride().onFoot) o.ownCar(); const s = o.state; Object.assign(s, { x: -31, z: 88.5, h: Math.PI / 2, vx: 0, vz: 0, y: 0 }); });
  await p.waitForTimeout(600);
  const btn = p.locator('[data-testid="outside-race-start"]');
  must(await btn.isVisible() && /^Race$/.test((await btn.textContent()).trim()), `${tag} a Race button shows at the start line`);
  await btn.tap(); await p.waitForTimeout(400);
  must(await p.locator('[data-testid="outside-race"]').isVisible(), `${tag} tapping Race starts the race`);
  const q2 = { race: '[data-testid="outside-race"]', back: '[data-testid="outside-back"]', mute: '[data-testid="outside-mute"]', found: '[data-testid="outside-job"]', mini: '[data-testid="outside-minimap"]', route: '[data-testid="outside-route"]', turn: '[data-testid="outside-turn"]', speed: '[data-testid="outside-speed"]', help: '[data-testid="outside-help"]', gear: '.gfx-gear' }, bb = {};
  for (const [k, q] of Object.entries(q2)) { const l = p.locator(q).first(); if (await l.count() && await l.isVisible()) bb[k] = await l.boundingBox(); }
  const nm = Object.keys(bb), bad = []; for (let i = 0; i < nm.length; i++) for (let j = i + 1; j < nm.length; j++) { const a = bb[nm[i]], c = bb[nm[j]]; if (a.x < c.x + c.width && a.x + a.width > c.x && a.y < c.y + c.height && a.y + a.height > c.y) bad.push(`${nm[i]}/${nm[j]}`); }
  must(bb.race && !bad.length, `${tag} race HUD overlaps nothing (${nm.join(',')}) ${bad.join(' ')}`);
  await shot('15-phone-race');
  must(await p.locator('[data-testid="outside-help"]').isVisible(), `${tag} the Controls button stays during a race on touch`);
  const secs = async () => { const [m, s] = (await p.locator('[data-testid="outside-race-time"]').textContent()).split(':'); return 60 * m + +s; };
  await p.evaluate(() => { const o = window.__outside, c = o.raceInfo().cps[0]; Object.assign(o.state, { x: c.x, z: c.z, vx: 0, vz: 0 }); });
  await p.waitForTimeout(400);
  const passed = await p.evaluate(() => window.__outside.raceInfo().i);
  // Crashed somewhere else, facing the wrong way.
  await p.evaluate(() => { const s = window.__outside.state; Object.assign(s, { x: -100, z: 29.5, h: -Math.PI / 2, vx: 0, vz: 0 }); });
  await p.waitForTimeout(1200);
  const before = await secs();
  await p.locator('[data-testid="outside-race-restart"]').tap(); await p.waitForTimeout(700);
  const re = await p.evaluate(() => { const o = window.__outside, r = o.raceInfo(), s = o.state; return { active: r.active, i: r.i, d: Math.hypot(s.x - r.start.x, s.z - r.start.z), sp: Math.hypot(s.vx, s.vz) }; });
  must(passed === 1 && re.active && re.i === 0 && re.d < 7 && re.sp < 0.5 && await secs() < before, `${tag} Restart race goes back to the start line, checkpoints and clock reset (passed ${passed}, then ${re.i}, ${re.d.toFixed(1)} m off, ${before} s before)`);
  await p.locator('[data-testid="outside-race-quit"]').tap(); await p.waitForTimeout(300);
  must(!(await p.locator('[data-testid="outside-race"]').count()), `${tag} Quit race clears the HUD on touch`);
}
async function phoneMap(p, shot) {
  await p.locator('[data-testid="outside-minimap"]').tap(); await p.locator('[data-testid="outside-map"]').waitFor({ timeout: 3000 });
  must(true, '390 tapping the minimap opens the map');
  await p.locator('[data-testid="map-dest-1"]').tap(); await p.waitForTimeout(300);
  must(!!(await p.evaluate(() => window.__outside.routeInfo().wp)), '390 tapping a destination sets a route');
  await p.locator('[data-testid="outside-map-close"]').tap(); await p.waitForTimeout(500);
  must(!(await p.locator('[data-testid="outside-map"]').count()), '390 map closes');
  { await p.waitForTimeout(600); await shot('9-phone-routed');
    const q2 = { route: '[data-testid="outside-route"]', turn: '[data-testid="outside-turn"]', speed: '[data-testid="outside-speed"]', mini: '[data-testid="outside-minimap"]', back: '[data-testid="outside-back"]', mute: '[data-testid="outside-mute"]', found: '[data-testid="outside-job"]', gear: '.gfx-gear', carbtn: '.outside-carbtn', padL: '.outside-pad-l', padR: '.outside-pad-r' }, bb = {};
    for (const [k, q] of Object.entries(q2)) { const l = p.locator(q).first(); if (await l.count() && await l.isVisible()) bb[k] = await l.boundingBox(); }
    const nm = Object.keys(bb), bad2 = []; for (let i = 0; i < nm.length; i++) for (let j = i + 1; j < nm.length; j++) { const a = bb[nm[i]], c = bb[nm[j]]; if (a.x < c.x + c.width && a.x + a.width > c.x && a.y < c.y + c.height && a.y + a.height > c.y) bad2.push(nm[i] + '/' + nm[j]); }
    must(bb.route && bb.turn && bb.speed && !bad2.length, '390 no HUD overlaps while routed (' + nm.join(',') + ') ' + bad2.join(' '));
    const cb = await chevBad(p); must(cb.bad === 0, `390 no chevron behind the car or under the camera on the phone route (${cb.n} drawn)`); }
  await p.evaluate(() => { const o = window.__outside, s = o.state; o.setWaypoint(0, 0, 1); s.x = -92; s.z = -28.3; s.h = -Math.PI / 2; s.vx = s.vz = 0; });
  await p.locator('[data-testid="outside-open"]').waitFor({ timeout: 4000 }); await p.waitForTimeout(800); await shot('10-phone-route');
  const sel = { back: '[data-testid="outside-back"]', mute: '[data-testid="outside-mute"]', gear: '.gfx-gear', minimap: '[data-testid="outside-minimap"]', route: '[data-testid="outside-route"]', speed: '[data-testid="outside-speed"]', found: '[data-testid="outside-job"]', card: '[data-testid="outside-open"]', carbtn: '.outside-carbtn', padL: '.outside-pad-l', padR: '.outside-pad-r', ask: '#ask-pill-root, #ask-wrap' };
  const bx = {}; for (const [k, q] of Object.entries(sel)) { const l = p.locator(q).first(); if (await l.count() && await l.isVisible()) { const bb = await l.boundingBox({ timeout: 500 }).catch(() => null); if (bb) bx[k] = bb; } }
  const names = Object.keys(bx), hit = (a, c) => a.x < c.x + c.width && a.x + a.width > c.x && a.y < c.y + c.height && a.y + a.height > c.y, bad = [];
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) if (hit(bx[names[i]], bx[names[j]])) bad.push(names[i] + '/' + names[j]);
  must(['card', 'speed', 'found', 'minimap', 'padL', 'mute', 'gear'].every((k) => bx[k]), '390 HUD pieces visible: ' + names.join(','));
  must(!bad.length, '390 no HUD overlaps (' + names.length + ' boxes) ' + bad.join(' '));
  must(!bx.ask, '390 Ask pill hidden while outside on touch');
  { await p.evaluate(() => window.__outside.carjackToast()); await p.waitForTimeout(350); const tk = p.locator('[data-testid="outside-taken"]'), tb = await tk.boundingBox(); const ov = Object.entries(bx).filter(([, c]) => tb && tb.x < c.x + c.width && tb.x + tb.width > c.x && tb.y < c.y + c.height && tb.y + tb.height > c.y).map(([k]) => k);
    must(tb && !ov.length && tb.x >= 0 && tb.x + tb.width <= 390, `390 the Car taken toast overlaps nothing (${ov.join(',')})`); }
  await p.locator('[data-testid="outside-open"]').tap(); await p.locator('[data-testid="outside-panel"]').waitFor({ timeout: 3000 }); await p.waitForTimeout(400); await shot('11-phone-panel');
  must(/Full page/.test(await p.locator('[data-testid="outside-panel"]').textContent()), '390 tapping Open shows the project panel');
  await p.locator('[data-testid="outside-panel-close"]').tap(); await p.waitForTimeout(300);
  must(!(await p.locator('[data-testid="outside-panel"]').count()), '390 Close closes the panel');
  // The 108 px corner map names the street the car is on, one label, clear of the N marker and the arrow.
  for (const [x, z, want] of [[XS[2], (ZS[2] + ZS[3]) / 2, STREETS_X[2]], [(XS[2] + XS[3]) / 2, ZS[2], STREETS_Z[2]], [XS[4], (ZS[0] + ZS[1]) / 2, STREETS_X[4]]]) {
    await p.evaluate(([x, z]) => { const s = window.__outside.state; Object.assign(s, { x, z, h: 0.6 * x % 6, vx: 0, vz: 0 }); }, [x, z]); await p.waitForTimeout(500);
    const m = await p.evaluate(() => { const c = document.querySelector('[data-testid="outside-minimap"] canvas'); return { w: c.clientWidth, street: c.dataset.street, box: JSON.parse(c.dataset.streetBox || 'null'), north: JSON.parse(c.dataset.north || 'null') }; });
    const hit = (b, cx, cy, r) => Math.abs(b[0] - cx) < b[2] + r && Math.abs(b[1] - cy) < b[3] + r, ok = m.box && m.north && !hit(m.box, m.north[0], m.north[1], 0.04) && !hit(m.box, 0.5, 0.5, 0.04) && m.box[0] - m.box[2] > 0.08 && m.box[0] + m.box[2] < 0.92;
    must(m.w < 140 && m.street === want && ok, `390 the phone corner map names the street (${m.street}, expected ${want}), clear of the N marker and the arrow`);
    if (want === STREETS_X[2]) await p.locator('[data-testid="outside-minimap"]').screenshot({ path: `${OUT}/d-corner-map-${want.replace(/ /g, '-')}.png` });
  }
  await p.screenshot({ path: `${OUT}/d-corner-map-phone.png` });
  await p.evaluate(() => window.__outside.clearWaypoint());
}


// Chevrons that are behind the car or right next to the camera must not be drawn (slack of 1 m on both limits, since the car moves between frames).
const chevBad = (p) => p.evaluate(() => { const o = window.__outside, nd = o.navDebug(), s = o.state, fx = Math.sin(s.h), fz = Math.cos(s.h); return { n: nd.pts.length, bad: nd.pts.filter((q) => (q.x - s.x) * fx + (q.z - s.z) * fz < 4 || Math.hypot(q.x - nd.cam.x, q.z - nd.cam.z) < 7).length }; });
const STOP = { resume: [-97.5, 29.5], post: [82, -28.3], ask: [-36, 29.5], garage: [82, 29.5], home: [4, 92.3] }; // round B: the new layout moved the places
const VERB = { resume: /résumé/i, post: /post office/i, ask: /ask about dhruv/i, garage: /car colour/i, home: /back to (the )?room/i };
// Landmarks and places: they exist, are on the map list, show a prompt when stopped there, and each action works.
async function placeChecks(p, tag, touch, withHome) {
  const li = await p.evaluate(() => window.__outside.landmarkInfo());
  must(li.landmarks.length === 5 && li.landmarks.every((l) => l.name && Number.isFinite(l.x)), `${tag} 5 project landmarks exist: ${li.landmarks.map((l) => l.name).join(', ')}`);
  must(li.places.length === 5 && ['resume', 'post', 'ask', 'garage', 'home'].every((id) => li.places.some((q) => q.id === id)), `${tag} 5 place buildings exist: ${li.places.map((q) => q.id).join(', ')}`);
  must(!li.landmarks.some((l) => /crisiswatch/i.test(l.name)), `${tag} no landmark shows the old CrisisWatch name`);
  if (touch) await p.locator('[data-testid="outside-minimap"]').tap(); else await p.keyboard.press('m');
  await p.locator('[data-testid="outside-map"]').waitFor({ timeout: 3000 });
  for (const id of Object.keys(STOP)) must((await p.locator(`[data-testid="map-place-${id}"]`).count()) === 1, `${tag} map list has ${id}`);
  must((await p.locator('.outside-map-side').first().textContent()).includes('Places'), `${tag} map list has a Places heading`);
  const px = await p.evaluate(() => { const c = document.querySelector('[data-testid="outside-map-canvas"]'); return c.width; });
  must(px > 0, `${tag} full map drawn with place icons (${px} px)`);
  await p.locator('[data-testid="map-place-garage"]').scrollIntoViewIfNeeded(); await (touch ? p.locator('[data-testid="map-place-garage"]').tap() : p.locator('[data-testid="map-place-garage"]').click());
  const ri = await p.evaluate(() => window.__outside.routeInfo()); must(ri.wp && ri.wp.d === 8 && ri.total > 20, `${tag} Garage button routes to the garage (${Math.round(ri.total)} m)`);
  if (touch) await p.locator('[data-testid="outside-map-close"]').tap(); else await p.keyboard.press('m');
  await p.evaluate(() => window.__outside.clearWaypoint()); await p.waitForTimeout(300);
  const foundBefore = await p.locator('[data-testid="outside-job"]').getAttribute('data-found');
  const stop = (id) => p.evaluate(([x, z]) => { const s = window.__outside.state; Object.assign(s, { x, z, h: Math.PI / 2, vx: 0, vz: 0 }); }, STOP[id]);
  const prompt = touch ? p.locator('[data-testid="outside-open"]') : p.locator('[data-testid="outside-prompt"]');
  const act = async () => { if (touch) await p.locator('[data-testid="outside-open"]').tap(); else await p.keyboard.press('e'); };
  const away = async () => { await p.evaluate(() => { const s = window.__outside.state; Object.assign(s, { x: -10, z: 29.5, vx: 0, vz: 0 }); }); await p.waitForTimeout(250); };
  for (const id of ['resume', 'post', 'ask', 'garage']) {
    await away(); await stop(id); await prompt.waitFor({ timeout: 3000 });
    const tx = await prompt.textContent(); must(VERB[id].test(tx) && !/[—:]/.test(tx), `${tag} ${id} prompt appears when stopped there: "${tx}"`);
    must((await p.locator('[data-testid="outside-job"]').getAttribute('data-found')) === foundBefore, `${tag} ${id} does not change the projects counter`);
    if (id === 'resume') await shotRef.fn?.('place-prompt');
    if (id === 'resume' || id === 'post') {
      await act(); await p.locator('[data-testid="outside-panel"]').waitFor({ timeout: 3000 });
      const a = p.locator(`[data-testid="place-link-${id}"]`), href = await a.getAttribute('href'), txt = await p.locator('[data-testid="outside-panel"]').textContent();
      if (id === 'resume') must(/\/resume\.pdf$/.test(href) && (await a.getAttribute('target')) === '_blank', `${tag} résumé office links the site résumé (${href})`);
      else must(href === 'mailto:hello@dhruvkothari.com' && /hello@dhruvkothari\.com/.test(txt) && !/gmail/i.test(txt + href), `${tag} post office shows hello@dhruvkothari.com with a mailto link (${href})`);
      must(!/[—]/.test(txt) && !(await p.locator('[data-testid="outside-fullpage"]').count()), `${tag} ${id} card has no project page link and no em dash`);
      if (touch) await p.locator('[data-testid="outside-panel-close"]').tap(); else await p.keyboard.press('Escape'); await p.waitForTimeout(250);
    }
    if (id === 'ask') {
      await act(); await p.waitForFunction(() => document.getElementById('ask-card')?.classList.contains('open'), null, { timeout: 4000 });
      must(true, `${tag} Ask kiosk opens the Ask about Dhruv chat`);
      await p.waitForTimeout(700); const xa = await p.evaluate(() => window.__outside.state.x); await p.waitForTimeout(500);
      must(Math.abs((await p.evaluate(() => window.__outside.state.x)) - xa) < 0.2 && (await p.locator('[data-testid="outside"]').count()) === 1, `${tag} the car waits while Ask is open and the scene stays`);
      if (touch) await p.locator('#ask-card .x').tap(); else await p.keyboard.press('Escape');
      await p.waitForFunction(() => !document.getElementById('ask-card')?.classList.contains('open'), null, { timeout: 4000 }); await p.waitForTimeout(500);
      must((await p.locator('[data-testid="outside"]').count()) === 1, `${tag} closing Ask stays outside`);
      await p.waitForTimeout(1200);
    }
    if (id === 'garage') {
      const c0 = await p.evaluate(() => window.__outside.carColor()), seen = [c0];
      for (let n = 0; n < 5; n++) { await act(); await p.waitForTimeout(150); seen.push(await p.evaluate(() => window.__outside.carColor())); }
      must(seen[1] !== c0 && new Set(seen.slice(0, 5)).size === 5 && seen[5] === c0, `${tag} garage cycles 5 car colours and wraps (${seen.join(' ')})`);
      must((await p.evaluate(() => sessionStorage.getItem('v3:outside-car'))) === '0', `${tag} car colour is remembered for the visit`);
      await act(); await p.waitForTimeout(150); if (shotRef.fn) await shotRef.fn('place-garage-colour');
    }
  }
  if (withHome) {
    await away(); await stop('home'); await prompt.waitFor({ timeout: 3000 });
    must(VERB.home.test(await prompt.textContent()), `${tag} home prompt appears when stopped there`);
    await act(); await p.waitForFunction(() => !document.querySelector('[data-testid="outside"]'), null, { timeout: 5000 });
    must(true, `${tag} Home goes back inside`);
  }
  return withHome;
}
const shotRef = { fn: null };

async function playChecks(p, tag, touch, shot) {
  const hold = (on) => touch ? p.locator('[aria-label="Go"]').dispatchEvent(on ? 'pointerdown' : 'pointerup', { pointerId: 7, pointerType: 'touch' }) : p.keyboard[on ? 'down' : 'up']('ArrowUp');
  const put = (x, z, h, v) => p.evaluate(([x, z, h, v]) => { const s = window.__outside.state; s.x = x; s.z = z; s.h = h; s.vx = Math.sin(h) * v; s.vz = Math.cos(h) * v; s.y = 0; s.vy = 0; s.air = false; }, [x, z, h, v]);
  const ps = () => p.evaluate(() => window.__outside.playStats());
  // Ramp: drive east at the first ramp. It should launch the car and show the toast.
  await p.evaluate(() => { window.__outside.setWaypoint?.(null); });
  await put(56, 29.5, Math.PI / 2, 21); await hold(true);
  let peak = 0, shotDone = false; for (let i = 0; i < 40; i++) { await p.waitForTimeout(100); peak = Math.max(peak, await p.evaluate(() => window.__outside.state.y)); if (peak > 1.2 && !shotDone) { shotDone = true; await shot('p1-midjump'); } }
  must(peak > 0.8, `${tag} ramp lifts the car (peak ${peak.toFixed(2)} m)`);
  const a = await ps(); must(a.lastAir >= 0.5 && a.bestAir >= 0.5, `${tag} ramp gives airtime ${a.lastAir.toFixed(2)} s, best ${a.bestAir.toFixed(2)} s`);
  await p.locator('[data-testid="outside-toast"]').waitFor({ timeout: 2500 }).catch(() => {});
  const tt = await p.locator('[data-testid="outside-toast"]').textContent().catch(() => '');
  must(/^Stunt \d\.\d s/.test(tt), `${tag} stunt toast shows "${tt}"`);
  must(await p.evaluate(() => !!document.querySelector('[data-testid="outside"]').dataset.best && +document.querySelector('[data-testid="outside"]').dataset.best > 0), `${tag} best airtime kept`);
  if (touch) { const bxs = {}; for (const [k, q] of Object.entries({ toast: '[data-testid="outside-toast"]', speed: '[data-testid="outside-speed"]', found: '[data-testid="outside-job"]', minimap: '[data-testid="outside-minimap"]', back: '[data-testid="outside-back"]', route: '[data-testid="outside-route"]', gear: '.gfx-gear' })) { const l = p.locator(q).first(); if (await l.count() && await l.isVisible()) { const bb = await l.boundingBox({ timeout: 500 }).catch(() => null); if (bb) bxs[k] = bb; } }
    const n = Object.keys(bxs), bad = []; for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) { const u = bxs[n[i]], v = bxs[n[j]]; if (u.x < v.x + v.width && u.x + u.width > v.x && u.y < v.y + v.height && u.y + u.height > v.y) bad.push(n[i] + '/' + n[j]); }
    must(bxs.toast && !bad.length, `${tag} no HUD overlaps with the stunt toast (${n.join(',')}) ${bad.join(' ')}`); await shot('p2-toast'); }
  await hold(false);
  // Props: drive into a cone. It should move and the car should keep going.
  const info0 = await p.evaluate(() => window.__outside.propInfo());
  must(info0.length >= 40, `${tag} props exist (${info0.length})`);
  const lamps = await p.evaluate(() => { const o = []; for (let i = 0; i < 400; i++) { const l = window.__outside.lampAt(i); if (!l) break; o.push(l); } return o; });
  const clear = (q) => !lamps.some((l) => Math.abs(l.z - q.z) < 4 && l.x > q.x - 9 && l.x < q.x + 14);
  const pickC = (zs) => info0.find((q) => q.type === 'cone' && Math.abs(q.x) < 140 && Math.abs(q.z) < 105 && zs.some((r) => Math.abs(q.z - r) < 5.8) && [-136, -59, -13, 59, 105, 155].every((x) => Math.abs(q.x - x) > 8) && clear(q)), target = pickC([29.5, 88.5]) || pickC([-98.5]);
  const tx = target.x, tz = target.z, hh = Math.PI / 2;
  await put(tx - 7, tz, hh, 14); await hold(true); await p.waitForTimeout(900);
  const after = await p.evaluate((i) => ({ q: window.__outside.propInfo()[i], v: Math.hypot(window.__outside.state.vx, window.__outside.state.vz) }), info0.indexOf(target));
  must(after.q.knocked && Math.hypot(after.q.x - tx, after.q.z - tz) > 0.5, `${tag} hit prop moves (${Math.hypot(after.q.x - tx, after.q.z - tz).toFixed(1)} m)`);
  must(after.v > 3, `${tag} car keeps moving after a hit (${after.v.toFixed(1)} m/s)`);
  await hold(false); await shot('p3-props');
  await p.evaluate(() => window.__outside.agePropsForTest(60)); await put(tx, tz + 40, 0, 0); await p.waitForTimeout(400);
  const back = await p.evaluate((i) => ({ q: window.__outside.propInfo()[i], n: window.__outside.playStats().knocked }), info0.indexOf(target));
  must(!back.q.knocked && Math.hypot(back.q.x - tx, back.q.z - tz) < 0.3, `${tag} props reset after 30 s`);
  // Lamp: no longer a wall. The car tips it over and keeps nearly all its speed (replaces "street lamp stops the car").
  const lp = await p.evaluate(() => window.__outside.lampAt(5)); const lx = lp.x, lz = lp.z;
  await put(lx - 8, lz, Math.PI / 2, 12); await hold(true); await p.waitForTimeout(1600); await hold(false);
  const ls = await p.evaluate(() => { const s = window.__outside.state; return { x: s.x, z: s.z, v: Math.hypot(s.vx, s.vz), down: window.__outside.lampsDown() }; });
  must(ls.x > lx + 1 && ls.down >= 1, `${tag} a street lamp is knocked over, not a wall (car passed it: x ${ls.x.toFixed(1)} vs lamp ${lx.toFixed(1)}, ${ls.down} lamp(s) down)`);
}
// Feel round A: scripted drives. The physics is stepped without rendering (simSteps), so a whole road takes milliseconds.
async function feelChecks(p, tag, shot) {
  await p.evaluate(() => { const o = window.__outside; o.hideTraffic(true); o.input.go = 0; o.input.brake = 0; o.input.left = 0; o.input.right = 0; });
  // Round B: every road is driven as maximal runs of existing edges (so the removed segments and the T-junctions are respected).
  // The boulevard has four lanes, driven at all four offsets; every other road has two. The waterfront promenade is the first east-west line.
  const runs = []; { const seen = new Set(); for (const [a, b] of EDGES) { if (seen.has(NODES[a][1] === NODES[b][1] ? 'z' + NODES[a][1] : 'x' + NODES[a][0])) continue; const hor = NODES[a][1] === NODES[b][1]; const k = hor ? 'z' : 'x', c = NODES[a][hor ? 1 : 0], u = (n) => NODES[n][hor ? 0 : 1]; const line = EDGES.filter(([q, r]) => (NODES[q][1] === NODES[r][1]) === hor && NODES[q][hor ? 1 : 0] === c).map(([q, r]) => [u(q), u(r), isBlv(q, r)]).sort((m, n) => m[0] - n[0]);
    let cur = null; for (const e of line) { if (cur && Math.abs(cur[1] - e[0]) < 0.01) cur[1] = e[1]; else { if (cur) runs.push({ hor, c, a: cur[0], b: cur[1], blv: cur[2] }); cur = [e[0], e[1], e[2]]; } } if (cur) runs.push({ hor, c, a: cur[0], b: cur[1], blv: cur[2] });
    seen.add(hor ? 'z' + c : 'x' + c); } }
  const lanes = await p.evaluate(({ runs, BL }) => {
    const o = window.__outside, s = o.state, out = [];
    const drive = (name, ax, az, h, len, off) => {
      const fx = Math.sin(h), fz = Math.cos(h), rx = -fz, rz = fx; let imp = 0, ix = ''; o.hardHits(true); const k0 = o.playStats().knocked, l0 = o.lampsDown();
      Object.assign(s, { x: ax + rx * off, z: az + rz * off, h, vx: fx * 12, vz: fz * 12, steer: 0, y: 0, vy: 0, air: false });
      o.simSteps(Math.ceil(len / 12 * 30), 1 / 30, () => { const al = (s.x - ax) * fx + (s.z - az) * fz; s.h = h; s.x = ax + rx * off + fx * al; s.z = az + rz * off + fz * al; s.vx = fx * 12; s.vz = fz * 12; if (s.impact > imp) { imp = s.impact; ix = Math.round(s.x) + ',' + Math.round(s.z); } });
      out.push({ name, off, hard: o.hardHits(true), imp, ix, soft: (o.playStats().knocked - k0) + (o.lampsDown() - l0) });
    };
    for (const r of runs) { const offs = r.blv ? [-BL[1], -BL[0], BL[0], BL[1]] : [-1.8, 1.8]; for (const off of offs) { if (r.hor) drive(`z=${r.c}`, r.a + 1, r.c, Math.PI / 2, r.b - r.a - 2, off); else drive(`x=${r.c}`, r.c, r.a + 1, 0, r.b - r.a - 2, off); } }
    return out;
  }, { runs, BL: BLV_LANES });
  const bad = lanes.filter((l) => l.hard > 0 || l.imp > 0.6 || l.soft > 0);
  must(lanes.length >= 20 && bad.length === 0, `${tag} a straight cruise (12 m/s = 43 km/h) the length of every road run (waterfront and boulevard included, boulevard at all 4 lane offsets), every lane, has 0 hard collisions and knocks over no prop or lamp (${lanes.length} drives${bad.length ? ', hits: ' + bad.map((l) => l.name + '@' + l.off + ':' + l.hard + '/' + l.imp.toFixed(1) + '@' + l.ix + 's' + l.soft).join(' ') : ''})`);
  // 45 degrees into the west face of a block at 60 km/h: it should scrape along the wall and keep more than half its speed.
  const w = await p.evaluate(() => {
    const o = window.__outside, s = o.state, v0 = 60 / 3.6, h = Math.PI / 4; Object.assign(s, { x: 60, z: 3, h, vx: Math.sin(h) * v0, vz: Math.cos(h) * v0, steer: 0, y: 0, vy: 0, air: false }); o.hardHits(true); o.input.go = 1; // throttle held, so the car arrives at about 60 km/h
    let t = 0, hitT = -1, after = 0, away = 0, vPre = v0;
    o.simSteps(120, 1 / 60, () => { if (hitT < 0 && o.hardHits() > 0) hitT = t; if (hitT < 0) vPre = Math.hypot(s.vx, s.vz); if (hitT >= 0 && t - hitT > 0.2 && !after) after = Math.abs(s.vz); if (hitT >= 0) away = Math.max(away, -s.vx); t += 1 / 60; });
    return { v0: vPre, v00: v0, hitT, along: after, ratio: after / vPre, away, hits: o.hardHits(true), go: (o.input.go = 0) };
  });
  must(w.hitT > 0 && w.v0 > 15 && w.ratio > 0.5 && w.away < 0.8, `${tag} 45 degree hit on a building wall at 60 km/h keeps ${(w.ratio * 100).toFixed(0)} % of its speed along the wall 0.2 s after contact (${w.along.toFixed(1)} of ${w.v0.toFixed(1)} m/s at contact; it left the line at ${w.v00.toFixed(1)}), rebound ${w.away.toFixed(2)} m/s`);
  // Through a bin and a cone: knocked over, over 85 % of the speed kept.
  for (const type of ['bin', 'cone']) {
    const r = await p.evaluate((type) => {
      const o = window.__outside, s = o.state, ps = o.propInfo(), XSS = [-136, -59, -13, 59, 105, 155], ZSS = [29.5];
      const qi = ps.findIndex((q) => q.type === type && !q.knocked && ZSS.some((z) => Math.abs(q.hz - z - (q.hz > z ? 5.5 : -5.5)) < 0.01) && q.hx > -115 && q.hx < 140), q = ps[qi];
      if (!q) return { none: true };
      const z0 = ZSS.find((z) => Math.abs(q.hz - z - (q.hz > z ? 5.5 : -5.5)) < 0.01), sd = q.hz > z0 ? 1 : -1, v0 = 12;
      // The same approach twice: past the prop (zc 1.6 m from it, so it is hit) and as a control in the lane (no contact), so the drag is divided out.
      const go = (zc) => { Object.assign(s, { x: q.hx - 14, z: zc, h: Math.PI / 2, vx: v0, vz: 0, steer: 0, y: 0, vy: 0, air: false }); let vb = v0, va = 0, passed = false; o.hardHits(true);
        o.simSteps(150, 1 / 60, () => { if (s.x < q.hx - 2.5) vb = Math.hypot(s.vx, s.vz); if (s.x > q.hx + 3 && !passed) { passed = true; va = Math.hypot(s.vx, s.vz); } s.z = zc; }); return { vb, va, passed, hard: o.hardHits(true) }; };
      const c0 = go(z0 + sd * 1.8), r1 = go(q.hz - sd * 1.6);
      return { type, vb: r1.vb, va: r1.va, ratio: (r1.va / r1.vb) / (c0.va / c0.vb), knocked: o.propInfo()[qi].knocked ? 1 : 0, hard: r1.hard, passed: r1.passed && c0.passed };
    }, type);
    must(!r.none && r.passed && r.knocked >= 1 && r.ratio > 0.85 && r.hard === 0, `${tag} driving through a ${type} knocks it over and keeps ${r.none ? '?' : (r.ratio * 100).toFixed(0)} % of the speed a clear pass keeps (${r.none ? 'no prop found' : r.vb.toFixed(1) + ' -> ' + r.va.toFixed(1) + ' m/s, ' + r.knocked + ' knocked, ' + r.hard + ' hard hits'})`);
  }
  await p.evaluate(() => { const o = window.__outside; o.hideTraffic(false); Object.assign(o.state, { vx: 0, vz: 0 }); });
}
// Car feel: top speed, 0-50 km/h, wall scrape without bounce-back, shoving parked and traffic cars, handbrake slide, pedestrians.
async function carChecks(p, tag, shot) {
  const run = (fn, arg) => p.evaluate(fn, arg);
  await p.evaluate(() => window.__outside.hideTraffic(true));
  const acc = await run(async () => { const o = window.__outside, s = o.state, sl = (m) => new Promise((r) => setTimeout(r, m)); Object.assign(s, { x: -118, z: 29.5, h: Math.PI / 2, vx: 0, vz: 0, steer: 0, y: 0, vy: 0, air: false }); o.input.go = 1; const t0 = performance.now(); let top = 0, t50 = null;
    while (performance.now() - t0 < 9000) { await sl(25); const v = Math.hypot(s.vx, s.vz), t = (performance.now() - t0) / 1000; top = Math.max(top, v); if (t50 == null && v >= 13.9) t50 = t; } o.input.go = 0; return { top, t50 }; });
  must(acc.top >= 15 && acc.top <= 19, `${tag} car top speed ${acc.top.toFixed(1)} m/s (${(acc.top * 3.6).toFixed(0)} km/h), want 15-19`);
  must(acc.t50 != null && acc.t50 > 2.2 && acc.t50 < 4, `${tag} 0-50 km/h in ${acc.t50 && acc.t50.toFixed(2)} s, want about 3`);
  // Turning circle grows with speed.
  const turn = (v0) => run(async (v0) => { const o = window.__outside, s = o.state, sl = (m) => new Promise((r) => setTimeout(r, m)); Object.assign(s, { x: -100, z: 29.5, h: Math.PI / 2, vx: v0, vz: 0, steer: 0 }); o.input.left = 1; o.input.go = v0 > 8 ? 1 : 0; await sl(300); const a = Math.atan2(s.vx, s.vz), t0 = performance.now(), v = Math.hypot(s.vx, s.vz); await sl(300); const b = Math.atan2(s.vx, s.vz), dt = (performance.now() - t0) / 1000; o.input.left = 0; o.input.go = 0; return { v, r: v / Math.abs((b - a) / dt) }; }, v0);
  const tl = await turn(4), th = await turn(16);
  must(tl.r < 6 && th.r > tl.r * 2.5, `${tag} turning radius ${tl.r.toFixed(1)} m at ${tl.v.toFixed(1)} m/s, ${th.r.toFixed(1)} m at ${th.v.toFixed(1)} m/s`);
  // Handbrake: the car slides (velocity direction leaves the heading), without it the car grips.
  const slide = (hb) => run(async (hb) => { const o = window.__outside, s = o.state, sl = (m) => new Promise((r) => setTimeout(r, m)); Object.assign(s, { x: -110, z: 29.5, h: Math.PI / 2, vx: 14, vz: 0, steer: 0 }); o.input.left = 1; o.input.hb = hb; await sl(700); const a = Math.abs(Math.atan2(Math.sin(Math.atan2(s.vx, s.vz) - s.h), Math.cos(Math.atan2(s.vx, s.vz) - s.h))); o.input.left = 0; o.input.hb = 0; return a; }, hb);
  const g0 = await slide(0), g1 = await slide(1);
  must(g1 > 0.3 && g1 > g0 * 2, `${tag} handbrake slides the car (slip angle ${g1.toFixed(2)} rad vs ${g0.toFixed(2)} gripping)`);
  // Walls: no pinball. Head-on and at an angle into the west face of the block at x=-53 (from the road x=-59), driving east at 16 m/s.
  const wall = (ang) => run(async (ang) => { const o = window.__outside, s = o.state, sl = (m) => new Promise((r) => setTimeout(r, m)); const h = Math.PI / 2 - ang;
    Object.assign(s, { x: 56, z: 3, h, vx: Math.sin(h) * 16, vz: Math.cos(h) * 16, steer: 0 }); let hitX = -1e9, away = 0, shake = 0, imp = 0; const t0 = performance.now();
    while (performance.now() - t0 < 2200) { await sl(16); if (s.x > 62.4) hitX = Math.max(hitX, s.x); if (hitX > 62.4) { away = Math.max(away, -s.vx); shake = Math.max(shake, o.shakeNow()); imp = Math.max(imp, s.impact); } }
    return { hitX, away, shake, imp, sp: Math.hypot(s.vx, s.vz), x: s.x }; }, ang);
  const w0 = await wall(0);
  must(w0.hitX > 62.4 && w0.imp > 8 && w0.away <= 1, `${tag} head-on wall hit at 16 m/s: impact ${w0.imp.toFixed(1)} m/s, rebound ${w0.away.toFixed(2)} m/s (limit 1)`);
  must(w0.shake > 0.1, `${tag} a hard hit shakes the camera (${w0.shake.toFixed(2)})`);
  await shot('car-wall');
  const w1 = await run(async () => { const o = window.__outside, s = o.state, sl = (m) => new Promise((r) => setTimeout(r, m)); const h = Math.PI / 2 - 0.5; Object.assign(s, { x: 56, z: 1.5, h, vx: Math.sin(h) * 16, vz: Math.cos(h) * 16, steer: 0 }); let away = 0, vz = 0, seen = false; const t0 = performance.now();
    while (performance.now() - t0 < 1500) { await sl(16); if (s.x > 62.4) seen = true; if (seen) { away = Math.max(away, -s.vx); const dt = performance.now() - t0; if (dt > 500 && dt < 1000) vz = Math.max(vz, Math.abs(s.vz)); } } return { away, vz, seen }; });
  must(w1.seen && w1.away <= 1 && w1.vz > 2.5, `${tag} angled wall hit scrapes along it (rebound ${w1.away.toFixed(2)} m/s, still sliding ${w1.vz.toFixed(1)} m/s of 7.7)`);
  // A parked car is shoved, not a wall; the player's car keeps some speed.
  const pk = await p.evaluate(() => window.__outside.vehicleInfo().findIndex((v) => v.role === 'parked' && Math.abs(v.x) < 80 && Math.abs(v.z) < 60));
  const pr = await run(async (i) => { const o = window.__outside, s = o.state, sl = (m) => new Promise((r) => setTimeout(r, m)); const v0 = o.vehicleInfo()[i], h = v0.h; Object.assign(s, { x: v0.x - Math.sin(h) * 12, z: v0.z - Math.cos(h) * 12, h, vx: Math.sin(h) * 14, vz: Math.cos(h) * 14, steer: 0 }); o.input.go = 1; await sl(1500); o.input.go = 0; const v1 = o.vehicleInfo()[i]; return { moved: Math.hypot(v1.x - v0.x, v1.z - v0.z), v: Math.hypot(s.vx, s.vz) }; }, pk);
  must(pr.moved > 0.5 && pr.v > 2, `${tag} hitting a parked car shoves it ${pr.moved.toFixed(1)} m and the car keeps ${pr.v.toFixed(1)} m/s`);
  await shot('car-parked');
  // A traffic car that is hit stops for a moment and is pushed.
  await p.evaluate(() => window.__outside.hideTraffic(false));
  const tr = await run(async () => { const o = window.__outside, s = o.state, sl = (m) => new Promise((r) => setTimeout(r, m)); const list = o.vehicleInfo(), i = list.findIndex((q) => q.role === 'traffic' && Math.abs(q.x) < 100 && Math.abs(q.z) < 80), v0 = list[i], h = v0.h;
    Object.assign(s, { x: v0.x - Math.sin(h) * 7, z: v0.z - Math.cos(h) * 7, h, vx: Math.sin(h) * 14, vz: Math.cos(h) * 14, steer: 0 }); o.input.go = 1; let minV = 99, hit = false; const t0 = performance.now();
    while (performance.now() - t0 < 1400) { await sl(30); const q = o.vehicleInfo()[i]; if (Math.hypot(q.x - s.x, q.z - s.z) < 4.5) hit = true; if (hit) minV = Math.min(minV, q.v); } o.input.go = 0; return { hit, minV }; });
  must(tr.hit && tr.minV < 0.5, `${tag} a traffic car that is hit stops for a moment (${tr.hit ? 'hit' : 'no contact'}, speed ${tr.minV.toFixed(1)} m/s)`);
  await p.evaluate(() => window.__outside.hideTraffic(true));
  // Pedestrians: a slow bump is a stumble, a fast hit rolls them several metres, and the car never passes through.
  for (const [v0, want] of [[3, /HitRecieve/], [13, /Roll/]]) {
    const pd = await run(async (v0) => { const o = window.__outside, s = o.state, sl = (m) => new Promise((r) => setTimeout(r, m)); const i = o.rigPedHit(); const h = Math.PI / 2; Object.assign(s, { x: -30 - (v0 > 8 ? 5 : 2.2), z: 29.5, h, vx: v0, vz: 0, steer: 0 }); o.input.go = v0 > 8 ? 1 : 0; const clips = new Set(); let minD = 99, x0 = null, far = 0; const t0 = performance.now();
      while (performance.now() - t0 < 1600) { await sl(20); const q = o.charInfo().peds[i]; if (q.state === 'hit') clips.add(q.clip); if (x0 == null && q.state === 'hit') x0 = [q.x, q.z]; if (x0) far = Math.max(far, Math.hypot(q.x - x0[0], q.z - x0[1])); minD = Math.min(minD, Math.hypot(q.x - s.x, q.z - s.z)); } o.input.go = 0; return { clips: [...clips].join(), far, minD }; }, v0);
    must(want.test(pd.clips) && pd.minD > 1.0 && (v0 < 8 || pd.far > 2.5), `${tag} car at ${v0} m/s: ped plays ${pd.clips}, flies ${pd.far.toFixed(1)} m, never closer than ${pd.minD.toFixed(1)} m to the car`);
  }
  await p.waitForTimeout(3000);
  await p.evaluate(() => { const s = window.__outside.state; s.vx = s.vz = 0; });
}

// P2: pedestrians run from fast cars and hits, traffic keeps its lane, queues, yields at junctions, stops for the player and honks once.
async function p2Checks(p, tag) {
  const run = (fn, arg) => p.evaluate(fn, arg);
  await p.evaluate(() => { const o = window.__outside; o.hideTraffic(true); o.ownCar(); });
  await p.waitForTimeout(400);
  // A person 5 m from a car doing 12 m/s runs away within 2 s, then calms down and walks again.
  const fl = await run(async () => { const o = window.__outside, s = o.state, sl = (m) => new Promise((r) => setTimeout(r, m)); const i = o.rigPedHit(true); const pin = () => Object.assign(s, { x: -35, z: 29.5, h: Math.PI / 2, vx: 12, vz: 0, steer: 0, y: 0 });
    pin(); const q0 = o.charInfo().peds[i], d0 = Math.hypot(q0.x + 35, q0.z - 29.5), clips = new Set(); let minD = 99; const t0 = performance.now();
    while (performance.now() - t0 < 2000) { pin(); await sl(20); const q = o.charInfo().peds[i]; clips.add(q.clip); minD = Math.min(minD, Math.hypot(q.x + 35, q.z - 29.5)); }
    const q1 = o.charInfo().peds[i], d1 = Math.hypot(q1.x + 35, q1.z - 29.5); s.vx = s.vz = 0; Object.assign(s, { x: -35, z: 29.5 });
    await sl(6000); const q2 = o.charInfo().peds[i]; return { d0, d1, minD, clips: [...clips].join(), state: q1.state, calm: q2.scare <= 0, clip2: q2.clip }; });
  must(fl.d1 > fl.d0 + 3 && fl.minD > 1.4 && /Run/.test(fl.clips) && fl.state === 'walk', `${tag} a person 5 m from a fast car runs away: ${fl.d0.toFixed(1)} m -> ${fl.d1.toFixed(1)} m in 2 s (clips ${fl.clips})`);
  must(fl.calm && fl.clip2 !== 'Run', `${tag} they calm down after a few seconds and walk again (clip ${fl.clip2})`);
  // A person who is hit gets up and runs, and a bystander within 12 m runs too.
  const ht = await run(async () => { const o = window.__outside, s = o.state, sl = (m) => new Promise((r) => setTimeout(r, m)); const i = o.rigPedHit(); Object.assign(s, { x: -35, z: 29.5, h: Math.PI / 2, vx: 13, vz: 0, steer: 0 }); o.input.go = 1; const seq = []; const t0 = performance.now();
    while (performance.now() - t0 < 4200) { await sl(50); const q = o.charInfo().peds[i]; const k = q.state + ':' + q.clip; if (seq[seq.length - 1] !== k) seq.push(k); } o.input.go = 0; return seq; });
  const iHit = ht.findIndex((k) => /^hit:/.test(k));
  must(iHit >= 0 && ht.slice(iHit + 1).some((k) => k === 'walk:Run'), `${tag} a hit person gets up and runs (${ht.join(' > ')})`);
  await p.evaluate(() => { const o = window.__outside; o.input.go = 0; o.state.vx = o.state.vz = 0; });
  // Traffic: 4 cars arrive at one junction together from the four sides; none overlap over 20 s.
  await p.evaluate(() => { const o = window.__outside; o.hideTraffic(false); Object.assign(o.state, { x: 118, z: -88, h: 0, vx: 0, vz: 0 }); });
  const put = await p.evaluate(() => { const o = window.__outside; return [[-87, 31.3, Math.PI / 2], [-31, 27.7, -Math.PI / 2], [-60.8, 1.5, 0], [-57.2, 57.5, Math.PI]].map(([x, z, h], i) => o.putTraffic(i, x, z, h)); });
  must(put.every(Boolean), `${tag} four traffic cars placed in the lanes of one junction (${put.join(',')})`);
  const ov = await run(async () => { const o = window.__outside, sl = (m) => new Promise((r) => setTimeout(r, m)); let minD = 99, pair = '', maxMove = 0; const t0 = performance.now(), st = o.trafficInfo().slice(0, 4), cir = (c) => [-0.95, 0.95].map((k) => [c.x + Math.sin(c.h) * k, c.z + Math.cos(c.h) * k]);
    while (performance.now() - t0 < 20000) { await sl(100); const L = o.trafficInfo(); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) for (const a of cir(L[i])) for (const c of cir(L[j])) { const d = Math.hypot(a[0] - c[0], a[1] - c[1]); if (d < minD) { minD = d; pair = i + '/' + j; } } }
    const en = o.trafficInfo().slice(0, 4); const moved = en.map((c, i) => Math.hypot(c.x - st[i].x, c.z - st[i].z)); return { minD, pair, moved, n: o.trafficInfo().length }; });
  must(ov.minD >= 2.0, `${tag} no two traffic cars overlap over 20 s (${ov.n} cars, closest body circles ${ov.minD.toFixed(1)} m apart, circles are 2.0 m wide, pair ${ov.pair})`);
  must(ov.moved.filter((m) => m > 25).length >= 3, `${tag} the four junction cars all get through (moved ${ov.moved.map((m) => m.toFixed(0)).join(',')} m)`);
  // A stationary car in the lane: the traffic car behind it stops short of it, and honks once.
  const st = await run(async () => { const o = window.__outside, s = o.state, sl = (m) => new Promise((r) => setTimeout(r, m)); o.hideTraffic(false);
    o.putTraffic(0, -100, 31.3, Math.PI / 2); Object.assign(s, { x: -84, z: 31.3, h: Math.PI / 2, vx: 0, vz: 0, steer: 0 }); const h0 = o.trafficInfo()[0].nh, a0 = o.audio.debug().horns; let minD = 99; const t0 = performance.now();
    while (performance.now() - t0 < 9000) { await sl(50); Object.assign(s, { x: -84, z: 31.3, vx: 0, vz: 0 }); const c = o.trafficInfo()[0]; minD = Math.min(minD, Math.hypot(c.x - s.x, c.z - s.z)); }
    const c = o.trafficInfo()[0]; return { minD, v: c.v, d: Math.hypot(c.x - s.x, c.z - s.z), honks: c.nh - h0, horns: o.audio.debug().horns - a0, z: c.z }; });
  must(st.minD > 3.5 && st.v < 0.3 && st.d < 9, `${tag} a traffic car stops short of a stationary car in its lane (${st.d.toFixed(1)} m, closest ${st.minD.toFixed(1)} m, lane z ${st.z.toFixed(1)})`);
  must(st.honks === 1 && st.horns >= 1, `${tag} it honks once when blocked for over 2 s (car honks ${st.honks}, horns played ${st.horns})`);
  // Muted: the horn is requested but silent.
  const mu = await run(async () => { const o = window.__outside, s = o.state, sl = (m) => new Promise((r) => setTimeout(r, m)); o.audio.setMuted(true); const h0 = o.trafficInfo()[0].nh, a0 = o.audio.debug().horns;
    o.putTraffic(0, -100, 31.3, Math.PI / 2); const t0 = performance.now(); while (performance.now() - t0 < 9000) { await sl(50); Object.assign(s, { x: -84, z: 31.3, vx: 0, vz: 0 }); }
    const r = { honks: o.trafficInfo()[0].nh - h0, horns: o.audio.debug().horns - a0 }; o.audio.setMuted(false); return r; });
  must(mu.honks === 1 && mu.horns === 0, `${tag} a muted game plays no horn (requested ${mu.honks}, played ${mu.horns})`);
  await p.evaluate(() => { const o = window.__outside; o.hideTraffic(true); Object.assign(o.state, { x: -100, z: 29.5, h: Math.PI / 2, vx: 0, vz: 0 }); });
  // Pedestrians walk round lamp posts, not through them: one is staged 2.5 m before a pole on its kerb loop and walks past it.
  const lp = await run(() => { const o = window.__outside, s = o.state; o.hideTraffic(true);
    const L = []; for (let n = 0; n < 400; n++) { const q = o.lampAt(n); if (!q) break; L.push(q); } L.sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z));
    for (const q of L.slice(0, 40)) {
      if (!o.stagePed(0, q.x, q.z, 1, false)) continue; const a = o.charInfo().peds[0]; if (Math.hypot(a.x - q.x, a.z - q.z) > 0.7) continue;
      const ux = Math.sin(a.h), uz = Math.cos(a.h); o.stagePed(0, a.x - ux * 2.5, a.z - uz * 2.5, 1, false); let minD = 99, fin = null;
      o.simSteps(300, 1 / 60, () => { const r = o.charInfo().peds[0]; fin = { x: r.x + r.ox, z: r.z + r.oz }; minD = Math.min(minD, Math.hypot(fin.x - q.x, fin.z - q.z)); });
      return { lamp: q, minD, past: (fin.x - q.x) * ux + (fin.z - q.z) * uz };
    }
    return null; });
  must(lp && lp.minD >= 0.5 && lp.past > 0.5, `${tag} a pedestrian walks round a lamp post, not through it (closest ${lp && lp.minD.toFixed(2)} m, ${lp && lp.past.toFixed(1)} m past it)`);
  if (lp) { await p.evaluate((q) => { const o = window.__outside, s = o.state; Object.assign(s, { x: q.x - 9, z: q.z, h: Math.PI / 2, vx: 0, vz: 0 }); o.stagePed(0, q.x, q.z, 1, false); }, lp.lamp); await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}/b-ped-lamp.png` }); }
}
async function noFlagChecks() {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await ctx.newPage();
  await p.addInitScript(() => { try { localStorage.setItem('v3:surface-override', 'scan'); localStorage.setItem('v3:seen-intro', '1'); localStorage.setItem('v3:outside-intro-seen', '1'); sessionStorage.setItem('v3:arrival-seen', '1'); } catch {} });
  await toRoom(p); await stepOut(p);
  const ex = await p.evaluate(() => { const o = window.__outside; return { flag: window.__OUTSIDE_TEST__, hooks: ['hideTraffic', 'rigPedHit', 'ownCar', 'actorRef', 'blocked', 'gatherPeds', 'agePropsForTest', 'honkCount', 'putTraffic', 'trafficInfo', 'carjackToast'].filter((k) => o[k] !== undefined), real: typeof o.carAction === 'function' && typeof o.stats === 'function' }; });
  must(ex.flag === undefined && ex.hooks.length === 0 && ex.real, `no test flag: the scene exposes none of the test hooks (found: ${ex.hooks.join(',') || 'none'}; real API present ${ex.real})`);
  await ctx.close();
}
// Round C: the intro fly-over and the job chain. A fresh context with no intro flag, so the first step out plays the fly-over.
const MSHOT = process.env.MSHOT || 'scripts/shots/missions-c';
async function missionChecks(touch) {
  const tag = touch ? 'jobs-390' : 'jobs-1440';
  fs.mkdirSync(MSHOT, { recursive: true });
  const ctx = await b.newContext({ viewport: touch ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch });
  const p = await ctx.newPage(), errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => { try { localStorage.setItem('v3:surface-override', 'scan'); localStorage.setItem('v3:seen-intro', '1'); sessionStorage.setItem('v3:arrival-seen', '1'); } catch {} });
  await p.addInitScript(TEST_FLAG);
  const shot = (n) => p.screenshot({ path: `${MSHOT}/${touch ? 'phone-' : ''}${n}.png` });
  const job = p.locator('[data-testid="outside-job"]'), fly = p.locator('[data-testid="outside-fly"]');
  const jtxt = async () => (await job.textContent()).replace(/\s+/g, ' ').trim();
  const found = () => job.getAttribute('data-found');
  const goto = async () => { await p.goto(touch ? `${BASE}/room/?room=phone#/` : `${BASE}/room/#/`); };
  const toOutside = async () => {
    await p.locator('.workspace-marker[data-object="outside"]').evaluate((el) => el.click());
    await p.locator('[data-testid="outside"]').waitFor({ timeout: 20000 }); await p.waitForTimeout(3200);
  };
  const step = async () => {
    if (await p.locator('[data-testid="outside-intro"]').count()) {
      if (touch) { if (await p.locator('[data-testid="outside-rotate-anyway"]').count()) await p.locator('[data-testid="outside-rotate-anyway"]').tap(); await p.locator('[data-testid="outside-intro-start"]').tap(); } else await p.keyboard.press('Enter');
    } else await p.locator('[data-testid="outside-drive"]').click();
    await p.waitForFunction(() => document.querySelector('[data-testid="outside"]')?.dataset.mode === 'drive', null, { timeout: 5000 });
  };
  const back = async () => { await p.locator('[data-testid="outside-back"]').click(); await p.waitForFunction(() => !document.querySelector('[data-testid="outside"]'), null, { timeout: 5000 }); await p.waitForTimeout(1800); };
  const at = (x, z) => p.evaluate(([x, z]) => { const s = window.__outside.state; Object.assign(s, { x, z, vx: 0, vz: 0 }); }, [x, z]);
  const wpd = () => p.evaluate(() => { const w = window.__outside.routeInfo().wp; return w ? w.d : null; });
  await toRoom(p);
  // 1. First visit: the fly-over plays.
  await toOutside(); await step();
  await fly.waitFor({ timeout: 2000 }); const t0 = Date.now();
  must(await fly.isVisible() && await p.evaluate(() => localStorage.getItem('v3:outside-intro-seen') === '1'), `${tag} the fly-over plays on the first step out and the flag is saved`);
  await p.waitForTimeout(250); await shot('intro-1-start');
  const sb = await p.locator('[data-testid="outside-fly-skip"]').boundingBox();
  must(sb && sb.width >= 44 && sb.height >= 40 && /^Skip$/.test((await p.locator('[data-testid="outside-fly-skip"]').textContent()).trim()), `${tag} a Skip button is shown (${sb && Math.round(sb.width)}x${sb && Math.round(sb.height)})`);
  const w0 = await p.evaluate(() => ({ x: window.__outside.walker.x, z: window.__outside.walker.z }));
  await p.waitForTimeout(2600); await shot('intro-2-middle');
  must(await fly.isVisible(), `${tag} still flying after ${Math.round((Date.now() - t0) / 1000)} s`);
  const cam = await p.evaluate(() => window.__outside.navDebug().cam);
  must(Math.hypot(cam.x - w0.x, cam.z - w0.z) > 30, `${tag} the camera is far from the player mid fly-over (${Math.round(Math.hypot(cam.x - w0.x, cam.z - w0.z))} m)`);
  await p.waitForTimeout(2500); await shot('intro-3-end');
  await fly.waitFor({ state: 'detached', timeout: 4000 });
  const dt = (Date.now() - t0) / 1000; must(dt > 5 && dt < 8.5, `${tag} the fly-over ends by itself after about 6 s (${dt.toFixed(1)} s)`);
  const w1 = await p.evaluate(() => ({ x: window.__outside.walker.x, z: window.__outside.walker.z }));
  must(Math.hypot(w1.x - w0.x, w1.z - w0.z) < 0.2, `${tag} the player did not move during the fly-over`);
  // 2. The first job.
  await p.waitForTimeout(1200);
  must(/Job 1 of 6/.test(await jtxt()) && /Get in the car/.test(await jtxt()) && !/[—:]/.test(await jtxt()), `${tag} the card says "${await jtxt()}"`);
  must(await p.locator('[data-testid="outside-found"]').count() === 0, `${tag} the old "Projects found" pill is gone`);
  await shot('job-1-get-in-car');
  if (touch) await p.locator('[data-testid="outside-car"]').tap(); else await p.keyboard.press('f');
  await p.waitForFunction(() => !window.__outside.ride().onFoot, null, { timeout: 8000 });
  await p.waitForTimeout(500);
  must(/Job 2 of 6 · Drive to /.test(await jtxt()), `${tag} getting in completes job 1 and starts job 2: "${await jtxt()}"`);
  must(await wpd() === 0, `${tag} the route is set to the first district`);
  must(/\d+ m/.test(await p.locator('[data-testid="outside-job-dist"]').textContent()), `${tag} the card shows a live distance: ${await p.locator('[data-testid="outside-job-dist"]').textContent()}`);
  await p.evaluate(() => window.__outside.hideTraffic(true));
  await p.evaluate(() => { const s = window.__outside.state; Object.assign(s, { x: -31, z: 29.5, h: -Math.PI / 2, vx: 0, vz: 0 }); }); await p.waitForTimeout(600);
  if (!touch) { await p.keyboard.down('ArrowUp'); await p.waitForTimeout(1200); await p.keyboard.up('ArrowUp'); }
  await p.waitForTimeout(300); await shot('job-2-mid-drive');
  // 3. Arrival at the first district finishes its job.
  const D = DISTRICTS;
  await at(D[0].tx, D[0].tz); await p.locator('[data-testid="outside-banner"]').waitFor({ timeout: 3000 });
  must(/Job done/.test(await p.locator('[data-testid="outside-banner"]').textContent()) && (await p.locator('[data-testid="outside-banner"]').textContent()).length > 12, `${tag} arrival banner: ${await p.locator('[data-testid="outside-banner"]').textContent()}`);
  await p.waitForTimeout(300);
  const dc = await p.evaluate(() => window.__outside.audio.debug().finishes);
  must(dc >= 1, `${tag} the arrival sound played (${dc})`);
  const prompt = p.locator(touch ? '[data-testid="outside-open"]' : '[data-testid="outside-prompt"]');
  must(await prompt.isVisible(), `${tag} the open-project prompt is offered right away: ${await prompt.textContent()}`);
  must(await found() === '1' && /Job 3 of 6/.test(await jtxt()) && await wpd() === 1, `${tag} job 2 is done, job 3 is next and routed (${await jtxt()})`);
  if (touch) must(!(await p.locator('[data-testid="outside-toast"]').count()), `${tag} no Next toast stacks under the route pills on a portrait phone`);
  else must(/Next:/.test(await p.locator('[data-testid="outside-toast"]').textContent()), `${tag} toast: ${await p.locator('[data-testid="outside-toast"]').textContent()}`);
  await shot('job-3-arrival');
  if (touch) { // the card, banner and prompt must not cover the minimap, the route pill or each other
    const sel = { job: '[data-testid="outside-job"]', banner: '[data-testid="outside-banner"]', prompt: '[data-testid="outside-open"]', mini: '[data-testid="outside-minimap"]', route: '[data-testid="outside-route"]', back: '[data-testid="outside-back"]', mute: '[data-testid="outside-mute"]', pad: '.outside-pad-l', padr: '.outside-pad-r' }, bb = {};
    for (const [k, q] of Object.entries(sel)) { const l = p.locator(q).first(); if (await l.count() && await l.isVisible()) bb[k] = await l.boundingBox(); }
    const nm = Object.keys(bb), bad = []; for (let i = 0; i < nm.length; i++) for (let j = i + 1; j < nm.length; j++) { const a = bb[nm[i]], c = bb[nm[j]]; if (a.x < c.x + c.width && a.x + a.width > c.x && a.y < c.y + c.height && a.y + a.height > c.y) bad.push(`${nm[i]}/${nm[j]}`); }
    must(bb.job && bb.job.height < 60 && bb.job.y + bb.job.height < bb.prompt.y, `${tag} the card is two lines at most and sits above the open button (${bb.job && Math.round(bb.job.height)} px)`);
    must(bb.job && bb.banner && !bad.length && bb.job.x + bb.job.width <= 390, `${tag} the job card fits and covers nothing (${nm.join(',')}) ${bad.join(' ')}`);
  }
  // 4. Progress survives a reload.
  must(await p.evaluate(() => JSON.parse(localStorage.getItem('v3:outside-jobs')).done.join(',') === '0'), `${tag} progress is saved`);
  await p.reload(); await toRoom(p); await toOutside(); await step();
  must(!(await fly.count()), `${tag} no fly-over after a reload`);
  await p.waitForTimeout(800);
  must(await found() === '1' && /Job 3 of 6/.test(await jtxt()), `${tag} after a reload the card continues at "${await jtxt()}"`);
  // 5. Out of order: district 3 first, then 1, then the rest.
  await p.evaluate(() => { const o = window.__outside; o.hideTraffic(true); if (o.ride().onFoot) o.ownCar(); });
  await p.waitForTimeout(400);
  await at(D[3].cx, D[3].cz); await p.waitForTimeout(500);
  must(await found() === '2' && /Job 3 of 6/.test(await jtxt()), `${tag} reaching district 3 early counts, job 3 stays open (${await jtxt()})`);
  await at(D[1].cx, D[1].cz); await p.waitForTimeout(500);
  must(await found() === '3' && /Job 4 of 6/.test(await jtxt()), `${tag} then district 1: the chain skips done jobs (${await jtxt()})`);
  await p.waitForTimeout(3300);
  await at(D[2].cx, D[2].cz); await p.waitForTimeout(500); await at(D[4].cx, D[4].cz); await p.waitForTimeout(600);
  must(await found() === '5' && /All jobs done/.test(await jtxt()) && /Race the lap\. Drive to the start arch and (press R|tap Race)/.test(await jtxt()), `${tag} all done: "${await jtxt()}"`);
  must(await p.evaluate(() => window.__outside.routeInfo().wp === null), `${tag} no route is forced after the last job`);
  await p.waitForTimeout(3300); await p.evaluate(() => window.__outside.state.vx = 0); await at(-10, 29.5); await p.waitForTimeout(400); await shot('job-all-done');
  // 6. The race is still there and still optional.
  await p.evaluate(([x, z]) => { const s = window.__outside.state; Object.assign(s, { x, z, h: Math.PI / 2, vx: 0, vz: 0, y: 0 }); }, [RACE.start.x, RACE.start.z]);
  await p.waitForTimeout(500);
  if (touch) await p.locator('[data-testid="outside-race-start"]').tap(); else await p.keyboard.press('r');
  await p.locator('[data-testid="outside-race"]').waitFor({ timeout: 3000 });
  must(!(await job.count()), `${tag} the race starts, and the job card steps aside while it runs`);
  if (touch) await p.locator('[data-testid="outside-race-quit"]').tap(); else await p.keyboard.press('Escape');
  await p.waitForTimeout(400);
  must(await job.count() === 1 && /All jobs done/.test(await jtxt()), `${tag} the card is back after the race`);
  // 7. Jump still works from the map, and Reset jobs starts over.
  await p.locator('[data-testid="outside-minimap"]').click(); await p.locator('[data-testid="outside-map"]').waitFor();
  await p.locator('[data-testid="map-jump-2"]').scrollIntoViewIfNeeded(); await p.locator('[data-testid="map-jump-2"]').click(); await p.waitForTimeout(700);
  const sj = await p.evaluate(() => window.__outside.state); must(Math.hypot(sj.x - D[2].tx, sj.z - D[2].tz) < 4, `${tag} Jump still works after the jobs`);
  await p.locator('[data-testid="outside-minimap"]').click(); await p.locator('[data-testid="outside-map"]').waitFor();
  await p.locator('[data-testid="outside-reset-jobs"]').scrollIntoViewIfNeeded(); await p.locator('[data-testid="outside-reset-jobs"]').click();
  await p.locator('[data-testid="outside-map-close"]').click(); await p.waitForTimeout(500);
  must(await found() === '0' && /Job 2 of 6/.test(await jtxt()), `${tag} Reset jobs starts the chain again (${await jtxt()})`);
  // 8. A second visit has no fly-over. With the flag cleared it plays again, and any key skips it.
  await back(); await toOutside(); await step(); await p.waitForTimeout(400);
  must(!(await fly.count()), `${tag} a second visit has no fly-over`);
  await back(); await p.evaluate(() => localStorage.removeItem('v3:outside-intro-seen')); await toOutside(); await step();
  await fly.waitFor({ timeout: 2000 }); await p.waitForTimeout(600);
  if (touch) await p.locator('[data-testid="outside-fly-skip"]').tap(); else await p.keyboard.press('ArrowUp');
  await p.waitForTimeout(400);
  must(!(await fly.count()), `${tag} ${touch ? 'tapping Skip' : 'a key'} ends the fly-over`);
  const wk = await p.evaluate(() => window.__outside.walker.sp); must(wk < 0.3, `${tag} the skipping key did not walk the player`);
  if (!touch) { await back(); await p.evaluate(() => localStorage.removeItem('v3:outside-intro-seen')); await toOutside(); await step(); await fly.waitFor({ timeout: 2000 }); await p.waitForTimeout(500); await p.locator('[data-testid="outside-fly-skip"]').click(); await p.waitForTimeout(300); must(!(await fly.count()), `${tag} the Skip button ends the fly-over`); }
  must(!errors.length, `${tag} no page errors ${errors.slice(0, 2)}`);
  await ctx.close();
}
// The character round. These run in the real page with the real keys or buttons.
const ride = (p) => p.evaluate(() => window.__outside.ride());
const cinfo = (p) => p.evaluate(() => window.__outside.charInfo());
const callsNow = async (p) => { await p.waitForTimeout(500); return p.evaluate(() => window.__outside.stats().calls); };
async function carKey(p, touch) { if (touch) await p.locator('[data-testid="outside-car"]').tap(); else await p.keyboard.press('f'); }
async function footChecks(p, tag, touch, quality, shot, charReq) {
  await p.waitForFunction(() => { const r = window.__outside.ride(); return r.ready || r.error; }, null, { timeout: 30000 });
  let r = await ride(p);
  must(r.ready && !r.error && r.onFoot, `${tag} the player starts on foot (characters ready, error ${r.error})`);
  must(charReq.length >= 3 && charReq.every((u) => /\.glb$/.test(u)), `${tag} character files load once outside starts (${charReq.length} files)`);
  const ci = await cinfo(p), names = Object.values(ci.clips).flat();
  must(names.length > 0 && !names.some((n) => /gun|sword|punch|kick|death|shoot|stab/i.test(n)) && ['Idle', 'Walk', 'Run', 'Interact', 'Wave', 'HitRecieve'].every((n) => names.includes(n)), `${tag} clip set is Idle, Walk, Run, Interact, Wave, hit only (${[...new Set(names)].join(' ')})`);
  must(ci.player.visible && ci.player.id === 'm-hoodie', `${tag} the Hoodie character is the player`);
  // Keyboard on desktop; on touch the joystick gets a pointer pushed up (fy = 1 is full forward, 0.4 a gentle push).
  const stick = async (on, fy = 1) => { const bb = await p.locator('[data-testid="outside-stick"]').boundingBox(), cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2, R = bb.width / 2 - 14;
    await p.locator('[data-testid="outside-stick"]').dispatchEvent(on ? 'pointerdown' : 'pointerup', { pointerId: 9, pointerType: 'touch', clientX: cx, clientY: cy - R * fy * 1.3 }); };
  const key = (on, fy = 1) => touch ? stick(on, fy) : p.keyboard[on ? 'down' : 'up']('ArrowUp');
  const pos = () => p.evaluate(() => { const w = window.__outside.walker; return { x: w.x, z: w.z, sp: w.sp, h: w.h }; });
  // Teleport the character and point the camera the same way (movement is camera-relative).
  const put = (x, z, h) => p.evaluate(([x, z, h]) => { const o = window.__outside; Object.assign(o.walker, { x, z, h, vx: 0, vz: 0, sp: 0 }); o.cam.yaw = h; o.cam.idle = 9; }, [x, z, h]);
  await p.evaluate(() => window.__outside.hideTraffic(true));
  await put(-100, 29.5, Math.PI / 2); await p.waitForTimeout(200);
  const f0 = await p.locator('[data-testid="outside-job"]').getAttribute('data-found'); console.log('INFO found at start', f0);
  // Walk speed 1.6 m/s and run 4.5 m/s, each within 10 %, measured over 1.5 s after a 0.6 s ramp.
  const speedOf = async (fy, shiftKey) => { if (shiftKey) await p.keyboard.down('Shift'); await key(true, fy); await p.waitForTimeout(600); const a = await pos(), t0 = Date.now(); await p.waitForTimeout(1500); const b = await pos(), clip = (await cinfo(p)).player.clip; const v = Math.hypot(b.x - a.x, b.z - a.z) / ((Date.now() - t0) / 1000); await key(false); if (shiftKey) await p.keyboard.up('Shift'); return { v, clip }; };
  const au = () => p.evaluate(() => window.__outside.audio.debug()), a0 = await au();
  const wk = await speedOf(0.45, false);
  const a1 = await au();
  must(a1.steps - a0.steps >= 2 && a1.stepVol > 0 && a1.stepVol < 0.15, `${tag} walking plays footsteps timed to the clip (${a1.steps - a0.steps} steps in ~2 s, volume ${a1.stepVol})`);
  must(Math.abs(wk.v - 1.6) < 0.16 && wk.clip === 'Walk', `${tag} walk speed ${wk.v.toFixed(2)} m/s, target 1.6 +-10 % (clip ${wk.clip})`);
  await put(-100, 29.5, Math.PI / 2);
  const rn = await speedOf(1, true);
  const a2 = await au(); must(a2.steps - a1.steps >= 3 && a2.stepVol > a1.stepVol, `${tag} running plays more and louder footsteps (${a2.steps - a1.steps} steps, volume ${a2.stepVol} vs walk ${a1.stepVol})`);
  must(Math.abs(rn.v - 4.5) < 0.45 && rn.clip === 'Run', `${tag} ${touch ? 'pushing the stick fully' : 'Shift'} runs at ${rn.v.toFixed(2)} m/s, target 4.5 +-10 % (clip ${rn.clip})`);
  await p.waitForTimeout(700); must((await cinfo(p)).player.clip === 'Idle', `${tag} stopping blends back to Idle`);
  // Feet do not slide: the clip rate times the clip's own foot speed (1.25 and 3.06 m/s) matches the ground speed.
  const ts = await p.evaluate(async () => { const o = window.__outside, a = o.actorRef(), sl = (m) => new Promise((r) => setTimeout(r, m)); const w = o.walker; Object.assign(w, { x: -100, z: 29.5, h: Math.PI / 2, vx: 0, vz: 0, sp: 0 }); o.cam.yaw = Math.PI / 2; o.input.go = 1; await sl(900); const r = { walk: a.act.Walk.timeScale * 1.25, sp: w.sp }; o.input.go = 0; return r; });
  must(Math.abs(ts.walk - ts.sp) / ts.sp < 0.1, `${tag} walk clip foot speed ${ts.walk.toFixed(2)} m/s matches ground speed ${ts.sp.toFixed(2)} m/s (<10 % slide)`);
  // Camera-relative: with the camera looking north (-z), W walks north and the character turns to face it.
  await put(-100, 29.5, Math.PI / 2); await p.evaluate(() => { window.__outside.cam.yaw = Math.PI; });
  const c0 = await pos(); await key(true, 0.45); await p.waitForTimeout(1200); const c1 = await pos(); await key(false);
  must(c1.z < c0.z - 1 && Math.abs(c1.x - c0.x) < 0.5 && Math.abs(Math.cos(c1.h) + 1) < 0.15, `${tag} W moves toward where the camera looks and the character turns to face it (dz ${(c1.z - c0.z).toFixed(1)}, heading ${c1.h.toFixed(2)})`);
  // Orbit: a drag turns the camera, pitch is clamped, and the camera returns behind a walking player after 2 s.
  await put(-100, 29.5, Math.PI / 2); const y0 = await p.evaluate(() => { const o = window.__outside; o.look(200, 0); o.look(0, 9999); return { yaw: o.cam.yaw, pitch: o.cam.pitch }; });
  must(Math.abs(y0.yaw - Math.PI / 2) > 0.8 && y0.pitch <= 1.11 && y0.pitch >= -0.11, `${tag} dragging orbits the camera (yaw ${y0.yaw.toFixed(2)}) and clamps pitch (${y0.pitch.toFixed(2)})`);
  if (!touch) { const bb = await p.locator('.outside-canvas').boundingBox(); await p.mouse.move(bb.x + 400, bb.y + 300); const ya = await p.evaluate(() => window.__outside.cam.yaw); await p.mouse.down(); await p.mouse.move(bb.x + 500, bb.y + 300, { steps: 5 }); await p.mouse.up(); must(Math.abs((await p.evaluate(() => window.__outside.cam.yaw)) - ya) > 0.3, `${tag} a mouse drag on the canvas turns the camera`); }
  // Strafing with A carries the walker round; once the camera has been left alone for ~1.2 s it follows them (it does not while a drag is recent).
  await put(-100, 29.5, Math.PI / 2); await p.evaluate(() => { const o = window.__outside; o.cam.idle = 0; o.input.left = 1; });
  await p.waitForTimeout(900); const ya = await p.evaluate(() => window.__outside.cam.yaw); await p.waitForTimeout(3100); const yb = await p.evaluate(() => { const o = window.__outside, y = o.cam.yaw; o.input.left = 0; return y; });
  must(Math.abs(ya - Math.PI / 2) < 0.05 && Math.abs(yb - Math.PI / 2) > 0.3, `${tag} the camera holds for ~1 s after input, then eases round behind the player (yaw ${ya.toFixed(2)} at 0.9 s, ${yb.toFixed(2)} at 4 s)`);
  await shot('foot');
  // Collision with a lamp pole, the same collider the car hits.
  const hit = await p.evaluate(async () => { const o = window.__outside, sl = (m) => new Promise((r) => setTimeout(r, m)); let L = null; for (let n = 0; n < 300 && !L; n++) { const q = o.lampAt(n); if (!q) break; const zr = [-88.5, -29.5, 29.5, 88.5].find((z) => Math.abs(q.z - z) < 8), xs = [-118, -59, 0, 59, 118]; if (zr != null && q.x > -80 && q.x < 80 && xs.every((x) => Math.abs(q.x - x) > 18) && window.__DIST.every(([cx, cz]) => Math.abs(q.x - cx) > 34 || Math.abs(q.z - cz) > 29)) L = q; } if (!L) return null;
    const w = o.walker; Object.assign(w, { x: L.x - 5, z: L.z, h: Math.PI / 2, vx: 0, vz: 0, sp: 0 }); o.cam.yaw = Math.PI / 2; o.input.go = 1; await sl(4500); o.input.go = 0; return { dx: w.x - L.x, dz: w.z - L.z }; });
  must(hit && hit.dx < 0 && Math.hypot(hit.dx, hit.dz) > 0.38 && Math.hypot(hit.dx, hit.dz) < 1.6, `${tag} a lamp pole stops the character (${hit && hit.dx.toFixed(2)}, ${hit && hit.dz.toFixed(2)})`);
  const bld = await p.evaluate(async () => { const o = window.__outside, sl = (m) => new Promise((r) => setTimeout(r, m)), w = o.walker; Object.assign(w, { x: -40, z: 88, h: 0, vx: 0, vz: 0, sp: 0 }); o.cam.yaw = 0; o.input.go = 1; await sl(6000); o.input.go = 0; return w.z; });
  must(bld > 90 && bld < 95.2, `${tag} the city edge wall stops the character (z ${bld.toFixed(1)})`);
  // Navigation on foot: route, turn pill, a place prompt, E or tap opens it.
  await p.evaluate(() => { const o = window.__outside; Object.assign(o.walker, { x: -100, z: 29.5, h: Math.PI / 2, sp: 0 }); o.setWaypoint(0, 0, 1); });
  await p.waitForTimeout(500);
  const rt = await p.evaluate(() => window.__outside.routeInfo()), turn = await p.locator('[data-testid="outside-turn"]').textContent().catch(() => '');
  must(rt.wp && rt.total > 50 && /^(Turn|Arrive)/.test(turn) && (await p.locator('[data-testid="outside-route"]').isVisible()), `${tag} route and turn pill work on foot (${Math.round(rt.total)} m, "${turn}")`);
  await p.evaluate(() => window.__outside.clearWaypoint());
  await put(-97.5, 29.5, Math.PI / 2); await p.waitForTimeout(500);
  const pr = touch ? p.locator('[data-testid="outside-open"]') : p.locator('[data-testid="outside-prompt"]'); await pr.waitFor({ timeout: 3000 });
  must(/résumé/i.test(await pr.textContent()), `${tag} a place prompt appears on foot: ${await pr.textContent()}`);
  if (touch) await pr.tap(); else await p.keyboard.press('e');
  await p.locator('[data-testid="outside-panel"]').waitFor({ timeout: 3000 });
  if (touch) await p.locator('[data-testid="outside-panel-close"]').tap(); else await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  must(!(await p.locator('[data-testid="outside-panel"]').count()), `${tag} the place opens and closes on foot`);
  // Pedestrians.
  const cap = PED_MIN[quality] ?? 3, np = (await cinfo(p)).peds.length;
  must(np >= cap, `${tag} pedestrians exist (${np}, at least ${cap})`);
  // Enter a parked car with F, then get out. F reaches a car within 3 m: 2.6 m works, 3.5 m and 5 m do not, and the prompt only shows when it would work.
  const pk = await p.evaluate(() => window.__outside.vehicleInfo().find((v) => v.role === 'parked'));
  const beside = (d, side = 1) => put(pk.x + side * d * Math.cos(pk.h), pk.z - side * d * Math.sin(pk.h), pk.h); // side 1 = driver side (the left)
  for (const d of [5, 3.5]) { await beside(d); await p.waitForTimeout(350); const shown = await p.locator('[data-testid="outside-car"]').count(); const did = await p.evaluate(() => window.__outside.carAction());
    must(!shown && !did && (await ride(p)).onFoot, `${tag} F does nothing and no prompt shows ${d} m from a car`); }
  await beside(2.6); await p.waitForTimeout(400);
  console.log('INFO found after route', await p.locator('[data-testid="outside-job"]').getAttribute('data-found'));
  must(await p.locator('[data-testid="outside-car"]').isVisible() && /get in/i.test(await p.locator('[data-testid="outside-car"]').textContent()), `${tag} a car prompt shows within 3 m: ${await p.locator('[data-testid="outside-car"]').textContent()}`);
  const t0e = Date.now(); await carKey(p, touch);
  let sawInteract = false; for (let n = 0; n < 40 && (await ride(p)).onFoot; n++) { if ((await cinfo(p)).player.clip === 'Interact') sawInteract = true; await p.waitForTimeout(50); }
  r = await ride(p); const enterMs = Date.now() - t0e;
  must(sawInteract && !r.onFoot && r.driven === 'parked' && !(await cinfo(p)).player.visible && enterMs < 2500, `${tag} F walks to the door, plays Interact, takes the parked car (${enterMs} ms) and hides the character`);
  await shot('incar');
  const cs = await p.evaluate(() => { const s = window.__outside.state; return { x: s.x, z: s.z }; });
  await carKey(p, touch); await p.waitForTimeout(500); r = await ride(p);
  const w2 = await pos(), dd = Math.hypot(w2.x - cs.x, w2.z - cs.z);
  must(r.onFoot && dd > 1.3 && dd < 5 && (await cinfo(p)).player.visible && !(await p.evaluate(([x, z]) => window.__outside.blocked(x, z), [w2.x, w2.z])), `${tag} F again gets out beside the car, clear of colliders (${dd.toFixed(1)} m)`);
  // Right side of the car: the character walks round to the driver door.
  // Right side of the car: the character takes the near (passenger) door, the door swings on that side, and the whole entry takes 1.5 s or less (was 3.35 s walking round).
  await beside(2.6, -1); await p.waitForTimeout(300);
  const pe = await p.evaluate(async (shotMid) => { const o = window.__outside, t0 = performance.now(); o.carAction(); let open = 0, mir = 0; while (o.ride().onFoot && performance.now() - t0 < 4000) { const d = o.doorInfo(); if (d && d.a > 0.5) { open = 1; mir = d.m; } await new Promise(requestAnimationFrame); } return { ms: Math.round(performance.now() - t0), open, mir, onFoot: o.ride().onFoot }; });
  must(!pe.onFoot && pe.ms <= 1500 && pe.open === 1 && pe.mir === -1, `${tag} F from the passenger side takes the near door and gets in (${pe.ms} ms, door swung on the passenger side: ${pe.open && pe.mir === -1})`);
  if (!touch && !quality) { // the same entry again, to photograph the open door
    await p.evaluate(() => { const o = window.__outside; o.state.vx = o.state.vz = 0; o.carAction(); }); await p.waitForTimeout(500);
    await beside(2.6, -1); await p.waitForTimeout(300); await p.evaluate(() => window.__outside.carAction()); await p.waitForTimeout(520); await p.screenshot({ path: `${OUT}/c-passenger-door.png` });
    for (let n = 0; n < 60 && (await ride(p)).onFoot; n++) await p.waitForTimeout(50);
  }
  await p.evaluate(() => { window.__outside.state.vx = window.__outside.state.vz = 0; window.__outside.carAction(); }); await p.waitForTimeout(400);
  // Exit with the driver side against a wall: the character still lands outside every collider.
  const ex = await p.evaluate(async () => { const o = window.__outside, s = o.state; o.ownCar(); await new Promise((r) => setTimeout(r, 200)); Object.assign(s, { x: 63, z: 3, h: 0, vx: 0, vz: 0 });
    const left = [s.x + Math.cos(s.h) * 2.1, s.z - Math.sin(s.h) * 2.1], was = o.blocked(left[0], left[1]); o.carAction(); await new Promise((r) => setTimeout(r, 300)); const w = o.walker; return { was, onFoot: o.ride().onFoot, blocked: o.blocked(w.x, w.z), d: Math.hypot(w.x - s.x, w.z - s.z) }; });
  must(ex.was && ex.onFoot && !ex.blocked && ex.d < 7, `${tag} exiting beside a wall puts the character on a free spot (driver side blocked ${ex.was}, ${ex.d.toFixed(1)} m from the car)`);
  await p.evaluate(() => { const o = window.__outside; o.ownCar(); Object.assign(o.state, { x: -100, z: 29.5, h: Math.PI / 2, vx: 0, vz: 0 }); });
  // Back into the player's own car for the driving checks that follow.
  const own = await p.evaluate(() => window.__outside.ownCar()); await p.waitForTimeout(300); r = await ride(p);
  must(own && !r.onFoot && r.driven === 'own', `${tag} the player's own car is driven again`);
  await p.evaluate(() => window.__outside.hideTraffic(true));
}
async function carjackChecks(p, tag, touch, shot) {
  await p.evaluate(() => { const o = window.__outside; o.hideTraffic(false); const s = o.state; s.vx = s.vz = 0; });
  await p.evaluate(() => { const o = window.__outside; if (!o.ride().onFoot) { o.state.vx = o.state.vz = 0; o.carAction(); } });
  must((await ride(p)).onFoot, `${tag} on foot again for the carjack`);
  await p.waitForTimeout(300);
  const tr = await p.evaluate(() => window.__outside.vehicleInfo().filter((v) => v.role === 'traffic'));
  const cap = { high: 9, medium: 6, low: 3 };
  must(tr.length >= 3 && tr.length <= 9, `${tag} traffic cars exist (${tr.length})`);
  // Stand beside a traffic car in its lane and press F.
  const jk = await p.evaluate(async (touch) => { const o = window.__outside, sl = (m) => new Promise((r) => setTimeout(r, m)); await sl(1500);
    const v = o.vehicleInfo().filter((q) => q.role === 'traffic' && Math.abs(q.x) < 100 && Math.abs(q.z) < 80)[0] || o.vehicleInfo().find((q) => q.role === 'traffic');
    const sd = touch ? 1.7 : 2.6, ah = touch ? 1.2 : 0; Object.assign(o.walker, { x: v.x + Math.cos(v.h) * sd + Math.sin(v.h) * ah, z: v.z - Math.sin(v.h) * sd + Math.cos(v.h) * ah, h: v.h, sp: 0, vx: 0, vz: 0 }); return { x: v.x, z: v.z }; }, touch);
  await p.waitForTimeout(100);
  { const ct = await p.locator('[data-testid="outside-car"]').textContent().catch(() => ''); must(/take this car/i.test(ct), `${tag} a traffic car offers "Take this car" ("${ct}")`); }
  await carKey(p, touch);
  const seen = new Set(); let driver = null, d0 = 0, tk0 = null;
  for (let n = 0; n < 30; n++) { await p.waitForTimeout(100); const pd = (await cinfo(p)).peds.find((q) => q.jack); if (pd) { driver = pd; seen.add(pd.clip); if (n === 8) await shot('carjack'); }
    if (!tk0) tk0 = await p.evaluate(() => { const e = document.querySelector('[data-testid="outside-taken"]'); if (!e) return null; const r = e.getBoundingClientRect(), hits = [...document.querySelectorAll('.outside-speed, .outside-prompt, .outside-carkey, .outside-carbtn, .outside-pad-l, .outside-pad-r, .outside-hb, .outside-stick, .outside-mini')].filter((q) => q.offsetParent && (() => { const c = q.getBoundingClientRect(); return r.left < c.right && r.right > c.left && r.top < c.bottom && r.bottom > c.top; })()).map((q) => q.className.split(' ')[0]); return { text: e.textContent, cx: r.left + r.width / 2, vw: innerWidth, vh: innerHeight, bottom: r.bottom, hits }; }); }
  must(driver && seen.has('Wave'), `${tag} the driver steps out and waves (clips ${[...seen].join(',')})`);
  await p.waitForTimeout(1500);
  const veh = await p.evaluate(() => window.__outside.state), d1 = await cinfo(p), dr = d1.peds.find((q) => q.jack);
  must(dr && dr.clip === 'Run' && Math.hypot(dr.x - veh.x, dr.z - veh.z) > 4, `${tag} the driver runs away (clip ${dr && dr.clip}, ${dr && Math.hypot(dr.x - veh.x, dr.z - veh.z).toFixed(1)} m)`);
  let r = await ride(p); must(!r.onFoot && !(await cinfo(p)).player.visible, `${tag} the player now drives the taken car`);
  must(!!tk0 && /Car taken/.test(tk0.text) && Math.abs(tk0.cx - tk0.vw / 2) < 4 && tk0.bottom > 0.6 * tk0.vh && tk0.hits.length === 0, `${tag} a Car taken note shows bottom centre when the car is taken ("${tk0 && tk0.text}", centre ${tk0 && Math.round(tk0.cx)}/${tk0 && tk0.vw}, overlaps ${tk0 && tk0.hits.join(',') || 'none'})`);
  await p.locator('[data-testid="outside-taken"]').waitFor({ state: 'detached', timeout: 4000 }).catch(() => {}); must(!(await p.locator('[data-testid="outside-taken"]').count()), `${tag} the Car taken note fades away`);
  // Hit a pedestrian with the car. They are knocked down, then walk off.
  await p.evaluate(() => { window.__outside.hideTraffic(true); });
  const hitIdx = await p.evaluate(() => window.__outside.rigPedHit());
  must(hitIdx >= 0, `${tag} a pedestrian is lined up for a hit`);
  const states = await p.evaluate(async (i) => { const o = window.__outside, sl = (m) => new Promise((r) => setTimeout(r, m)), out = []; o.input.go = 1; for (let n = 0; n < 24; n++) { await sl(100); const q = o.charInfo().peds[i]; out.push(q.state + ':' + q.clip); } o.input.go = 0; return out; }, hitIdx);
  must(states.some((q) => /^hit:(HitRecieve|Roll)$/.test(q)), `${tag} a car hit knocks the pedestrian down (${[...new Set(states)].join(' ')})`);
  await p.waitForTimeout(3500);
  must((await cinfo(p)).peds[hitIdx].state === 'walk', `${tag} the pedestrian gets up and walks away`);
  must(!(await cinfo(p)).peds.some((q) => /death/i.test(q.clip || '')), `${tag} no Death clip plays`);
  // Crowd and draw calls: gather the pedestrians around the player, on foot and in a car.
  await p.evaluate(() => { const s = window.__outside.state; s.vx = s.vz = 0; window.__outside.hideTraffic(false); });
  await p.evaluate(() => { const o = window.__outside, s = o.state; Object.assign(s, { x: -59, z: 40, h: Math.PI / 2 }); o.gatherPeds(s.x, s.z, 6, 30); });
  const cc = await callsNow(p), lim = BASE_CALLS[tag] + CAP_ADD;
  must(cc <= lim, `${tag} draw calls in a crowd, in a car, ${cc} (limit ${lim})`);
  await shot('crowd-car');
  await p.evaluate(() => { const o = window.__outside; o.state.vx = o.state.vz = 0; });
  await carKey(p, touch); await p.waitForTimeout(500); r = await ride(p);
  if (r.onFoot) { await p.evaluate(() => { const o = window.__outside, w = o.walker; o.gatherPeds(w.x, w.z, 4, 20); }); const c2 = await callsNow(p); must(c2 <= lim, `${tag} draw calls in a crowd, on foot, ${c2} (limit ${lim})`); await shot('crowd'); }
  else must(false, `${tag} could not get out after the carjack`);
  must(await p.evaluate(() => window.__outside.ownCar()), `${tag} own car restored`);
  await p.evaluate(() => window.__outside.hideTraffic(true)); await p.waitForTimeout(300);
  perTier[perTier.length - 1].crowd = cc;
}
// Landscape phones: no rotate prompt, and the HUD (minimap, route and turn pills, speed, joystick, action buttons) has no overlaps and 44 px touch targets.
async function landscape(tag, w, h) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(), errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => { try { localStorage.setItem('v3:surface-override', 'scan'); localStorage.setItem('v3:seen-intro', '1'); localStorage.setItem('v3:outside-intro-seen', '1'); sessionStorage.setItem('v3:arrival-seen', '1'); } catch {} });
  await p.addInitScript(TEST_FLAG);
  await p.goto(`${BASE}/room/?room=phone#/`);
  await p.locator('[data-testid="room-overview"]').waitFor({ timeout: 90000 });
  await p.waitForFunction(() => document.querySelector('.workspace-stage')?.dataset.roomRevealed === '1', null, { timeout: 90000 });
  await p.waitForTimeout(2500);
  await p.locator('[data-launchpad-action="explore-room"]').click();
  await p.waitForFunction(() => document.querySelector('.scan-root')?.dataset.seated === 'true', null, { timeout: 15000 });
  await p.waitForTimeout(2500);
  await p.locator('.workspace-marker[data-object="outside"]').evaluate((el) => el.click());
  await p.locator('[data-testid="outside"]').waitFor({ timeout: 20000 });
  await p.waitForTimeout(3200);
  must(!(await p.locator('[data-testid="outside-rotate"]').count()), `${tag} landscape shows no rotate prompt`);
  await p.locator('[data-testid="outside-intro-start"]').tap(); await p.waitForTimeout(300);
  await p.waitForFunction(() => { const r = window.__outside.ride(); return r.ready || r.error; }, null, { timeout: 30000 });
  await p.evaluate(() => window.__outside.hideTraffic(true));
  const SEL = { back: '[data-testid="outside-back"]', mute: '[data-testid="outside-mute"]', gear: '.gfx-gear', minimap: '[data-testid="outside-minimap"]', route: '[data-testid="outside-route"]', turn: '[data-testid="outside-turn"]', found: '[data-testid="outside-job"]', speed: '[data-testid="outside-speed"]', toast: '[data-testid="outside-toast"]', taken: '[data-testid="outside-taken"]', open: '[data-testid="outside-open"]', carbtn: '.outside-carbtn', stick: '[data-testid="outside-stick"]', padL: '.outside-pad-l', padR: '.outside-pad-r', hb: '[data-testid="outside-hb"]', ask: '#ask-pill-root, #ask-wrap' };
  const BTN = ['back', 'mute', 'gear', 'minimap', 'open', 'carbtn', 'stick', 'hb'];
  const audit = async (what) => {
    const bx = {}; for (const [k, q] of Object.entries(SEL)) { const l = p.locator(q).first(); if (await l.count() && await l.isVisible()) { const bb = await l.boundingBox({ timeout: 500 }).catch(() => null); if (bb) bx[k] = bb; } }
    const names = Object.keys(bx), bad = [], hit = (a, c) => a.x < c.x + c.width && a.x + a.width > c.x && a.y < c.y + c.height && a.y + a.height > c.y;
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) if (hit(bx[names[i]], bx[names[j]])) bad.push(names[i] + '/' + names[j]);
    const small = [...names.filter((k) => BTN.includes(k) && (bx[k].width < 43.5 || bx[k].height < 43.5)), ...(await p.locator('.outside-pad .btn, .outside-carbtn, .outside-prompt .btn').evaluateAll((els) => els.filter((e) => e.offsetParent && (e.getBoundingClientRect().height < 43.5 || e.getBoundingClientRect().width < 43.5)).map((e) => e.className.split(' ').pop())))];
    const off = names.filter((k) => bx[k].x < -0.5 || bx[k].y < -0.5 || bx[k].x + bx[k].width > w + 0.5 || bx[k].y + bx[k].height > h + 0.5);
    must(!bad.length && !small.length && !off.length && !bx.ask, `${tag} ${what}: no overlaps, targets >= 44 px, all on screen (${names.join(',')}) ${bad.join(' ')} ${small.join(' ')} ${off.join(' ')}`);
    return bx;
  };
  // On foot, route set, beside a parked car: stick left, Get in right.
  const pk = await p.evaluate(() => window.__outside.vehicleInfo().find((v) => v.role === 'parked'));
  await p.evaluate(([x, z, h]) => { const o = window.__outside; Object.assign(o.walker, { x, z, h, vx: 0, vz: 0, sp: 0 }); o.cam.yaw = h; o.setWaypoint(0, 0, 1); }, [pk.x + 2.6 * Math.cos(pk.h), pk.z - 2.6 * Math.sin(pk.h), pk.h]);
  await p.waitForTimeout(900);
  let bx = await audit('on foot with a route near a car'); must(bx.stick && bx.carbtn && bx.minimap && bx.route && bx.turn, `${tag} joystick, Get in, minimap, route and turn pill are all shown on foot`);
  await p.screenshot({ path: `${OUT}/${tag}-land-foot.png` });
  // In the car: steering pad left, Go and Brake, handbrake and speed.
  await p.evaluate(() => { window.__outside.ownCar(); const s = window.__outside.state; Object.assign(s, { x: -97.5, z: 29.5, h: Math.PI / 2, vx: 0, vz: 0 }); }); await p.waitForTimeout(700);
  bx = await audit('driving with a route'); must(bx.speed && bx.hb && bx.padL && bx.padR && bx.minimap, `${tag} speed, handbrake, steering and pedals shown while driving`);
  await p.screenshot({ path: `${OUT}/${tag}-land-car.png` });
  // At a place: the Open button and the stunt toast appear too.
  await p.evaluate(() => { const o = window.__outside; o.clearWaypoint(); Object.assign(o.state, { x: -97.5, z: 29.5, h: Math.PI / 2, vx: 0, vz: 0 }); }); await p.waitForTimeout(500);
  await p.locator('[data-testid="outside-open"]').waitFor({ timeout: 3000 }); await audit('at a place with the Open button');
  await p.screenshot({ path: `${OUT}/${tag}-land-open.png` });
  await p.evaluate(() => window.__outside.carjackToast()); await p.waitForTimeout(350);
  must(!!(await audit('with the Car taken toast shown')).taken, `${tag} the Car taken toast is shown`);
  must(!errors.length, `${tag} no page errors ${errors.slice(0, 2)}`);
  await ctx.close();
}
// Sound: nothing on the home page, mute works from the key and the button, is remembered across a reload, and the context is closed when leaving.
const AC_HOOK = () => { const AC = window.AudioContext; window.__ac = []; if (AC) window.AudioContext = class extends AC { constructor(...a) { super(...a); this.__out = !!document.querySelector('[data-testid="outside"]'); window.__ac.push(this); } }; };
async function homeAudio() {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await ctx.newPage(); await p.addInitScript(AC_HOOK);
  await p.goto(`${BASE}/`); await p.waitForTimeout(3000);
  must(await p.evaluate(() => window.__ac.length === 0 && !document.querySelector('canvas.outside-canvas')), 'home page creates no AudioContext at all');
  await ctx.close();
}
async function toRoom(p) {
  await p.goto(`${BASE}/room/#/`);
  await p.locator('[data-testid="room-overview"]').waitFor({ timeout: 90000 });
  await p.waitForFunction(() => document.querySelector('.workspace-stage')?.dataset.roomRevealed === '1', null, { timeout: 90000 });
  await p.waitForTimeout(2500);
  await p.locator('[data-launchpad-action="explore-room"]').click();
  await p.waitForFunction(() => document.querySelector('.scan-root')?.dataset.seated === 'true', null, { timeout: 15000 });
  await p.waitForTimeout(2500);
}
async function stepOut(p) {
  await p.locator('.workspace-marker[data-object="outside"]').evaluate((el) => el.click());
  await p.locator('[data-testid="outside"]').waitFor({ timeout: 20000 }); await p.waitForTimeout(3200);
  const intro = p.locator('[data-testid="outside-intro"]');
  if (await intro.count()) await p.keyboard.press('Enter'); else await p.locator('[data-testid="outside-drive"]').click();
  await p.waitForFunction(() => document.querySelector('[data-testid="outside"]')?.dataset.mode === 'drive', null, { timeout: 5000 });
  await p.waitForFunction(() => window.__outside?.audio.debug().state === 'running', null, { timeout: 5000 });
}
async function muteChecks(p, tag) {
  const mg = () => p.evaluate(() => window.__outside.audio.debug().master), pressed = () => p.locator('[data-testid="outside-mute"]').getAttribute('aria-pressed'), ls = () => p.evaluate(() => localStorage.getItem('v3:outside-muted'));
  await stepOut(p);
  must((await mg()) > 0.3 && (await pressed()) === 'false', `${tag} sound starts on (master ${(await mg()).toFixed(2)})`);
  await p.keyboard.press('n'); await p.waitForTimeout(400);
  must((await mg()) === 0 && (await pressed()) === 'true' && (await ls()) === '1', `${tag} N mutes: master gain ${await mg()}, saved ${await ls()}`);
  await p.reload(); await toRoom(p); await stepOut(p);
  must((await mg()) === 0 && (await pressed()) === 'true', `${tag} mute survives a reload (master gain ${await mg()}, button pressed ${await pressed()})`);
  await p.locator('[data-testid="outside-mute"]').click(); await p.waitForTimeout(400);
  must((await mg()) > 0.3 && (await ls()) === '0' && (await pressed()) === 'false', `${tag} the mute button turns sound back on (master ${(await mg()).toFixed(2)})`);
  await p.locator('[data-testid="outside-mute"]').click(); await p.waitForTimeout(400); must((await mg()) === 0 && (await ls()) === '1', `${tag} the mute button mutes (master ${await mg()})`);
  await p.keyboard.press('n'); await p.waitForTimeout(300);
}
async function run(tag, { w, h, touch, quality }) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch });
  const p = await ctx.newPage(); const errors = [], charReq = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('request', (r) => { if (r.url().includes('/outside/chars/')) charReq.push(r.url()); });
  await p.addInitScript((q) => { try { localStorage.setItem('v3:surface-override', 'scan'); localStorage.setItem('v3:seen-intro', '1'); localStorage.setItem('v3:outside-intro-seen', '1'); sessionStorage.setItem('v3:arrival-seen', '1'); if (q) localStorage.setItem('v3:quality', q); } catch {} }, quality || null);
  await p.addInitScript(AC_HOOK);
  await p.addInitScript(TEST_FLAG);
  await p.addInitScript((d) => { window.__DIST = d; }, DISTRICTS.map((d) => [d.cx, d.cz]));
  await p.addInitScript(() => { // count draw calls per canvas, to prove the room stops rendering while outside
    window.__draws = { room: 0, outside: 0 };
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) {
      const o = C.prototype[k]; if (!o) continue;
      C.prototype[k] = function (...a) { (this.canvas.classList.contains('outside-canvas') ? window.__draws.outside++ : window.__draws.room++); return o.apply(this, a); };
    }
  });
  await p.goto(touch ? `${BASE}/room/?room=phone#/` : `${BASE}/room/#/`);
  await p.locator('[data-testid="room-overview"]').waitFor({ timeout: 90000 });
  await p.waitForFunction(() => document.querySelector('.workspace-stage')?.dataset.roomRevealed === '1', null, { timeout: 90000 });
  await p.waitForTimeout(2500);
  const shot = (n) => p.screenshot({ path: `${OUT}/${tag}-${n}.png` }); shotRef.fn = shot;
  const seated = () => p.evaluate(() => { const r = document.querySelector('.scan-root')?.dataset; return r?.seated === 'true' && r?.overview === 'false'; });
  await p.locator('[data-launchpad-action="explore-room"]').click();
  await p.waitForFunction(() => document.querySelector('.scan-root')?.dataset.seated === 'true', null, { timeout: 15000 });
  await p.waitForTimeout(2500);
  await shot('1-seated');
  must(charReq.length === 0, `${tag} no character files requested on the home page or in the room`);
  must(await p.evaluate(() => window.__ac.filter((c) => c.__out).length === 0), `${tag} the city creates no AudioContext while we are still in the room (the room's own foley context is separate: ${await p.evaluate(() => window.__ac.length)})`);
  const marker = await p.locator('.workspace-marker[data-object="outside"]').evaluate((el) => ({ vis: getComputedStyle(el).visibility, text: el.textContent }));
  must(/Step outside/.test(marker.text), `${tag} Step outside marker exists (${marker.vis})`);
  await p.locator('.workspace-marker[data-object="outside"]').evaluate((el) => el.click());
  await p.locator('[data-testid="outside"]').waitFor({ timeout: 20000 });
  await p.waitForTimeout(3200);
  await shot('2-outside');
  must(await p.locator('[data-testid="outside-intro"]').isVisible(), `${tag} intro shows on arrival`);
  must(/Find my 5 projects/.test(await p.locator('[data-testid="outside-intro"]').textContent()), `${tag} intro states the goal`);
  await shot('2-intro');
  must(!(await p.locator('[data-testid="outside-prompt"], [data-testid="outside-panel"], [data-testid="outside-open"]').count()), `${tag} no card or prompt after spawn without input`);
  if (touch) { // portrait phones are asked to turn sideways; "Play anyway" continues in portrait
    must(await p.locator('[data-testid="outside-rotate"]').isVisible() && /Turn your phone sideways/.test(await p.locator('[data-testid="outside-rotate"]').textContent()), `${tag} portrait touch shows the "Turn your phone sideways" prompt`);
    await shot('2-rotate'); await p.locator('[data-testid="outside-rotate-anyway"]').tap(); await p.waitForTimeout(300);
    must(!(await p.locator('[data-testid="outside-rotate"]').count()), `${tag} Play anyway dismisses the prompt`);
    await p.locator('[data-testid="outside-intro-start"]').tap();
  } else await p.keyboard.press('Enter');
  await p.waitForTimeout(300);
  must(!(await p.locator('[data-testid="outside-intro"]').count()), `${tag} intro dismisses`);
  must(await p.evaluate(() => sessionStorage.getItem('v3:outside-intro') === '1'), `${tag} intro is remembered for the visit`);
  await p.waitForFunction(() => document.querySelector('[data-testid="outside"]')?.dataset.mode === 'drive', null, { timeout: 5000 });
  must(await p.evaluate(() => (() => { const o = window.__ac.filter((c) => c.__out); return o.length === 1 && o[0].state === 'running'; })() && window.__outside.audio.debug().state === 'running'), `${tag} AudioContext is running after the Step out gesture`);
  { // no lamp stands in front of or inside any billboard (board: 10.6 m wide, y 3.4 to 9.4, at the plaza edge; a lamp head is 0.4 m wide at y 6.2)
    const lamps = await p.evaluate(() => { const o = []; for (let i = 0; i < 400; i++) { const l = window.__outside.lampAt(i); if (!l) break; o.push(l); } return o; });
    const bad = []; for (const D of DISTRICTS) for (const l of lamps) { const dx = l.x - D.sx, dz = l.z - D.sz, lat = dx * Math.cos(D.rot) - dz * Math.sin(D.rot), dep = dx * Math.sin(D.rot) + dz * Math.cos(D.rot); if (Math.abs(lat) < 5.3 + 1.5 && dep > -1 && dep < 4) bad.push(`d${D.k}@${lat.toFixed(1)},${dep.toFixed(1)}`); }
    must(bad.length === 0, `${tag} no lamp stands in front of any of the 5 billboards (${lamps.length} lamps checked${bad.length ? ', bad ' + bad.join(' ') : ''})`);
  }
  await footChecks(p, tag, touch, quality, shot, charReq);
  const x0 = await p.evaluate(() => window.__outside.state.x);
  if (touch) await p.locator('[aria-label="Go"]').dispatchEvent('pointerdown', { pointerId: 1, pointerType: 'touch' }); else await p.keyboard.down('ArrowUp');
  must((await p.locator('[data-testid="outside-job"]').getAttribute('data-found')) === '0', `${tag} counter starts at 0/5`);
  await p.waitForTimeout(3000);
  must(!(await p.locator('[data-testid="outside-prompt"], [data-testid="outside-open"], [data-testid="outside-panel"]').count()), `${tag} nothing pops up while driving past signs`);
  const x1 = await p.evaluate(() => window.__outside.state.x);
  must(x1 - x0 > 8, `${tag} car moved forward ${(x1 - x0).toFixed(1)} m in 3 s`);
  await shot('3-driving');
  if (touch) await p.locator('[aria-label="Go"]').dispatchEvent('pointerup', { pointerId: 1, pointerType: 'touch' }); else await p.keyboard.up('ArrowUp');
  // Minimap and HUD.
  const mm = p.locator('[data-testid="outside-minimap"]');
  must(await mm.isVisible(), `${tag} minimap visible`);
  const mbox = await mm.boundingBox();
  must(mbox && mbox.width >= (touch ? 100 : 160) && mbox.width <= 180, `${tag} minimap size ${mbox && Math.round(mbox.width)} px`);
  must(await p.evaluate(() => { const c = document.querySelector('[data-testid="outside-minimap"] canvas'), d = c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data; return d[3] > 0 && d[0] > 200; }), `${tag} minimap is drawn (player arrow)`);
  must(await p.locator('[data-testid="outside-speed"]').isVisible(), `${tag} speed shown`);
  must(!(await p.locator('[data-testid="outside-map-hint"], .outside-hint').count()), `${tag} no old control hints (the intro explains them)`);
  if (touch) {
    const boxes = await Promise.all(['[data-testid="outside-back"]', '.outside-pad-l', '.outside-pad-r'].map((q) => p.locator(q).boundingBox()));
    const hit = (a, c) => a && c && a.x < c.x + c.width && a.x + a.width > c.x && a.y < c.y + c.height && a.y + a.height > c.y;
    must(!boxes.some((q) => hit(mbox, q)), `${tag} minimap clears Back and the touch pad`);
  }
  await shot('3-driving');
  // Frame time and draw calls: a straight run along an open road, unthrottled and at 4x CPU slowdown.
  const flat = () => p.evaluate(() => { const s = window.__outside.state; s.x = -100; s.z = 29.5; s.h = Math.PI / 2; s.vx = s.vz = 0; });
  await p.evaluate(() => window.__outside.clearWaypoint()); // the baseline is measured without the job route (the routed cost is logged in features)
  await flat(); await p.waitForTimeout(600);
  const eIdle = await p.evaluate(() => window.__outside.audio.debug().engine);
  if (!touch) await p.keyboard.down('ArrowUp'); else await p.locator('[aria-label="Go"]').dispatchEvent('pointerdown', { pointerId: 2, pointerType: 'touch' });
  const stA = await p.evaluate(() => window.__outside.stats()); await p.waitForTimeout(2500); const stB = await p.evaluate(() => window.__outside.stats());
  const eFast = await p.evaluate(() => window.__outside.audio.debug().engine);
  must(eFast > eIdle + 0.06, `${tag} engine gain rises with speed and throttle (${eIdle.toFixed(3)} stopped, ${eFast.toFixed(3)} at ${Math.hypot(...(await p.evaluate(() => [window.__outside.state.vx, window.__outside.state.vz]))).toFixed(1)} m/s)`);
  must(stB.fov > 62 && stB.fov <= 66.05, `${tag} speed FOV kick is eased and at most 6 degrees (fov ${stB.fov.toFixed(2)})`);
  const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const d0 = await p.evaluate(() => ({ ...window.__draws })), st0 = await p.evaluate(() => window.__outside.stats());
  await p.waitForTimeout(4000);
  const st1 = await p.evaluate(() => window.__outside.stats());
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const d1 = await p.evaluate(() => ({ ...window.__draws }));
  if (!touch) await p.keyboard.up('ArrowUp'); else await p.locator('[aria-label="Go"]').dispatchEvent('pointerup', { pointerId: 2, pointerType: 'touch' });
  console.log(`INFO ${tag} draw calls in 4 s: room=${d1.room - d0.room} outside=${d1.outside - d0.outside}`);
  must(d1.room - d0.room === 0, `${tag} room renders nothing while outside`);
  const f1 = (st1.ms - st0.ms) / (st1.frames - st0.frames), f0 = (stB.ms - stA.ms) / (stB.frames - stA.frames);
  console.log(`INFO ${tag} level=${st1.level} pr=${st1.pixelRatio} lamps=${st1.lamps} lights=${st1.lights} beams=${st1.beams} renderer.info.render.calls=${st1.calls} tris=${st1.tris} avgFrameMs=${f0.toFixed(2)} avgFrameMs(cpu x4)=${f1.toFixed(2)} frames=${st1.frames - st0.frames} renderCallMs=${((st1.rms - st0.rms) / (st1.frames - st0.frames)).toFixed(2)}`);
  perTier.push({ tag, level: st1.level, calls: st1.calls, ms: f0, msX4: f1 });
  if (quality) { const B0 = BEFORE[quality]; must(st1.calls <= Math.floor(B0.calls * 1.1), `${tag} draw calls ${st1.calls} within 110% of before (${B0.calls} -> limit ${Math.floor(B0.calls * 1.1)})`); must(f0 <= B0.ms * 1.1 && f1 <= B0.msX4 * 1.1, `${tag} mean frame time ${f0.toFixed(2)} ms (before ${B0.ms}), at 4x CPU ${f1.toFixed(2)} ms (before ${B0.msX4}), each within 110%`); }
  if (!touch && quality) lampsBy[quality] = st1.lamps;
  must(st1.calls > 0 && st1.calls <= BASE_CALLS[tag] + CAP_ADD, `${tag} draw calls per frame ${st1.calls} (limit ${BASE_CALLS[tag] + CAP_ADD})`);
  if (!touch) await features(p, tag, shot);
  if (!touch && quality) await fxChecks(p, tag, quality);
  if (!touch) await wallChecks(p, tag);
  if (touch) await phoneMap(p, shot);
  if (touch) await raceTouch(p, tag, shot);
  if (quality === 'low') must(st1.lights === 0 && st1.beams === 0, `${tag} Low has no dynamic lights or beams`);
  if (!touch) {
    must(await p.locator('.gfx-gear').isVisible(), `${tag} graphics gear visible outside`);
    must(await p.evaluate(() => !!document.querySelector('#ask-wrap') || !!document.querySelector('#ask-pill-root')), `${tag} ask pill present`);
  }
  if (!quality) await playChecks(p, tag, touch, shot);
  if (!quality && !touch) await carChecks(p, tag, shot);
  if (!quality && !touch) await feelChecks(p, tag, shot);
  if (!quality && !touch) await p2Checks(p, tag);
  if (!quality && !touch) await raceChecks(p, tag, shot);
  await carjackChecks(p, tag, touch, shot);
  const homed = await placeChecks(p, tag, touch, !quality);
  if (homed) { /* Home already went back inside */ } else if (!touch && !quality) await p.keyboard.press('Escape'); else await p.locator('[data-testid="outside-back"]').click();
  await p.waitForFunction(() => !document.querySelector('[data-testid="outside"]'), null, { timeout: 5000 });
  await p.waitForTimeout(1500);
  must(await seated(), `${tag} back in the room, seated`);
  await shot('5-back');
  must(await p.evaluate(() => (() => { const o = window.__ac.filter((c) => c.__out); return o.length >= 1 && o.every((c) => c.state === 'closed'); })()), `${tag} leaving the city closes its AudioContext (${await p.evaluate(() => window.__ac.filter((c) => c.__out).map((c) => c.state).join(','))})`);
  if (!touch && !quality) await muteChecks(p, tag);
  must(!errors.length, `${tag} no page errors ${errors.slice(0, 2)}`);
  await ctx.close();
}
if (!process.env.ONLY || process.env.ONLY.split(',').includes('1440')) await homeAudio();
if (!process.env.ONLY || process.env.ONLY.split(',').includes('1440')) await noFlagChecks();
if (!process.env.ONLY || process.env.ONLY.split(',').includes('1440')) await run('1440', { w: 1440, h: 900 });
if (!process.env.ONLY || process.env.ONLY.split(',').includes('1440')) await missionChecks(false);
if (!process.env.ONLY || process.env.ONLY.split(',').includes('390')) await run('390', { w: 390, h: 844, touch: true });
if (!process.env.ONLY || process.env.ONLY.split(',').includes('390')) await missionChecks(true);
if (!process.env.ONLY || process.env.ONLY.split(',').includes('high')) await run('high', { w: 1440, h: 900, quality: 'high' });
if (!process.env.ONLY || process.env.ONLY.split(',').includes('medium')) await run('medium', { w: 1440, h: 900, quality: 'medium' });
if (!process.env.ONLY || process.env.ONLY.split(',').includes('low')) await run('low', { w: 1440, h: 900, quality: 'low' });
if (!process.env.ONLY || process.env.ONLY.split(',').includes('915x412')) await landscape('915x412', 915, 412);
if (!process.env.ONLY || process.env.ONLY.split(',').includes('844x390')) await landscape('844x390', 844, 390);
await b.close();
console.log('PER-TIER', JSON.stringify(perTier));
if (lampsBy.low != null && lampsBy.medium != null) must(lampsBy.low < lampsBy.medium, `Low has fewer lamps than Medium (${lampsBy.low} vs ${lampsBy.medium})`);
console.log(failed ? `FAILED ${failed}` : 'ALL PASS');
process.exit(failed ? 1 : 0);
