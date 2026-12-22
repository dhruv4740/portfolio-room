// BasketProof demo: a browser re-creation of the Android app's screens on invented sample data.
// Nothing calls a network and nothing can be ordered. State is kept for the visit in sessionStorage.

import { useEffect, useMemo, useRef, useState } from 'react';
import { STORES, GROCERS, CATEGORIES, PRODUCTS, byId, SEED_BASKET, SEED_LISTS, DISHES, DISH_CHIPS, findDish, compare, minPrice, money, moneyShort } from './basketProofData.js';
import './basketproof.css';

const KEY = 'v3:basketproof:1';
const ADDRESSES = {
  Home: '4 Palm Grove Lane, Sample Nagar',
  Work: 'Block B, Demo Tech Park',
};
const seed = () => ({
  basket: SEED_BASKET,
  lists: SEED_LISTS,
  recent: ['milk', 'bread', 'atta'],
  foodRecent: DISH_CHIPS,
  connected: { blinkit: true, zepto: true, instamart: true, swiggy: true, zomato: true },
  address: { blinkit: 'Home', zepto: 'Home', instamart: 'Home' },
  theme: 'System',
});
function load() {
  try { return { ...seed(), ...JSON.parse(sessionStorage.getItem(KEY)) }; } catch { return seed(); }
}

const PATHS = {
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 20 20',
  cart: 'M3 4h3l2 11h10l2-8H7M9 20h.01M17 20h.01',
  home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  heart: 'M12 20S4 15 4 9.5A4 4 0 0 1 12 7a4 4 0 0 1 8 2.5C20 15 12 20 12 20z',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 20c1-4 4-5 8-5s7 1 8 5',
  back: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  down: 'M7 10l5 5 5-5',
  close: 'M6 6l12 12M18 6 6 18',
  bolt: 'M13 3 5 14h6l-1 7 8-11h-6z',
  basket: 'M4 10h16l-2 10H6zM8 10l4-6 4 6',
  dairy: 'M8 3h8l-1.5 18h-5zM8.5 9h7',
  bakery: 'M5 10a4 4 0 0 1 3-6h8a4 4 0 0 1 3 6v10H5z',
  fruit: 'M12 8c-3-3-8-1-7 5s5 8 7 6c2 2 6 0 7-6s-4-8-7-5zM12 8c0-3 2-5 4-5',
  veg: 'M7 12a4 4 0 0 1 1-7 4.5 4.5 0 0 1 8 0 4 4 0 0 1 1 7zM10 12l1 9h2l1-9',
  snacks: 'M7 10h10l-2 11H9zM7 10a3 3 0 0 1 3-5 3 3 0 0 1 5 0 3 3 0 0 1 2 5',
  drinks: 'M6 9h12l-2 12H8zM12 9l2-6h4',
  staples: 'M12 21V8M12 8c-3 0-4-2-4-5 3 0 4 2 4 5zm0 0c3 0 4-2 4-5-3 0-4 2-4 5zm0 7c-3 0-5-2-5-5 3 0 5 2 5 5zm0 0c3 0 5-2 5-5-3 0-5 2-5 5z',
  cleaning: 'M8 10h8v11H8zM10 10V6h4v4M10 4h7',
};
const Icon = ({ name, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
);
const Logo = ({ store, size = 24 }) => (
  <span className="bp-logo" aria-hidden="true" style={{ width: size, height: size, background: STORES[store].bg, color: STORES[store].fg, fontSize: size * 0.55 }}>{STORES[store].name[0]}</span>
);
const Thumb = ({ cat, size = 56 }) => (
  <span className="bp-thumb" style={size ? { width: size, height: size } : undefined}><Icon name={cat} size={size ? size * 0.55 : 56} /></span>
);
const plural = (n) => `${n} item${n === 1 ? '' : 's'}`;
const count = (items) => items.reduce((n, i) => n + i.qty, 0);
const estimate = (items) => items.reduce((n, i) => n + minPrice(byId[i.id]) * i.qty, 0);

function Stepper({ qty, onChange, label, min = 0 }) {
  if (!qty) return <button type="button" className="bp-add" onClick={() => onChange(1)} aria-label={`Add ${label}`}>ADD</button>;
  return (
    <span className="bp-step">
      <button type="button" disabled={qty <= min} onClick={() => onChange(qty - 1)} aria-label={`Less ${label}`}>−</button>
      <b>{qty}</b>
      <button type="button" disabled={qty >= 20} onClick={() => onChange(qty + 1)} aria-label={`More ${label}`}>+</button>
    </span>
  );
}

// The phone's Back button presses the first [data-phone-dialog-close] in an open dialog, so Close comes first.
function Dialog({ title, onClose, children, sheet }) {
  return (
    <div className={`bp-scrim${sheet ? ' is-sheet' : ''}`}>
      <div role="dialog" aria-modal="true" aria-label={title} className="bp-dialog">
        <button type="button" className="bp-close" data-phone-dialog-close="true" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        {children}
      </div>
    </div>
  );
}

const Sample = () => <small className="bp-tag">Sample data</small>;
const Title = ({ children, onBack, sample }) => (
  <div className="bp-title">
    {onBack && <button type="button" className="bp-icon" onClick={onBack} aria-label="Go back"><Icon name="back" /></button>}
    <h2 className="bp-grow">{children}</h2>
    {sample && <Sample />}
  </div>
);
const Line = ({ label, value, strong }) => (
  <div className={`bp-line${strong ? ' is-total' : ''}`}><span>{label}</span><span>{value}</span></div>
);

function Bill({ quote: q }) {
  return (
    <div className="bp-card bp-pad" data-testid={`bill-${q.store}`}>
      <div className="bp-row"><Logo store={q.store} /><b>{STORES[q.store].name}</b></div>
      {q.lines.map((l) => (
        <Line key={l.id} label={`${l.qty}× ${byId[l.id].name} ${byId[l.id].size}`} value={<span data-amount>{money(l.amount)}</span>} />
      ))}
      {q.missing.map((l) => <Line key={l.id} label={`${l.qty}× ${byId[l.id].name} ${byId[l.id].size}`} value={<span className="bp-warn">Missing</span>} />)}
      {q.total == null ? (
        <p className="bp-warn">{q.status === 'unknown' ? 'Delivery fee is not known for a cart this small, so there is no total.' : 'Nothing from this list is in stock.'}</p>
      ) : (
        <>
          <div className="bp-rule" />
          <Line label="Item subtotal" value={money(q.subtotal)} />
          <Line label="Delivery fee" value={<span data-part>{money(q.delivery)}</span>} />
          <Line label="Handling fee" value={<span data-part>{money(q.handling)}</span>} />
          <Line label="Small cart fee" value={<span data-part>{money(q.smallCart)}</span>} />
          <Line label="Taxes on fees" value={<span data-part>{money(q.tax)}</span>} />
          <div className="bp-rule" />
          <Line strong label={q.status === 'partial' ? 'Total for items in stock' : 'Final payable'} value={<span data-total>{money(q.total)}</span>} />
        </>
      )}
    </div>
  );
}

function Results({ items, stores, onOpenAdd, onSave, onBack, backLabel }) {
  const [done, setDone] = useState(0);
  const [details, setDetails] = useState(false);
  useEffect(() => {
    if (done >= stores.length) return undefined;
    const quick = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const t = setTimeout(() => setDone(done + 1), quick ? 150 : 550);
    return () => clearTimeout(t);
  }, [done, stores.length]);

  // The split search is exhaustive, so only redo it when the cart or the stores change.
  const storeKey = stores.join();
  const result = useMemo(() => (done < stores.length ? null : compare(items, stores)), [items, storeKey, done >= stores.length]);

  if (!result) {
    return (
      <div className="bp-scroll" aria-busy="true">
        <Title onBack={onBack} sample>Comparing {plural(count(items))}</Title>
        {stores.map((s, i) => (
          <div key={s} className="bp-card bp-pad">
            <div className="bp-row"><Logo store={s} /><b className="bp-grow">{STORES[s].name}</b><small role="status">{i < done ? 'Cart checked' : i === done ? 'Checking cart…' : 'Waiting'}</small></div>
            {i >= done && <div className="bp-skel"><i /><i /><i /></div>}
          </div>
        ))}
      </div>
    );
  }

  const { quotes, winner, saving, split } = result;
  return (
    <div className="bp-scroll">
      <Title onBack={onBack} sample>Comparison</Title>
      {winner ? (
        <section className="bp-winner" data-testid="winner" data-store={winner.store}>
          <span className="bp-badge">CHEAPEST DELIVERED</span>
          <div className="bp-row">
            <Logo store={winner.store} size={32} />
            <b className="bp-grow bp-big">{STORES[winner.store].name}</b>
            <small className="bp-row"><Icon name="bolt" size={14} />{STORES[winner.store].mins} mins</small>
          </div>
          <div className="bp-price">{money(winner.total)}</div>
          <small>Final amount with delivery and all fees</small>
          {saving && <span className="bp-save">Save {money(saving.paise)} vs {STORES[saving.store].name}</span>}
          <button type="button" className="bp-primary" onClick={() => onOpenAdd([winner])}>Open and add</button>
        </section>
      ) : (
        <div className="bp-card bp-pad"><b>No clear cheapest store yet</b><small>No store has a full, known total for this basket.</small></div>
      )}

      {split && (
        <section className="bp-card bp-pad" data-testid="split">
          <b>Split across stores saves {money(split.saves)}</b>
          {split.quotes.map((q) => (
            <Line key={q.store} label={`${STORES[q.store].name}: ${q.lines.map((l) => byId[l.id].name).join(', ')}`} value={<span data-part>{money(q.total)}</span>} />
          ))}
          <Line strong label="Split total" value={<span data-total>{money(split.total)}</span>} />
          <small>Each part pays its own delivery and fees.</small>
          <button type="button" className="bp-outline" onClick={() => onOpenAdd(split.quotes)}>Open and add the split</button>
        </section>
      )}

      {quotes.some((q) => q !== winner) && <h3>{winner ? 'Other stores' : 'Stores'}</h3>}
      {quotes.filter((q) => q !== winner).map((q) => (
        <button type="button" key={q.store} className="bp-card bp-store" data-testid={`other-${q.store}`} data-status={q.status} onClick={() => onOpenAdd([q])} disabled={!q.lines.length}>
          <Logo store={q.store} size={32} />
          <span className="bp-grow">
            <b>{STORES[q.store].name}</b>
            {q.status === 'partial' && <small className="bp-warn">Partial: {plural(q.missing.length)} missing</small>}
            {q.status === 'unknown' && <small className="bp-warn">Fee unknown for very small baskets</small>}
            {q.status === 'none' && <small className="bp-warn">Nothing in stock</small>}
          </span>
          <span className="bp-end">
            <b>{q.total == null ? 'No total' : money(q.total)}</b>
            {q.lines.length > 0 && <em>Open ›</em>}
          </span>
        </button>
      ))}

      <button type="button" className="bp-toggle" aria-expanded={details} onClick={() => setDetails(!details)}>
        <b>Details</b><span>{details ? 'Hide ▴' : 'Show ▾'}</span>
      </button>
      {details && quotes.map((q) => <Bill key={q.store} quote={q} />)}

      <button type="button" className="bp-primary" onClick={onSave}>Save as list</button>
      <button type="button" className="bp-outline" onClick={onBack}>{backLabel}</button>
    </div>
  );
}

const STEPS = 6;
function Food({ data, set, note, address }) {
  const [query, setQuery] = useState('');
  const [run, setRun] = useState(null); // { dish, step }
  const [open, setOpen] = useState(null);
  const [coverage, setCoverage] = useState(false);
  const searching = !!run?.dish && run.step < STEPS;
  useEffect(() => {
    if (!searching) return undefined;
    const t = setTimeout(() => setRun({ ...run, step: run.step + 1 }), 600);
    return () => clearTimeout(t);
  }, [run, searching]);

  const providers = ['swiggy', 'zomato'].filter((p) => data.connected[p]);
  function search(text) {
    if (!text.trim() || !providers.length) return;
    setQuery(text);
    setOpen(null);
    setCoverage(false);
    setRun({ dish: findDish(text), step: 0 });
    set({ foodRecent: [text.trim(), ...data.foodRecent.filter((r) => r.toLowerCase() !== text.trim().toLowerCase())].slice(0, 6) });
  }
  const found = run?.dish ? DISHES[run.dish].filter((c) => providers.includes(c.provider)) : [];
  // While checking, results arrive one by one, so "best so far" only knows what has arrived.
  const seen = searching ? found.slice(0, Math.max(0, run.step - 2)) : found;
  const ranked = [...seen].sort((a, b) => a.total - b.total);
  const [best, ...others] = ranked;

  const detail = (c) => (
    <div className="bp-detail" data-testid="food-bill">
      <Line label="Item total" value={<span data-part>{money(c.item)}</span>} />
      <Line label="Discount" value={<span data-part>-{money(c.discount)}</span>} />
      <Line label="Delivery" value={<span data-part>{money(c.delivery)}</span>} />
      <Line label="Taxes and charges" value={<span data-part>{money(c.tax)}</span>} />
      <Line label="Platform fee" value={<span data-part>{money(c.platform)}</span>} />
      <Line strong label="To pay" value={<span data-total>{money(c.total)}</span>} />
      <small>{c.coupon ? `Coupon ${c.coupon} applied` : 'No coupon for this one'} · about {c.mins} mins</small>
    </div>
  );

  return (
    <div className="bp-scroll">
      <div className="bp-row bp-wrap">
        <h2 className="bp-grow">Food</h2>
        {['swiggy', 'zomato'].map((p) => (
          <span key={p} className="bp-pill is-static"><Logo store={p} size={18} />{STORES[p].name}<i className={`bp-dot${data.connected[p] ? '' : ' is-off'}`} /></span>
        ))}
      </div>
      <div className="bp-row"><small className="bp-grow">Deliver to {address}</small><Sample /></div>
      <form className="bp-search is-boxed" onSubmit={(e) => { e.preventDefault(); search(query); }}>
        <button type="submit" className="bp-icon" aria-label="Search food"><Icon name="search" /></button>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="What do you want to eat?" aria-label="Search a dish" enterKeyHint="search" />
      </form>
      {!providers.length && <small className="bp-warn">Connect Swiggy or Zomato in Profile to compare delivered prices.</small>}
      {searching ? (
        <div className="bp-row">
          <span className="bp-grow" role="status"><b>Checking prices… {run.step}s</b><small>A few seconds in this demo.</small></span>
          <button type="button" className="bp-outline bp-auto" onClick={() => setRun(null)}>Cancel</button>
        </div>
      ) : (
        <small>Compares delivered prices with coupons. Nothing is ordered.</small>
      )}
      {searching && providers.map((p) => <small key={p}>{STORES[p].name}: {run.step * (p === 'swiggy' ? 4 : 5)} restaurants checked</small>)}

      {!run && <div className="bp-row bp-wrap">{data.foodRecent.map((c) => <button type="button" key={c} className="bp-chip" onClick={() => search(c)}>{c}</button>)}</div>}
      {run && !searching && !found.length && (
        <div className="bp-card bp-pad">
          <b>Nothing found</b><small>This demo knows these dishes.</small>
          <div className="bp-row bp-wrap">{DISH_CHIPS.map((c) => <button type="button" key={c} className="bp-chip" onClick={() => search(c)}>{c}</button>)}</div>
        </div>
      )}

      {best && (
        <section className="bp-card bp-pad" data-testid="food-best">
          <div className="bp-row"><Logo store={best.provider} size={32} /><span><b>{best.restaurant}</b><small>{STORES[best.provider].name}</small></span></div>
          <em>{searching ? 'Best so far - still checking' : 'Cheapest'}</em>
          <span>{best.line}</span>
          <div className="bp-row"><span className="bp-price" data-testid="food-total">{money(best.total)}</span>{best.item > best.total && <s>{money(best.item)}</s>}</div>
          {best.item > best.total && <em>Save {money(best.item - best.total)} vs menu</em>}
          {best.coupon && <button type="button" className="bp-chip is-on bp-code" onClick={() => { navigator.clipboard?.writeText(best.coupon).catch(() => {}); note(`Code ${best.coupon}`); }}>Code {best.coupon}</button>}
          <button type="button" className="bp-primary" onClick={() => note(`This demo does not open ${STORES[best.provider].name}.`)}>Open in {STORES[best.provider].name}</button>
          <button type="button" className="bp-text" aria-expanded={open === best.key} onClick={() => setOpen(open === best.key ? null : best.key)}>{open === best.key ? 'Hide details' : 'Details'}</button>
          {open === best.key && detail(best)}
        </section>
      )}
      {!searching && others.length > 0 && (
        <>
          <h3>Other options</h3>
          {others.map((c) => (
            <div key={c.key} className="bp-card">
              <button type="button" className="bp-store" aria-expanded={open === c.key} onClick={() => setOpen(open === c.key ? null : c.key)}>
                <Logo store={c.provider} size={28} />
                <span className="bp-grow"><b>{c.restaurant}</b><small>{c.line}</small></span>
                <span className="bp-end"><b>{money(c.total)}</b><small>+{money(c.total - best.total)}</small></span>
              </button>
              {open === c.key && <div className="bp-pad">{detail(c)}</div>}
            </div>
          ))}
        </>
      )}
      {!searching && found.length > 0 && (
        <>
          <button type="button" className="bp-text" aria-expanded={coverage} onClick={() => setCoverage(!coverage)}>{coverage ? 'Hide coverage' : 'What was checked'}</button>
          {coverage && providers.map((p) => <small key={p}>{STORES[p].name}: {STEPS * (p === 'swiggy' ? 4 : 5)} restaurants checked, {found.filter((c) => c.provider === p).length} with this dish</small>)}
        </>
      )}
    </div>
  );
}

export default function BasketProofApp({ registerBack }) {
  const [data, setData] = useState(load);
  const [stack, setStack] = useState([{ name: 'home' }]);
  const [dialog, setDialog] = useState(null);
  const [toast, setToast] = useState(null);
  const [text, setText] = useState('');
  const [sort, setSort] = useState('rel');
  const [inStock, setInStock] = useState(false);
  const [dark, setDark] = useState(() => !!window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  const nextRun = useRef(0);
  const view = stack[stack.length - 1];
  const set = (patch) => setData((d) => ({ ...d, ...(typeof patch === 'function' ? patch(d) : patch) }));

  useEffect(() => { try { sessionStorage.setItem(KEY, JSON.stringify(data)); } catch { /* private mode */ } }, [data]);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const change = () => setDark(mq.matches);
    mq?.addEventListener?.('change', change);
    return () => mq?.removeEventListener?.('change', change);
  }, []);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), toast.undo ? 5000 : 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const go = (name, params = {}) => { setToast(null); setStack((s) => [...s, { name, ...params }]); };
  const tabTo = (name) => { setToast(null); setStack(name === 'home' ? [{ name }] : [{ name: 'home' }, { name }]); };
  const back = () => { setToast(null); setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)); };
  useEffect(() => registerBack?.(() => {
    if (stack.length < 2) return false;
    back();
    return true;
  }));
  const note = (message, undo) => setToast({ message, undo });

  const qtyOf = (id) => data.basket.find((i) => i.id === id)?.qty || 0;
  function setQty(id, qty) {
    set((d) => {
      const has = d.basket.some((i) => i.id === id);
      const basket = has ? d.basket.map((i) => (i.id === id ? { id, qty } : i)) : [...d.basket, { id, qty }];
      return { basket: basket.filter((i) => i.qty > 0) };
    });
  }
  function removeLine(id) {
    const before = data.basket;
    setQty(id, 0);
    note(`Removed ${byId[id].name}`, () => set({ basket: before }));
  }
  const stores = GROCERS.filter((s) => data.connected[s]);
  const mismatch = new Set(stores.map((s) => data.address[s])).size > 1;
  const addressName = data.address[stores[0] || 'blinkit'];
  const runCompare = (items, from) => {
    if (!stores.length) { note('Connect a store in Profile first.'); return; }
    go('results', { items, from, run: ++nextRun.current });
  };
  function search(q, category) {
    const term = q.trim();
    if (!term) return;
    setSort('rel');
    setInStock(false);
    if (!category) set((d) => ({ recent: [term, ...d.recent.filter((r) => r !== term)].slice(0, 8) }));
    setText('');
    go('browse', { q: term, category });
  }
  const openDetail = (list) => go('list', { key: list.key, title: list.name, items: list.items });
  const addAll = (items) => {
    set((d) => {
      const basket = [...d.basket];
      for (const it of items) {
        const at = basket.findIndex((b) => b.id === it.id);
        if (at < 0) basket.push(it);
        else basket[at] = { id: it.id, qty: Math.min(20, basket[at].qty + it.qty) };
      }
      return { basket };
    });
    note(`Added ${plural(count(items))} to the basket`);
  };
  function saveList(name, items) {
    const list = { key: `l${Date.now()}`, name: name.trim() || 'My list', items };
    set((d) => ({ lists: [list, ...d.lists] }));
    return list;
  }

  const theme = data.theme === 'System' ? (dark ? 'Dark' : 'Light') : data.theme;
  const tabs = ['home', 'lists', 'food'].includes(view.name);
  const cartBar = data.basket.length > 0 && ['home', 'browse'].includes(view.name);

  let screen = null;
  if (view.name === 'home') {
    screen = (
      <>
        <div className="bp-head">
          <button type="button" className="bp-address" onClick={() => go('addresses')}>
            <small>Deliver to</small>
            <span><b>{addressName} - {ADDRESSES[addressName]}</b><Icon name="down" /></span>
            {mismatch && <small className="bp-warn">Apps use different addresses</small>}
          </button>
          <button type="button" className="bp-avatar" onClick={() => go('profile')} aria-label="Profile"><Icon name="user" /></button>
        </div>
        <div className="bp-scroll">
          <form className="bp-search" onSubmit={(e) => { e.preventDefault(); search(text); }}>
            <button type="submit" className="bp-icon" aria-label="Search"><Icon name="search" size={22} /></button>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search milk, bread, eggs…" aria-label="Search products" enterKeyHint="search" />
          </form>
          {!stores.length && <div className="bp-banner"><span className="bp-grow">Connect a store to compare prices</span><button type="button" className="bp-text" onClick={() => go('profile')}>Connect</button></div>}
          <div className="bp-row bp-scrollx">
            {GROCERS.map((s) => (
              <button type="button" key={s} className="bp-pill" onClick={() => go('profile')} aria-label={`${STORES[s].name}, ${data.connected[s] ? 'connected' : 'not connected'}`}>
                <Logo store={s} size={20} />{STORES[s].name}<i className={`bp-dot${data.connected[s] ? '' : ' is-off'}`} />
              </button>
            ))}
          </div>
          <div className="bp-row"><h3 className="bp-grow">Shop by category</h3><Sample /></div>
          <div className="bp-cats">
            {CATEGORIES.map((c) => (
              <button type="button" key={c.id} onClick={() => search(c.label, c.id)}>
                <span style={{ background: c.tint }}><Icon name={c.id} size={36} /></span>{c.label}
              </button>
            ))}
          </div>
          {data.recent.length > 0 && (
            <>
              <div className="bp-row"><h3 className="bp-grow">Recent searches</h3><button type="button" className="bp-text" onClick={() => set({ recent: [] })}>Clear</button></div>
              <div className="bp-row bp-scrollx">{data.recent.map((r) => <button type="button" key={r} className="bp-chip" onClick={() => search(r)}>{r}</button>)}</div>
            </>
          )}
          {data.lists.length > 0 && (
            <>
              <div className="bp-row"><h3 className="bp-grow">Your lists</h3><button type="button" className="bp-text" onClick={() => tabTo('lists')}>See all</button></div>
              <div className="bp-row bp-scrollx">
                {data.lists.map((l) => <button type="button" key={l.key} className="bp-card bp-mini" onClick={() => openDetail(l)}><b>{l.name}</b><small>{plural(l.items.length)}</small></button>)}
              </div>
            </>
          )}
          <small className="bp-sample">Prices and fees are made up.</small>
        </div>
      </>
    );
  } else if (view.name === 'browse') {
    const q = view.q.toLowerCase();
    let found = PRODUCTS.filter((p) => (view.category ? p.cat === view.category : p.name.toLowerCase().includes(q) || CATEGORIES.find((c) => c.id === p.cat).label.toLowerCase().includes(q)));
    if (inStock) found = found.filter((p) => GROCERS.every((s) => p.prices[s] != null));
    if (sort !== 'rel') found = [...found].sort((a, b) => (sort === 'low' ? 1 : -1) * (minPrice(a) - minPrice(b)));
    screen = (
      <div className="bp-scroll">
        <Title onBack={back}>{view.q}</Title>
        <div className="bp-row bp-scrollx">
          <button type="button" className={`bp-chip${inStock ? ' is-on' : ''}`} aria-pressed={inStock} onClick={() => setInStock(!inStock)}>At all stores</button>
          {[['rel', 'Relevance'], ['low', 'Price: low to high'], ['high', 'Price: high to low']].map(([id, label]) => (
            <button type="button" key={id} className={`bp-chip${sort === id ? ' is-on' : ''}`} aria-pressed={sort === id} onClick={() => setSort(id)}>{label}</button>
          ))}
        </div>
        {!found.length && (
          <div className="bp-empty"><b>Nothing found</b><small>No store returned a match. Try another word, such as milk or atta.</small><button type="button" className="bp-outline" onClick={back}>Back to home</button></div>
        )}
        <div className="bp-grid">
          {found.map((p) => {
            const price = minPrice(p);
            const at = GROCERS.filter((s) => p.prices[s] != null);
            const cheapest = at.find((s) => p.prices[s] === price);
            return (
              <div key={p.id} className="bp-card bp-product">
                <button type="button" className="bp-open" onClick={() => setDialog({ type: 'product', id: p.id, qty: qtyOf(p.id) || 1 })}>
                  <Thumb cat={p.cat} size={0} />
                  <small>{p.size}</small>
                  <b>{p.name}</b>
                </button>
                <div className="bp-buy">
                  <span className="bp-row"><b className="bp-big">{moneyShort(price)}</b>{p.mrp > price && <s>{moneyShort(p.mrp)}</s>}</span>
                  <Stepper qty={qtyOf(p.id)} label={`${p.name} ${p.size}`} onChange={(n) => setQty(p.id, n)} />
                </div>
                <small className="bp-row bp-nowrap">cheapest at <Logo store={cheapest} size={14} />{at.length > 1 && `+${at.length - 1} store${at.length > 2 ? 's' : ''}`}</small>
              </div>
            );
          })}
        </div>
      </div>
    );
  } else if (view.name === 'basket') {
    screen = !data.basket.length ? (
      <div className="bp-scroll">
        <Title onBack={back}>Your basket</Title>
        <div className="bp-empty">
          <span className="bp-circle"><Icon name="cart" size={48} /></span>
          <h2>Your basket is empty</h2>
          <small>Add products and we will find the cheapest store for the whole basket.</small>
          <button type="button" className="bp-primary" onClick={() => tabTo('home')}>Search products</button>
        </div>
      </div>
    ) : (
      <>
        <div className="bp-scroll">
          <Title onBack={back}>Your basket</Title>
          <h3>{plural(count(data.basket))}</h3>
          <div className="bp-card">
            {data.basket.map(({ id, qty }) => (
              <div key={id} className="bp-item">
                <Thumb cat={byId[id].cat} />
                <span className="bp-grow"><b>{byId[id].name}</b><small>{byId[id].size}</small></span>
                <span className="bp-end"><Stepper qty={qty} label={`${byId[id].name} ${byId[id].size}`} onChange={(n) => (n ? setQty(id, n) : removeLine(id))} /><b>{moneyShort(minPrice(byId[id]) * qty)}</b></span>
              </div>
            ))}
          </div>
          <div className="bp-card bp-row bp-pad-row">
            <span className="bp-grow"><small>Delivering to</small><b>{addressName}</b>{mismatch && <small className="bp-warn">Apps are set to different addresses</small>}</span>
            <button type="button" className="bp-text" onClick={() => go('addresses')}>Change</button>
          </div>
          <div className="bp-card bp-pad">
            <b>Bill summary</b>
            <Line label={`Items (${count(data.basket)})`} value={moneyShort(estimate(data.basket))} />
            <Line label="Delivery and fees" value="After you compare" />
            <div className="bp-rule" />
            <Line strong label="Estimated total" value={<span data-testid="estimate">{moneyShort(estimate(data.basket))}</span>} />
            <small>An estimate from each item's lowest store price. Compare to see delivered totals.</small>
          </div>
        </div>
        <div className="bp-sticky">
          <div className="bp-row bp-scrollx">{stores.map((s) => <span key={s} className="bp-chip is-on is-static"><Logo store={s} size={16} />{STORES[s].name}</span>)}</div>
          <button type="button" className="bp-primary" onClick={() => runCompare(data.basket, 'basket')}>Compare prices</button>
        </div>
      </>
    );
  } else if (view.name === 'results') {
    screen = (
      <Results
        key={view.run}
        items={view.items}
        stores={stores}
        backLabel={`Back to ${view.from}`}
        onBack={back}
        onOpenAdd={(quotes) => setDialog({ type: 'open', quotes })}
        onSave={() => setDialog({ type: 'save', items: view.items, name: '' })}
      />
    );
  } else if (view.name === 'lists') {
    screen = (
      <div className="bp-scroll">
        <h2>Your lists</h2>
        <div className="bp-row">
          <button type="button" className="bp-primary bp-auto" onClick={() => setDialog({ type: 'new', name: '' })}>New list</button>
          <button type="button" className="bp-text" onClick={() => go('basket')}>Open basket</button>
        </div>
        {!data.lists.length && <div className="bp-empty"><b>No saved lists yet</b><small>Save your basket as a list to reuse it next time.</small></div>}
        {data.lists.map((l) => (
          <div key={l.key} className="bp-card bp-pad" data-testid="list-card">
            <button type="button" className="bp-row bp-listhead" onClick={() => openDetail(l)}>
              <span className="bp-tile"><Icon name="basket" size={26} /></span>
              <span className="bp-grow"><b>{l.name}</b><small>{plural(l.items.length)}</small></span>
              <Icon name="right" />
            </button>
            <div className="bp-two">
              <button type="button" className="bp-primary" disabled={!l.items.length} onClick={() => runCompare(l.items, 'lists')}>Compare</button>
              <button type="button" className="bp-outline" disabled={!l.items.length} onClick={() => addAll(l.items)}>Add to basket</button>
            </div>
          </div>
        ))}
      </div>
    );
  } else if (view.name === 'list') {
    const edit = (patch) => setStack((s) => s.map((v, i) => (i === s.length - 1 ? { ...v, ...patch } : v)));
    const rest = PRODUCTS.filter((p) => !view.items.some((i) => i.id === p.id));
    screen = (
      <>
        <div className="bp-scroll">
          <Title onBack={back}>Edit list</Title>
          <label className="bp-field"><span>List name</span><input value={view.title} maxLength={40} onChange={(e) => edit({ title: e.target.value })} /></label>
          <h3>Items ({view.items.length})</h3>
          {view.items.length > 0 && (
            <div className="bp-card">
              {view.items.map(({ id, qty }) => (
                <div key={id} className="bp-item">
                  <span className="bp-grow bp-boxed">{byId[id].name} {byId[id].size}</span>
                  <Stepper qty={qty} label={`${byId[id].name} ${byId[id].size}`} onChange={(n) => edit({ items: n ? view.items.map((i) => (i.id === id ? { id, qty: n } : i)) : view.items.filter((i) => i.id !== id) })} />
                </div>
              ))}
            </div>
          )}
          <select className="bp-select" value="" aria-label="Add another item" onChange={(e) => edit({ items: [...view.items, { id: e.target.value, qty: 1 }] })}>
            <option value="" disabled>Add another item</option>
            {rest.map((p) => <option key={p.id} value={p.id}>{p.name} {p.size}</option>)}
          </select>
          <button type="button" className="bp-tonal" onClick={() => {
            set((d) => ({ lists: d.lists.map((l) => (l.key === view.key ? { key: l.key, name: view.title.trim() || l.name, items: view.items } : l)) }));
            note('List saved');
          }}>Save changes</button>
          <button type="button" className="bp-text bp-danger" onClick={() => setDialog({ type: 'delete', key: view.key, title: view.title })}>Delete list</button>
        </div>
        <div className="bp-sticky bp-two">
          <button type="button" className="bp-outline" disabled={!view.items.length} onClick={() => addAll(view.items)}>Add all to basket</button>
          <button type="button" className="bp-primary" disabled={!view.items.length} onClick={() => runCompare(view.items, 'list')}>Compare</button>
        </div>
      </>
    );
  } else if (view.name === 'food') {
    screen = <Food data={data} set={set} note={note} address={addressName} />;
  } else if (view.name === 'profile') {
    screen = (
      <div className="bp-scroll">
        <Title onBack={back}>Profile</Title>
        <small>Account</small>
        <div className="bp-card bp-pad"><b>Signed in as Demo user</b></div>
        <small>Stores</small>
        <div className="bp-card">
          {Object.keys(STORES).map((s) => (
            <button type="button" key={s} className="bp-store bp-divided" aria-pressed={data.connected[s]} onClick={() => set((d) => ({ connected: { ...d.connected, [s]: !d.connected[s] } }))}>
              <Logo store={s} size={30} />
              <span className="bp-grow"><b>{STORES[s].name}</b><small>{data.connected[s] ? 'Connected (demo). Tap to disconnect' : 'Not connected. Tap to connect'}</small></span>
              <i className={`bp-dot${data.connected[s] ? '' : ' is-off'}`} />
            </button>
          ))}
        </div>
        <small>Address</small>
        <button type="button" className="bp-card bp-store" onClick={() => go('addresses')}>
          <span className="bp-grow"><b>Delivery address</b><small>{mismatch ? 'Apps are set to different addresses' : addressName}</small></span><Icon name="right" />
        </button>
        <small>Appearance</small>
        <div className="bp-card bp-pad">
          <div className="bp-row">{['System', 'Light', 'Dark'].map((t) => <button type="button" key={t} className={`bp-chip${data.theme === t ? ' is-on' : ''}`} aria-pressed={data.theme === t} onClick={() => set({ theme: t })}>{t}</button>)}</div>
        </div>
        <small>About</small>
        <div className="bp-card bp-pad">
          <b>Browser demo</b>
          <small>Sample data. No store is contacted and nothing can be ordered.</small>
          <button type="button" className="bp-outline" onClick={() => { setData(seed()); setStack([{ name: 'home' }]); note('Demo reset'); }}>Reset demo</button>
        </div>
      </div>
    );
  } else if (view.name === 'addresses') {
    screen = (
      <div className="bp-scroll">
        <Title onBack={back}>Delivery address</Title>
        {GROCERS.map((s) => (
          <fieldset key={s}>
            <legend>{STORES[s].name}</legend>
            <div className="bp-card">
              {!data.connected[s] ? <div className="bp-pad"><b>Not connected</b><small>Connect this store in Profile first.</small></div> : Object.entries(ADDRESSES).map(([name, line]) => (
                <label key={name} className="bp-store bp-divided">
                  <input type="radio" name={`bp-address-${s}`} checked={data.address[s] === name} onChange={() => set((d) => ({ address: { ...d.address, [s]: name } }))} />
                  <span className="bp-grow"><b>{name}</b><small>{line}</small></span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <button type="button" className="bp-primary" onClick={back}>Done</button>
      </div>
    );
  }

  const close = () => setDialog(null);
  let sheet = null;
  if (dialog?.type === 'product') {
    const p = byId[dialog.id];
    const offers = GROCERS.filter((s) => p.prices[s] != null).sort((a, b) => p.prices[a] - p.prices[b]);
    const low = p.prices[offers[0]], high = p.prices[offers[offers.length - 1]];
    const variants = PRODUCTS.filter((v) => v.group === p.group);
    const inBasket = qtyOf(p.id);
    sheet = (
      <Dialog title={`${p.name} ${p.size}`} onClose={close} sheet>
        <div className="bp-row"><Thumb cat={p.cat} size={96} /><span><b className="bp-big">{p.name}</b><small>{p.size}</small><b className="bp-big">{moneyShort(low)}</b></span></div>
        {high > low && <div className="bp-saving">Saving {moneyShort(high - low)} vs {STORES[offers[offers.length - 1]].name}</div>}
        {variants.length > 1 && (
          <>
            <b>Select variant</b>
            <div className="bp-row">
              {variants.map((v) => <button type="button" key={v.id} className={`bp-variant${v.id === p.id ? ' is-on' : ''}`} aria-pressed={v.id === p.id} onClick={() => setDialog({ type: 'product', id: v.id, qty: qtyOf(v.id) || 1 })}><b>{v.size}</b><span>{moneyShort(minPrice(v))}</span></button>)}
            </div>
          </>
        )}
        <b>Prices across platforms</b>
        {GROCERS.map((s) => {
          const price = p.prices[s];
          return (
            <button type="button" key={s} className={`bp-card bp-store${price === low ? ' is-low' : ''}`} disabled={price == null} onClick={() => note(`This demo does not open ${STORES[s].name}.`)}>
              <Logo store={s} size={32} />
              <span className="bp-grow"><b>{STORES[s].name}</b><small>{p.size}</small></span>
              <span className="bp-end">{price == null ? <small>Out of stock</small> : <><b>{moneyShort(price)}</b>{price === low ? <em>Lowest price</em> : <small className="bp-warn">+{moneyShort(price - low)}</small>}</>}</span>
              {price != null && <Icon name="right" size={16} />}
            </button>
          );
        })}
        <div className="bp-row"><b className="bp-grow">Quantity</b><Stepper qty={dialog.qty} min={1} label="quantity" onChange={(qty) => setDialog({ ...dialog, qty })} /></div>
        <small>Item price. Delivery and fees are added when you compare.</small>
        <button type="button" className="bp-primary" onClick={() => { setQty(p.id, dialog.qty); close(); }}>{inBasket ? 'Update basket' : 'Add to basket'}</button>
      </Dialog>
    );
  } else if (dialog?.type === 'open') {
    sheet = (
      <Dialog title="Open and add" onClose={close} sheet>
        <h2>Open and add</h2>
        {dialog.quotes.map((q) => (
          <div key={q.store} className="bp-pad-y">
            <b>{STORES[q.store].name}</b>
            {q.lines.map((l) => <Line key={l.id} label={`${byId[l.id].name} x${l.qty}`} value={money(l.amount)} />)}
            <button type="button" className="bp-outline" onClick={() => note(`This demo does not open ${STORES[q.store].name}.`)}>Open {STORES[q.store].name}</button>
          </div>
        ))}
      </Dialog>
    );
  } else if (dialog?.type === 'save' || dialog?.type === 'new') {
    const isNew = dialog.type === 'new';
    sheet = (
      <Dialog title={isNew ? 'Create new saved list' : 'Save as list'} onClose={close}>
        <h2>{isNew ? 'New list' : 'Save as list'}</h2>
        <form onSubmit={(e) => {
          e.preventDefault();
          const list = saveList(dialog.title || '', isNew ? [] : dialog.items);
          close();
          if (isNew) openDetail(list);
          else note(`Saved "${list.name}" to Lists`);
        }}>
          <label className="bp-field"><span>List name</span><input value={dialog.title || ''} maxLength={40} placeholder="e.g. Sunday restock" onChange={(e) => setDialog({ ...dialog, title: e.target.value })} /></label>
          <button type="submit" className="bp-primary">{isNew ? 'Create' : 'Save list'}</button>
        </form>
      </Dialog>
    );
  } else if (dialog?.type === 'delete') {
    sheet = (
      <Dialog title="Delete list" onClose={close}>
        <h2>Delete '{dialog.title}'?</h2>
        <small>This removes the list. It cannot be undone.</small>
        <button type="button" className="bp-primary" onClick={() => { set((d) => ({ lists: d.lists.filter((l) => l.key !== dialog.key) })); close(); back(); }}>Confirm delete</button>
      </Dialog>
    );
  }

  return (
    <div className="basketproof-app-root" data-theme={theme} data-screen={view.name}>
      <div className="bp-view" key={stack.length + view.name}>{screen}</div>
      {cartBar && (
        <button type="button" className="bp-cartbar" onClick={() => go('basket')}>
          <Icon name="cart" />
          <span className="bp-grow"><small>{plural(count(data.basket))}</small><b>{moneyShort(estimate(data.basket))} est.</b></span>
          <b>View basket ›</b>
        </button>
      )}
      {tabs && (
        <nav className="bp-tabs" aria-label="BasketProof tabs">
          {[['home', 'Home', 'home'], ['lists', 'Lists', 'list'], ['food', 'Food', 'heart']].map(([id, label, icon]) => (
            <button type="button" key={id} aria-current={view.name === id ? 'page' : undefined} onClick={() => tabTo(id)}><Icon name={icon} size={22} />{label}</button>
          ))}
        </nav>
      )}
      {sheet}
      {toast && (
        <div className={`bp-toast${dialog ? ' is-top' : ''}`} role="status">
          <span className="bp-grow">{toast.message}</span>
          {toast.undo && <button type="button" onClick={() => { toast.undo(); setToast(null); }}>Undo</button>}
        </div>
      )}
    </div>
  );
}
