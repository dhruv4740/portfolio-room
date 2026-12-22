// Back / Home / Exit behaves the same everywhere. GPU=1 BASE=http://localhost:8799 node scripts/verify-back.mjs
import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://localhost:8799';
const SHOTS = 'tmp-measure/back';
const b = await chromium.launch(process.env.GPU === '1' ? { channel: 'chromium', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] } : {});
let total = 0, failed = 0;
const record = (name, ok, detail = '') => { total++; if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); };
const until = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 8000 }).then(() => true, () => false);
async function open(path, size = { width: 1440, height: 900 }) {
  const ctx = await b.newContext({ viewport: size });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => { sessionStorage.setItem('v3:arrival-seen', '1'); localStorage.setItem('v3:surface-override', 'scan'); });
  await p.goto(BASE + path);
  return { p, ctx, errors };
}
const app = (p, id) => until(p, (id) => document.querySelector('.phone-screen')?.dataset.app === id, id);
const tab = (p, t) => until(p, (t) => document.querySelector('.phone-screen')?.dataset.flTab === t, t);
const shown = (p, text) => p.locator('.phone-screen .ps-full-app.is-active').getByText(text, { exact: true }).first().waitFor({ timeout: 8000 }).then(() => true, () => false);
const gone = (p, sel) => p.locator(sel).waitFor({ state: 'detached', timeout: 8000 }).then(() => true, () => false);
const active = (p) => p.locator('.phone-screen .ps-full-app.is-active');

// One level deep, then what each Back press must show before the phone home screen.
const APPS = {
  focuslock: {
    deep: (p) => p.locator('.fl-nav-item[data-tab="settings"]').click(),
    steps: [['dashboard tab', (p) => tab(p, 'dashboard')]],
  },
  expense: {
    deep: async (p) => { await active(p).getByRole('button', { name: 'Transactions', exact: true }).click(); await active(p).getByRole('button', { name: 'Filter', exact: true }).click(); },
    steps: [
      ['dialog closed', (p) => until(p, () => !document.querySelector('.phone-screen .ps-full-app.is-active [role="dialog"]'))],
      ['dashboard', (p) => shown(p, 'Daily Spend')],
    ],
  },
  basketproof: {
    deep: (p) => active(p).getByRole('button', { name: 'Lists', exact: true }).click(),
    steps: [['app home', (p) => shown(p, 'Shop by category')]],
  },
  blackout: {
    deep: (p) => active(p).getByRole('button', { name: 'Start black screen' }).click(),
    steps: [['screen uncovered', (p) => until(p, () => document.querySelector('[data-testid="blackout-app"]')?.dataset.black === 'false')]],
  },
  contact: {
    deep: (p) => active(p).getByRole('button', { name: 'Answer' }).click(),
    steps: [['ringing again', (p) => shown(p, 'INCOMING')]],
  },
};

async function walk(p, id, how, label, closed) {
  const press = () => (how === 'Back' ? p.getByRole('button', { name: 'Back', exact: true }).click() : p.keyboard.press('Escape'));
  await APPS[id].deep(p);
  for (const [name, check] of APPS[id].steps) { await press(); record(`${label} ${how}: ${name}`, await check(p) && await app(p, id)); }
  await press(); record(`${label} ${how}: phone home`, await app(p, 'home'));
  await press(); record(`${label} ${how}: closed`, await closed(p));
}

const TITLES = { focuslock: 'FocusLock', expense: 'Expense', basketproof: 'BasketProof', blackout: 'Blackout' };
async function tryIt(p, title) {
  const buttons = p.getByRole('button', { name: 'Try it', exact: true });
  await buttons.first().waitFor({ timeout: 30000 });
  for (let i = 0; i < await buttons.count(); i++) {
    await buttons.nth(i).click();
    const heading = p.locator('.work-demo-title');
    await heading.waitFor();
    if ((await heading.textContent()).includes(title)) return true;
    await p.getByRole('button', { name: '← Back to portfolio' }).click();
    await gone(p, '[data-testid="work-demo"]');
  }
  return false;
}

for (const how of ['Back', 'Escape']) {
  for (const id of Object.keys(TITLES)) {
    const { p, ctx, errors } = await open('/');
    record(`home ${id} opens`, await tryIt(p, TITLES[id]));
    if (id === 'focuslock') await p.getByRole('button', { name: 'Android app' }).click();
    record(`home ${id} on screen`, await app(p, id));
    await walk(p, id, how, `home ${id}`, (p) => gone(p, '[data-testid="work-demo"]'));
    record(`home ${id} ${how}: no page errors, still on /`, !errors.length && new URL(p.url()).pathname === '/', errors.join('; '));
    await ctx.close();
  }
  for (const id of Object.keys(APPS)) {
    const { p, ctx, errors } = await open(`/room/#/phone/${id}`);
    await p.waitForFunction((id) => document.querySelector('.phone-screen')?.dataset.app === id && document.querySelector('.phone-screen')?.dataset.phoneMode !== 'projected' && !!document.querySelector('.ps-nav'), id, { timeout: 60000 });
    await p.waitForTimeout(500);
    await walk(p, id, how, `room ${id}`, (p) => until(p, () => document.querySelector('.phone-presentation')?.dataset.phoneMode === 'projected'));
    record(`room ${id} ${how}: no page errors`, !errors.length, errors.join('; '));
    await ctx.close();
  }
}

{ // FocusLock web demo: Escape inside the frame, its own close button, browser Back, double close.
  const { p, ctx } = await open('/');
  const panel = '[data-testid="work-demo"]';
  const web = async () => {
    await tryIt(p, 'FocusLock');
    await p.getByRole('button', { name: 'Windows app' }).click();
    const frame = p.frameLocator('.work-demo-frame');
    await frame.locator('body').waitFor();
    await p.waitForFunction(() => document.querySelector('.work-demo-wait')?.textContent === '');
    return frame;
  };
  let frame = await web();
  await p.screenshot({ path: `${SHOTS}/demo-panel.png` });
  await frame.locator('body').click({ position: { x: 300, y: 300 } });
  await p.keyboard.press('Escape');
  record('Escape inside the web demo closes the panel', await gone(p, panel));
  frame = await web();
  await frame.locator('body').evaluate(() => window.parent.postMessage({ source: 'dhruvOS', type: 'app-close' }, location.origin));
  record('the demo\'s own close message closes the panel', await gone(p, panel));
  frame = await web();
  await frame.locator('body').evaluate((body) => body.insertAdjacentHTML('beforeend', '<div id="t" role="dialog" style="position:fixed;inset:0">dialog</div>'));
  await frame.locator('#t').click();
  await p.keyboard.press('Escape');
  await p.waitForTimeout(500);
  record('Escape with a dialog open in the demo leaves the panel', await p.locator(panel).count() === 1);
  await frame.locator('#t').evaluate((el) => el.remove());
  await frame.locator('body').click({ position: { x: 300, y: 300 } });
  await p.keyboard.press('Escape');
  record('and the next Escape closes it', await gone(p, panel));
  await web();
  await p.goBack();
  record('browser Back closes the panel', await gone(p, panel) && new URL(p.url()).pathname === '/');
  await web();
  await p.getByRole('button', { name: '← Back to portfolio' }).evaluate((el) => { el.click(); el.click(); });
  await p.waitForTimeout(600);
  record('double close stays on the site', await gone(p, panel) && p.url().startsWith(BASE));
  await ctx.close();
}

// FocusLock's friction and locked screens go back to the phone home, then close.
for (const [screen, width, height] of [['friction', 390, 660], ['locked', 390, 660]]) {
  for (const how of ['Back', 'Escape']) {
    const { p, ctx } = await open('/room/#/phone/focuslock', { width, height });
    await p.locator('.ps-nav').waitFor({ timeout: 60000 });
    await p.waitForTimeout(500);
    if (screen === 'locked') {
      await p.locator('.fl-nav-item[data-tab="rules"]').click();
      await p.locator('.fl-toggle-row').filter({ hasText: 'Hard block after limit' }).locator('.fl-switch').click();
    }
    await p.getByRole('button', { name: 'Phone home', exact: true }).click();
    await p.locator('.phone-screen .ps-app').click();
    record(`${screen} ${how}: shown`, await app(p, screen));
    const clear = await p.evaluate((s) => document.querySelector(s).getBoundingClientRect().bottom <= document.querySelector('.ps-nav').getBoundingClientRect().top + 1, screen === 'locked' ? '.ps-lock' : '.fl-friction-root');
    record(`${screen} ${how}: ends above the buttons`, clear);
    await p.screenshot({ path: `${SHOTS}/${screen}.png` });
    const press = () => (how === 'Back' ? p.getByRole('button', { name: 'Back', exact: true }).click() : p.keyboard.press('Escape'));
    await press(); record(`${screen} ${how}: phone home`, await app(p, 'home'));
    await press(); record(`${screen} ${how}: closed`, await until(p, () => document.querySelector('.phone-presentation')?.dataset.phoneMode === 'projected'));
    await ctx.close();
  }
}

// NEW TAB sits at the right edge, and the front door (first visit) leaves the link clear.
for (const [width, height] of [[1440, 900], [1280, 720], [1024, 768], [390, 844]]) {
  const size = `${width}x${height}`;
  const { p, ctx } = await open('/', { width, height });
  await tryIt(p, 'FocusLock');
  const gap = await p.evaluate(() => document.querySelector('.work-demo-head').getBoundingClientRect().right - document.querySelector('.work-demo-actions').getBoundingClientRect().right);
  record(`${size} demo header actions are on the right`, gap < 24, `${Math.round(gap)}px`);
  await p.screenshot({ path: `${SHOTS}/head-${size}.png` });
  await ctx.close();
  const first = await b.newContext({ viewport: { width, height } });
  const q = await first.newPage();
  await q.addInitScript(() => localStorage.setItem('v3:surface-override', 'scan'));
  await q.goto(`${BASE}/room/`);
  await q.locator('#fd-room').waitFor({ timeout: 8000 }).catch(() => {});
  const clear = await q.evaluate(() => {
    const a = document.querySelector('.escape-link').getBoundingClientRect();
    const name = document.querySelector('#front-door .fd-name')?.getBoundingClientRect();
    return !!a.width && (!name || name.top >= a.bottom || name.left >= a.right);
  });
  record(`${size} front door leaves the link clear`, clear);
  await q.screenshot({ path: `${SHOTS}/door-${size}.png` });
  await first.close();
}

// The exits are visible and overlap nothing at the four sizes.
for (const [width, height] of [[1440, 900], [1280, 720], [1024, 768], [390, 844]]) {
  const size = `${width}x${height}`;
  const boxes = (p, selectors) => p.evaluate((selectors) => selectors.map((s) => {
    const el = document.querySelector(s); if (!el) return null;
    const r = el.getBoundingClientRect(); return r.width && getComputedStyle(el).visibility !== 'hidden' ? { x: r.x, y: r.y, r: r.right, b: r.bottom } : null;
  }), selectors);
  const hit = (a, c) => a && c && a.x < c.r && c.x < a.r && a.y < c.b && c.y < a.b;
  {
    const { p, ctx } = await open('/room/', { width, height });
    await p.waitForTimeout(1500);
    const link = p.getByRole('link', { name: '← Back to portfolio' });
    record(`${size} room opening screen links to /`, await link.isVisible() && await link.getAttribute('href') === '/');
    await p.screenshot({ path: `${SHOTS}/room-front-${size}.png` });
    const enter = p.locator('#fd-room');
    if (await enter.isVisible()) await enter.click();
    await p.locator('#front-door').waitFor({ state: 'detached', timeout: 60000 }).catch(() => {});
    await p.waitForTimeout(2500);
    record(`${size} room links to / after entering`, await link.isVisible());
    await p.screenshot({ path: `${SHOTS}/room-${size}.png` });
    await ctx.close();
  }
  {
    const { p, ctx } = await open('/room/#/phone/expense', { width, height });
    await p.waitForFunction(() => document.querySelector('.ps-nav'), null, { timeout: 60000 });
    await p.waitForTimeout(800);
    const [link, exit, screen, heading] = await boxes(p, ['.escape-link', '[data-phone-stage-control="exit"]', '.phone-screen', '.phone-stage-heading']);
    record(`${size} phone: link and exit clear of the phone and heading`, !!link && !!exit && ![screen, heading, exit].some((c) => hit(link, c)) && !hit(exit, screen) && !hit(heading, screen));
    await p.screenshot({ path: `${SHOTS}/phone-${size}.png` });
    await ctx.close();
  }
  {
    const { p, ctx } = await open('/room/#/os/projects', { width, height });
    await p.waitForFunction(() => document.querySelector('.scan-root')?.dataset.entranceState === 'inside', null, { timeout: 60000 });
    await p.waitForTimeout(2500);
    const [link, exit, frame, title] = await boxes(p, ['.escape-link', '.os-screen-back', '.os-screen-viewport', '.os-screen-title']);
    record(`${size} monitor: link and exit clear of the screen and title`, !!link && !!exit && ![frame, title, exit].some((c) => hit(link, c)) && !hit(exit, frame));
    await p.screenshot({ path: `${SHOTS}/monitor-${size}.png` });
    await ctx.close();
  }
}

for (const [width, height] of [[1440, 900], [390, 844], [390, 660]]) {
  const { p, ctx } = await open('/', { width, height });
  await tryIt(p, 'FocusLock');
  const android = p.getByRole('button', { name: 'Android app' });
  if (await android.count() && await android.getAttribute('aria-pressed') !== 'true') await android.click();
  await p.locator('.ps-nav').waitFor();
  await p.waitForTimeout(800);
  const box = await p.locator('.ps-nav').boundingBox();
  record(`${width}x${height} home demo: phone buttons on screen`, !!box && box.y + box.height <= height);
  await p.screenshot({ path: `${SHOTS}/home-phone-${width}x${height}.png` });
  await ctx.close();
}

// "Try it" on a project page: /?demo=<id> opens the panel and every exit returns where the visitor came from.
const PAGES = { focuslock: 'focuslock', expense: 'expense-tracker', basket: 'basketproof', blackout: 'blackout', darksentinel: 'darksentinel', crisiswatch: 'crisiswatch', fraud: 'fraud' };
{
  const panel = '[data-testid="work-demo"]';
  const slugs = (await (await fetch(`${BASE}/sitemap.xml`)).text()).match(/\/projects\/[^<\/]+\//g);
  const linked = [];
  for (const path of slugs) {
    const id = (await (await fetch(BASE + path)).text()).match(/href="\/\?demo=([a-z0-9]+)">Try it</)?.[1];
    if (id) linked.push([id, path]);
  }
  record('the seven demo projects have "Try it"', linked.map(([id]) => id).sort().join() === Object.keys(PAGES).sort().join(), linked.map(([id]) => id).join());
  for (const [id, path] of linked) {
    const { p, ctx, errors } = await open(path);
    const go = async () => { await p.getByRole('link', { name: 'Try it', exact: true }).click(); await p.locator(panel).waitFor({ timeout: 30000 }); };
    const returned = () => p.waitForURL(BASE + path, { timeout: 8000 }).then(() => true, () => false);
    await go();
    record(`?demo=${id} opens, URL cleaned`, new URL(p.url()).search === '' && (await p.locator(panel).getAttribute('aria-label')).includes('live demo'));
    // Move around inside a web demo first: its own history entries must not swallow the exit.
    const frame = await p.locator('.work-demo-frame').count() ? p.frameLocator('.work-demo-frame') : null;
    if (frame) {
      await p.waitForFunction(() => document.querySelector('.work-demo-wait')?.textContent === '', null, { timeout: 30000 });
      await p.waitForTimeout(1500);
      const links = frame.locator('nav a, nav button, aside a, aside button');
      for (let i = 1; i < Math.min(4, await links.count()); i++) await links.nth(i).click({ timeout: 2000 }).catch(() => {});
      await p.waitForTimeout(500);
    }
    await p.getByRole('button', { name: '← Back to project page' }).click();
    record(`?demo=${id} exit returns to the project page`, await returned(), p.url());
    await go();
    await p.goBack();
    record(`?demo=${id} browser Back returns to the project page`, await returned(), p.url());
    record(`?demo=${id} no page errors`, !errors.length, errors.join('; '));
    await ctx.close();
  }
  const { p, ctx } = await open('/?demo=blackout');
  await p.locator(panel).waitFor({ timeout: 30000 });
  await p.getByRole('button', { name: '← Back to portfolio' }).click();
  record('direct ?demo= visit closes to home', await gone(p, panel) && p.url() === `${BASE}/`);
  await p.goto(`${BASE}/?demo=blackout`);
  await p.locator(panel).waitFor({ timeout: 30000 });
  await p.reload();
  await p.waitForTimeout(800);
  record('reload drops the panel and Try it still closes', await tryIt(p, 'Blackout'));
  await p.getByRole('button', { name: '← Back to portfolio' }).click();
  record('... closed', await gone(p, panel) && p.url() === `${BASE}/`);
  await p.goto(`${BASE}/?demo=constructor`);
  await p.waitForTimeout(1500);
  record('unknown demo id opens nothing and is cleaned', await p.locator(panel).count() === 0 && p.url() === `${BASE}/`);
  await ctx.close();
}

// Keyboard: Tab stays on the open demo and the trigger gets focus back.
for (const name of ['Blackout', 'Fact or Cap']) {
  const { p, ctx } = await open('/');
  const trigger = p.getByRole('article').filter({ hasText: name }).getByRole('button', { name: 'Try it' });
  const btn = (await trigger.count()) ? trigger.first() : p.locator('a', { hasText: name }).first().locator('xpath=following::button[normalize-space()="Try it"][1]');
  await btn.focus();
  await p.keyboard.press('Enter');
  await p.locator('[data-testid="work-demo"]').waitFor();
  await p.waitForTimeout(1500);
  const out = new Set();
  for (let i = 0; i < 45; i++) {
    await p.keyboard.press('Tab');
    const stray = await p.evaluate(() => { const el = document.activeElement; return el && el !== document.body && !el.closest('.work-demo') ? el.outerHTML.slice(0, 90) : ''; });
    if (stray) out.add(stray);
  }
  record(`keyboard: Tab never reaches the page behind the ${name} demo`, !out.size, [...out].join(' | '));
  await p.getByRole('button', { name: '← Back to portfolio' }).focus();
  await p.keyboard.press('Enter');
  await gone(p, '[data-testid="work-demo"]');
  record(`keyboard: focus returns to ${name} "Try it"`, await until(p, () => document.activeElement?.textContent === 'Try it' && !document.querySelector('.w-wrap')?.closest('[inert]')));
  await ctx.close();
}

{ // Keyboard in the room: every way out puts focus back on the button that opened it.
  const { p, ctx } = await open('/room/');
  await p.locator('.workspace-stage[data-room-revealed="1"]').waitFor({ timeout: 60000 });
  await p.waitForTimeout(2000);
  record('keyboard: the closed panel is not tabbable', await p.evaluate(() => !!document.querySelector('.anchor-panel-root')?.inert));
  await p.locator('[data-launchpad-action="explore-room"]').press('Enter');
  await until(p, () => document.querySelector('.scan-root')?.dataset.seated === 'true');
  await p.waitForTimeout(1500);
  const toggle = p.getByRole('button', { name: /^Objects/ });
  const button = (name) => p.locator('.seat-exit button', { hasText: new RegExp(`^${name}$`) });
  const focused = (name) => until(p, (name) => document.activeElement?.closest('.seat-exit') && document.activeElement.textContent === name, name);
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.press('Enter');
  for (const [name, ready] of [['Phone', '.ps-nav'], ['Resume', '.anchor-panel-root.is-open'], ['Step outside', '[data-testid="outside"]']]) {
    await button(name).press('Enter');
    await p.locator(ready).waitFor({ timeout: 60000 });
    await p.waitForTimeout(name === 'Step outside' ? 3000 : 5000);
    if (name === 'Step outside') record('keyboard: room buttons take no focus behind the city', await p.evaluate(() => !!document.querySelector('.seat-exit')?.inert && !!document.querySelector('.workspace-stage').inert));
    await p.keyboard.press('Escape');
    record(`keyboard: focus returns to "${name}"`, await focused(name));
    await p.waitForTimeout(1500);
  }
  await button('Step outside').press('Enter');
  await p.getByTestId('outside-intro').waitFor({ timeout: 60000 });
  await p.waitForTimeout(3000);
  await p.getByTestId('outside-intro-start').press('Space');
  await until(p, () => !document.querySelector('.outside-root[data-fly]'));
  await p.waitForTimeout(1500);
  for (const [opener, dialog] of [['outside-help', 'outside-controls'], ['.outside-mini', 'outside-map']]) {
    const from = opener.startsWith('.') ? p.locator(opener) : p.getByTestId(opener);
    await from.focus();
    await p.keyboard.press('Shift+Tab');
    await p.keyboard.press('Tab');
    await p.keyboard.press('Space');
    record(`keyboard: Space opens ${dialog}`, await p.getByTestId(dialog).waitFor({ timeout: 8000 }).then(() => true, () => false));
    let left = false;
    const seen = new Set(), where = () => p.evaluate(() => document.activeElement?.closest('.outside-root [role="dialog"]') ? document.activeElement.textContent : null);
    for (let i = 0; i < 25; i++) { await p.keyboard.press('Tab'); const at = await where(); left ||= at === null; seen.add(at); }
    record(`keyboard: Tab stays in ${dialog}`, !left);
    record(`keyboard: Tab reaches Close in ${dialog}`, seen.has('Close'), [...seen].join('|').slice(0, 120));
    if (dialog === 'outside-map') {
      const before = await where(); await p.keyboard.press('Shift+Tab');
      record('keyboard: Shift+Tab moves in outside-map', seen.size > 5 && await where() !== before);
    }
    await p.keyboard.press('Escape');
    record(`keyboard: focus returns after ${dialog}`, await until(p, (s) => document.activeElement?.matches(s), opener.startsWith('.') ? opener : `[data-testid="${opener}"]`));
  }
  await p.locator('.outside-mini').evaluate((el) => el.blur());
  await p.keyboard.press('m');
  await p.getByTestId('outside-map').waitFor();
  await p.keyboard.press('Escape');
  await p.waitForTimeout(800);
  await p.keyboard.press('Space');
  await p.waitForTimeout(800);
  record('keyboard: M, Escape, Space leaves the map closed', !await p.getByTestId('outside-map').count());

  await p.keyboard.press('Escape');
  await gone(p, '[data-testid="outside"]');
  await p.waitForTimeout(1500);

  await p.keyboard.press('Control+k');
  await p.locator('[data-testid="command-palette"]').waitFor();
  await p.waitForTimeout(300);
  await p.keyboard.press('Tab');
  await p.keyboard.press('Escape');
  record('keyboard: Tab then Escape still closes the command palette', await gone(p, '[data-testid="command-palette"]'));
  await ctx.close();
}

{ // The résumé reader's own title is readable on its dark bar.
  const { p, ctx } = await open('/');
  await p.getByRole('link', { name: 'Résumé' }).first().click();
  const lum = await p.locator('.work-reader-bar strong').evaluate((el) => Math.min(...getComputedStyle(el).color.match(/\d+/g).slice(0, 3).map(Number)));
  record('résumé reader: title is light on the dark bar', lum > 150, `rgb min ${lum}`);
  await p.goBack();
  record('résumé reader: browser Back closes it', await gone(p, '.work-reader'));
  await ctx.close();
}

{ // An open side panel does not cover the room's exit buttons; the palette input shows focus.
  const { p, ctx } = await open('/room/');
  await p.locator('[data-launchpad-action="explore-room"]').click({ timeout: 30000 });
  await p.getByRole('button', { name: /Objects/ }).click({ timeout: 30000 });
  await p.locator('.seat-exit').getByRole('button', { name: 'Contact', exact: true }).click();
  await p.locator('.anchor-panel-root.is-open').waitFor();
  await p.waitForTimeout(800);
  const clear = await p.evaluate(() => { const left = document.querySelector('.anchor-panel-root').getBoundingClientRect().left; return [...document.querySelectorAll('.seat-exit button')].every((x) => x.getBoundingClientRect().right <= left); });
  record('room: exit buttons stay left of the open side panel', clear);
  await p.keyboard.press('Control+k');
  await p.locator('[data-testid="command-palette"] input').waitFor();
  await p.waitForTimeout(200);
  const ring = await p.locator('[data-testid="command-palette"] input').evaluate((el) => getComputedStyle(el).outlineStyle);
  record('command palette: focused input has a ring', ring !== 'none', ring);
  await ctx.close();
}

{ // FocusLock on phones (390 px): Android only, no Windows choice, and resize across 900 px keeps the open demo.
  const { p, ctx } = await open('/', { width: 390, height: 844 });
  await tryIt(p, 'FocusLock');
  record('390px FocusLock opens Android demo only', await p.locator('[data-testid="work-demo"]').getAttribute('data-demo-kind') === 'phone');
  record('390px FocusLock hides Windows choice and switch', await p.getByRole('button', { name: 'Windows app' }).count() === 0 && await p.locator('.work-demo-switch').count() === 0);
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.waitForTimeout(200);
  const windows = p.getByRole('button', { name: 'Windows app' });
  const android = p.getByRole('button', { name: 'Android app' });
  record('resize above 900px keeps Android demo and shows switch', await p.locator('[data-testid="work-demo"]').getAttribute('data-demo-kind') === 'phone' && await windows.count() === 1 && await android.getAttribute('aria-pressed') === 'true');
  await windows.click();
  record('switching to Windows demo works after widening', await until(p, () => document.querySelector('[data-testid="work-demo"]')?.getAttribute('data-demo-kind') === 'web'));
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(200);
  record('resize below 900px keeps Windows demo open without offering Windows button', await p.locator('[data-testid="work-demo"]').getAttribute('data-demo-kind') === 'web' && await windows.count() === 0 && await android.count() === 1);
  await ctx.close();
}

{ // Browser Back inside /room/ goes one level back at a time.
  const enterRoom = async (p) => {
    await p.goto(`${BASE}/room/`);
    await p.locator('.workspace-stage[data-room-revealed="1"]').waitFor({ timeout: 60000 });
    await p.locator('[data-launchpad-action="explore-room"]').click({ timeout: 30000 });
    await until(p, () => document.querySelector('.scan-root')?.dataset.seated === 'true');
  };
  const openObject = async (p, name) => {
    const toggle = p.getByRole('button', { name: /^Objects/ });
    if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
    await p.locator('.seat-exit button', { hasText: new RegExp(`^${name}$`) }).click();
  };
  const onOverview = (p) => until(p, () => document.querySelector('.scan-root')?.dataset.overview === 'true' && document.querySelector('.scan-root')?.dataset.seated === 'false');
  const onSeated = (p) => until(p, () => document.querySelector('.scan-root')?.dataset.overview === 'false' && document.querySelector('.scan-root')?.dataset.seated === 'true');
  const leftRoom = (p) => p.waitForURL((url) => new URL(url).pathname === '/', { timeout: 8000 }).then(() => true, () => false);

  { // Phone app two screens deep down to leaving the room.
    const { p, ctx, errors } = await open('/');
    await enterRoom(p);
    await openObject(p, 'Phone');
    await p.locator('.ps-nav').waitFor({ timeout: 60000 });
    await p.locator('.ps-app-expense').click();
    record('room Back phone: expense opens', await app(p, 'expense'));
    await APPS.expense.deep(p);
    await p.goBack();
    record('room Back phone: dialog closed', await until(p, () => !document.querySelector('.phone-screen .ps-full-app.is-active [role="dialog"]')) && await app(p, 'expense'));
    await p.goBack();
    record('room Back phone: dashboard', await shown(p, 'Daily Spend') && await app(p, 'expense'));
    await p.goBack();
    record('room Back phone: phone home', await app(p, 'home'));
    await p.goBack();
    record('room Back phone: phone put down, seated', await until(p, () => document.querySelector('.phone-presentation')?.dataset.phoneMode === 'projected') && await onSeated(p));
    await p.goBack();
    record('room Back phone: overview', await onOverview(p));
    await p.goBack();
    record('room Back phone: leaves room to /', await leftRoom(p));
    record('room Back phone: no page errors', !errors.length, errors.join('; '));
    await ctx.close();
  }

  { // Monitor with a window open.
    const { p, ctx, errors } = await open('/');
    await enterRoom(p);
    await openObject(p, 'Monitor');
    await until(p, () => document.querySelector('.scan-root')?.dataset.entranceState === 'inside');
    await p.waitForFunction(() => !!document.querySelector('[data-testid="dhruv-os-frame"]')?.contentDocument?.querySelector('#win-body-projects'), null, { timeout: 60000 });
    await p.goBack();
    record('room Back monitor: front window closed', await until(p, () => document.querySelector('.scan-root')?.dataset.entranceState === 'inside' && !document.querySelector('[data-testid="dhruv-os-frame"]')?.contentDocument?.querySelector('#win-body-projects')));
    await p.goBack();
    record('room Back monitor: monitor left, seated', await until(p, () => document.querySelector('.scan-root')?.dataset.entranceState === 'room') && await onSeated(p));
    await p.goBack();
    record('room Back monitor: overview', await onOverview(p));
    await p.goBack();
    record('room Back monitor: leaves room to /', await leftRoom(p));
    record('room Back monitor: no page errors', !errors.length, errors.join('; '));
    await ctx.close();
  }

  { // Outside with map open.
    const { p, ctx, errors } = await open('/');
    await enterRoom(p);
    await openObject(p, 'Step outside');
    await p.getByTestId('outside-intro').waitFor({ timeout: 60000 });
    await p.getByTestId('outside-intro-start').click();
    await until(p, () => !document.querySelector('.outside-root[data-fly]'));
    await p.waitForTimeout(800);
    await p.keyboard.press('m');
    await p.getByTestId('outside-map').waitFor();
    await p.goBack();
    record('room Back outside: map closed', await gone(p, '[data-testid="outside-map"]') && await p.getByTestId('outside').count() === 1);
    await p.goBack();
    record('room Back outside: outside closed, seated', await gone(p, '[data-testid="outside"]') && await onSeated(p));
    await p.goBack();
    record('room Back outside: overview', await onOverview(p));
    await p.goBack();
    record('room Back outside: leaves room to /', await leftRoom(p));
    record('room Back outside: no page errors', !errors.length, errors.join('; '));
    await ctx.close();
  }

  { // Deep link /room/#/phone/expense goes to phone home first, not out of the room.
    const { p, ctx, errors } = await open('/');
    await p.goto(`${BASE}/room/#/phone/expense`);
    await p.waitForFunction(() => document.querySelector('.phone-screen')?.dataset.app === 'expense' && !!document.querySelector('.ps-nav'), null, { timeout: 60000 });
    await p.waitForTimeout(500);
    await p.goBack();
    record('room Back deep link: phone home first', await app(p, 'home') && new URL(p.url()).pathname.startsWith('/room'));
    await p.goBack();
    record('room Back deep link: phone put down, seated', await until(p, () => document.querySelector('.phone-presentation')?.dataset.phoneMode === 'projected') && await onSeated(p));
    await p.goBack();
    record('room Back deep link: overview', await onOverview(p));
    await p.goBack();
    record('room Back deep link: leaves room to /', await leftRoom(p));
    record('room Back deep link: no page errors', !errors.length, errors.join('; '));
    await ctx.close();
  }

  { // Reload while deep, Forward, a palette command: no press is ever dead.
    const { p, ctx, errors } = await open('/');
    await enterRoom(p);
    await p.reload();
    await p.locator('.workspace-stage[data-room-revealed="1"]').waitFor({ timeout: 60000 });
    await onOverview(p);
    await p.waitForTimeout(800);
    await p.goBack();
    record('room Back reload: one Back leaves from the opening screen', await leftRoom(p));
    await p.goForward();
    await p.locator('[data-launchpad-action="explore-room"]').click({ timeout: 60000 });
    await onSeated(p);
    await p.goBack();
    await onOverview(p);
    await p.goForward();
    await p.waitForTimeout(800);
    await p.goBack();
    record('room Back Forward: one Back still leaves', await leftRoom(p));
    await enterRoom(p);
    await p.keyboard.press('Control+k');
    await p.getByTestId('command-palette').waitFor();
    await p.keyboard.type('about');
    await p.keyboard.press('Enter');
    await p.locator('.about-close').waitFor();
    await p.goBack();
    record('room Back palette: about closed, still in room', await gone(p, '.about-close') && new URL(p.url()).pathname.startsWith('/room'));
    await p.waitForTimeout(1500);
    if (await p.evaluate(() => document.querySelector('.scan-root')?.dataset.seated === 'true')) {
      await p.locator('.seat-exit button', { hasText: /^Stand up$/ }).click();
    }
    await onOverview(p);
    await p.waitForTimeout(800);
    await p.goBack();
    record('room Back palette: then one Back leaves', await leftRoom(p));
    record('room Back reload: no page errors', !errors.length, errors.join('; '));
    await ctx.close();
  }

  { // Escape on the monitor still leaves in one press, window open or not.
    const { p, ctx } = await open('/');
    await enterRoom(p);
    await openObject(p, 'Monitor');
    await p.waitForFunction(() => !!document.querySelector('[data-testid="dhruv-os-frame"]')?.contentDocument?.querySelector('#win-body-projects'), null, { timeout: 60000 });
    await p.waitForTimeout(800);
    await p.keyboard.press('Escape');
    record('monitor Escape: one press leaves', await until(p, () => document.querySelector('.scan-root')?.dataset.entranceState === 'room'));
    await ctx.close();
  }

  { // Two quick presses are two levels, never out of the room.
    const { p, ctx } = await open('/');
    await enterRoom(p);
    await openObject(p, 'Monitor');
    await p.waitForFunction(() => !!document.querySelector('[data-testid="dhruv-os-frame"]')?.contentDocument?.querySelector('#win-body-projects'), null, { timeout: 60000 });
    await until(p, () => document.querySelector('.scan-root')?.dataset.entranceState === 'inside');
    await p.waitForTimeout(800);
    await p.goBack();
    await p.goBack();
    await p.waitForTimeout(3000);
    record('room Back twice fast: window closed, monitor left, still in room', new URL(p.url()).pathname.startsWith('/room') && await onSeated(p));
    await ctx.close();
  }

  { // Cold open on a deep link, then About over the phone: one level per Back, the link does not reopen.
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage();
    await p.addInitScript(() => localStorage.setItem('v3:surface-override', 'scan'));
    await p.goto(`${BASE}/room/#/phone/expense`);
    await p.waitForFunction(() => document.querySelector('.phone-screen')?.dataset.app === 'expense' && !!document.querySelector('.ps-nav'), null, { timeout: 90000 });
    await p.waitForTimeout(1000);
    await p.keyboard.press('Control+k');
    await p.getByTestId('command-palette').waitFor();
    await p.keyboard.type('about');
    await p.keyboard.press('Enter');
    await p.locator('.about-close').waitFor();
    await p.waitForTimeout(800);
    await p.goBack();
    record('room Back cold link: About closed, app still open', await gone(p, '.about-close') && await app(p, 'expense'));
    await p.goBack();
    record('room Back cold link: phone home', await app(p, 'home'));
    await p.goBack();
    record('room Back cold link: phone put down', await until(p, () => document.querySelector('.phone-presentation')?.dataset.phoneMode === 'projected'));
    await ctx.close();
  }

  { // Repeated open and close does not grow history.length.
    const { p, ctx } = await open('/room/');
    await p.locator('.workspace-stage[data-room-revealed="1"]').waitFor({ timeout: 60000 });
    await p.locator('[data-launchpad-action="explore-room"]').click({ timeout: 30000 });
    await onSeated(p);
    const baseLen = await p.evaluate(() => history.length);
    for (let i = 0; i < 4; i++) {
      await p.locator('.seat-exit button', { hasText: /^Stand up$/ }).click();
      await onOverview(p);
      await p.locator('[data-launchpad-action="explore-room"]').click();
      await onSeated(p);
    }
    const finalLen = await p.evaluate(() => history.length);
    record('room Back: history.length does not grow', finalLen === baseLen, `${baseLen} -> ${finalLen}`);
    await ctx.close();
  }
}

await b.close();
console.log(`\n${total - failed}/${total} passed`);
process.exit(failed ? 1 : 0);
