// Seated side-wall screenshots, and rendered-frame cadence for slow vs fast
// look drags and during the coffee animation. Cadence here counts only frames
// the stage actually rendered (wrapped renderer.render), like the HUD does.
import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://localhost:4173';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.addInitScript(() => { localStorage.setItem('v3:surface-override', 'scan'); localStorage.setItem('v3:seen-intro', '1'); localStorage.setItem('v3:test', '1'); });
await p.goto(BASE + '/?sky=night'); await p.waitForTimeout(2500);
await p.locator('[data-object="chair"]').click(); await p.waitForTimeout(2500);
// Count rAF callbacks that ran a render, via the governor's recordFrame.
await p.evaluate(() => { const g = window.__perfGovernor; const orig = g.recordFrame.bind(g); window.__renders = []; g.recordFrame = (ms, now) => { window.__renders.push({ now, ms }); return orig(ms, now); }; });
const cadence = async label => {
  const r = await p.evaluate(() => { const v = window.__renders; window.__renders = []; return v; });
  const d = []; for (let i = 1; i < r.length; i++) d.push(r[i].now - r[i - 1].now);
  const avg = d.length ? d.reduce((a, c) => a + c, 0) / d.length : 0;
  const cpu = r.length ? r.reduce((a, c) => a + c.ms, 0) / r.length : 0;
  const hud = await p.locator('text=/FPS/').first().innerText().catch(() => '');
  console.log(label, { renders: r.length, hudLikeFps: avg ? +(1000 / avg).toFixed(1) : null, avgGapMs: +avg.toFixed(1), cpuMs: +cpu.toFixed(2), hud });
};
const canvas = await p.locator('.workspace-stage canvas').boundingBox();
const cx = canvas.x + canvas.width / 2, cy = canvas.y + canvas.height / 2;
async function look(dx, steps, gapMs) { await p.mouse.move(cx, cy); await p.mouse.down(); for (let i = 1; i <= steps; i++) { await p.mouse.move(cx + dx * i / steps, cy); await p.waitForTimeout(gapMs); } await p.mouse.up(); }
await p.evaluate(() => { window.__renders = []; });
await look(-500, 30, 16); await cadence('fast drag (16ms events)');
await p.waitForTimeout(1200); await p.screenshot({ path: 'scripts/shots/probe-seated-left.png' });
await p.evaluate(() => { window.__renders = []; });
await look(1000, 20, 60); await cadence('slow drag (60ms events)');
await p.waitForTimeout(1200); await p.screenshot({ path: 'scripts/shots/probe-seated-right.png' });
await look(-500, 10, 16); await p.waitForTimeout(1200);
await p.evaluate(() => { window.__renders = []; });
await p.getByRole('button', { name: 'COFFEE', exact: true }).click(); await p.waitForTimeout(4600); await cadence('coffee animation');
console.log('pixelRatio', await p.evaluate(() => window.__perfGovernor.getStats()));
await b.close();
