import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { useAuth } from '../context/AuthContext';
import ThemeToggle from './ThemeToggle';
import AccountMenu from './account/AccountMenu';
import ExploreMenu from './ExploreMenu';
import { useMarketplace } from '../context/MarketplaceContext';
import { loadCatalog, mapBackendProduct } from '../services/catalogApi';
import { productsApi } from '../API/products';
import { catalogApi } from '../API/catalog';
import { useLanguage } from '../context/LanguageContext';
import NotificationBell from './NotificationBell';
import useOrderCount from '../lib/useOrderCount';
import ProductImage from './ProductImage';
import { money } from '../utils/format';
import TestModeBanner from './TestModeBanner';
import { PORTAL_PROFILE } from '../data/accountMenu';
import useSignOut from '../lib/useSignOut';
import { CategoriesAccordion, CategoriesDropdown, useNavCategories } from './CategoriesMenu';

const NOTIFICATIONS_BY_ROLE = { vendor: '/vendor/notifications', supplier: '/supplier/notifications', affiliate: '/affiliate/notifications', delivery: '/delivery/notifications', super_admin: '/admin/notifications' };

/** The shop pages' frame: one header row, the page, a short footer. */
export default function Storefront({ children }) {
  const { user } = useAuth();
  const signOut = useSignOut();
  const { cartCount, wishlistCount, cartNotice, dismissCartNotice } = useMarketplace();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false); // the phone search row
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [catalog, setCatalog] = useState({ categories: [], products: [], vendors: [] });
  const searchRef = useRef(null);
  const categoryMenu = useNavCategories();

  useEffect(() => {
    let mounted = true;
    loadCatalog().then((cat) => mounted && setCatalog({
      categories: (cat.categories || []).map((c) => (typeof c === 'string' ? c : c.name)).filter(Boolean),
      products: cat.products || [],
      vendors: cat.vendors || [],
    }));
    return () => { mounted = false; };
  }, []);

  // Suggestions close on an outside click; everything closes on Escape.
  useEffect(() => {
    const onClick = (e) => { if (searchRef.current && !searchRef.current.contains(e.target)) setSuggestOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') { setSuggestOpen(false); setMenuOpen(false); setSearchOpen(false); } };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onClick); document.removeEventListener('keydown', onKey); };
  }, []);

  useEffect(() => { setSuggestOpen(false); setMenuOpen(false); setSearchOpen(false); }, [location.pathname, location.search]);

  const query = search.trim().toLowerCase();
  // The bar searches the whole marketplace: products (asked of the server, so none is missed),
  // categories and stores. The products already loaded in the page answer first.
  const [found, setFound] = useState({ q: '', products: [], categories: [] });
  useEffect(() => {
    if (query.length < 2) return undefined;
    let alive = true;
    const timer = setTimeout(() => {
      Promise.allSettled([productsApi.browse({ q: query, limit: 5 }), catalogApi.search(query)]).then(([p, c]) => {
        if (!alive) return;
        setFound({
          q: query,
          products: p.status === 'fulfilled' ? (p.value.products || []).map(mapBackendProduct).filter(Boolean) : [],
          categories: c.status === 'fulfilled' ? (Array.isArray(c.value) ? c.value : c.value?.categories || []).slice(0, 4) : [],
        });
      });
    }, 250);
    return () => { alive = false; clearTimeout(timer); };
  }, [query]);
  const fromServer = found.q === query;
  const local = query ? catalog.products.filter((p) => `${p.name} ${p.brand || ''} ${p.vendor || ''} ${p.category || ''}`.toLowerCase().includes(query)) : [];
  const suggestions = [...(fromServer ? found.products : []), ...local].filter((p, i, all) => all.findIndex((x) => String(x.id) === String(p.id)) === i).slice(0, 5);
  const categorySuggestions = query && fromServer ? found.categories : [];
  const storeSuggestions = query ? catalog.vendors.filter((v) => `${v.name} ${v.category}`.toLowerCase().includes(query)).slice(0, 3) : [];
  const submitSearch = () => {
    if (!search.trim()) return;
    setSuggestOpen(false);
    navigate(`/shop?q=${encodeURIComponent(search.trim())}`);
  };
  // Buyers (accounts with no seller/admin dashboard) see how many orders are open, in the account menu.
  const isBuyer = Boolean(user) && !PORTAL_PROFILE[user.role];
  const orderCount = useOrderCount(isBuyer, location.pathname);
  const notificationPath = NOTIFICATIONS_BY_ROLE[user?.role] || '/buyer/notifications';
  const links = [['/', t('home')], ['/shop', t('shop')]];
  const explore = [['/deals', t('deals')], ['/vendors', t('vendors')], ['/buyer/recommendations', t('forYou')], ...(isBuyer ? [['/history', 'History']] : [])];
  const activeCategory = location.pathname === '/shop' ? new URLSearchParams(location.search).get('category') || '' : '';
  const isActive = (to) => (to.includes('?') ? `${location.pathname}${location.search}` === to : location.pathname === to && !location.search.includes('deal='));

  return <div className="site">
    <TestModeBanner />
    <header className="site-header">
      <div className="site-bar">
        <button type="button" className="site-icon site-menu-btn" onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen} aria-label="Menu">
          <Icon name={menuOpen ? 'close' : 'menu'} />
        </button>
        <Link to="/" className="site-logo">Ikiguzi</Link>
        <nav className="site-nav" aria-label="Main">
          {links.map(([to, label]) => <Link key={to} to={to} className={isActive(to) ? 'active' : undefined} aria-current={isActive(to) ? 'page' : undefined}>{label}</Link>)}
          <CategoriesDropdown active={activeCategory} menu={categoryMenu} closeSignal={`${location.pathname}${location.search}`} />
          <ExploreMenu links={explore} />
        </nav>
        <div className={'site-search' + (searchOpen ? ' open' : '')} ref={searchRef}>
          <form role="search" onSubmit={(e) => { e.preventDefault(); submitSearch(); }}>
            <Icon name="search" size={17} />
            <input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setSuggestOpen(true); }}
              onFocus={() => setSuggestOpen(true)}
              placeholder="Search products and stores"
              aria-label={t('search')}
              maxLength={100}
            />
          </form>
          {suggestOpen && query && <div className="site-suggest">
            {categorySuggestions.map((c) => <Link key={`c-${c.id}`} to={`/shop?category=${encodeURIComponent(c.slug)}`} onClick={() => setSearch('')}><span className="site-suggest-avatar"><Icon name="tag" size={15} /></span><span><b>{c.name}</b><small>Category{c.path?.length > 1 ? ` · ${c.path.slice(0, -1).join(' › ')}` : ''}</small></span></Link>)}
            {suggestions.map((p) => <Link key={`p-${p.id}`} to={`/product/${p.id}`} onClick={() => setSearch('')}><ProductImage src={p.image} alt="" /><span><b>{p.name}</b><small>{p.category} · {money(p.price)}</small></span></Link>)}
            {storeSuggestions.map((v) => <Link key={`v-${v.id}`} to={`/vendors/${v.id}`} onClick={() => setSearch('')}><span className="site-suggest-avatar">{(v.name || 'S')[0]}</span><span><b>{v.name}</b><small>Store · {v.category}</small></span></Link>)}
            {!suggestions.length && !storeSuggestions.length && !categorySuggestions.length && <p>No matching products, categories or stores</p>}
            <button type="button" onClick={submitSearch}>See all results</button>
          </div>}
        </div>
        <div className="site-actions">
          <button type="button" className="site-icon site-search-btn" onClick={() => setSearchOpen((v) => !v)} aria-expanded={searchOpen} aria-label={t('search')}><Icon name="search" /></button>
          {/* Signed in, dark mode lives in the account menu. */}
          {!user && <ThemeToggle />}
          <Link className="site-icon site-hide-sm" to="/wishlist" aria-label={`Wishlist, ${wishlistCount} items`}><Icon name="heart" />{wishlistCount > 0 && <em>{wishlistCount}</em>}</Link>
          <Link className="site-icon" to="/cart" aria-label={`Cart, ${cartCount} items`}><Icon name="cart" />{cartCount > 0 && <em>{cartCount}</em>}</Link>
          {user && <NotificationBell to={notificationPath} className="site-icon" badgeClass="" badgeTag="em" />}
          {user
            ? <AccountMenu openOrders={orderCount.open} />
            : <Link className="site-signin" to="/login" state={{ from: `${location.pathname}${location.search}` }}>{t('signIn')}</Link>}
        </div>
      </div>
      {menuOpen && <div className="site-drawer">
        <nav aria-label="Menu">
          {links.map(([to, label]) => <Link key={to} to={to}>{label}</Link>)}
          <CategoriesAccordion active={activeCategory} menu={categoryMenu} />
          <h4>Explore</h4>
          {explore.map(([to, label]) => <Link key={to} to={to}>{label}</Link>)}
          <h4>Your shopping</h4>
          {!user?.isStaff && <Link to="/orders">{t('orders')}{isBuyer && orderCount.open > 0 && <em className="site-count">{orderCount.open}</em>}</Link>}
          {user && <Link to="/account/returns">Returns</Link>}
        </nav>
      </div>}
    </header>
    {cartNotice && <div className="form-alert error site-notice" role="alert">{cartNotice} <button type="button" className="text-btn" onClick={dismissCartNotice}>Dismiss</button></div>}
    <div className="site-page">{children}</div>
    <footer className="site-footer">
      <div className="site-footer-main">
        <div className="site-footer-grid">
          <section className="site-footer-about" id="site-about" aria-labelledby="footer-about">
            <div className="site-footer-brand">
              <Link to="/" className="site-logo">Ikiguzi</Link>
              <h3 id="footer-about">Marketplace</h3>
            </div>
            <p>Discover trusted local products and sellers.</p>
          </section>
          <nav aria-label="Shop">
            <h3>Shop</h3>
            <Link to="/shop">All products</Link>
          </nav>
          <nav aria-label="Help and orders">
            <h3>Help</h3>
            <Link to="/buyer/support">Customer support</Link>
            <Link to="/orders">Track an order</Link>
          </nav>
        </div>
        <div className="site-footer-bottom">
          <small>© {new Date().getFullYear()} Ikiguzi. All rights reserved.</small>
          {user && <button type="button" className="link-btn" onClick={signOut}>Sign out</button>}
        </div>
      </div>
    </footer>
  </div>;
}
