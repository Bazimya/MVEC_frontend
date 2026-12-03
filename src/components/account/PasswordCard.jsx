import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../Icon';
import Notice from './Notice';
import { useAuth } from '../../context/AuthContext';
import { authApi } from '../../API/auth';
import { extractErrorMessage } from '../../API/client';
import { formatDate } from '../../utils/format';

const EMPTY = { currentPassword: '', newPassword: '', confirm: '' };

function PasswordForm({ first, onDone, onCancel }) {
  const { updateUser, replaceToken } = useAuth();
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (!first && !form.currentPassword) { setError('Enter your current password.'); return; }
    if (form.newPassword.length < 8) { setError('Your new password must be at least 8 characters.'); return; }
    if (form.newPassword !== form.confirm) { setError('The new passwords do not match.'); return; }
    setBusy(true);
    setError('');
    try {
      const res = await authApi.changePassword({ currentPassword: first ? undefined : form.currentPassword, newPassword: form.newPassword });
      // Other devices are signed out; keep this one signed in with the new token.
      replaceToken(res.token);
      updateUser({ hasPassword: true, lastPasswordChangeAt: res.lastPasswordChangeAt });
      onDone(res.message || 'Password updated.');
    } catch (err) {
      setError(extractErrorMessage(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      {error && <div className="form-alert error" role="alert">{error}</div>}
      {!first && <label className="field"><span>Current password</span><input type="password" name="currentPassword" autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} autoFocus /></label>}
      <div className="two-col">
        <label className="field"><span>New password</span><input type="password" name="newPassword" autoComplete="new-password" value={form.newPassword} onChange={set('newPassword')} autoFocus={first} /></label>
        <label className="field"><span>Confirm new password</span><input type="password" name="confirm" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} /></label>
      </div>
      <div className="acct-actions">
        <button type="submit" className="gradient-btn" disabled={busy}>{busy ? 'Updating…' : first ? 'Set password' : 'Update password'}</button>
        <button type="button" className="outline-btn" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
      {!first && <p className="acct-hint">Forgot your current password? <Link to="/forgot-password">Reset it</Link>.</p>}
    </form>
  );
}

export default function PasswordCard() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState(null);
  const guest = user.isGuest;
  const first = !user.hasPassword;

  const status = guest
    ? 'You checked out as a guest, so no password is set yet.'
    : first ? 'You sign in with Google. No password is set.'
      : user.lastPasswordChangeAt ? `Last changed ${formatDate(user.lastPasswordChangeAt)}` : '••••••••';

  return (
    <section className="acct-card" aria-labelledby="security-title">
      <header className="acct-card-head"><h2 id="security-title">Security</h2></header>
      <Notice notice={notice} />
      <div className="acct-row">
        <span className="acct-row-icon"><Icon name="lock" /></span>
        <div className="acct-row-body"><b>Password</b><small>{status}</small></div>
        {guest
          // A guest's password is random and unknown to them: the reset code is how they choose one.
          ? <Link className="outline-btn compact-btn" to="/forgot-password">Set a password</Link>
          : !open && <button type="button" className="outline-btn compact-btn" onClick={() => { setNotice(null); setOpen(true); }}><Icon name="lock" size={15} /> {first ? 'Set password' : 'Change password'}</button>}
      </div>
      {open && !guest && <div className="acct-reveal"><PasswordForm first={first} onCancel={() => setOpen(false)} onDone={(text) => { setOpen(false); setNotice({ ok: true, text }); }} /></div>}
    </section>
  );
}
