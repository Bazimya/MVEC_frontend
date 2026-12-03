// A seller's own orders, summed by day for the overview chart. The caller
// passes only the orders that count (not cancelled or refunded).

const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export function salesByDay(orders, days, now = new Date()) {
  const buckets = Array.from({ length: days }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1 - i));
    return { key: dayKey(date), date, value: 0, orders: 0 };
  });
  const index = new Map(buckets.map((b) => [b.key, b]));
  const customers = new Set();
  orders.forEach((o) => {
    const bucket = index.get(dayKey(new Date(o.createdAt)));
    if (!bucket) return;
    bucket.value += Number(o.vendorSubtotal || 0);
    bucket.orders += 1;
    const who = o.user?._id || o.user?.id || o.user || o.customer?.phone;
    if (who) customers.add(String(who));
  });
  const total = buckets.reduce((s, b) => s + b.value, 0);
  const count = buckets.reduce((s, b) => s + b.orders, 0);
  return { buckets, total, orders: count, average: count ? total / count : 0, customers: customers.size };
}

/** A round number at or above `max`, for the top of the axis. */
export function niceCeiling(max) {
  if (!(max > 0)) return 1000;
  const power = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 2.5, 5, 10].map((m) => m * power).find((v) => v >= max);
}

export const shortAmount = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${+(n / 1e3).toFixed(1)}k` : String(Math.round(n)));
