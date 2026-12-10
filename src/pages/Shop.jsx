import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Storefront from '../components/Storefront';
import { mapBackendProduct } from '../services/catalogApi';
import { productsApi } from '../API/products';
import { catalogApi } from '../API/catalog';
import { loadCategoryTree } from '../components/catalog/CategoryPicker';
import Icon from '../components/Icon';
import Pagination from '../components/Pagination';
import SponsoredProducts from '../components/SponsoredProducts';
import ProductCard from '../components/ProductCard';
import { readCompare, writeCompare, toggleId, onCompareChange, specFiltersFrom, COMPARE_MAX } from '../lib/compare';

const PER_PAGE = 12;

// The shop. Everything is filtered, sorted and paged on the server
// (GET /products/browse); this page only keeps the choices in the URL so the
// header search, category links, "Deals" and the back button all work, and a
// filtered page can be shared. Specification filters come from the chosen
// category's template (GET /categories/:id/filters) and live in the URL as
// f.<field>=a,b (any of them) or f.<field>=min..max.
export default function Shop() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const cat = params.get('category') || '';
  const dealsOnly = params.get('deal') === 'true';
  const inStockOnly = params.get('stock') === '1';
  const sort = params.get('sort') || 'newest';
  const minPrice = params.get('min') || '';
  const maxPrice = params.get('max') || '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const ref = params.get('ref');
  const specFilters = specFiltersFrom(params);
  const filterKey = [...params.entries()].filter(([k]) => k.startsWith('f.')).map(([k, v]) => `${k}=${v}`).join('&');

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [roots, setRoots] = useState([]);
  const [facets, setFacets] = useState([]);
  const [searchText, setSearchText] = useState(q);
  const [priceDraft, setPriceDraft] = useState({ min: minPrice, max: maxPrice });
  const [compare, setCompare] = useState(readCompare);
  useEffect(() => onCompareChange(setCompare), []);
  useEffect(() => { setSearchText(q); }, [q]);
  useEffect(() => { setPriceDraft({ min: minPrice, max: maxPrice }); }, [minPrice, maxPrice]);
  useEffect(() => { loadCategoryTree().then(setRoots).catch(() => {}); }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const f = Object.fromEntries(Object.entries(specFilters).map(([k, v]) => [`f[${k}]`, v]));
    productsApi.browse({ q: q || undefined, category: cat || undefined, deal: dealsOnly ? 'true' : undefined, stock: inStockOnly ? '1' : undefined, sort, min: minPrice || undefined, max: maxPrice || undefined, page, limit: PER_PAGE, ...f })
      .then((res) => { if (alive) { setResult(res); setLoadError(false); } })
      .catch(() => alive && setLoadError(true))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
    // filterKey stands for specFilters (a new object every render).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, cat, dealsOnly, inStockOnly, sort, minPrice, maxPrice, page, filterKey]);

  // The chosen category's filters (none without a category).
  const categoryId = result?.category?.id || '';
  useEffect(() => {
    if (!categoryId) { setFacets([]); return undefined; }
    let alive = true;
    catalogApi.filters(categoryId).then((r) => alive && setFacets(r.filters || [])).catch(() => alive && setFacets([]));
    return () => { alive = false; };
  }, [categoryId]);

  const update = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([key, value]) => {
      if (value === '' || value === null || value === undefined || value === false) next.delete(key);
      else next.set(key, String(value));
    });
    if (!('page' in changes)) next.delete('page');
    setParams(next, { replace: true });
  };
  // A new category starts its own filters.
  const chooseCategory = (slug) => {
    const next = new URLSearchParams(params);
    [...next.keys()].filter((k) => k.startsWith('f.')).forEach((k) => next.delete(k));
    if (slug) next.set('category', slug); else next.delete('category');
    next.delete('page');
    setParams(next, { replace: true });
  };
  const toggleValue = (slug, value) => {
    const list = (specFilters[slug] || '').split(',').filter(Boolean);
    const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
    update({ [`f.${slug}`]: next.join(',') });
  };
  const applyPrice = (e) => {
    e?.preventDefault();
    const clean = (v) => (Number(v) > 0 ? String(Math.floor(Number(v))) : '');
    let min = clean(priceDraft.min);
    let max = clean(priceDraft.max);
    if (min && max && Number(min) > Number(max)) [min, max] = [max, min];
    update({ min, max });
  };
  const toggleCompare = (id) => setCompare(writeCompare(toggleId(readCompare(), id)));

  const products = (result?.products || []).map(mapBackendProduct).filter(Boolean);
  const total = result?.total || 0;
  const category = result?.category;
  const productLink = (id) => (ref ? `/product/${id}?ref=${encodeURIComponent(ref)}` : `/product/${id}`);
  const hasFilters = Boolean(q || cat || dealsOnly || inStockOnly || minPrice || maxPrice || filterKey);
  const subcategories = category ? category.children.filter((c) => c.count > 0) : roots.filter((c) => (c.totalCount ?? 1) > 0);

  return <Storefront><main className="catalog-page">
    <div className="catalog-head">
      <div>
        <nav className="breadcrumbs" aria-label="Category path">
          {category || dealsOnly || q || cat
            ? <button type="button" className="text-btn" onClick={() => setParams({}, { replace: true })}>All categories</button>
            : <strong className="crumb-here" aria-current="page">All categories</strong>}
          {category
            ? category.path.map((c, i) => <span key={c.id}> › {i === category.path.length - 1 ? <strong className="crumb-here" aria-current="page">{c.name}</strong> : <button type="button" className="text-btn" onClick={() => chooseCategory(c.slug)}>{c.name}</button>}</span>)
            : (dealsOnly || q || cat) && <span> › <strong className="crumb-here" aria-current="page">{dealsOnly ? 'Deals' : q ? `Results for “${q}”` : result?.notFound ? cat : 'Shop'}</strong></span>}
        </nav>
      </div>
      <form className="catalog-search" role="search" onSubmit={(e) => { e.preventDefault(); update({ q: searchText.trim() }); }}>
        <Icon name="search" />
        <input value={searchText} onChange={(e) => setSearchText(e.target.value)} onBlur={() => searchText.trim() !== q && update({ q: searchText.trim() })} placeholder={category ? `Search in ${category.name}…` : 'Search the marketplace…'} aria-label="Search products" maxLength={100} />
      </form>
    </div>
    <div className="catalog-layout">
      <aside className="filter-panel">
        <h3>Filters</h3>
        {subcategories.length > 0 && <div className="filter-group">
          <span>{category ? 'Subcategories' : 'Categories'}</span>
          <ul className="filter-cats">
            {subcategories.map((c) => <li key={c.id || c._id || c.slug}><button type="button" className="text-btn" onClick={() => chooseCategory(c.slug)}>{c.name}</button> <small>{c.count ?? c.totalCount ?? ''}</small></li>)}
          </ul>
        </div>}
        {facets.map((f) => f.kind === 'values'
          ? <fieldset key={f.slug} className="filter-group">
            <legend>{f.name}</legend>
            {f.values.map((v) => <label key={v.value} className="filter-check">
              <input type="checkbox" checked={(specFilters[f.slug] || '').split(',').includes(v.value)} onChange={() => toggleValue(f.slug, v.value)} /> {v.value} <small>{v.count}</small>
            </label>)}
          </fieldset>
          : <RangeFilter key={f.slug} facet={f} value={specFilters[f.slug] || ''} onApply={(v) => update({ [`f.${f.slug}`]: v })} />)}
        <form className="price-range" onSubmit={applyPrice}>
          <span>Price (RWF){result?.priceRange ? <small> · {Math.round(result.priceRange.min).toLocaleString()}–{Math.round(result.priceRange.max).toLocaleString()}</small> : null}</span>
          <div>
            <input type="number" min="0" inputMode="numeric" placeholder="Min" aria-label="Minimum price" value={priceDraft.min} onChange={(e) => setPriceDraft({ ...priceDraft, min: e.target.value })} />
            <span aria-hidden="true">–</span>
            <input type="number" min="0" inputMode="numeric" placeholder="No limit" aria-label="Maximum price" value={priceDraft.max} onChange={(e) => setPriceDraft({ ...priceDraft, max: e.target.value })} />
          </div>
          <button type="submit" className="outline-btn">Apply</button>
        </form>
        <label className="filter-check"><input type="checkbox" checked={dealsOnly} onChange={(e) => update({ deal: e.target.checked ? 'true' : '' })} /> On sale only</label>
        <label className="filter-check"><input type="checkbox" checked={inStockOnly} onChange={(e) => update({ stock: e.target.checked ? '1' : '' })} /> In stock only</label>
        {hasFilters && <button type="button" className="outline-btn" onClick={() => setParams({}, { replace: true })}>Clear filters</button>}
      </aside>
      <section className="catalog-results">
        <div className="results-toolbar">
          <span>{loading && !result ? 'Loading…' : `${total} product${total === 1 ? '' : 's'}`}</span>
          <select value={sort} onChange={(e) => update({ sort: e.target.value === 'newest' ? '' : e.target.value })} aria-label="Sort products">
            <option value="newest">Newest</option>
            <option value="rating">Top rated</option>
            <option value="price-low">Price: low to high</option>
            <option value="price-high">Price: high to low</option>
          </select>
        </div>
        {page === 1 && <SponsoredProducts surface={q ? 'search' : cat ? 'category' : 'shop'} q={q} category={category?.name || cat} catalog={products} limit={4} title={q ? `Sponsored results for “${q}”` : category ? `Sponsored in ${category.name}` : 'Sponsored products'} />}
        {loadError && <div className="form-alert error">We could not load products right now. Please refresh the page.</div>}
        {loading && !result && <div className="empty-state"><h3>Loading products…</h3></div>}
        {result && <div className={`product-grid${loading ? ' is-refreshing' : ''}`}>
          {products.map((p) => <div key={p.id} className="shop-card">
            <ProductCard p={p} href={productLink(p.id)} label={p.vendor} />
            <label className="compare-toggle"><input type="checkbox" checked={compare.includes(String(p.id))} onChange={() => toggleCompare(p.id)} /> Compare</label>
          </div>)}
        </div>}
        {result && !total && !loadError && <div className="empty-state"><h3>No products found</h3><p>Try another search or remove a filter.</p></div>}
        {total > PER_PAGE && <Pagination page={result.page} setPage={(n) => update({ page: n > 1 ? n : '' })} total={total} perPage={PER_PAGE} />}
      </section>
    </div>
    {compare.length > 0 && <div className="compare-tray" role="region" aria-label="Compare products">
      <span>{compare.length} of {COMPARE_MAX} chosen to compare</span>
      <button type="button" className="outline-btn compact-btn" onClick={() => setCompare(writeCompare([]))}>Clear</button>
      {compare.length > 1 ? <Link className="gradient-btn compact-btn" to={`/compare?ids=${compare.join(',')}`}>Compare</Link> : <small>Choose one more</small>}
    </div>}
  </main></Storefront>;
}

/** A from–to filter for a number or measurement (min..max in the URL). */
function RangeFilter({ facet, value, onApply }) {
  const [lo, hi] = value.split('..');
  const [draft, setDraft] = useState({ min: lo || '', max: hi || '' });
  useEffect(() => { const [a, b] = value.split('..'); setDraft({ min: a || '', max: b || '' }); }, [value]);
  return <form className="price-range filter-group" onSubmit={(e) => { e.preventDefault(); onApply(draft.min || draft.max ? `${draft.min}..${draft.max}` : ''); }}>
    <span>{facet.name}{facet.unit ? ` (${facet.unit})` : ''} <small>{facet.min}–{facet.max}</small></span>
    <div>
      <input type="number" step="any" placeholder={String(facet.min)} aria-label={`${facet.name} from`} value={draft.min} onChange={(e) => setDraft({ ...draft, min: e.target.value })} />
      <span aria-hidden="true">–</span>
      <input type="number" step="any" placeholder={String(facet.max)} aria-label={`${facet.name} to`} value={draft.max} onChange={(e) => setDraft({ ...draft, max: e.target.value })} />
    </div>
    <button type="submit" className="outline-btn">Apply</button>
  </form>;
}
