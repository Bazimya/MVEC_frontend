// The seller's home: what needs doing and how sales are going.
// Staff only see the parts their role allows (the server enforces the same).
import { Link } from 'react-router-dom';
import Icon from '../../components/Icon';
import ProductImage from '../../components/ProductImage';
import SalesTrend from '../../components/dashboard/SalesTrend';
import { useAuth } from '../../context/AuthContext';
import { productsApi } from '../../API/products';
import { ordersApi } from '../../API/orders';
import { useLoader } from '../../lib/useLoader';
import { isOpenOrder } from '../../lib/useOrderCount';
import { STAFF_ROLE_LABEL, staffCan } from '../../data/staffAccess';
import { salesByDay } from '../../utils/salesTrend';
import { isRevenueOrder, money, personName, StatusPill } from './shared';

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

function Stat({ to, icon, label, value, hint }) {
  return (
    <Link className="metric" to={to}>
      <div className="metric-icon"><Icon name={icon} /></div>
      <div><span>{label}</span><strong>{value}</strong><small>{hint}</small></div>
      <Icon name="right" size={16} />
    </Link>
  );
}

export default function SellerOverview() {
  const { user } = useAuth();
  const can = {
    products: staffCan(user, '/vendor/inventory'),
    orders: staffCan(user, '/vendor/orders'),
    analytics: staffCan(user, '/vendor/analytics'),
  };
  const products = useLoader(['vendor', user.id, 'overview-products'], () => (can.products ? productsApi.getVendorProducts().then((r) => r.products || []) : []));
  const orders = useLoader(['vendor', user.id, 'overview-orders'], () => (can.orders || can.analytics ? ordersApi.getVendorOrders().then((r) => r.orders || []) : []));

  const list = products.data || [];
  const all = orders.data || [];
  const lowStock = list.filter((p) => Number(p.stockQuantity) <= Number(p.lowStockThreshold || 5));
  const outOfStock = lowStock.filter((p) => Number(p.stockQuantity) <= 0).length;
  const counted = all.filter(isRevenueOrder);
  const week = salesByDay(counted, 7);
  // A figure that could not be loaded says so; it is never shown as zero.
  const figure = (q, value) => (q.loading ? '…' : q.error ? '—' : value);

  return <>
    <div className="dash-page-head">
      <div>
        <span className="eyebrow">SELLER PLATFORM</span>
        <h1>{greeting()}, {user.fullName?.split(' ')[0] || 'Seller'}</h1>
        <p>{user.isStaff ? `You're working in ${user.staffStoreName || 'the store'} as ${STAFF_ROLE_LABEL[user.staffRole] || 'staff'}. Menus show what your role can access.` : "Here's what's happening with your store today."}</p>
      </div>
      <span className="dash-today">{new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long' })}</span>
    </div>

    {(products.error || orders.error) && <div className="form-error" role="alert">{products.error || orders.error} <button type="button" className="text-btn" onClick={() => { products.reload(); orders.reload(); }}>Try again</button></div>}

    <div className="metric-grid">
      {can.products && <Stat to="/vendor/products" icon="box" label="Products" value={figure(products, list.length)} hint={`${list.filter((p) => p.status === 'ACTIVE').length} on sale now`} />}
      {can.products && <Stat to="/vendor/inventory" icon="bell" label="Low-stock items" value={figure(products, lowStock.length)} hint={outOfStock ? `${outOfStock} out of stock` : lowStock.length ? 'Need restocking' : 'Stock looks fine'} />}
      {can.orders && <Stat to="/vendor/orders" icon="cart" label="Orders in progress" value={figure(orders, all.filter(isOpenOrder).length)} hint="Not yet delivered or closed" />}
      {can.orders && <Stat to="/vendor/orders" icon="receipt" label="Orders, last 7 days" value={figure(orders, week.orders)} hint={can.analytics ? `${money(week.total)} in sales` : 'Excluding cancelled'} />}
    </div>

    <div className="overview-grid">
      <div>
        {can.analytics && <SalesTrend orders={counted} loading={orders.loading} />}
        {can.products && (
          <section className="data-card" aria-labelledby="alerts-title">
            <div className="data-card-head"><div><h3 id="alerts-title">Inventory alerts</h3><span>At or below their low-stock level</span></div><Link to="/vendor/inventory">View all</Link></div>
            {products.loading && <><span className="dash-skel" /><span className="dash-skel" style={{ marginTop: 10 }} /></>}
            {!products.loading && !products.error && !lowStock.length && <div className="empty-state"><h3>No low-stock items</h3><p>{list.length ? 'Everything is above its low-stock level.' : 'Add your first product to start tracking stock.'}</p></div>}
            {lowStock.slice(0, 5).map((p) => (
              <div className="stock-row" key={p.id || p._id}>
                <ProductImage src={p.media?.mainImage || p.mainImage} alt="" />
                <div><b>{p.name}</b><small>{p.sku}</small></div>
                <span className="stock-left">{p.stockQuantity}<small>{Number(p.stockQuantity) <= 0 ? 'out of stock' : 'left'}</small></span>
                <Link className="outline-btn compact-btn" to="/vendor/inventory">Restock</Link>
              </div>
            ))}
          </section>
        )}
      </div>

      {can.orders && (
        <div>
          <section className="data-card" aria-labelledby="orders-title">
            <div className="data-card-head"><div><h3 id="orders-title">Recent orders</h3><span>Latest customer activity</span></div><Link to="/vendor/orders">View all</Link></div>
            {orders.loading && <><span className="dash-skel" /><span className="dash-skel" style={{ marginTop: 10 }} /></>}
            {!orders.loading && !orders.error && !all.length && <div className="empty-state"><h3>No orders yet</h3><p>New orders appear here the moment a buyer places them.</p></div>}
            {all.slice(0, 6).map((o) => (
              <Link className="order-line" to={`/vendor/orders/${o._id}`} key={o._id}>
                <div><b>{o.orderNumber}</b><small>{personName(o.user)} · {new Date(o.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</small></div>
                <div><strong>{money(o.vendorSubtotal)}</strong><StatusPill value={o.orderStatus} /></div>
              </Link>
            ))}
          </section>
        </div>
      )}
    </div>
  </>;
}
