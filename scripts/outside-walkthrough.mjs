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
let failed = 0;
const must = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) failed++; };

// Map, waypoint, route, arrival. The car is placed or stepped along the route through __outside.state; the route, off-route and arrival logic run for real.
async function features(p, tag, shot) {
  const info = () => p.evaluate(() => window.__outside.routeInfo());
  const mapVisible = () => p.locator('[data-testid="outside-map"]').isVisible();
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
  const half = await follow(0.45); await p.waitForTimeout(300); await shot('7-route');
  must(half.ok && (await info()).remaining < half.total * 0.7, `${tag} remaining distance falls along the route`);
  await follow(2);
  await p.evaluate(() => { const s = window.__outside.state; s.vx = s.vz = 0; });
  await p.waitForTimeout(400);
  ri = await info(); must(ri.wp === null, `${tag} arrival clears the waypoint`);
  const card = p.locator('[data-testid="outside-card"]'); await card.waitFor({ timeout: 3000 });
  must(await card.isVisible() && (await card.locator('h2').textContent()).length > 3, `${tag} arrival shows the project card: ${await card.locator('h2').textContent()}`);
  must(!(await p.locator('[data-testid="outside-route"]').isVisible()), `${tag} route pill clears on arrival`);
  await shot('8-arrival');
  // District toast: drive into the plaza.
  await p.evaluate(() => { const s = window.__outside.state; s.x = 88.5; s.z = 0; s.vx = s.vz = 0; });
  await p.locator('[data-testid="outside-toast"]').waitFor({ timeout: 3000 });
  await p.waitForTimeout(500); await shot('9-toast');
  must(await p.locator('[data-testid="outside-toast"]').isVisible(), `${tag} district toast shows: ${await p.locator('[data-testid="outside-toast"]').textContent()}`);
  await p.waitForTimeout(2600);
  must(!(await p.locator('[data-testid="outside-toast"]').count()), `${tag} toast is gone after about 2.5 s`);
  // Off route: the route is rebuilt from the car's new position.
  await p.evaluate(() => { window.__outside.setWaypoint(0, 0, 1); });
  const r0 = await info();
  await p.evaluate(() => { const s = window.__outside.state; s.x = 118; s.z = 29.5; s.h = 0; s.vx = s.vz = 0; });
  await p.waitForTimeout(800);
  const r1 = await info(); must(Math.hypot(r1.pts[0].x - 118, r1.pts[0].z - 29.5) < 8 && Math.hypot(r0.pts[0].x - r1.pts[0].x, r0.pts[0].z - r1.pts[0].z) > 20, `${tag} route recomputes when the car leaves it`);
  await p.evaluate(() => window.__outside.clearWaypoint());
}
async function phoneMap(p, shot) {
  await p.locator('[data-testid="outside-minimap"]').tap(); await p.locator('[data-testid="outside-map"]').waitFor({ timeout: 3000 });
  must(true, '390 tapping the minimap opens the map');
  await p.locator('[data-testid="map-dest-1"]').tap(); await p.waitForTimeout(300);
  must(!!(await p.evaluate(() => window.__outside.routeInfo().wp)), '390 tapping a destination sets a route');
  await p.locator('[data-testid="outside-map-close"]').tap(); await p.waitForTimeout(500);
  must(!(await p.locator('[data-testid="outside-map"]').count()), '390 map closes');
  await p.evaluate(() => { const o = window.__outside, s = o.state; o.setWaypoint(0, 0, 1); s.x = 14; s.z = 88.5; s.h = Math.PI / 2; s.vx = s.vz = 0; });
  await p.locator('[data-testid="outside-card"]').waitFor({ timeout: 4000 }); await p.waitForTimeout(800); await shot('10-phone-route');
  const sel = { back: '[data-testid="outside-back"]', gear: '.gfx-gear', minimap: '[data-testid="outside-minimap"]', route: '[data-testid="outside-route"]', speed: '[data-testid="outside-speed"]', card: '[data-testid="outside-card"]', padL: '.outside-pad-l', padR: '.outside-pad-r', ask: '#ask-pill-root, #ask-wrap' };
  const bx = {}; for (const [k, q] of Object.entries(sel)) { const l = p.locator(q).first(); if (await l.count() && await l.isVisible()) bx[k] = await l.boundingBox(); }
  const names = Object.keys(bx), hit = (a, c) => a.x < c.x + c.width && a.x + a.width > c.x && a.y < c.y + c.height && a.y + a.height > c.y, bad = [];
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) if (hit(bx[names[i]], bx[names[j]])) bad.push(names[i] + '/' + names[j]);
  must(['card', 'speed', 'route', 'minimap', 'padL'].every((k) => bx[k]), '390 HUD pieces visible: ' + names.join(','));
  must(!bad.length, '390 no HUD overlaps (' + names.length + ' boxes) ' + bad.join(' '));
  must(!bx.ask, '390 Ask pill hidden while outside on touch');
  await p.evaluate(() => window.__outside.clearWaypoint());
}

async function run(tag, { w, h, touch, quality }) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch });
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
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
  const shot = (n) => p.screenshot({ path: `${OUT}/${tag}-${n}.png` });
  const seated = () => p.evaluate(() => { const r = document.querySelector('.scan-root')?.dataset; return r?.seated === 'true' && r?.overview === 'false'; });
  await p.locator('[data-launchpad-action="explore-room"]').click();
  await p.waitForFunction(() => document.querySelector('.scan-root')?.dataset.seated === 'true', null, { timeout: 15000 });
  await p.waitForTimeout(2500);
  await shot('1-seated');
  const marker = await p.locator('.workspace-marker[data-object="outside"]').evaluate((el) => ({ vis: getComputedStyle(el).visibility, text: el.textContent }));
  must(/Step outside/.test(marker.text), `${tag} Step outside marker exists (${marker.vis})`);
  await p.locator('.workspace-marker[data-object="outside"]').evaluate((el) => el.click());
  await p.locator('[data-testid="outside"]').waitFor({ timeout: 20000 });
  await p.waitForTimeout(3200);
  await shot('2-outside');
  must(await p.locator('[data-testid="outside-drive"]').isVisible(), `${tag} Drive prompt visible`);
  if (touch) await p.locator('[data-testid="outside-drive"]').tap(); else await p.keyboard.press('e');
  await p.waitForFunction(() => document.querySelector('[data-testid="outside"]')?.dataset.mode === 'drive', null, { timeout: 5000 });
  const x0 = await p.evaluate(() => window.__outside.state.x);
  if (touch) await p.locator('[aria-label="Go"]').dispatchEvent('pointerdown', { pointerId: 1, pointerType: 'touch' }); else await p.keyboard.down('ArrowUp');
  // Drive for 3 s, watching for the first sign card on the way past.
  let card = false;
  for (let i = 0; i < 60 && !card; i++) {
    await p.waitForTimeout(100);
    if (!card && await p.locator('[data-testid="outside-card"]').isVisible()) {
      card = true; await p.waitForTimeout(150); await shot('4-sign-card');
      const href = await p.locator('[data-testid="outside-card"] a').getAttribute('href');
      must(/^\/projects\/[a-z0-9-]+\/$/.test(href), `${tag} card link ${href}`);
    }
  }
  const x1 = await p.evaluate(() => window.__outside.state.x);
  must(x1 - x0 > 8, `${tag} car moved forward ${(x1 - x0).toFixed(1)} m in 3 s`);
  await shot('3-driving');
  must(card, `${tag} sign card shown`);
  if (touch) await p.locator('[aria-label="Go"]').dispatchEvent('pointerup', { pointerId: 1, pointerType: 'touch' }); else await p.keyboard.up('ArrowUp');
  // Minimap and HUD.
  const mm = p.locator('[data-testid="outside-minimap"]');
  must(await mm.isVisible(), `${tag} minimap visible`);
  const mbox = await mm.boundingBox();
  must(mbox && mbox.width >= (touch ? 100 : 160) && mbox.width <= 180, `${tag} minimap size ${mbox && Math.round(mbox.width)} px`);
  must(await p.evaluate(() => { const c = document.querySelector('[data-testid="outside-minimap"] canvas'), d = c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data; return d[3] > 0 && d[0] > 200; }), `${tag} minimap is drawn (player arrow)`);
  must(await p.locator('[data-testid="outside-speed"]').isVisible(), `${tag} speed shown`);
  const hintTxt = await p.locator('[data-testid="outside-map-hint"]').textContent().catch(() => '');
  must(touch ? /Tap the map/.test(hintTxt) : /Press M for the map/.test(hintTxt), `${tag} map hint "${hintTxt}"`);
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
  must(st1.calls > 0 && st1.calls < 400, `${tag} draw calls per frame ${st1.calls}`);
  if (!touch) await features(p, tag, shot);
  if (touch) await phoneMap(p, shot);
  if (quality === 'low') must(st1.lights === 0 && st1.beams === 0, `${tag} Low has no dynamic lights or beams`);
  if (!touch) {
    must(await p.locator('.gfx-gear').isVisible(), `${tag} graphics gear visible outside`);
    must(await p.evaluate(() => !!document.querySelector('#ask-wrap') || !!document.querySelector('#ask-pill-root')), `${tag} ask pill present`);
  }
  if (!touch && !quality) await p.keyboard.press('Escape'); else await p.locator('[data-testid="outside-back"]').click();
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
