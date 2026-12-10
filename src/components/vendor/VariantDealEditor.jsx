import { useState } from 'react';
import { fieldForOption, optionName } from '../../utils/specs';

/**
 * The product form's sizes/colours and flash-deal sections.
 *
 * Variants: up to two option names (e.g. Size, Color) and one row per
 * combination, each with its own stock and an optional own price. With
 * variants, the product's stock is their sum.
 */
const toLocal = (d) => {
  if (!d) return '';
  const t = new Date(d);
  if (Number.isNaN(t.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}T${pad(t.getHours())}:${pad(t.getMinutes())}`;
};

/** Editor state from a saved product: { names: ["Size","Color"], rows: [{ id, values: {Size: "M"}, price, stock, sku }] }. */
export function variantStateFrom(product) {
  const list = Array.isArray(product?.variants) ? product.variants : [];
  const names = [];
  for (const v of list) for (const n of Object.keys(v.options || {})) if (!names.includes(n)) names.push(n);
  return {
    names: names.length ? names.slice(0, 2) : [],
    rows: list.map((v) => ({ id: v.id, values: { ...(v.options || {}) }, price: v.ownPrice ?? '', stock: v.stockQuantity ?? 0, sku: v.sku || '' })),
  };
}

/** What the API takes: [{ id?, options, price, stockQuantity, sku }]. */
export function variantPayload(state) {
  return state.rows.map((r) => ({
    id: r.id,
    options: Object.fromEntries(state.names.filter(Boolean).map((n) => [n, r.values[n] || ''])),
    price: r.price === '' ? null : Number(r.price),
    stockQuantity: Number(r.stock) || 0,
    sku: r.sku,
  }));
}

export function dealStateFrom(product) {
  return {
    dealPrice: product?.dealPrice ?? '',
    dealStartsAt: toLocal(product?.dealStartsAt),
    dealEndsAt: toLocal(product?.dealEndsAt),
    dealQuantity: product?.dealQuantity ?? '',
    had: Boolean(product?.dealPrice),
  };
}

/** Undefined when nothing changes; `{ dealPrice: null }` ends a deal. */
export function dealPayload(deal) {
  if (deal.dealPrice === '' || deal.dealPrice === null) return deal.had ? { dealPrice: null } : {};
  return {
    dealPrice: Number(deal.dealPrice),
    dealStartsAt: deal.dealStartsAt ? new Date(deal.dealStartsAt).toISOString() : new Date().toISOString(),
    dealEndsAt: deal.dealEndsAt ? new Date(deal.dealEndsAt).toISOString() : '',
    dealQuantity: deal.dealQuantity === '' ? null : Number(deal.dealQuantity),
  };
}

/** Every combination of the chosen values: { Size: ["M","L"], Color: ["Black"] } → [{Size:"M",Color:"Black"}, …]. */
export function combinations(choices) {
  return Object.entries(choices).filter(([, vals]) => vals.length).reduce(
    (acc, [name, vals]) => acc.flatMap((combo) => vals.map((v) => ({ ...combo, [name]: v }))),
    [{}],
  ).filter((c) => Object.keys(c).length);
}

const comboKey = (values, names) => names.map((n) => String(values[n] || '').toLowerCase()).join('|');

/**
 * Sizes, colours and other variations. With `fields` (the category's variation
 * attributes) the option names and values come from the template, and the
 * seller can tick values and generate every combination, then remove the ones
 * they don't sell. Without, option names are free text (categories with no
 * variation attributes).
 */
export function VariantEditor({ state, onChange, fields = [] }) {
  const { names, rows } = state;
  const set = (next) => onChange({ ...state, ...next });
  const setRow = (i, patch) => set({ rows: rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const total = rows.reduce((n, r) => n + (Number(r.stock) || 0), 0);
  const fieldOf = (name) => fields.find((f) => optionName(f) === name) || fieldForOption(fields, name);
  const choicesFor = (name) => fieldOf(name)?.options || [];
  const used = names.filter(Boolean);
  const [picked, setPicked] = useState({});
  const togglePick = (name, value) => setPicked((p) => {
    const list = p[name] || [];
    return { ...p, [name]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value] };
  });
  const generate = () => {
    const have = new Set(rows.map((r) => comboKey(r.values, used)));
    const fresh = combinations(Object.fromEntries(used.map((n) => [n, picked[n] || []])))
      .filter((c) => !have.has(comboKey(c, used)))
      .map((values) => ({ values, price: '', stock: 0, sku: '' }));
    set({ rows: [...rows, ...fresh] });
    setPicked({});
  };
  const canGenerate = used.length > 0 && used.every((n) => (picked[n] || []).length);

  return (
    <section className="editor-section">
      <h3>Variations</h3>
      <p className="tiny">Sell one product in several {fields.length ? fields.map((f) => optionName(f)).join(', ') : 'sizes or colours'}, each with its own stock, SKU and (if it differs) price. Buyers choose one before adding to cart. Leave empty if the product has no options.</p>
      <div className="two-col">
        {[0, 1].map((i) => (
          <label key={i} className="field"><span>{i === 0 ? 'First option' : 'Second option (optional)'}</span>
            {fields.length
              ? <select value={names[i] || ''} onChange={(e) => { const next = [...names]; next[i] = e.target.value; set({ names: next }); }}>
                <option value="">{i === 0 ? 'Choose…' : 'None'}</option>
                {fields.filter((f) => !names.includes(optionName(f)) || names[i] === optionName(f)).map((f) => <option key={f.slug} value={optionName(f)}>{optionName(f)}</option>)}
              </select>
              : <input value={names[i] || ''} placeholder={i === 0 ? 'Size' : 'Color'} maxLength={40}
                onChange={(e) => { const next = [...names]; next[i] = e.target.value; set({ names: next }); }} />}
          </label>
        ))}
      </div>
      {used.some((n) => choicesFor(n).length) && <div className="variant-generate">
        {used.map((n) => choicesFor(n).length ? <div key={n} className="spec-chips" role="group" aria-label={`${n} values`}>
          <b>{n}</b>
          {choicesFor(n).map((v) => <label key={v} className={(picked[n] || []).includes(v) ? 'on' : ''}><input type="checkbox" checked={(picked[n] || []).includes(v)} onChange={() => togglePick(n, v)} />{v}</label>)}
        </div> : null)}
        <button type="button" className="outline-btn compact-btn" disabled={!canGenerate} onClick={generate}>Add these combinations</button>
      </div>}
      {rows.length > 0 && (
        <div className="variant-table">
          <div className="variant-row head">{used.map((n) => <span key={n}>{n}</span>)}<span>Own price</span><span>Stock</span><span>SKU</span><span /></div>
          {rows.map((r, i) => (
            <div key={r.id || i} className="variant-row">
              {used.map((n) => choicesFor(n).length
                ? <select key={n} aria-label={n} value={r.values[n] || ''} onChange={(e) => setRow(i, { values: { ...r.values, [n]: e.target.value } })}>
                  <option value="">—</option>
                  {[...new Set([...choicesFor(n), ...(r.values[n] ? [r.values[n]] : [])])].map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
                : <input key={n} aria-label={n} value={r.values[n] || ''} maxLength={60} placeholder={n === 'Size' ? 'M' : n === 'Color' ? 'Red' : ''} onChange={(e) => setRow(i, { values: { ...r.values, [n]: e.target.value } })} />)}
              <input aria-label="Own price" type="number" min="1" value={r.price} placeholder="Same" onChange={(e) => setRow(i, { price: e.target.value })} />
              <input aria-label="Stock" type="number" min="0" value={r.stock} onChange={(e) => setRow(i, { stock: e.target.value })} />
              <input aria-label="SKU" value={r.sku || ''} maxLength={80} placeholder="Optional" onChange={(e) => setRow(i, { sku: e.target.value })} />
              <button type="button" className="icon-btn" aria-label="Remove option" onClick={() => set({ rows: rows.filter((_, j) => j !== i) })}>×</button>
            </div>
          ))}
        </div>
      )}
      <div className="row-actions">
        <button type="button" className="outline-btn compact-btn" onClick={() => set({ rows: [...rows, { values: {}, price: '', stock: 0, sku: '' }] })}>+ Add one by hand</button>
        {rows.length > 0 && <span className="tiny">Total stock: {total}</span>}
      </div>
    </section>
  );
}

export function DealEditor({ deal, onChange, price }) {
  const set = (k) => (e) => onChange({ ...deal, [k]: e.target.value });
  const off = deal.dealPrice !== '' && Number(price) > 0 ? Math.round((1 - Number(deal.dealPrice) / Number(price)) * 100) : null;
  return (
    <section className="editor-section">
      <h3>Flash deal</h3>
      <p className="tiny">A lower price for a short time (up to 14 days), optionally for a limited number of units. It shows on the Deals page with a countdown. When it ends or the units run out, the regular price is back.</p>
      <div className="two-col">
        <label className="field"><span>Deal price (RWF){off != null && off > 0 ? ` · ${off}% off` : ''}</span><input type="number" min="1" value={deal.dealPrice} onChange={set('dealPrice')} placeholder="No deal" /></label>
        <label className="field"><span>Units at this price</span><input type="number" min="1" value={deal.dealQuantity} onChange={set('dealQuantity')} placeholder="No limit" /></label>
        <label className="field"><span>Starts</span><input type="datetime-local" value={deal.dealStartsAt} onChange={set('dealStartsAt')} /></label>
        <label className="field"><span>Ends</span><input type="datetime-local" value={deal.dealEndsAt} onChange={set('dealEndsAt')} /></label>
      </div>
      {deal.had && <button type="button" className="outline-btn compact-btn" onClick={() => onChange({ ...deal, dealPrice: '', dealStartsAt: '', dealEndsAt: '', dealQuantity: '' })}>End the deal</button>}
    </section>
  );
}
