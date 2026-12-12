// Seated view at known head turns (±60°, 180°) and rendered-frame counts for
// look drags and hand animations. Prints every result line.
import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://localhost:4173';
const TAG = process.env.TAG || 'head';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errors = []; p.on('pageerror', e => errors.push(e.message));
await p.addInitScript(() => { localStorage.setItem('v3:surface-override', 'scan'); localStorage.setItem('v3:seen-intro', '1'); sessionStorage.setItem('v3:controls', 'open'); });
await p.goto(BASE + '/?sky=night'); await p.waitForTimeout(2500);
await p.locator('[data-object="chair"]').click(); await p.waitForTimeout(2500);
await p.evaluate(() => {
  const g = window.__perfGovernor; const orig = g.recordFrame.bind(g); window.__renders = 0; window.__cpu = 0;
  g.recordFrame = (ms, now) => { window.__renders++; window.__cpu += ms; return orig(ms, now); };
});
const renders = () => p.evaluate(() => { const n = window.__renders, c = window.__cpu; window.__renders = 0; window.__cpu = 0; return `${n} renders, ${n ? (c / n).toFixed(1) : '-'} ms cpu/frame`; });
const canvas = await p.locator('.workspace-stage canvas').boundingBox();
const cx = canvas.x + canvas.width / 2, cy = canvas.y + canvas.height / 2;
// 0.005 rad per px in pointerMove: 210px ≈ 60°.
async function look(dx, steps, gapMs) {
  await p.mouse.move(cx, cy); await p.mouse.down();
  for (let i = 1; i <= steps; i++) { await p.mouse.move(cx + dx * i / steps, cy); await p.waitForTimeout(gapMs); }
  await p.mouse.up();
}
await renders();
let t = Date.now(); await look(-210, 20, 16); console.log(TAG, 'fast look 20 events/16ms', { renders: await renders(), ms: Date.now() - t });
await p.waitForTimeout(600); await p.screenshot({ path: `scripts/shots/probe2-${TAG}-left60.png` });
t = Date.now(); await look(420, 10, 80); console.log(TAG, 'slow look 10 events/80ms', { renders: await renders(), ms: Date.now() - t });
await p.waitForTimeout(600); await p.screenshot({ path: `scripts/shots/probe2-${TAG}-right60.png` });
await look(418, 20, 16); await p.waitForTimeout(600); await p.screenshot({ path: `scripts/shots/probe2-${TAG}-back.png` });
await look(-628, 30, 16); await p.waitForTimeout(1500); await renders();
for (const name of ['COFFEE', 'PHONE']) {
  t = Date.now(); await p.getByRole('button', { name, exact: true }).click();
  await p.waitForTimeout(2000);
  console.log(TAG, `${name} first 2s`, { renders: await renders(), ms: Date.now() - t, state: await p.locator('.workspace-stage').evaluate(e => ({ a: e.dataset.actionState, ph: e.dataset.phoneState })) });
  // Escape with nothing held stands up, so only press it while something is still out.
  await p.waitForTimeout(3000);
  if (await p.locator('.workspace-stage').evaluate(e => e.dataset.actionState !== 'idle' || e.dataset.phoneState === 'zoomed')) await p.keyboard.press('Escape');
  await p.waitForTimeout(2500); await renders();
}
console.log(TAG, 'errors', errors);
await b.close();
