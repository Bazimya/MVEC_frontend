import { Link } from 'react-router-dom';
import Icon from '../Icon';

/**
 * Counts from the account itself. A number that is still loading shows a
 * placeholder, and one that could not be loaded is left out, never guessed.
 */
export default function ActivitySummary({ stats }) {
  const shown = stats.filter((s) => s.loading || typeof s.value === 'number');
  if (!shown.length) return null;
  return (
    <section className="acct-card" aria-labelledby="activity-title">
      <header className="acct-card-head"><h2 id="activity-title">Recent activity</h2></header>
      <div className="acct-stats">
        {shown.map((s) => (
          <Link key={s.label} to={s.to} className="acct-stat">
            <span className="acct-row-icon"><Icon name={s.icon} /></span>
            <span><small>{s.label}</small>{s.loading ? <span className="acct-skel short" aria-label="Loading" /> : <b>{s.value}</b>}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
