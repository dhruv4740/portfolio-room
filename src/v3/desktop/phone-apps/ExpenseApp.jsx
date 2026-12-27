// ExpenseApp.jsx: browser rebuild of the current Expense Tracker app (React Native).
// Tabs, screens and colours follow the app; rows are invented and every figure is computed
// from them (see expenseData.js). State lasts for the visit, in sessionStorage.
import { useEffect, useRef, useState } from 'react';
import {
  CATEGORIES, CATEGORY_META, GROUPS, RANGES, categorize, completedDays, dateTime, dayLabel, groupByDay, learnable,
  merchantKey, merchantTotals, money, monthRange, nameOf, parseTransaction, recurring, rupees, sampleTexts, seedState,
  suggestSettlements, summarize, uberSummary, dayStart,
} from './expenseData.js';
import './expense.css';

const KEY = 'v3:expense:1';
function load() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY));
    if (saved?.rows) return saved;
  } catch { /* private mode or bad data */ }
  return seedState();
}

const PATHS = {
  home: 'M3 11 12 3l9 8M5 10v10h14V10',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  stats: 'M4 20V11M10 20V4M16 20v-7M22 20H2',
  settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  back: 'M19 12H5M11 6l-6 6 6 6',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 20 20',
  filter: 'M3 5h18l-7 8v6l-4-2v-4z',
  plus: 'M12 5v14M5 12h14',
  car: 'M5 11l2-5h10l2 5M3 11h18v6H3zM6 17v2M18 17v2M7 14h.01M17 14h.01',
  close: 'M6 6l12 12M18 6 6 18',
  right: 'M9 5l7 7-7 7',
  message: 'M4 5h16v11H9l-5 4z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  upload: 'M12 20V9M7 13l5-5 5 5M5 4h14',
};
const Icon = ({ name, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
);

const colorOf = (c) => CATEGORY_META[c] || CATEGORY_META.Other;
// Small stand-ins for the app's category icons.
const CAT_ICON = {
  Food: 'M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 3c-2 2-3 5-2 9h3v9', Groceries: 'M3 4h3l2 11h10l2-8H7M9 20h.01M17 20h.01',
  Transport: 'M5 11l2-5h10l2 5M3 11h18v6H3zM6 17v2M18 17v2', Uber: 'M5 11l2-5h10l2 5M3 11h18v6H3zM6 17v2M18 17v2',
  Shopping: 'M5 8h14l-1 13H6zM9 8a3 3 0 0 1 6 0', Bills: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  Entertainment: 'M4 5h16v14H4zM8 5v14M16 5v14M4 12h16', Health: 'M4 7h16v13H4zM9 7V4h6v3M12 10v7M8.5 13.5h7',
  Investment: 'M4 20V11M10 20V4M16 20v-7M22 20H2', Education: 'M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5',
  UPI: 'M4 8h15l-4-4M20 16H5l4 4', Cash: 'M3 6h18v12H3zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  Income: 'M3 17l6-6 4 4 8-8M15 7h6v6', 'Friend Transfer': 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c1-8 15-8 16 0',
  'Loan/Dues': 'M3 7h16v13H3zM3 7l13-3v3M15 13h.01', Other: 'M5 12h.01M12 12h.01M19 12h.01',
};
const Chip = ({ category }) => (
  <span className="ex-chip" style={{ '--c': colorOf(category) }}>
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={CAT_ICON[category] || CAT_ICON.Other} /></svg>
    {category}
  </span>
);
const Amount = ({ value, type, big }) => (
  <span className={'ex-amt is-' + type + (big ? ' is-big' : '')}>{type === 'expense' ? '-' : type === 'income' ? '+' : '±'}{money(value)}</span>
);
const Section = ({ title, children }) => (<><h3 className="ex-section">{title}</h3>{children}</>);
const Empty = ({ title, sub }) => (<div className="ex-empty"><b>{title}</b>{sub && <small>{sub}</small>}</div>);
const Seg = ({ options, value, onChange, label }) => (
  <div className="ex-seg" role="group" aria-label={label}>
    {options.map(([v, text]) => <button type="button" key={v} aria-pressed={value === v} onClick={() => onChange(v)}>{text}</button>)}
  </div>
);

function Dialog({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.querySelector('button')?.focus({ preventScroll: true }); }, []);
  return (
    <div className="ex-overlay">
      <div className="ex-dialog" role="dialog" aria-label={title} ref={ref}>
        <div className="ex-row">
          <b className="ex-grow ex-dialog-title">{title}</b>
          {/* First button on purpose: the phone's Back presses it. */}
          <button type="button" className="ex-icon" data-phone-dialog-close aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

const CategoryPicker = ({ value, onPick }) => GROUPS.map((g) => (
  <div key={g.name}>
    <small className="ex-group">{g.name.toUpperCase()}</small>
    <div className="ex-wrap">
      {g.cats.map((c) => <button type="button" key={c} className="ex-pick" aria-pressed={value === c} onClick={() => onPick(c)}><Chip category={c} /></button>)}
    </div>
  </div>
));

function Donut({ data, value, label }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (!total) return <Empty title="No data yet" sub="Transactions will appear here once captured." />;
  let at = 0;
  return (
    <div className="ex-donut">
      <svg viewBox="0 0 42 42" aria-hidden="true">
        {data.map((d) => {
          const len = (d.value / total) * 100;
          const el = <circle key={d.label} data-slice={d.label} data-value={d.value} cx="21" cy="21" r="15.915" fill="none" stroke={d.color} strokeWidth="8" strokeDasharray={Math.max(len - 0.5, 0.2) + ' ' + (100 - Math.max(len - 0.5, 0.2))} strokeDashoffset={25 - at} />;
          at += len;
          return el;
        })}
      </svg>
      <div><b data-testid="donut-total">{value}</b><small>{label}</small></div>
    </div>
  );
}

function Trend({ points }) {
  const [at, setAt] = useState(null);
  if (!points.length) return <Empty title="No trend data" />;
  const max = Math.max(...points.map((p) => p.total));
  const x = (i) => (points.length === 1 ? 160 : 6 + (i * 308) / (points.length - 1));
  const y = (v) => 108 - (v / max) * 96;
  // Curved like the app's chart. Flat control handles keep it from dipping below zero.
  const line = points.map((p, i) => {
    const to = x(i).toFixed(1) + ' ' + y(p.total).toFixed(1);
    if (!i) return 'M' + to;
    const mid = ((x(i - 1) + x(i)) / 2).toFixed(1);
    return 'C' + mid + ' ' + y(points[i - 1].total).toFixed(1) + ' ' + mid + ' ' + y(p.total).toFixed(1) + ' ' + to;
  }).join(' ');
  const sel = points[Math.min(at ?? points.length - 1, points.length - 1)];
  const i = points.indexOf(sel);
  const pick = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * 320;
    setAt(points.reduce((best, _, j) => (Math.abs(x(j) - px) < Math.abs(x(best) - px) ? j : best), 0));
  };
  return (
    <div className="ex-trend">
      <small>{dayLabel(sel.day)}: {rupees(sel.total)}</small>
      <svg viewBox="0 0 320 114" role="img" aria-label="Daily spend chart" onPointerDown={pick} onPointerMove={(e) => e.buttons && pick(e)}>
        {[12, 44, 76, 108].map((g) => <line key={g} x1="0" x2="320" y1={g} y2={g} className="ex-rule" />)}
        <path d={line + ' L' + x(points.length - 1) + ' 108 L' + x(0) + ' 108 Z'} fill="rgba(61,220,132,.18)" />
        <path d={line} fill="none" stroke="#3DDC84" strokeWidth="2" />
        <circle cx={x(i)} cy={y(sel.total)} r="4" fill="#3DDC84" />
      </svg>
      <div className="ex-row ex-axis"><small>{dayLabel(points[0].day)}</small><small>{dayLabel(points[points.length - 1].day)}</small></div>
    </div>
  );
}

const Progress = ({ value, max, color, name, onClick }) => {
  const over = value > max;
  return (
    <button type="button" className={'ex-budget' + (over ? ' is-over' : '')} data-testid={'budget-' + name} data-over={over} onClick={onClick}>
      <span className="ex-row"><span className="ex-grow">{name}</span><b>{rupees(value)} / {rupees(max)}</b></span>
      <span className="ex-bar"><i style={{ width: Math.min(100, Math.max(0, (value / max) * 100)) + '%', background: over ? '#FF5C5C' : color }} /></span>
    </button>
  );
};

const Row = ({ t, onOpen, fresh }) => (
  <button type="button" className={'ex-tx' + (fresh ? ' is-fresh' : '')} onClick={() => onOpen(t.id)}
    data-testid="tx" data-id={t.id} data-type={t.type} data-amount={t.amount} data-category={t.category} data-settles={t.settlesId ?? ''}>
    <Chip category={t.category} />
    <span className="ex-grow ex-tx-mid">
      <b>{nameOf(t)}</b>
      <small>{dateTime(t.ts)}{t.type === 'self' && <em className="ex-badge">Self</em>}{t.settlesId != null && <em className="ex-badge">Settled</em>}{fresh && <em className="ex-badge is-new">New</em>}</small>
    </span>
    <Amount value={t.amount} type={t.type} />
  </button>
);

const Legend = ({ color, label, value, off, onClick }) => (
  <button type="button" className={'ex-legend' + (off ? ' is-off' : '')} aria-pressed={off === undefined ? undefined : !off} onClick={onClick} data-testid={'legend-' + label}>
    <i style={{ background: color }} /><span className="ex-grow">{label}</span><b data-value={value}>{rupees(value)}</b>
  </button>
);

// ── Dashboard ───────────────────────────────────────────────────────────────
function Dashboard({ data, now, go, excluded, toggle, openDialog, simulate, busy }) {
  const range = monthRange(now);
  const sum = summarize(data.rows, range);
  const prev = summarize(data.rows, monthRange(now, 1));
  const spent = sum.spent - sum.byCategory.reduce((s, c) => s + (excluded.includes(c.category) && c.total > 0 ? c.total : 0), 0);
  const cats = sum.byCategory.filter((c) => c.total > 0);
  const review = data.rows.filter((t) => t.category === 'Other' && t.type === 'expense').length;
  const uber = uberSummary(data.rows, range);
  const days = completedDays(range, now);
  const top = merchantTotals(data.rows, range)[0];
  const biggest = data.rows.filter((t) => t.type === 'expense' && t.ts >= range.from && t.ts <= range.to).sort((a, b) => b.amount - a.amount)[0];
  const budgets = Object.entries(data.budgets).filter(([, v]) => v > 0);
  const spendOf = (c) => (c === 'overall' ? sum.spent : sum.byCategory.find((b) => b.category === c)?.total || 0);
  // More received is good, more spent is bad. No change counts as received holding up.
  const delta = (cur, was, income) => {
    if (!(was > 0)) return null;
    const d = ((cur - was) / was) * 100;
    const up = income ? d >= 0 : d > 0;
    return <small className={up === income ? 'ex-good' : 'ex-bad'}>{up ? '▲' : '▼'} {Math.abs(d).toFixed(0)}% vs last mo</small>;
  };
  return (
    <>
      <button type="button" className="ex-sim" onClick={simulate} disabled={busy}><Icon name="message" /><span><b>Simulate a payment text</b><small>Demo: sends a made-up bank SMS</small></span></button>
      {review > 0 && (
        <button type="button" className="ex-banner" onClick={() => go('review')}><span className="ex-grow">{review} transaction{review !== 1 ? 's' : ''} need categorizing</span><b>Review</b><Icon name="right" size={16} /></button>
      )}
      <div className="ex-card">
        <b>{new Date(now).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</b>
        <div className="ex-hero">
          <div><small>Spent</small><b className="ex-bad" data-testid="hero-spent">{rupees(spent)}</b>{delta(spent, prev.spent, false)}<small>{days > 0 ? rupees(spent / days) + '/day' : '—'}</small></div>
          <div><small>Received</small><b className="ex-good" data-testid="hero-received">{rupees(sum.received)}</b>{delta(sum.received, prev.received, true)}</div>
          <div><small>Net</small><b className={sum.net >= 0 ? 'ex-good' : 'ex-bad'}>{rupees(Math.abs(sum.net))}</b></div>
        </div>
        {sum.invested > 0 && <small>Invested: {rupees(sum.invested)} (not counted as spend)</small>}
        {sum.transferred !== 0 && <small>{sum.transferred > 0 ? 'Lent/paid out' : 'Received back'}: {rupees(Math.abs(sum.transferred))} (not counted as spend)</small>}
      </div>

      <Section title="Daily Spend"><div className="ex-card"><Trend points={sum.byDay} /></div></Section>

      <Section title="By Category">
        <div className="ex-card">
          <Donut data={cats.filter((c) => !excluded.includes(c.category)).map((c) => ({ label: c.category, value: c.total, color: colorOf(c.category) }))} value={rupees(spent)} label="spent" />
          {cats.map((c) => <Legend key={c.category} label={c.category} value={c.total} color={colorOf(c.category)} off={excluded.includes(c.category)} onClick={() => toggle(c.category)} />)}
          {excluded.length > 0 && <small>excluding {excluded.join(', ')}</small>}
        </div>
      </Section>

      <Section title="Uber">
        <button type="button" className="ex-card ex-row ex-link" onClick={() => go('uber')}>
          <Icon name="car" size={28} />
          <span className="ex-grow"><small>{uber.rideCount ? 'Uber this month (' + uber.rideCount + ' ride' + (uber.rideCount !== 1 ? 's' : '') + ')' : 'Uber this month, no rides yet'}</small><Amount value={uber.net} type={uber.net >= 0 ? 'expense' : 'income'} big /></span>
          <Icon name="right" />
        </button>
      </Section>

      <Section title="Budgets">
        {budgets.some(([c, limit]) => spendOf(c) > limit) && <div className="ex-warn" role="status">{data.budgets.overall > 0 && sum.spent > data.budgets.overall ? 'Overall budget exceeded!' : 'Some categories are over budget!'}</div>}
        <div className="ex-card">
          {budgets.length === 0 && <Empty title="No budgets set" />}
          {budgets.map(([c, limit]) => <Progress key={c} name={c === 'overall' ? 'Overall' : c} value={spendOf(c)} max={limit} color={c === 'overall' ? '#3DDC84' : colorOf(c)} onClick={() => openDialog({ kind: 'budget', category: c })} />)}
          <button type="button" className="ex-text" onClick={() => openDialog({ kind: 'budget', category: 'overall', choose: true })}>Set a budget</button>
        </div>
      </Section>

      <Section title="Last Known Balances">
        <div className="ex-card">
          {Object.entries(data.balances).map(([acc, b]) => (
            <button type="button" key={acc} className="ex-row ex-line" onClick={() => openDialog({ kind: 'balance', account: acc })}>
              <span className="ex-grow">A/c ••••{acc}</span><span className="ex-end"><b data-testid="balance">{rupees(b.balance)}</b><small>{dayLabel(b.updatedAt)}</small></span>
            </button>
          ))}
          <small>Best effort, from the SMS "Avl Bal". Not real time.</small>
        </div>
      </Section>

      <Section title="Quick Insights">
        <div className="ex-card ex-two">
          <div><small>Top Merchant</small><b>{top?.merchant || '—'}</b>{top && <small>{top.count} txn · {rupees(top.total)}</small>}</div>
          <div><small>Biggest Expense</small><b>{biggest ? nameOf(biggest) : '—'}</b>{biggest && <Amount value={biggest.amount} type="expense" />}</div>
        </div>
      </Section>
    </>
  );
}

// ── Transactions ────────────────────────────────────────────────────────────
const NO_FILTER = { search: '', preset: 'month', cats: [], types: [], self: true, min: '', max: '' };
const PRESETS = [['month', 'This month'], ['lastmonth', 'Last month'], ['last30', 'Last 30 days'], ['all', 'All time']];

function filterRows(rows, f, now) {
  const range = f.preset === 'month' || f.preset === 'lastmonth' ? RANGES[f.preset].of(now)
    : { from: f.preset === 'last30' ? dayStart(now - 29 * 86400000) : 0, to: now };
  const q = f.search.trim().toLowerCase();
  const min = parseFloat(f.min), max = parseFloat(f.max);
  return rows.filter((t) => t.ts >= range.from && t.ts <= range.to
    && (f.types.length ? f.types.includes(t.type) : f.self || t.type !== 'self')
    && (!f.cats.length || f.cats.includes(t.category))
    && (!q || [t.merchant, t.counterparty, t.raw, String(t.amount)].some((v) => v?.toLowerCase().includes(q)))
    && !(t.amount < min) && !(t.amount > max));
}

function Transactions({ data, now, filter, setFilter, openDialog, open, fresh }) {
  const rows = filterRows(data.rows, filter, now);
  const out = rows.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const inn = rows.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const active = filter.cats.length || filter.types.length || filter.min || filter.max || !filter.self || filter.preset !== 'month';
  return (
    <>
      <div className="ex-search">
        <Icon name="search" size={18} />
        <input value={filter.search} onChange={(e) => setFilter({ ...filter, search: e.target.value })} placeholder="Search transactions…" aria-label="Search transactions" />
        <button type="button" className={'ex-icon ex-accent' + (active ? ' is-on' : '')} aria-label="Filter" onClick={() => openDialog({ kind: 'filter' })}><Icon name="filter" /></button>
      </div>
      <small data-testid="list-summary">{PRESETS.find((p) => p[0] === filter.preset)[1]} · {rows.length} shown · debit {money(out)} · credit {money(inn)}</small>
      {rows.length === 0 && <Empty title="No transactions" sub="Transactions matching your filters will appear here." />}
      {groupByDay(rows, now).map((g) => (
        <Section key={g.title} title={g.title}>{g.data.map((t) => <Row key={t.id} t={t} onOpen={open} fresh={t.id === fresh} />)}</Section>
      ))}
    </>
  );
}

function FilterDialog({ filter, onApply, onClose }) {
  const [f, setF] = useState(filter);
  const flip = (k, v) => setF({ ...f, [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] });
  const chip = (on, text, onClick) => <button type="button" key={text} className="ex-pill" aria-pressed={on} onClick={onClick}>{text}</button>;
  return (
    <Dialog title="Filter" onClose={onClose}>
      <small className="ex-group">DATE RANGE</small>
      <div className="ex-wrap">{PRESETS.map(([v, text]) => chip(f.preset === v, text, () => setF({ ...f, preset: v })))}</div>
      <small className="ex-group">CATEGORIES</small>
      {GROUPS.map((g) => <div key={g.name}><small>{g.name}</small><div className="ex-wrap">{g.cats.map((c) => chip(f.cats.includes(c), c, () => flip('cats', c)))}</div></div>)}
      <small className="ex-group">TYPE</small>
      <div className="ex-wrap">{[['expense', 'Debit'], ['income', 'Credit'], ['self', 'Self']].map(([v, text]) => chip(f.types.includes(v), text, () => flip('types', v)))}</div>
      <label className="ex-row ex-toggle"><span className="ex-grow">Show self-transfers</span><input type="checkbox" role="switch" checked={f.self} onChange={(e) => setF({ ...f, self: e.target.checked })} /></label>
      <small className="ex-group">AMOUNT RANGE (₹)</small>
      <div className="ex-row">
        <input className="ex-input" inputMode="numeric" placeholder="Min" aria-label="Minimum amount" value={f.min} onChange={(e) => setF({ ...f, min: e.target.value })} />
        <input className="ex-input" inputMode="numeric" placeholder="Max" aria-label="Maximum amount" value={f.max} onChange={(e) => setF({ ...f, max: e.target.value })} />
      </div>
      <div className="ex-row ex-actions">
        <button type="button" className="ex-btn is-plain" onClick={() => setF({ ...NO_FILTER, search: f.search })}>Reset</button>
        <button type="button" className="ex-btn" onClick={() => onApply(f)}>Apply</button>
      </div>
    </Dialog>
  );
}

// ── Add / edit ──────────────────────────────────────────────────────────────
const localInput = (ts) => new Date(ts - new Date(ts).getTimezoneOffset() * 60000).toISOString().slice(0, 16);

function Edit({ tx, data, onSave, onDelete, onUnlink }) {
  const [amount, setAmount] = useState(tx ? String(tx.amount) : '');
  const [type, setType] = useState(tx?.type || 'expense');
  const [category, setCategory] = useState(tx?.category || 'Other');
  const [merchant, setMerchant] = useState(tx?.merchant || '');
  const [note, setNote] = useState(tx?.note || '');
  const [ts, setTs] = useState(tx?.ts || Date.now());
  const [always, setAlways] = useState(false);
  const [account, setAccount] = useState(Object.keys(data.balances)[0] || null);
  const [error, setError] = useState('');
  const move = (daysAgo) => { const d = new Date(Date.now() - daysAgo * 86400000), was = new Date(ts); d.setHours(was.getHours(), was.getMinutes(), 0, 0); setTs(Math.min(d.getTime(), Date.now())); };
  const save = () => {
    const value = Math.round(parseFloat(amount) * 100) / 100;
    if (!(value > 0)) { setError('Please enter a valid amount greater than 0.'); return; }
    onSave({ amount: value, type, category, merchant: merchant.trim() || null, note: note.trim(), ts }, always, account);
  };
  return (
    <>
      <Section title="Amount (₹)"><input className="ex-input ex-big" inputMode="decimal" placeholder="0.00" aria-label="Amount" value={amount} onChange={(e) => { setAmount(e.target.value); setError(''); }} /></Section>
      {error && <div className="ex-warn" role="alert">{error}</div>}
      <Section title="Type"><Seg label="Type" value={type} onChange={setType} options={[['expense', 'Debit'], ['income', 'Credit'], ['self', 'Self']]} /></Section>
      <Section title="Category"><CategoryPicker value={category} onPick={setCategory} /></Section>
      <Section title="Merchant"><input className="ex-input" placeholder="Merchant name" aria-label="Merchant" value={merchant} onChange={(e) => setMerchant(e.target.value)} /></Section>
      {tx?.counterparty && <small>From {tx.counterparty}</small>}
      <Section title="Date & Time">
        <input className="ex-input" type="datetime-local" aria-label="Date and time" value={localInput(ts)} max={localInput(Date.now())} onChange={(e) => { const v = new Date(e.target.value).getTime(); if (v) setTs(Math.min(v, Date.now())); }} />
        <div className="ex-row"><button type="button" className="ex-pill" onClick={() => move(0)}>Today</button><button type="button" className="ex-pill" onClick={() => move(1)}>Yesterday</button></div>
      </Section>
      {tx?.settlesId != null && (
        <Section title="Settlement">
          <div className="ex-card"><small>This payment is linked to another transaction, so it isn't counted as separate spending.</small><button type="button" className="ex-text" onClick={onUnlink}>Unlink and count it on its own</button></div>
        </Section>
      )}
      <Section title="Note (optional)"><textarea className="ex-input" rows="2" placeholder="Add a note…" aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} /></Section>
      {tx?.raw && <Section title="Original text"><div className="ex-card"><small>{tx.raw}</small></div></Section>}
      {!tx && type !== 'self' && (
        <Section title="Account (optional)">
          <div className="ex-wrap">{[null, ...Object.keys(data.balances)].map((a) => <button type="button" key={a || 'none'} className="ex-pill" aria-pressed={account === a} onClick={() => setAccount(a)}>{a || 'None'}</button>)}</div>
        </Section>
      )}
      {tx && <label className="ex-card ex-row ex-toggle"><span className="ex-grow">Always use this category for this merchant</span><input type="checkbox" role="switch" checked={always} onChange={(e) => setAlways(e.target.checked)} /></label>}
      <button type="button" className="ex-btn" onClick={save}>{tx ? 'Save Changes' : 'Add Transaction'}</button>
      {tx && <button type="button" className="ex-btn is-danger" onClick={onDelete}>Delete Transaction</button>}
    </>
  );
}

// ── Uber ────────────────────────────────────────────────────────────────────
function SplitFare({ onSave }) {
  const [f, setF] = useState({ total: '', people: '', paid: '', got: '' });
  const [adjust, setAdjust] = useState(false);
  const [ago, setAgo] = useState(0);
  const [error, setError] = useState('');
  const total = parseFloat(f.total) || 0, people = parseInt(f.people, 10) || 0;
  const share = people > 0 ? total / people : 0;
  const net = (parseFloat(f.paid) || 0) - (parseFloat(f.got) || 0);
  const field = (key, label, hint) => (
    <label className="ex-grow"><small>{label}</small><input className="ex-input" inputMode="decimal" placeholder={hint} value={f[key]} onChange={(e) => { setF({ ...f, [key]: e.target.value }); setError(''); }} /></label>
  );
  const save = () => {
    const adjusting = adjust && (f.paid || f.got);
    if (adjusting && net <= 0) { setError("Nothing to record. You weren't out of pocket on this one."); return; }
    if (!adjusting && !(total > 0 && people > 0)) { setError('Enter the total fare and how many people split it.'); return; }
    const mine = Math.round((adjusting ? net : share) * 100) / 100;
    const owed = adjusting ? (share ? (parseFloat(f.paid) || 0) - share - (parseFloat(f.got) || 0) : 0) : total - mine;
    const note = adjusting ? 'Paid ' + money(parseFloat(f.paid) || 0) + ', got back ' + money(parseFloat(f.got) || 0) : 'Split ' + money(total) + ' ÷ ' + people + ', your share';
    onSave({ amount: mine, owed: owed > 0.005 ? Math.round(owed * 100) / 100 : null, note, ts: Date.now() - ago * 86400000 }, !adjusting);
    setF({ total: '', people: '', paid: '', got: '' }); setAdjust(false);
  };
  return (
    <div className="ex-card">
      <b>Split a fare</b>
      <Seg label="Ride date" value={ago} onChange={setAgo} options={[[0, 'Today'], [1, 'Yesterday']]} />
      <div className="ex-row">{field('total', 'Total fare (₹)', '360')}{field('people', 'Split between', '3')}</div>
      <div className="ex-row"><span className="ex-grow">Your share</span><Amount value={share} type="expense" big /></div>
      <button type="button" className="ex-text" aria-expanded={adjust} onClick={() => setAdjust(!adjust)}>{adjust ? 'Hide adjustment' : 'Paid a different amount? Adjust'}</button>
      {adjust && <><div className="ex-row">{field('paid', 'You paid (₹)', '240')}{field('got', 'You got back (₹)', '120')}</div><div className="ex-row"><span className="ex-grow">Your net share</span><Amount value={Math.max(net, 0)} type="expense" /></div></>}
      {error && <div className="ex-warn" role="alert">{error}</div>}
      <button type="button" className="ex-btn" onClick={save}>Save as Uber expense</button>
    </div>
  );
}

function Uber({ data, now, open, saveSplit, link }) {
  const month = monthRange(now);
  const sum = uberSummary(data.rows, month);
  const week = new Date(dayStart(now)); week.setDate(week.getDate() - ((week.getDay() + 6) % 7));
  const wk = uberSummary(data.rows, { from: week.getTime(), to: now });
  const rows = data.rows.filter((t) => t.category === 'Uber' && t.ts >= month.from && t.ts <= month.to).sort((a, b) => b.ts - a.ts);
  const suggestions = suggestSettlements(data.rows, now);
  return (
    <>
      <div className="ex-card ex-center">
        <small>Net Uber spend this month</small>
        <b className="ex-hero-num" data-testid="uber-net">{money(sum.net)}</b>
        <small>{sum.rideCount} ride{sum.rideCount !== 1 ? 's' : ''}{sum.reimbursementCount ? ' · ' + sum.reimbursementCount + ' reimbursement' + (sum.reimbursementCount !== 1 ? 's' : '') : ''}</small>
        {sum.reimbursed > 0 && <small>{money(sum.spent)} spent · {money(sum.reimbursed)} reimbursed</small>}
      </div>
      <div className="ex-two">
        <div className="ex-card"><small>Avg per ride day (month)</small><Amount value={sum.activeDays ? Math.max(sum.net, 0) / sum.activeDays : 0} type="expense" /></div>
        <div className="ex-card"><small>Avg per ride day (week)</small><Amount value={wk.activeDays ? Math.max(wk.net, 0) / wk.activeDays : 0} type="expense" /></div>
      </div>
      <SplitFare onSave={saveSplit} />
      {suggestions.length > 0 && (
        <Section title="Settle up">
          <div className="ex-card">
            {suggestions.map((s) => (
              <div key={s.candidate.id} className="ex-row ex-line" data-testid="suggestion">
                <span className="ex-grow"><b>{nameOf(s.candidate)}</b><small>{dayLabel(s.candidate.ts)}</small><small>{s.reason}</small></span>
                <Amount value={s.candidate.amount} type={s.candidate.type} />
                <button type="button" className="ex-pill ex-accent" onClick={() => link(s)}>Link</button>
              </div>
            ))}
          </div>
        </Section>
      )}
      <Section title="This Month's Transactions">
        {rows.length === 0 && <Empty title="No Uber transactions this month" />}
        {rows.map((t) => <Row key={t.id} t={t} onOpen={open} />)}
      </Section>
    </>
  );
}

// ── Insights ────────────────────────────────────────────────────────────────
function Insights({ data, now, range, setRange, drill, setDrill, excluded, toggle }) {
  const sum = summarize(data.rows, RANGES[range].of(now));
  const shown = sum.byCategory.filter((c) => c.total > 0 && !excluded.includes(c.category));
  const spent = shown.reduce((s, c) => s + c.total, 0);
  const groups = GROUPS.map((g) => ({ ...g, total: sum.byCategory.reduce((s, c) => s + (g.cats.includes(c.category) && c.total > 0 ? c.total : 0), 0) })).filter((g) => g.total > 0);
  const inGroup = sum.byCategory.filter((c) => c.total > 0 && GROUPS.find((g) => g.name === drill)?.cats.includes(c.category));
  const slices = drill
    ? inGroup.filter((c) => !excluded.includes(c.category)).map((c) => ({ label: c.category, value: c.total, color: colorOf(c.category) }))
    : groups.map((g) => ({ label: g.name, value: g.total, color: g.color }));
  const days = completedDays(RANGES[range].of(now), now);
  const merchants = merchantTotals(data.rows, RANGES[range].of(now)).slice(0, 10);
  const repeats = recurring(data.rows, RANGES['3months'].of(now)).slice(0, 8);
  const bars = [['Debit', spent, '#FF5C5C'], ['Credit', sum.received, '#3DDC84']];
  const max = Math.max(spent, sum.received, 1);
  const merchantRow = (m, lead, meta, amount) => (
    <div className="ex-row ex-line" key={m.merchant}>{lead}<span className="ex-grow">{m.merchant}</span><span className="ex-end"><small>{meta}</small><Amount value={amount} type="expense" /></span></div>
  );
  return (
    <>
      <Seg label="Range" value={range} onChange={(v) => { setRange(v); setDrill(null); }} options={Object.entries(RANGES).map(([k, r]) => [k, r.label])} />
      <Section title="By Category">
        <div className="ex-card">
          <Donut data={slices} value={rupees(drill ? slices.reduce((s, d) => s + d.value, 0) : spent)} label={drill || 'spent'} />
          {drill && <button type="button" className="ex-text" onClick={() => setDrill(null)}>‹ All groups</button>}
          {drill
            ? inGroup.map((c) => <Legend key={c.category} label={c.category} value={c.total} color={colorOf(c.category)} off={excluded.includes(c.category)} onClick={() => toggle(c.category)} />)
            : groups.map((g) => <Legend key={g.name} label={g.name} value={g.total} color={g.color} onClick={() => setDrill(g.name)} />)}
          {excluded.length > 0 && <small>excluding {excluded.join(', ')}</small>}
          {sum.invested > 0 && <small>Invested: {rupees(sum.invested)} (not counted as spend)</small>}
        </div>
      </Section>
      <Section title="Daily Spend Trend"><div className="ex-card"><Trend key={range} points={sum.byDay} /><small>{days > 0 ? rupees(spent / days) + '/day' : '—'}</small></div></Section>
      <Section title="Debit vs Credit">
        <div className="ex-card ex-bars">
          {bars.map(([label, value, color]) => <div key={label}><small>{rupees(value)}</small><i style={{ height: Math.max(2, (value / max) * 130), background: color }} /><small>{label}</small></div>)}
        </div>
      </Section>
      <Section title="Top Merchants">
        <div className="ex-card">{merchants.length === 0 ? <Empty title="No merchants" /> : merchants.slice(0, 5).map((m, i) => merchantRow(m, <b className="ex-rank">{i + 1}</b>, m.count + ' txn', m.total))}</div>
      </Section>
      {merchants.some((m) => m.count >= 3) && (
        <Section title="Frequent Merchants (≥3)"><div className="ex-card">{merchants.filter((m) => m.count >= 3).map((m) => merchantRow(m, null, m.count + ' txn', m.total))}</div></Section>
      )}
      {repeats.length > 0 && (
        <Section title="Recurring & Subscriptions"><div className="ex-card">{repeats.map((r) => merchantRow(r, <b className="ex-rank">↺</b>, r.count + '× · ~' + r.every + 'd', r.amount))}</div></Section>
      )}
    </>
  );
}

// ── Review and learned rules ────────────────────────────────────────────────
function Review({ data, openDialog }) {
  const items = data.rows.filter((t) => t.category === 'Other' && t.type === 'expense').sort((a, b) => b.ts - a.ts);
  if (!items.length) return <Empty title="All caught up!" sub="No uncategorized transactions." />;
  return (
    <>
      <small>{items.length} transaction{items.length !== 1 ? 's' : ''} to review</small>
      {items.map((t) => (
        <button type="button" key={t.id} className="ex-card ex-row ex-link" data-testid="review-item" onClick={() => openDialog({ kind: 'pick', tx: t.id })}>
          <span className="ex-grow"><b>{nameOf(t)}</b><small>{dateTime(t.ts)}</small><small className="ex-good">Tap to categorize</small></span>
          <Amount value={t.amount} type="expense" />
        </button>
      ))}
    </>
  );
}

function Rules({ data, openDialog, remove }) {
  const rules = Object.entries(data.rules).sort(([a], [b]) => a.localeCompare(b));
  if (!rules.length) return <Empty title="No learned rules yet" sub="Rules are made when you recategorize a transaction and choose all from this merchant." />;
  return (
    <>
      <small>{rules.length} learned rule{rules.length !== 1 ? 's' : ''}</small>
      {rules.map(([key, category]) => (
        <div key={key} className="ex-card ex-row" data-testid="rule" data-key={key}>
          <button type="button" className="ex-grow ex-plain" onClick={() => openDialog({ kind: 'rule', key })}><b>{key}</b><Chip category={category} /></button>
          <button type="button" className="ex-icon ex-bad" aria-label={'Delete rule ' + key} onClick={() => remove(key)}><Icon name="trash" /></button>
        </div>
      ))}
    </>
  );
}

// ── Settings ────────────────────────────────────────────────────────────────
function Settings({ data, set, go, note, openDialog, importRows }) {
  const [profile, setProfile] = useState(data.profile);
  const [budgets, setBudgets] = useState(() => Object.fromEntries(Object.entries(data.budgets).map(([k, v]) => [k, String(v)])));
  const input = (label, key) => <label key={key}><small>{label}</small><input className="ex-input" value={profile[key]} onChange={(e) => setProfile({ ...profile, [key]: e.target.value })} /></label>;
  const budget = (label, key) => <label key={key}><small>{label}</small><input className="ex-input" inputMode="numeric" placeholder="e.g. 5000" value={budgets[key] ?? ''} onChange={(e) => setBudgets({ ...budgets, [key]: e.target.value })} /></label>;
  const download = (name, text, mime) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    note('Saved ' + name + ' with sample data');
  };
  const csv = () => ['date,type,amount,category,merchant,note', ...data.rows.map((t) => [new Date(t.ts).toISOString(), t.type, t.amount, t.category, nameOf(t), t.note].map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(','))].join('\n');
  const data_ = (icon, label, onClick) => <button type="button" className="ex-row ex-line" onClick={onClick}><Icon name={icon} size={18} /><span className="ex-grow">{label}</span><Icon name="right" size={16} /></button>;
  return (
    <>
      <Section title="Profile">
        <div className="ex-card">
          {input('Name', 'name')}{input('Phone numbers (comma-separated)', 'phones')}{input('UPI handles (comma-separated)', 'upi')}{input('Account last 4 digits (comma-separated)', 'accounts')}
          <button type="button" className="ex-btn" onClick={() => { set({ profile }); note('Profile saved'); }}>Save Profile</button>
        </div>
      </Section>
      <Section title="Budgets">
        <div className="ex-card">
          {budget('Overall monthly budget (₹)', 'overall')}
          <small>Per-category budgets (₹, leave blank to remove)</small>
          {CATEGORIES.filter((c) => c !== 'Investment' && c !== 'Income').map((c) => budget(c, c))}
          <button type="button" className="ex-btn" onClick={() => { set({ budgets: Object.fromEntries(Object.entries(budgets).map(([k, v]) => [k, parseFloat(v)]).filter(([, v]) => v > 0)) }); note('Budgets saved'); }}>Save Budgets</button>
        </div>
      </Section>
      <Section title="Apps to Capture Notifications From">
        <div className="ex-card">
          {data.apps.map((a) => (
            <div key={a.name} className="ex-row ex-line">
              <span className="ex-grow">{a.name}{a.bank && <small>Bank / UPI</small>}</span>
              <input type="checkbox" role="switch" aria-label={'Capture ' + a.name} checked={a.on} onChange={() => set({ apps: data.apps.map((x) => (x === a ? { ...x, on: !x.on } : x)) })} />
              <button type="button" className="ex-icon ex-bad" aria-label={'Remove ' + a.name} onClick={() => set({ apps: data.apps.filter((x) => x !== a) })}><Icon name="trash" size={18} /></button>
            </div>
          ))}
          <button type="button" className="ex-text" onClick={() => openDialog({ kind: 'apps' })}>+ Add App</button>
        </div>
      </Section>
      <Section title="Permissions"><div className="ex-card"><b>Notification Access</b><small>Granted on a real phone. This browser demo reads nothing.</small></div></Section>
      <Section title="Categorization"><div className="ex-card">{data_('list', 'Learned Merchant Rules', () => go('rules'))}</div></Section>
      <Section title="Data">
        <div className="ex-card">
          {data_('download', 'Export CSV', () => download('expenses-sample.csv', csv(), 'text/csv'))}
          {data_('download', 'Export JSON', () => download('expenses-sample.json', JSON.stringify(data.rows), 'application/json'))}
          <label className="ex-row ex-line ex-file"><Icon name="upload" size={18} /><span className="ex-grow">Restore from JSON</span><input type="file" accept="application/json" onChange={(e) => { importRows(e.target.files[0]); e.target.value = ''; }} /></label>
        </div>
      </Section>
      <Section title="About"><div className="ex-card"><b>ExpenseTracker v1.0</b><small>Local-only Android SMS and notification expense tracker. No backend, no cloud.</small></div></Section>
      <Section title="Demo"><button type="button" className="ex-btn is-danger" onClick={() => openDialog({ kind: 'reset' })}>Reset demo</button></Section>
    </>
  );
}

function AmountDialog({ title, value, onSave, onClose, children }) {
  const [v, setV] = useState(value);
  return (
    <Dialog title={title} onClose={onClose}>
      {children}
      <input className="ex-input ex-big" inputMode="decimal" aria-label={title} placeholder="0" value={v} onChange={(e) => setV(e.target.value)} />
      <button type="button" className="ex-btn" onClick={() => onSave(parseFloat(v))}>Save</button>
    </Dialog>
  );
}

// ── App ─────────────────────────────────────────────────────────────────────
const TABS = [['home', 'Home', 'home', 'Dashboard'], ['tx', 'Transactions', 'list', 'Transactions'], ['insights', 'Insights', 'stats', 'Insights'], ['settings', 'Settings', 'settings', 'Settings']];
const TITLES = { review: 'Categorize Transactions', rules: 'Learned Rules', uber: 'Uber Expenses' };

export default function ExpenseApp({ registerBack }) {
  const [data, setData] = useState(load);
  const [stack, setStack] = useState([{ name: 'home' }]);
  const [dialog, setDialog] = useState(null);
  const [toast, setToast] = useState(null);
  const [sms, setSms] = useState(null);
  const [fresh, setFresh] = useState(null);
  const [filter, setFilter] = useState(NO_FILTER);
  const [excluded, setExcluded] = useState([]);
  const [range, setRange] = useState('month');
  const [drill, setDrill] = useState(null);
  const [resets, setResets] = useState(0);
  const timers = useRef([]);
  const scroller = useRef(null);
  const now = Date.now();
  const view = stack[stack.length - 1];
  const latest = useRef(data);
  latest.current = data;

  const set = (patch) => setData((d) => ({ ...d, ...(typeof patch === 'function' ? patch(d) : patch) }));
  useEffect(() => { try { sessionStorage.setItem(KEY, JSON.stringify(data)); } catch { /* private mode */ } }, [data]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), toast.undo ? 6000 : 2600);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => { if (scroller.current) scroller.current.scrollTop = 0; }, [view.name, view.id]);

  const note = (message, undo) => setToast({ message, undo });
  const go = (name, params = {}) => { setToast(null); setStack((s) => [...s, { name, ...params }]); };
  const tabTo = (name) => { setToast(null); setDrill(null); setStack(name === 'home' ? [{ name }] : [{ name: 'home' }, { name }]); };
  const back = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
  useEffect(() => registerBack?.(() => {
    if (dialog) { setDialog(null); return true; }
    if (view.name === 'insights' && drill) { setDrill(null); return true; }
    if (stack.length < 2) return false;
    setToast(null); back();
    return true;
  }));

  const toggle = (c) => setExcluded((x) => (x.includes(c) ? x.filter((v) => v !== c) : [...x, c]));
  const open = (id) => go('edit', { id });
  const nextId = (rows) => rows.reduce((m, t) => Math.max(m, t.id), 0) + 1;
  const patchRows = (ids, patch) => set((d) => ({ rows: d.rows.map((t) => (ids.includes(t.id) ? { ...t, ...patch } : t)) }));

  // Saves a category for one row, and with "always" learns the merchant and fixes its other rows.
  function learn(rows, rules, tx, category) {
    const key = merchantKey(tx.merchant, tx.counterparty);
    if (!learnable(key)) return { rows, rules, count: 0 };
    let count = 0;
    const next = rows.map((t) => {
      if (t.id === tx.id || t.category === category || merchantKey(t.merchant, t.counterparty) !== key) return t;
      count += 1;
      return { ...t, category };
    });
    return { rows: next, rules: { ...rules, [key]: category }, count };
  }

  function save(tx, fields, always, account) {
    if (tx) {
      let rows = data.rows.map((t) => (t.id === tx.id ? { ...t, ...fields } : t));
      let rules = data.rules, count = 0;
      if (always && fields.category !== tx.category) ({ rows, rules, count } = learn(rows, rules, { ...tx, ...fields }, fields.category));
      set({ rows, rules });
      note(count ? 'Saved. ' + count + ' other row' + (count !== 1 ? 's' : '') + ' updated' : 'Saved');
    } else {
      const id = nextId(data.rows);
      const bal = data.balances[account];
      set({
        rows: [...data.rows, { id, counterparty: null, raw: null, account, settlesId: null, owed: null, source: 'Manual', ...fields }],
        balances: bal && fields.type !== 'self' ? { ...data.balances, [account]: { balance: bal.balance + (fields.type === 'expense' ? -fields.amount : fields.amount), updatedAt: Date.now() } } : data.balances,
      });
      setFresh(id);
      note('Added');
    }
    back();
  }

  function remove(tx) {
    const before = data.rows;
    set({ rows: data.rows.filter((t) => t.id !== tx.id).map((t) => (t.settlesId === tx.id ? { ...t, settlesId: null } : t)) });
    setDialog(null); back();
    note('Deleted ' + nameOf(tx), () => set({ rows: before }));
  }

  function commitRide(split) {
    const id = nextId(data.rows);
    set({ rows: [...data.rows, { id, type: 'expense', category: 'Uber', merchant: 'Uber', counterparty: null, raw: null, account: null, settlesId: null, source: 'Manual', ...split }] });
    setDialog(null);
    note('Uber expense saved');
  }
  function saveSplit(split, fair) {
    // A captured full fare on the same day is annotated, not entered twice.
    const existing = fair && data.rows.find((t) => t.category === 'Uber' && t.type === 'expense' && t.source !== 'Manual' && t.owed == null && dayStart(t.ts) === dayStart(split.ts) && t.amount >= split.amount);
    if (existing) setDialog({ kind: 'fare', split, existing });
    else commitRide(split);
  }

  function link(s) {
    patchRows([s.candidate.id], { settlesId: s.ride.id });
    note('Linked. ' + money(s.candidate.amount) + ' counted against the ride', () => patchRows([s.candidate.id], { settlesId: null }));
  }

  // The signature moment: a text arrives, the app reads the words, the list changes.
  function simulate() {
    timers.current.forEach(clearTimeout);
    setToast(null);
    const account = '4021';
    const balance = data.balances[account]?.balance ?? 38460;
    const texts = sampleTexts(Date.now(), balance);
    const text = texts[data.texts % texts.length];
    setSms({ ...text, result: null });
    const quick = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    timers.current = [setTimeout(() => {
      const parsed = parseTransaction(text.body);
      if (parsed.ignored) {
        setSms({ ...text, result: { ignored: parsed.ignored } });
        set((d) => ({ texts: d.texts + 1 }));
        return;
      }
      const ts = Date.now();
      const d = latest.current;
      const type = parsed.isExpense ? 'expense' : 'income';
      const category = categorize(parsed.merchant, parsed.counterparty, d.rules, parsed.isExpense);
      const id = nextId(d.rows);
      set({
        texts: d.texts + 1,
        rows: [...d.rows, { id, ts, type, amount: parsed.amount, category, merchant: parsed.merchant, counterparty: null, note: '', raw: text.body, account: parsed.account, settlesId: null, owed: null, source: 'SMS' }],
        balances: parsed.balance != null ? { ...d.balances, [parsed.account]: { balance: parsed.balance, updatedAt: ts } } : d.balances,
      });
      setFresh(id);
      setSms({ ...text, result: { ...parsed, id, category, type } });
    }, quick ? 250 : 1600)];
  }
  const viewNew = () => { setSms(null); setFilter(NO_FILTER); tabTo('tx'); };

  async function importRows(file) {
    try {
      const rows = JSON.parse(await file.text());
      if (!Array.isArray(rows) || !rows.every((t) => t && Number.isFinite(t.id) && Number.isFinite(t.ts) && Number.isFinite(t.amount) && t.amount > 0 && ['expense', 'income', 'self'].includes(t.type) && CATEGORIES.includes(t.category))) throw new Error('shape');
      set({ rows });
      note('Restored ' + rows.length + ' transactions');
    } catch { note('That file is not a demo export'); }
  }

  function reset() {
    timers.current.forEach(clearTimeout);
    setData(seedState()); setFilter(NO_FILTER); setExcluded([]); setRange('month'); setDrill(null); setFresh(null); setSms(null); setDialog(null);
    setResets((n) => n + 1);
    tabTo('home');
    note('Demo reset');
  }

  const tab = TABS.find((t) => t[0] === view.name);
  const tx = view.name === 'edit' ? data.rows.find((t) => t.id === view.id) : null;
  const title = tab ? tab[3] : view.name === 'edit' ? (view.id == null ? 'Add Transaction' : 'Edit Transaction') : TITLES[view.name];
  const close = () => setDialog(null);
  const picked = dialog?.kind === 'pick' ? data.rows.find((t) => t.id === dialog.tx) : null;

  return (
    <div className="expense-app-root" data-screen={view.name}>
      <header className="ex-head">
        {!tab && <button type="button" className="ex-icon ex-accent" aria-label="Previous screen" onClick={back}><Icon name="back" /></button>}
        <h2 className="ex-grow">{title}</h2>
        <span className="ex-tag">Sample data</span>
      </header>
      <div className="ex-scroll" ref={scroller} key={view.name + (view.id ?? '') + resets}>
        {view.name === 'home' && <Dashboard data={data} now={now} go={go} excluded={excluded} toggle={toggle} openDialog={setDialog} simulate={simulate} busy={!!sms && !sms.result} />}
        {view.name === 'tx' && <Transactions data={data} now={now} filter={filter} setFilter={setFilter} openDialog={setDialog} open={open} fresh={fresh} />}
        {view.name === 'insights' && <Insights data={data} now={now} range={range} setRange={setRange} drill={drill} setDrill={setDrill} excluded={excluded} toggle={toggle} />}
        {view.name === 'settings' && <Settings data={data} set={set} go={go} note={note} openDialog={setDialog} importRows={importRows} />}
        {view.name === 'edit' && (view.id == null || tx) && (
          <Edit tx={tx} data={data} onSave={(f, always, account) => save(tx, f, always, account)} onDelete={() => setDialog({ kind: 'delete', tx })}
            onUnlink={() => { patchRows([tx.id], { settlesId: null }); back(); note('Unlinked'); }} />
        )}
        {view.name === 'review' && <Review data={data} openDialog={setDialog} />}
        {view.name === 'rules' && <Rules data={data} openDialog={setDialog} remove={(key) => setDialog({ kind: 'unrule', key })} />}
        {view.name === 'uber' && <Uber data={data} now={now} open={open} saveSplit={saveSplit} link={link} />}
      </div>
      {view.name === 'tx' && <button type="button" className="ex-fab" aria-label="Add transaction" onClick={() => go('edit', { id: null })}><Icon name="plus" size={26} /></button>}
      {tab && (
        <nav className="ex-tabs" aria-label="Expense Tracker tabs">
          {TABS.map(([id, label, icon]) => <button type="button" key={id} aria-current={view.name === id ? 'page' : undefined} onClick={() => tabTo(id)}><Icon name={icon} size={22} />{label}</button>)}
        </nav>
      )}

      {sms && (
        <div className="ex-sms" role="status" data-testid="sms">
          <div className="ex-row"><Icon name="message" size={16} /><b className="ex-grow">{sms.sender}</b><small>Demo text · now</small>
            <button type="button" className="ex-icon" aria-label="Dismiss message" onClick={() => { timers.current.forEach(clearTimeout); setSms(null); }}><Icon name="close" size={18} /></button></div>
          <p>{sms.body}</p>
          {!sms.result && <small className="ex-reading">Reading the text…</small>}
          {sms.result?.ignored && <div className="ex-warn" data-testid="sms-result" data-ignored="true"><b>Ignored. Nothing was added.</b><small>{sms.result.ignored}</small></div>}
          {sms.result && !sms.result.ignored && (
            <div className="ex-read" data-testid="sms-result">
              <span className="ex-grow"><b>{sms.result.type === 'income' ? 'Money in' : 'Logged'}: {money(sms.result.amount)}</b><small>{sms.result.merchant} · {sms.result.category}</small></span>
              <button type="button" className="ex-pill ex-accent" onClick={viewNew}>View</button>
            </div>
          )}
        </div>
      )}

      {dialog?.kind === 'filter' && <FilterDialog filter={filter} onClose={close} onApply={(f) => { setFilter(f); close(); }} />}
      {dialog?.kind === 'delete' && (
        <Dialog title="Delete transaction" onClose={close}>
          <p>{nameOf(dialog.tx)}, {money(dialog.tx.amount)}</p>
          <button type="button" className="ex-btn is-danger" onClick={() => remove(dialog.tx)}>Delete</button>
        </Dialog>
      )}
      {picked && !dialog.category && (
        <Dialog title="Choose a category" onClose={close}>
          <small>{nameOf(picked)} · {money(picked.amount)}</small>
          <CategoryPicker onPick={(category) => setDialog({ ...dialog, category })} />
        </Dialog>
      )}
      {picked && dialog.category && (
        <Dialog title={'Set category to ' + dialog.category} onClose={close}>
          <p>Apply to this transaction only, or to all from this merchant?</p>
          <button type="button" className="ex-btn is-plain" onClick={() => { patchRows([picked.id], { category: dialog.category }); close(); note('Saved'); }}>This one</button>
          <button type="button" className="ex-btn" onClick={() => {
            const rows = data.rows.map((t) => (t.id === picked.id ? { ...t, category: dialog.category } : t));
            const next = learn(rows, data.rules, picked, dialog.category);
            set({ rows: next.rows, rules: next.rules }); close(); note('Saved and remembered. ' + next.count + ' more updated');
          }}>All from this merchant</button>
        </Dialog>
      )}
      {dialog?.kind === 'rule' && (
        <Dialog title="Change category" onClose={close}>
          <small>{dialog.key}</small>
          <CategoryPicker value={data.rules[dialog.key]} onPick={(c) => { set({ rules: { ...data.rules, [dialog.key]: c } }); close(); note('Rule updated'); }} />
        </Dialog>
      )}
      {dialog?.kind === 'unrule' && (
        <Dialog title="Delete rule" onClose={close}>
          <p>Stop auto-categorizing "{dialog.key}"?</p>
          <button type="button" className="ex-btn is-danger" onClick={() => { const { [dialog.key]: _gone, ...rules } = data.rules; set({ rules }); close(); }}>Delete</button>
        </Dialog>
      )}
      {dialog?.kind === 'fare' && (
        <Dialog title="Full fare already recorded" onClose={close}>
          <p>A {money(dialog.existing.amount)} Uber payment on {dateTime(dialog.existing.ts)} is already recorded. Track the {money(dialog.existing.amount - dialog.split.amount)} your friends owe you against it?</p>
          <button type="button" className="ex-btn" onClick={() => { patchRows([dialog.existing.id], { owed: Math.round((dialog.existing.amount - dialog.split.amount) * 100) / 100, note: dialog.split.note }); close(); note('Tracking what you are owed'); }}>Yes, track what I'm owed</button>
          <button type="button" className="ex-btn is-plain" onClick={() => commitRide(dialog.split)}>Save separately</button>
        </Dialog>
      )}
      {dialog?.kind === 'budget' && (
        <AmountDialog key={dialog.category} title={(dialog.category === 'overall' ? 'Overall' : dialog.category) + ' budget'} value={String(data.budgets[dialog.category] ?? '')} onClose={close}
          onSave={(v) => { const { [dialog.category]: _old, ...rest } = data.budgets; set({ budgets: v > 0 ? { ...rest, [dialog.category]: v } : rest }); close(); }}>
          {dialog.choose && (
            <label><small>Budget for</small><select className="ex-input" value={dialog.category} onChange={(e) => setDialog({ ...dialog, category: e.target.value })}>
              <option value="overall">Overall</option>
              {CATEGORIES.filter((c) => c !== 'Investment' && c !== 'Income').map((c) => <option key={c}>{c}</option>)}
            </select></label>
          )}
          <small>Leave blank to remove it.</small>
        </AmountDialog>
      )}
      {dialog?.kind === 'balance' && (
        <AmountDialog title={'Edit balance ' + dialog.account} value={String(data.balances[dialog.account].balance)} onClose={close}
          onSave={(v) => { if (Number.isFinite(v)) set({ balances: { ...data.balances, [dialog.account]: { balance: v, updatedAt: Date.now() } } }); close(); }} />
      )}
      {dialog?.kind === 'apps' && (
        <Dialog title="Add App to Capture" onClose={close}>
          {['Sample Wallet', 'Sample Card', 'Sample Messages'].filter((n) => !data.apps.some((a) => a.name === n)).map((n) => (
            <button type="button" key={n} className="ex-btn is-plain" onClick={() => { set({ apps: [...data.apps, { name: n, bank: n !== 'Sample Messages', on: true }] }); close(); }}>{n}</button>
          ))}
        </Dialog>
      )}
      {dialog?.kind === 'reset' && (
        <Dialog title="Reset demo" onClose={close}>
          <p>Put every transaction, rule and budget back to the sample data.</p>
          <button type="button" className="ex-btn is-danger" onClick={reset}>Reset</button>
        </Dialog>
      )}
      {toast && (
        <div className="ex-toast" role="status">
          <span className="ex-grow">{toast.message}</span>
          {toast.undo && <button type="button" onClick={() => { toast.undo(); setToast(null); }}>Undo</button>}
        </div>
      )}
    </div>
  );
}
