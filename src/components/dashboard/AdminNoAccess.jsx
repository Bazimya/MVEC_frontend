import { Link } from 'react-router-dom';
import Icon from '../Icon';
import { useAuth } from '../../context/AuthContext';
import { adminPaused, adminRoleName, firstAllowed } from '../../data/adminAccess';
import { adminNav } from '../../data/navItems';

/** Shown instead of an admin page the signed-in team member's role doesn't include. */
export default function AdminNoAccess() {
  const { user } = useAuth();
  const paused = adminPaused(user);
  const home = firstAllowed(user, adminNav.map(([href]) => href));
  return <div className="data-card empty-state staff-no-access" role="alert">
    <Icon name="shield" size={28} />
    <h3>{paused ? 'Your admin access is paused' : "You don't have access to this page"}</h3>
    <p>{paused
      ? 'A Super Admin paused your access to the admin dashboard. Ask them to resume it.'
      : `Your role (${adminRoleName(user)}) doesn't include it. Ask a Super Admin if you need access.`}</p>
    <Link className="outline-btn" to={home}>Back to the dashboard</Link>
  </div>;
}
