// Screenshots for the outside landmarks and places: two landmarks from the road, the full map, a place prompt, and the routed phone HUD.
//   GPU=1 BASE=http://localhost:4173 node scripts/outside-places-shots.mjs [outDir] [landmarkIdxA landmarkIdxB]
import { chromium } from 'playwright';
import fs from 'fs';
const BASE = process.env.BASE || 'http://localhost:4173';
const OUT = process.argv[2] || 'shots/outside-places';
const PICK = (process.argv[3] || '1,2').split(',').map(Number);
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ channel: 'chromium', args: process.env.GPU ? ['--use-angle=d3d11', '--ignore-gpu-blocklist'] : [] });
async function enter(w, h, touch) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch });
  const p = await ctx.newPage();
  await p.addInitScript(() => { try { localStorage.setItem('v3:surface-override', 'scan'); localStorage.setItem('v3:seen-intro', '1'); sessionStorage.setItem('v3:arrival-seen', '1'); } catch {} });
  await p.goto(touch ? `${BASE}/room/?room=phone#/` : `${BASE}/room/#/`);
  await p.locator('[data-testid="room-overview"]').waitFor({ timeout: 90000 });
  await p.waitForFunction(() => document.querySelector('.workspace-stage')?.dataset.roomRevealed === '1', null, { timeout: 90000 });
  await p.waitForTimeout(2000);
  await p.locator('[data-launchpad-action="explore-room"]').click();
  await p.waitForFunction(() => document.querySelector('.scan-root')?.dataset.seated === 'true', null, { timeout: 15000 });
  await p.waitForTimeout(1500);
  await p.locator('.workspace-marker[data-object="outside"]').evaluate((el) => el.click());
  await p.locator('[data-testid="outside"]').waitFor({ timeout: 20000 });
  await p.waitForTimeout(3200);
  if (touch) await p.locator('[data-testid="outside-intro-start"]').tap(); else await p.keyboard.press('Enter');
  await p.waitForFunction(() => document.querySelector('[data-testid="outside"]')?.dataset.mode === 'drive', null, { timeout: 5000 });
  return p;
}
async function run(tag, w, h, touch) {
  const p = await enter(w, h, touch), shot = (n) => p.screenshot({ path: `${OUT}/${tag}-${n}.png` });
  // Landmark from the road: park on the road in front of the plaza, facing in.
  for (const k of PICK) {
    await p.evaluate((k) => { const D = window.__outside.landmarkInfo().landmarks[k], s = window.__outside.state; const f = { 0: [29.5, 88.5], 1: [-88.5, -29.5], 2: [29.5, -88.5], 3: [59, 0], 4: [-59, 59] }[k]; const sx = k < 3 ? (f[0] > 0 ? -38 : 38) : 0, sz = k < 3 ? 0 : (f[1] > 0 ? -38 : 38); s.x = f[0] + sx; s.z = f[1] + sz; s.h = Math.atan2(D.x - s.x, D.z - s.z); s.vx = s.vz = 0; }, k);
    await p.waitForTimeout(2200); await shot(`landmark-${k}`);
  }
  // A place prompt.
  await p.evaluate(() => { const s = window.__outside.state; s.x = -29.5; s.z = -29.5; s.h = Math.PI / 2; s.vx = s.vz = 0; });
  await p.waitForTimeout(2000); await shot('place-prompt');
  const pl = await p.evaluate(() => window.__outside.landmarkInfo().places);
  for (const q of pl) {
    await p.evaluate((q) => { const s = window.__outside.state, c = { resume: [-88.5, 29.5], post: [-29.5, -29.5], ask: [-29.5, 29.5], garage: [29.5, -29.5], home: [4, 92.3] }[q.id]; s.x = c[0]; s.z = c[1]; s.h = Math.atan2(q.x - c[0], q.z - c[1]); s.vx = s.vz = 0; }, q);
    await p.waitForTimeout(1800); await shot(`place-${q.id}`);
  }
  // The full map.
  await p.evaluate(() => { const s = window.__outside.state; s.x = -10; s.z = 92; s.h = Math.PI / 2; s.vx = s.vz = 0; });
  if (touch) await p.locator('[data-testid="outside-minimap"]').tap(); else await p.keyboard.press('m');
  await p.locator('[data-testid="outside-map"]').waitFor(); await p.waitForTimeout(600); await shot('map');
  if (touch) { await p.locator('[data-testid="map-place-garage"]').scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await shot('map-list'); }
  if (touch) { await p.locator('[data-testid="map-place-ask"]').tap(); await p.waitForTimeout(300); await p.locator('[data-testid="outside-map-close"]').tap(); }
  else { await p.locator('[data-testid="map-place-ask"]').click(); await p.keyboard.press('m'); }
  await p.waitForTimeout(1500); await shot('routed');
  await p.close();
}
await run('1440', 1440, 900, false);
await run('390', 390, 844, true);
await b.close();
