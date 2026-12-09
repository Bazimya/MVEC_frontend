// The buyer's comparison list: up to 4 product ids, kept in this browser only
// (a per-viewer convenience; nothing breaks without it). Pages listen to the
// `ikiguzi:compare` event to stay in step.
export const COMPARE_MAX = 4;
const KEY = 'ikiguzi_compare';
const EVENT = 'ikiguzi:compare';

/** Adds or removes `id`; the oldest drops out past the limit. Pure. */
export function toggleId(list, id, max = COMPARE_MAX) {
  const s = String(id);
  if (list.includes(s)) return list.filter((x) => x !== s);
  return [...list, s].slice(-max);
}

export function readCompare() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v.map(String).slice(0, COMPARE_MAX) : [];
  } catch { return []; }
}

export function writeCompare(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* private mode: kept for this page only */ }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: list }));
  return list;
}

export const onCompareChange = (fn) => {
  const handler = (e) => fn(e.detail || readCompare());
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
};

/** URL params for the shop's specification filters: f.ram=8 GB,16 GB ↔ { ram: ['8 GB','16 GB'] }. */
export function specFiltersFrom(params) {
  const out = {};
  for (const [k, v] of params.entries()) if (k.startsWith('f.') && v) out[k.slice(2)] = v;
  return out;
}
