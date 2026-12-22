// The Expense Tracker phone demo, end to end. GPU=1 BASE=http://localhost:8799 node scripts/verify-expense.mjs
// Totals are recomputed here from the rows on screen, not with the app's own code.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const BASE = process.env.BASE || 'http://localhost:8799';
const SHOTS = 'tmp-measure/expense';
mkdirSync(SHOTS, { recursive: true });
const b = await chromium.launch(process.env.GPU === '1' ? { channel: 'chromium', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] } : {});
let total = 0, failed = 0;
const check = (name, ok, detail = '') => { total++; if (!ok) failed++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (detail ? ' - ' + detail : '')); };

async function open({ time, reducedMotion } = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: reducedMotion || 'no-preference', locale: 'en-US' });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(12000);
  if (time) await p.clock.setFixedTime(time);
  await p.addInitScript(() => { sessionStorage.setItem('v3:arrival-seen', '1'); });
  await p.goto(BASE + '/');
  return { p, ctx, errors };
}
let { p, ctx, errors } = await open();
let app = p.locator('.phone-screen .expense-app-root');
const btn = (name, exact = true) => app.getByRole('button', { name, exact });
const back = () => p.getByRole('button', { name: 'Back', exact: true }).click();
const on = async (screen) => app.and(p.locator('[data-screen="' + screen + '"]')).waitFor({ timeout: 6000 }).then(() => true, () => false);
const dialogs = () => app.getByRole('dialog').count();
const shot = async (name) => { await p.waitForTimeout(250); await p.locator('.phone-screen').first().screenshot({ path: SHOTS + '/' + name + '.png' }); };
const scroll = (y) => app.locator('.ex-scroll').evaluate((el, v) => { el.scrollTop = v; }, y);
const openDemo = async () => { await p.locator('#p-expense').getByRole('button', { name: 'Try it' }).first().click(); await app.waitFor(); await p.waitForTimeout(600); };
const tab = (name) => app.locator('.ex-tabs').getByRole('button', { name, exact: true }).click();
const num = (t) => Number(t.replace(/[^0-9.]/g, ''));
const state = () => p.evaluate(() => JSON.parse(sessionStorage.getItem('v3:expense:1')));
const monthStart = () => p.evaluate(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); });

// db.ts rules: no self, settled or people-to-people rows in spend or income; refunds net their category.
function expected(rows, from) {
  const cats = {}; let received = 0;
  for (const t of rows) {
    if (t.ts < from || t.type === 'self' || t.settlesId != null || ['Investment', 'Friend Transfer', 'Loan/Dues'].includes(t.category)) continue;
    if (t.type === 'income') received += t.amount;
    cats[t.category] = (cats[t.category] || 0) + (t.type === 'expense' ? t.amount : -t.amount);
  }
  const spent = Object.values(cats).reduce((s, v) => s + Math.max(v, 0), 0);
  return { cats, spent: Math.round(spent), received: Math.round(received) };
}
async function totals(label) {
  await tab('Home');
  const rows = (await state()).rows, want = expected(rows, await monthStart());
  const spent = num(await app.getByTestId('hero-spent').textContent());
  const received = num(await app.getByTestId('hero-received').textContent());
  const donut = num(await app.getByTestId('donut-total').textContent());
  const slices = await app.locator('[data-slice]').evaluateAll((els) => els.map((e) => [e.dataset.slice, Number(e.dataset.value)]));
  const slicesOk = slices.length === Object.values(want.cats).filter((v) => v > 0).length && slices.every(([c, v]) => Math.abs(want.cats[c] - v) < 0.01);
  const budgets = await app.locator('[data-testid^="budget-"]').evaluateAll((els) => els.map((e) => [e.dataset.testid.slice(7), e.querySelector('b').textContent, e.dataset.over]));
  const budgetsOk = budgets.every(([name, text, over]) => {
    const [used, limit] = text.split('/').map((s) => Number(s.replace(/[^0-9]/g, '')));
    const real = name === 'Overall' ? want.spent : Math.round(want.cats[name] || 0);
    return Math.abs(used - real) <= 1 && String(used > limit) === over;
  });
  check(label + ': hero, donut and budgets match the rows', Math.abs(spent - want.spent) <= 1 && Math.abs(received - want.received) <= 1 && donut === spent && slicesOk && budgetsOk,
    spent + '/' + want.spent + ' ' + received + '/' + want.received + ' slices ' + slicesOk + ' budgets ' + budgetsOk);
}
// The list on screen agrees with its own summary line and with the stored rows.
async function listMatches(label) {
  const shown = await app.getByTestId('tx').evaluateAll((els) => els.map((e) => ({ id: Number(e.dataset.id), type: e.dataset.type, amount: Number(e.dataset.amount) })));
  const line = await app.getByTestId('list-summary').textContent();
  const [, n, debit, credit] = line.match(/(\d+) shown · debit ₹([\d,.]+) · credit ₹([\d,.]+)/);
  const sum = (type) => shown.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0);
  const rows = (await state()).rows;
  check(label + ': list adds up', Number(n) === shown.length && Math.abs(num(debit) - sum('expense')) < 0.01 && Math.abs(num(credit) - sum('income')) < 0.01 && shown.every((s) => rows.some((r) => r.id === s.id && r.amount === s.amount)), line);
}
async function targets(label) {
  const bad = await app.locator('button:visible, input:visible, select:visible, textarea:visible').evaluateAll((els) => els.filter((e) => { const r = e.getBoundingClientRect(); return e.type !== 'file' && (r.height < 43.5 || r.width < 43.5); }).map((e) => (e.getAttribute('aria-label') || e.textContent) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height)));
  check(label + ': tap targets at least 44px', !bad.length, bad.slice(0, 5).join(', '));
  const wide = await app.locator('.ex-scroll').evaluate((el) => el.scrollWidth - el.clientWidth);
  check(label + ': no sideways overflow', wide <= 0, String(wide));
  check(label + ': sample data label', await app.locator('.ex-tag').isVisible());
}

await openDemo();
await totals('start'); await targets('home'); await shot('01-home');
await scroll(520); await shot('02-home-charts'); await scroll(1200); await shot('03-home-budgets'); await scroll(9999); await shot('04-home-bottom');

// Payment, refund and promo texts.
const count = async () => (await state()).rows.length;
for (const [i, kind] of ['payment', 'refund', 'promo'].entries()) {
  await scroll(0);
  const before = await count(), spent = num(await app.getByTestId('hero-spent').textContent());
  await app.locator('.ex-sim').click();
  await app.getByTestId('sms').waitFor();
  if (!i) await shot('05-sms-reading');
  await app.getByTestId('sms-result').waitFor();
  await shot('06-sms-' + kind);
  const after = await count();
  const now = num(await app.getByTestId('hero-spent').textContent());
  if (kind === 'payment') check('payment text adds ₹349 of spend', after === before + 1 && now === spent + 349, spent + ' -> ' + now);
  if (kind === 'refund') check('refund text takes ₹219 off spend', after === before + 1 && now === spent - 219, spent + ' -> ' + now);
  if (kind === 'promo') check('promo text is ignored', after === before && now === spent && await app.getByTestId('sms-result').getAttribute('data-ignored') === 'true');
  await totals(kind);
  if (kind === 'payment') {
    await btn('View').click();
    check('View shows the new row highlighted', await on('tx') && (await app.locator('.ex-tx.is-fresh').getAttribute('data-amount')) === '349' && (await app.locator('.ex-tx.is-fresh').getAttribute('data-category')) === 'Food');
    await shot('07-tx-new'); await targets('transactions'); await listMatches('after payment');
    await back(); check('Back: transactions to home', await on('home'));
  } else await btn('Dismiss message').click();
}

// Search and filter.
await tab('Transactions');
await app.getByLabel('Search transactions').fill('swig');
const names = await app.locator('[data-testid="tx"] .ex-tx-mid b').allTextContents();
check('search narrows the list', names.length > 0 && names.every((n) => /swiggy/i.test(n)), String(names.length));
await listMatches('search');
await app.getByLabel('Search transactions').fill('');
await btn('Filter').click(); await targets('filter'); await shot('08-filter');
await back(); check('Back closes the filter', await dialogs() === 0 && await on('tx'));
await btn('Filter').click();
const dlg = app.getByRole('dialog');
await dlg.getByRole('button', { name: 'Groceries', exact: true }).click();
await dlg.getByRole('button', { name: 'All time', exact: true }).click();
await dlg.getByRole('button', { name: 'Apply', exact: true }).click();
check('filter by category', (await app.getByTestId('tx').evaluateAll((els) => els.length && els.every((e) => e.dataset.category === 'Groceries'))) === true);
await listMatches('filtered');
await btn('Filter').click(); await dlg.getByRole('button', { name: 'Reset', exact: true }).click(); await dlg.getByRole('button', { name: 'Apply', exact: true }).click();

// Edit category, note and amount, and remember the merchant.
await app.getByLabel('Search transactions').fill('swiggy');
const first = app.getByTestId('tx').first();
const id = await first.getAttribute('data-id');
const others = (await state()).rows.filter((t) => t.merchant?.toLowerCase() === 'swiggy').length - 1;
await first.click();
check('row opens the editor', await on('edit'));
await targets('edit'); await shot('09-edit');
await app.getByRole('textbox', { name: 'Amount' }).fill('999');
await app.locator('.ex-pick', { hasText: 'Entertainment' }).click();
await app.getByLabel('Note').fill('Team dinner');
await app.getByRole('switch').check();
await shot('10-edit-filled');
await btn('Save Changes').click();
let rows = (await state()).rows;
const edited = rows.find((t) => t.id === Number(id));
check('amount, category and note saved', edited.amount === 999 && edited.category === 'Entertainment' && edited.note === 'Team dinner');
const swiggy = rows.filter((t) => t.merchant?.toLowerCase() === 'swiggy');
check('rule applies to the other rows', others > 2 && swiggy.every((t) => t.category === 'Entertainment'), String(others));
await listMatches('after edit'); await totals('after edit');
// A later text from that merchant uses the rule.
await app.locator('.ex-sim').click(); await app.getByTestId('sms-result').waitFor();
rows = (await state()).rows;
check('new text follows the learned rule', rows.at(-1).category === 'Entertainment');
await btn('Dismiss message').click(); await totals('after rule text');

// Delete with undo.
await tab('Transactions');
await app.getByLabel('Search transactions').fill('');
const n0 = await count();
await app.getByTestId('tx').first().click();
await btn('Delete Transaction').click(); await shot('11-delete');
await back(); check('Back cancels the delete', await dialogs() === 0 && await on('edit') && await count() === n0);
await btn('Delete Transaction').click(); await dlg.getByRole('button', { name: 'Delete', exact: true }).click();
check('delete removes the row', await on('tx') && await count() === n0 - 1);
await listMatches('after delete'); await shot('12-undo');
await btn('Undo').click(); check('undo brings it back', await count() === n0);
await totals('after undo');

// Add by hand.
await tab('Transactions'); await btn('Add transaction').click();
await btn('Add Transaction').click();
check('empty amount is refused', await app.getByRole('alert').isVisible() && await on('edit'));
await app.getByRole('textbox', { name: 'Amount' }).fill('275.50');
await app.getByLabel('Merchant').fill('Sample Bookshop');
await app.locator('.ex-pick', { hasText: 'Education' }).click();
await btn('Add Transaction').click();
check('manual entry appears', await app.locator('.ex-tx.is-fresh[data-amount="275.5"]').count() === 1);
await listMatches('after add'); await totals('after add');

// Budgets: set, change, warn.
const food = app.getByTestId('budget-Food');
await food.click(); await dlg.getByRole('textbox').fill('100'); await dlg.getByRole('button', { name: 'Save', exact: true }).click();
check('low budget turns red with a warning', await food.getAttribute('data-over') === 'true' && await app.locator('.ex-warn').isVisible() && await food.locator('i').evaluate((e) => e.style.background) === 'rgb(255, 92, 92)');
await food.scrollIntoViewIfNeeded(); await shot('13-budget-over');
await food.click(); await dlg.getByRole('textbox').fill('90000'); await dlg.getByRole('button', { name: 'Save', exact: true }).click();
check('raised budget goes back to the category colour', await food.getAttribute('data-over') === 'false' && await food.locator('i').evaluate((e) => e.style.background) === 'rgb(255, 107, 53)');
await btn('Set a budget').click(); await dlg.getByRole('combobox').selectOption('Health'); await dlg.getByRole('textbox').fill('2000'); await shot('14-budget-new'); await dlg.getByRole('button', { name: 'Save', exact: true }).click();
check('a new budget shows up', await app.getByTestId('budget-Health').count() === 1);
await totals('budgets');

// Review queue: confirm one, then fix and remember.
const banner = app.locator('.ex-banner');
await banner.click(); check('review opens', await on('review') && await app.getByTestId('review-item').count() === 2);
await targets('review'); await shot('15-review');
await app.getByTestId('review-item').first().click(); await targets('category picker'); await shot('16-picker');
await back(); check('Back closes the picker', await dialogs() === 0 && await on('review'));
await app.getByTestId('review-item').first().click(); await dlg.locator('.ex-pick', { hasText: 'Groceries' }).click();
await shot('17-scope');
await dlg.getByRole('button', { name: 'All from this merchant' }).click();
check('fixing one with "all" clears both', await app.getByTestId('review-item').count() === 0);
await back(); check('Back: review to home', await on('home') && await banner.count() === 0);
await totals('after review');

// Uber: settle up and split.
await app.locator('.ex-card.ex-link').click(); check('Uber opens', await on('uber'));
await targets('uber'); await shot('18-uber');
const net = async () => num(await app.getByTestId('uber-net').textContent());
const n1 = await net();
await app.getByTestId('suggestion').first().scrollIntoViewIfNeeded(); await shot('19-settle');
await app.getByTestId('suggestion').first().getByRole('button', { name: 'Link' }).click();
const n2 = await net();
check('linking a payback lowers net Uber spend', Math.round(n1 - n2) === 140, n1 + ' -> ' + n2);
await app.getByTestId('suggestion').first().getByRole('button', { name: 'Link' }).click();
check('second payback settles the ride', Math.round(n2 - await net()) === 140 && await app.getByTestId('suggestion').count() === 0);
await scroll(0); await app.getByLabel('Total fare (₹)').fill('450'); await app.getByLabel('Split between').fill('3');
const n3 = await net(); await btn('Save as Uber expense').click();
if (await dialogs()) await dlg.getByRole('button', { name: 'Save separately' }).click();
check('split saves your share', Math.round(await net() - n3) === 150);
await back(); check('Back: Uber to home', await on('home'));
await totals('after uber');

// Insights.
await tab('Insights'); await targets('insights'); await shot('20-insights');
await scroll(700); await shot('21-insights-bars'); await scroll(9999); await shot('22-insights-merchants'); await scroll(0);
await app.getByTestId('legend-Essentials').click(); await shot('23-drill');
await back(); check('Back: drill to all groups', await on('insights') && await app.getByTestId('legend-Essentials').count() === 1);
await btn('Last month').click();
const all = (await state()).rows, from = await monthStart();
const lastFrom = await p.evaluate(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime(); });
const last = expected(all.filter((t) => t.ts < from), lastFrom);
check('last month total matches its rows', Math.abs(num(await app.getByTestId('donut-total').textContent()) - last.spent) <= 1);
await back(); check('Back: insights to home', await on('home'));

// Settings, rules.
await tab('Settings'); await targets('settings'); await shot('24-settings'); await scroll(1500); await shot('25-settings-mid'); await scroll(9999); await shot('26-settings-end');
await btn('Learned Merchant Rules').click(); check('rules open', await on('rules') && await app.getByTestId('rule').count() >= 3);
await targets('rules'); await shot('27-rules');
await app.locator('[data-testid="rule"] .ex-plain').first().click(); await back(); check('Back closes the rule picker', await dialogs() === 0 && await on('rules'));
await back(); check('Back: rules to settings', await on('settings'));
await back(); check('Back: settings to home', await on('home'));

// Leave and reopen.
const kept = await count();
await back(); await p.waitForTimeout(400);
await p.getByRole('button', { name: '← Back to portfolio' }).click();
await openDemo();
check('state survives leaving and reopening', await count() === kept && await app.getByTestId('budget-Health').count() === 1);
await tab('Settings'); await btn('Reset demo').click(); await back();
check('Back cancels reset', await dialogs() === 0 && await count() === kept);
await btn('Reset demo').click(); await dlg.getByRole('button', { name: 'Reset', exact: true }).click();
check('reset restores the sample data', await on('home') && await app.getByTestId('budget-Health').count() === 0 && (await state()).rules.swiggy === undefined);
await totals('after reset');
await back(); await p.waitForTimeout(300);
check('Back at the root leaves the app', await p.locator('.phone-screen .ps-full-app.is-active').count() === 0);
await shot('28-phone-home');
const clockBox = await p.locator('.ps-bigclock').evaluate((e) => ({ text: e.textContent, lines: Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).fontSize)) }));
check('big clock is one line without AM or PM', clockBox.lines === 1 && !/[AP]M/i.test(clockBox.text), JSON.stringify(clockBox));
check('no page errors', !errors.length, errors.join('; '));
await ctx.close();

// Month edges: the 1st just after midnight, with reduced motion.
for (const time of [new Date(2027, 0, 1, 0, 0, 30), new Date(2027, 2, 1, 12, 58)]) {
  ({ p, ctx, errors } = await open({ time, reducedMotion: 'reduce' }));
  app = p.locator('.phone-screen .expense-app-root');
  await openDemo();
  const label = time.toDateString();
  await totals(label);
  const s = await state();
  check(label + ': no future rows', s.rows.every((t) => t.ts <= time.getTime()));
  check(label + ': month, trend and last month are not empty', num(await app.getByTestId('hero-spent').textContent()) > 0 && await app.locator('.ex-trend').count() === 1);
  await app.locator('.ex-sim').click(); await app.getByTestId('sms-result').waitFor();
  check(label + ': reduced motion still reads the text', await app.locator('.ex-sms').evaluate((e) => getComputedStyle(e).animationName) === 'none');
  await shot('29-first-' + time.getMonth());
  check(label + ': no page errors', !errors.length, errors.join('; '));
  await ctx.close();
}

await b.close();
console.log('\n' + (total - failed) + '/' + total + ' passed');
process.exit(failed ? 1 : 0);
