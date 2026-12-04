// Home hero layout + theme check. Serves dist on :4179, shoots light/dark at desktop and phone, asserts layout and toggle.
// Run: npm run build && node scripts/shot-home-theme.mjs
import { spawn, execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const PORT = 4179, BASE = `http://localhost:${PORT}`, OUT = 'shots/home-dark';
mkdirSync(OUT, { recursive: true });
const srv = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { shell: true, stdio: 'ignore' });
console.log('preview shell pid', srv.pid);
let fails = 0;
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) fails++; };
const listenerPid = () => { try { const m = execSync('netstat -ano -p tcp').toString().split(/\r?\n/).find((l) => l.includes(':' + PORT + ' ') && l.includes('LISTENING')); return m ? m.trim().split(/\s+/).pop() : null; } catch { return null; } };
let pid = null;
const stop = () => { for (const id of new Set([pid, String(srv.pid)])) { if (id) try { execSync(`taskkill /PID ${id} /T /F`, { stdio: 'ignore' }); } catch {} } };

try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + '/')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
  pid = listenerPid(); console.log('preview listener pid', pid);
  const b = await chromium.launch();
  const rect = (p, sel) => p.evaluate((s) => { const e = [...document.querySelectorAll(s)].find((x) => x.offsetParent); if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, width: r.width, left: r.left }; }, sel);
  const specs = [
    ['desktop', { viewport: { width: 1440, height: 900 } }],
    ['phone', { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
  ];
  for (const [name, opts] of specs) {
    for (const scheme of ['light', 'dark']) {
      const ctx = await b.newContext({ ...opts, colorScheme: scheme });
      const p = await ctx.newPage();
      await p.goto(BASE + '/'); await p.waitForSelector('.h-actions'); await p.waitForTimeout(1200);
      ok(await p.evaluate(() => document.documentElement.dataset.theme) === scheme, `${name} ${scheme}: system setting applied`);
      if (name === 'phone') await p.evaluate(() => document.querySelector('.w-root').classList.add('w-root--room')); // headless GPU fails phoneCanRoom; force the card to show
      await p.screenshot({ path: `${OUT}/${name}-${scheme}.png` });
      if (scheme === 'light') {
        const r = await rect(p, '.h-btn--p.h-btn, .h-actions .h-btn--p'), e = await rect(p, '.h-actions .h-btn--s'), c = await rect(p, '.h-actions .h-room');
        const ask = await rect(p, '.h-glow'), h1 = await rect(p, '.h-name');
        console.log(name, JSON.stringify({ r, e, c, ask, h1 }));
        if (name === 'desktop') {
          ok(Math.abs(r.top - e.top) <= 4 && Math.abs(r.top - c.top) <= 4, 'desktop: Resume, Email, 3D card tops within 4px');
          ok(ask.bottom <= r.top - 24, `desktop: Ask card ends ${ask.bottom.toFixed(1)} above the action row ${r.top.toFixed(1)}`);
          ok(Math.abs((c.left + c.width) - (ask.left + ask.width)) <= 2, 'desktop: 3D card right edge matches Ask card');
        } else {
          const cw = 412 - 40;
          ok(c.top > r.bottom, 'phone: 3D card below Resume');
          ok(Math.abs(r.top - e.top) <= 4, 'phone: Resume and Email share a row');
          ok(c.width >= 0.9 * cw, `phone: card width ${c.width.toFixed(0)} >= 90% of ${cw}`);
          ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'phone: no horizontal overflow');
        }
      }
      if (name === 'desktop' && scheme === 'light') {
        const tog = p.locator('.h-theme:not(.h-theme--pin)');
        ok(await tog.getAttribute('aria-label') === 'Switch to dark mode', 'toggle label (light)');
        await tog.click();
        ok(await p.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'toggle switches to dark');
        ok(await tog.getAttribute('aria-label') === 'Switch to light mode', 'toggle label (dark)');
        await p.reload(); await p.waitForSelector('.h-actions');
        ok(await p.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'dark persists after reload (override beats light system)');
        ok(await p.evaluate(() => localStorage.getItem('v3:theme')) === 'dark', 'v3:theme saved');
        await p.evaluate(() => scrollTo(0, 1400)); await p.waitForTimeout(500);
        await p.screenshot({ path: `${OUT}/desktop-dark-scrolled.png` });
        await p.locator('.w-pin .h-theme').click();
        ok(await p.evaluate(() => document.documentElement.dataset.theme) === 'light', 'pinned header toggle switches back to light');
      }
      await ctx.close();
    }
  }
  await b.close();
} finally { stop(); }
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
