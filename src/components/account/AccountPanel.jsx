import { Link, useLocation } from 'react-router-dom';
import Icon from '../Icon';
import UserAvatar from '../UserAvatar';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { accountLinks, accountType, dashboardLinks, isLinkActive } from '../../data/accountMenu';
import useSignOut from '../../lib/useSignOut';

/** What is inside the account menu: the header dropdown and the phone sheet show the same thing. */
export default function AccountPanel({ openOrders = 0, onNavigate }) {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const signOut = useSignOut();
  if (!user) return null;
  const dark = theme === 'dark';
  const dashboards = dashboardLinks(user);

  return (
    <div className="acct-panel">
      <div className="acct-panel-head">
        <UserAvatar user={user} size={48} />
        <div>
          <b>{user.fullName || user.email || 'My account'}</b>
          <small>{accountType(user)}</small>
        </div>
      </div>
      <nav aria-label="Account">
        {accountLinks(user).map((item) => {
          const active = isLinkActive(item.to, location);
          return (
            <Link key={item.id} to={item.to} onClick={onNavigate} className={`acct-item is-${item.id}${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined}>
              <Icon name={item.icon} size={18} />
              <span>{item.label}</span>
              {item.id === 'orders' && openOrders > 0 && <em className="site-count" title={`${openOrders} in progress`}>{openOrders > 99 ? '99+' : openOrders}</em>}
            </Link>
          );
        })}
      </nav>
      {dashboards.length > 0 && (
        <>
          <div className="acct-sep" />
          {dashboards.map((d) => (
            <Link key={d.to} to={d.to} onClick={onNavigate} className="acct-item is-dashboard"><Icon name="grid" size={18} /><span>{d.label}</span></Link>
          ))}
        </>
      )}
      <div className="acct-sep" />
      <button type="button" role="switch" aria-checked={dark} className="acct-item" onClick={toggleTheme}>
        <Icon name="moon" size={18} /><span>Dark mode</span><i className="acct-switch" aria-hidden="true" />
      </button>
      <div className="acct-sep" />
      <button type="button" className="acct-item danger" onClick={() => { onNavigate?.(); signOut(); }}>
        <Icon name="logout" size={18} /><span>Sign out</span>
      </button>
    </div>
  );
}
