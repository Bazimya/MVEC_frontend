import { useEffect, useMemo, useRef, useState } from 'react';
import { salesByDay, niceCeiling, shortAmount } from '../../utils/salesTrend';
import { money } from '../../utils/format';

const HEIGHT = 210;
const PAD = { left: 44, right: 10, top: 12, bottom: 24 };
const dayName = (date) => date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** One series, so no legend: a line over a soft area, with a readout on hover or arrow keys. */
function Chart({ buckets }) {
  const box = useRef(null);
  const [width, setWidth] = useState(600);
  const [at, setAt] = useState(null);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(([entry]) => setWidth(Math.max(260, entry.contentRect.width)));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const top = niceCeiling(Math.max(...buckets.map((b) => b.value)));
  const inner = width - PAD.left - PAD.right;
  const floor = HEIGHT - PAD.bottom;
  const x = (i) => PAD.left + (buckets.length > 1 ? (i / (buckets.length - 1)) * inner : inner / 2);
  const y = (v) => floor - (v / top) * (floor - PAD.top);
  const line = buckets.map((b, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(b.value).toFixed(1)}`).join('');
  const every = Math.ceil(buckets.length / Math.max(2, Math.floor(inner / 62)));
  const point = at === null ? null : buckets[at];

  const pick = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left - PAD.left) / inner;
    setAt(Math.max(0, Math.min(buckets.length - 1, Math.round(ratio * (buckets.length - 1)))));
  };
  const keys = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    setAt((i) => Math.max(0, Math.min(buckets.length - 1, (i ?? buckets.length - 1) + (e.key === 'ArrowLeft' ? -1 : 1))));
  };

  return (
    <div className="trend-chart" ref={box}>
      <svg viewBox={`0 0 ${width} ${HEIGHT}`} height={HEIGHT} tabIndex={0} role="img" aria-label="Sales by day. Use the arrow keys to read each day." onPointerMove={pick} onPointerLeave={() => setAt(null)} onKeyDown={keys} onBlur={() => setAt(null)}>
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line className="grid" x1={PAD.left} x2={width - PAD.right} y1={y(top * f)} y2={y(top * f)} />
            <text className="tick" x={PAD.left - 8} y={y(top * f) + 4} textAnchor="end">{shortAmount(top * f)}</text>
          </g>
        ))}
        {buckets.map((b, i) => ((buckets.length - 1 - i) % every === 0
          ? <text key={b.key} className="tick" x={x(i)} y={HEIGHT - 6} textAnchor={i === buckets.length - 1 ? 'end' : 'middle'}>{dayName(b.date)}</text> : null))}
        <path className="area" d={`${line}L${x(buckets.length - 1)},${floor}L${x(0)},${floor}Z`} />
        <path className="line" d={line} />
        {point && <line className="cross" x1={x(at)} x2={x(at)} y1={PAD.top} y2={floor} />}
        {(point ? [at] : [buckets.length - 1]).map((i) => <circle key={i} className="dot" cx={x(i)} cy={y(buckets[i].value)} r="4.5" />)}
      </svg>
      {point && (
        <div className="trend-tip" style={{ left: Math.max(60, Math.min(width - 60, x(at))) }} role="status">
          <b>{money(point.value)}</b><span>{dayName(point.date)} · {point.orders} order{point.orders === 1 ? '' : 's'}</span>
        </div>
      )}
      {/* The same figures as a table, for screen readers. */}
      <table className="hb-sr"><caption>Sales by day</caption><thead><tr><th>Day</th><th>Sales</th><th>Orders</th></tr></thead><tbody>{buckets.map((b) => <tr key={b.key}><td>{dayName(b.date)}</td><td>{money(b.value)}</td><td>{b.orders}</td></tr>)}</tbody></table>
    </div>
  );
}

export default function SalesTrend({ orders, loading }) {
  const [days, setDays] = useState(7);
  const data = useMemo(() => salesByDay(orders, days), [orders, days]);
  return (
    <section className="data-card" aria-labelledby="sales-title">
      <div className="data-card-head">
        <div><h3 id="sales-title">Sales overview</h3><span>Your items, excluding cancelled and refunded orders</span></div>
        <div className="trend-range" role="group" aria-label="Period">
          {[7, 30].map((n) => <button type="button" key={n} className={days === n ? 'on' : ''} aria-pressed={days === n} onClick={() => setDays(n)}>{n} days</button>)}
        </div>
      </div>
      {loading ? <><span className="dash-skel" /><span className="dash-skel" style={{ height: HEIGHT - 30, marginTop: 12 }} /></> : (
        <>
          <div className="trend-figures">
            <div><span>Sales</span><b>{money(data.total)}</b></div>
            <div><span>Orders</span><b>{data.orders}</b></div>
            <div><span>Average order</span><b>{money(data.average)}</b></div>
            <div><span>Customers</span><b>{data.customers}</b></div>
          </div>
          {data.orders ? <Chart buckets={data.buckets} /> : <p className="trend-empty">No sales in the last {days} days.</p>}
        </>
      )}
    </section>
  );
}
