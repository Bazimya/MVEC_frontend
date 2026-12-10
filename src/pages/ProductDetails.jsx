import { useState, useEffect, useRef } from 'react';
import { logActivity } from '../lib/activityHistory';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import Storefront from '../components/Storefront';
import { loadCatalog, mapBackendProduct, asVariantLine } from '../services/catalogApi';
import { DealTag, SellerBadges, VariantPicker, StockAlerts } from '../components/ProductExtras';
import { productsApi } from '../API/products';
import { reviewsApi } from '../API/reviews';
import Icon from '../components/Icon';
import { useAuth } from '../context/AuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import ProductImage from '../components/ProductImage';
import { money, ratingLabel, formatDate } from '../utils/format';

const Stars = ({ value }) => {
  const full = Math.round(Number(value) || 0);
  return <span aria-label={`${full} out of 5 stars`}>{'★'.repeat(full)}<span className="stars-empty">{'★'.repeat(5 - full)}</span></span>;
};

export default function ProductDetails() {
  const { id } = useParams();
  const { user } = useAuth();
  const userRef = useRef(null);
  userRef.current = user?.id ? String(user.id) : null;
  const navigate = useNavigate();
  const location = useLocation();
  const { addToCart, toggleWishlist, isWishlisted } = useMarketplace();

  const [p, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [qty, setQty] = useState(1);
  const [activeImage, setActiveImage] = useState('');
  const [reviews, setReviews] = useState([]);
  const [feedback, setFeedback] = useState(null); // { ok, message }
  const [adding, setAdding] = useState(false);
  const [descOpen, setDescOpen] = useState(false);
  const [allReviews, setAllReviews] = useState(false);
  const [variant, setVariant] = useState(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setFeedback(null);
    setQty(1);
    setVariant(null);
    setDescOpen(false);
    setAllReviews(false);
    if (!id || id === 'undefined') { setProduct(null); setLoading(false); return undefined; }
    // Fetch the product itself (fresh price and stock); fall back to the
    // cached catalogue for old links that use the public product code.
    productsApi.getById(id)
      .then((raw) => mapBackendProduct(raw))
      .catch(() => loadCatalog().then((res) => (res.products || []).find((x) => String(x.id) === id || String(x.publicId) === id) || null))
      .then((product) => {
        if (!alive) return;
        setProduct(product);
        setActiveImage(product?.image || '');
        if (product?.id && userRef.current) logActivity(userRef.current, { type: 'view', product });
      })
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [id]);

  useEffect(() => {
    if (!p?.id) return;
    reviewsApi.getForProduct(p.id).then((res) => setReviews(res.reviews || [])).catch(() => setReviews([]));
  }, [p?.id]);

  if (loading) {
    return <Storefront><main className="detail-page"><div className="empty-state"><h3>Loading…</h3></div></main></Storefront>;
  }
  if (!p) {
    return <Storefront><main className="detail-page"><div className="empty-state"><h3>Product not found</h3><p>It may have been removed or is no longer available.</p><Link className="gradient-btn" to="/shop">Back to shop</Link></div></main></Storefront>;
  }

  // A product with sizes/colours is bought as one of them: price and stock follow the choice.
  const hasVariants = p.variants.length > 0;
  const line = asVariantLine(p, variant);
  const stock = Number(line.stock) || 0;
  const soldOut = hasVariants ? p.variants.every((v) => v.stockQuantity <= 0) || (variant && stock <= 0) : stock <= 0;
  const needsChoice = hasVariants && !variant;
  const maxQty = Math.max(1, Math.min(stock, 100));
  const wished = isWishlisted(p.id);
  const images = [...new Set([p.image, ...(p.gallery || [])].filter(Boolean))];
  const shownImage = images.includes(activeImage) ? activeImage : p.image; // a stale choice from another product falls back to its own main image
  const onSale = line.oldPrice > line.price;

  const changeQty = (next) => setQty(Math.max(1, Math.min(maxQty, next)));
  const addToCartClick = async () => {
    if (needsChoice) { setFeedback({ ok: false, message: `Choose ${p.variantOptions.map((o) => o.name.toLowerCase()).join(' and ')} first.` }); return; }
    setAdding(true);
    const result = await addToCart(line, qty);
    setAdding(false);
    setFeedback(result);
  };
  const buy = () => {
    if (needsChoice) { setFeedback({ ok: false, message: `Choose ${p.variantOptions.map((o) => o.name.toLowerCase()).join(' and ')} first.` }); return; }
    navigate(`/checkout?product=${encodeURIComponent(line.id)}&qty=${qty}`);
  };
  const wish = () => {
    if (!user) { navigate('/login', { state: { from: `${location.pathname}${location.search}` } }); return; }
    toggleWishlist(p);
  };
  const longDescription = String(p.description || '').length > 180;
  const shownReviews = allReviews ? reviews : reviews.slice(0, 3);
  const verified = (p.sellerBadges || []).filter((b) => b.code === 'VERIFIED');

  const note = feedback && (
    <div className={`detail-note ${feedback.ok ? 'ok' : 'bad'}`} role="status">{feedback.message}{feedback.ok && <> <Link to="/cart">View cart</Link></>}</div>
  );
  const addButton = <button type="button" className="detail-add" onClick={addToCartClick} disabled={soldOut || adding}><Icon name="cart" /> {soldOut ? 'Out of stock' : adding ? 'Adding…' : 'Add to cart'}</button>;
  const buyButton = <button type="button" className="detail-buy" onClick={buy} disabled={soldOut}>Buy now</button>;

  return <Storefront><main className="detail-page detail-simple">
    <button type="button" className="detail-back" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/shop'))}><Icon name="arrow" size={16} /> Back</button>
    <section className="detail-card">
      <div className="detail-gallery">
        <div className="detail-stage">
          <ProductImage src={shownImage} alt={p.name} />
          <button type="button" className={'detail-heart' + (wished ? ' saved' : '')} onClick={wish} aria-pressed={wished} aria-label={wished ? 'Remove from wishlist' : 'Save to wishlist'}><Icon name="heart" /></button>
        </div>
        {images.length > 1 && (
          <div className="gallery-thumbs" role="group" aria-label="Product images">
            {images.map((src, i) => (
              <button type="button" key={src} className={src === shownImage ? 'active' : ''} aria-pressed={src === shownImage} onClick={() => setActiveImage(src)} aria-label={`Show image ${i + 1} of ${images.length}`}>
                <ProductImage src={src} alt="" />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="detail-copy">
        {p.categoryPath.length > 0
          ? <nav className="detail-path" aria-label="Category">{p.categoryPath.map((c, i) => <span key={c.id}>{i > 0 && ' › '}<Link to={`/shop?category=${encodeURIComponent(c.slug)}`}>{c.name}</Link></span>)}</nav>
          : p.category && <small>{p.category}</small>}
        <h1>{p.name}</h1>
        <div className="rating large">★ {ratingLabel(p.rating)} <span>{reviews.length} review{reviews.length === 1 ? '' : 's'}</span></div>
        <DealTag deal={p.deal} />
        <div className="price-line"><strong>{money(line.price)}</strong>{onSale && <del>{money(line.oldPrice)}</del>}{onSale && <span>{Math.round((1 - line.price / line.oldPrice) * 100)}% OFF</span>}</div>
        {hasVariants && <VariantPicker options={p.variantOptions} variants={p.variants} value={variant} onChange={(v) => { setVariant(v); setQty(1); setFeedback(null); if (v?.image) setActiveImage(v.image); }} />}
        {(soldOut || (!needsChoice && stock <= 5)) && (
          <p className={soldOut ? 'stock-line out' : 'stock-line low'}>{soldOut ? 'Out of stock' : `Only ${stock} left in stock`}</p>
        )}
        <StockAlerts productId={p.id} soldOut={soldOut} signedIn={Boolean(user)} onSignIn={() => navigate('/login', { state: { from: `${location.pathname}${location.search}` } })} />
        <div className="detail-qty">
          <span className="detail-qty-label">Quantity</span>
          <div className="qty" aria-label="Quantity">
            <button type="button" onClick={() => changeQty(qty - 1)} disabled={soldOut || qty <= 1} aria-label="Decrease quantity">−</button>
            <span aria-live="polite">{qty}</span>
            <button type="button" onClick={() => changeQty(qty + 1)} disabled={soldOut || qty >= maxQty} aria-label="Increase quantity">+</button>
          </div>
        </div>
        {/* Wide screens: the buttons sit here, in the page. */}
        <div className="detail-actions">{note}<div className="detail-actions-row">{addButton}{buyButton}</div></div>
        {p.description && (
          <div className="detail-desc">
            <p className={longDescription && !descOpen ? 'clamped' : ''}>{p.description}</p>
            {longDescription && <button type="button" className="text-btn" onClick={() => setDescOpen((v) => !v)}>{descOpen ? 'Show less' : 'Read more'}</button>}
          </div>
        )}
        {/* Kept short on purpose: specifications stay folded until asked for. */}
        {p.specifications.length > 0 && <details className="detail-specs">
          <summary>Specifications ({p.specifications.length})</summary>
          <dl>{p.specifications.map((x) => <div key={x.slug}><dt>{x.name}</dt><dd>{x.display}</dd></div>)}</dl>
        </details>}
        <div className="vendor-line"><div className="vendor-avatar" aria-hidden="true">{(p.vendor || 'M')[0]}</div><div><small>Sold by</small><span>{p.vendor}</span>{p.bulkSeller && <span className="bulk-flag">Supplier · sells in bulk</span>}<SellerBadges badges={verified} /></div></div>
      </div>
    </section>

    <section className="reviews-section">
      <div className="reviews-head"><h2>Ratings &amp; reviews</h2><span className="reviews-score"><Stars value={p.rating} /> <b>{ratingLabel(p.rating)}</b> · {reviews.length} review{reviews.length === 1 ? '' : 's'}</span></div>
      {reviews.length === 0 && <p className="tiny">No reviews yet.</p>}
      {shownReviews.map((r) => (
        <div className="message-bubble theirs" key={r.id}>
          <p><Stars value={r.rating} /> {r.review || r.comment || r.reviewText}</p>
          <small>{r.reviewer || (typeof r.user === 'string' ? r.user : r.user?.fullName) || 'Verified buyer'}{r.isVerifiedPurchase ? ' · Verified purchase' : ''} · {formatDate(r.date || r.createdAt)}</small>
          {r.vendorReply && <div className="review-seller-reply"><b>Seller reply</b><p>{r.vendorReply}</p></div>}
        </div>
      ))}
      {reviews.length > 3 && <button type="button" className="text-btn" onClick={() => setAllReviews((v) => !v)}>{allReviews ? 'Show fewer' : `Show all ${reviews.length} reviews`}</button>}
    </section>

    {/* Phone-sized screens: the two buttons float at the bottom, so nobody scrolls to buy. */}
    <div className="detail-dock" role="region" aria-label="Buy this product">
      {note}
      <div className="detail-dock-bar">{addButton}{buyButton}</div>
    </div>
  </main></Storefront>;
}
