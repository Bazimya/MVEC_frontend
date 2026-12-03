import { useState } from 'react';
import { ordersApi } from '../API/orders';
import { extractErrorMessage } from '../API/client';
import { stageTime } from '../utils/tracker';

export const VEHICLES = [['BICYCLE', 'Bicycle'], ['MOTORCYCLE', 'Motorcycle'], ['CAR', 'Car']];

/** The smallest vehicle an order needs. Any bigger vehicle may carry it too. */
export function VehicleSelect({ value, onChange, disabled, id = 'min-vehicle' }) {
  return (
    <label className="field" htmlFor={id}>
      <span>Smallest vehicle this order needs</span>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
        {VEHICLES.map(([key, label]) => <option key={key} value={key}>{label}{key === 'BICYCLE' ? ' (any vehicle can carry it)' : key === 'MOTORCYCLE' ? ' (motorcycle or car)' : ' (car only)'}</option>)}
      </select>
    </label>
  );
}

/**
 * The seller's side of the hand-over: who is coming, what vehicle is needed, and the pickup code.
 * The delivery person shows a 6-digit code; typing it here is the collection: there is no
 * separate "handed over" button, and the delivery person can't confirm it for themselves.
 */
export default function SellerDeliveryPanel({ order, onChanged, onMessage }) {
  const deliveries = order.deliveries || [];
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!deliveries.length) return null;

  const run = async (fn) => {
    setBusy(true); setError('');
    try { const res = await fn(); onMessage?.(res.message || ''); await onChanged?.(); return res; }
    catch (err) { setError(extractErrorMessage(err)); return null; }
    finally { setBusy(false); }
  };
  const verify = async (e) => {
    e.preventDefault();
    const res = await run(() => ordersApi.verifyPickup(order._id || order.id, code.trim()));
    if (res) setCode('');
  };

  return (
    <section className="data-card seller-delivery">
      <div className="data-card-head"><div><h3>Delivery</h3><span>Ikiguzi delivery person</span></div></div>
      {error && <div className="form-error" role="alert">{error}</div>}
      {deliveries.map((d) => {
        const collected = ['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(d.status);
        const claimed = d.status === 'ASSIGNED';
        return (
          <div key={d.id} className={`sd-card ${d.ready && claimed ? 'ready' : ''}`}>
            <VehicleSelect
              id={`vehicle-${d.id}`}
              value={d.minVehicle || 'BICYCLE'}
              disabled={busy || collected}
              onChange={(vehicle) => run(() => ordersApi.setVehicle(order._id || order.id, vehicle).then((r) => ({ ...r, message: r.released ? 'The delivery person can’t carry that, so the order was offered to others.' : 'Vehicle requirement saved.' })))}
            />
            {collected && <p className="tiny">You can’t change the vehicle once the parcel has been collected.</p>}
            {!claimed && !collected && <p className="sd-line"><b>Waiting for a delivery person.</b> Eligible delivery people can already see and claim this order.</p>}
            {d.rider && (
              <p className="sd-line">
                <b>{d.rider.name || 'A delivery person'}</b> {collected ? 'collected it' : 'is coming to collect it'}
                {d.rider.vehicle ? ` · ${d.rider.vehicle}` : ''}{d.rider.plateNumber ? ` · ${d.rider.plateNumber}` : ''}{d.rider.phone ? ` · ${d.rider.phone}` : ''}
              </p>
            )}
            {claimed && !d.ready && <p className="tiny">When the order is prepared and packaged, mark it ready. The delivery person then gets a pickup code to show you.</p>}
            {claimed && d.ready && !d.pickupCodeLocked && (
              <form onSubmit={verify} className="sd-code">
                <label className="field"><span>Pickup code from the delivery person</span>
                  <input inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="6-digit code" required />
                </label>
                <button type="submit" className="gradient-btn" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Confirm pickup'}</button>
                <p className="tiny">Only enter the code once they are holding the parcel. Entering it confirms the collection.</p>
              </form>
            )}
            {claimed && d.pickupCodeLocked && <div className="form-error">Too many wrong codes. Ikiguzi support must confirm this collection.</div>}
            {collected && <p className="sd-line ok"><b>Collected</b>{d.pickupVerifiedAt ? ` · pickup code verified ${stageTime(d.pickupVerifiedAt)}` : ''}</p>}
          </div>
        );
      })}
    </section>
  );
}
