import { useState } from 'react';
import Icon from '../Icon';
import Notice from './Notice';
import PinPicker from '../PinPicker';
import { useAuth } from '../../context/AuthContext';
import { addressesApi } from '../../API/addresses';
import { extractErrorMessage } from '../../API/client';
import { isRwandanPhone } from '../../utils/delivery';
import { PROVINCES, RWANDA_LOCATIONS } from '../../data/rwandaLocations';

const ADDRESS_TYPES = [['HOME', 'Home'], ['OFFICE', 'Office'], ['PARENTS', 'Family'], ['OTHER', 'Other']];
const ADDRESS_ICON = { HOME: 'home', OFFICE: 'shop', PARENTS: 'users', OTHER: 'pin' };
const EMPTY_ADDRESS = { type: 'HOME', provinceState: 'Kigali City', cityDistrict: '', sector: '', street: '', building: '', phone: '', deliveryInstructions: '', isDefaultShipping: false };
const MAX_ADDRESSES = 10; // the server's limit

// Older addresses may hold a province name we no longer list; find it from the district.
const normalizeAddress = (a) => {
  if (PROVINCES.includes(a.provinceState)) return a;
  const province = PROVINCES.find((p) => RWANDA_LOCATIONS[p].some((d) => d.toLowerCase() === String(a.cityDistrict || '').toLowerCase()));
  const district = province && RWANDA_LOCATIONS[province].find((d) => d.toLowerCase() === String(a.cityDistrict).toLowerCase());
  return { ...a, provinceState: province || 'Kigali City', cityDistrict: district || '' };
};

function AddressForm({ initial, onSave, onCancel, busy }) {
  const [form, setForm] = useState(() => normalizeAddress(initial));
  const [error, setError] = useState('');
  // Changing the province clears a district that is not in it.
  const set = (key) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((f) => (key === 'provinceState' && !(RWANDA_LOCATIONS[value] || []).includes(f.cityDistrict)
      ? { ...f, provinceState: value, cityDistrict: '' }
      : { ...f, [key]: value }));
  };
  const districts = RWANDA_LOCATIONS[form.provinceState] || [];
  const submit = (e) => {
    e.preventDefault();
    if (!districts.includes(form.cityDistrict)) { setError('Choose your district.'); return; }
    if (form.street.trim().length < 3) { setError('Enter the street, house number or a nearby landmark.'); return; }
    if (!isRwandanPhone(form.phone)) { setError('Enter a Rwandan mobile number for delivery, for example 0788 123 456.'); return; }
    setError('');
    onSave({ ...form, country: 'Rwanda', cityDistrict: form.cityDistrict.trim(), street: form.street.trim() });
  };
  return (
    <form className="acct-form" onSubmit={submit}>
      {error && <div className="form-alert error" role="alert">{error}</div>}
      <div className="two-col">
        <label className="field"><span>Label</span><select name="type" value={form.type} onChange={set('type')}>{ADDRESS_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="field"><span>Province / City</span><select name="provinceState" value={form.provinceState} onChange={set('provinceState')}>{PROVINCES.map((p) => <option key={p}>{p}</option>)}</select></label>
      </div>
      <div className="two-col">
        <label className="field"><span>District</span>
          <select name="cityDistrict" value={form.cityDistrict} onChange={set('cityDistrict')} required>
            <option value="">Choose a district</option>
            {districts.map((d) => <option key={d}>{d}</option>)}
          </select>
        </label>
        <label className="field"><span>Sector (optional)</span><input name="sector" value={form.sector || ''} onChange={set('sector')} placeholder="e.g. Remera" /></label>
      </div>
      <div className="two-col">
        <label className="field"><span>Street / landmark</span><input name="street" value={form.street} onChange={set('street')} placeholder="e.g. KG 11 Ave" autoComplete="street-address" /></label>
        <label className="field"><span>House / building (optional)</span><input value={form.building || ''} onChange={set('building')} /></label>
      </div>
      <div className="two-col">
        <label className="field"><span>Phone for delivery</span><input name="phone" type="tel" value={form.phone} onChange={set('phone')} placeholder="07xx xxx xxx" autoComplete="tel" /></label>
        <label className="field"><span>Delivery instructions (optional)</span><input value={form.deliveryInstructions || ''} onChange={set('deliveryInstructions')} maxLength={200} /></label>
      </div>
      <PinPicker
        label="Pin your door"
        help="Riders deliver to this pin. At home now? Use your location, or tap the spot on the map."
        allowGps
        searchText={form.street ? [form.street, form.sector, form.cityDistrict].filter(Boolean).join(', ') : ''}
        value={form.lat != null && form.lat !== '' ? { lat: Number(form.lat), lng: Number(form.lng) } : null}
        onChange={(pin) => setForm((f) => ({ ...f, lat: pin ? pin.lat : null, lng: pin ? pin.lng : null }))}
      />
      <label className="filter-check"><input type="checkbox" checked={Boolean(form.isDefaultShipping)} onChange={set('isDefaultShipping')} /> Use as my default delivery address</label>
      <div className="acct-actions">
        <button type="submit" className="gradient-btn" disabled={busy}>{busy ? 'Saving…' : 'Save address'}</button>
        <button type="button" className="outline-btn" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

/** Saved delivery addresses. `query` is the page's loader for them; mutations write back into it. */
export default function AddressBook({ query }) {
  const { user } = useAuth();
  const addresses = query.data || [];
  const [editing, setEditing] = useState(null); // null | 'new' | address id
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  const run = async (action, successText) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await action();
      query.setData(res.addresses || []);
      setEditing(null);
      if (successText) setNotice({ ok: true, text: successText });
    } catch (err) {
      setNotice({ ok: false, text: extractErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const remove = (a) => {
    if (!window.confirm('Remove this address?')) return;
    run(() => addressesApi.remove(a._id), 'Address removed.');
  };

  const ready = !query.loading && !query.error;
  const add = () => { setNotice(null); setEditing('new'); };

  return (
    <section className="acct-card" id="addresses" aria-labelledby="addresses-title">
      <header className="acct-card-head">
        <h2 id="addresses-title">Delivery addresses</h2>
        {ready && editing === null && addresses.length > 0 && addresses.length < MAX_ADDRESSES && <button type="button" className="outline-btn compact-btn" onClick={add}><Icon name="plus" size={15} /> Add address</button>}
      </header>
      <Notice notice={notice} />
      {query.loading && <div aria-busy="true" aria-label="Loading addresses"><span className="acct-skel" /><span className="acct-skel" /></div>}
      {query.error && <div className="form-alert error" role="alert">{query.error} <button type="button" className="text-btn" onClick={query.reload}>Try again</button></div>}
      {ready && !addresses.length && editing === null && (
        <div className="acct-empty">
          <span className="acct-row-icon"><Icon name="pin" /></span>
          <b>No saved addresses yet</b>
          <p>Add one to check out faster and help riders find your door.</p>
          <button type="button" className="gradient-btn compact-btn" onClick={add}><Icon name="plus" size={15} /> Add address</button>
        </div>
      )}
      {editing === 'new' && (
        <AddressForm initial={{ ...EMPTY_ADDRESS, phone: user.telephone || '', isDefaultShipping: addresses.length === 0 }} busy={busy}
          onCancel={() => setEditing(null)} onSave={(data) => run(() => addressesApi.add(data), 'Address saved.')} />
      )}
      {addresses.map((a) => {
        if (editing === a._id) {
          return <AddressForm key={a._id} initial={{ ...EMPTY_ADDRESS, ...a }} busy={busy} onCancel={() => setEditing(null)}
            onSave={(data) => run(() => addressesApi.update(a._id, data), 'Address updated.')} />;
        }
        const name = ADDRESS_TYPES.find(([v]) => v === a.type)?.[1] || 'Address';
        return (
          <div className="acct-row acct-address" key={a._id}>
            <span className="acct-row-icon"><Icon name={ADDRESS_ICON[a.type] || 'pin'} /></span>
            <div className="acct-row-body">
              <b>{name}{a.isDefaultShipping && <em className="acct-chip good">Default</em>}</b>
              <small>{[a.street, a.building, a.apartment && `Apt ${a.apartment}`].filter(Boolean).join(', ')}</small>
              <small>{[a.sector, a.cityDistrict, a.provinceState].filter(Boolean).join(', ')}</small>
              <small>{a.phone}</small>
              {a.deliveryInstructions && <small className="acct-note">{a.deliveryInstructions}</small>}
            </div>
            <div className="acct-row-actions">
              <button type="button" onClick={() => { setNotice(null); setEditing(a._id); }} disabled={busy} aria-label={`Edit ${name} address`}><Icon name="edit" size={15} /> Edit</button>
              {!a.isDefaultShipping && <button type="button" disabled={busy} onClick={() => run(() => addressesApi.update(a._id, { isDefaultShipping: true }), 'Default address updated.')}><Icon name="check" size={15} /> Make default</button>}
              <button type="button" className="danger" disabled={busy} onClick={() => remove(a)} aria-label={`Remove ${name} address`}><Icon name="trash" size={15} /> Remove</button>
            </div>
          </div>
        );
      })}
    </section>
  );
}
