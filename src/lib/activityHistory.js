// "History": what a signed-in buyer did in the shop (added to cart, removed, saved, ordered, looked at),
// newest first, so something removed by accident can be found and added back.
//
// It is kept on THIS device, per account (localStorage `mvec_history_<userId>`), so it needs no
// server change. It never holds passwords, payment details or addresses: only a product's name,
// picture and price at that moment. Clearing the browser's data, or using another device, starts a new one.

const MAX_ENTRIES = 300;
const keyFor = (userId) => `mvec_history_${userId}`;
export const HISTORY_EVENT = 'mvec-history-changed';

export const readActivity = (userId) => {
  if (!userId) return [];
  try {
    const list = JSON.parse(localStorage.getItem(keyFor(userId)) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

const write = (userId, list) => {
  try { localStorage.setItem(keyFor(userId), JSON.stringify(list)); } catch { /* storage full or blocked: history just stops growing */ }
  window.dispatchEvent(new CustomEvent(HISTORY_EVENT));
};

/** The few product fields worth remembering. */
export const snapshot = (p = {}) => ({
  id: String(p.id || p._id || ''),
  productId: String(p.productId || p.id || p._id || ''),
  name: String(p.name || 'Product').slice(0, 160),
  image: typeof p.image === 'string' ? p.image : '',
  price: Number(p.price) || 0,
  variantLabel: p.variantLabel ? String(p.variantLabel).slice(0, 80) : '',
});

// Repeats that add no information are skipped: a double click, or reloading the same product page.
const REPEAT_MS = { view: 10 * 60 * 1000, cart_add: 2000, wish_add: 2000, wish_remove: 2000, cart_remove: 2000 };

/** type: cart_add | cart_remove | cart_qty | wish_add | wish_remove | order | view */
export function logActivity(userId, { type, product, qty, from, orderId, items }) {
  if (!userId || !type) return;
  const list = readActivity(userId);
  const now = Date.now();
  const pid = product ? snapshot(product).productId : '';
  const window_ = REPEAT_MS[type];
  if (window_ && pid && list.slice(0, 25).some((e) => e.type === type && e.product?.productId === pid && now - e.at < window_)) return;
  const entry = { id: `${now.toString(36)}${Math.random().toString(36).slice(2, 7)}`, at: now, type };
  if (product) entry.product = snapshot(product);
  if (qty !== undefined) entry.qty = Number(qty) || 1;
  if (from !== undefined) entry.from = Number(from) || 1;
  if (orderId) entry.orderId = String(orderId);
  if (items) entry.items = items.slice(0, 20).map((x) => ({ ...snapshot(x), qty: Number(x.qty) || 1 }));
  write(userId, [entry, ...list].slice(0, MAX_ENTRIES));
}

export const clearActivity = (userId) => { if (userId) write(userId, []); };
