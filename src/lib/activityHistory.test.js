import test from 'node:test';
import assert from 'node:assert/strict';

// A tiny browser: just the two things the history code touches.
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.window = { dispatchEvent: () => true };
globalThis.CustomEvent = class { constructor(type) { this.type = type; } };
const { logActivity, readActivity, clearActivity } = await import('./activityHistory.js');

const phone = { id: 'p1', name: 'Google Pixel 11', price: 400000, image: '/pixel.jpg', password: 'never stored' };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

test('newest first, and an accidental removal can be found with what is needed to add it back', () => {
  store.clear();
  logActivity('u1', { type: 'cart_add', product: phone, qty: 2 });
  logActivity('u1', { type: 'cart_add', product: { id: 'p2', name: 'Case', price: 5000 }, qty: 1 });
  logActivity('u1', { type: 'cart_remove', product: phone, qty: 2 });
  const list = readActivity('u1');
  assert.deepEqual(list.map((e) => e.type), ['cart_remove', 'cart_add', 'cart_add']);
  assert.equal(list[0].product.name, 'Google Pixel 11');
  assert.equal(list[0].qty, 2);
  assert.equal(list[0].product.price, 400000);
});

test('only product name, picture and price are kept', () => {
  store.clear();
  logActivity('u1', { type: 'cart_add', product: phone, qty: 1 });
  const saved = readActivity('u1')[0].product;
  assert.deepEqual(Object.keys(saved).sort(), ['id', 'image', 'name', 'price', 'productId', 'variantLabel']);
  assert.ok(!JSON.stringify(readActivity('u1')).includes('never stored'));
});

test('each account has its own history, and nothing is logged without one', () => {
  store.clear();
  logActivity('u1', { type: 'view', product: phone });
  logActivity('u2', { type: 'view', product: { id: 'p9', name: 'Other' } });
  logActivity(null, { type: 'view', product: phone });
  assert.equal(readActivity('u1').length, 1);
  assert.equal(readActivity('u2')[0].product.name, 'Other');
  assert.deepEqual(readActivity(null), []);
});

test('reloading the same product page does not fill the history, a different product does', () => {
  store.clear();
  logActivity('u1', { type: 'view', product: phone });
  logActivity('u1', { type: 'view', product: phone });
  logActivity('u1', { type: 'view', product: { id: 'p2', name: 'Case' } });
  assert.equal(readActivity('u1').length, 2);
});

test('a real second add after a moment is kept (the same item can be added twice)', async () => {
  store.clear();
  logActivity('u1', { type: 'cart_add', product: phone, qty: 1 });
  logActivity('u1', { type: 'cart_add', product: phone, qty: 1 }); // a double click: skipped
  await pause(2100);
  logActivity('u1', { type: 'cart_add', product: phone, qty: 1 });
  assert.equal(readActivity('u1').length, 2);
});

test('orders keep the items, quantity changes keep the before and after, and the list is capped', () => {
  store.clear();
  logActivity('u1', { type: 'order', orderId: 'o1', items: [{ ...phone, qty: 2 }] });
  logActivity('u1', { type: 'cart_qty', product: phone, from: 1, qty: 3 });
  const [qtyEntry, orderEntry] = readActivity('u1');
  assert.deepEqual([qtyEntry.from, qtyEntry.qty], [1, 3]);
  assert.equal(orderEntry.orderId, 'o1');
  assert.equal(orderEntry.items[0].qty, 2);
  for (let i = 0; i < 320; i += 1) logActivity('u1', { type: 'wish_add', product: { id: `x${i}`, name: `n${i}` } });
  assert.equal(readActivity('u1').length, 300);
  assert.equal(readActivity('u1')[0].product.name, 'n319'); // newest kept
});

test('clearing history empties it, and a damaged store does not break the page', () => {
  store.clear();
  logActivity('u1', { type: 'view', product: phone });
  clearActivity('u1');
  assert.deepEqual(readActivity('u1'), []);
  store.set('mvec_history_u1', '{not json');
  assert.deepEqual(readActivity('u1'), []);
});
