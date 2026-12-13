// news.js: pure. The player's logbook: a short, saved list of what has happened (arrivals, trail trouble,
// towns founded). state.news = [{h: game hour, k: kind, t: text}], oldest first, capped.
export const MAX = 100;

export function add(state, hour, kind, text) {
  if (!state || !text) return;
  if (!Array.isArray(state.news)) state.news = [];
  state.news.push({ h: Math.max(0, Math.floor(Number(hour) || 0)), k: String(kind || 'note'), t: String(text).slice(0, 300) });
  if (state.news.length > MAX) state.news.splice(0, state.news.length - MAX);
}

/** The newest n entries, newest first. */
export function recent(state, n = 20) {
  return Array.isArray(state && state.news) ? state.news.slice(-n).reverse() : [];
}

export function sanitize(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((e) => e && typeof e.t === 'string' && e.t && Number.isFinite(Number(e.h)))
    .map((e) => ({ h: Math.max(0, Math.floor(Number(e.h))), k: typeof e.k === 'string' ? e.k : 'note', t: e.t.slice(0, 300) }))
    .slice(-MAX);
}
