import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import Storefront from '../components/Storefront';
import ProfileOverview from '../components/account/ProfileOverview';
import PersonalInfo from '../components/account/PersonalInfo';
import AddressBook from '../components/account/AddressBook';
import PasswordCard from '../components/account/PasswordCard';
import ActivitySummary from '../components/account/ActivitySummary';
import { useAuth } from '../context/AuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { addressesApi } from '../API/addresses';
import { ordersApi } from '../API/orders';
import { PORTAL_PROFILE, hasPortalSettings } from '../data/accountMenu';
import { useLoader } from '../lib/useLoader';

function BuyerProfile() {
  const { user } = useAuth();
  const { wishlistCount, wishlistStatus } = useMarketplace();
  const { hash, key } = useLocation();
  const [editing, setEditing] = useState(false);
  // Keyed by account, so one person's cached data is never shown to the next.
  const addresses = useLoader(['account', user.id, 'addresses'], () => addressesApi.getAll().then((r) => r.addresses || []));
  const orders = useLoader(['account', user.id, 'order-count'], () => ordersApi.getMyOrders().then((r) => r.orders.length));

  // "Saved Addresses" links here as /profile#addresses.
  useEffect(() => {
    if (!hash) return;
    document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [hash, key, addresses.loading]);

  const edit = () => {
    setEditing(true);
    requestAnimationFrame(() => document.getElementById('personal')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  };

  const stats = [
    { label: 'Orders', icon: 'receipt', to: '/orders', loading: orders.loading, value: orders.error ? undefined : orders.data },
    { label: 'Wishlist', icon: 'heart', to: '/wishlist', loading: wishlistStatus === 'loading', value: wishlistStatus === 'ready' ? wishlistCount : undefined },
    { label: 'Saved addresses', icon: 'pin', to: '/profile#addresses', loading: addresses.loading, value: addresses.error ? undefined : addresses.data?.length },
  ];

  return (
    <Storefront>
      <main className="account-page acct-page">
        <nav className="acct-crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><span aria-hidden="true">/</span><span aria-current="page">My account</span></nav>
        <div className="acct-head"><h1>Your profile</h1><p>Manage your personal details, orders and delivery preferences.</p></div>
        <div className="acct-grid">
          <ProfileOverview onEdit={edit} />
          <div className="acct-main">
            <PersonalInfo editing={editing} setEditing={setEditing} />
            <AddressBook query={addresses} />
            <PasswordCard />
            <ActivitySummary stats={stats} />
          </div>
        </div>
      </main>
    </Storefront>
  );
}

export default function Profile() {
  const { user } = useAuth();
  const { hash } = useLocation();
  // Portal users manage their account inside their own portal.
  const portal = PORTAL_PROFILE[user?.role];
  if (portal) {
    const to = hash === '#addresses' && !hasPortalSettings(user) ? '/account/settings' : portal;
    return <Navigate to={`${to}${hash}`} replace />;
  }
  return <BuyerProfile key={user.id} />;
}
