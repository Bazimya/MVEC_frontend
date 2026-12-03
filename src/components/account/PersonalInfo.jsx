import { useState } from 'react';
import Icon from '../Icon';
import Notice from './Notice';
import { useAuth } from '../../context/AuthContext';
import { authApi } from '../../API/auth';
import { extractErrorMessage } from '../../API/client';

const genderLabel = (g) => (g ? g[0].toUpperCase() + g.slice(1) : 'Not specified');

function DetailsForm({ onDone, onCancel }) {
  const { user, setUser, updateUser } = useAuth();
  const [form, setForm] = useState({ fullName: user.fullName, email: user.email, gender: user.gender || '' });
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const emailChanged = form.email.trim().toLowerCase() !== (user.email || '').toLowerCase();
  // A guest never chose a password, so there is none to ask for.
  const needsPassword = emailChanged && user.hasPassword && !user.isGuest;

  const save = async (e) => {
    e.preventDefault();
    const name = form.fullName.trim();
    if (name.length < 2) { setError('Please enter your full name.'); return; }
    if (needsPassword && !password) { setError('Enter your current password to change your email.'); return; }
    setBusy(true);
    setError('');
    try {
      if (emailChanged && !user.isGuest) {
        // The account-settings endpoint asks for the password and marks the new email unverified.
        const res = await authApi.updateAccount({ Fullname: name, email: form.email.trim(), ...(form.gender ? { gender: form.gender } : {}), ...(needsPassword ? { currentPassword: password } : {}) });
        updateUser(res.user);
        // That endpoint can't clear the gender; the profile one can.
        if (!form.gender && user.gender) setUser(await authApi.updateProfile({ gender: '' }));
      } else {
        setUser(await authApi.updateProfile({ Fullname: name, email: form.email.trim(), gender: form.gender }));
      }
      onDone();
    } catch (err) {
      setError(extractErrorMessage(err));
      setBusy(false);
    }
  };

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <form onSubmit={save} noValidate>
      {error && <div className="form-alert error" role="alert">{error}</div>}
      <div className="two-col">
        <label className="field"><span>Full name</span><input name="fullName" value={form.fullName} onChange={set('fullName')} maxLength={120} autoComplete="name" autoFocus /></label>
        <label className="field"><span>Email (optional)</span><input type="email" name="email" value={form.email} onChange={set('email')} autoComplete="email" /></label>
      </div>
      <div className="two-col">
        <label className="field"><span>Gender (optional)</span>
          <select name="gender" value={form.gender} onChange={set('gender')}>
            <option value="">Prefer not to say</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option>
          </select>
        </label>
        {needsPassword && <label className="field"><span>Current password</span><input type="password" name="currentPassword" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></label>}
      </div>
      <p className="acct-hint">Your phone number is your sign-in. Contact support to change it.</p>
      <div className="acct-actions">
        <button type="submit" className="gradient-btn" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
        <button type="button" className="outline-btn" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  );
}

export default function PersonalInfo({ editing, setEditing }) {
  const { user } = useAuth();
  const [notice, setNotice] = useState(null);
  const facts = [
    ['Full name', user.fullName || 'Not added'],
    ['Email', user.email || 'Not added'],
    ['Phone', user.telephone || 'Not added'],
    ['Gender', genderLabel(user.gender)],
  ];

  return (
    <section className="acct-card" id="personal" aria-labelledby="personal-title">
      <header className="acct-card-head">
        <h2 id="personal-title">Personal information</h2>
        {!editing && <button type="button" className="outline-btn compact-btn" onClick={() => { setNotice(null); setEditing(true); }}><Icon name="edit" size={15} /> Edit details</button>}
      </header>
      <Notice notice={notice} />
      {editing
        ? <DetailsForm onCancel={() => setEditing(false)} onDone={() => { setEditing(false); setNotice({ ok: true, text: 'Your details were saved.' }); }} />
        : <dl className="acct-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
    </section>
  );
}
