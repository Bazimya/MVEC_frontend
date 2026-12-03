import test from 'node:test';
import assert from 'node:assert/strict';
import { salesByDay, niceCeiling, shortAmount } from './salesTrend.js';

const now = new Date(2026, 11, 3, 18, 0);
const order = (day, subtotal, user) => ({ createdAt: new Date(2026, 11, day, 10, 0).toISOString(), vendorSubtotal: subtotal, user: { _id: user } });

test('sums each day of the range and ignores older orders', () => {
  const r = salesByDay([order(3, 1000, 'a'), order(3, 500, 'a'), order(1, 2000, 'b'), order(-10, 9999, 'c')], 7, now);
  assert.equal(r.buckets.length, 7);
  assert.equal(r.buckets[6].value, 1500);
  assert.equal(r.buckets[4].value, 2000);
  assert.equal(r.total, 3500);
  assert.equal(r.orders, 3);
  assert.equal(r.customers, 2);
  assert.equal(Math.round(r.average), 1167);
});

test('no orders gives zeros, not NaN', () => {
  const r = salesByDay([], 30, now);
  assert.deepEqual([r.total, r.orders, r.average, r.customers], [0, 0, 0, 0]);
});

test('axis helpers', () => {
  assert.equal(niceCeiling(0), 1000);
  assert.equal(niceCeiling(35000), 50000);
  assert.equal(niceCeiling(2000), 2000);
  assert.equal(shortAmount(1250000), '1.3M');
  assert.equal(shortAmount(2500), '2.5k');
});
