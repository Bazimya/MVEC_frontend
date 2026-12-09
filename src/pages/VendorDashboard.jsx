import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import DashboardLayout from '../components/DashboardLayout';
import Icon from '../components/Icon';
import Pagination from '../components/Pagination';
import useUrlQuery from '../components/useUrlQuery';
import DeliveryTracking from '../components/DeliveryTracking';
import NotificationPanel from '../components/NotificationPanel';
import { productsApi } from '../API/products';
import { categoriesApi } from '../API/categories';
import { catalogApi, fieldErrors } from '../API/catalog';
import CategoryPicker from '../components/catalog/CategoryPicker';
import SpecForm from '../components/catalog/SpecForm';
import { missingRequired, compatibleSpecs, cleanSpecs, variationFields, fieldForOption } from '../utils/specs';
import { VariantEditor, variantStateFrom, variantPayload } from '../components/vendor/VariantDealEditor';
import { uploadsApi } from '../API/uploads';
import { storesApi } from '../API/stores';
import { extractErrorMessage } from '../API/client';
import { clearCatalogCache } from '../services/catalogApi';
import RestrictedOverview from '../components/dashboard/RestrictedOverview';
import ReturnsBoard from '../components/returns/ReturnsBoard';
const SellerReturns = () => <ReturnsBoard />;
import ProductImage from '../components/ProductImage';
import { money, matches } from './seller/shared';
import SellerOverview from './seller/Overview';
import StorePage from './seller/StorePage';
import SettingsPage from './seller/SettingsPage';
import TeamPage from './seller/TeamPage';
import PromotionsPage from './seller/PromotionsPage';
import ShippingPage from './seller/ShippingPage';
import ReviewsPage from './seller/ReviewsPage';
import { AnalyticsPage, ReportsPage } from './seller/InsightsPages';
import { PayoutsPage, TransactionsPage } from './seller/FinancePages';
import CustomersPage from './seller/CustomersPage';
import CategoriesPage, { buildCategoryTree } from './seller/CategoriesPage';
import InventoryPage from './seller/InventoryPage';
import OrdersPage from './seller/OrdersPage';
import BulkUpload from './seller/BulkUpload';
import { SubscriptionPage } from './seller/GrowthPages';

// Sale price for a discount given as a percentage or a fixed RWF amount.
// Mirrors the backend calculation in models/Product.js.
const salePrice=(price,type,value)=>{
  const p=Number(price),v=Number(value);
  if(!type||!(p>0)||!(v>0)) return null;
  return Math.max(1,Math.round(p-(type==='PERCENT'?p*v/100:v)));
};
const discountError=(price,type,value)=>{
  if(!type) return '';
  const p=Number(price),v=Number(value);
  if(value===''||!(v>0)) return 'Enter a discount greater than 0.';
  if(type==='PERCENT'&&v>=100) return 'A percentage discount must be less than 100%.';
  if(type==='FIXED'&&p>0&&v>=p) return 'The discount amount must be less than the selling price.';
  return '';
};

const emptyProduct={name:'',sku:'',categoryId:'',brand:'',shortDescription:'',description:'',price:'',discountType:'',discountValue:'',costPrice:'',stockQuantity:'',lowStockThreshold:5,status:'DRAFT',mainImage:'',gallery:[],color:'',size:'',material:'',weight:'',capacity:'',model:''};

// The seller's product editor. The category is picked level by level from
// Ikiguzi's tree, and its template (GET /categories/:id/template) decides the
// specification fields and which attributes can vary; the server checks both
// again. Sellers can't create categories: they ask Ikiguzi for one.
function ProductForm({product,stores=[],onSave,onCancel,saving}){
  const [form,setForm]=useState(()=>{
    if(!product) return {...emptyProduct};
    // The API keeps images under media; the main image leads the gallery.
    const mainImage=product.media?.mainImage||product.mainImage||'';
    const stored=product.media?.gallery?.length?product.media.gallery:Array.isArray(product.gallery)?product.gallery:[];
    const gallery=mainImage?[mainImage,...stored.filter(src=>src!==mainImage)]:stored;
    return {
      ...emptyProduct,...product,
      categoryId: product.category?.id || product.category?._id || product.categoryId || (typeof product.category==='string'?product.category:'') || '',
      storeId: product.store?._id || product.store || '',
      mainImage: mainImage||gallery[0]||'',
      gallery,
      ...(product.discountType
        ? {discountType:product.discountType,discountValue:product.discountValue??''}
        : product.discountPrice&&product.discountPrice<product.price
          ? {discountType:'FIXED',discountValue:product.price-product.discountPrice}
          : {discountType:'',discountValue:''}),
    };
  });
  const [path,setPath]=useState([]);
  const [template,setTemplate]=useState(null);
  const [templateError,setTemplateError]=useState('');
  const [specs,setSpecs]=useState(()=>({...(product?.specs||{}),...(product?.brand&&!product?.specs?.brand?{brand:product.brand}:{})}));
  const [fieldErrs,setFieldErrs]=useState({});
  const [variantState,setVariantState]=useState(()=>variantStateFrom(product));
  const hadVariants=(product?.variants||[]).length>0;
  const hasVariants=variantState.rows.length>0;
  const variantStock=variantState.rows.reduce((n,r)=>n+(Number(r.stock)||0),0);
  const [error,setError]=useState('');

  // The form for the chosen category, from the server.
  useEffect(()=>{
    if(!form.categoryId){ setTemplate(null); return undefined; }
    let alive=true;
    setTemplateError('');
    catalogApi.template(form.categoryId)
      .then(t=>{ if(!alive) return; setTemplate(t); setPath(t.path||[]); })
      .catch(err=>alive&&setTemplateError(extractErrorMessage(err)));
    return()=>{alive=false;};
  },[form.categoryId]);
  const fields=template?.fields||[];
  const varFields=variationFields(fields);
  const hasBrandField=fields.some(f=>f.slug==='brand');

  const update=e=>setForm(f=>({...f,[e.target.name]:e.target.value}));
  // Changing category keeps the values the new form also has, after a warning.
  const changeCategory=async(id)=>{
    if(!id||id===form.categoryId) return setForm(f=>({...f,categoryId:id}));
    const filled=Object.keys(cleanSpecs(specs));
    if(filled.length){
      try{
        const next=await catalogApi.template(id);
        const keep=compatibleSpecs(next.fields,specs);
        const lost=filled.filter(k=>!(k in keep));
        if(lost.length&&!window.confirm(`${next.category.name} has a different form. ${lost.length} value${lost.length===1?'':'s'} (${lost.map(k=>fields.find(f=>f.slug===k)?.name||k).join(', ')}) don't fit it and will be removed. The rest are kept. Change category?`)) return;
        setSpecs(keep);
      }catch(err){ setError(extractErrorMessage(err)); return; }
    }
    setFieldErrs({});
    setForm(f=>({...f,categoryId:id}));
  };

  const [uploading,setUploading]=useState(false);
  const addImages=async(e)=>{
    const files=[...e.target.files||[]];
    e.target.value='';
    if(!files.length) return;
    setUploading(true);
    setError('');
    try{
      const res=await uploadsApi.uploadImages(files);
      const urls=res.urls||[];
      setForm(f=>({...f,mainImage:f.mainImage||urls[0]||'',gallery:[...f.gallery,...urls]}));
    }catch(err){ setError(extractErrorMessage(err)); }
    finally{ setUploading(false); }
  };
  const removeImage=i=>setForm(f=>{
    const nextGallery=f.gallery.filter((_,x)=>x!==i);
    return {...f,gallery:nextGallery,mainImage:nextGallery[0]||''};
  });

  // A required field the product varies by (RAM, Size…) is filled by its variations.
  const variedBy=varFields.filter(f=>hasVariants&&variantState.names.filter(Boolean).some(n=>fieldForOption([f],n)));
  const missing=missingRequired(fields,specs).filter(f=>!variedBy.includes(f));
  const submit=e=>{
    e.preventDefault();
    setError('');
    if(!form.name||!form.categoryId||form.price===''||(!hasVariants&&form.stockQuantity==='')||!form.mainImage){
      setError('Please complete the required fields and add at least one image.');
      return;
    }
    if(missing.length){
      setFieldErrs(Object.fromEntries(missing.map(f=>[f.slug,`${f.name} is required.`])));
      setError(`Fill in the required specifications: ${missing.map(f=>f.name).join(', ')}.`);
      return;
    }
    if(hasVariants&&variantState.rows.some(r=>variantState.names.filter(Boolean).some(n=>!r.values[n]))){
      setError('Choose every option for each variation, or remove the empty rows.');
      return;
    }
    const discountProblem=discountError(form.price,form.discountType,form.discountValue);
    if(discountProblem){ setError(discountProblem); return; }
    const {store:_populatedStore,discountPrice:_derived,variants:_v,specs:_s,specsReview:_r,templateVersion:_t,...rest}=form;
    const clean=cleanSpecs(specs);
    // The specification keeps the first variation's value for a field it varies by.
    for(const f of variedBy){
      const name=variantState.names.find(n=>n&&fieldForOption([f],n));
      const first=variantState.rows.map(r=>r.values[name]).find(Boolean);
      if(first&&clean[f.slug]===undefined) clean[f.slug]=f.inputType==='MULTI_SELECT'?[...new Set(variantState.rows.map(r=>r.values[name]).filter(Boolean))]:first;
    }
    setFieldErrs({});
    Promise.resolve(onSave({
      ...rest,
      brand:hasBrandField?(clean.brand||''):form.brand,
      specs:clean,
      storeId:form.storeId||'',
      price:Number(form.price),
      // The backend derives discountPrice from these two fields.
      discountType:form.discountType||null,
      discountValue:form.discountType?Number(form.discountValue):null,
      ...(form.discountType?{}:{discountPrice:null}),
      costPrice:form.costPrice===''?null:Number(form.costPrice),
      stockQuantity:hasVariants?variantStock:Number(form.stockQuantity),
      lowStockThreshold:Number(form.lowStockThreshold||5),
      // Saved after the product (PUT /products/:id/variants); [] removes them.
      variants:hasVariants||hadVariants?variantPayload(variantState):undefined,
    })).catch(err=>{ setFieldErrs(fieldErrors(err)); setError(extractErrorMessage(err)); });
  };

  return <div className="product-editor"><div className="editor-head"><div><span className="eyebrow">PRODUCT CATALOG</span><h2>{product?'Edit product':'Add product'}</h2><p>Complete product information before publishing it to the Ikiguzi marketplace.</p></div><button className="outline-btn" type="button" onClick={onCancel}>Cancel</button></div>
    {error&&<div className="form-error">{error}</div>}
    {product?.specsReview&&<div className="form-alert warning">Ikiguzi changed this category's form. Check the specifications below and save to confirm them.</div>}
    <form onSubmit={submit} className="product-form">
      <section className="editor-section"><h3>1. Basic information</h3>
        <div className="two-col"><label className="field"><span>Product name *</span><input name="name" value={form.name} onChange={update} required placeholder="e.g. Samsung Galaxy S25"/></label><label className="field"><span>SKU</span><input name="sku" value={form.sku||''} onChange={update} placeholder="Auto-generated if left blank"/></label></div>
        {stores.length>1&&<label className="field"><span>Store</span><select name="storeId" value={form.storeId||stores.find(st=>st.isPrimary)?._id||''} onChange={update}>{stores.map(st=><option key={st._id} value={st._id}>{st.storeName}{st.isPrimary?' (primary)':''}</option>)}</select></label>}
        <label className="field"><span>Short description</span><input name="shortDescription" value={form.shortDescription||''} onChange={update} maxLength="180" placeholder="A short summary shown on product cards"/></label>
        <label className="field"><span>Description *</span><textarea name="description" value={form.description||''} onChange={update} rows="5" required placeholder="Describe the product, benefits and important information"/></label>
      </section>
      <section className="editor-section"><h3>2. Category</h3>
        <CategoryPicker value={form.categoryId} onChange={changeCategory} required allowRequest/>
      </section>
      <section className="editor-section"><h3>3. Specifications</h3>
        {!form.categoryId&&<p className="tiny">Choose a category to see its specification fields.</p>}
        {templateError&&<div className="form-error">{templateError}</div>}
        {template&&!hasBrandField&&<label className="field"><span>Brand</span><input name="brand" value={form.brand||''} onChange={update} placeholder="Brand name"/></label>}
        {template&&<SpecForm fields={fields} value={specs} onChange={setSpecs} errors={fieldErrs}/>}
        {variedBy.length>0&&<p className="tiny">{variedBy.map(f=>f.name).join(', ')}: taken from the variations below.</p>}
      </section>
      <section className="editor-section"><h3>Pricing & inventory</h3>
        <div className="three-col"><label className="field"><span>Selling price (RWF) *</span><input type="number" min="0" name="price" value={form.price} onChange={update} required/></label><label className="field"><span>Discount</span>
          <div className="seller-discount">
            <select name="discountType" value={form.discountType} onChange={e=>setForm(f=>({...f,discountType:e.target.value,discountValue:e.target.value?f.discountValue:''}))} aria-label="Discount type">
              <option value="">No discount</option><option value="PERCENT">Percent %</option><option value="FIXED">Amount RWF</option>
            </select>
            <input type="number" min="0" max={form.discountType==='PERCENT'?99:undefined} step={form.discountType==='PERCENT'?'0.1':'1'} name="discountValue" value={form.discountValue} onChange={update} disabled={!form.discountType} placeholder={form.discountType==='PERCENT'?'e.g. 15':form.discountType==='FIXED'?'e.g. 5000':'—'} aria-label="Discount value"/>
          </div>
          {form.discountType&&(()=>{const err=discountError(form.price,form.discountType,form.discountValue);const sale=salePrice(form.price,form.discountType,form.discountValue);return err&&form.discountValue!==''?<small className="seller-discount-hint error">{err}</small>:sale?<small className="seller-discount-hint">Sale price <b>{money(sale)}</b> · buyers save {money(Number(form.price)-sale)}</small>:null;})()}
        </label><label className="field"><span>Cost price</span><input type="number" min="0" name="costPrice" value={form.costPrice||''} onChange={update}/></label></div>
        <div className="three-col"><label className="field"><span>Stock quantity *</span><input type="number" min="0" name="stockQuantity" value={hasVariants?variantStock:form.stockQuantity} onChange={update} required={!hasVariants} disabled={hasVariants}/>{hasVariants&&<small className="tiny">The sum of the variations below.</small>}</label><label className="field"><span>Low stock threshold</span><input type="number" min="0" name="lowStockThreshold" value={form.lowStockThreshold} onChange={update}/></label><label className="field"><span>Status</span><select name="status" value={form.status} onChange={update}><option value="DRAFT">Draft</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></label></div>
      </section>
      <VariantEditor state={variantState} onChange={setVariantState} fields={varFields}/>
      <section className="editor-section"><h3>Media</h3><p className="editor-help">Upload product images. The first image becomes the main product image.</p>
        <label className="upload-zone"><Icon name="box"/><b>{uploading?'Uploading…':'Upload product images'}</b><small>PNG, JPG or WEBP, multiple files supported (max 8MB each)</small><input type="file" accept="image/*" multiple onChange={addImages} disabled={uploading}/></label>
        {form.gallery.length>0&&<div className="media-grid">{form.gallery.map((src,i)=><div className="media-thumb" key={i}><ProductImage src={src} alt={`Product ${i+1}`}/><button type="button" onClick={()=>removeImage(i)}>×</button>{i===0&&<span>Main image</span>}</div>)}</div>}
      </section>
      <section className="editor-section review-summary"><h3>Review</h3>
        <dl>
          <dt>Category</dt><dd>{path.length?path.map(p=>p.name).join(' › '):'Not chosen'}</dd>
          <dt>Specifications</dt><dd>{Object.keys(cleanSpecs(specs)).length} filled{missing.length?<> · <b className="text-danger">missing: {missing.map(f=>f.name).join(', ')}</b></>:fields.length?' · all required ones filled':''}</dd>
          <dt>Price</dt><dd>{form.price===''?'—':money(form.price)}</dd>
          <dt>Stock</dt><dd>{hasVariants?`${variantStock} across ${variantState.rows.length} variation${variantState.rows.length===1?'':'s'}`:form.stockQuantity===''?'—':form.stockQuantity}</dd>
          <dt>Images</dt><dd>{form.gallery.length}</dd>
        </dl>
      </section>
      <div className="editor-actions"><button type="button" className="outline-btn" onClick={onCancel}>Cancel</button><button className="gradient-btn" type="submit" disabled={saving||uploading}>{saving?'Saving...':product?'Save changes':'Create product'}</button></div>
    </form>
  </div>;
}

function ProductModule(){
  const [bulk,setBulk]=useState(false);
  const location=useLocation();
  const navigate=useNavigate();
  const [rows,setRows]=useState([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [editing,setEditing]=useState(null);
  const [saving,setSaving]=useState(false);
  const [page,setPage]=useState(1);
  const [q,setQ]=useState('');
  useUrlQuery(setQ);
  const [statusFilter,setStatusFilter]=useState('');
  const [storeFilter,setStoreFilter]=useState('');
  const [categoryFilter,setCategoryFilter]=useState(()=>new URLSearchParams(location.search).get('category')||'');
  const [allCategories,setAllCategories]=useState([]);
  const [savedNote,setSavedNote]=useState('');
  const [stores,setStores]=useState([]);
  const per=6;
  useEffect(()=>{ storesApi.getMyStores().then(res=>setStores(res.stores||[])).catch(()=>{}); },[]);
  useEffect(()=>{ categoriesApi.getAll().then(res=>setAllCategories(res.categories||[])).catch(()=>{}); },[]);
  // A parent category also matches products in its subcategories.
  const categoryIds=useMemo(()=>{
    if(!categoryFilter) return null;
    // Every level below it, however deep.
    const ids=new Set([categoryFilter]);
    let grew=true;
    while(grew){ grew=false; for(const c of allCategories){ const id=String(c.id||c._id); if(!ids.has(id)&&ids.has(String(c.parentId||''))){ ids.add(id); grew=true; } } }
    return ids;
  },[categoryFilter,allCategories]);
  const categoryOptions=useMemo(()=>{
    const used=new Set(rows.map(p=>p.category?.id||p.category?._id).filter(Boolean));
    return buildCategoryTree(allCategories).filter(r=>used.has(r.id)||r.children.some(ch=>used.has(ch.id)));
  },[rows,allCategories]);
  const primaryId=stores.find(st=>st.isPrimary)?._id;
  const storeIdOf=p=>p.store?._id||p.store||primaryId||'';
  const storeName=p=>p.store?.storeName||stores.find(st=>st._id===storeIdOf(p))?.storeName||'';

  const load=()=>{
    setLoading(true);
    productsApi.getVendorProducts()
      .then(res=>setRows(res.products||[]))
      .catch(err=>setError(extractErrorMessage(err)))
      .finally(()=>setLoading(false));
  };
  useEffect(load,[]);

  useEffect(()=>{
    const params=new URLSearchParams(location.search);
    if(params.get('add')==='1'){ setEditing({mode:'create'}); navigate('/vendor/products',{replace:true}); }
  },[location.search,navigate]);

  useEffect(()=>{
    if(!editing) return;
    const onKeyDown=e=>{if(e.key==='Escape') setEditing(null);};
    document.addEventListener('keydown',onKeyDown);
    return()=>document.removeEventListener('keydown',onKeyDown);
  },[editing]);

  const filtered=useMemo(()=>rows.filter(p=>matches(q,p.name,p.sku,p.brand,p.category?.name)&&(!statusFilter||p.status===statusFilter)&&(!storeFilter||storeIdOf(p)===storeFilter)&&(!categoryIds||categoryIds.has(p.category?.id||p.category?._id))),[rows,q,statusFilter,storeFilter,primaryId,categoryIds]);
  const totalPages=Math.max(1,Math.ceil(filtered.length/per));
  const current=Math.min(page,totalPages);
  const shown=filtered.slice((current-1)*per,current*per);

  const closeEditor=()=>{
    setEditing(null);
    if(new URLSearchParams(location.search).get('add')==='1') navigate('/vendor/products',{replace:true});
  };

  const saveProduct=async(payload)=>{
    setSaving(true);
    setError('');
    try{
      let saved;
      const { variants, ...fields } = payload;
      if(editing?.mode==='create') saved=await productsApi.create(fields);
      else {
        const productId=editing?.product?.id||editing?.product?._id;
        if(!productId) throw new Error('This product no longer exists. Refresh the page.');
        saved=await productsApi.update(productId,fields);
      }
      // Sizes/colours are saved on the product once it exists.
      const savedId=saved?.product?._id||saved?.product?.id||editing?.product?.id||editing?.product?._id;
      if(variants!==undefined&&savedId){
        try{ await productsApi.setVariants(savedId,variants); }
        catch(err){
          // The product exists now: keep editing it, so saving again can't make a copy.
          if(editing?.mode==='create'&&saved?.product){ setEditing({mode:'edit',product:{...saved.product,variants:[]}}); load(); }
          throw err;
        }
      }
      setSavedNote(saved?.waitingForApproval?saved.message:'');
      clearCatalogCache(); // the marketplace shows the change straight away
      setEditing(null);
      load();
      navigate('/vendor/products',{replace:true});
    }
    finally{ setSaving(false); }
  };

  const toggleArchive=async(p)=>{
    try{
      await productsApi.update(p.id||p._id,{status:p.status==='INACTIVE'?'ACTIVE':'INACTIVE'});
      clearCatalogCache();
      load();
    }catch(err){ setError(extractErrorMessage(err)); }
  };

  const removeProduct=async(p)=>{
    if(!window.confirm(`Delete ${p.name}?`)) return;
    try{ await productsApi.delete(p.id||p._id); clearCatalogCache(); load(); }
    catch(err){ setError(extractErrorMessage(err)); }
  };

  return <>
    <div className="dash-page-head">
      <div><span className="eyebrow">SELLER PLATFORM</span><h1>Products</h1><p>Manage product details, pricing, stock, media and publishing status.</p></div>
      <div className="row-actions"><button type="button" className="outline-btn" onClick={()=>setBulk(true)}><Icon name="box"/> Upload spreadsheet</button><button type="button" className="gradient-btn" onClick={()=>setEditing({mode:'create'})}><Icon name="plus"/> Add product</button></div>
    </div>
    {bulk&&<BulkUpload onClose={()=>setBulk(false)} onDone={()=>{clearCatalogCache();load();}}/>}
    {error&&<div className="form-error">{error}</div>}
    {savedNote&&<div className="form-alert success">{savedNote}</div>}
    {rows.some(p=>p.status==='PENDING_APPROVAL')&&<div className="form-alert"><b>Waiting for approval.</b> You can add and edit products now. Buyers see them on the marketplace once Ikiguzi approves your store.</div>}
    <div className="dash-toolbar">
      <div className="dash-filter"><Icon name="search"/><input value={q} onChange={e=>{setQ(e.target.value);setPage(1)}} placeholder="Search products, SKU, brand or category"/></div>
      <select className="table-filter-select" value={statusFilter} onChange={e=>{setStatusFilter(e.target.value);setPage(1)}}><option value="">All statuses</option>{[...new Set(rows.map(p=>p.status).filter(Boolean))].map(x=><option key={x}>{x}</option>)}</select>
      <select className="table-filter-select" value={categoryFilter} onChange={e=>{setCategoryFilter(e.target.value);setPage(1)}} aria-label="Filter by category"><option value="">All categories</option>{categoryOptions.map(r=><optgroup key={r.id} label={r.name}><option value={r.id}>All {r.name}</option>{r.children.map(ch=><option key={ch.id} value={ch.id}>{ch.name}</option>)}</optgroup>)}{categoryFilter&&!categoryOptions.some(r=>r.id===categoryFilter||r.children.some(ch=>ch.id===categoryFilter))&&<option value={categoryFilter}>{allCategories.find(c=>c.id===categoryFilter)?.name||'Selected category'}</option>}</select>
      {stores.length>1&&<select className="table-filter-select" value={storeFilter} onChange={e=>{setStoreFilter(e.target.value);setPage(1)}} aria-label="Filter by store"><option value="">All stores</option>{stores.map(st=><option key={st._id} value={st._id}>{st.storeName}</option>)}</select>}
    </div>
    <div className="data-card">
      <div className="data-card-head"><div><h3>Product catalog</h3><span>{filtered.length} products</span></div><span className="muted">Create, edit, archive, delete</span></div>
      {loading && <div className="empty-state"><h3>Loading products…</h3></div>}
      {!loading && shown.length===0 && <div className="empty-state"><h3>No products yet</h3><p>Add your first product to start selling.</p></div>}
      {!loading && <div className="product-admin-list">
        {shown.map(p=><div className="product-admin-row" key={p.id}>
          <div className="admin-product-main">{(p.media?.mainImage||p.mainImage)?<ProductImage src={p.media?.mainImage||p.mainImage} alt=""/>:<div className="product-placeholder"><Icon name="box"/></div>}<div><b>{p.name}</b><small>{p.sku} · {p.brand||'No brand'} · {p.category?.name||''}{stores.length>1&&storeName(p)?` · ${storeName(p)}`:''}</small></div></div>
          <div>{p.discountPrice&&p.discountPrice<p.price?<><b>{money(p.discountPrice)}</b><small><s>{money(p.price)}</s> <em className="seller-discount-badge">{p.discountType==='PERCENT'?`-${p.discountValue}%`:`-${money(p.price-p.discountPrice)}`}</em></small></>:<b>{money(p.price)}</b>}<small>Stock: {p.stockQuantity}</small></div>
          <em className={'status '+(p.status==='ACTIVE'?'active':'warning')}>{p.status==='PENDING_APPROVAL'?'Waiting for approval':p.status}</em>
          <div className="row-actions"><button type="button" title="Edit product" onClick={()=>setEditing({mode:'edit',product:p})}><Icon name="edit"/></button><button type="button" title={p.status==='INACTIVE'?'Restore product':'Archive product'} onClick={()=>toggleArchive(p)}><Icon name={p.status==='INACTIVE'?'check':'box'}/></button><button type="button" title="Delete product" onClick={()=>removeProduct(p)}><Icon name="trash"/></button></div>
        </div>)}
      </div>}
      <Pagination page={current} setPage={setPage} total={filtered.length} perPage={per}/>
    </div>
    {editing&&typeof document!=='undefined'&&createPortal(
      <div className="product-editor-backdrop" role="dialog" aria-modal="true" aria-label={editing.mode==='create'?'Add product':'Edit product'} onMouseDown={e=>{if(e.target===e.currentTarget) closeEditor();}}>
        <div className="product-editor-modal" onMouseDown={e=>e.stopPropagation()}>
          <ProductForm product={editing.mode==='edit'?editing.product:null} stores={stores} onCancel={closeEditor} onSave={saveProduct} saving={saving}/>
        </div>
      </div>,
      document.body
    )}
  </>;
}

const SELLER_PAGES={
  stores:StorePage, categories:CategoriesPage, customers:CustomersPage, analytics:AnalyticsPage, reports:ReportsPage,
  transactions:TransactionsPage, promotions:PromotionsPage, shipping:ShippingPage, reviews:ReviewsPage,
  team:TeamPage, settings:SettingsPage, subscription:SubscriptionPage,
  products:ProductModule, inventory:InventoryPage, orders:OrdersPage, payouts:PayoutsPage, returns:SellerReturns,
};

export default function VendorDashboard(){
  const section=useLocation().pathname.split('/')[2]||'';
  // Advertising is bought, and its results are shown, on the public /advertise page.
  if(section==='advertisements')return <Navigate to="/advertise" replace/>;
  if(section==='delivery')return <DashboardLayout><DeliveryTracking role="vendor"/></DashboardLayout>;
  if(section==='notifications')return <DashboardLayout><NotificationPanel/></DashboardLayout>;
  const Page=SELLER_PAGES[section];
  // Sellers who have not finished onboarding see what is still needed.
  if(!section||!Page)return <DashboardLayout><RestrictedOverview><SellerOverview/></RestrictedOverview></DashboardLayout>;
  return <DashboardLayout><Page/></DashboardLayout>;
}
