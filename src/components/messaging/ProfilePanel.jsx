import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../Icon';
import UserAvatar from '../UserAvatar';
import { useLoader } from '../../lib/useLoader';
import { conversationsApi } from '../../API/conversations';
import { ROLE_NAME } from './people';
import { formatDate } from '../../utils/format';

const VEHICLE = { BICYCLE: 'Bicycle', MOTORCYCLE: 'Motorcycle', CAR: 'Car' };

const Fact = ({ icon, label, children }) => (children ? (
  <div className="msg-fact"><Icon name={icon} size={17} /><div><small>{label}</small><span>{children}</span></div></div>
) : null);

/** The other person's profile. The server decides what this account may see; only that is shown. */
export default function ProfilePanel({ viewer, personId, fallbackName, onClose }) {
  const panel = useRef(null);
  const { data: p, loading, error, notFound } = useLoader(['contact-profile', viewer.id, personId], () => conversationsApi.getProfile(personId));
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const before = document.activeElement;
    panel.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') close.current(); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); before?.focus?.(); };
  }, []);

  const business = p?.business;
  const picture = p ? (business ? p.logoUrl || p.avatarUrl : p.avatarUrl || p.logoUrl) : '';

  return (
    <aside className="msg-profile" ref={panel} tabIndex={-1} aria-label="Profile">
      <header><b>Profile</b><button type="button" onClick={onClose} aria-label="Close profile"><Icon name="close" size={18} /></button></header>
      {loading && <div className="msg-center"><i className="dash-spinner" aria-hidden="true" /><span>Loading profile…</span></div>}
      {!loading && error && <div className="msg-center"><b>{fallbackName}</b><span>{notFound ? 'There is no profile to show for this account.' : error}</span></div>}
      {p && (
        <>
          <div className="msg-profile-top">
            <UserAvatar user={{ fullName: p.name, avatarUrl: picture }} size={92} />
            <h3>{p.name}</h3>
            {business && p.personName && p.personName !== p.name && <small>{p.personName}</small>}
            <span className="msg-badges">
              <em>{ROLE_NAME[p.role] || 'Account'}</em>
              {business?.verificationStatus === 'VERIFIED' && <em className="good">Verified</em>}
              {business?.rating > 0 && <em>★ {business.rating.toFixed(1)}</em>}
            </span>
          </div>

          {p.role === 'super_admin' && !p.personName && <section><p>Ikiguzi&apos;s support team: questions about orders, payments and your account.</p></section>}
          {business?.description && <section><h4>About the business</h4><p>{business.description}</p></section>}

          {(business?.category || business?.location || p.memberSince || p.ordersWithYou) && (
            <section>
              <h4>Details</h4>
              <Fact icon="tag" label="Category">{business?.category}</Fact>
              <Fact icon="pin" label="Location">{business?.location}</Fact>
              <Fact icon="receipt" label="Orders with you">{p.ordersWithYou}</Fact>
              <Fact icon="user" label="On Ikiguzi since">{p.memberSince ? formatDate(p.memberSince) : null}</Fact>
            </section>
          )}

          {p.delivery && (
            <section>
              <h4>Delivery</h4>
              <Fact icon="truck" label="Vehicle">{VEHICLE[p.delivery.vehicleType] || p.delivery.vehicleType}</Fact>
              <Fact icon="receipt" label="Plate number">{p.delivery.plateNumber}</Fact>
              <Fact icon="pin" label="Delivers in">{p.delivery.districts?.join(', ')}</Fact>
              <Fact icon="shield" label="Application">{p.delivery.status}</Fact>
            </section>
          )}

          {p.contact && (p.contact.phone || p.contact.email) && (
            <section>
              <h4>Contact</h4>
              <Fact icon="phone" label="Phone">{p.contact.phone && <a href={`tel:${p.contact.phone}`}>{p.contact.phone}</a>}</Fact>
              <Fact icon="mail" label="Email">{p.contact.email && <a href={`mailto:${p.contact.email}`}>{p.contact.email}</a>}</Fact>
            </section>
          )}
          {p.contactPrivate && p.role !== 'super_admin' && <p className="msg-private"><Icon name="lock" size={15} /> Phone and email are private. Keep the conversation here on Ikiguzi.</p>}
          {business?.storePath && <Link className="gradient-btn msg-store" to={business.storePath}><Icon name="shop" size={16} /> Visit store</Link>}
        </>
      )}
    </aside>
  );
}
