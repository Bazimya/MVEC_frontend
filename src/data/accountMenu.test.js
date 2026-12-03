import test from 'node:test';
import assert from 'node:assert/strict';
import { accountLinks, accountType, dashboardLinks, isLinkActive, userInitial } from './accountMenu.js';

const ids = (user) => accountLinks(user).map((l) => l.id);
const link = (user, id) => accountLinks(user).find((l) => l.id === id).to;

test('a buyer gets the five account links on the shop, and no dashboard', () => {
  const buyer = { role: 'buyer' };
  assert.deepEqual(ids(buyer), ['profile', 'orders', 'wishlist', 'addresses', 'settings']);
  assert.equal(link(buyer, 'profile'), '/profile');
  assert.equal(link(buyer, 'addresses'), '/profile#addresses');
  assert.equal(link(buyer, 'settings'), '/account/settings');
  assert.deepEqual(dashboardLinks(buyer), []);
});

test('portal roles go to their own profile and keep their dashboard', () => {
  for (const [role, home] of [['vendor', '/vendor'], ['supplier', '/supplier'], ['delivery', '/delivery'], ['super_admin', '/admin']]) {
    assert.equal(link({ role }, 'profile'), `${home}/profile`);
    assert.equal(link({ role }, 'settings'), `${home}/profile#preferences`);
    assert.equal(dashboardLinks({ role })[0].to, home);
  }
});

test('affiliates have their own profile page, with addresses and settings on the shop', () => {
  const affiliate = { role: 'affiliate' };
  assert.equal(link(affiliate, 'profile'), '/affiliate/profile');
  assert.equal(link(affiliate, 'addresses'), '/account/settings#addresses');
  assert.equal(link(affiliate, 'settings'), '/account/settings');
  assert.equal(dashboardLinks(affiliate)[0].to, '/affiliate');
});

test('an admin who sells also gets the seller dashboard', () => {
  assert.deepEqual(dashboardLinks({ role: 'super_admin', isSellerEnabled: true }).map((l) => l.to), ['/admin', '/vendor']);
});

test("a staff login is not offered the store owner's order history", () => {
  const staff = { role: 'vendor', isStaff: true, staffStoreName: 'Kigali Crafts' };
  assert.equal(ids(staff).includes('orders'), false);
  assert.match(accountType(staff), /Kigali Crafts/);
});

test('the letter shown without a photo comes from the name', () => {
  assert.equal(userInitial({ fullName: '  willy buyer ' }), 'W');
  assert.equal(userInitial({ fullName: 'Émile' }), 'É');
  assert.equal(userInitial({ fullName: '', email: 'ada@example.com' }), 'A');
  assert.equal(userInitial({}), '');
});

test('only the page you are on is highlighted', () => {
  const at = (pathname, hash = '') => ({ pathname, hash });
  assert.equal(isLinkActive('/profile', at('/profile')), true);
  assert.equal(isLinkActive('/profile', at('/profile', '#addresses')), false);
  assert.equal(isLinkActive('/profile#addresses', at('/profile', '#addresses')), true);
  assert.equal(isLinkActive('/orders', at('/orders/abc')), true);
  assert.equal(isLinkActive('/wishlist', at('/shop')), false);
});
