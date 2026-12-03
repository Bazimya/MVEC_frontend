import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import AccountPanel from './AccountPanel';
import UserAvatar from '../UserAvatar';
import { useAuth } from '../../context/AuthContext';
import useMediaQuery from '../../lib/useMediaQuery';

/**
 * The header avatar and its menu: a dropdown on wide screens, a bottom sheet on
 * phones. Escape, a click outside, moving focus away or changing page closes it.
 */
export default function AccountMenu({ openOrders }) {
  const { user } = useAuth();
  const phone = useMediaQuery('(max-width: 900px)');
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);
  const panel = useRef(null);
  const panelId = useId();

  useEffect(() => { setOpen(false); }, [location.key]);

  useEffect(() => {
    if (!open) return undefined;
    const inside = (node) => trigger.current?.contains(node) || panel.current?.contains(node);
    const onDown = (e) => { if (!inside(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    const onFocus = (e) => { if (!inside(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    document.addEventListener('focusin', onFocus);
    if (phone) panel.current?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('focusin', onFocus);
    };
  }, [open, phone]);

  const menu = (
    <div ref={panel} id={panelId} tabIndex={-1} className={`acct-pop${phone ? ' sheet' : ''}${open ? ' open' : ''}`} role={phone ? 'dialog' : undefined} aria-label="Account menu">
      <AccountPanel openOrders={openOrders} onNavigate={() => setOpen(false)} />
    </div>
  );

  return (
    <div className="acct-wrap">
      <button type="button" ref={trigger} className="acct-trigger" aria-expanded={open} aria-controls={panelId} aria-label="Account menu" onClick={() => setOpen((v) => !v)}>
        <UserAvatar user={user} size={34} />
      </button>
      {/* The header's blur would trap a fixed sheet inside it, so the sheet lives on <body>. */}
      {phone ? createPortal(<><div className={`acct-scrim${open ? ' open' : ''}`} onClick={() => setOpen(false)} />{menu}</>, document.body) : menu}
    </div>
  );
}
