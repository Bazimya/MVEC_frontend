import { useMemo, useState } from 'react';
import { catalogApi } from '../../API/catalog';
import { productsApi } from '../../API/products';
import { PageHead, Loading, EmptyState, StatusPill, useNotice, dateDMY } from './shared';
import { useLoader } from '../../lib/useLoader';
import RequestCategoryModal from '../../components/catalog/RequestCategoryModal';
import ProductImage from '../../components/ProductImage';

const idOf = c => String(c?.id || c?._id || c || '');

// Flat category list -> [{...parent, children: [...]}], keeping API order.
export function buildCategoryTree(categories) {
  const byId = {};
  categories.forEach(c => { byId[idOf(c)] = { ...c, id: idOf(c), children: [] }; });
  const roots = [];
  categories.forEach(c => {
    const parent = c.parentId && byId[idOf(c.parentId)];
    if (parent) parent.children.push(byId[idOf(c)]);
    else roots.push(byId[idOf(c)]);
  });
  return roots;
}

const REQUEST_LABEL = { PENDING: 'Waiting', UNDER_REVIEW: 'Under review', APPROVED: 'Approved', REJECTED: 'Rejected', MERGED: 'Use another category' };

/**
 * /vendor/categories: the seller's own collections (Summer Collection, Best
 * Sellers…, shown on their store) and the categories they asked Ikiguzi for.
 * Marketplace categories themselves belong to Ikiguzi.
 */
export default function CategoriesPage() {
  const { data, loading, error, reload } = useLoader(['vendor', 'collections'], () => Promise.all([
    catalogApi.myCollections(),
    catalogApi.myRequests(),
    productsApi.getVendorProducts(),
  ]).then(([c, r, p]) => ({ collections: c.collections || [], requests: r.requests || [], products: p.products || [] })));
  const [editing, setEditing] = useState(null);
  const [asking, setAsking] = useState(false);
  const notice = useNotice();

  const products = data?.products || [];
  const byId = useMemo(() => new Map(products.map(p => [idOf(p), p])), [products]);

  const remove = async c => {
    if (!window.confirm(`Delete the collection “${c.name}”? Its products stay in your catalog.`)) return;
    try { await catalogApi.removeCollection(c.id); notice.success('Collection deleted.'); reload(); }
    catch (err) { notice.fail(err); }
  };

  return <>
    <PageHead title="Collections" desc="Group your own products for your store, such as Best Sellers or Clearance. Marketplace categories are kept by Ikiguzi; ask for one if yours is missing."
      action={<div className="row-actions">
        <button type="button" className="outline-btn" onClick={() => setAsking(true)}>Ask for a category</button>
        <button type="button" className="gradient-btn" onClick={() => setEditing({})}>New collection</button>
      </div>} />
    {notice.banner}
    {loading && !data && <Loading />}
    {error && <div className="form-error">{error}</div>}
    {data && <>
      <div className="data-card">
        <div className="data-card-head"><div><h3>My collections</h3><span>Shown on your store page when visible.</span></div></div>
        {!data.collections.length ? <EmptyState title="No collections yet" text="Create one and choose the products that belong in it." /> :
          <div className="collection-list">{data.collections.map(c => <article key={c.id} className="collection-card">
            <div><b>{c.name}</b> <StatusPill value={c.visible ? 'ACTIVE' : 'HIDDEN'} /><small className="tiny seller-block">{c.products.length} product{c.products.length === 1 ? '' : 's'}{c.description ? ` · ${c.description}` : ''}</small></div>
            <div className="collection-thumbs">{c.products.slice(0, 5).map(id => byId.get(id) && <ProductImage key={id} src={byId.get(id).media?.mainImage} alt={byId.get(id).name} />)}</div>
            <span className="row-actions">
              <button type="button" className="table-action-btn" onClick={() => setEditing(c)}>Edit</button>
              <button type="button" className="table-action-btn danger" onClick={() => remove(c)}>Delete</button>
            </span>
          </article>)}</div>}
      </div>
      <div className="data-card">
        <div className="data-card-head"><div><h3>Category requests</h3><span>What you asked Ikiguzi to add, and the answer.</span></div></div>
        {!data.requests.length ? <EmptyState title="No requests" text="If no category fits your products, ask Ikiguzi to add one." /> :
          <table className="data-table"><thead><tr><th>Category</th><th>Under</th><th>Sent</th><th>Answer</th></tr></thead><tbody>
            {data.requests.map(r => <tr key={r.id}>
              <td data-label="Category"><b>{r.name}</b></td>
              <td data-label="Under">{r.parentName || 'Top level'}</td>
              <td data-label="Sent">{dateDMY(r.createdAt)}</td>
              <td data-label="Answer"><StatusPill value={REQUEST_LABEL[r.status] || r.status} />
                {r.categoryName && <small className="tiny seller-block">{r.status === 'MERGED' ? `Use “${r.categoryName}”` : `Now available as “${r.categoryName}”`}</small>}
                {r.reviewNote && <small className="tiny seller-block">{r.reviewNote}</small>}</td>
            </tr>)}
          </tbody></table>}
      </div>
    </>}
    {editing && <CollectionModal collection={editing} products={products} onClose={() => setEditing(null)} onSaved={msg => { setEditing(null); notice.success(msg); reload(); }} />}
    {asking && <RequestCategoryModal onClose={() => setAsking(false)} onSent={() => reload()} />}
  </>;
}

function CollectionModal({ collection, products, onClose, onSaved }) {
  const [form, setForm] = useState({ name: collection.name || '', description: collection.description || '', visible: collection.visible !== false, products: collection.products || [] });
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const shown = products.filter(p => !q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const toggle = id => setForm(f => ({ ...f, products: f.products.includes(id) ? f.products.filter(x => x !== id) : [...f.products, id] }));
  const submit = async e => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      if (collection.id) await catalogApi.updateCollection(collection.id, form);
      else await catalogApi.createCollection(form);
      onSaved(collection.id ? 'Collection saved.' : 'Collection created.');
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not save the collection.');
      setBusy(false);
    }
  };
  return <div className="modal-backdrop" onMouseDown={onClose}>
    <form className="modal seller-modal" onMouseDown={e => e.stopPropagation()} onSubmit={submit}>
      <button type="button" className="modal-close" onClick={onClose} aria-label="Close">×</button>
      <h2>{collection.id ? 'Edit collection' : 'New collection'}</h2>
      {error && <div className="form-error">{error}</div>}
      <div className="seller-form-grid">
        <label className="field"><span>Name *</span><input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required minLength={2} maxLength={80} placeholder="e.g. Best Sellers" /></label>
        <label className="field"><span>Description</span><input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} maxLength={500} /></label>
        <label className="seller-check"><input type="checkbox" checked={form.visible} onChange={e => setForm(f => ({ ...f, visible: e.target.checked }))} /> Show it on my store</label>
        <div className="field"><span>Products ({form.products.length} chosen)</span>
          <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search my products" />
          <div className="collection-picker">{shown.map(p => <label key={idOf(p)} className={form.products.includes(idOf(p)) ? 'on' : ''}>
            <input type="checkbox" checked={form.products.includes(idOf(p))} onChange={() => toggle(idOf(p))} />
            <ProductImage src={p.media?.mainImage} alt="" /><span>{p.name}</span>
          </label>)}</div>
        </div>
      </div>
      <div className="modal-actions">
        <button type="button" className="outline-btn" onClick={onClose}>Cancel</button>
        <button type="submit" className="gradient-btn" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
    </form>
  </div>;
}
