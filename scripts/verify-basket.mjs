// The BasketProof phone demo, end to end. GPU=1 BASE=http://localhost:8799 node scripts/verify-basket.mjs
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const BASE = process.env.BASE || 'http://localhost:8799';
const SHOTS = 'tmp-measure/basket';
mkdirSync(SHOTS, { recursive: true });
const b = await chromium.launch(process.env.GPU === '1' ? { channel: 'chromium', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] } : {});
let total = 0, failed = 0;
const check = (name, ok, detail = '') => { total++; if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' - ' + detail : ''}`); };

const paise = (text) => Math.round(Number(text.replace(/[^0-9.]/g, '')) * 100) * (text.trim().startsWith('-') ? -1 : 1);
const sum = async (loc) => (await loc.allTextContents()).reduce((n, t) => n + paise(t), 0);

async function open(path, viewport) {
  const ctx = await b.newContext({ viewport, colorScheme: 'dark' });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(15000);
  await p.addInitScript(() => { sessionStorage.setItem('v3:arrival-seen', '1'); localStorage.setItem('v3:surface-override', 'scan'); });
  await p.goto(BASE + path);
  return { p, ctx, errors };
}

const { p, ctx, errors } = await open('/', { width: 390, height: 844 });
const app = p.locator('.phone-screen .basketproof-app-root');
const btn = (name, exact = true) => app.getByRole('button', { name, exact });
const back = () => p.getByRole('button', { name: 'Back', exact: true }).click();
const on = async (screen) => app.and(p.locator(`[data-screen="${screen}"]`)).waitFor({ timeout: 8000 }).then(() => true, () => false);
const dialogs = () => app.getByRole('dialog').count();
const shot = async (name) => { await p.waitForTimeout(200); await p.locator('.phone-screen').first().screenshot({ path: `${SHOTS}/${name}.png` }); };
async function openDemo() {
  await p.locator('#p-basket').getByRole('button', { name: 'Try it' }).first().click();
  await app.waitFor();
  await p.waitForTimeout(600);
}

// Each store's bill, read off the screen, must add up to the total it shows.
async function billsAddUp(label) {
  await app.locator('.bp-toggle').click();
  for (const store of ['blinkit', 'zepto', 'instamart']) {
    const bill = app.getByTestId(`bill-${store}`);
    if (!await bill.locator('[data-total]').count()) continue;
    const want = paise(await bill.locator('[data-total]').textContent());
    const got = await sum(bill.locator('[data-amount]')) + await sum(bill.locator('[data-part]'));
    check(`${label}: ${store} bill adds up`, want === got, `${got} vs ${want}`);
  }
}
const targets = async (label) => {
  const bad = await app.locator('button:visible, select:visible').evaluateAll((els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).map((e) => `${e.getAttribute('aria-label') || e.textContent} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
  check(`${label}: tap targets at least 44px`, !bad.length, bad.join(', '));
};
const labelled = async (label) => {
  const tag = await app.locator('.bp-tag').first().boundingBox();
  const screen = await p.locator('.phone-screen').first().boundingBox();
  check(`${label}: sample data label on screen`, !!tag && tag.y >= screen.y && tag.y + tag.height <= screen.y + screen.height && tag.x + tag.width <= screen.x + screen.width);
};
const results = () => app.locator('.bp-title h2', { hasText: 'Comparison' }).waitFor();

await openDemo();
check('home: categories, stores, lists, basket bar', await app.locator('.bp-cats button').count() === 8 && await app.locator('.bp-mini').count() === 3 && await app.locator('.bp-cartbar').isVisible());
await labelled('home');
await targets('home');
await shot('home');

await app.getByLabel('Search products').fill('milk');
await app.getByLabel('Search products').press('Enter');
check('search opens the grid', await on('browse') && await app.locator('.bp-product').count() >= 2);
await back(); check('Back: grid to home', await on('home'));

await btn('Milk & dairy').click();
await shot('browse');
await targets('browse');
await app.locator('.bp-open').filter({ hasText: 'Fresh curd' }).click();
await shot('sheet');
await targets('product sheet');
await back();
check('Back closes the product sheet and changes nothing', await dialogs() === 0 && await on('browse') && (await app.locator('.bp-cartbar small').textContent()) === '7 items');
await app.locator('.bp-open').filter({ hasText: 'Fresh curd' }).click();
const sheet = app.getByRole('dialog');
check('sheet lists three stores', await sheet.locator('.bp-store').count() === 3);
await sheet.getByRole('button', { name: 'More quantity' }).click();
await sheet.getByRole('button', { name: 'Add to basket' }).click();
check('add with quantity', (await app.locator('.bp-cartbar small').textContent()) === '9 items');
await btn('Less Fresh curd 400 g').click();
await btn('Less Fresh curd 400 g').click();
check('grid stepper removes', (await app.locator('.bp-cartbar small').textContent()) === '7 items');

await app.locator('.bp-cartbar').click();
check('basket bar opens the basket', await on('basket'));
await shot('basket');
await targets('basket');
await btn('Compare prices').click();
await app.getByText('Checking cart…').waitFor();
await shot('loading');
await back(); check('Back cancels a compare', await on('basket'));
await btn('Compare prices').click();
await results();
await shot('results');
await labelled('results');
await targets('results');
const winner = app.getByTestId('winner');
const winStore = await winner.getAttribute('data-store');
const winTotal = paise(await winner.locator('.bp-price').textContent());
const partial = app.getByTestId('other-blinkit');
const partialTotal = paise(await partial.locator('.bp-end b').textContent());
check('partial store has the lower number but is not the winner', winStore !== 'blinkit' && await partial.getAttribute('data-status') === 'partial' && partialTotal < winTotal, `${winStore} ${winTotal}, partial ${partialTotal}`);
const split = app.getByTestId('split');
const splitTotal = paise(await split.locator('[data-total]').textContent());
check('split parts add up to the split total', await sum(split.locator('[data-part]')) === splitTotal);
check('split saving matches', winTotal - splitTotal === paise((await split.locator('b').first().textContent())), `${winTotal} - ${splitTotal}`);
await split.scrollIntoViewIfNeeded(); await shot('split');
await billsAddUp('seed basket');
check('winner total equals its bill', paise(await app.getByTestId(`bill-${winStore}`).locator('[data-total]').textContent()) === winTotal);
await app.getByTestId(`bill-${winStore}`).scrollIntoViewIfNeeded(); await shot('details');

await winner.getByRole('button', { name: 'Open and add' }).click();
await app.getByRole('dialog').getByRole('button', { name: /^Open / }).click();
check('store button only shows a note', (await app.locator('.bp-toast').textContent()).includes('does not open'));
await shot('open-and-add');
await back(); check('Back closes Open and add', await dialogs() === 0 && await on('results'));

await btn('Back to basket').click();
await btn('More Toned milk 1 L').click();
await btn('Compare prices').click(); await results();
check('total follows a quantity change', paise(await winner.locator('.bp-price').textContent()) > winTotal);
await billsAddUp('after quantity change');
await btn('Save as list').click();
await app.getByLabel('List name').fill('Friday top up');
await btn('Save list').click();
await back(); check('Back: results to basket', await on('basket'));
await back(); await back();
check('Back: basket to grid to home', await on('home'));

await btn('Lists').click();
check('saved list is in Lists', await app.getByTestId('list-card').count() === 4);
await shot('lists');
await app.locator('.bp-listhead').filter({ hasText: 'Friday top up' }).click();
await shot('list-detail');
await targets('list detail');
await app.getByLabel('List name').fill('Monday top up');
await btn('Save changes').click();
await btn('Delete list').click();
await back();
check('Back on the delete dialog keeps the list', await dialogs() === 0 && await on('list'));
await back(); check('Back: list to Lists', await on('lists') && await app.getByText('Monday top up').count() === 1);
await app.locator('.bp-listhead').filter({ hasText: 'Monday top up' }).click();
await btn('Delete list').click();
await btn('Confirm delete').click();
check('delete removes the list', await on('lists') && await app.getByTestId('list-card').count() === 3);

await app.getByTestId('list-card').filter({ hasText: 'Just milk' }).getByRole('button', { name: 'Compare' }).click();
await results();
const tiny = app.getByTestId('other-instamart');
check('unknown fee: no total', await tiny.getAttribute('data-status') === 'unknown' && (await tiny.locator('.bp-end b').textContent()) === 'No total');
await billsAddUp('tiny basket');
check('unknown fee: none in details either', await app.getByTestId('bill-instamart').locator('[data-total]').count() === 0);
await app.getByTestId('bill-instamart').scrollIntoViewIfNeeded(); await shot('unknown-fee');
await back(); check('Back: compare to Lists', await on('lists'));
await back(); check('Back: Lists to app home', await on('home'));

await btn('Profile').click();
await shot('profile');
await targets('profile');
await app.getByRole('button', { name: /Delivery address/ }).click();
await app.getByRole('radio', { name: /Work/ }).first().check();
await shot('addresses');
await back(); check('Back: address to profile', await on('profile'));
await back(); check('Back: profile to home, mismatch shown', await on('home') && await app.getByText('Apps use different addresses').count() === 1);

await p.emulateMedia({ colorScheme: 'light' });
check('System theme follows the device', await app.and(p.locator('[data-theme="Light"]')).waitFor({ timeout: 8000 }).then(() => true, () => false));
await btn('Food').click();
await shot('food');
await labelled('food');
await targets('food');
await app.getByLabel('Search a dish').fill('dosa');
await app.getByLabel('Search a dish').press('Enter');
await app.getByText('Best so far - still checking').waitFor();
await shot('food-running');
await app.getByText('Cheapest', { exact: true }).waitFor();
const best = app.getByTestId('food-best');
await best.getByRole('button', { name: 'Details', exact: true }).click();
const bill = best.getByTestId('food-bill');
const toPay = paise(await bill.locator('[data-total]').textContent());
const parts = await sum(bill.locator('[data-part]'));
check('food bill adds up', parts === toPay && toPay === paise(await best.getByTestId('food-total').textContent()), `${parts} vs ${toPay}`);
const prices = (await app.locator('.bp-store .bp-end b').allTextContents()).map(paise);
check('food results are ranked', prices.length === 3 && prices.every((v, i) => v >= (prices[i - 1] ?? toPay)), prices.join(' '));
await shot('food-results');
await back(); check('Back: Food to app home', await on('home'));

await p.getByRole('button', { name: '← Back to portfolio' }).click();
await p.locator('[data-testid="work-demo"]').waitFor({ state: 'detached' });
await openDemo();
await btn('Lists').click();
check('state survives closing the demo', await app.getByTestId('list-card').count() === 3 && await on('lists'));
await btn('Home').click();
check('address choice survives', await app.getByText('Apps use different addresses').count() === 1);
await btn('Profile').click();
await btn('Reset demo').click();
check('Reset demo restores the sample', await on('home') && (await app.locator('.bp-cartbar small').textContent()) === '7 items' && await app.getByText('Apps use different addresses').count() === 0);
await back(); check('Back at app home goes to phone home', await p.locator('.phone-screen[data-app="home"]').waitFor().then(() => true, () => false));
await shot('phone-home');
check('no page errors on /', !errors.length, errors.join('; '));
await ctx.close();

{
  const room = await open('/room/#/phone/basketproof', { width: 1440, height: 900 });
  const r = room.p.locator('.phone-screen .basketproof-app-root');
  await room.p.locator('.ps-nav').waitFor({ timeout: 60000 });
  await room.p.waitForTimeout(800);
  await r.locator('.bp-cartbar').click();
  await r.getByRole('button', { name: 'Compare prices' }).click();
  check('room: compare finishes', await r.getByTestId('winner').waitFor().then(() => true, () => false));
  await room.p.screenshot({ path: `${SHOTS}/room.png` });
  await room.p.getByRole('button', { name: 'Back', exact: true }).click();
  check('room: Back goes to the basket', await r.and(room.p.locator('[data-screen="basket"]')).waitFor().then(() => true, () => false));
  check('room: no page errors', !room.errors.length, room.errors.join('; '));
  await room.ctx.close();
}

await b.close();
console.log(`\n${total - failed}/${total} passed`);
process.exit(failed ? 1 : 0);
