import test from 'node:test';
import assert from 'node:assert/strict';
import { adminCan, adminHas, adminIsFull, adminPaused, adminPermissionFor, adminRoleName } from './adminAccess.js';
import { adminNav } from './navItems.js';
import { pageAllowed } from './staffAccess.js';

const member = (permissions, roleName = 'Custom') => ({ role: 'super_admin', adminAccess: { full: false, roleName, permissions } });
const owner = { role: 'super_admin', adminAccess: { full: true, roleName: 'Super Admin / Owner', permissions: [] } };
const legacy = { role: 'super_admin', adminAccess: null }; // an administrator from before the team feature

test('Super Admins and administrators from before the team feature open everything', () => {
  for (const user of [owner, legacy, { role: 'super_admin' }]) {
    assert.equal(adminIsFull(user), true);
    for (const [href] of adminNav) assert.equal(adminCan(user, href), true, href);
    assert.equal(adminCan(user, '/admin/some-future-page'), true);
    assert.equal(adminHas(user, 'payouts.approve'), true);
  }
});

test('a Finance Officer opens the money pages in their role and nothing else', () => {
  const fin = member(['payments.view', 'earnings.view', 'payouts.view', 'payouts.approve', 'transfers.view', 'ledger.view']);
  for (const ok of ['/admin', '/admin/profile', '/admin/payments', '/admin/vendor-payouts', '/admin/transfers', '/admin/commissions', '/admin/ledger']) assert.equal(adminCan(fin, ok), true, ok);
  for (const no of ['/admin/team', '/admin/settings', '/admin/commission-rules', '/admin/vendors', '/admin/users', '/admin/audit-logs', '/admin/support', '/admin/analytics']) assert.equal(adminCan(fin, no), false, no);
  assert.equal(adminHas(fin, 'payouts.approve'), true);
  assert.equal(adminHas(fin, 'payouts.reject'), false);
});

test('a custom Referral Manager only gets the affiliate page', () => {
  const referral = member(['affiliates.view'], 'Referral Manager');
  assert.equal(adminRoleName(referral), 'Referral Manager');
  assert.deepEqual(adminNav.map(([href]) => href).filter((href) => adminCan(referral, href)), ['/admin', '/admin/affiliates']);
});

test('nested pages follow their parent page', () => {
  const orders = member(['orders.view']);
  assert.equal(adminCan(orders, '/admin/orders/66b1f0'), true);
  assert.equal(adminCan(orders, '/admin/orders'), true);
  assert.equal(adminCan(orders, '/admin/ordersx'), false);
  assert.equal(adminCan(orders, '/admin/vendors?tab=x'), false);
});

test('a page nobody mapped is for full Super Admins only', () => {
  assert.equal(adminPermissionFor('/admin/some-new-page'), 'OWNER');
  assert.equal(adminCan(member(['orders.view']), '/admin/some-new-page'), false);
  assert.equal(adminCan(member(['orders.view']), '/admin/become-seller'), false);
});

test('every admin sidebar link has a rule (none silently owner-only except Become a seller)', () => {
  for (const [href] of adminNav) {
    const key = adminPermissionFor(href);
    if (href === '/admin' || href === '/admin/profile') assert.equal(key, null, href);
    else if (href === '/admin/become-seller') assert.equal(key, 'OWNER');
    else assert.ok(key && key !== 'OWNER', `${href} needs a permission`);
  }
});

test('a paused administrator has no admin pages but is told why', () => {
  const paused = { role: 'super_admin', adminAccess: { full: false, paused: true, roleName: 'Finance Officer', permissions: [] } };
  assert.equal(adminPaused(paused), true);
  assert.equal(adminCan(paused, '/admin/payments'), false);
  assert.equal(adminCan(paused, '/admin'), true);
});

test('other roles are unaffected', () => {
  assert.equal(adminHas({ role: 'vendor' }, 'orders.view'), false);
  assert.equal(adminIsFull({ role: 'vendor' }), true);
  assert.equal(pageAllowed({ role: 'vendor', isStaff: false }, '/vendor/orders'), true);
  assert.equal(pageAllowed({ role: 'vendor', isStaff: true, permissionsMap: {} }, '/vendor/orders'), false);
  assert.equal(pageAllowed(member(['orders.view']), '/admin/orders'), true);
  assert.equal(pageAllowed(member(['orders.view']), '/admin/ledger'), false);
});
