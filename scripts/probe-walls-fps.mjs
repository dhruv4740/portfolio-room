// Side-wall screenshots from the orbit view, and frame-time samples while the
// camera is moving (orbit drag) and while seated.
import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://localhost:4173';
const b = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.addInitScript(() => { localStorage.setItem('v3:surface-override', 'scan'); localStorage.setItem('v3:seen-intro', '1'); });
await p.goto(BASE + '/?sky=night'); await p.waitForTimeout(3000);
const sample = ms => p.evaluate(ms => new Promise(res => {
  const times = []; let last = performance.now(); const end = last + ms;
  const tick = t => { times.push(t - last); last = t; if (t < end) requestAnimationFrame(tick); else res(times); };
  requestAnimationFrame(tick);
}), ms);
const stats = t => { const s = [...t].sort((a, b) => a - b); const avg = t.reduce((a, b) => a + b, 0) / t.length; return { frames: t.length, avgFps: +(1000 / avg).toFixed(1), p95ms: +s[Math.floor(s.length * 0.95)].toFixed(1) }; };
const drag = async (dx, steps = 40) => { await p.mouse.move(720, 450); await p.mouse.down(); for (let i = 0; i < steps; i++) { await p.mouse.move(720 + dx * i / steps, 450); await p.waitForTimeout(16); } await p.mouse.up(); };
await p.screenshot({ path: 'scripts/shots/probe-orbit-home.png' });
const dragSample = sample(1200); await drag(500); console.log('orbit drag', stats(await dragSample));
await p.waitForTimeout(800); await p.screenshot({ path: 'scripts/shots/probe-orbit-left.png' });
await drag(-1000, 60); await p.waitForTimeout(800); await p.screenshot({ path: 'scripts/shots/probe-orbit-right.png' });
await p.locator('[data-object="chair"]').click(); await p.waitForTimeout(2500);
console.log('seated idle', stats(await sample(1500)));
const seatDrag = sample(1200); await drag(400); console.log('seated look drag', stats(await seatDrag));
await b.close();
