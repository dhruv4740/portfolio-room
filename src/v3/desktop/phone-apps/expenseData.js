// Data and rules for the Expense Tracker demo. Everything here is invented and computed from one
// list of rows. The maths, categories and SMS parsing are ports of the app's own db.ts,
// categories.ts, parser.ts and settle.ts, cut down to what the demo shows.

export const CATEGORY_META = {
  Food: '#FF6B35', Groceries: '#4CAF50', Transport: '#29B6F6', Uber: '#E0E0E0', Shopping: '#CE93D8',
  Bills: '#FFB300', Entertainment: '#F06292', Health: '#26C6DA', Investment: '#FFD740', Education: '#CDDC39',
  UPI: '#7E57C2', Cash: '#A5D6A7', Income: '#66BB6A', 'Friend Transfer': '#26A69A', 'Loan/Dues': '#8D6E63', Other: '#78909C',
};
export const CATEGORIES = Object.keys(CATEGORY_META);
export const GROUPS = [
  { name: 'Essentials', color: '#4CAF50', cats: ['Food', 'Groceries', 'Bills', 'Health'] },
  { name: 'Transport', color: '#29B6F6', cats: ['Transport', 'Uber'] },
  { name: 'Lifestyle', color: '#CE93D8', cats: ['Shopping', 'Entertainment'] },
  { name: 'Education', color: '#CDDC39', cats: ['Education'] },
  { name: 'Transfers', color: '#7E57C2', cats: ['UPI', 'Cash', 'Friend Transfer', 'Loan/Dues'] },
  { name: 'Investments', color: '#FFD740', cats: ['Investment'] },
  { name: 'Income', color: '#66BB6A', cats: ['Income'] },
  { name: 'Other', color: '#78909C', cats: ['Other'] },
];
// Rows from an imported file or the saved visit: anything the screens would render or sort must have the right type.
const text = (v) => v == null || typeof v === 'string';
const num = (v) => v == null || Number.isFinite(v);
export const validRows = (rows) => Array.isArray(rows) && new Set(rows.map((t) => t?.id)).size === rows.length && rows.every((t) => t
  && Number.isSafeInteger(t.id) && Number.isFinite(t.ts) && Math.abs(t.ts) <= 8.64e15 && Number.isFinite(t.amount) && t.amount > 0
  && ['expense', 'income', 'self'].includes(t.type) && CATEGORIES.includes(t.category)
  && [t.merchant, t.counterparty, t.note, t.raw, t.account, t.source].every(text) && num(t.settlesId) && num(t.owed));
const TRANSFERS = ['Friend Transfer', 'Loan/Dues'];
const NON_SPEND = ['Investment', ...TRANSFERS];

const DAY = 86400000;
const round2 = (n) => Math.round(n * 100) / 100;
export const money = (n) => '₹' + Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const rupees = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
export const dayStart = (ts) => { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
export const monthRange = (now, back = 0) => {
  const d = new Date(now);
  return { from: new Date(d.getFullYear(), d.getMonth() - back, 1).getTime(), to: new Date(d.getFullYear(), d.getMonth() - back + 1, 1).getTime() - 1 };
};
export const RANGES = {
  month: { label: 'This month', of: (now) => monthRange(now) },
  lastmonth: { label: 'Last month', of: (now) => monthRange(now, 1) },
  '3months': { label: 'Last 3 months', of: (now) => ({ from: monthRange(now, 2).from, to: monthRange(now).to }) },
};
const inRange = (t, r) => t.ts >= r.from && t.ts <= r.to;
export const dayLabel = (ts) => new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
export const dateTime = (ts) => dayLabel(ts) + ', ' + new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
export const nameOf = (t) => t.merchant || t.counterparty || t.source || 'Unknown';

export function groupByDay(rows, now) {
  const today = dayStart(now), yesterday = dayStart(today - DAY / 2);
  const map = new Map();
  for (const t of [...rows].sort((a, b) => b.ts - a.ts)) {
    const k = dayStart(t.ts);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(t);
  }
  return [...map].map(([k, data]) => ({ title: k === today ? 'Today' : k === yesterday ? 'Yesterday' : new Date(k).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), data }));
}

// ── Totals (db.ts) ──────────────────────────────────────────────────────────
export function summarize(rows, range) {
  let received = 0, invested = 0, transferred = 0;
  const cats = {}, days = {};
  for (const t of rows) {
    if (!inRange(t, range) || t.type === 'self') continue;
    if (t.category === 'Investment' && t.type === 'expense') invested += t.amount;
    if (TRANSFERS.includes(t.category)) transferred += t.type === 'expense' ? t.amount : -t.amount;
    if (t.settlesId != null || NON_SPEND.includes(t.category)) continue;
    if (t.type === 'income') received += t.amount;
    cats[t.category] = (cats[t.category] || 0) + (t.type === 'expense' ? t.amount : -t.amount);
    if (t.type === 'expense') days[dayStart(t.ts)] = (days[dayStart(t.ts)] || 0) + t.amount;
  }
  const byCategory = Object.entries(cats).map(([category, total]) => ({ category, total: round2(total) })).sort((a, b) => b.total - a.total);
  const spent = round2(byCategory.reduce((s, c) => s + Math.max(c.total, 0), 0));
  const byDay = Object.entries(days).map(([day, total]) => ({ day: Number(day), total: round2(total) })).sort((a, b) => a.day - b.day);
  return { spent, received: round2(received), net: round2(received - spent), invested: round2(invested), transferred: round2(transferred), byCategory, byDay };
}

// Whole days before today inside the range, for the per-day figure.
export function completedDays(range, now) {
  const end = Math.min(dayStart(Math.min(range.to, now)), dayStart(dayStart(now) - DAY / 2));
  return end < range.from ? 0 : Math.round((end - range.from) / DAY) + 1;
}

export function merchantTotals(rows, range) {
  const m = new Map();
  for (const t of rows) {
    if (t.type !== 'expense' || !inRange(t, range)) continue;
    const e = m.get(nameOf(t)) || { merchant: nameOf(t), total: 0, count: 0, first: t.ts, last: t.ts };
    e.total = round2(e.total + t.amount); e.count += 1; e.first = Math.min(e.first, t.ts); e.last = Math.max(e.last, t.ts);
    m.set(e.merchant, e);
  }
  return [...m.values()].sort((a, b) => b.total - a.total);
}
export const recurring = (rows, range) => merchantTotals(rows, range).filter((m) => m.count >= 2)
  .map((m) => ({ ...m, amount: round2(m.total / m.count), every: Math.round((m.last - m.first) / DAY / (m.count - 1)) }))
  .sort((a, b) => b.count - a.count);

export function uberSummary(rows, range) {
  const rides = rows.filter((t) => t.category === 'Uber' && t.type === 'expense' && t.settlesId == null && inRange(t, range));
  const rideIds = new Set(rows.filter((t) => t.category === 'Uber' && t.type === 'expense' && inRange(t, range)).map((t) => t.id));
  const back = rows.filter((t) => rideIds.has(t.settlesId) || (t.category === 'Uber' && t.type === 'income' && t.settlesId == null && inRange(t, range)));
  const sum = (list) => round2(list.reduce((s, t) => s + t.amount, 0));
  return { spent: sum(rides), reimbursed: sum(back), net: round2(sum(rides) - sum(back)), rideCount: rides.length, reimbursementCount: back.length, activeDays: new Set(rides.map((t) => dayStart(t.ts))).size };
}

// ── Settling up (settle.ts) ─────────────────────────────────────────────────
export function suggestSettlements(rows, now) {
  const month = monthRange(now);
  const rides = rows.filter((t) => t.category === 'Uber' && t.type === 'expense' && t.settlesId == null && t.owed > 0 && inRange(t, month))
    .map((r) => ({ ...r, outstanding: round2(r.owed - rows.filter((s) => s.settlesId === r.id).reduce((a, s) => a + s.amount, 0)) }))
    .filter((r) => r.outstanding > 0.005);
  const known = new Set(rows.filter((s) => s.settlesId != null && s.counterparty).map((s) => s.counterparty));
  const out = [];
  for (const c of rows) {
    if (c.type === 'self' || c.settlesId != null || c.category === 'Uber' || c.category === 'Investment' || c.ts < now - 30 * DAY) continue;
    let best = null;
    for (const ride of rides) {
      const income = c.type === 'income';
      const target = income ? ride.outstanding : ride.amount;
      const days = (c.ts - ride.ts) / DAY;
      if ((!income && !c.counterparty) || days < -0.5 || days > 30 || !(target > 0) || c.amount > target * 5) continue;
      let score, reason;
      if (Math.abs(c.amount - target) <= 0.5) { score = 55; reason = money(c.amount) + (income ? " exactly covers what you're owed on this ride" : ' exactly matches your recorded share'); }
      else if (Math.abs(c.amount - ride.amount) <= 0.5) { score = 45; reason = money(c.amount) + ' matches one share of this ride'; }
      else if (c.amount < target && c.amount / target >= 0.2) { score = 25; reason = money(c.amount) + ' is part of the ' + money(target) + ' outstanding'; }
      else continue;
      score += days <= 3 ? 25 : days <= 7 ? 15 : days <= 14 ? 5 : 0;
      if (c.counterparty && known.has(c.counterparty)) { score += 30; reason += ' · this person has settled a ride before'; }
      if (/\b(salary|payroll|interest|cashback|dividend|refund|reversal|maturity)\b/i.test((c.merchant || '') + ' ' + (c.raw || ''))) score -= 45;
      if (score >= 40 && (!best || score > best.score)) best = { score, reason, candidate: c, ride };
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 5);
}

// ── Reading a text (parser.ts + categories.ts) ──────────────────────────────
const NOT_REAL = [
  [/will be (?:debited|credited)/i, 'It says money will move later, so nothing has happened yet.'],
  [/could not|failed|declined|unsuccessful|reversed request/i, 'The payment did not go through.'],
  [/\botp\b/i, 'It is a one-time password, not a payment.'],
  [/e-?mandate|autopay.*(?:set|registered)/i, 'It only sets up an autopay.'],
  [/requested money|has requested/i, 'Someone asked for money. None has moved.'],
];
const EXPENSE_RE = /\b(debited|spent|charged|sent|paid|purchase|withdrawn|w\/d)\b/i;
const INCOME_RE = /\b(credited|received|refund)\b/i;
const NOISE_RE = /\s+(on\s+\d{1,2}[-/]\w+[-/]\w+|ref\w*[:\s]+\S+|avl\s*bal\w*.*|a\/c\s*\w+|\bacct\b.*|\baccount\b.*)/i;

export function parseTransaction(body) {
  const blocked = NOT_REAL.find(([re]) => re.test(body));
  if (blocked) return { ignored: blocked[1] };
  const m = body.match(/(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d{1,2})?)/i);
  const amount = m ? parseFloat(m[1].replace(/,/g, '')) : 0;
  if (!(amount > 0)) return { ignored: 'There is no amount in it.' };
  const out = EXPENSE_RE.test(body), into = INCOME_RE.test(body);
  if (!out && !into) return { ignored: 'It does not say money was debited or credited.' };
  // The demo texts only ever carry one direction, so refunds read as money in.
  const isExpense = out && !into;
  let merchant = null;
  const re = isExpense ? /\b(?:at|to|towards)\s+(?!your\b)([^,;:!\n]+)/gi : /\b(?:at|to|towards|from)\s+(?!your\b)([^,;:!\n]+)/gi;
  for (const hit of body.matchAll(re)) {
    const raw = hit[1].split(/\.\s/)[0].replace(NOISE_RE, '').replace(/[.,;!?]+$/, '').trim();
    if (raw && !/^\d+$/.test(raw)) { merchant = raw; break; }
  }
  const account = body.match(/a\/c\s*(?:no\.?\s*)?(?:x+|ending(?:\s+in)?)\s*(\d{3,4})\b/i)?.[1] || null;
  const bal = body.match(/(?:avl\.?\s*bal(?:ance)?|available\s+balance|\bbal\b)\s*[:\s]*(?:rs\.?|₹|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i);
  return { amount, merchant, counterparty: null, account, isExpense, balance: bal ? parseFloat(bal[1].replace(/,/g, '')) : null };
}

const KEYWORDS = [
  ['Food', ['swiggy', 'zomato', 'dominos', 'starbucks', 'mcdonald', 'kfc', 'cafe', 'restaurant', 'food', 'pizza', 'biryani', 'canteen', 'bakery']],
  ['Groceries', ['bigbasket', 'blinkit', 'zepto', 'dmart', 'instamart', 'jiomart', 'grocery', 'supermarket', 'vegetables']],
  ['Uber', ['uber']],
  ['Transport', ['irctc', 'rapido', 'redbus', 'fastag', 'metro', 'fuel', 'petrol']],
  ['Shopping', ['amazon', 'flipkart', 'myntra', 'ajio', 'store']],
  ['Bills', ['electricity', 'recharge', 'broadband', 'bill', 'rent']],
  ['Entertainment', ['netflix', 'spotify', 'bookmyshow', 'hotstar', 'cinema']],
  ['Health', ['pharmacy', 'apollo', 'clinic', 'medical', '1mg']],
];
const hasWord = (hay, word) => new RegExp('(^|[^a-z0-9])' + word + '($|[^a-z0-9])', 'i').test(hay);
export const merchantKey = (merchant, counterparty) => (counterparty || merchant || '').trim().toLowerCase().replace(/\s+/g, ' ') || null;
export const learnable = (key) => !!key && !/^\d{1,5}$/.test(key);

export function categorize(merchant, counterparty, rules, isExpense) {
  const key = merchantKey(merchant, counterparty);
  if (learnable(key) && Object.hasOwn(rules, key)) return rules[key];
  const name = ((merchant || '') + ' ' + (counterparty || '')).toLowerCase();
  const hit = KEYWORDS.find(([, words]) => words.some((w) => hasWord(name, w)))?.[0];
  if (isExpense) return hit || 'Other';
  return hit || (name.includes('@') ? 'Friend Transfer' : 'Income');
}

// The three texts the demo button sends, in turn. The app reads the literal words.
export function sampleTexts(now, balance) {
  const d = new Date(now), date = d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' }).replaceAll('/', '-');
  const bal = (n) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return [
    { kind: 'Payment', sender: 'Sample Bank', body: 'Rs.349.00 debited from A/c XX4021 to SWIGGY on ' + date + '. Avl Bal Rs.' + bal(balance - 349) },
    { kind: 'Refund', sender: 'Sample Bank', body: 'Refund of Rs.219.00 credited to your A/c XX4021 from BLINKIT. Avl Bal Rs.' + bal(balance + 219) },
    { kind: 'Promo', sender: 'Sample Offers', body: 'Big sale! Flat Rs.500 cashback will be credited on your next order. T&C apply.' },
  ];
}

// ── Sample data ─────────────────────────────────────────────────────────────
function prng(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// About three months of rows up to "now". Nothing is ever dated in the future, and the current
// month always has rows, even just after midnight on the 1st.
export function seedRows(now = Date.now()) {
  const rand = prng(4021);
  const rows = [];
  let id = 1;
  const add = (ts, type, amount, category, merchant, extra) => {
    const row = { id: id++, ts, type, amount, category, merchant, counterparty: null, note: '', raw: null, account: '4021', settlesId: null, owed: null, source: 'SMS', ...extra };
    rows.push(row);
    return row;
  };
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const between = (a, b) => Math.round(a + rand() * (b - a));
  const month = monthRange(now).from;
  const recent = (daysAgo) => Math.max(month, Math.min(now - 60000, now - daysAgo * DAY));

  for (let back = 2; back >= 0; back--) {
    const start = new Date(monthRange(now, back).from);
    const days = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
    const at = (day, h, m) => new Date(start.getFullYear(), start.getMonth(), day, h, m).getTime();
    const on = (day, h, m, ...row) => { const ts = at(day, h, m); if (ts <= now) add(ts, ...row); };
    // Salary and rent land first thing on the 1st, so they exist from the first minute.
    add(Math.max(start.getTime(), Math.min(at(1, 0, 5), now)), 'income', 48000, 'Income', 'Salary Nimbus Labs');
    add(Math.max(start.getTime(), Math.min(at(1, 0, 20), now)), 'expense', 14000, 'Bills', 'Flat Rent');
    on(3, 9, 0, 'expense', 5000, 'Investment', 'Sample Mutual Fund SIP');
    on(4, 20, 15, 'self', 4000, 'Other', 'Own savings account', { note: 'Moved to savings' });
    on(5, 8, 0, 'expense', 499, 'Entertainment', 'Netflix');
    on(7, 8, 0, 'expense', 119, 'Entertainment', 'Spotify');
    on(9, 11, 30, 'expense', 349, 'Bills', 'Mobile Recharge');
    on(11, 18, 10, 'expense', between(980, 1420), 'Bills', 'City Electricity Bill');
    on(13, 10, 0, 'expense', 799, 'Bills', 'Fibre Broadband');
    on(15, 16, 45, 'expense', between(900, 2100), 'Shopping', 'Amazon');
    on(17, 12, 20, 'income', 399, 'Shopping', 'Amazon', { note: 'Refund for a returned cable' });
    on(21, 19, 5, 'expense', between(1100, 1900), 'Shopping', 'Myntra');
    on(19, 13, 0, 'expense', between(220, 640), 'Health', 'Apollo Pharmacy');
    for (let day = 1; day <= days; day++) {
      if (day % 2 === 0) on(day, 9, between(5, 55), 'expense', pick([40, 50, 60]), 'Transport', 'Metro Card');
      if (day % 3 === 1) on(day, 21, between(0, 55), 'expense', between(180, 520), 'Food', pick(['SWIGGY', 'Zomato', 'SWIGGY']));
      if (day % 7 === 6) on(day, 11, between(0, 55), 'expense', between(380, 1250), 'Groceries', pick(['BLINKIT', 'Zepto', 'DMart']));
      if (day % 5 === 2) on(day, 18, between(0, 55), 'expense', between(90, 240), 'Food', pick(['Corner Cafe', 'College Canteen']));
      if (day % 6 === 4) on(day, 22, between(0, 55), 'expense', between(140, 380), 'Uber', 'Uber');
    }
  }
  // One older split that was already paid back.
  const lastMonth = monthRange(now, 1).from;
  const old = add(lastMonth + 9 * DAY + 20 * 3600000, 'expense', 130, 'Uber', 'Uber', { owed: 130, note: 'Split ₹260 ÷ 2' });
  add(old.ts + DAY / 4, 'income', 130, 'Friend Transfer', null, { counterparty: 'meera.s@samplebank', settlesId: old.id });
  // A ride still to be settled, with the two payments that match it.
  const ride = add(recent(2), 'expense', 140, 'Uber', 'Uber', { owed: 280, note: 'Split ₹420 ÷ 3, your share', source: 'Manual' });
  add(Math.max(ride.ts, recent(1.5)), 'income', 140, 'Friend Transfer', null, { counterparty: 'meera.s@samplebank' });
  add(Math.max(ride.ts, recent(1)), 'income', 140, 'Friend Transfer', null, { counterparty: 'kabir.demo@samplebank' });
  // Two the app could not place, for the review queue.
  add(recent(0.8), 'expense', 260, 'Other', null, { counterparty: 'ravi.kirana@samplebank' });
  add(recent(3), 'expense', 180, 'Other', null, { counterparty: 'ravi.kirana@samplebank' });
  return rows;
}

export const seedState = (now = Date.now()) => ({
  rows: seedRows(now),
  rules: { netflix: 'Entertainment' },
  budgets: { overall: 32000, Food: 4000, Groceries: 3500, Shopping: 3000, Transport: 900 },
  balances: { 4021: { balance: 38460, updatedAt: now } },
  profile: { name: 'Sample User', phones: '', upi: 'sample@upi', accounts: '4021' },
  apps: [{ name: 'Sample Bank', bank: true, on: true }, { name: 'Sample UPI', bank: true, on: true }],
  texts: 0,
});
