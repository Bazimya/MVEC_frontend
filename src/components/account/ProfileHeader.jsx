import { useRef, useState } from 'react';
import Icon from '../Icon';
import UserAvatar from '../UserAvatar';
import { useAuth } from '../../context/AuthContext';
import { authApi } from '../../API/auth';
import { accountType } from '../../data/accountMenu';
import { formatDate } from '../../utils/format';

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PHOTO_BYTES = 3 * 1024 * 1024; // the server's limit
const VERIFICATION = { VERIFIED: ['Verified business', 'good'], PENDING: ['Waiting for review', 'plain'], REJECTED: ['Changes requested', 'plain'], UNVERIFIED: ['Not verified yet', 'plain'] };

/** The top of every portal profile: photo, name, account type and the main actions. */
export default function ProfileHeader({ notify, children }) {
  const { user, updateUser } = useAuth();
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const seller = ['vendor', 'supplier'].includes(user.role) && !user.isStaff;
  const verification = seller ? VERIFICATION[user.verificationStatus] : null;

  const change = async (action, message) => {
    setBusy(true);
    try {
      const res = await action();
      updateUser({ avatarUrl: res.avatarUrl || '' });
      notify?.success(res.message || message);
    } catch (err) {
      notify?.fail(err);
    } finally {
      setBusy(false);
    }
  };
  const upload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) { notify?.fail('Choose a JPEG, PNG or WEBP photo.'); return; }
    if (file.size > MAX_PHOTO_BYTES) { notify?.fail('Your photo must be 3 MB or smaller.'); return; }
    change(() => authApi.uploadAvatar(file), 'Photo updated.');
  };

  return (
    <header className="prof-header data-card">
      <div className="prof-cover" aria-hidden="true" />
      <div className="prof-top">
        <button type="button" className="prof-photo" onClick={() => input.current?.click()} disabled={busy} aria-label={user.avatarUrl ? 'Change profile photo' : 'Add a profile photo'}>
          <UserAvatar user={user} size={96} />
          <i aria-hidden="true"><Icon name="camera" size={15} /></i>
        </button>
        <input ref={input} type="file" accept={PHOTO_TYPES.join(',')} hidden onChange={upload} />
        <div className="prof-who">
          <h2>{user.fullName || 'Your name'}</h2>
          <div className="prof-chips">
            <span className="acct-chip">{accountType(user)}</span>
            {verification && <span className={`acct-chip ${verification[1]}`}>{verification[0]}</span>}
            {user.createdAt && <span className="prof-since">Member since {formatDate(user.createdAt)}</span>}
          </div>
          <div className="prof-photo-actions">
            <button type="button" className="link-btn" onClick={() => input.current?.click()} disabled={busy}>{busy ? 'Saving…' : user.avatarUrl ? 'Change photo' : 'Add photo'}</button>
            {user.avatarUrl && <button type="button" className="link-btn muted" disabled={busy} onClick={() => change(() => authApi.removeAvatar(), 'Photo removed.')}>Remove</button>}
          </div>
        </div>
        {children && <div className="prof-actions">{children}</div>}
      </div>
    </header>
  );
}
