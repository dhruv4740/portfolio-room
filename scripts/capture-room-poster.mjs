// Regenerates public/media/room-poster.jpg: the live room at reveal, start camera, no HUD, 1440 wide.
// Usage: BASE=http://localhost:5191 node scripts/capture-room-poster.mjs
import { chromium } from 'playwright';
import sharp from 'sharp';
import fs from 'fs';
const BASE = process.env.BASE || 'http://localhost:5191';
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })).newPage();
await p.addInitScript(() => { try { localStorage.setItem('v3:surface-override', 'scan'); localStorage.setItem('v3:seen-intro', '1'); localStorage.setItem('v3:perf-tier', 'high'); sessionStorage.setItem('v3:arrival-seen', '1'); } catch {} });
await p.goto(`${BASE}/room/?sky=night&weather=clear#/`);
await p.locator('[data-testid="room-overview"]').waitFor({ timeout: 90000 });
await p.waitForFunction(() => document.querySelector('.workspace-stage')?.dataset.roomRevealed === '1', null, { timeout: 90000 });
await p.waitForTimeout(6000);
await p.addStyleTag({ content: '.launchpad,#ask-pill-root,.mumbai-readout,.gfx-root,.workspace-marker,.escape-link,.scan-head,.room-load{display:none!important}' });
await p.waitForTimeout(500);
const png = await p.screenshot();
let out;
for (const q of [82, 76, 70, 64, 58]) { out = await sharp(png).resize(1440).jpeg({ quality: q, mozjpeg: true }).toBuffer(); if (out.length < 150 * 1024) { console.log('quality', q); break; } }
fs.writeFileSync('public/media/room-poster.jpg', out);
console.log('bytes', out.length);
await b.close();
