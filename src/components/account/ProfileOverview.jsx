import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../Icon';
import UserAvatar from '../UserAvatar';
import Notice from './Notice';
import { useAuth } from '../../context/AuthContext';
import { authApi } from '../../API/auth';
import { extractErrorMessage } from '../../API/client';
import { accountType } from '../../data/accountMenu';
import useSignOut from '../../lib/useSignOut';

// The same limits the server applies to profile photos.
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PHOTO_BYTES = 3 * 1024 * 1024;

const QUICK_LINKS = [
  ['/orders', 'Order history', 'receipt'],
  ['/wishlist', 'Wishlist', 'heart'],
  ['/profile#addresses', 'Saved addresses', 'pin'],
  ['/account/returns', 'Returns', 'box'],
  ['/buyer/refunds', 'Refunds & problems', 'wallet'],
  ['/account/settings', 'Settings', 'settings'],
];

/** The profile page's left column: who you are, and shortcuts. */
export default function ProfileOverview({ onEdit }) {
  const { user, updateUser } = useAuth();
  const signOut = useSignOut();
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  const change = async (action, success) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await action();
      updateUser({ avatarUrl: res.avatarUrl || '' });
      setNotice({ ok: true, text: success });
    } catch (err) {
      setNotice({ ok: false, text: extractErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const upload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) { setNotice({ ok: false, text: 'Choose a JPEG, PNG or WEBP photo.' }); return; }
    if (file.size > MAX_PHOTO_BYTES) { setNotice({ ok: false, text: 'Your photo must be 3 MB or smaller.' }); return; }
    change(() => authApi.uploadAvatar(file), 'Profile photo updated.');
  };

  return (
    <aside className="acct-side">
      <section className="acct-card acct-id" aria-label="Profile overview">
        <button type="button" className="acct-photo" onClick={() => input.current?.click()} disabled={busy} aria-label={user.avatarUrl ? 'Change profile photo' : 'Add a profile photo'}>
          <UserAvatar user={user} size={108} />
          <i aria-hidden="true"><Icon name="camera" size={16} /></i>
        </button>
        <input ref={input} type="file" accept={PHOTO_TYPES.join(',')} hidden onChange={upload} />
        <div className="acct-photo-actions">
          <button type="button" className="link-btn" onClick={() => input.current?.click()} disabled={busy}>{busy ? 'Saving…' : user.avatarUrl ? 'Change photo' : 'Add photo'}</button>
          {user.avatarUrl && <button type="button" className="link-btn muted" disabled={busy} onClick={() => change(() => authApi.removeAvatar(), 'Photo removed.')}>Remove</button>}
        </div>
        <b className="acct-name">{user.fullName || 'Your name'}</b>
        <span className="acct-chip">{accountType(user)} account</span>
        <Notice notice={notice} />
        <button type="button" className="gradient-btn acct-edit" onClick={onEdit}><Icon name="edit" size={16} /> Edit profile</button>
        <ul className="acct-contacts">
          <li>
            <Icon name="mail" size={17} />
            <span>{user.email || 'No email added'}</span>
            {user.email && <em className={`acct-chip ${user.emailVerified ? 'good' : 'plain'}`}>{user.emailVerified ? 'Verified' : 'Not verified'}</em>}
          </li>
          <li>
            <Icon name="phone" size={17} />
            <span>{user.telephone || 'No phone number'}</span>
          </li>
        </ul>
      </section>

      <nav className="acct-card acct-quick" aria-labelledby="quick-links">
        <h2 id="quick-links">Quick links</h2>
        <ul>
          {QUICK_LINKS.map(([to, label, icon]) => (
            <li key={to}><Link to={to}><Icon name={icon} size={18} /><span>{label}</span><Icon name="right" size={16} /></Link></li>
          ))}
          <li><button type="button" onClick={signOut}><Icon name="logout" size={18} /><span>Sign out</span></button></li>
        </ul>
      </nav>
    </aside>
  );
}
