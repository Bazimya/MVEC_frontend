import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Chevron } from './CategoriesMenu';

/** Header "Explore": the less-used destinations, kept one click away. Behaves like Categories. */
export default function ExploreMenu({ links }) {
  const [open, setOpen] = useState(false);
  const { pathname, key } = useLocation();
  const wrap = useRef(null);
  const timer = useRef(null);
  const panelId = useId();
  const isHere = (to) => pathname === to || pathname.startsWith(`${to}/`);
  const active = links.some(([to]) => isHere(to));

  useEffect(() => { setOpen(false); }, [key]);
  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', esc); };
  }, [open]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const hover = (on) => (e) => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(on), on ? 60 : 160);
  };
  // A mouse click right after hovering must not close what the hover just opened.
  const toggle = (e) => {
    clearTimeout(timer.current);
    setOpen((v) => (e.nativeEvent.pointerType === 'mouse' ? true : !v));
  };

  return (
    <div className="explore-wrap" ref={wrap} onPointerEnter={hover(true)} onPointerLeave={hover(false)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <button type="button" className={'cats-btn' + (active ? ' is-active' : '')} aria-expanded={open} aria-controls={panelId} onClick={toggle}>
        Explore <Chevron open={open} />
      </button>
      {open && (
        <div className="explore-panel" id={panelId}>
          {links.map(([to, label]) => <Link key={to} to={to} className={isHere(to) ? 'active' : undefined} aria-current={isHere(to) ? 'page' : undefined} onClick={() => setOpen(false)}>{label}</Link>)}
        </div>
      )}
    </div>
  );
}
