import OrderTracker from './OrderTracker';

// The one eight-stage timeline every screen shows (buyer, seller, delivery person, admin).
// The server decides each stage's state from what actually happened; this only draws it.
export const STAGES = [
  { key: 'PAID', label: 'Paid · order confirmed', icon: 'wallet' },
  { key: 'ACCEPTED', label: 'Accepted by vendor', icon: 'check' },
  { key: 'PREPARING', label: 'Preparing', icon: 'box' },
  { key: 'PACKAGED', label: 'Prepared and packaged', icon: 'box' },
  { key: 'READY', label: 'Ready for pickup', icon: 'shop' },
  { key: 'COLLECTED', label: 'Collected · pickup code verified', icon: 'shield' },
  { key: 'ON_THE_WAY', label: 'On the way', icon: 'truck' },
  { key: 'DELIVERED', label: 'Delivered · buyer code verified', icon: 'home' },
];

const STATE = { completed: 'done', current: 'current', upcoming: 'upcoming' };

/** Always draws all eight stages. A stage the server hasn't reported is shown as upcoming, never invented. */
export default function StageTimeline({ timeline, label = 'Order progress', notes = {} }) {
  const byKey = new Map((Array.isArray(timeline) ? timeline : []).map((t) => [t.key, t]));
  const steps = STAGES.map((stage) => {
    const server = byKey.get(stage.key);
    return { key: stage.key, label: server?.label || stage.label, icon: stage.icon, at: server?.state === 'completed' ? server.at : null, sub: notes[stage.key] || server?.note };
  });
  const states = STAGES.map((stage) => STATE[byKey.get(stage.key)?.state] || 'upcoming');
  return <OrderTracker steps={steps} states={states} label={label} />;
}
