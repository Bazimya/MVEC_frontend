import { useState } from 'react';
import { ridersAdminApi } from '../API/rider';
import { extractErrorMessage } from '../API/client';
import useAdminHas from '../lib/useAdminHas';

const ACTIONS = {
  RELEASE_ASSIGNMENT: ['Take the order back from the delivery person', 'Before collection only. It returns to the pool for other delivery people.'],
  CONFIRM_PICKUP: ['Confirm the pickup', 'The delivery person has the package but the seller could not enter the pickup code.'],
  CONFIRM_DELIVERY: ['Confirm the delivery', 'The buyer has the package but the code could not be entered. This also settles the money.'],
  HANDOVER: ['Hand the collected package to another delivery person', 'After collection only. You need the new delivery person’s account id.'],
  RETRY_SETTLEMENT: ['Retry the payment settlement', 'The delivery is confirmed but the money did not move.'],
};
const when = (d) => (d ? new Date(d).toLocaleString('en-GB') : '');

/**
 * What an admin gets on an order: the whole recorded history, who did each thing, and,
 * separate from everyday work, an exceptional intervention that needs a written reason and
 * leaves a permanent record. There are no Prepared / Packaged / Picked up / Delivered buttons.
 */
export default function AdminOrderOversight({ order, onChanged }) {
  const canStepIn = useAdminHas()('orders.intervene');
  const history = order.history || [];
  const parcels = order.deliveries || [];
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ action: 'CONFIRM_PICKUP', reason: '', toRider: '', deliveryId: '' });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (!window.confirm(`${ACTIONS[form.action][0]}?\n\nThis is recorded permanently with your name and your reason.`)) return;
    setBusy(true); setNote(null);
    try {
      const body = { action: form.action, reason: form.reason.trim() };
      if (form.action === 'HANDOVER') body.toRider = form.toRider.trim();
      if (parcels.length > 1 && form.deliveryId) body.deliveryId = form.deliveryId;
      const res = await ridersAdminApi.intervene(order._id || order.id, body);
      setNote({ ok: true, text: res.message });
      setForm((f) => ({ ...f, reason: '' }));
      await onChanged?.();
    } catch (err) { setNote({ ok: false, text: extractErrorMessage(err) }); }
    finally { setBusy(false); }
  };

  return (
    <>
      <section className="data-card">
        <div className="data-card-head"><div><h3>Activity history</h3><span>Every step, who took it and when. Entries are never edited or removed.</span></div></div>
        {!history.length && <p className="tiny">Nothing recorded yet. Older orders show only the stages their data can prove.</p>}
        {history.length > 0 && (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>When</th><th>Event</th><th>Status</th><th>By</th><th>Reason / reference</th></tr></thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td>{when(h.at)}</td>
                    <td><b>{h.label}</b></td>
                    <td>{h.from || h.to ? `${h.from || '—'} → ${h.to || '—'}` : ''}</td>
                    <td>{h.actorName || (h.actorRole === 'system' ? 'System' : '—')}{h.actorRole ? <small> · {h.actorRole}</small> : null}</td>
                    <td>{h.reason || ''}{h.reference ? <small> {h.reference}</small> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {parcels.some((p) => p.settlementStatus) && <p className="tiny">Settlement: {parcels.map((p) => p.settlementStatus).filter(Boolean).join(', ')}</p>}
      </section>

      <section className="data-card">
        <div className="data-card-head"><div><h3>Exceptional intervention</h3><span>Only for problems the people on the order can’t fix themselves. It needs a reason and is recorded under your name.</span></div>
          {canStepIn && <button type="button" className="outline-btn" onClick={() => setOpen((v) => !v)} aria-expanded={open}>{open ? 'Close' : 'Step in…'}</button>}</div>
        {note && <div className={note.ok ? 'form-alert success' : 'form-error'} role="status">{note.text}</div>}
        {open && (
          <form onSubmit={submit}>
            <label className="field"><span>What do you need to do?</span>
              <select value={form.action} onChange={set('action')}>{Object.entries(ACTIONS).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}</select>
            </label>
            <p className="tiny">{ACTIONS[form.action][1]}</p>
            {parcels.length > 1 && <label className="field"><span>Which parcel?</span>
              <select value={form.deliveryId} onChange={set('deliveryId')} required><option value="">Choose</option>{parcels.map((p) => <option key={p.id} value={p.id}>{p.rider?.name || 'Unclaimed'} · {p.stage}</option>)}</select>
            </label>}
            {form.action === 'HANDOVER' && <label className="field"><span>New delivery person’s account id</span><input value={form.toRider} onChange={set('toRider')} required /></label>}
            <label className="field"><span>Reason (at least 10 characters)</span>
              <textarea rows={3} value={form.reason} onChange={set('reason')} minLength={10} maxLength={400} required placeholder="What happened, and how you know" />
            </label>
            <button type="submit" className="danger-btn" disabled={busy || form.reason.trim().length < 10}>{busy ? 'Recording…' : 'Record and apply'}</button>
          </form>
        )}
      </section>
    </>
  );
}
