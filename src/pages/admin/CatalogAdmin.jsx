// Super admin: Marketplace → Categories & Attributes.
//   Categories  the tree (every level, switched-off ones too): add, edit, move,
//               reorder, switch off, merge, with product and seller counts
//   Attributes  the reusable field library (input type, options, units, flags)
//   Templates   a category's own fields on top of what it inherits, with a
//               preview of the seller's form and the version history
//   Requests    categories sellers asked for: review, approve, reject, merge
//   Health      products without a live category, specs to check, legacy and
//               look-alike categories
// Everything comes from and goes to the server; nothing is hard-coded here.
import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import DashboardLayout from '../../components/DashboardLayout';
import { catalogApi } from '../../API/catalog';
import { PageHead, Loading, EmptyState, Metric, StatusPill, FormModal, useNotice, dateDMY, titleCase } from '../seller/shared';
import { useLoader } from '../../lib/useLoader';
import CategoryPicker, { loadCategoryTree } from '../../components/catalog/CategoryPicker';
import SpecForm from '../../components/catalog/SpecForm';

const TABS = [['categories', 'Categories'], ['attributes', 'Attributes'], ['templates', 'Specification templates'], ['requests', 'Category requests'], ['health', 'Data health']];
const INPUT_TYPES = [['TEXT', 'Short text'], ['TEXTAREA', 'Long text'], ['NUMBER', 'Number'], ['SELECT', 'Dropdown (one)'], ['MULTI_SELECT', 'Dropdown (several)'], ['BOOLEAN', 'Yes / no'], ['DATE', 'Date'], ['COLOR', 'Colour'], ['MEASUREMENT', 'Measurement with unit'], ['DIMENSIONS', 'Dimensions (L × W × H)'], ['RANGE', 'Range (from–to)']];
const FLAGS = [['filterable', 'Buyer filter'], ['searchable', 'Search'], ['comparable', 'Comparison'], ['variation', 'Variations']];
const lines = (v) => String(v || '').split(/\n|,/).map((x) => x.trim()).filter(Boolean);

export default function CatalogAdmin() {
  const { tab = 'categories' } = useParams();
  const navigate = useNavigate();
  const [templateFor, setTemplateFor] = useState('');
  const notice = useNotice();
  const go = (t) => navigate(`/admin/catalog/${t}`);
  const openTemplate = (id) => { setTemplateFor(id); go('templates'); };
  return <DashboardLayout admin>
    <PageHead eyebrow="MARKETPLACE MANAGEMENT" title="Categories & attributes" desc="The category tree, the specification fields of each kind of product, and the categories sellers ask for. Sellers and buyers see changes at once." />
    {notice.banner}
    <div className="seller-view-tabs" role="tablist" aria-label="Catalog sections">
      {TABS.map(([k, label]) => <button type="button" role="tab" key={k} aria-selected={tab === k} className={tab === k ? 'active' : ''} onClick={() => go(k)}>{label}</button>)}
    </div>
    {tab === 'categories' && <CategoriesTab notice={notice} onTemplate={openTemplate} />}
    {tab === 'attributes' && <AttributesTab notice={notice} />}
    {tab === 'templates' && <TemplatesTab notice={notice} categoryId={templateFor} setCategoryId={setTemplateFor} />}
    {tab === 'requests' && <RequestsTab notice={notice} />}
    {tab === 'health' && <HealthTab notice={notice} onTemplate={openTemplate} />}
  </DashboardLayout>;
}

/* ─── Categories ─────────────────────────────────────────────────────────── */

function flat(tree, depth = 0, out = []) {
  for (const n of tree) { out.push({ ...n, depth }); flat(n.children || [], depth + 1, out); }
  return out;
}

function CategoriesTab({ notice, onTemplate }) {
  const { data, loading, error, reload } = useLoader(['admin', 'catalog', 'tree'], () => catalogApi.adminTree().then((r) => r.categories || []));
  const [open, setOpen] = useState(() => new Set());
  const [q, setQ] = useState('');
  const [showOff, setShowOff] = useState(false);
  const [editing, setEditing] = useState(null);
  const [merging, setMerging] = useState(null);
  const refresh = () => { loadCategoryTree(true); reload(); };
  const all = useMemo(() => flat(data || []), [data]);
  const parentOptions = (except) => {
    // A category can't go under itself or anything below it.
    const banned = new Set();
    if (except) { const mark = (n) => { banned.add(n.id); (n.children || []).forEach(mark); }; const self = all.find((c) => c.id === except); if (self) mark(self); }
    return all.filter((c) => !banned.has(c.id)).map((c) => [c.id, `${'— '.repeat(c.depth)}${c.name}`]);
  };
  const act = async (fn, ok) => { try { const r = await fn(); notice.success(ok || r?.message || 'Saved.'); refresh(); } catch (err) { notice.fail(err); } };
  const move = (node, siblings, dir) => {
    const i = siblings.findIndex((s) => s.id === node.id);
    const j = i + dir;
    if (j < 0 || j >= siblings.length) return;
    const order = [...siblings];
    [order[i], order[j]] = [order[j], order[i]];
    act(() => catalogApi.reorder(order.map((s, k) => ({ id: s.id, sortOrder: k }))), 'Order saved.');
  };
  const save = async (form) => {
    const body = { name: form.name, parentId: form.parentId || null, description: form.description, imageUrl: form.imageUrl, metaTitle: form.metaTitle, metaDescription: form.metaDescription, active: form.active !== 'off' };
    if (editing.id) await catalogApi.updateCategory(editing.id, body); else await catalogApi.createCategory(body);
    setEditing(null);
    notice.success(editing.id ? 'Category saved.' : 'Category created.');
    refresh();
  };

  const needle = q.trim().toLowerCase();
  const visible = (n) => showOff || n.active;
  const render = (nodes, depth = 0) => nodes.filter(visible).map((n, idx, siblings) => {
    const kids = (n.children || []).filter(visible);
    const expanded = needle || open.has(n.id);
    const hit = !needle || n.name.toLowerCase().includes(needle);
    const below = kids.length ? render(kids, depth + 1) : [];
    if (needle && !hit && !below.length) return null;
    return <div key={n.id} className="cat-node">
      <div className={`cat-row${n.active ? '' : ' off'}`} style={{ paddingLeft: depth * 18 }}>
        {kids.length ? <button type="button" className="icon-btn" aria-expanded={!!expanded} aria-label={expanded ? 'Collapse' : 'Expand'} onClick={() => setOpen((s) => { const x = new Set(s); x.has(n.id) ? x.delete(n.id) : x.add(n.id); return x; })}>{expanded ? '▾' : '▸'}</button> : <span className="cat-spacer" />}
        <div className="cat-main"><b>{n.name}</b>{!n.active && <StatusPill value={n.mergedIntoId ? 'Merged' : 'Off'} />}{!n.isSystem && <small className="status">custom</small>}
          <small className="tiny seller-block">{n.totalProducts} product{n.totalProducts === 1 ? '' : 's'}{n.productCount !== n.totalProducts ? ` (${n.productCount} here)` : ''} · {n.sellerCount} seller{n.sellerCount === 1 ? '' : 's'} · {n.ownFieldCount} own field{n.ownFieldCount === 1 ? '' : 's'}</small></div>
        <span className="row-actions">
          <button type="button" className="table-action-btn" aria-label="Move up" disabled={idx === 0} onClick={() => move(n, siblings, -1)}>↑</button>
          <button type="button" className="table-action-btn" aria-label="Move down" disabled={idx === siblings.length - 1} onClick={() => move(n, siblings, 1)}>↓</button>
          <button type="button" className="table-action-btn" onClick={() => setEditing({ parentId: n.id })}>+ Sub</button>
          <button type="button" className="table-action-btn" onClick={() => setEditing(n)}>Edit</button>
          <button type="button" className="table-action-btn" onClick={() => onTemplate(n.id)}>Fields</button>
          <button type="button" className="table-action-btn" onClick={() => act(() => catalogApi.updateCategory(n.id, { active: !n.active }), n.active ? `${n.name} switched off. Its products stay.` : `${n.name} switched on.`)}>{n.active ? 'Switch off' : 'Switch on'}</button>
          <button type="button" className="table-action-btn" onClick={() => setMerging(n)}>Merge</button>
        </span>
      </div>
      {expanded && below}
    </div>;
  }).filter(Boolean);

  return <>
    {loading && !data && <Loading />}
    {error && <div className="form-error">{error}</div>}
    {data && <div className="data-card">
      <div className="data-card-head"><div><h3>Category tree</h3><span>{all.length} categories · switching one off hides it from sellers and buyers but keeps its products and order history.</span></div>
        <button type="button" className="gradient-btn" onClick={() => setEditing({})}>Add main category</button></div>
      <div className="table-tools"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search categories" aria-label="Search categories" />
        <label className="seller-check"><input type="checkbox" checked={showOff} onChange={(e) => setShowOff(e.target.checked)} /> Show switched-off</label></div>
      <div className="cat-tree">{render(data)}</div>
    </div>}
    {editing && <FormModal title={editing.id ? `Edit ${editing.name}` : 'New category'} subtitle={editing.id ? 'Moving it changes the fields it inherits; its products stay in it.' : 'It is open to every seller at once.'}
      fields={[
        { name: 'name', label: 'Name', required: true },
        { name: 'parentId', label: 'Parent', type: 'select', placeholder: 'None (main category)', options: parentOptions(editing.id) },
        { name: 'description', label: 'Description', type: 'textarea' },
        { name: 'imageUrl', label: 'Image URL', placeholder: '/uploads/…' },
        { name: 'metaTitle', label: 'Search engine title', half: true },
        { name: 'metaDescription', label: 'Search engine description', half: true },
        ...(editing.id ? [{ name: 'active', label: 'Status', type: 'select', options: [['on', 'On'], ['off', 'Switched off']] }] : []),
      ]}
      initial={{ name: editing.name || '', parentId: editing.parentId || '', description: editing.description || '', imageUrl: editing.imageUrl || '', metaTitle: editing.metaTitle || '', metaDescription: editing.metaDescription || '', active: editing.active === false ? 'off' : 'on' }}
      onClose={() => setEditing(null)} onSubmit={save} />}
    {merging && <FormModal title={`Merge ${merging.name}`} subtitle={`Its ${merging.totalProducts} product(s), subcategories and commission rules move to the category you choose. ${merging.name} is kept, switched off, pointing at it.`}
      fields={[{ name: 'targetId', label: 'Merge into', type: 'select', required: true, placeholder: 'Choose a category', options: parentOptions(merging.id) }]}
      initial={{ targetId: '' }} submitLabel="Merge" onClose={() => setMerging(null)}
      onSubmit={async (f) => { const r = await catalogApi.merge(merging.id, f.targetId); setMerging(null); notice.success(`Merged: ${r.productsMoved} product(s) and ${r.subcategoriesMoved} subcategor${r.subcategoriesMoved === 1 ? 'y' : 'ies'} moved.`); refresh(); }} />}
  </>;
}

/* ─── Attributes ─────────────────────────────────────────────────────────── */

function AttributesTab({ notice }) {
  const { data, loading, error, reload } = useLoader(['admin', 'catalog', 'attributes'], () => catalogApi.attributes().then((r) => r.attributes || []));
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null);
  const [usage, setUsage] = useState(null);
  const rows = (data || []).filter((a) => !q.trim() || `${a.name} ${a.slug}`.toLowerCase().includes(q.trim().toLowerCase()));
  const save = async (f) => {
    const body = { name: f.name, inputType: f.inputType, description: f.description, options: lines(f.options), units: lines(f.units), active: f.status !== 'off', ...Object.fromEntries(FLAGS.map(([k]) => [k, (f.flags || []).includes(k)])) };
    if (editing.id) await catalogApi.updateAttribute(editing.id, body); else await catalogApi.createAttribute(body);
    setEditing(null);
    notice.success('Attribute saved. Every form using it is updated.');
    reload();
  };
  const remove = async (a) => {
    if (!window.confirm(`Delete ${a.name}? Only an attribute no category uses can be deleted.`)) return;
    try { await catalogApi.removeAttribute(a.id); notice.success('Attribute deleted.'); reload(); } catch (err) { notice.fail(err); }
  };
  return <>
    {loading && !data && <Loading />}
    {error && <div className="form-error">{error}</div>}
    {data && <div className="data-card">
      <div className="data-card-head"><div><h3>Attribute library</h3><span>Reusable fields. A category's template picks from these.</span></div>
        <button type="button" className="gradient-btn" onClick={() => setEditing({ inputType: 'TEXT' })}>New attribute</button></div>
      <div className="table-tools"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search attributes" aria-label="Search attributes" /></div>
      <table className="data-table"><thead><tr><th>Attribute</th><th>Type</th><th>Choices</th><th>Used for</th><th>Categories</th><th /></tr></thead><tbody>
        {rows.map((a) => <tr key={a.id} className={a.active ? '' : 'muted'}>
          <td data-label="Attribute"><b>{a.name}</b><small className="tiny seller-block">{a.slug}{a.active ? '' : ' · off'}</small></td>
          <td data-label="Type">{INPUT_TYPES.find(([k]) => k === a.inputType)?.[1] || a.inputType}</td>
          <td data-label="Choices"><small>{a.options?.length ? `${a.options.slice(0, 6).join(', ')}${a.options.length > 6 ? ` +${a.options.length - 6}` : ''}` : a.units?.length ? `Units: ${a.units.join(', ')}` : '—'}</small></td>
          <td data-label="Used for"><small>{FLAGS.filter(([k]) => a[k]).map(([, l]) => l).join(', ') || '—'}</small></td>
          <td data-label="Categories"><button type="button" className="text-btn" onClick={() => catalogApi.attributeUsage(a.id).then(setUsage).catch(notice.fail)}>{a.categoryCount}</button></td>
          <td><span className="row-actions"><button type="button" className="table-action-btn" onClick={() => setEditing(a)}>Edit</button>{!a.categoryCount && <button type="button" className="table-action-btn danger" onClick={() => remove(a)}>Delete</button>}</span></td>
        </tr>)}
      </tbody></table>
    </div>}
    {usage && <div className="data-card"><div className="data-card-head"><div><h3>{usage.attribute.name} is used by</h3></div><button type="button" className="outline-btn compact-btn" onClick={() => setUsage(null)}>Close</button></div>
      {usage.categories.length ? <p>{usage.categories.map((c) => c.name).join(', ')}</p> : <p className="tiny">No category uses it.</p>}</div>}
    {editing && <FormModal title={editing.id ? `Edit ${editing.name}` : 'New attribute'} subtitle={editing.id && editing.categoryCount ? `Used by ${editing.categoryCount} categor${editing.categoryCount === 1 ? 'y' : 'ies'}: its type can't change.` : 'Dropdowns need their options; measurements need units (the first is the base unit for filters).'}
      fields={[
        { name: 'name', label: 'Name', required: true, half: true },
        { name: 'inputType', label: 'Input type', type: 'select', options: INPUT_TYPES, half: true },
        { name: 'options', label: 'Options (one per line)', type: 'textarea', rows: 5, help: 'For dropdowns and colours. You can add more at any time.' },
        { name: 'units', label: 'Units (comma separated)', placeholder: 'kg, g', half: true },
        { name: 'status', label: 'Status', type: 'select', options: [['on', 'On'], ['off', 'Off']], half: true },
        { name: 'flags', label: 'Use it for', type: 'checkboxes', options: FLAGS },
        { name: 'description', label: 'Help text for sellers', type: 'textarea', rows: 2 },
      ]}
      initial={{ name: editing.name || '', inputType: editing.inputType || 'TEXT', options: (editing.options || []).join('\n'), units: (editing.units || []).join(', '), status: editing.active === false ? 'off' : 'on', flags: FLAGS.map(([k]) => k).filter((k) => editing[k]), description: editing.description || '' }}
      onClose={() => setEditing(null)} onSubmit={save} />}
  </>;
}

/* ─── Templates ──────────────────────────────────────────────────────────── */

function TemplatesTab({ notice, categoryId, setCategoryId }) {
  const { data: attrs } = useLoader(['admin', 'catalog', 'attributes'], () => catalogApi.attributes().then((r) => r.attributes || []));
  const { data, loading, error, reload } = useLoader(['admin', 'catalog', 'template', categoryId], () => (categoryId
    ? Promise.all([catalogApi.ownFields(categoryId), catalogApi.versions(categoryId)]).then(([f, v]) => ({ ...f, versions: v.versions || [] }))
    : Promise.resolve(null)));
  const [rows, setRows] = useState(null);
  const [adding, setAdding] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const own = rows ?? (data?.fields || []).map((f) => ({ ...f }));
  const ownSlugs = new Set(own.map((r) => r.slug));
  const inherited = (data?.resolved?.fields || []).filter((f) => f.inheritedFrom?.id !== categoryId && !ownSlugs.has(f.slug));
  const setRow = (i, patch) => setRows(own.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const moveRow = (i, d) => { const n = [...own]; const j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; setRows(n); };
  const addRow = (slug, extra = {}) => { const a = (attrs || []).find((x) => x.slug === slug); if (!a || ownSlugs.has(slug)) return; setRows([...own, { slug, name: a.name, inputType: a.inputType, required: false, disabled: false, overrides: {}, ...extra }]); setAdding(''); };
  const pick = (id) => { setCategoryId(id); setRows(null); setNote(''); };
  const save = async () => {
    setBusy(true);
    try {
      const res = await catalogApi.setTemplate(categoryId, own.map((r) => ({ slug: r.slug, required: r.required, disabled: r.disabled, overrides: r.overrides || {} })), note);
      notice.success(`Template saved: version ${res.template.version}. ${res.categories} categor${res.categories === 1 ? 'y' : 'ies'} updated${res.flagged ? `, ${res.flagged} product(s) flagged for their sellers to check` : ''}.`);
      setRows(null); setNote(''); reload();
    } catch (err) { notice.fail(err); } finally { setBusy(false); }
  };
  return <>
    <div className="data-card"><CategoryPicker label="Category to edit" value={categoryId} onChange={pick} /></div>
    {!categoryId && <EmptyState title="Choose a category" text="Its form is what it inherits from the categories above it plus its own fields." />}
    {categoryId && loading && !data && <Loading />}
    {error && <div className="form-error">{error}</div>}
    {data && <>
      <div className="data-card">
        <div className="data-card-head"><div><h3>Inherited fields</h3><span>From {data.resolved.path.slice(0, -1).map((p) => p.name).join(' › ') || 'no parent'}. Override one to make it required here, rename it, limit its options, or switch it off for this category and below.</span></div></div>
        {!inherited.length ? <p className="tiny">Nothing inherited.</p> : <table className="data-table"><thead><tr><th>Field</th><th>From</th><th>Required</th><th /></tr></thead><tbody>
          {inherited.map((f) => <tr key={f.slug}><td data-label="Field"><b>{f.name}</b><small className="tiny seller-block">{titleCase(f.inputType)}</small></td><td data-label="From">{f.inheritedFrom?.name}</td><td data-label="Required">{f.required ? 'Yes' : 'No'}</td>
            <td><span className="row-actions"><button type="button" className="table-action-btn" onClick={() => addRow(f.slug, { required: f.required })}>Override</button><button type="button" className="table-action-btn" onClick={() => addRow(f.slug, { disabled: true })}>Switch off here</button></span></td></tr>)}
        </tbody></table>}
      </div>
      <div className="data-card">
        <div className="data-card-head"><div><h3>{data.resolved.category.name}: own fields</h3><span>Version {data.resolved.version}. Products keep their values when this changes; ones that no longer fit are flagged for their sellers.</span></div></div>
        {!own.length && <p className="tiny">No fields of its own yet.</p>}
        {own.map((r, i) => <div key={r.slug} className={`template-row${r.disabled ? ' off' : ''}`}>
          <div className="template-row-main"><b>{r.overrides?.label || r.name}</b><small className="tiny seller-block">{r.slug} · {titleCase(r.inputType || '')}{r.disabled ? ' · switched off here' : ''}</small></div>
          <label className="seller-check"><input type="checkbox" checked={!!r.required} disabled={r.disabled} onChange={(e) => setRow(i, { required: e.target.checked })} /> Required</label>
          <label className="seller-check"><input type="checkbox" checked={!!r.disabled} onChange={(e) => setRow(i, { disabled: e.target.checked, required: false })} /> Off here</label>
          <input className="template-label" value={r.overrides?.label || ''} placeholder="Label here (optional)" onChange={(e) => setRow(i, { overrides: { ...r.overrides, label: e.target.value } })} aria-label={`${r.name} label`} />
          {['SELECT', 'MULTI_SELECT', 'COLOR'].includes(r.inputType) && <input className="template-label" value={(r.overrides?.options || []).join(', ')} placeholder="Only these options (optional)" onChange={(e) => setRow(i, { overrides: { ...r.overrides, options: lines(e.target.value) } })} aria-label={`${r.name} options`} />}
          {FLAGS.map(([k, l]) => <label key={k} className="seller-check"><input type="checkbox" checked={r.overrides?.[k] ?? (attrs || []).find((a) => a.slug === r.slug)?.[k] ?? false} onChange={(e) => setRow(i, { overrides: { ...r.overrides, [k]: e.target.checked } })} /> {l}</label>)}
          <span className="row-actions">
            <button type="button" className="table-action-btn" aria-label="Move up" onClick={() => moveRow(i, -1)}>↑</button>
            <button type="button" className="table-action-btn" aria-label="Move down" onClick={() => moveRow(i, 1)}>↓</button>
            <button type="button" className="table-action-btn danger" onClick={() => setRows(own.filter((_, j) => j !== i))}>Remove</button>
          </span>
        </div>)}
        <div className="table-tools">
          <select value={adding} onChange={(e) => setAdding(e.target.value)} aria-label="Add an attribute">
            <option value="">Add an attribute…</option>
            {(attrs || []).filter((a) => a.active && !ownSlugs.has(a.slug)).map((a) => <option key={a.slug} value={a.slug}>{a.name} ({a.slug})</option>)}
          </select>
          <button type="button" className="outline-btn compact-btn" disabled={!adding} onClick={() => addRow(adding)}>Add</button>
        </div>
        {rows && <div className="table-tools">
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What changed (kept with the version)" maxLength={300} aria-label="Change note" />
          <button type="button" className="outline-btn" onClick={() => setRows(null)}>Discard</button>
          <button type="button" className="gradient-btn" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save template'}</button>
        </div>}
      </div>
      <div className="data-card">
        <div className="data-card-head"><div><h3>Seller form preview</h3><span>What sellers fill in for {data.resolved.path.map((p) => p.name).join(' › ')} (saved version).</span></div></div>
        <SpecForm fields={data.resolved.fields} value={{}} preview />
      </div>
      <div className="data-card">
        <div className="data-card-head"><div><h3>Version history</h3></div></div>
        {!data.versions.length ? <p className="tiny">No changes recorded yet.</p> : <table className="data-table"><thead><tr><th>Version</th><th>When</th><th>Fields</th><th>Note</th></tr></thead><tbody>
          {data.versions.map((v) => <tr key={v.id || v._id}><td data-label="Version">{v.version}</td><td data-label="When">{dateDMY(v.createdAt)}</td><td data-label="Fields"><small>{(v.fields || []).map((f) => `${f.name || f.slug}${f.required ? '*' : ''}`).join(', ')}</small></td><td data-label="Note">{v.note}</td></tr>)}
        </tbody></table>}
      </div>
    </>}
  </>;
}

/* ─── Category requests ──────────────────────────────────────────────────── */

const REQUEST_TABS = [['PENDING', 'New'], ['UNDER_REVIEW', 'Under review'], ['APPROVED', 'Approved'], ['REJECTED', 'Rejected'], ['MERGED', 'Merged'], ['', 'All']];

function RequestsTab({ notice }) {
  const [status, setStatus] = useState('PENDING');
  const [q, setQ] = useState('');
  const { data, loading, error, reload } = useLoader(['admin', 'catalog', 'requests', status], () => catalogApi.requests(status ? { status } : {}).then((r) => r.requests || []));
  const [approving, setApproving] = useState(null);
  const [merging, setMerging] = useState(null);
  const review = async (r, body, ok) => {
    try { await catalogApi.reviewRequest(r.id, body); notice.success(ok); loadCategoryTree(true); reload(); } catch (err) { notice.fail(err); }
  };
  const rows = (data || []).filter((r) => !q.trim() || `${r.name} ${r.requesterName}`.toLowerCase().includes(q.trim().toLowerCase()));
  return <div className="data-card">
    <div className="seller-view-tabs" role="tablist" aria-label="Request status">
      {REQUEST_TABS.map(([k, l]) => <button type="button" role="tab" key={k || 'all'} aria-selected={status === k} className={status === k ? 'active' : ''} onClick={() => setStatus(k)}>{l}</button>)}
    </div>
    <div className="table-tools"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search requests or sellers" aria-label="Search requests" /></div>
    {loading && !data && <Loading />}
    {error && <div className="form-error">{error}</div>}
    {data && (!rows.length ? <EmptyState title="No requests here" /> : <table className="data-table"><thead><tr><th>Category asked for</th><th>Seller</th><th>Why</th><th>Status</th><th /></tr></thead><tbody>
      {rows.map((r) => <tr key={r.id}>
        <td data-label="Category"><b>{r.name}</b><small className="tiny seller-block">Under {r.parentName || 'top level'} · {dateDMY(r.createdAt)}</small>{r.description && <small className="tiny seller-block">{r.description}</small>}</td>
        <td data-label="Seller">{r.requesterName}<small className="tiny seller-block">{titleCase(r.requesterRole)} · {r.requesterEmail}</small></td>
        <td data-label="Why"><small>{r.reason || '—'}</small></td>
        <td data-label="Status"><StatusPill value={r.status} />{r.categoryName && <small className="tiny seller-block">→ {r.categoryName}</small>}{r.reviewNote && <small className="tiny seller-block">{r.reviewNote}</small>}</td>
        <td>{['PENDING', 'UNDER_REVIEW'].includes(r.status) && <span className="row-actions">
          {r.status === 'PENDING' && <button type="button" className="table-action-btn" onClick={() => review(r, { action: 'UNDER_REVIEW' }, 'Marked as under review; the seller was told.')}>Review</button>}
          <button type="button" className="table-action-btn primary" onClick={() => setApproving(r)}>Approve</button>
          <button type="button" className="table-action-btn" onClick={() => setMerging(r)}>Merge</button>
          <button type="button" className="table-action-btn danger" onClick={() => { const note = window.prompt(`Why not add “${r.name}”? The seller sees this.`); if (note && note.trim()) review(r, { action: 'REJECT', note }, 'Rejected; the seller was told why.'); }}>Reject</button>
        </span>}</td>
      </tr>)}
    </tbody></table>)}
    {approving && <ApproveModal request={approving} onClose={() => setApproving(null)} onDone={(body) => { setApproving(null); review(approving, { action: 'APPROVE', ...body }, 'Approved: the category is open to every seller.'); }} />}
    {merging && <PickCategoryModal title={`Point “${merging.name}” at an existing category`} submitLabel="Merge" onClose={() => setMerging(null)}
      onPick={(categoryId, note) => { setMerging(null); review(merging, { action: 'MERGE', categoryId, note }, 'Merged; the seller was told which category to use.'); }} />}
  </div>;
}

function ApproveModal({ request, onClose, onDone }) {
  const [form, setForm] = useState({ name: request.name, parentId: request.parent || '', description: request.description || '' });
  return <div className="modal-backdrop" onMouseDown={onClose}>
    <form className="modal seller-modal" onMouseDown={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); onDone({ ...form, parentId: form.parentId || null }); }}>
      <button type="button" className="modal-close" onClick={onClose} aria-label="Close">×</button>
      <h2>Approve “{request.name}”</h2>
      <p>Correct the name or where it belongs before it goes live. You can give it fields on the Templates tab afterwards.</p>
      <div className="seller-form-grid">
        <label className="field"><span>Name *</span><input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required minLength={2} /></label>
        <CategoryPicker label="Under" value={form.parentId} onChange={(id) => setForm((f) => ({ ...f, parentId: id }))} />
        <label className="field"><span>Description</span><textarea rows={2} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} /></label>
      </div>
      <div className="modal-actions"><button type="button" className="outline-btn" onClick={onClose}>Cancel</button><button type="submit" className="gradient-btn">Approve</button></div>
    </form>
  </div>;
}

function PickCategoryModal({ title, submitLabel, onClose, onPick }) {
  const [id, setId] = useState('');
  const [note, setNote] = useState('');
  return <div className="modal-backdrop" onMouseDown={onClose}>
    <form className="modal seller-modal" onMouseDown={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); if (id) onPick(id, note); }}>
      <button type="button" className="modal-close" onClick={onClose} aria-label="Close">×</button>
      <h2>{title}</h2>
      <div className="seller-form-grid">
        <CategoryPicker label="Category" value={id} onChange={setId} required />
        <label className="field"><span>Note to the seller (optional)</span><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></label>
      </div>
      <div className="modal-actions"><button type="button" className="outline-btn" onClick={onClose}>Cancel</button><button type="submit" className="gradient-btn" disabled={!id}>{submitLabel}</button></div>
    </form>
  </div>;
}

/* ─── Data health ────────────────────────────────────────────────────────── */

function HealthTab({ notice }) {
  const { data, loading, error, reload } = useLoader(['admin', 'catalog', 'health'], () => catalogApi.health());
  const [busy, setBusy] = useState(false);
  const recheck = async () => {
    setBusy(true);
    try { const r = await catalogApi.revalidate(); notice.success(`Checked ${r.categories} categor${r.categories === 1 ? 'y' : 'ies'}: ${r.flagged} product(s) need their seller to look at their specifications.`); reload(); }
    catch (err) { notice.fail(err); } finally { setBusy(false); }
  };
  const ProductList = ({ title, rows, text }) => <div className="data-card">
    <div className="data-card-head"><div><h3>{title} ({rows.length})</h3><span>{text}</span></div></div>
    {!rows.length ? <p className="tiny">None.</p> : <table className="data-table"><thead><tr><th>Product</th><th>Category</th><th>Status</th></tr></thead><tbody>
      {rows.map((p) => <tr key={p.id}><td data-label="Product">{p.name}</td><td data-label="Category">{p.category || '—'}</td><td data-label="Status"><StatusPill value={p.status} /></td></tr>)}
    </tbody></table>}
  </div>;
  if (loading && !data) return <Loading />;
  if (error) return <div className="form-error">{error}</div>;
  if (!data) return null;
  const c = data.counts;
  return <>
    <div className="metric-grid">
      <Metric label="Products" value={c.products} icon="box" sub={`${c.needsReview} need a specifications check`} />
      <Metric label="Without a live category" value={c.noCategory + c.inactiveCategory} icon="bell" sub={`${c.noCategory} none · ${c.inactiveCategory} switched off`} />
      <Metric label="Categories" value={c.categories} icon="tag" sub={`${c.legacy} custom or legacy`} />
      <Metric label="Requests waiting" value={c.pendingRequests} icon="users" />
    </div>
    <div className="data-card"><div className="data-card-head"><div><h3>Re-check every product</h3><span>Compares each product's specifications with its category's current form and flags the ones that don't fit. Nothing is changed or hidden.</span></div>
      <button type="button" className="gradient-btn" disabled={busy} onClick={recheck}>{busy ? 'Checking…' : 'Re-check all'}</button></div></div>
    <ProductList title="Specifications to check" rows={data.needsReview} text="Their category's form changed, or they were made before it existed. Their sellers see a note in the product editor." />
    <ProductList title="In a switched-off category" rows={data.inactiveCategory} text="Still sold; move them to a live category or merge the old one." />
    <ProductList title="Without a category" rows={data.noCategory} text="Assign them a category." />
    <div className="data-card">
      <div className="data-card-head"><div><h3>Custom and legacy categories</h3><span>Categories that are not part of the default library. Merged ones point at their replacement.</span></div></div>
      {!data.legacyCategories.length ? <p className="tiny">None.</p> : <table className="data-table"><thead><tr><th>Category</th><th>Status</th></tr></thead><tbody>
        {data.legacyCategories.map((l) => <tr key={l.id}><td data-label="Category">{l.name}<small className="tiny seller-block">{l.slug}</small></td><td data-label="Status">{l.mergedInto ? `Merged into ${l.mergedInto}` : l.active ? 'Live (custom)' : 'Off'}</td></tr>)}
      </tbody></table>}
    </div>
    <div className="data-card">
      <div className="data-card-head"><div><h3>Look-alike names</h3><span>Live categories whose names differ only in spacing, “&” or “and”. Merge the duplicates on the Categories tab.</span></div></div>
      {!data.duplicateCandidates.length ? <p className="tiny">None found.</p> : <ul>{data.duplicateCandidates.map((g, i) => <li key={i}>{g.map((x) => `${x.name} (${x.slug})`).join(' · ')}</li>)}</ul>}
    </div>
  </>;
}
