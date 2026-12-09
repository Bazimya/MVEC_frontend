// Admin Team: the Super Admin adds administrators, gives each a role (a template
// or a custom one) and ticks exactly what they may do. Same flow as the seller's
// Team / Staff page: pick a role -> its permissions are ticked -> adjust -> save.
// The server enforces every permission on every request; this page only edits them.
import { useEffect, useMemo, useState } from 'react';
import DashboardLayout from '../../components/DashboardLayout';
import Icon from '../../components/Icon';
import SmartTable from '../../components/SmartTable';
import { adminTeamApi } from '../../API/adminTeam';
import { extractErrorMessage } from '../../API/client';
import { useAuth } from '../../context/AuthContext';
import { PageHead, Loading, Metric, useNotice, dateDMY } from '../seller/shared';
import { useLoader } from '../../lib/useLoader';

const CUSTOM = 'CUSTOM';
const SUPER_ADMIN = 'SUPER_ADMIN';
const DEFAULT_ROLE = 'SUPPORT_AGENT'; // least-privilege template

const ago = (d) => {
  if (!d) return 'Never';
  const m = Math.round((Date.now() - new Date(d).getTime()) / 60000);
  if (m < 5) return 'Online now';
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return m < 10080 ? `${Math.round(m / 1440)} days ago` : dateDMY(d);
};
const when = (d) => new Date(d).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const STATUS = { ACTIVE: ['active', 'Active'], PAUSED: ['warning', 'Paused'], REMOVED: ['danger', 'Removed'] };
const pill = (value) => <em className={`status ${STATUS[value]?.[0] || 'warning'}`}>{STATUS[value]?.[1] || value}</em>;

// ─── permission picker ────────────────────────────────────────────────────────
// Ticking "manage" also ticks the view it needs; unticking a view unticks what depends on it.
function useCatalog(groups) {
  return useMemo(() => {
    const all = groups.flatMap((g) => g.permissions.map((p) => ({ ...p, group: g.key })));
    const requires = Object.fromEntries(all.map((p) => [p.key, p.requires || []]));
    const needs = (key, seen = new Set()) => { (requires[key] || []).forEach((k) => { if (!seen.has(k)) { seen.add(k); needs(k, seen); } }); return seen; };
    const dependents = (key) => all.filter((p) => needs(p.key).has(key)).map((p) => p.key);
    return { all, needs, dependents };
  }, [groups]);
}

function PermissionPicker({ groups, selected, onChange, locked, canGrant, catalog }) {
  const has = (k) => selected.includes(k);
  const toggle = (key, on) => {
    const next = new Set(selected);
    if (on) { next.add(key); catalog.needs(key).forEach((k) => next.add(k)); }
    else { next.delete(key); catalog.dependents(key).forEach((k) => next.delete(k)); }
    onChange([...next]);
  };
  const setGroup = (group, on) => {
    const keys = group.permissions.map((p) => p.key).filter(canGrant);
    const next = new Set(selected);
    keys.forEach((k) => { if (on) { next.add(k); catalog.needs(k).forEach((n) => next.add(n)); } else next.delete(k); });
    if (!on) keys.forEach((k) => catalog.dependents(k).forEach((d) => next.delete(d)));
    onChange([...next]);
  };
  return <div className="perm-groups">
    {groups.map((g) => {
      const keys = g.permissions.map((p) => p.key);
      const count = keys.filter(has).length;
      return <fieldset className="perm-group" key={g.key} disabled={locked}>
        <legend>
          <span>{g.label}</span>
          <small>{count}/{keys.length}</small>
        </legend>
        {!locked && <div className="perm-group-tools">
          <button type="button" className="link-btn" onClick={() => setGroup(g, true)}>Select all</button>
          <button type="button" className="link-btn muted" onClick={() => setGroup(g, false)}>Clear all</button>
        </div>}
        {g.permissions.map((p) => {
          const grantable = canGrant(p.key);
          return <label key={p.key} className={`perm-item${grantable ? '' : ' is-off'}`} title={grantable ? '' : "You can only give access you have yourself."}>
            <input type="checkbox" checked={has(p.key)} disabled={locked || !grantable} onChange={(e) => toggle(p.key, e.target.checked)} />
            <span>{p.label}</span>
          </label>;
        })}
      </fieldset>;
    })}
  </div>;
}

// ─── add / edit a member ──────────────────────────────────────────────────────
function MemberModal({ data, member, onClose, onDone }) {
  const editing = Boolean(member);
  const { groups, roles, viewer } = data;
  const catalog = useCatalog(groups);
  const grantable = (key) => viewer.full || (viewer.permissions.includes(key) && key !== 'admins.manage');
  const roleAllowed = (r) => (r.key === SUPER_ADMIN ? viewer.full : r.permissions.every(grantable));
  const templates = roles.filter((r) => roleAllowed(r) || member?.roleKey === r.key);
  const presetOf = (key) => roles.find((r) => r.key === key)?.permissions || [];

  const firstRole = roles.find((r) => r.key === DEFAULT_ROLE && roleAllowed(r)) || roles.find((r) => r.key !== SUPER_ADMIN && roleAllowed(r));
  const [form, setForm] = useState(() => ({
    name: member?.name || '',
    email: member?.email || '',
    phone: member?.phone || '',
    password: '',
    roleKey: member?.roleKey || firstRole?.key || CUSTOM,
    roleName: member?.roleKey === CUSTOM ? member.roleName : '',
    permissions: member ? member.permissions : presetOf(firstRole?.key),
    currentPassword: '',
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose(); } };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  // Choosing a role fills in its permissions; "Custom" keeps what is ticked so you can start from a template.
  const pickRole = (key) => setForm((f) => ({ ...f, roleKey: key, permissions: key === CUSTOM ? f.permissions : presetOf(key) }));

  const isSuper = form.roleKey === SUPER_ADMIN;
  const sameAsSaved = editing && form.roleKey === member.roleKey && (form.roleKey !== CUSTOM || form.roleName.trim() === (member.roleName || ''))
    && form.permissions.length === member.permissions.length && form.permissions.every((k) => member.permissions.includes(k));
  const needsPassword = !editing || !sameAsSaved;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.name.trim().length < 2) return setError('Enter their full name.');
    if (!editing && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return setError('Enter a valid email address.');
    if (!form.phone.trim()) return setError('Enter a phone number.');
    if (form.roleKey === CUSTOM && form.roleName.trim().length < 2) return setError('Give the custom role a name, for example “Referral Manager”.');
    if (!isSuper && form.permissions.length === 0) return setError('Choose at least one permission.');
    if (!editing && form.password && form.password.length < 8) return setError('A temporary password needs at least 8 characters.');
    if (needsPassword && !form.currentPassword) return setError('Enter your own password to confirm.');
    setBusy(true);
    try {
      const access = { roleKey: form.roleKey, roleName: form.roleKey === CUSTOM ? form.roleName.trim() : undefined, permissions: isSuper ? undefined : form.permissions };
      const res = editing
        ? await adminTeamApi.update(member.id, { name: form.name.trim(), phone: form.phone.trim(), ...(sameAsSaved ? {} : access), ...(needsPassword ? { currentPassword: form.currentPassword } : {}) })
        : await adminTeamApi.add({ name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim(), ...(form.password ? { password: form.password } : {}), ...access, currentPassword: form.currentPassword });
      onDone(res.message);
    } catch (err) { setError(extractErrorMessage(err)); setBusy(false); }
  };

  const roleHelp = roles.find((r) => r.key === form.roleKey)?.help;
  return <div className="modal-backdrop" onMouseDown={() => !busy && onClose()}>
    <form className="modal seller-modal admin-team-modal" role="dialog" aria-label={editing ? 'Edit team member' : 'Add team member'} onMouseDown={(e) => e.stopPropagation()} onSubmit={submit} noValidate>
      <button type="button" className="modal-close" onClick={onClose} aria-label="Close" disabled={busy}>×</button>
      <span className="eyebrow">ADMIN TEAM</span>
      <h2>{editing ? `Edit ${member.name}` : 'Add team member'}</h2>
      <p>{editing ? 'Changes to access apply on their next action; they do not need to sign in again.' : 'Creates a separate administrator login with only the access you choose.'}</p>
      {error && <div className="form-error" role="alert">{error}</div>}

      <div className="seller-form-grid">
        <label className="field"><span>Full name *</span><input value={form.name} onChange={(e) => set('name', e.target.value)} autoFocus /></label>
        <label className="field half"><span>Email {editing ? '' : '*'}</span><input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} disabled={editing} placeholder="name@example.com" />{editing && <small className="tiny">The email is their sign-in and can't be changed here.</small>}</label>
        <label className="field half"><span>Phone *</span><input value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="07xx xxx xxx" /></label>
        {!editing && <label className="field"><span>Temporary password (optional)</span>
          <input type="password" autoComplete="new-password" value={form.password} onChange={(e) => set('password', e.target.value)} placeholder="Leave empty to email set-password instructions" />
          <small className="tiny">With a password you share it securely yourself; without one we email them how to choose their own.</small></label>}

        <label className="field"><span>Role *</span>
          <select value={form.roleKey} onChange={(e) => pickRole(e.target.value)}>
            {templates.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
            <option value={CUSTOM}>Create custom role…</option>
          </select>
          {roleHelp && form.roleKey !== CUSTOM && <small className="tiny">{roleHelp}</small>}
        </label>
        {form.roleKey === CUSTOM && <label className="field"><span>Custom role name *</span>
          <input value={form.roleName} maxLength={60} onChange={(e) => set('roleName', e.target.value)} placeholder="e.g. Referral Manager" />
          <small className="tiny">Pick exactly what this role may do below.</small></label>}
      </div>

      <div className="perm-head">
        <b>What they can do</b>
        <span className="tiny">{isSuper ? 'Everything' : `${form.permissions.length} selected`}</span>
      </div>
      {isSuper && <div className="form-alert warning-note">A Super Admin can do everything, including managing this team and the platform settings. Keep this to very few people.</div>}
      <PermissionPicker groups={groups} selected={isSuper ? catalog.all.map((p) => p.key) : form.permissions} locked={isSuper}
        onChange={(permissions) => set('permissions', permissions)} canGrant={grantable} catalog={catalog} />

      {needsPassword && <label className="field"><span>Your password (to confirm) *</span>
        <input type="password" autoComplete="current-password" value={form.currentPassword} onChange={(e) => set('currentPassword', e.target.value)} />
        <small className="tiny">Changing who can do what always needs your own password.</small></label>}

      <div className="modal-actions">
        <button type="button" className="outline-btn" onClick={onClose} disabled={busy}>Cancel</button>
        <button type="submit" className="gradient-btn" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Add team member'}</button>
      </div>
    </form>
  </div>;
}

// ─── pause / resume / remove / restore ────────────────────────────────────────
const ACTIONS = {
  pause: { title: 'Pause access', verb: 'Pause', body: (n) => `${n} will be locked out of the admin dashboard straight away. Their role and permissions are kept, so you can resume later.`, call: (id, pw) => adminTeamApi.setStatus(id, { active: false, currentPassword: pw }) },
  resume: { title: 'Resume access', verb: 'Resume', body: (n) => `${n} can use the admin dashboard again with the same access as before.`, call: (id, pw) => adminTeamApi.setStatus(id, { active: true, currentPassword: pw }) },
  remove: { title: 'Remove admin access', verb: 'Remove access', body: (n) => `${n} will no longer be able to sign in. What they did stays in the audit log, and you can restore their access later.`, call: (id, pw) => adminTeamApi.setAccess(id, { active: false, currentPassword: pw }) },
  restore: { title: 'Restore admin access', verb: 'Restore access', body: (n) => `${n} can sign in again with the role and permissions they had.`, call: (id, pw) => adminTeamApi.setAccess(id, { active: true, currentPassword: pw }) },
};

function ConfirmModal({ action, member, onClose, onDone }) {
  const cfg = ACTIONS[action];
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    if (!password) return setError('Enter your own password to confirm.');
    setBusy(true); setError('');
    try { onDone((await cfg.call(member.id, password)).message); } catch (err) { setError(extractErrorMessage(err)); setBusy(false); }
  };
  return <div className="modal-backdrop" onMouseDown={() => !busy && onClose()}>
    <form className="modal" role="dialog" aria-label={cfg.title} onMouseDown={(e) => e.stopPropagation()} onSubmit={submit} noValidate>
      <button type="button" className="modal-close" onClick={onClose} aria-label="Close" disabled={busy}>×</button>
      <h2>{cfg.title}</h2>
      <p>{cfg.body(member.name)}</p>
      <label className="field"><span>Your password (to confirm)</span><input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus /></label>
      {error && <div className="form-alert error" role="alert">{error}</div>}
      <div className="modal-actions">
        <button type="button" className="outline-btn" onClick={onClose} disabled={busy}>Cancel</button>
        <button type="submit" className={action === 'remove' ? 'danger-btn' : 'gradient-btn'} disabled={busy}>{busy ? 'Saving…' : cfg.verb}</button>
      </div>
    </form>
  </div>;
}

// ─── the page ─────────────────────────────────────────────────────────────────
export default function AdminTeam() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useLoader(['admin', 'team'], () => adminTeamApi.getAll());
  const [tab, setTab] = useState('MEMBERS');
  const [modal, setModal] = useState(null); // { kind: 'member', row? } | { kind: 'confirm', action, row }
  const [activityFor, setActivityFor] = useState('');
  const notice = useNotice();
  const activity = useLoader(['admin', 'team', 'activity', tab, activityFor], () => (tab === 'ACTIVITY' ? adminTeamApi.activity({ memberId: activityFor || undefined, limit: 100 }) : Promise.resolve(null)));

  const members = useMemo(() => data?.members || [], [data]);
  const groups = useMemo(() => data?.groups || [], [data]);
  const viewer = data?.viewer;
  const groupOf = useMemo(() => Object.fromEntries(groups.flatMap((g) => g.permissions.map((p) => [p.key, g.label]))), [groups]);
  const sections = (m) => (m.full ? ['Everything'] : [...new Set(m.permissions.map((k) => groupOf[k]).filter(Boolean))]);

  const stats = useMemo(() => ({
    active: members.filter((m) => m.status === 'ACTIVE').length,
    full: members.filter((m) => m.full && m.status === 'ACTIVE').length,
    off: members.filter((m) => m.status !== 'ACTIVE').length,
  }), [members]);

  const isSelf = (r) => r.id === viewer?.id || r.id === user?.id;
  // A delegated manager can't touch Super Admins (the server refuses too).
  const canTouch = (r) => !isSelf(r) && (viewer?.full || !r.full);
  const done = (message) => { setModal(null); notice.success(message); reload(); };

  const rows = members.map((m) => ({ ...m, role: m.roleName, status_key: m.status }));
  // Their last activity, shown under the status. Older admins (no role row) are only tracked through the audit log.
  const lastSeen = (r) => {
    if (isSelf(r)) return 'Online now';
    if (!r.lastActiveAt) return r.legacy ? 'Activity not tracked' : 'Not active yet';
    const when = ago(r.lastActiveAt);
    return when === 'Online now' ? when : `Last active ${when}`;
  };
  const columns = [
    { key: 'name', label: 'Member', render: (r) => <div><b>{r.name}</b>{isSelf(r) && <small className="tiny"> (you)</small>}<small className="tiny seller-block">{[r.email, r.phone].filter(Boolean).join(' · ')}</small></div> },
    { key: 'role', label: 'Role', render: (r) => <div><b>{r.roleName}</b>{r.roleKey === CUSTOM && <small className="tiny seller-block">Custom role</small>}{r.customized && <small className="tiny seller-block">Adjusted from template</small>}{r.legacy && <small className="tiny seller-block">Existing administrator</small>}</div> },
    { key: 'access', label: 'Permitted sections', render: (r) => <div className="team-access">{sections(r).map((s) => <span key={s}>{s}</span>)}{!r.full && <small className="tiny">{r.permissions.length} permissions</small>}</div> },
    { key: 'status_key', label: 'Status', render: (r) => <div>{pill(r.status)}<small className="tiny seller-block">{lastSeen(r)}</small></div> },
  ];
  const icon = (title, name, onClick) => <button type="button" title={title} aria-label={title} onClick={onClick}><Icon name={name} /></button>;
  const actions = (r) => (!canTouch(r) ? null : <span className="row-actions">
    {r.status !== 'REMOVED' && icon('Edit role and permissions', 'edit', () => setModal({ kind: 'member', row: r }))}
    {r.status === 'ACTIVE' && icon('Pause access', 'lock', () => setModal({ kind: 'confirm', action: 'pause', row: r }))}
    {r.status === 'PAUSED' && icon('Resume access', 'check', () => setModal({ kind: 'confirm', action: 'resume', row: r }))}
    {r.status !== 'REMOVED'
      ? icon('Remove admin access', 'trash', () => setModal({ kind: 'confirm', action: 'remove', row: r }))
      : icon('Restore admin access', 'shield', () => setModal({ kind: 'confirm', action: 'restore', row: r }))}
  </span>);

  return <DashboardLayout admin>
    <PageHead eyebrow="ADMIN CONTROL" title="Admin team" desc="Give each team member their own login and exactly the access their job needs. Every change is logged."
      action={<button type="button" className="gradient-btn" disabled={!data} onClick={() => setModal({ kind: 'member' })}><Icon name="plus" /> Add team member</button>} />
    {notice.banner}
    {loading && !data && <Loading />}
    {error && <div className="form-error">{error}</div>}
    {data && <>
      <div className="metric-grid">
        <Metric label="Team members" value={members.length} icon="users" sub="Everyone with an admin login" />
        <Metric label="Active" value={stats.active} icon="check" sub="Can use the dashboard" />
        <Metric label="Super Admins" value={stats.full} icon="shield" sub="Full access (keep this small)" />
        <Metric label="Paused or removed" value={stats.off} icon="lock" sub="Locked out for now" />
      </div>

      <div className="data-card">
        <div className="seller-view-tabs" role="tablist" aria-label="Admin team">
          {[['MEMBERS', `Members`, members.length], ['ROLES', 'Roles & access'], ['ACTIVITY', 'Activity']].map(([k, label, n]) =>
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>{label}{n !== undefined && <small> {n}</small>}</button>)}
        </div>

        {tab === 'MEMBERS' && <SmartTable columns={columns} rows={rows} rowKey={(r) => r.id} actions={actions} searchPlaceholder="Search team…" exportName="admin-team" empty="No team members yet." />}

        {tab === 'ROLES' && <div className="role-cards">
          {data.roles.map((r) => <div className="role-card" key={r.key}>
            <b>{r.label}</b>
            <p>{r.help}</p>
            <div className="team-access">{r.key === SUPER_ADMIN ? <span>Everything</span> : [...new Set(r.permissions.map((k) => groupOf[k]))].map((s) => <span key={s}>{s}</span>)}</div>
            <small className="tiny">{r.key === SUPER_ADMIN ? 'All permissions' : `${r.permissions.length} permissions`} · {members.filter((m) => m.roleKey === r.key).length} member(s)</small>
          </div>)}
          <div className="role-card is-custom">
            <b>Custom role</b>
            <p>Name a role yourself, for example “Referral Manager”, and tick exactly what it may do. Choose “Create custom role…” when adding or editing a member.</p>
            <small className="tiny">{members.filter((m) => m.roleKey === CUSTOM).length} member(s)</small>
          </div>
        </div>}

        {tab === 'ACTIVITY' && <>
          <div className="smart-table-tools">
            <select className="table-filter-select" value={activityFor} onChange={(e) => setActivityFor(e.target.value)} aria-label="Team member">
              <option value="">All team members</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          {activity.loading && <Loading />}
          {activity.error && <div className="form-error">{activity.error}</div>}
          {activity.data?.activity?.length === 0 && <p className="tiny">No changes by administrators yet.</p>}
          {(activity.data?.activity || []).map((a) => <div className="activity-row" key={a.id}>
            <div><b>{a.action}</b><small>{a.name}</small></div>
            <small className="tiny">{when(a.at)}</small>
          </div>)}
        </>}
      </div>

      <div className="verified-box"><b>How admin access works</b>
        <p>Pick a role and its permissions are ticked for you; adjust any of them, or create a custom role. The server checks every request, so a team member can't open a page or call an action their role doesn't include, even by typing its address. Pausing or removing someone takes effect immediately. Only a Super Admin can make Super Admins, and there is always at least one.</p></div>
    </>}

    {modal?.kind === 'member' && data && <MemberModal data={data} member={modal.row} onClose={() => setModal(null)} onDone={done} />}
    {modal?.kind === 'confirm' && <ConfirmModal action={modal.action} member={modal.row} onClose={() => setModal(null)} onDone={done} />}
  </DashboardLayout>;
}
