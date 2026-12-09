import { useState } from 'react';
import { createPortal } from 'react-dom';
import { catalogApi } from '../../API/catalog';
import { extractErrorMessage } from '../../API/client';
import CategoryPicker from './CategoryPicker';

// A seller or supplier asks Ikiguzi for a category that doesn't exist yet.
// Ikiguzi approves it (then every seller can use it), points it at an existing
// one, or explains why not; the seller is notified either way.
export default function RequestCategoryModal({ parentId = '', onClose, onSent }) {
  const [form, setForm] = useState({ name: '', parentId, description: '', reason: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setBusy(true); setError('');
    try {
      const res = await catalogApi.requestCategory({ ...form, parentId: form.parentId || null });
      setSent(res.request);
      onSent?.(res.request);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return createPortal(<div className="modal-backdrop modal-stacked" onMouseDown={(e) => { e.stopPropagation(); onClose(); }}>
    <form className="modal seller-modal" onMouseDown={(e) => e.stopPropagation()} onSubmit={submit}>
      <button type="button" className="modal-close" onClick={onClose} aria-label="Close">×</button>
      <h2>Ask for a new category</h2>
      {sent ? <>
        <div className="form-alert success">Request sent for “{sent.name}”. Ikiguzi will review it and notify you. Until then, choose the closest category so you can keep selling.</div>
        <div className="modal-actions"><button type="button" className="gradient-btn" onClick={onClose}>Done</button></div>
      </> : <>
        <p>Ikiguzi keeps one category list for the whole marketplace. Tell us what's missing and where it belongs.</p>
        {error && <div className="form-error">{error}</div>}
        <div className="seller-form-grid">
          <label className="field"><span>Category name *</span><input value={form.name} onChange={set('name')} required minLength={2} maxLength={80} placeholder="e.g. Phone Cases" /></label>
          <CategoryPicker label="Put it under (optional)" value={form.parentId} onChange={(id) => setForm((f) => ({ ...f, parentId: id }))} />
          <label className="field"><span>What goes in it</span><textarea rows={2} value={form.description} onChange={set('description')} maxLength={1000} /></label>
          <label className="field"><span>Why you need it</span><textarea rows={2} value={form.reason} onChange={set('reason')} maxLength={1000} placeholder="e.g. I sell many cases and none of the categories fits" /></label>
        </div>
        <div className="modal-actions">
          <button type="button" className="outline-btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="gradient-btn" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button>
        </div>
      </>}
    </form>
  </div>, document.body);
}
