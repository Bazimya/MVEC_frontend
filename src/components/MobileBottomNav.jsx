import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Icon from './Icon';
import AccountPanel from './account/AccountPanel';
import UserAvatar from './UserAvatar';
import { useAuth } from '../context/AuthContext';
import { navForRole, mobilePrimaryByRole } from '../data/navItems';
import { PORTAL_PROFILE } from '../data/accountMenu';
import { pageAllowed } from '../data/staffAccess';
import useMediaQuery from '../lib/useMediaQuery';
import useOrderCount from '../lib/useOrderCount';
import useSignOut from '../lib/useSignOut';

// Public (storefront) bottom nav, exactly 5 items, no "More" needed.
const PUBLIC_ITEMS = [
  ['/', 'Home', 'home'],
  ['/shop', 'Shop', 'grid'],
  ['/cart', 'Cart', 'cart'],
  ['/wishlist', 'Wishlist', 'heart'],
];

const DASH_PREFIXES = ['/admin', '/vendor', '/supplier', '/affiliate', '/delivery'];
// The bar exists only on phone-sized screens. It is decided in JavaScript, not
// CSS, so a wide screen never has the "More" sheet's links in the page at all.
const MOBILE_BREAKPOINT = '(max-width: 900px)';

export default function MobileBottomNav() {
  const { user } = useAuth();
  const loc = useLocation();
  const signOutNow = useSignOut();
  const isMobile = useMediaQuery(MOBILE_BREAKPOINT);
  const [sheetOpen, setSheetOpen] = useState(false);
  // Counted only while the shop's account sheet is open (the header has its own).
  const orderCount = useOrderCount(sheetOpen && Boolean(user) && !PORTAL_PROFILE[user?.role]);

  // Close the "More" sheet on every navigation.
  useEffect(() => { setSheetOpen(false); }, [loc.pathname]);
  useEffect(() => {
    if (!sheetOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setSheetOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sheetOpen]);

  // Hard gate: on a desktop-width viewport this component renders nothing at
  // all, not even hidden-via-CSS markup, so a wide viewport can never show
  // the "More" sheet's full link list inline at the bottom of the page.
  if (!isMobile) return null;

  const inDashboard = DASH_PREFIXES.some((p) => loc.pathname === p || loc.pathname.startsWith(p + '/'));
  const role = user?.role;

  let primary; // items shown directly as icons
  let overflow; // items tucked away behind "More"
  let brandLabel;

  if (inDashboard && role) {
    const all = navForRole(role).filter(([href]) => role !== 'super_admin' || pageAllowed(user, href));
    // A team administrator whose role lacks one of the usual shortcuts gets the first pages they can open instead.
    const preset = mobilePrimaryByRole[role];
    const primaryHrefs = role === 'super_admin' && preset && !preset.every((href) => all.some((i) => i[0] === href))
      ? all.slice(0, 4).map((i) => i[0])
      : preset || all.slice(0, 4).map((i) => i[0]);
    primary = primaryHrefs
      .map((href) => all.find((i) => i[0] === href))
      .filter(Boolean);
    overflow = all.filter((i) => !primaryHrefs.includes(i[0]));
    brandLabel = 'More tools';
  } else if (user) {
    // Signed in on the shop: the fifth tab opens the same account menu as the header avatar.
    primary = PUBLIC_ITEMS;
    overflow = [];
    brandLabel = 'Account';
  } else {
    primary = [...PUBLIC_ITEMS, ['/login', 'Sign in', 'user']];
    overflow = [];
    brandLabel = 'More';
  }

  // Every signed-in person can reach their account and sign out from the sheet.
  const hasMore = overflow.length > 0 || Boolean(user);
  const accountHref = PORTAL_PROFILE[role] || '/profile';
  const shopAccount = Boolean(user) && !inDashboard;
  const signOut = () => { setSheetOpen(false); signOutNow(); };
  const isActive = (href) => loc.pathname === href;

  return (
    <>
      <nav className="mobile-bottom-nav" aria-label="Primary">
        {primary.slice(0, hasMore ? 4 : 5).map(([href, label, icon]) => (
          <Link
            key={href}
            to={href}
            className={'mbn-item' + (isActive(href) ? ' active' : '')}
          >
            <Icon name={icon} size={21} />
            <span>{label}</span>
          </Link>
        ))}
        {hasMore && (
          <button
            type="button"
            className={'mbn-item mbn-more' + (sheetOpen ? ' active' : '')}
            onClick={() => setSheetOpen((v) => !v)}
            aria-expanded={sheetOpen}
          >
            <Icon name={inDashboard ? (sheetOpen ? 'plus' : 'grid') : 'user'} size={21} />
            <span>{inDashboard ? 'More' : 'Account'}</span>
          </button>
        )}
      </nav>

      {hasMore && (
        <>
          <div
            className={'mbn-backdrop' + (sheetOpen ? ' open' : '')}
            onClick={() => setSheetOpen(false)}
          />
          <div className={'mbn-sheet' + (sheetOpen ? ' open' : '') + (shopAccount ? ' is-account' : '')} role="dialog" aria-label={brandLabel}>
            <div className="mbn-sheet-handle" />
            {shopAccount ? <AccountPanel openOrders={orderCount.open} onNavigate={() => setSheetOpen(false)} /> : <>
            {user && (
              <div className="mbn-account">
                <Link to={accountHref} className="mbn-account-who" onClick={() => setSheetOpen(false)}>
                  <UserAvatar user={user} size={40} />
                  <span>
                    <b>{user.fullName || user.name || 'My account'}</b>
                    <small>Account settings</small>
                  </span>
                </Link>
                <button type="button" className="mbn-signout" onClick={signOut}>
                  <Icon name="logout" size={18} />
                  <span>Sign out</span>
                </button>
              </div>
            )}
            <div className="mbn-sheet-head">{brandLabel}</div>
            <div className="mbn-sheet-grid">
              {overflow.map(([href, label, icon]) => (
                <Link
                  key={href}
                  to={href}
                  className={'mbn-sheet-item' + (isActive(href) ? ' active' : '')}
                  onClick={() => setSheetOpen(false)}
                >
                  <span className="mbn-sheet-icon"><Icon name={icon} size={20} /></span>
                  <small>{label}</small>
                </Link>
              ))}
            </div>
            </>}
          </div>
        </>
      )}
    </>
  );
}
