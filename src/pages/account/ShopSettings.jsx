import { Link, Navigate, useLocation } from 'react-router-dom';
import Storefront from '../../components/Storefront';
import AccountSettings from './AccountSettings';
import { useAuth } from '../../context/AuthContext';
import { PORTAL_PROFILE, hasPortalSettings } from '../../data/accountMenu';

// A buyer's details and addresses are on /profile, so Settings holds only the rest.
// An affiliate's portal profile has no addresses, so theirs are here too.
// Notification and language choices are left out: nothing in Ikiguzi acts on them yet.
const BUYER_TABS = ['security', 'preferences'];
const AFFILIATE_TABS = ['security', 'addresses', 'preferences'];

/** /account/settings: the shared account settings, inside the shop. */
export default function ShopSettings() {
  const { user } = useAuth();
  const { hash } = useLocation();
  if (hasPortalSettings(user)) return <Navigate to={`${PORTAL_PROFILE[user.role]}${hash || '#preferences'}`} replace />;
  const affiliate = user.role === 'affiliate';
  return (
    <Storefront>
      <main className="account-page acct-page">
        <nav className="acct-crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><span aria-hidden="true">/</span><Link to="/profile">My account</Link><span aria-hidden="true">/</span><span aria-current="page">Settings</span></nav>
        <AccountSettings eyebrow="" tabs={affiliate ? AFFILIATE_TABS : BUYER_TABS} title="Settings" desc={affiliate ? 'Sign-in, security, delivery addresses and how Ikiguzi looks.' : 'Sign-in, security and how Ikiguzi looks.'} appearanceOnly />
      </main>
    </Storefront>
  );
}
