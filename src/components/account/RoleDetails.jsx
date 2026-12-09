import { Link } from 'react-router-dom';
import Icon from '../Icon';
import ProductImage from '../ProductImage';
import { useAuth } from '../../context/AuthContext';
import { vendorsApi } from '../../API/vendors';
import { suppliersApi } from '../../API/suppliers';
import { riderApi } from '../../API/rider';
import { useLoader } from '../../lib/useLoader';
import { staffCan } from '../../data/staffAccess';

const VEHICLE = { BICYCLE: 'Bicycle', MOTORCYCLE: 'Motorcycle', CAR: 'Car' };
const placeText = (v) => (typeof v === 'string' ? v : v ? [v.address, v.sector, v.district, v.city, v.province].filter(Boolean).join(', ') : '');

export function Facts({ rows }) {
  return <dl className="acct-facts">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || <span className="prof-missing">Not added</span>}</dd></div>)}</dl>;
}

/** A seller's or supplier's business, as they registered it. */
function Business() {
  const { user } = useAuth();
  const supplier = user.role === 'supplier';
  const { data: business, loading, error } = useLoader(['profile', user.id, 'business'], () => (supplier
    ? suppliersApi.getMyProfile().then((r) => r.supplier)
    : vendorsApi.getMyProfile().then((r) => r.vendor)));
  const editPath = `/${user.role}/settings`;
  const canEdit = staffCan(user, editPath);

  return (
    <section className="data-card" aria-labelledby="business-title">
      <div className="data-card-head">
        <div><h3 id="business-title">Business information</h3><span>What buyers and partners know your business by</span></div>
        {canEdit && <Link className="outline-btn compact-btn" to={editPath}><Icon name="edit" size={15} /> Edit business</Link>}
      </div>
      {loading && <><span className="dash-skel" /><span className="dash-skel" style={{ marginTop: 10 }} /></>}
      {!loading && (error || !business) && <p className="tiny">No business profile to show yet.{canEdit && <> <Link to={editPath}>Add it in your settings</Link>.</>}</p>}
      {business && (
        <>
          <div className="prof-business">
            {business.logoUrl ? <ProductImage src={business.logoUrl} alt="" /> : <span className="acct-row-icon"><Icon name="shop" /></span>}
            <div><b>{business.businessName}</b><small>{business.category || 'No category'}</small></div>
          </div>
          {business.description && <p className="prof-about">{business.description}</p>}
          <Facts rows={[['Business phone', business.phone], ['Business email', business.email], ['Location', placeText(business.location)]]} />
        </>
      )}
    </section>
  );
}

/** A delivery person's vehicle and area. */
function Delivery() {
  const { user } = useAuth();
  const { data: rider, loading, error } = useLoader(['profile', user.id, 'rider'], () => riderApi.me().then((r) => r.rider));
  return (
    <section className="data-card" aria-labelledby="delivery-title">
      <div className="data-card-head"><div><h3 id="delivery-title">Delivery account</h3><span>Your vehicle and where you work</span></div><Link className="outline-btn compact-btn" to="/delivery">Open dashboard</Link></div>
      {loading && <><span className="dash-skel" /><span className="dash-skel" style={{ marginTop: 10 }} /></>}
      {!loading && (error || !rider) && <p className="tiny">{error || 'Finish signing up as a delivery person to see your details here.'}</p>}
      {rider && <Facts rows={[['Vehicle', VEHICLE[rider.vehicleType] || rider.vehicleType], ['Plate number', rider.plateNumber], ['Delivers in', rider.districts?.join(', ')], ['Application', rider.status && rider.status[0] + rider.status.slice(1).toLowerCase()]]} />}
    </section>
  );
}

export default function RoleDetails() {
  const { user } = useAuth();
  if (user.role === 'vendor' || user.role === 'supplier') return <Business />;
  if (user.role === 'delivery') return <Delivery />;
  return null;
}
