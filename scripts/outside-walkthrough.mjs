// Step outside -> drive -> sign card -> back to the room, at 1440x900 and 390x844, plus frame time on High and Low.
//   BASE=http://localhost:4173 node scripts/outside-walkthrough.mjs [outDir]
import { chromium } from 'playwright';
import fs from 'fs';
const BASE = process.env.BASE || 'http://localhost:4173';
const OUT = process.argv[2] || 'C:/dev/projects/portfolio-room/.claude/shots/overnight-1202';
fs.mkdirSync(OUT, { recursive: true });
const ARGS = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-gpu-shader-disk-cache'];
const b = await chromium.launch({ channel: 'chromium', args: ARGS });
let failed = 0;
const must = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) failed++; };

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
  await p.goto(`${BASE}/room/#/`);
  await p.locator('[data-testid="room-overview"]').waitFor({ timeout: 90000 });
  await p.waitForFunction(() => document.querySelector('.workspace-stage')?.dataset.roomRevealed === '1', null, { timeout: 90000 });
  await p.waitForTimeout(2500);
  const shot = (n) => p.screenshot({ path: `${OUT}/outside3-${tag}-${n}.png` });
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
  for (let i = 0; i < 30; i++) {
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
  // Frame time: drive for 4 more seconds from a fresh count.
  const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const d0 = await p.evaluate(() => ({ ...window.__draws }));
  const st0 = await p.evaluate(() => window.__outside.stats());
  if (!touch) { await p.keyboard.down('ArrowUp'); await p.keyboard.down('ArrowLeft'); }
  await p.waitForTimeout(4000);
  if (!touch) { await p.keyboard.up('ArrowLeft'); await p.keyboard.up('ArrowUp'); }
  const st1 = await p.evaluate(() => window.__outside.stats());
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const d1 = await p.evaluate(() => ({ ...window.__draws }));
  console.log(`INFO ${tag} draw calls in 4 s: room=${d1.room - d0.room} outside=${d1.outside - d0.outside}`);
  must(d1.room - d0.room === 0, `${tag} room renders nothing while outside`);
  console.log(`INFO ${tag} level=${st1.level} pr=${st1.pixelRatio} lamps=${st1.lamps} lights=${st1.lights} avgFrameMs(cpu x4)=${((st1.ms - st0.ms) / (st1.frames - st0.frames)).toFixed(2)} frames=${st1.frames - st0.frames} renderCallMs=${((st1.rms - st0.rms) / (st1.frames - st0.frames)).toFixed(2)}`);
  if (quality === 'low') must(st1.lights === 0, `${tag} Low has no dynamic lights`);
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
console.log(failed ? `FAILED ${failed}` : 'ALL PASS');
process.exit(failed ? 1 : 0);
