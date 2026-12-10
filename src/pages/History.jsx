import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Storefront from '../components/Storefront';
import ProductImage from '../components/ProductImage';
import Icon from '../components/Icon';
import { useAuth } from '../context/AuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { money } from '../utils/format';
import { readActivity, clearActivity, HISTORY_EVENT } from '../lib/activityHistory';

const FILTERS = [
  ['all', 'All', null],
  ['cart', 'Cart', ['cart_add', 'cart_remove', 'cart_qty']],
  ['saved', 'Saved', ['wish_add', 'wish_remove']],
  ['order', 'Orders', ['order']],
  ['view', 'Viewed', ['view']],
];
const LABEL = {
  cart_add: 'Added to cart', cart_remove: 'Removed from cart', cart_qty: 'Changed quantity',
  wish_add: 'Saved to wishlist', wish_remove: 'Removed from wishlist', order: 'Placed an order', view: 'Viewed',
};

const dayLabel = (at) => {
  const d = new Date(at); const today = new Date();
  const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(today) - start(d)) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
};
const timeLabel = (at) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** Everything the buyer did in the shop on this device, newest first. */
export default function History() {
  const { user } = useAuth();
  const { addToCart } = useMarketplace();
  const userId = user?.id ? String(user.id) : null;
  const [list, setList] = useState(() => readActivity(userId));
  const [filter, setFilter] = useState('all');
  const [notes, setNotes] = useState({}); // entry id -> { ok, message } after "Add back"
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    const refresh = () => setList(readActivity(userId));
    refresh();
    window.addEventListener(HISTORY_EVENT, refresh);
    return () => window.removeEventListener(HISTORY_EVENT, refresh);
  }, [userId]);

  const shown = useMemo(() => {
    const types = FILTERS.find(([key]) => key === filter)?.[2];
    return types ? list.filter((e) => types.includes(e.type)) : list;
  }, [list, filter]);
  const groups = useMemo(() => {
    const out = [];
    for (const e of shown) {
      const label = dayLabel(e.at);
      if (out.at(-1)?.label === label) out.at(-1).entries.push(e); else out.push({ label, entries: [e] });
    }
    return out;
  }, [shown]);

  const addBack = async (e) => {
    const res = await addToCart({ ...e.product }, e.qty || 1);
    setNotes((n) => ({ ...n, [e.id]: res }));
  };

  if (!user) {
    return <Storefront><main className="catalog-page history-page">
      <div className="empty-state"><h3>Sign in to see your history</h3><p>Your history shows what you added to your cart, saved, viewed and ordered.</p><Link className="gradient-btn" to="/login" state={{ from: '/history' }}>Sign in</Link></div>
    </main></Storefront>;
  }

  return <Storefront><main className="catalog-page history-page">
    <div className="history-head">
      <h1>History</h1>
      {list.length > 0 && (confirmClear
        ? <span className="history-confirm">Clear all history? <button type="button" className="text-btn" onClick={() => { clearActivity(userId); setConfirmClear(false); }}>Yes, clear</button> <button type="button" className="text-btn" onClick={() => setConfirmClear(false)}>Cancel</button></span>
        : <button type="button" className="text-btn" onClick={() => setConfirmClear(true)}>Clear history</button>)}
    </div>
    <p className="history-sub">What you did in Ikiguzi on this device, newest first. Removed something by mistake? Add it back from here.</p>
    <div className="history-filters" role="tablist" aria-label="Filter history">
      {FILTERS.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={filter === key} className={'history-chip' + (filter === key ? ' is-on' : '')} onClick={() => setFilter(key)}>{label}</button>)}
    </div>

    {!shown.length && <div className="empty-state"><h3>{list.length ? 'Nothing here yet' : 'No history yet'}</h3><p>{list.length ? 'Nothing matches this filter.' : 'Things you add to your cart, save, view or order will appear here.'}</p></div>}

    {groups.map((g) => <section key={g.label} className="history-day">
      <h2>{g.label}</h2>
      <ul>
        {g.entries.map((e) => {
          const p = e.product;
          const link = p ? `/product/${p.productId || p.id}` : e.orderId ? `/orders/${e.orderId}` : null;
          const note = notes[e.id];
          return <li key={e.id} className={'history-row ' + e.type}>
            {p ? <Link to={link} className="history-img"><ProductImage src={p.image} alt="" /></Link> : <span className="history-img history-ico"><Icon name="receipt" size={22} /></span>}
            <div className="history-text">
              <span className="history-what">{LABEL[e.type]}{e.type === 'cart_qty' ? `: ${e.from} → ${e.qty}` : ''}{(e.type === 'cart_add' || e.type === 'cart_remove') && e.qty > 1 ? ` · ${e.qty} items` : ''}</span>
              {p
                ? <Link to={link} className="history-name">{p.name}{p.variantLabel ? ` (${p.variantLabel})` : ''}</Link>
                : <Link to={link} className="history-name">Order of {e.items?.length || 0} item{e.items?.length === 1 ? '' : 's'}{e.items?.length ? `: ${e.items.slice(0, 2).map((x) => x.name).join(', ')}${e.items.length > 2 ? '…' : ''}` : ''}</Link>}
              {p?.price > 0 && <span className="history-price">{money(p.price)}</span>}
              {note && <span className={'history-note ' + (note.ok ? 'ok' : 'bad')} role="status">{note.ok ? 'Added back to your cart' : note.message}</span>}
            </div>
            <div className="history-side">
              <time dateTime={new Date(e.at).toISOString()}>{timeLabel(e.at)}</time>
              {e.type === 'cart_remove' && <button type="button" className="outline-btn compact-btn" onClick={() => addBack(e)} disabled={note?.ok}>{note?.ok ? 'Added' : 'Add back'}</button>}
            </div>
          </li>;
        })}
      </ul>
    </section>)}
  </main></Storefront>;
}
