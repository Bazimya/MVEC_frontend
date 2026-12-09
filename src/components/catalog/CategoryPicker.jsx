import { useEffect, useMemo, useState } from 'react';
import { catalogApi, flattenTree } from '../../API/catalog';
import { extractErrorMessage } from '../../API/client';
import RequestCategoryModal from './RequestCategoryModal';

// Choose a marketplace category level by level (Electronics › Laptops › …),
// or search for one by name. The tree comes from the server; nothing is
// hard-coded here. Sellers can't create categories: "Can't find it?" sends
// Ikiguzi a request (RequestCategoryModal).
//
// value: category id. onChange(id, path) where path is [{ id, name }].
let treeCache = null;
export const loadCategoryTree = (force = false) => {
  if (!treeCache || force) treeCache = catalogApi.tree().then((r) => r.categories || []).catch((e) => { treeCache = null; throw e; });
  return treeCache;
};

const nid = (n) => String(n.id || n._id);

/** Ids from the root to the category named by `path`. */
function idsAlong(tree, path) {
  const ids = [];
  let level = tree;
  for (const name of path) {
    const node = (level || []).find((n) => n.name === name);
    if (!node) break;
    ids.push(nid(node));
    level = node.children;
  }
  return ids;
}

export default function CategoryPicker({ value, onChange, label = 'Category', required = false, allowRequest = false }) {
  const [tree, setTree] = useState([]);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    let alive = true;
    loadCategoryTree().then((t) => alive && setTree(t)).catch((e) => alive && setError(extractErrorMessage(e)));
    return () => { alive = false; };
  }, []);

  const flat = useMemo(() => flattenTree(tree), [tree]);
  const byId = useMemo(() => new Map(flat.map((c) => [c.id, c])), [flat]);
  const current = value ? byId.get(String(value)) : null;

  // The chosen path as ids, root first.
  const chain = useMemo(() => (current ? idsAlong(tree, current.path) : []), [current, tree]);

  const choose = (id) => {
    const c = byId.get(String(id));
    const ids = c ? idsAlong(tree, c.path) : [];
    onChange(c ? c.id : '', c ? c.path.map((name, i) => ({ id: ids[i], name })) : []);
    setQ('');
  };

  // One select per level: the roots, then the children of each chosen level.
  const levels = [];
  let options = tree;
  for (let i = 0; options && options.length; i += 1) {
    const chosen = chain[i] || '';
    levels.push({ options, chosen, depth: i });
    const node = options.find((n) => nid(n) === chosen);
    if (!node) break;
    options = node.children;
  }
  const pickLevel = (depth, id) => {
    if (id) return choose(id);
    // Cleared a deeper level: keep the parent.
    choose(depth > 0 ? chain[depth - 1] : '');
  };

  const needle = q.trim().toLowerCase();
  const found = needle.length >= 2 ? flat.filter((c) => c.name.toLowerCase().includes(needle)).slice(0, 12) : [];

  return <div className="field category-picker">
    <span>{label}{required ? ' *' : ''}</span>
    {error && <small className="form-error">{error}</small>}
    <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search categories, e.g. laptops" aria-label="Search categories" />
    {needle.length >= 2 && <ul className="category-picker-results" role="listbox" aria-label="Matching categories">
      {found.map((c) => <li key={c.id}><button type="button" onClick={() => choose(c.id)}>{c.path.join(' › ')}</button></li>)}
      {!found.length && <li className="tiny">No category matches “{q.trim()}”.</li>}
    </ul>}
    <div className="category-picker-levels">
      {levels.map((l) => <select key={l.depth} value={l.chosen} onChange={(e) => pickLevel(l.depth, e.target.value)} aria-label={l.depth === 0 ? 'Main category' : `Level ${l.depth + 1}`} required={required && l.depth === 0}>
        <option value="">{l.depth === 0 ? 'Choose a main category' : `Any (${current?.path[l.depth - 1] || 'this level'})`}</option>
        {l.options.map((n) => <option key={nid(n)} value={nid(n)}>{n.name}</option>)}
      </select>)}
    </div>
    {current && <small className="category-picker-path">Selected: <b>{current.path.join(' › ')}</b></small>}
    {allowRequest && <small className="tiny">Can&apos;t find the right category? <button type="button" className="text-btn" onClick={() => setAsking(true)}>Ask Ikiguzi to add it</button></small>}
    {asking && <RequestCategoryModal parentId={value || ''} onClose={() => setAsking(false)} />}
  </div>;
}
