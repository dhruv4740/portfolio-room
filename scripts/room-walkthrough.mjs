// The 12-step walkthrough checklist from docs/ROOM-SPEC.md, automated.
//   BASE=http://localhost:4173 node scripts/room-walkthrough.mjs [outDir]
// Real GPU channel; perf tier is left on Auto except step 11. Exit 1 if any step fails.
import { chromium } from 'playwright';
import fs from 'fs';
const BASE = process.env.BASE || 'http://localhost:4173';
const OUT = process.argv[2] || 'C:/dev/projects/portfolio-room/.claude/shots/overnight-1202';
fs.mkdirSync(OUT, { recursive: true });
const ARGS = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-gpu-shader-disk-cache'];
const results = [];
const b = await chromium.launch({ channel: 'chromium', args: ARGS });

async function newPage(opts = {}) {
  const phone = !!opts.phone;
  const ctx = await b.newContext({ viewport: phone ? { width: 375, height: 812 } : { width: 1440, height: 900 }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone });
  const p = await ctx.newPage();
  p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message));
  await p.addInitScript(() => { try { localStorage.setItem('v3:surface-override', 'scan'); localStorage.setItem('v3:seen-intro', '1'); sessionStorage.setItem('v3:arrival-seen', '1'); } catch {} });
  return p;
}
async function toStart(p, qs = '') {
  await p.goto(`${BASE}/room/${qs}#/`);
  await p.locator('[data-testid="room-overview"]').waitFor({ timeout: 90000 });
  await p.waitForFunction(() => document.querySelector('.workspace-stage')?.dataset.roomRevealed === '1', null, { timeout: 90000 });
  await p.waitForTimeout(2500);
}
const root = (p, k) => p.evaluate((k) => document.querySelector('.scan-root')?.dataset[k], k);
const stage = (p, k) => p.evaluate((k) => document.querySelector('.workspace-stage')?.dataset[k], k);
const waitRoot = (p, k, v, t = 15000) => p.waitForFunction(([k, v]) => document.querySelector('.scan-root')?.dataset[k] === v, [k, v], { timeout: t });
const waitStage = (p, k, v, t = 15000) => p.waitForFunction(([k, v]) => document.querySelector('.workspace-stage')?.dataset[k] === v, [k, v], { timeout: t });
const marker = (p, o) => p.locator(`.workspace-marker[data-object="${o}"]`).evaluate((el) => el.click());
const shot = (p, n, name) => { const f = `${OUT}/walk-${String(n).padStart(2, '0')}-${name}.png`; return p.screenshot({ path: f }).then(() => f); };
const sit = async (p) => { await p.locator('[data-launchpad-action="explore-room"]').click(); await waitRoot(p, 'seated', 'true'); await p.waitForTimeout(2500); };
const isSeated = async (p) => (await root(p, 'seated')) === 'true' && (await root(p, 'overview')) === 'false';
const overlaps = (p) => p.evaluate(() => {
  const sels = ['.launchpad h1', '.launchpad-line', '.launchpad-sit', '.launchpad-secondary > *', '.launchpad-pending', '.tour-caption', '.tour-end', '#ask-wrap', '.seat-exit', '.gfx-gear', '.mumbai-readout', '.escape-link', '.room-load'];
  const els = [];
  for (const s of sels) for (const el of document.querySelectorAll(s)) { const r = el.getBoundingClientRect(); if (r.width > 1 && r.height > 1 && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) els.push({ s, r }); }
  const hits = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i].r, c = els[j].r; if (a.left < c.right - .5 && c.left < a.right - .5 && a.top < c.bottom - .5 && c.top < a.bottom - .5) hits.push(`${els[i].s} x ${els[j].s}`); }
  return { n: els.length, hits };
});
const step = async (n, name, fn) => {
  const rec = { n, name, ok: false, notes: [], shot: '', bad: false };
  try { await fn(rec); rec.ok = !rec.bad; } catch (e) { rec.notes.push('ERROR ' + String(e.message).split('\n')[0]); }
  results.push(rec); console.log(`${rec.ok ? 'PASS' : 'FAIL'} ${n} ${name} ${rec.notes.join(' | ')}`);
};
const must = (rec, cond, msg) => { if (!cond) { rec.notes.push('x ' + msg); rec.bad = true; } return !!cond; };
const startAgain = async (t) => { await t.reload(); await t.locator('[data-testid="room-overview"]').waitFor({ timeout: 90000 }); await t.waitForFunction(() => document.querySelector('.workspace-stage')?.dataset.roomRevealed === '1', null, { timeout: 90000 }); await t.waitForTimeout(2000); };

const p = await newPage();
await toStart(p);
await step(1, 'start-1440', async (rec) => {
  const vis = await p.evaluate(() => ['.launchpad h1', '.launchpad-line', '[data-launchpad-action="explore-room"]', '[data-launchpad-action="tour"]', '.launchpad-secondary a'].map((s) => !!document.querySelector(s)?.checkVisibility()));
  must(rec, vis.every(Boolean), 'start text/buttons visible ' + vis);
  const o = await overlaps(p); must(rec, !o.hits.length, 'overlap ' + o.hits);
  const hid = await p.evaluate(() => { const lp = document.querySelector('.launchpad-block').getBoundingClientRect(); return [...document.querySelectorAll('.workspace-marker:not(.workspace-sit)')].filter((m) => m.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })).filter((m) => { const r = m.querySelector('.workspace-marker-dot')?.getBoundingClientRect(); return r && r.left < lp.right && r.right > lp.left && r.top < lp.bottom && r.bottom > lp.top; }).map((m) => m.dataset.object); });
  must(rec, !hid.length, 'block covers dots ' + hid);
  rec.shot = await shot(p, 1, 'start-1440x900');
});
await step(2, 'sit-and-look', async (rec) => {
  await sit(p);
  must(rec, (await root(p, 'seated')) === 'true', 'seated');
  const a = await p.screenshot();
  await p.mouse.move(720, 450); await p.mouse.down(); await p.mouse.move(520, 420, { steps: 12 }); await p.mouse.up(); await p.waitForTimeout(1200);
  const c = await p.screenshot();
  must(rec, !a.equals(c), 'view changed after drag');
  rec.shot = await shot(p, 2, 'seated-look');
});
await step(3, 'ask-keyboard', async (rec) => {
  await p.keyboard.type('what did you build at blink', { delay: 40 }); await p.keyboard.press('Enter');
  const f = p.frameLocator('[data-testid="dhruv-os-frame"]');
  await f.locator('.ask-box').waitFor({ timeout: 20000, state: 'attached' });
  await p.waitForTimeout(3500);
  const st = await f.locator('body').evaluate(() => { const w = document.querySelector('.ask-box')?.closest('.os-window'); const t = document.querySelector('.ask-thread'); return { max: !!w?.classList.contains('maximized'), thread: (t?.innerText || '').toLowerCase() }; });
  must(rec, st.max, 'Ask maximised');
  must(rec, st.thread.includes('blink'), 'question sent ' + JSON.stringify(st.thread.slice(0, 80)));
  rec.notes.push(/could not reach/.test(st.thread) ? 'answers: "Could not reach the server" locally (no /api) -> NEEDS-PREVIEW' : 'answer: ' + st.thread.slice(0, 60));
  rec.shot = await shot(p, 3, 'ask-maximised');
});
await step(4, 'escape-to-seated', async (rec) => {
  await p.keyboard.press('Escape'); await p.waitForTimeout(1500);
  must(rec, await isSeated(p), 'seated after Escape from live monitor');
  await marker(p, 'monitor'); await waitRoot(p, 'entranceState', 'inside', 20000); await p.waitForTimeout(1500);
  await shot(p, 4, 'monitor-inside');
  await p.keyboard.press('Escape'); await waitRoot(p, 'entranceState', 'room', 20000); await p.waitForTimeout(1500);
  must(rec, await isSeated(p), 'seated after leaving monitor');
  rec.shot = await shot(p, 4, 'escape-seated');
});
await step(5, 'phone', async (rec) => {
  await marker(p, 'phone'); await waitStage(p, 'phoneState', 'zoomed', 20000); await p.waitForTimeout(1500);
  const h = await p.evaluate(() => { const r = document.querySelector('.phone-screen')?.getBoundingClientRect(); return r ? r.height / innerHeight : 0; });
  rec.notes.push('phone demo overlay height / viewport = ' + h.toFixed(2) + ' (live demo overlay; 3D hold is ~half)');
  must(rec, h > 0.35, 'phone screen visible');
  await shot(p, 5, 'phone-up');
  const icon = p.locator('.phone-screen [data-app]').first();
  if (await icon.count()) await icon.click({ timeout: 5000 }); else { rec.notes.push('no icon selector; used phone:open-app event'); await p.evaluate(() => window.dispatchEvent(new CustomEvent('phone:open-app', { detail: { app: 'focuslock' } }))); }
  await p.waitForTimeout(2500);
  must(rec, !!(await p.evaluate(() => document.querySelector('.phone-screen')?.dataset.app)), 'an app opened');
  rec.shot = await shot(p, 5, 'phone-app');
  for (let i = 0; i < 3 && (await stage(p, 'phoneState')) !== 'desk'; i++) { await p.keyboard.press('Escape'); await waitStage(p, 'phoneState', 'desk', 6000).catch(() => {}); }
  must(rec, (await stage(p, 'phoneState')) === 'desk', 'phone back on desk');
  must(rec, await isSeated(p), 'still seated after phone back');
  await shot(p, 5, 'phone-back');
});
for (const [n, id, st, nm] of [[6, 'resume', 'resume-reading', 'resume'], [7, 'award', 'award-reading', 'awards']]) {
  await step(n, nm, async (rec) => {
    await marker(p, id); await waitStage(p, 'actionState', st, 20000); await p.waitForTimeout(2000);
    rec.shot = await shot(p, n, `${nm}-up`);
    await p.keyboard.press('Escape'); await waitStage(p, 'actionState', 'idle', 20000); await p.waitForTimeout(1200);
    must(rec, await isSeated(p), 'seated after back');
    await shot(p, n, `${nm}-back`);
  });
}
await step(8, 'lamp-blinds', async (rec) => {
  for (const [id, key] of [['lamp', 'lampOn'], ['blinds', 'blindsOpen']]) {
    const before = await stage(p, key); await marker(p, id);
    await p.waitForFunction(([k, v]) => document.querySelector('.workspace-stage')?.dataset[k] !== v, [key, before], { timeout: 15000 }).catch(() => {});
    const after = await stage(p, key); must(rec, after !== before && after !== undefined, `${id} toggled ${before}->${after}`);
    await p.waitForTimeout(1800); rec.shot = await shot(p, 8, `${id}-toggled`);
    await waitStage(p, 'actionState', 'idle', 15000).catch(() => {});
  }
  must(rec, await isSeated(p), 'still seated');
});
await p.context().close();

await step(9, 'tour-full', async (rec) => {
  const t = await newPage(); await toStart(t);
  await t.locator('[data-launchpad-action="tour"]').click();
  await t.locator('[data-testid="tour-caption"]').waitFor({ timeout: 30000 });
  for (let i = 0; i < 8; i++) {
    if (await t.locator('[data-testid="tour-end"]').count()) break;
    await t.waitForTimeout(2500); await shot(t, 9, `tour-step${i + 1}`);
    await t.getByLabel('Next step').click({ timeout: 8000 }).catch(() => {});
  }
  await t.locator('[data-testid="tour-end"]').waitFor({ timeout: 30000 });
  rec.shot = await shot(t, 9, 'tour-end');
  await t.locator('.tour-close').click(); await t.waitForTimeout(3500);
  must(rec, await isSeated(t), 'seated after closing at end');
  await shot(t, 9, 'tour-closed-seated');
  await startAgain(t);
  await t.locator('[data-launchpad-action="tour"]').click(); await t.locator('[data-testid="tour-caption"]').waitFor({ timeout: 30000 }); await t.waitForTimeout(2500);
  await t.keyboard.press('Escape'); await t.waitForTimeout(3000);
  must(rec, await isSeated(t), 'seated after Escape mid-tour');
  await startAgain(t);
  await t.locator('[data-launchpad-action="tour"]').click(); await t.locator('[data-testid="tour-caption"]').waitFor({ timeout: 30000 }); await t.waitForTimeout(2500);
  await t.getByLabel('Exit tour').click(); await t.waitForTimeout(3000);
  must(rec, await isSeated(t), 'seated after close button mid-tour');
  await t.context().close();
});

await step(10, 'phone-375', async (rec) => {
  const m = await newPage({ phone: true }); await toStart(m);
  const o = await overlaps(m); must(rec, !o.hits.length, 'start overlap ' + o.hits);
  const blk = await m.evaluate(() => { const r = document.querySelector('.launchpad-block').getBoundingClientRect(); return { atBottom: r.bottom > innerHeight * 0.8 && r.top > innerHeight * 0.4, other: [...document.querySelectorAll('body *')].filter((e) => !e.closest('.launchpad, .workspace-stage, #root-hidden') && e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && /^(BUTTON|A|P|H1|H2|SECTION|ASIDE)$/.test(e.tagName) && e.getBoundingClientRect().width > 1).map((e) => e.className || e.tagName) }; });
  must(rec, blk.atBottom, 'start block at the bottom');
  rec.notes.push('other visible UI at start: ' + (blk.other.join(',') || 'none'));
  await shot(m, 10, 'start-375x812');
  await m.locator('[data-launchpad-action="tour"]').click(); await m.locator('[data-testid="tour-caption"]').waitFor({ timeout: 30000 });
  for (let i = 0; i < 8; i++) {
    await m.waitForTimeout(2500);
    const cards = await m.locator('.tour-caption, .tour-welcome, .tour-end, .link-card').evaluateAll((els) => els.filter((e) => e.checkVisibility()).length);
    must(rec, cards === 1, `one card at step ${i + 1}: ${cards}`);
    const askShown = await m.evaluate(() => { const e = document.querySelector('#ask-pill-root'); return !!e && e.checkVisibility(); });
    must(rec, !askShown, `Ask hidden at tour step ${i + 1}`);
    const ov = await overlaps(m); must(rec, !ov.hits.length, `overlap step ${i + 1}: ${ov.hits}`);
    if (i === 0 || i === 4) rec.shot = await shot(m, 10, `tour-step${i + 1}`);
    if (await m.locator('[data-testid="tour-end"]').count()) break;
    await m.getByLabel('Next step').click({ timeout: 8000 }).catch(() => {});
  }
  await m.context().close();
});

await step(11, 'perfTier-low', async (rec) => {
  const l = await newPage(); await toStart(l, '?perfTier=low');
  await sit(l);
  await marker(l, 'monitor'); await waitRoot(l, 'entranceState', 'inside', 20000); await l.keyboard.press('Escape'); await waitRoot(l, 'entranceState', 'room', 20000);
  must(rec, await isSeated(l), 'usable: sit, monitor, back');
  must(rec, !l.errors.length, 'page errors ' + l.errors.join(';'));
  rec.shot = await shot(l, 11, 'perf-low'); await l.context().close();
});

let cold = null;
await step(12, 'cold-load', async (rec) => {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const c = await ctx.newPage(); const cdp = await ctx.newCDPSession(c);
  await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 20, downloadThroughput: 50e6 / 8, uploadThroughput: 20e6 / 8 });
  const reqs = new Map(); const fin = [];
  cdp.on('Network.requestWillBeSent', (e) => reqs.set(e.requestId, { url: e.request.url }));
  cdp.on('Network.loadingFinished', (e) => { const r = reqs.get(e.requestId); if (r) fin.push({ url: r.url, bytes: e.encodedDataLength, wall: Date.now() }); });
  await c.addInitScript(() => {
    try { localStorage.setItem('v3:surface-override', 'scan'); } catch {}
    window.__t = {};
    window.addEventListener('workspace:revealed', () => { window.__t.reveal = performance.now(); window.__t.revealWall = Date.now(); });
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') window.__t.fcp = e.startTime; }).observe({ type: 'paint', buffered: true }); } catch {}
    try { new PerformanceObserver((l) => { const e = l.getEntries().at(-1); window.__t.lcp = e.startTime; window.__t.lcpEl = e.url || e.element?.tagName || ''; }).observe({ type: 'largest-contentful-paint', buffered: true }); } catch {}
  });
  await c.goto(`${BASE}/room/#/`, { waitUntil: 'commit' });
  await c.waitForFunction(() => window.__t?.reveal, null, { timeout: 120000 });
  await c.waitForTimeout(300);
  const t = await c.evaluate(() => { const poster = performance.getEntriesByType('resource').find((r) => /room-poster/.test(r.name)); return { ...window.__t, posterEnd: poster?.responseEnd ?? null }; });
  const before = fin.filter((f) => f.wall <= t.revealWall + 5);
  const bytes = before.reduce((s, f) => s + f.bytes, 0);
  const paint = Math.max(t.fcp ?? 0, t.posterEnd ?? 0) || null; // poster is a CSS background: painted once it has arrived and the first paint happened
  cold = { totalBytesBeforeReveal: bytes, totalMB: +(bytes / 1048576).toFixed(2), requests: before.length, posterResponseEndMs: t.posterEnd && Math.round(t.posterEnd), fcpMs: t.fcp && Math.round(t.fcp), lcpMs: t.lcp && Math.round(t.lcp), lcpEl: t.lcpEl, revealMs: Math.round(t.reveal) };
  rec.notes.push(JSON.stringify(cold));
  const stillOk = paint != null && paint <= 1000, sizeOk = bytes < 2.5 * 1048576;
  rec.notes.push(`budget: still<=1s ${stillOk ? 'ok' : 'OVER'} (${Math.round(paint)} ms); <2.5MB ${sizeOk ? 'ok' : 'OVER'} (${cold.totalMB} MB)`);
  must(rec, stillOk, 'still image within 1 s'); must(rec, sizeOk, 'under 2.5 MB before interactive');
  rec.shot = await shot(c, 12, 'cold-revealed'); await ctx.close();
});
await b.close();
fs.writeFileSync(`${OUT}/walk-results.json`, JSON.stringify({ results, cold }, null, 1));
const fails = results.filter((r) => !r.ok);
console.log(fails.length ? `FAIL ${fails.map((r) => r.n).join(',')}` : 'ALL PASS');
process.exit(fails.length ? 1 : 0);
