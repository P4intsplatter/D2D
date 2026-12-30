// press.js: pure. The newspaper: headlines are always true. They are printed the day something happens, but the player
// reads them only in a town: state.press = { items: [{ h, k, t, town?, ev? }], read_h, known: { town: 'boom'|'bust' } }.
// `read_h` is the hour a wagon last pulled into a town: the player reads the paper then, and at no other time (owner, 29 Dec
// 2026). An item with `q` is kept for the rumors to be checked against, but the paper is too thin to carry it (THIN). `known` is what the
// player knows of every town's fortunes, taken from the same paper: the map and the Town panel show that, not the truth.
import * as status from './status.js';
import * as travel from './travel.js';
import * as happenings from './happenings.js';
import { hourOf, rngFor } from './clock.js';

export const MAX = 100; // about eight months of papers
const THIN = 0.5; // share of the economic events, booms and busts that the paper leaves out (owner, 29 Dec 2026)
let NAMES = new Map(), HISTORY = new Map(); // game hour of the day's midnight -> [text]

export function init(data) {
  NAMES = new Map(((data && Array.isArray(data.towns) && data.towns) || []).map((t) => [t.id, t.name]));
  HISTORY = new Map();
  for (const [y, m, d, t] of (data && data.history && data.history.events) || []) {
    const h = hourOf(y, m, d);
    HISTORY.set(h, [...(HISTORY.get(h) || []), t]);
  }
}

export const fresh = () => ({ items: [], read_h: -1, known: {} });
const of = (state) => (state.press && Array.isArray(state.press.items) ? state.press : (state.press = fresh()));

const thin = (state, at, kind, id) => (rngFor(state.seed, 'paper', at, kind, id)() < THIN ? { q: true } : {});

export function print(state, hour, kind, text, extra = {}) {
  const p = of(state);
  p.items.push({ h: hour, k: kind, t: text, ...extra });
  if (p.items.length > MAX) p.items.splice(0, p.items.length - MAX);
}

const liveMoods = (state, hour) => {
  const out = {};
  for (const id of Object.keys(state.towns || {})) { const m = status.moodInfo(state, id, hour); if (m) out[id] = m; }
  return out;
};
/** The moods running now, to compare after the market's day (see `day`). */
export const moods = (state) => liveMoods(state, state.clock.hour);

const join = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0]);
const MOOD = {
  boom: (n, w) => `${n} is booming. Money flows, prices run high, and it may last ${w} weeks.`,
  bust: (n, w) => `Hard times in ${n}. Nobody can afford much, families are selling their fine things, and it may last ${w} weeks.`,
};
const printMood = (state, at, id, m, extra = {}) => print(state, at, m.kind, MOOD[m.kind](NAMES.get(id) || id, Math.max(1, Math.round(m.daysLeft / 7))), { town: id, ...extra });

const WANTED = {
  agent: (where) => ` A government agent is paying well for aid: see Contracts in ${where}.`,
  merchant: (where) => ` Local merchants need a restock at once and will pay for it: see Contracts in ${where}.`,
};

/**
 * Print the day's paper. `before`: moods() from before the market's day; `founded`: towns founded today; `began`: events;
 * `posted`: { event id: [the towns with a notice for it] } (contracts.postWanted).
 */
export function day(state, at, before, founded = [], began = [], posted = {}) {
  for (const t of HISTORY.get(at) || []) print(state, at, 'history', t);
  for (const id of founded) print(state, at, 'founded', `${NAMES.get(id) || id} has been founded.`, { town: id });
  const { shut, opened } = travel.passNews(at);
  if (shut.length) print(state, at, 'pass', `Snow closes ${join(shut)}.`);
  if (opened.length) print(state, at, 'pass', `${join(opened)} ${opened.length > 1 ? 'are' : 'is'} open again.`);
  const now = liveMoods(state, at);
  for (const [id, m] of Object.entries(now)) if (!before[id] || before[id].kind !== m.kind) printMood(state, at, id, m, thin(state, at, m.kind, id));
  for (const e of began) print(state, at, 'event', happenings.headline(e) + wantedText(e, posted[e.id]), { town: e.town, ev: e.id, ...thin(state, at, 'event', e.id) });
}

function wantedText(e, towns) {
  const type = happenings.typeOf(e.type), names = (towns || []).map((id) => NAMES.get(id) || id);
  return names.length && type.wanted ? WANTED[type.wanted.by](names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names[0]) : '';
}

/** A save from before the paper existed: report the booms and busts already running, so the map's icons are explained. */
export function firstEdition(state) {
  const p = of(state);
  if (p.items.length || p.read_h >= 0) return;
  for (const [id, m] of Object.entries(liveMoods(state, state.clock.hour))) printMood(state, state.clock.hour, id, m);
}

/** A wagon has pulled into a town: the player reads the latest paper there, and learns how every town is doing. */
export function read(state) {
  const p = of(state);
  if (!(state.wagons || []).some((w) => w && !w.trip && w.location)) return;
  p.read_h = state.clock.hour;
  p.known = Object.fromEntries(Object.entries(liveMoods(state, state.clock.hour)).map(([id, m]) => [id, m.kind]));
}

/** Without a paper, the player still sees how the towns are doing where their wagons stand. */
export function look(state) {
  const { known } = of(state);
  for (const w of state.wagons || []) {
    if (!w || w.trip || !w.location) continue;
    const m = status.moodInfo(state, w.location, state.clock.hour);
    if (m) known[w.location] = m.kind; else delete known[w.location];
  }
}

/** What the player has read, newest first. */
export const headlines = (state) => of(state).items.filter((x) => !x.q && x.h <= of(state).read_h).reverse();

/** A town's status as far as the player knows: 'boom', 'bust' or 'normal'. */
export const knownStatus = (state, townId) => of(state).known[townId] || (status.alwaysBooms(state, townId) ? 'boom' : 'normal');

export function sanitize(p) {
  const out = fresh();
  if (!p || typeof p !== 'object') return out;
  out.items = (Array.isArray(p.items) ? p.items : [])
    .filter((x) => x && typeof x.t === 'string' && Number.isFinite(Number(x.h)))
    .map((x) => ({ h: Number(x.h), k: String(x.k || 'note'), t: x.t.slice(0, 400), ...(typeof x.town === 'string' ? { town: x.town } : {}), ...(typeof x.ev === 'string' ? { ev: x.ev } : {}), ...(x.q ? { q: true } : {}) }))
    .slice(-MAX);
  if (Number.isFinite(Number(p.read_h))) out.read_h = Number(p.read_h);
  for (const [id, k] of Object.entries(p.known || {})) if (k === 'boom' || k === 'bust') out.known[id] = k;
  return out;
}
