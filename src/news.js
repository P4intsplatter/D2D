// news.js: pure. The player's own record: a saved list of what has happened to them. state.news = [{h: game hour, k: kind,
// t: text, at?: the town it happened in}], oldest first. It fills two sections of the Journal, each with its own cap, so daily business never pushes
// out the big moments: Fame (levels, wagons bought and sold, sights seen, the home) and the Daybook (everything else).
let TEXT = { heading: {}, daybook: {}, fame: {} };
export function init(data) { if (data && data.journal) TEXT = data.journal; }
const fill = (line, words) => String(line).replace(/\{(\w+)\}/g, (all, k) => (k in words ? words[k] : all));
/** A line of data/journal.json, filled in. */
export const line = (key, words = {}) => fill(TEXT.daybook[key] || TEXT.fame[key] || key, words);
/** The line over what was written on a day, in a town or on the road. */
export const heading = (date, town) => fill((town ? TEXT.heading.in_town : TEXT.heading.on_road) || '{date}', { date, town });

export const MAX = 100; // entries kept per section
const FAME = new Set(['level', 'fleet', 'sight', 'home']);
export const sectionOf = (kind) => (FAME.has(kind) ? 'fame' : 'daybook');

export function add(state, hour, kind, text, at = null) {
  if (!state || !text) return;
  if (!Array.isArray(state.news)) state.news = [];
  state.news.push({ h: Math.max(0, Math.floor(Number(hour) || 0)), k: String(kind || 'note'), t: String(text).slice(0, 300), ...(at ? { at } : {}) });
  state.news = trim(state.news);
}

function trim(list) {
  const n = { fame: 0, daybook: 0 };
  for (const e of list) n[sectionOf(e.k)]++;
  if (n.fame <= MAX && n.daybook <= MAX) return list;
  return list.filter((e) => n[sectionOf(e.k)]-- <= MAX); // the oldest go first
}

/** The newest n entries, newest first; of one section ('fame' or 'daybook') if given. */
export function recent(state, n = 20, section = null) {
  const list = Array.isArray(state && state.news) ? state.news : [];
  return (section ? list.filter((e) => sectionOf(e.k) === section) : list).slice(-n).reverse();
}

export function sanitize(list) {
  if (!Array.isArray(list)) return [];
  return trim(list
    .filter((e) => e && typeof e.t === 'string' && e.t && Number.isFinite(Number(e.h)))
    .map((e) => ({ h: Math.max(0, Math.floor(Number(e.h))), k: typeof e.k === 'string' ? e.k : 'note', t: e.t.slice(0, 300), ...(typeof e.at === 'string' && e.at ? { at: e.at } : {}) })));
}
