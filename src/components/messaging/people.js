// How people appear in Messages: names, pictures, filters and times.

export const ROLE_NAME = { vendor: 'Seller', supplier: 'Supplier', buyer: 'Buyer', delivery: 'Delivery', affiliate: 'Affiliate', super_admin: 'Ikiguzi support', developer: 'Ikiguzi' };
const BUSINESS = ['vendor', 'supplier'];

// To everyone but admins, an admin account is simply Ikiguzi's support.
const isSupport = (person, viewerRole) => person?.role === 'super_admin' && viewerRole !== 'super_admin';

export function nameOf(person, viewerRole) {
  if (isSupport(person, viewerRole)) return 'Ikiguzi Support';
  return (BUSINESS.includes(person?.role) && person.companyName) || person?.fullName || person?.companyName || 'Ikiguzi user';
}

export function pictureOf(person, viewerRole) {
  if (!person || isSupport(person, viewerRole)) return '';
  return (BUSINESS.includes(person.role) ? person.logoUrl || person.avatarUrl : person.avatarUrl || person.logoUrl) || '';
}

/** What UserAvatar needs. */
export const avatarFor = (person, viewerRole) => ({ fullName: nameOf(person, viewerRole), avatarUrl: pictureOf(person, viewerRole) });

export const otherIn = (conversation, myId) => (conversation?.participants || []).find((p) => p.id !== myId) || {};

export const FILTERS = [
  ['all', 'All'], ['unread', 'Unread'], ['vendor', 'Sellers'], ['supplier', 'Suppliers'], ['buyer', 'Buyers'], ['delivery', 'Delivery'], ['super_admin', 'Support'],
];

export function filterConversations(list, { filter = 'all', query = '', myId, viewerRole }) {
  const needle = query.trim().toLowerCase();
  return list.filter((c) => {
    const person = otherIn(c, myId);
    if (filter === 'unread' ? !(c.unreadCount > 0) : filter !== 'all' && person.role !== filter) return false;
    return !needle || `${nameOf(person, viewerRole)} ${person.role === 'super_admin' ? '' : person.fullName || ''} ${c.lastMessage || ''}`.toLowerCase().includes(needle);
  });
}

/** Only the filters that would show something (All and Unread always). */
export const filtersFor = (list, myId) => FILTERS.filter(([key]) => key === 'all' || key === 'unread' || list.some((c) => otherIn(c, myId).role === key));

/**
 * Directory chips. Buyers and delivery people are private, so the buyer chip is
 * offered only to those who can have dealings with buyers.
 */
export function directoryTypes(user) {
  const types = [['', 'All'], ['vendor', 'Sellers'], ['supplier', 'Suppliers']];
  if (['vendor', 'supplier', 'delivery', 'super_admin'].includes(user?.role)) types.push(['buyer', 'Buyers']);
  types.push(['delivery', 'Delivery'], ['support', 'Ikiguzi support']);
  return types;
}

const sameDay = (a, b) => a.toDateString() === b.toDateString();
const daysAgo = (now, n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n);

export function dayLabel(value, now = new Date()) {
  const date = new Date(value);
  if (sameDay(date, now)) return 'Today';
  if (sameDay(date, daysAgo(now, 1))) return 'Yesterday';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
}

export const clock = (value) => new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** The time beside a conversation: the clock today, otherwise the day. */
export function listTime(value, now = new Date()) {
  if (!value) return '';
  const date = new Date(value);
  if (sameDay(date, now)) return clock(date);
  if (sameDay(date, daysAgo(now, 1))) return 'Yesterday';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
