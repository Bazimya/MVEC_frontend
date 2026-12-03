// Who sees what in the account menu. Shared by the header dropdown, the phone
// sheet, the profile page and the dashboards, so they never drift apart.
// The server is still the authority on what each account may open.
import { STAFF_ROLE_LABEL } from './staffAccess.js';

// Roles whose profile and settings live inside their own portal.
export const PORTAL_PROFILE = { vendor: '/vendor/profile', super_admin: '/admin/profile', supplier: '/supplier/profile', affiliate: '/affiliate/profile', delivery: '/delivery/profile' };

// Portals whose profile page is the shared account settings (it has address and preference tabs).
// Buyers and affiliates open those two on the shop, at /account/settings.
const settingsPortal = (user) => (user?.role === 'affiliate' ? undefined : PORTAL_PROFILE[user?.role]);
export const hasPortalSettings = (user) => Boolean(settingsPortal(user));

const ACCOUNT_TYPE = { buyer: 'Buyer', vendor: 'Vendor', supplier: 'Supplier', affiliate: 'Affiliate', delivery: 'Delivery partner', super_admin: 'Administrator', developer: 'Developer' };

const DASHBOARD = {
  vendor: ['/vendor', 'Back to Vendor Dashboard'],
  supplier: ['/supplier', 'Back to Supplier Dashboard'],
  affiliate: ['/affiliate', 'Back to Affiliate Dashboard'],
  delivery: ['/delivery', 'Back to Delivery Dashboard'],
  super_admin: ['/admin', 'Back to Admin Portal'],
};

export function accountType(user) {
  if (user?.isStaff) return `${STAFF_ROLE_LABEL[user.staffRole] || 'Staff'} · ${user.staffStoreName || 'Store'}`;
  return ACCOUNT_TYPE[user?.role] || 'Member';
}

/** The first letter of the person's name (or email), shown when they have no photo. */
export function userInitial(user) {
  const name = String(user?.fullName || user?.email || '').trim();
  return name ? Array.from(name)[0].toUpperCase() : '';
}

export function dashboardLinks(user) {
  const own = DASHBOARD[user?.role];
  if (!own) return [];
  const links = [{ to: own[0], label: own[1] }];
  // An admin who also sells can reach the seller side too (RequireAuth allows it).
  if (user.role === 'super_admin' && user.isSellerEnabled) links.push({ to: '/vendor', label: 'Seller Dashboard' });
  return links;
}

export function accountLinks(user) {
  const portal = settingsPortal(user);
  const profile = PORTAL_PROFILE[user?.role] || '/profile';
  const addresses = user?.role === 'affiliate' ? '/account/settings#addresses' : `${profile}#addresses`;
  return [
    { id: 'profile', to: profile, label: 'My Profile', icon: 'user' },
    // A staff login's /orders request runs as the store owner, so it is not theirs to browse.
    !user?.isStaff && { id: 'orders', to: '/orders', label: 'Order History', icon: 'receipt' },
    { id: 'wishlist', to: '/wishlist', label: 'Wishlist', icon: 'heart' },
    { id: 'addresses', to: addresses, label: 'Saved Addresses', icon: 'pin' },
    { id: 'settings', to: portal ? `${portal}#preferences` : '/account/settings', label: 'Settings', icon: 'settings' },
  ].filter(Boolean);
}

export function isLinkActive(to, { pathname, hash = '' }) {
  const [path, anchor = ''] = to.split('#');
  if (path === '/orders') return pathname === path || pathname.startsWith('/orders/');
  return pathname === path && hash.replace(/^#/, '') === anchor;
}
