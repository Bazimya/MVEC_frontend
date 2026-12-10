// Which permission each admin page needs when a team member (a restricted
// administrator) is signed in. The server enforces the same rules on every
// request (Ikiguzi_backend/src/services/adminAccess.service.js); this only
// hides what they can't use and shows a clear "no access" screen.
//
// An administrator with no `adminAccess` (older accounts, or a Super Admin)
// can open everything, exactly as before.

// A key, or OWNER for pages only a full Super Admin may open.
const RULES = [
  ['/admin/team', 'admins.manage'],
  ['/admin/become-seller', 'OWNER'],
  ['/admin/analytics', 'analytics.view'],
  ['/admin/trust', 'risk.view'],
  ['/admin/risk', 'risk.view'],
  ['/admin/users', 'users.view'],
  ['/admin/vendors', 'sellers.view'],
  ['/admin/suppliers', 'suppliers.view'],
  ['/admin/affiliates', 'affiliates.view'],
  ['/admin/riders', 'riders.view'],
  ['/admin/products', 'products.view'],
  ['/admin/categories', 'categories.manage'],
  ['/admin/catalog', 'categories.manage'], // Categories & Attributes (main's dynamic categories)
  ['/admin/orders', 'orders.view'],
  ['/admin/deliveries', 'orders.view'],
  ['/admin/disputes', 'disputes.view'],
  ['/admin/returns', 'returns.view'],
  ['/admin/payments', 'payments.view'],
  ['/admin/vendor-payouts', 'payouts.view'],
  ['/admin/transfers', 'transfers.view'],
  ['/admin/commissions', 'earnings.view'],
  ['/admin/commission-rules', 'commission.view'],
  ['/admin/ledger', 'ledger.view'],
  ['/admin/advertising', 'ads.view'],
  ['/admin/subscriptions', 'subscriptions.view'],
  ['/admin/audit-logs', 'audit.view'],
  ['/admin/settings', 'settings.view'],
  ['/admin/messages', 'messages.use'],
  ['/admin/notifications', 'notifications.send'],
  ['/admin/support', 'support.view'],
];

// Open to every administrator: the overview (it only shows what they may see) and their own profile.
const OPEN = ['/admin', '/admin/profile'];

const clean = (p) => String(p || '').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';

export function adminPermissionFor(pathname) {
  const path = clean(pathname);
  if (OPEN.includes(path)) return null;
  const hit = RULES.find(([prefix]) => path === prefix || path.startsWith(prefix + '/'));
  return hit ? hit[1] : 'OWNER'; // an admin page nobody mapped is for full Super Admins only
}

/** True for a Super Admin and for admins with no restriction. */
export const adminIsFull = (user) => user?.role !== 'super_admin' || !user.adminAccess || user.adminAccess.full === true;

export function adminHas(user, key) {
  if (user?.role !== 'super_admin') return false;
  if (adminIsFull(user)) return true;
  return user.adminAccess.permissions?.includes(key) === true;
}

export function adminCan(user, pathname) {
  if (adminIsFull(user)) return true;
  const key = adminPermissionFor(pathname);
  return !key || (key !== 'OWNER' && adminHas(user, key));
}

export const adminPaused = (user) => user?.role === 'super_admin' && user.adminAccess?.paused === true;

export const adminRoleName = (user) => user?.adminAccess?.roleName || 'Super Administrator';

// The first admin page a team member may open, shown in the "no access" screen.
export function firstAllowed(user, hrefs) {
  return hrefs.find((href) => adminCan(user, href)) || '/admin';
}
