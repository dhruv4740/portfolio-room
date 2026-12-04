// Step outside -> drive -> minimap, map, waypoint, route, arrival card -> back to the room, at 1440x900 and 390x844, plus frame time and draw calls per tier.
//   GPU=1 for the real GPU (AGENTS.md). Screenshots default to shots/city-r1b in the worktree (untracked).
//   BASE=http://localhost:4173 node scripts/outside-walkthrough.mjs [outDir]
import { chromium } from 'playwright';
import fs from 'fs';
const BASE = process.env.BASE || 'http://localhost:4173';
const OUT = process.argv[2] || 'C:/dev/projects/portfolio-room-worktrees/pf-outside-city/shots/city-r1b';
fs.mkdirSync(OUT, { recursive: true });
const ARGS = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-gpu-shader-disk-cache'];
const b = await chromium.launch({ channel: 'chromium', args: process.env.GPU ? ARGS : [] });
const lampsBy = {}, perTier = [];
// Draw calls measured before the character round, per run. Each tier may add at most 25.
const BASE_CALLS = { '1440': 92, '390': 87, high: 93, medium: 92, low: 81 }, CAP_ADD = 25;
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
  must(/found 1\/5/i.test(await p.locator('[data-testid="outside-found"]').textContent()), `${tag} counter shows 1/5: ${await p.locator('[data-testid="outside-found"]').textContent()}`);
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
  { const lamp = await p.evaluate(async () => { const o = window.__outside, s = o.state, sl = (m) => new Promise((r) => setTimeout(r, m)); let L = null; for (let n = 0; n < 300 && !L; n++) { const q = o.lampAt(n); if (!q) break; const zr = [-88.5, -29.5, 29.5, 88.5].find((z) => Math.abs(q.z - z) < 8), xs = [-118, -59, 0, 59, 118]; if (zr != null && q.x > -80 && q.x < 80 && xs.every((x) => Math.abs(q.x - x) > 18)) L = q; } if (!L) return null;
      Object.assign(s, { x: L.x - 12, z: L.z, h: Math.PI / 2, vx: 0, vz: 0 }); o.input.go = 1; await sl(2500); o.input.go = 0; return { dx: s.x - L.x, dz: s.z - L.z, v: Math.hypot(s.vx, s.vz) }; });
    must(lamp && lamp.dx < 0 && Math.hypot(lamp.dx, lamp.dz) > 0.9 && lamp.v < 6, `${tag} a street lamp pole stops the car (${lamp && lamp.dx.toFixed(1)}, ${lamp && lamp.dz.toFixed(1)}, speed ${lamp && lamp.v.toFixed(1)})`); }
  // Collision: a billboard post stops the car.
  if (!touch) {
    const hit = await p.evaluate(async () => {
      const o = window.__outside, s = o.state, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      // District 2 faces north. Its billboard post stands at (25.5, -81.3); drive at it from inside the plaza.
      Object.assign(s, { x: 25.5, z: -69.3, h: Math.PI, vx: 0, vz: 0 }); o.input.go = 1; await sleep(2500); o.input.go = 0;
      return { z: s.z, x: s.x, v: Math.hypot(s.vx, s.vz) };
    });
    must(hit.z > -80.5 && hit.v < 6, `${tag} billboard post stops the car (z=${hit.z.toFixed(1)}, speed ${hit.v.toFixed(1)})`);
  }
  await p.waitForTimeout(2700); // let the arrival toast clear
  // Entering a plaza for the first time counts it and shows a short toast.
  await p.evaluate(() => { const s = window.__outside.state; s.x = -88.5; s.z = 59; s.vx = s.vz = 0; });
  await p.locator('[data-testid="outside-toast"]').waitFor({ timeout: 3000 });
  must(/Found/.test(await p.locator('[data-testid="outside-toast"]').textContent()), `${tag} found toast: ${await p.locator('[data-testid="outside-toast"]').textContent()}`);
  must(/found 3\/5/i.test(await p.locator('[data-testid="outside-found"]').textContent()), `${tag} counter ticks to 3/5 (2 earlier plus this one)`);
  await p.evaluate(() => { const s = window.__outside.state; s.x = -59; s.z = 10; s.vx = s.vz = 0; }); await p.waitForTimeout(300);
  must(!(await p.locator('[data-testid="outside-prompt"]').count()), `${tag} prompt clears when leaving the plaza`);
  await p.evaluate(() => { const s = window.__outside.state; s.x = -88.5; s.z = 59; s.vx = s.vz = 0; }); await p.waitForTimeout(300);
  must(/found 3\/5/i.test(await p.locator('[data-testid="outside-found"]').textContent()), `${tag} re-entering does not count twice`);
  // Off route: the route is rebuilt from the car's new position.
  await p.evaluate(() => { window.__outside.setWaypoint(0, 0, 1); });
  const r0 = await info();
  await p.evaluate(() => { const s = window.__outside.state; s.x = 118; s.z = 29.5; s.h = 0; s.vx = s.vz = 0; });
  await p.waitForTimeout(800);
  const r1 = await info(); must(Math.hypot(r1.pts[0].x - 118, r1.pts[0].z - 29.5) < 8 && Math.hypot(r0.pts[0].x - r1.pts[0].x, r0.pts[0].z - r1.pts[0].z) > 20, `${tag} route recomputes when the car leaves it`);
  await p.evaluate(() => window.__outside.clearWaypoint()); await p.waitForTimeout(300);
  const nd2 = await p.evaluate(() => window.__outside.navDebug()); must(nd2.chevrons === 0 && !nd2.pin && !(await p.locator('[data-testid="outside-turn"]').count()), `${tag} chevrons, pin and turn prompt gone after clear`);
}
async function phoneMap(p, shot) {
  await p.locator('[data-testid="outside-minimap"]').tap(); await p.locator('[data-testid="outside-map"]').waitFor({ timeout: 3000 });
  must(true, '390 tapping the minimap opens the map');
  await p.locator('[data-testid="map-dest-1"]').tap(); await p.waitForTimeout(300);
  must(!!(await p.evaluate(() => window.__outside.routeInfo().wp)), '390 tapping a destination sets a route');
  await p.locator('[data-testid="outside-map-close"]').tap(); await p.waitForTimeout(500);
  must(!(await p.locator('[data-testid="outside-map"]').count()), '390 map closes');
  { await p.waitForTimeout(600); await shot('9-phone-routed');
    const q2 = { route: '[data-testid="outside-route"]', turn: '[data-testid="outside-turn"]', speed: '[data-testid="outside-speed"]', mini: '[data-testid="outside-minimap"]', back: '[data-testid="outside-back"]', found: '[data-testid="outside-found"]', gear: '.gfx-gear', carbtn: '.outside-carbtn', padL: '.outside-pad-l', padR: '.outside-pad-r' }, bb = {};
    for (const [k, q] of Object.entries(q2)) { const l = p.locator(q).first(); if (await l.count() && await l.isVisible()) bb[k] = await l.boundingBox(); }
    const nm = Object.keys(bb), bad2 = []; for (let i = 0; i < nm.length; i++) for (let j = i + 1; j < nm.length; j++) { const a = bb[nm[i]], c = bb[nm[j]]; if (a.x < c.x + c.width && a.x + a.width > c.x && a.y < c.y + c.height && a.y + a.height > c.y) bad2.push(nm[i] + '/' + nm[j]); }
    must(bb.route && bb.turn && bb.speed && !bad2.length, '390 no HUD overlaps while routed (' + nm.join(',') + ') ' + bad2.join(' '));
    const cb = await chevBad(p); must(cb.bad === 0, `390 no chevron behind the car or under the camera on the phone route (${cb.n} drawn)`); }
  await p.evaluate(() => { const o = window.__outside, s = o.state; o.setWaypoint(0, 0, 1); s.x = -80; s.z = -29.5; s.h = -Math.PI / 2; s.vx = s.vz = 0; });
  await p.locator('[data-testid="outside-open"]').waitFor({ timeout: 4000 }); await p.waitForTimeout(800); await shot('10-phone-route');
  const sel = { back: '[data-testid="outside-back"]', gear: '.gfx-gear', minimap: '[data-testid="outside-minimap"]', route: '[data-testid="outside-route"]', speed: '[data-testid="outside-speed"]', found: '[data-testid="outside-found"]', card: '[data-testid="outside-open"]', carbtn: '.outside-carbtn', padL: '.outside-pad-l', padR: '.outside-pad-r', ask: '#ask-pill-root, #ask-wrap' };
  const bx = {}; for (const [k, q] of Object.entries(sel)) { const l = p.locator(q).first(); if (await l.count() && await l.isVisible()) bx[k] = await l.boundingBox(); }
  const names = Object.keys(bx), hit = (a, c) => a.x < c.x + c.width && a.x + a.width > c.x && a.y < c.y + c.height && a.y + a.height > c.y, bad = [];
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) if (hit(bx[names[i]], bx[names[j]])) bad.push(names[i] + '/' + names[j]);
  must(['card', 'speed', 'found', 'minimap', 'padL'].every((k) => bx[k]), '390 HUD pieces visible: ' + names.join(','));
  must(!bad.length, '390 no HUD overlaps (' + names.length + ' boxes) ' + bad.join(' '));
  must(!bx.ask, '390 Ask pill hidden while outside on touch');
  await p.locator('[data-testid="outside-open"]').tap(); await p.locator('[data-testid="outside-panel"]').waitFor({ timeout: 3000 }); await p.waitForTimeout(400); await shot('11-phone-panel');
  must(/Full page/.test(await p.locator('[data-testid="outside-panel"]').textContent()), '390 tapping Open shows the project panel');
  await p.locator('[data-testid="outside-panel-close"]').tap(); await p.waitForTimeout(300);
  must(!(await p.locator('[data-testid="outside-panel"]').count()), '390 Close closes the panel');
  await p.evaluate(() => window.__outside.clearWaypoint());
}


// Chevrons that are behind the car or right next to the camera must not be drawn (slack of 1 m on both limits, since the car moves between frames).
const chevBad = (p) => p.evaluate(() => { const o = window.__outside, nd = o.navDebug(), s = o.state, fx = Math.sin(s.h), fz = Math.cos(s.h); return { n: nd.pts.length, bad: nd.pts.filter((q) => (q.x - s.x) * fx + (q.z - s.z) * fz < 4 || Math.hypot(q.x - nd.cam.x, q.z - nd.cam.z) < 7).length }; });
const STOP = { resume: [-88.5, 29.5], post: [-29.5, -29.5], ask: [-29.5, 29.5], garage: [29.5, -29.5], home: [4, 92.3] };
const VERB = { resume: /résumé/i, post: /post office/i, ask: /ask about dhruv/i, garage: /car colour/i, home: /back inside/i };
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
  const foundBefore = await p.locator('[data-testid="outside-found"]').textContent();
  const stop = (id) => p.evaluate(([x, z]) => { const s = window.__outside.state; Object.assign(s, { x, z, h: Math.PI / 2, vx: 0, vz: 0 }); }, STOP[id]);
  const prompt = touch ? p.locator('[data-testid="outside-open"]') : p.locator('[data-testid="outside-prompt"]');
  const act = async () => { if (touch) await p.locator('[data-testid="outside-open"]').tap(); else await p.keyboard.press('e'); };
  const away = async () => { await p.evaluate(() => { const s = window.__outside.state; Object.assign(s, { x: -10, z: 29.5, vx: 0, vz: 0 }); }); await p.waitForTimeout(250); };
  for (const id of ['resume', 'post', 'ask', 'garage']) {
    await away(); await stop(id); await prompt.waitFor({ timeout: 3000 });
    const tx = await prompt.textContent(); must(VERB[id].test(tx) && !/[—:]/.test(tx), `${tag} ${id} prompt appears when stopped there: "${tx}"`);
    must((await p.locator('[data-testid="outside-found"]').textContent()) === foundBefore, `${tag} ${id} does not change the projects counter`);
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
  await put(-100, -29.5, Math.PI / 2, 21); await hold(true);
  let peak = 0, shotDone = false; for (let i = 0; i < 40; i++) { await p.waitForTimeout(100); peak = Math.max(peak, await p.evaluate(() => window.__outside.state.y)); if (peak > 1.2 && !shotDone) { shotDone = true; await shot('p1-midjump'); } }
  must(peak > 0.8, `${tag} ramp lifts the car (peak ${peak.toFixed(2)} m)`);
  const a = await ps(); must(a.lastAir >= 0.5 && a.bestAir >= 0.5, `${tag} ramp gives airtime ${a.lastAir.toFixed(2)} s, best ${a.bestAir.toFixed(2)} s`);
  await p.locator('[data-testid="outside-toast"]').waitFor({ timeout: 2500 }).catch(() => {});
  const tt = await p.locator('[data-testid="outside-toast"]').textContent().catch(() => '');
  must(/^Stunt \d\.\d s/.test(tt), `${tag} stunt toast shows "${tt}"`);
  must(await p.evaluate(() => !!document.querySelector('[data-testid="outside"]').dataset.best && +document.querySelector('[data-testid="outside"]').dataset.best > 0), `${tag} best airtime kept`);
  if (touch) { const bxs = {}; for (const [k, q] of Object.entries({ toast: '[data-testid="outside-toast"]', speed: '[data-testid="outside-speed"]', found: '[data-testid="outside-found"]', minimap: '[data-testid="outside-minimap"]', back: '[data-testid="outside-back"]', route: '[data-testid="outside-route"]', gear: '.gfx-gear' })) { const l = p.locator(q).first(); if (await l.count() && await l.isVisible()) bxs[k] = await l.boundingBox(); }
    const n = Object.keys(bxs), bad = []; for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) { const u = bxs[n[i]], v = bxs[n[j]]; if (u.x < v.x + v.width && u.x + u.width > v.x && u.y < v.y + v.height && u.y + u.height > v.y) bad.push(n[i] + '/' + n[j]); }
    must(bxs.toast && !bad.length, `${tag} no HUD overlaps with the stunt toast (${n.join(',')}) ${bad.join(' ')}`); await shot('p2-toast'); }
  await hold(false);
  // Props: drive into a cone. It should move and the car should keep going.
  const info0 = await p.evaluate(() => window.__outside.propInfo());
  must(info0.length >= 40, `${tag} props exist (${info0.length})`);
  const lamps = await p.evaluate(() => { const o = []; for (let i = 0; i < 400; i++) { const l = window.__outside.lampAt(i); if (!l) break; o.push(l); } return o; });
  const clear = (q) => !lamps.some((l) => Math.abs(l.z - q.z) < 4 && l.x > q.x - 9 && l.x < q.x + 14);
  const target = info0.find((q) => q.type === 'cone' && Math.abs(q.x) < 100 && Math.abs(q.z) < 85 && [-88.5, -29.5, 29.5, 88.5].some((r) => Math.abs(q.z - r) < 5.2) && Math.abs(q.x + 59) > 8 && Math.abs(q.x - 59) > 8 && Math.abs(q.x) > 8 && clear(q));
  const tx = target.x, tz = target.z, hh = Math.PI / 2;
  await put(tx - 7, tz, hh, 14); await hold(true); await p.waitForTimeout(900);
  const after = await p.evaluate((i) => ({ q: window.__outside.propInfo()[i], v: Math.hypot(window.__outside.state.vx, window.__outside.state.vz) }), info0.indexOf(target));
  must(after.q.knocked && Math.hypot(after.q.x - tx, after.q.z - tz) > 0.5, `${tag} hit prop moves (${Math.hypot(after.q.x - tx, after.q.z - tz).toFixed(1)} m)`);
  must(after.v > 3, `${tag} car keeps moving after a hit (${after.v.toFixed(1)} m/s)`);
  await hold(false); await shot('p3-props');
  await p.evaluate(() => window.__outside.agePropsForTest(60)); await put(tx, tz + 40, 0, 0); await p.waitForTimeout(400);
  const back = await p.evaluate((i) => ({ q: window.__outside.propInfo()[i], n: window.__outside.playStats().knocked }), info0.indexOf(target));
  must(!back.q.knocked && Math.hypot(back.q.x - tx, back.q.z - tz) < 0.3, `${tag} props reset after 30 s`);
  // Lamp: still solid.
  const lp = await p.evaluate(() => window.__outside.lampAt(5)); const lx = lp.x, lz = lp.z;
  await put(lx - 8, lz, Math.PI / 2, 12); await hold(true); await p.waitForTimeout(1600); await hold(false);
  const ls = await p.evaluate(() => { const s = window.__outside.state; return { x: s.x, z: s.z, v: Math.hypot(s.vx, s.vz) }; });
  must(Math.hypot(ls.x - lx, ls.z - lz) > 0.5, `${tag} street lamp stops the car (${Math.hypot(ls.x - lx, ls.z - lz).toFixed(1)} m from it)`);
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
  const key = (on) => touch ? p.locator('[aria-label="Go"]').dispatchEvent(on ? 'pointerdown' : 'pointerup', { pointerId: 9, pointerType: 'touch' }) : p.keyboard[on ? 'down' : 'up']('ArrowUp');
  const pos = () => p.evaluate(() => { const w = window.__outside.walker; return { x: w.x, z: w.z, sp: w.sp }; });
  const put = (x, z, h) => p.evaluate(([x, z, h]) => Object.assign(window.__outside.walker, { x, z, h, vx: 0, vz: 0, sp: 0 }), [x, z, h]);
  await p.evaluate(() => window.__outside.hideTraffic(true));
  await put(-100, 29.5, Math.PI / 2); await p.waitForTimeout(200);
  const f0 = await p.locator('[data-testid="outside-found"]').textContent(); console.log('INFO found at start', f0);
  const a = await pos(); await key(true); await p.waitForTimeout(1500); const walk = await cinfo(p), b = await pos();
  must(Math.hypot(b.x - a.x, b.z - a.z) > 2 && (touch ? /^(Walk|Run)$/ : /^Walk$/).test(walk.player.clip), `${tag} walking moves the character (${Math.hypot(b.x - a.x, b.z - a.z).toFixed(1)} m, clip ${walk.player.clip})`);
  if (!touch) await p.keyboard.down('Shift'); await p.waitForTimeout(touch ? 1800 : 1300); const run = await pos(), rc = await cinfo(p); if (!touch) await p.keyboard.up('Shift'); await key(false);
  must(run.sp > 4 && rc.player.clip === 'Run', `${tag} ${touch ? 'holding Go' : 'Shift'} runs (${run.sp.toFixed(1)} m/s, clip ${rc.player.clip})`);
  await p.waitForTimeout(700); must((await cinfo(p)).player.clip === 'Idle', `${tag} stopping blends back to Idle`);
  await shot('foot');
  // Collision with a lamp pole, the same collider the car hits.
  const hit = await p.evaluate(async () => { const o = window.__outside, sl = (m) => new Promise((r) => setTimeout(r, m)); let L = null; for (let n = 0; n < 300 && !L; n++) { const q = o.lampAt(n); if (!q) break; const zr = [-88.5, -29.5, 29.5, 88.5].find((z) => Math.abs(q.z - z) < 8), xs = [-118, -59, 0, 59, 118]; if (zr != null && q.x > -80 && q.x < 80 && xs.every((x) => Math.abs(q.x - x) > 18)) L = q; } if (!L) return null;
    const w = o.walker; Object.assign(w, { x: L.x - 5, z: L.z, h: Math.PI / 2, vx: 0, vz: 0, sp: 0 }); o.input.go = 1; await sl(3500); o.input.go = 0; return { dx: w.x - L.x, dz: w.z - L.z }; });
  must(hit && hit.dx < 0 && Math.hypot(hit.dx, hit.dz) > 0.38 && Math.hypot(hit.dx, hit.dz) < 1.6, `${tag} a lamp pole stops the character (${hit && hit.dx.toFixed(2)}, ${hit && hit.dz.toFixed(2)})`);
  const bld = await p.evaluate(async () => { const o = window.__outside, sl = (m) => new Promise((r) => setTimeout(r, m)), w = o.walker; Object.assign(w, { x: -40, z: 88, h: 0, vx: 0, vz: 0, sp: 0 }); o.input.go = 1; await sl(5000); o.input.go = 0; return w.z; });
  must(bld > 90 && bld < 95.2, `${tag} the city edge wall stops the character (z ${bld.toFixed(1)})`);
  // Navigation on foot: route, turn pill, a place prompt, E or tap opens it.
  await p.evaluate(() => { const o = window.__outside; Object.assign(o.walker, { x: -100, z: 29.5, h: Math.PI / 2, sp: 0 }); o.setWaypoint(0, 0, 1); });
  await p.waitForTimeout(500);
  const rt = await p.evaluate(() => window.__outside.routeInfo()), turn = await p.locator('[data-testid="outside-turn"]').textContent().catch(() => '');
  must(rt.wp && rt.total > 50 && /^(Turn|Arrive)/.test(turn) && (await p.locator('[data-testid="outside-route"]').isVisible()), `${tag} route and turn pill work on foot (${Math.round(rt.total)} m, "${turn}")`);
  await p.evaluate(() => window.__outside.clearWaypoint());
  await put(-88.5, 29.5, Math.PI / 2); await p.waitForTimeout(500);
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
  // Enter a parked car with F, then get out.
  const pk = await p.evaluate(() => window.__outside.vehicleInfo().find((v) => v.role === 'parked'));
  await put(pk.x - 2.6 * Math.cos(pk.h), pk.z + 2.6 * Math.sin(pk.h), pk.h); await p.waitForTimeout(400);
  console.log('INFO found after route', await p.locator('[data-testid="outside-found"]').textContent());
  must(await p.locator('[data-testid="outside-car"]').isVisible() && /get in/i.test(await p.locator('[data-testid="outside-car"]').textContent()), `${tag} a car prompt shows near a car: ${await p.locator('[data-testid="outside-car"]').textContent()}`);
  await carKey(p, touch); await p.waitForTimeout(300);
  must((await cinfo(p)).player.clip === 'Interact', `${tag} getting in plays Interact`);
  await p.waitForTimeout(1200); r = await ride(p);
  must(!r.onFoot && r.driven === 'parked' && !(await cinfo(p)).player.visible, `${tag} F takes the parked car and hides the character`);
  await shot('incar');
  const cs = await p.evaluate(() => { const s = window.__outside.state; return { x: s.x, z: s.z }; });
  await carKey(p, touch); await p.waitForTimeout(500); r = await ride(p);
  const w2 = await pos(), dd = Math.hypot(w2.x - cs.x, w2.z - cs.z);
  must(r.onFoot && dd > 1.3 && dd < 5 && (await cinfo(p)).player.visible, `${tag} F again gets out beside the car (${dd.toFixed(1)} m)`);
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
  const jk = await p.evaluate(async () => { const o = window.__outside, sl = (m) => new Promise((r) => setTimeout(r, m)); await sl(1500);
    const v = o.vehicleInfo().filter((q) => q.role === 'traffic' && Math.abs(q.x) < 100 && Math.abs(q.z) < 80)[0] || o.vehicleInfo().find((q) => q.role === 'traffic');
    Object.assign(o.walker, { x: v.x + Math.cos(v.h) * 2.6, z: v.z - Math.sin(v.h) * 2.6, h: v.h, sp: 0, vx: 0, vz: 0 }); return { x: v.x, z: v.z }; });
  await p.waitForTimeout(100);
  { const ct = await p.locator('[data-testid="outside-car"]').textContent().catch(() => ''); must(/take the car/i.test(ct), `${tag} a traffic car offers "Take the car" ("${ct}")`); }
  await carKey(p, touch);
  const seen = new Set(); let driver = null, d0 = 0;
  for (let n = 0; n < 30; n++) { await p.waitForTimeout(100); const pd = (await cinfo(p)).peds.find((q) => q.jack); if (pd) { driver = pd; seen.add(pd.clip); if (n === 8) await shot('carjack'); } }
  must(driver && seen.has('Wave'), `${tag} the driver steps out and waves (clips ${[...seen].join(',')})`);
  await p.waitForTimeout(1500);
  const veh = await p.evaluate(() => window.__outside.state), d1 = await cinfo(p), dr = d1.peds.find((q) => q.jack);
  must(dr && dr.clip === 'Run' && Math.hypot(dr.x - veh.x, dr.z - veh.z) > 4, `${tag} the driver runs away (clip ${dr && dr.clip}, ${dr && Math.hypot(dr.x - veh.x, dr.z - veh.z).toFixed(1)} m)`);
  let r = await ride(p); must(!r.onFoot && !(await cinfo(p)).player.visible, `${tag} the player now drives the taken car`);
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
async function run(tag, { w, h, touch, quality }) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch });
  const p = await ctx.newPage(); const errors = [], charReq = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('request', (r) => { if (r.url().includes('/outside/chars/')) charReq.push(r.url()); });
  await p.addInitScript((q) => { try { localStorage.setItem('v3:surface-override', 'scan'); localStorage.setItem('v3:seen-intro', '1'); sessionStorage.setItem('v3:arrival-seen', '1'); if (q) localStorage.setItem('v3:quality', q); } catch {} }, quality || null);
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
  if (touch) await p.locator('[data-testid="outside-intro-start"]').tap(); else await p.keyboard.press('Enter');
  await p.waitForTimeout(300);
  must(!(await p.locator('[data-testid="outside-intro"]').count()), `${tag} intro dismisses`);
  must(await p.evaluate(() => sessionStorage.getItem('v3:outside-intro') === '1'), `${tag} intro is remembered for the visit`);
  await p.waitForFunction(() => document.querySelector('[data-testid="outside"]')?.dataset.mode === 'drive', null, { timeout: 5000 });
  await footChecks(p, tag, touch, quality, shot, charReq);
  const x0 = await p.evaluate(() => window.__outside.state.x);
  if (touch) await p.locator('[aria-label="Go"]').dispatchEvent('pointerdown', { pointerId: 1, pointerType: 'touch' }); else await p.keyboard.down('ArrowUp');
  must(/found 0\/5/i.test(await p.locator('[data-testid="outside-found"]').textContent()), `${tag} counter starts at 0/5`);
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
  await flat(); await p.waitForTimeout(300);
  if (!touch) await p.keyboard.down('ArrowUp'); else await p.locator('[aria-label="Go"]').dispatchEvent('pointerdown', { pointerId: 2, pointerType: 'touch' });
  const stA = await p.evaluate(() => window.__outside.stats()); await p.waitForTimeout(2500); const stB = await p.evaluate(() => window.__outside.stats());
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
  if (!touch && quality) lampsBy[quality] = st1.lamps;
  must(st1.calls > 0 && st1.calls <= BASE_CALLS[tag] + CAP_ADD, `${tag} draw calls per frame ${st1.calls} (limit ${BASE_CALLS[tag] + CAP_ADD})`);
  if (!touch) await features(p, tag, shot);
  if (touch) await phoneMap(p, shot);
  if (quality === 'low') must(st1.lights === 0 && st1.beams === 0, `${tag} Low has no dynamic lights or beams`);
  if (!touch) {
    must(await p.locator('.gfx-gear').isVisible(), `${tag} graphics gear visible outside`);
    must(await p.evaluate(() => !!document.querySelector('#ask-wrap') || !!document.querySelector('#ask-pill-root')), `${tag} ask pill present`);
  }
  if (!quality) await playChecks(p, tag, touch, shot);
  await carjackChecks(p, tag, touch, shot);
  const homed = await placeChecks(p, tag, touch, !quality);
  if (homed) { /* Home already went back inside */ } else if (!touch && !quality) await p.keyboard.press('Escape'); else await p.locator('[data-testid="outside-back"]').click();
  await p.waitForFunction(() => !document.querySelector('[data-testid="outside"]'), null, { timeout: 5000 });
  await p.waitForTimeout(1500);
  must(await seated(), `${tag} back in the room, seated`);
  await shot('5-back');
  must(!errors.length, `${tag} no page errors ${errors.slice(0, 2)}`);
  await ctx.close();
}
await run('1440', { w: 1440, h: 900 });
await run('390', { w: 390, h: 844, touch: true });
await run('high', { w: 1440, h: 900, quality: 'high' });
await run('medium', { w: 1440, h: 900, quality: 'medium' });
await run('low', { w: 1440, h: 900, quality: 'low' });
await b.close();
console.log('PER-TIER', JSON.stringify(perTier));
if (lampsBy.low != null && lampsBy.medium != null) must(lampsBy.low < lampsBy.medium, `Low has fewer lamps than Medium (${lampsBy.low} vs ${lampsBy.medium})`);
console.log(failed ? `FAILED ${failed}` : 'ALL PASS');
process.exit(failed ? 1 : 0);
