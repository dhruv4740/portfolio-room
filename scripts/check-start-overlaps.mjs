// Start-view and phone-layout check. Usage: BASE=http://localhost:5191 node scripts/check-start-overlaps.mjs [outDir] [tag]
// For each viewport it visits Start, Seated, Tour step 1 and a mid step, screenshots each, and fails if any two
// visible HUD elements' bounding rects intersect.
import { chromium } from 'playwright';
import fs from 'fs';
const BASE = process.env.BASE || 'http://localhost:5191';
const OUT = process.argv[2] || 'shots'; const TAG = process.argv[3] || 'start';
fs.mkdirSync(OUT, { recursive: true });
const sizes = [[1440, 900], [1366, 768], [1024, 640], [800, 600], [390, 844], [375, 812]];
const HUD = ['.launchpad h1', '.launchpad-line', '.launchpad-choices > *', '.launchpad-resume', '.launchpad-pending', '.tour-welcome', '.tour-caption', '.tour-end',
  '#ask-wrap', '.seat-exit', '.gfx-gear', '.gfx-panel', '.scan-hint', '.link-card', '.escape-link', '.room-load', '.arrival-cue', '.scan-head .scan-id', '.scan-head nav',
  '.workspace-marker', '.workspace-stage[data-type-hint="1"]::before'];
const collect = () => {
  const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1 && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight; };
  const sels = JSON.parse(document.body.dataset.hudSels);
  const out = [];
  for (const sel of sels) {
    if (sel.includes('::before')) continue;
    for (const el of document.querySelectorAll(sel)) {
      if (el.closest('#ask-pill-root') && sel !== '#ask-wrap') continue;
      if (!vis(el)) continue;
      const r = el.getBoundingClientRect();
      out.push({ sel, text: (el.textContent || '').trim().slice(0, 24), l: r.left, t: r.top, r: r.right, b: r.bottom });
    }
  }
  return out;
};
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
let fails = 0;
for (const [w, h] of sizes) {
  const phone = w < 500;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: phone, isMobile: phone });
  const p = await ctx.newPage();
  await p.addInitScript(() => { try { localStorage.setItem('v3:surface-override', 'scan'); localStorage.setItem('v3:seen-intro', '1'); localStorage.setItem('v3:perf-tier', 'high'); sessionStorage.setItem('v3:arrival-seen', '1'); } catch {} });
  const check = async (state) => {
    await p.evaluate((s) => { document.body.dataset.hudSels = s; }, JSON.stringify(HUD));
    const els = await p.evaluate(collect);
    const hits = [];
    for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
      const a = els[i], c = els[j];
      if (a.sel === '.workspace-marker' && c.sel === '.workspace-marker') continue;
      if (a.l < c.r - 0.5 && c.l < a.r - 0.5 && a.t < c.b - 0.5 && c.t < a.b - 0.5) hits.push(`${a.sel}"${a.text}" x ${c.sel}"${c.text}"`);
    }
    await p.screenshot({ path: `${OUT}/${TAG}-${w}x${h}-${state}.png` });
    console.log(`${w}x${h} ${state}: ${els.length} elements, ${hits.length ? 'OVERLAP ' + hits.join(' | ') : 'ok'}`);
    fails += hits.length;
  };
  await p.goto(`${BASE}/room/#/`);
  await p.locator('[data-testid="room-overview"]').waitFor({ timeout: 90000 });
  await p.waitForFunction(() => document.querySelector('.workspace-stage')?.dataset.roomRevealed === '1', null, { timeout: 90000 });
  await p.waitForTimeout(4000);
  await check('start');
  await p.locator('[data-launchpad-action="explore-room"]').click();
  await p.waitForTimeout(6000);
  await check('seated');
  await p.goto(`${BASE}/room/#/`); await p.reload();
  await p.locator('[data-testid="room-overview"]').waitFor({ timeout: 90000 });
  await p.waitForFunction(() => document.querySelector('.workspace-stage')?.dataset.roomRevealed === '1', null, { timeout: 90000 });
  await p.waitForTimeout(3000);
  // Tour from Start. No pause: the caption is checked as a visitor sees it.
  await p.locator('[data-launchpad-action="tour"]').click();
  await p.locator('[data-testid="tour-caption"]').waitFor({ timeout: 30000 });
  await p.waitForTimeout(1500);
  const cards = await p.locator('.tour-caption, .tour-welcome, .tour-end, .link-card').evaluateAll((els) => els.filter((e) => e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })).length);
  if (cards !== 1) { console.log(`${w}x${h}: ${cards} tour cards visible (want 1)`); fails++; }
  await check('tour-step1');
  await p.getByLabel('Next step').click(); await p.waitForTimeout(7000);
  await check('tour-mid');
  await p.getByLabel('Next step').click(); await p.getByLabel('Next step').click(); await p.getByLabel('Next step').click(); await p.waitForTimeout(7000);
  await check('tour-phone');
  // ?tour link: welcome card with a countdown over the Start view.
  await p.goto(`${BASE}/room/?tour=1#/`);
  await p.locator('[data-testid="tour-welcome"]').waitFor({ timeout: 90000 });
  await p.waitForTimeout(800);
  await check('welcome');
  await ctx.close();
}
await b.close();
console.log(fails ? `FAIL ${fails}` : 'PASS');
process.exit(fails ? 1 : 0);
