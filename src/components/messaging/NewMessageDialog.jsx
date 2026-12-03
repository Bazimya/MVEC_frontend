import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../Icon';
import UserAvatar from '../UserAvatar';
import { conversationsApi } from '../../API/conversations';
import { extractErrorMessage } from '../../API/client';
import { avatarFor, directoryTypes, nameOf, ROLE_NAME } from './people';

/** "New message": search the people this account may message and pick one. */
export default function NewMessageDialog({ user, onPick, onClose }) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [state, setState] = useState({ loading: true, people: [], error: '' });
  const [picking, setPicking] = useState('');
  const dialog = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const before = document.activeElement;
    const onKey = (e) => {
      if (e.key === 'Escape') { close.current(); return; }
      if (e.key !== 'Tab') return;
      const items = [...dialog.current.querySelectorAll('button:not(:disabled), input')];
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); before?.focus?.(); };
  }, []);

  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: '' }));
    const timer = setTimeout(() => {
      conversationsApi.searchContacts({ q: query.trim(), type, browse: 1 })
        .then((res) => alive && setState({ loading: false, people: res.contacts, error: '' }))
        .catch((err) => alive && setState({ loading: false, people: [], error: extractErrorMessage(err) }));
    }, query ? 250 : 0);
    return () => { alive = false; clearTimeout(timer); };
  }, [query, type]);

  const pick = async (person) => {
    setPicking(person.id);
    try {
      await onPick(person);
    } catch (err) {
      setPicking('');
      setState((s) => ({ ...s, error: extractErrorMessage(err) }));
    }
  };

  const limited = user.role !== 'super_admin' && (type === 'buyer' || type === 'delivery');

  return createPortal(
    <div className="msg-dialog-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="msg-dialog" role="dialog" aria-modal="true" aria-labelledby="new-message-title" ref={dialog}>
        <header>
          <h2 id="new-message-title">New message</h2>
          <button type="button" onClick={onClose} aria-label="Close"><Icon name="close" size={18} /></button>
        </header>
        <label className="msg-search">
          <Icon name="search" size={16} />
          <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or business" aria-label="Search people" />
        </label>
        <div className="msg-filters" role="group" aria-label="Kind of account">
          {directoryTypes(user).map(([key, label]) => <button type="button" key={key || 'all'} className={type === key ? 'on' : ''} aria-pressed={type === key} onClick={() => setType(key)}>{label}</button>)}
        </div>
        <div className="msg-results" aria-busy={state.loading}>
          {state.error && <div className="form-error" role="alert">{state.error}</div>}
          {state.loading && <div className="msg-center"><i className="dash-spinner" aria-hidden="true" /><span>Searching…</span></div>}
          {!state.loading && !state.error && !state.people.length && (
            <div className="msg-center"><b>No one to show</b><span>{limited ? 'Buyers and delivery people appear here once you share an order with them.' : 'Try a different name.'}</span></div>
          )}
          {!state.loading && state.people.map((p) => (
            <button type="button" key={p.id} className="msg-item" onClick={() => pick(p)} disabled={Boolean(picking)}>
              <UserAvatar user={avatarFor(p, user.role)} size={40} />
              <div>
                <span className="msg-line"><b>{nameOf(p, user.role)}</b></span>
                <small>{ROLE_NAME[p.role] || 'Account'}{['vendor', 'supplier'].includes(p.role) && p.fullName && p.fullName !== p.companyName ? ` · ${p.fullName}` : ''}</small>
              </div>
              <span className="msg-go">{picking === p.id ? 'Opening…' : 'Message'}</span>
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
