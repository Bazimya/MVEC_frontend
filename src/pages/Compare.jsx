import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Storefront from '../components/Storefront';
import ProductImage from '../components/ProductImage';
import { productsApi } from '../API/products';
import { extractErrorMessage } from '../API/client';
import { mapBackendProduct } from '../services/catalogApi';
import { readCompare, writeCompare, toggleId } from '../lib/compare';
import { ratingLabel } from '../utils/format';

const money = (n) => `${new Intl.NumberFormat('en-RW').format(Math.round(Number(n) || 0))} RWF`;

// /compare?ids=a,b,c: 2–4 products side by side on the specifications their
// categories mark as comparable (the server picks them; nothing is hard-coded).
// Products are chosen with the "Compare" boxes in the shop.
export default function Compare() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const ids = (params.get('ids') || readCompare().join(',')).split(',').filter(Boolean);
  const key = ids.join(',');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (ids.length < 2) { setData(null); return undefined; }
    let alive = true;
    setError('');
    productsApi.compare(ids)
      .then((res) => alive && setData({ fields: res.fields || [], products: (res.products || []).map((p) => ({ ...mapBackendProduct(p), compare: p.compare || {} })) }))
      .catch((err) => alive && setError(extractErrorMessage(err)));
    return () => { alive = false; };
    // key stands for ids.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const remove = (id) => {
    const next = ids.filter((x) => x !== String(id));
    writeCompare(toggleId(readCompare(), id).filter((x) => next.includes(x)));
    navigate(next.length ? `/compare?ids=${next.join(',')}` : '/shop', { replace: true });
  };

  const products = data?.products || [];
  return <Storefront><main className="catalog-page compare-page">
    <div className="catalog-head"><div>
      <span className="eyebrow">COMPARE</span>
      <h1>Compare products</h1>
      <p>Side by side on the specifications that matter for their category.</p>
    </div><Link to="/shop" className="outline-btn">Back to the shop</Link></div>
    {ids.length < 2 && <div className="empty-state"><h3>Choose at least two products</h3><p>Tick “Compare” on products in the shop, then come back here.</p><Link className="gradient-btn" to="/shop">Go to the shop</Link></div>}
    {error && <div className="form-alert error">{error}</div>}
    {ids.length >= 2 && !data && !error && <div className="empty-state"><h3>Loading…</h3></div>}
    {products.length > 0 && <div className="compare-scroll">
      <table className="compare-table">
        <thead><tr><th scope="col"><span className="sr-only">Specification</span></th>
          {products.map((p) => <th scope="col" key={p.id}>
            <Link to={`/product/${p.id}`} className="compare-product"><ProductImage src={p.image} alt="" /><b>{p.name}</b></Link>
            <button type="button" className="text-btn" onClick={() => remove(p.id)}>Remove</button>
          </th>)}
        </tr></thead>
        <tbody>
          <tr><th scope="row">Price</th>{products.map((p) => <td key={p.id}><b>{money(p.price)}</b>{p.oldPrice ? <del> {money(p.oldPrice)}</del> : null}</td>)}</tr>
          <tr><th scope="row">Rating</th>{products.map((p) => <td key={p.id}>★ {ratingLabel(p.rating)} <small>({p.reviews})</small></td>)}</tr>
          <tr><th scope="row">Category</th>{products.map((p) => <td key={p.id}>{p.category}</td>)}</tr>
          <tr><th scope="row">Sold by</th>{products.map((p) => <td key={p.id}>{p.vendor}</td>)}</tr>
          {data.fields.map((f) => {
            const values = products.map((p) => p.compare[f.slug] || '');
            const differ = new Set(values.filter(Boolean)).size > 1;
            return <tr key={f.slug} className={differ ? 'differs' : ''}><th scope="row">{f.name}</th>{values.map((v, i) => <td key={products[i].id}>{v || '—'}</td>)}</tr>;
          })}
          <tr><th scope="row">Stock</th>{products.map((p) => <td key={p.id}>{p.stock > 0 ? 'In stock' : 'Out of stock'}</td>)}</tr>
        </tbody>
      </table>
    </div>}
    {data && !data.fields.length && products.length > 0 && <p className="tiny">These products have no comparable specifications filled in yet.</p>}
  </main></Storefront>;
}
