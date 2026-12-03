import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Icon from './Icon';
import { notificationsApi } from '../API/notifications';
import { getSocket } from '../services/socket';
import { isMuted, setMuted, playChime } from '../lib/notificationSound';

/**
 * The bell. A new notification (pushed over the existing socket, with a 30 s poll as the
 * fallback) tilts it gently, plays one short chime and shows the unread count. The tilt stops
 * once the person opens their notifications. Sound can be muted: notifications still arrive.
 */
export default function NotificationBell({ to, className = 'dashboard-bell', badgeClass = 'bell-badge', badgeTag: Badge = 'span', hideOnSmall = false }) {
  const [unread, setUnread] = useState(0);
  const [ringing, setRinging] = useState(false);
  const [muted, setMutedState] = useState(isMuted());
  const seen = useRef(new Set());
  const first = useRef(true);
  const { pathname } = useLocation();
  const onPage = pathname.endsWith('/notifications');

  const load = useCallback(() => notificationsApi.getAll({ limit: 1 }).then((d) => {
    const count = d.unreadCount || 0;
    setUnread((before) => {
      // The poll found more unread than we knew of (the socket was down): treat it as new.
      if (!first.current && count > before) { setRinging(true); playChime(); }
      return count;
    });
    first.current = false;
    if (!count) setRinging(false);
  }).catch(() => {}), []);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;
    const onNew = (n) => {
      if (n?.id) { if (seen.current.has(n.id)) return; seen.current.add(n.id); }
      setUnread((c) => c + 1);
      setRinging(true);
      playChime();
    };
    socket.on('notification', onNew);
    return () => socket.off('notification', onNew);
  }, []);

  // Looking at the notifications is acknowledging them.
  useEffect(() => { if (onPage) setRinging(false); }, [onPage, unread]);

  const toggleSound = (e) => {
    e.preventDefault(); e.stopPropagation();
    const next = !muted;
    setMuted(next); setMutedState(next);
    if (!next) playChime(); // a click is the gesture the browser needs; this is also the preview
  };

  return (
    <span className={`bell-wrap${hideOnSmall ? ' site-hide-sm' : ''}`}>
      <Link className={`${className}${ringing ? ' bell-ring' : ''}`} to={to} onClick={() => setRinging(false)} aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}>
        <Icon name="bell" />
        {unread > 0 && <Badge className={badgeClass || undefined}>{unread > 9 ? '9+' : unread}</Badge>}
      </Link>
      <button type="button" className="bell-sound" onClick={toggleSound} aria-pressed={muted} aria-label={muted ? 'Turn notification sound on' : 'Mute notification sound'} title={muted ? 'Sound off: tap to turn on' : 'Sound on: tap to mute'}>
        {muted ? '🔕' : '🔔'}
      </button>
    </span>
  );
}
