import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { storesApi } from '../API/stores';
import { extractErrorMessage } from '../API/client';

/**
 * Who delivers a store's orders. One switch per store:
 *  - ON: Ikiguzi's approved delivery workers see and claim the store's orders.
 *  - OFF: the seller delivers them (their own people or themselves) and confirms with the buyer's code.
 * The server enforces it: it prices new orders, decides who can see their delivery jobs, and takes
 * unclaimed jobs back when it is switched off. A job a delivery worker already claimed stays with them.
 */
export default function DeliveryOptions({ onChanged }) {
  const [stores, setStores] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState(null); // { ok, text }

  const load = () => storesApi.getMyStores()
    .then((res) => { setStores(res.stores || []); setError(''); })
    .catch((err) => setError(extractErrorMessage(err, 'We could not load your stores. Refresh the page to try again.')));
  useEffect(() => { load(); }, []);

  const change = async (store, next) => {
    if (!next && !window.confirm(`Switch Ikiguzi delivery workers off for ${store.storeName}?\n\nOrders nobody has claimed yet come back to you to deliver. Orders a delivery worker already claimed stay with them.`)) return;
    setBusy(store._id || store.id); setNotice(null);
    try {
      const res = await storesApi.setDelivery(store._id || store.id, next);
      setNotice({ ok: true, text: res.message });
      await load();
      onChanged?.();
    } catch (err) {
      setNotice({ ok: false, text: extractErrorMessage(err) });
    } finally {
      setBusy('');
    }
  };

  return (
    <section className="data-card delivery-options" aria-labelledby="delivery-options-title">
      <div className="data-card-head"><div><h3 id="delivery-options-title">Who delivers your orders</h3><span>Choose, for each store, between Ikiguzi's delivery workers and delivering yourself.</span></div></div>
      {error && <div className="form-error" role="alert">{error}</div>}
      {notice && <div className={notice.ok ? 'form-alert success' : 'form-error'} role="status">{notice.text}</div>}
      {!stores && !error && <p className="tiny">Loading your stores…</p>}
      {stores && !stores.length && <p className="tiny">You have no store yet. <Link to="/vendor/stores">Create one</Link> to choose how its orders are delivered.</p>}
      {(stores || []).map((store) => {
        const id = store._id || store.id;
        const hasPin = store.pickupLat != null;
        const on = store.riderDelivery !== false && store.riderDelivery !== 0 && hasPin;
        const saving = busy === id;
        return (
          <div className="dopt-row" key={id}>
            <div className="dopt-text">
              <b>{store.storeName}</b>
              <p className="tiny">{on
                ? 'Ikiguzi delivery workers deliver this store\u2019s orders. They see an order as soon as you accept it and collect it with a pickup code. Their pay is the delivery fee the buyer paid.'
                : 'You deliver this store\u2019s orders yourself, or with your own people. Mark them shipped and confirm delivery with the buyer\u2019s 6-digit code.'}</p>
              {!hasPin && <p className="tiny dopt-warn">Set this store\u2019s pickup location first so delivery workers know where to collect. <Link to="/vendor/stores">Open Stores</Link></p>}
            </div>
            <label className="dopt-switch">
              <input type="checkbox" role="switch" checked={on} disabled={saving || (!hasPin && !on)} aria-label={`Ikiguzi delivery workers for ${store.storeName}`} onChange={(e) => change(store, e.target.checked)} />
              <span>{saving ? 'Saving…' : on ? 'Ikiguzi delivery workers: On' : 'Ikiguzi delivery workers: Off'}</span>
            </label>
          </div>
        );
      })}
      <p className="tiny">Changing this affects new orders from then on. An order already placed keeps how it was priced, unless you hand it over yourself from the order page.</p>
    </section>
  );
}
