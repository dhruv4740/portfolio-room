// Phone checks for the current site (390x844, touch). Run against a served build:
//   BASE=http://localhost:8788 GPU=1 node scripts/verify-mobile.mjs
// 1. / on a phone lands on /work, no sideways scroll.
// 2. /work: no sideways scroll, the Ask pill is on screen, headings are present.
// 3. /?room=phone opens the room instead of redirecting, and it reveals.
// No page errors anywhere. Exits 1 on any FAIL.
import { chromium } from 'playwright';

const BASE = process.env.BASE || 'http://localhost:4173';
const args = process.env.GPU ? ['--use-angle=d3d11', '--ignore-gpu-blocklist'] : [];
const browser = await chromium.launch({ channel: 'chromium', args });
let fails = 0;
const check = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? ` — ${info}` : ''}`); };

async function phonePage() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/api\.github\.com|open-meteo/.test(m.text())) errors.push(m.text().slice(0, 160)); });
  return { ctx, page, errors };
}
const overflowX = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

{
  const { ctx, page, errors } = await phonePage();
  await page.goto(`${BASE}/?notrack=1`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  const where = await page.evaluate(() => ({ path: location.pathname }));
  check('/ on a phone stays on the work page', where.path === '/', JSON.stringify(where));
  check('/ has no sideways scroll', (await overflowX(page)) <= 1, `${await overflowX(page)} px`);
  check('/ no page errors', !errors.length, errors.join(' | '));
  await ctx.close();
}

{
  const { ctx, page, errors } = await phonePage();
  await page.goto(`${BASE}/?notrack=1`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  check('/work has no sideways scroll', (await overflowX(page)) <= 1, `${await overflowX(page)} px`);
  // The pill stays hidden until the visitor scrolls past the opening screen.
  await page.evaluate(() => window.scrollTo(0, window.innerHeight * 1.5));
  await page.waitForTimeout(800);
  const pill = await page.evaluate(() => { const el = document.querySelector('#ask-pill'); const r = el?.getBoundingClientRect(); return r && { shown: el.checkVisibility({ visibilityProperty: true, opacityProperty: true }), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), vw: innerWidth }; });
  check('/work Ask pill is on screen', !!pill && pill.shown && pill.bottom <= 844 && pill.top >= 0 && pill.left >= 0 && pill.right <= pill.vw, JSON.stringify(pill));
  const h2 = await page.locator('main h2').count();
  check('/work has section headings', h2 >= 3, `${h2} h2`);
  await page.screenshot({ path: 'scripts/shots/mobile.png' });
  check('/work no page errors', !errors.length, errors.join(' | '));
  await ctx.close();
}

{
  const { ctx, page, errors } = await phonePage();
  await page.goto(`${BASE}/room/?room=phone&notrack=1`);
  await page.waitForTimeout(1500);
  check('/?room=phone stays on the room', page.url().includes('/room/'), page.url().replace(BASE, ''));
  const revealed = await page.locator('.workspace-stage[data-room-revealed="1"]').waitFor({ timeout: 60000 }).then(() => true, () => false);
  check('/?room=phone reveals the room', revealed);
  check('/?room=phone no page errors', !errors.length, errors.join(' | '));
  await ctx.close();
}

// A phone held sideways (844x390), a narrow tablet and a small phone.
async function sized(path, width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.addInitScript(() => { sessionStorage.setItem('v3:arrival-seen', '1'); localStorage.setItem('v3:surface-override', 'scan'); });
  await page.goto(BASE + path);
  return { ctx, page };
}
const rect = (page, sel) => page.evaluate((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }, sel);
const apart = (a, c) => !a || !c || !c.w || a.r <= c.x || c.r <= a.x || a.b <= c.y || c.b <= a.y;
{
  const { ctx, page } = await sized('/?demo=focuslock&notrack=1', 844, 390);
  await page.locator('.ps-nav').waitFor();
  await page.waitForTimeout(800);
  const screen = await rect(page, '.phone-screen');
  check('sideways demo: phone uses the height', screen.h >= 360, `${Math.round(screen.h)} px`);
  const top = await rect(page, '.fl-appbar'), bar = await rect(page, '.fl-nav'), nav = await rect(page, '.ps-nav');
  check('sideways demo: FocusLock content has room', bar.y - top.b >= 60, `${Math.round(bar.y - top.b)} px`);
  check('sideways demo: Back/Home on screen', nav.b <= 390);
  await page.getByRole('button', { name: 'Phone home' }).tap();
  await page.waitForTimeout(600);
  const date = await rect(page, '.ps-date'), grid = await rect(page, '.ps-apps-grid');
  check('sideways demo: phone home icons sit under the date', grid.y >= date.b - 1);
  await ctx.close();
}
for (const [width, height] of [[844, 390], [768, 1024]]) {
  const { ctx, page } = await sized('/room/?room=phone&notrack=1', width, height);
  await page.locator('#ask-wrap').waitFor({ timeout: 60000 });
  await page.waitForTimeout(3000);
  const pill = await rect(page, '#ask-wrap'), cards = await rect(page, '.launchpad-choices'), link = await rect(page, '.launchpad-resume');
  check(`${width}x${height} room: Ask pill clear of the cards`, !!cards && apart(pill, cards) && apart(pill, link));
  check(`${width}x${height} room: Résumé link is 44px tall`, link.h >= 43.5, `${Math.round(link.h)} px`);
  await ctx.close();
}
{
  const { ctx, page } = await sized('/room/?room=phone&notrack=1#/phone/expense', 667, 375);
  await page.locator('.link-card-go').tap({ timeout: 60000 }); // touch shows a card before opening the app
  await page.locator('.ps-nav').waitFor({ timeout: 60000 });
  await page.waitForTimeout(1500);
  const screen = await rect(page, '.phone-screen'), back = await rect(page, '.escape-link');
  check('667x375 room phone: link clear of the phone', apart(screen, back), JSON.stringify([screen, back]));
  await ctx.close();
}
{
  const { ctx, page } = await sized('/?notrack=1', 768, 1024);
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.scrollTo(0, 1600));
  await page.waitForTimeout(800);
  for (const sel of ['.w-pin .h-btn', '.w-pin .h-link', '.w-pin-name']) {
    const ok = await page.evaluate((s) => { const el = document.querySelector(s); const r = el.getBoundingClientRect(); const y = r.top + r.height / 2; return [y - 21.5, y + 21.5].every((at) => el.contains(document.elementFromPoint(r.left + r.width / 2, at))); }, sel);
    check(`home pinned bar: ${sel} takes a 44px tap`, ok);
  }
  await ctx.close();
}
{
  const { ctx, page } = await sized('/?demo=fraud&notrack=1', 360, 740);
  const menu = page.frameLocator('.work-demo-frame').getByRole('button', { name: 'Menu' });
  const box = await menu.boundingBox({ timeout: 30000 }).catch(() => null);
  check('F-Shield menu button is 44px', !!box && box.width >= 43.5 && box.height >= 43.5, JSON.stringify(box));
  await ctx.close();
}

{ // DarkSentinel: the first start button shows without scrolling.
  const { ctx, page } = await sized('/?demo=darksentinel&notrack=1', 390, 844);
  const start = page.frameLocator('.work-demo-frame').getByRole('button', { name: 'Launch Automated Mode' });
  await start.waitFor({ timeout: 30000 }).catch(() => {});
  // Styles may still be loading: measuring earlier catches the bare browser button.
  await (await (await page.$('.work-demo-frame'))?.contentFrame())?.waitForLoadState('load');
  const box = await start.boundingBox({ timeout: 30000 }).catch(() => null);
  check('DarkSentinel start button on the first screen', !!box && box.y + box.height <= 844, JSON.stringify(box));
  await ctx.close();
}

{ // The city map at tablet width keeps its list on screen.
  const { ctx, page } = await sized('/room/?room=phone&notrack=1', 768, 1024);
  await page.locator('[data-launchpad-action="explore-room"]').tap({ timeout: 60000 });
  await page.getByTestId('go-outside').tap({ timeout: 30000 });
  await page.getByTestId('outside').waitFor({ timeout: 60000 });
  await page.getByRole('button', { name: 'Play anyway' }).tap({ timeout: 30000 });
  await page.getByRole('button', { name: 'Step out' }).tap({ timeout: 30000 });
  await page.getByRole('button', { name: 'Skip' }).tap({ timeout: 8000 }).catch(() => {});
  await page.locator('.outside-mini').tap({ timeout: 30000 });
  const side = await rect(page, '.outside-map-side'), close = await rect(page, '[data-testid="outside-map-close"]');
  check('768x1024 city map: Close on screen', !!close && close.y >= 0 && close.b <= 1024, JSON.stringify(close));
  check('768x1024 city map: list on screen', !!side && side.x >= 0 && side.r <= 768, JSON.stringify(side));
  await ctx.close();
}

await browser.close();
console.log(fails ? `${fails} FAIL` : 'all passed');
process.exit(fails ? 1 : 0);
