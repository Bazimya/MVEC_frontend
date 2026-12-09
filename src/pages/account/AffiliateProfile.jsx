// The affiliate's profile, built like the Admin, Vendor and Supplier profiles
// (AccountSettings): the shared header with photo and name, side tabs, and
// cards. Everything shown comes from the affiliate API; nothing is made up.
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Icon from '../../components/Icon';
import ProfileHeader from '../../components/account/ProfileHeader';
import { Facts } from '../../components/account/RoleDetails';
import { SecurityTab } from './AccountSettings';
import { useAuth } from '../../context/AuthContext';
import { affiliatesApi } from '../../API/affiliates';
import { extractErrorMessage } from '../../API/client';
import { useLoader } from '../../lib/useLoader';
import { PageHead, StatusPill, Loading, dateDMY, useNotice } from '../seller/shared';

const OVERVIEW_KEY = ['affiliate-overview']; // shared with the dashboard, so the numbers always agree
const TABS = [['profile', 'Profile', 'user'], ['security', 'Sign-in & security', 'shield']];
const METHOD = { MTN_MOMO: 'MTN MoMo', AIRTEL_MONEY: 'Airtel Money', BANK_TRANSFER: 'Bank transfer' };
const VERIFICATION = { VERIFIED: 'Verified', PENDING: 'Waiting for review', REJECTED: 'Changes requested', UNVERIFIED: 'Not verified yet' };
const money = (n) => `${new Intl.NumberFormat('en-RW').format(Math.round(Number(n) || 0))} RWF`;

async function copyText(text) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  const el = document.createElement('textarea');
  el.value = text;
  document.body.appendChild(el);
  el.select();
  document.execCommand('copy');
  el.remove();
  return undefined;
}

function ReferralCard({ profile, notice }) {
  const copy = async (text, what) => {
    try { await copyText(text); notice.success(`${what} copied.`); } catch { notice.fail('Could not copy. Select it and copy by hand.'); }
  };
  return <section className="data-card account-card" aria-labelledby="ref-title">
    <div className="data-card-head"><div><h3 id="ref-title">Your referral link</h3><span>Your personal code and a link to the shop that carries it</span></div></div>
    <div className="aff-ref">
      <div><small>Referral code</small><b>{profile.referralCode || '—'}</b></div>
      <button type="button" className="outline-btn compact-btn" disabled={!profile.referralCode} onClick={() => copy(profile.referralCode, 'Code')}><Icon name="copy" size={15} /> Copy code</button>
    </div>
    <div className="aff-ref">
      <div><small>Link</small><b className="aff-url">{profile.referralUrl || '—'}</b></div>
      <button type="button" className="gradient-btn compact-btn" disabled={!profile.referralUrl} onClick={() => copy(profile.referralUrl, 'Link')}><Icon name="copy" size={15} /> Copy link</button>
    </div>
    <p className="tiny">Want a link for one product? <Link to="/affiliate/products">Promote a product</Link> or see <Link to="/affiliate/links">your links</Link>.</p>
  </section>;
}

function Figures({ profile }) {
  const overview = useLoader(OVERVIEW_KEY, affiliatesApi.getOverview);
  const w = profile.wallet || {};
  const o = overview.data;
  // "…" while loading and "—" when the request failed, so a failure is never read as a real 0.
  const stat = (v) => (overview.loading ? '…' : o ? v : '—');
  return <section className="data-card account-card" aria-labelledby="aff-earn">
    <div className="data-card-head"><div><h3 id="aff-earn">Earnings</h3><span>Your wallet at a glance</span></div><Link className="outline-btn compact-btn" to="/affiliate/wallet">Open wallet</Link></div>
    <div className="trend-figures aff-figures">
      <div><span>Total earned</span><b>{money(w.totalEarned)}</b><small>Everything you have earned</small></div>
      <div><span>Available</span><b>{money(w.availableBalance)}</b><small>Withdraw from {money(w.minimumPayout)}</small></div>
      <div><span>Pending</span><b>{money(w.pendingBalance)}</b><small>Waiting for delivery</small></div>
      <div><span>Withdrawn</span><b>{money(w.totalWithdrawn)}</b><small>{w.lastPayoutAt ? `Last on ${dateDMY(w.lastPayoutAt)}` : 'Nothing withdrawn yet'}</small></div>
    </div>
    <div className="trend-figures aff-figures aff-activity">
      <div><span>Links</span><b>{stat(o?.links?.total)}</b><small>Created so far</small></div>
      <div><span>Clicks</span><b>{stat(o?.clicks)}</b><small>On your links</small></div>
      <div><span>Orders referred</span><b>{stat(o?.attributedOrders)}</b><small>Bought through your links</small></div>
    </div>
  </section>;
}

function AccountFacts({ profile }) {
  const payoutTo = [METHOD[profile.paymentMethod] || profile.paymentMethod, profile.accountNumber].filter(Boolean).join(' · ');
  return <section className="data-card account-card" aria-labelledby="aff-account">
    <div className="data-card-head"><div><h3 id="aff-account">Affiliate account</h3><span>Details managed by Ikiguzi</span></div><StatusPill value={profile.status} /></div>
    {profile.verificationStatus === 'REJECTED' && profile.verificationNote && <div className="verified-box"><b>Changes requested</b><p>{profile.verificationNote}</p></div>}
    <Facts rows={[
      ['Verification', VERIFICATION[profile.verificationStatus] || profile.verificationStatus],
      ['Country', profile.country],
      ['Paid out to', payoutTo],
      ['Member since', profile.createdAt && dateDMY(profile.createdAt)],
    ]} />
    <p className="tiny">Withdrawals are requested on <Link to="/affiliate/withdrawals">Withdrawals</Link>. Addresses and preferences are in <Link to="/account/settings#addresses">Settings</Link>.</p>
  </section>;
}

function DetailsForm({ profile, notice, onSaved }) {
  const { refresh } = useAuth();
  const initial = { fullName: profile.Fullname || '', phone: profile.phone || '', email: profile.email || '', displayName: profile.displayName || '', website: profile.website || '', bio: profile.bio || '' };
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);

  const save = async (e) => {
    e.preventDefault();
    setError('');
    if (form.fullName.trim().length < 2) return setError('Full name is required.');
    if (!form.phone.trim()) return setError('Phone number is required.');
    setBusy(true);
    try {
      await affiliatesApi.updateProfile({ fullName: form.fullName.trim(), phone: form.phone.trim(), email: form.email.trim(), displayName: form.displayName, bio: form.bio, website: form.website });
      await refresh?.();
      await onSaved?.();
      notice.success('Profile updated.');
    } catch (err) { setError(extractErrorMessage(err)); } finally { setBusy(false); }
  };

  return <form className="data-card account-card" onSubmit={save}>
    <div className="data-card-head"><div><h3>Personal details</h3><span>How you appear to Ikiguzi and on your public name</span></div></div>
    {error && <div className="form-error" role="alert">{error}</div>}
    <div className="seller-form-grid">
      <label className="field"><span>Full name *</span><input value={form.fullName} onChange={set('fullName')} required minLength={2} /></label>
      <label className="field half"><span>Phone *</span><input value={form.phone} onChange={set('phone')} placeholder="07xx xxx xxx" required /></label>
      <label className="field half"><span>Email</span><input type="email" value={form.email} onChange={set('email')} placeholder="you@example.com" /></label>
      <label className="field half"><span>Public display name</span><input value={form.displayName} onChange={set('displayName')} /></label>
      <label className="field half"><span>Website</span><input value={form.website} onChange={set('website')} placeholder="https://" /></label>
      <label className="field"><span>Bio</span><textarea rows={3} value={form.bio} onChange={set('bio')} /></label>
    </div>
    <div className="account-actions">
      <button type="button" className="outline-btn" disabled={!dirty || busy} onClick={() => { setForm(initial); setError(''); }}>Discard</button>
      <button type="submit" className="gradient-btn" disabled={!dirty || busy}>{busy ? 'Saving…' : 'Save changes'}</button>
    </div>
  </form>;
}

export default function AffiliateProfile() {
  const notice = useNotice();
  const { hash, key } = useLocation();
  const [tab, setTab] = useState(() => (TABS.some(([k]) => k === hash.slice(1)) ? hash.slice(1) : 'profile'));
  const profile = useLoader(['affiliate-profile'], affiliatesApi.getProfile);

  // A link to #security while this page is open switches the tab too.
  useEffect(() => {
    const wanted = hash.slice(1);
    if (TABS.some(([k]) => k === wanted)) setTab(wanted);
  }, [hash, key]);
  const pick = (k) => { setTab(k); try { window.history.replaceState(null, '', `#${k}`); } catch { /* ignore */ } };
  const p = profile.data;

  return <>
    <PageHead eyebrow="AFFILIATE PORTAL" title="Profile" desc="Your details, referral link and how you sign in. Changes save here without leaving the page." />
    {notice.banner}
    <ProfileHeader notify={notice}>
      {p?.referralUrl && <button type="button" className="gradient-btn" onClick={() => copyText(p.referralUrl).then(() => notice.success('Link copied.'), () => notice.fail('Could not copy.'))}><Icon name="copy" size={15} /> Copy my link</button>}
      <Link className="outline-btn" to="/account/settings#addresses"><Icon name="pin" size={15} /> Addresses</Link>
    </ProfileHeader>
    <div className="account-shell">
      <aside className="account-side data-card">
        <nav className="account-tabs" role="tablist" aria-label="Profile">
          {TABS.map(([k, label, icon]) => <button type="button" role="tab" key={k} aria-selected={tab === k} className={tab === k ? 'active' : ''} onClick={() => pick(k)}><Icon name={icon} size={16} />{label}</button>)}
        </nav>
      </aside>
      <section className="account-main">
        {tab === 'security' && <SecurityTab notice={notice} />}
        {tab === 'profile' && <>
          {profile.error && <div className="form-error">{profile.error}</div>}
          {profile.loading && !p && <Loading />}
          {p && <>
            <Figures profile={p} />
            <ReferralCard profile={p} notice={notice} />
            <DetailsForm key={p.id} profile={p} notice={notice} onSaved={profile.reload} />
            <AccountFacts profile={p} />
          </>}
        </>}
      </section>
    </div>
  </>;
}
