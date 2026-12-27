// Invented sample data and the price maths for the BasketProof demo. All money is integer paise.

export const STORES = {
  blinkit: { name: 'Blinkit', bg: '#F8CB46', fg: '#111111', mins: 12 },
  zepto: { name: 'Zepto', bg: '#7B2FB5', fg: '#FFFFFF', mins: 10 },
  instamart: { name: 'Instamart', bg: '#0A58E0', fg: '#FFFFFF', mins: 15 },
  swiggy: { name: 'Swiggy', bg: '#FC8019', fg: '#111111' },
  zomato: { name: 'Zomato', bg: '#E23744', fg: '#FFFFFF' },
};
export const GROCERS = ['blinkit', 'zepto', 'instamart'];

export const CATEGORIES = [
  { id: 'dairy', label: 'Milk & dairy', tint: '#E3F2FD' },
  { id: 'bakery', label: 'Bread & eggs', tint: '#FFF3E0' },
  { id: 'fruit', label: 'Fruits', tint: '#FDE7E9' },
  { id: 'veg', label: 'Vegetables', tint: '#E6F4EA' },
  { id: 'snacks', label: 'Snacks', tint: '#FFF8E1' },
  { id: 'drinks', label: 'Drinks', tint: '#E0F7FA' },
  { id: 'staples', label: 'Atta & rice', tint: '#F3E5F5' },
  { id: 'cleaning', label: 'Cleaning', tint: '#E8EAF6' },
];

// Prices in rupees as [Blinkit, Zepto, Instamart]; null means out of stock there.
const P = (id, cat, group, name, size, prices, mrp) => ({
  id, cat, group, name, size, mrp: mrp ? mrp * 100 : null,
  prices: Object.fromEntries(GROCERS.map((s, i) => [s, prices[i] == null ? null : prices[i] * 100])),
});
export const PRODUCTS = [
  P('milk1', 'dairy', 'milk', 'Toned milk', '1 L', [66, 68, 67], 70),
  P('milk500', 'dairy', 'milk', 'Toned milk', '500 ml', [34, 35, 34]),
  P('curd', 'dairy', 'curd', 'Fresh curd', '400 g', [38, 35, 40], 42),
  P('paneer', 'dairy', 'paneer', 'Paneer', '200 g', [null, 92, 99], 105),
  P('butter', 'dairy', 'butter', 'Salted butter', '100 g', [58, 60, 59], 62),
  P('bread', 'bakery', 'bread', 'Whole wheat bread', '400 g', [45, 40, 52], 55),
  P('eggs6', 'bakery', 'eggs', 'Farm eggs', '6 pieces', [68, 72, 49], 75),
  P('eggs12', 'bakery', 'eggs', 'Farm eggs', '12 pieces', [126, 132, 118]),
  P('banana', 'fruit', 'banana', 'Bananas', '6 pieces', [42, 45, 39]),
  P('apple', 'fruit', 'apple', 'Red apples', '4 pieces', [129, 135, 124], 150),
  P('tomato', 'veg', 'tomato', 'Tomatoes', '500 g', [28, 24, 31]),
  P('onion', 'veg', 'onion', 'Onions', '1 kg', [46, 44, 41]),
  P('potato', 'veg', 'potato', 'Potatoes', '1 kg', [36, 38, 34]),
  P('chips', 'snacks', 'chips', 'Salted potato chips', '90 g', [35, 35, 33], 40),
  P('biscuit', 'snacks', 'biscuit', 'Oat biscuits', '150 g', [45, 42, 48], 50),
  P('cola', 'drinks', 'cola', 'Cola', '750 ml', [40, 40, null], 45),
  P('juice', 'drinks', 'juice', 'Mixed fruit juice', '1 L', [110, 104, 115], 125),
  P('atta5', 'staples', 'atta', 'Whole wheat atta', '5 kg', [289, 265, 309], 320),
  P('atta1', 'staples', 'atta', 'Whole wheat atta', '1 kg', [64, 62, 68]),
  P('rice', 'staples', 'rice', 'Basmati rice', '1 kg', [139, 145, 134], 170),
  P('oil', 'staples', 'oil', 'Sunflower oil', '1 L', [158, 162, 129], 175),
  P('dishwash', 'cleaning', 'dishwash', 'Dishwash liquid', '500 ml', [99, 95, 105], 115),
  P('detergent', 'cleaning', 'detergent', 'Detergent powder', '1 kg', [132, 128, 125], 150),
];
export const byId = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));

export const SEED_BASKET = [
  { id: 'milk1', qty: 2 }, { id: 'bread', qty: 1 }, { id: 'eggs6', qty: 1 },
  { id: 'atta5', qty: 1 }, { id: 'oil', qty: 1 }, { id: 'paneer', qty: 1 },
];
export const SEED_LISTS = [
  { key: 'l1', name: 'Kitchen restock', items: SEED_BASKET },
  { key: 'l2', name: 'Movie night', items: [{ id: 'chips', qty: 3 }, { id: 'cola', qty: 2 }, { id: 'biscuit', qty: 1 }] },
  { key: 'l3', name: 'Just milk', items: [{ id: 'milk1', qty: 1 }] },
];

// Invented fee rules. unknownBelow: the store's fee is not known for carts this small.
const FEES = {
  blinkit: { freeFrom: 19900, delivery: 2500, handling: 900, smallBelow: 9900, small: 2000 },
  zepto: { freeFrom: 14900, delivery: 3000, handling: 700, smallBelow: 9900, small: 1500 },
  instamart: { freeFrom: 19900, delivery: 1600, handling: 1100, unknownBelow: 9900 },
};
const TAX_BPS = 1800; // on fees only, rounded once to the nearest paisa

export const minPrice = (p) => Math.min(...GROCERS.map((s) => p.prices[s]).filter((v) => v != null));

export function money(paise) {
  return '₹' + (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
export const moneyShort = (paise) => (paise % 100 ? money(paise) : money(paise).slice(0, -3));

/** One store's bill for [{id, qty}]. status: complete | partial | unknown | none. */
export function quote(store, items) {
  const lines = [], missing = [];
  for (const { id, qty } of items) {
    const unit = byId[id].prices[store];
    if (unit == null) missing.push({ id, qty });
    else lines.push({ id, qty, amount: unit * qty });
  }
  const subtotal = lines.reduce((n, l) => n + l.amount, 0);
  const base = { store, lines, missing, subtotal };
  if (!lines.length) return { ...base, status: 'none', total: null };
  const f = FEES[store];
  if (f.unknownBelow && subtotal < f.unknownBelow) return { ...base, status: 'unknown', total: null };
  const delivery = subtotal >= f.freeFrom ? 0 : f.delivery;
  const handling = f.handling;
  const smallCart = f.small && subtotal < f.smallBelow ? f.small : 0;
  const tax = Math.round(((delivery + handling + smallCart) * TAX_BPS) / 10000);
  return {
    ...base, delivery, handling, smallCart, tax,
    total: subtotal + delivery + handling + smallCart + tax,
    status: missing.length ? 'partial' : 'complete',
  };
}

// Every way of giving each line to a store that stocks it; fees are worked out again for each part.
function bestSplit(stores, items) {
  if (stores.length < 2 || items.length < 2 || items.length > 10) return null;
  let best = null;
  const parts = Object.fromEntries(stores.map((s) => [s, []]));
  const walk = (i) => {
    if (i === items.length) {
      const quotes = stores.filter((s) => parts[s].length).map((s) => quote(s, parts[s]));
      if (quotes.length < 2 || quotes.some((q) => q.total == null)) return;
      const total = quotes.reduce((n, q) => n + q.total, 0);
      if (!best || total < best.total) best = { total, quotes };
      return;
    }
    for (const s of stores) {
      if (byId[items[i].id].prices[s] == null) continue;
      parts[s].push(items[i]);
      walk(i + 1);
      parts[s].pop();
    }
  };
  walk(0);
  return best;
}

export function compare(items, stores) {
  const quotes = stores.map((s) => quote(s, items));
  const full = quotes.filter((q) => q.status === 'complete').sort((a, b) => a.total - b.total);
  const winner = full[0] || null;
  const next = full.find((q) => winner && q.total > winner.total) || null;
  const split = bestSplit(stores, items);
  return {
    quotes, winner,
    saving: next ? { paise: next.total - winner.total, store: next.store } : null,
    // Only claimed against a complete single-store total.
    split: split && winner && split.total < winner.total ? { ...split, saves: winner.total - split.total } : null,
  };
}

// ---- Food ----
const F = (restaurant, provider, line, item, discount, coupon, delivery, platform, mins) => {
  const tax = Math.round(((item * 100 - discount) * 500) / 10000);
  return {
    key: provider + restaurant, restaurant, provider, line, coupon, mins,
    item: item * 100, discount, delivery: delivery * 100, platform: platform * 100, tax,
    total: item * 100 - discount + delivery * 100 + platform * 100 + tax,
  };
};
export const DISHES = {
  'veg thali': [
    F('Tiffin Courtyard', 'zomato', '1x Veg thali', 249, 9000, 'SAMPLE90', 25, 6, 32),
    F('Home Plate Co', 'swiggy', '1x Special veg thali', 229, 4000, 'DEMO40', 30, 7, 28),
    F('Rice & Spice Kitchen', 'swiggy', '1x Deluxe thali', 280, 6000, 'DEMO60', 0, 7, 35),
    F('Corner Handi', 'zomato', '1x Veg thali', 259, 0, null, 35, 6, 40),
  ],
  'masala dosa': [
    F('Griddle House', 'swiggy', '2x Masala dosa', 210, 8000, 'DEMO80', 29, 7, 30),
    F('Tawa Lane', 'zomato', '2x Butter masala dosa', 260, 10000, 'SAMPLE100', 20, 6, 34),
    F('Batter Theory', 'zomato', '2x Paper masala dosa', 240, 5000, 'SAMPLE50', 30, 6, 27),
    F('Filter Junction', 'swiggy', '2x Rava masala dosa', 230, 0, null, 35, 7, 38),
  ],
  momos: [
    F('Steam Stop', 'swiggy', '2x Veg momos', 220, 8000, 'DEMO80', 25, 7, 24),
    F('Dumpling Corner', 'zomato', '2x Paneer momos', 240, 6000, 'SAMPLE60', 20, 6, 29),
    F('Basket Yard', 'swiggy', '2x Fried momos', 260, 0, null, 30, 7, 33),
  ],
  'fried rice': [
    F('Wok Workshop', 'zomato', '1x Veg fried rice', 189, 6000, 'SAMPLE60', 25, 6, 26),
    F('Ladle Point', 'swiggy', '1x Schezwan fried rice', 209, 5000, 'DEMO50', 29, 7, 31),
    F('Flame Street', 'swiggy', '1x Paneer fried rice', 239, 0, null, 30, 7, 36),
  ],
};
export const DISH_CHIPS = ['Veg thali', 'Masala dosa', 'Momos', 'Fried rice'];
export function findDish(query) {
  const q = query.trim().toLowerCase();
  if (q.length < 3) return null;
  return Object.keys(DISHES).find((k) => q.includes(k) || k.includes(q)) || null;
}
