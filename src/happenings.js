// happenings.js: pure. Economic events the player can act on (data/happenings.json): a strike, a shortage, a fire.
// state.happenings = [{ id: 'type:town:hour', type, town, start_h, until_h, on? }]. Each is planned days ahead, so a rumor
// can run before the headline (rumors.js, press.js). While one is on, its goods carry a price shock with `ev` set, which
// the market's own random shocks leave alone (economy.js).
import * as world from './world.js';
import { HOURS_PER_DAY, dateOf } from './clock.js';

export const TUNING = {
  perDay: 1 / 6,        // chance that one is planned on any day
  leadDays: [1, 5],     // how far ahead it is planned: short, so that a player who rides after a rumor finds it on (owner, 2 Jan 2027)
  lastDays: [14, 18],   // how long it lasts: about 16 days (owner, 2 Jan 2027)
};

let TYPES = [], TOWNS = [], ECON = {}, GOODS = new Map();

export function init(data) {
  TYPES = (data && data.happenings && data.happenings.types) || [];
  TOWNS = (data && Array.isArray(data.towns) && data.towns) || [];
  ECON = (data && data.economy) || {};
  GOODS = new Map(((data && Array.isArray(data.goods) && data.goods) || []).map((g) => [g.id, g.name]));
}

export const typeOf = (id) => TYPES.find((t) => t.id === id) || null;
const listOf = (state) => (Array.isArray(state.happenings) ? state.happenings : (state.happenings = []));

/** The goods of an event type that this town deals in. */
export const goodsAt = (type, townId) => type.goods.filter((g) => ECON[townId] && ECON[townId][g]);

function fits(state, type, t) {
  if (!world.isActive(state, t.id) || !goodsAt(type, t.id).length) return false;
  if (type.towns) return type.towns.includes(t.id);
  if (type.north && t.lat < type.north) return false;
  return !(t.tags || []).includes('native') && (t.tags || []).some((x) => type.tags.includes(x));
}

const span = ([a, b], rng) => Math.round(a + rng() * (b - a)) * HOURS_PER_DAY;

/** An event that could happen to some town at `hour`: { type, town }, or null. Also used to invent false rumors. */
export function imagine(state, hour, rng, weightOf = () => 1) {
  const { year, month } = dateOf(hour), busy = new Set(listOf(state).map((e) => e.town));
  const types = TYPES.filter((t) => (!t.months || t.months.includes(month)) && (!t.years || (year >= t.years[0] && year <= t.years[1])));
  const type = pick(types, (t) => t.weight, rng);
  if (!type) return null;
  const town = pick(TOWNS.filter((t) => !busy.has(t.id) && fits(state, type, t)), (t) => weightOf(t.id), rng);
  return town ? { type: type.id, town: town.id } : null;
}

/** Weighted pick. Always uses one random number, so the stream does not depend on the list. */
export function pick(list, weight, rng) {
  const total = list.reduce((s, x) => s + weight(x), 0);
  let r = rng() * total;
  for (const x of list) { r -= weight(x); if (r < 0) return x; }
  return list[list.length - 1] || null;
}

/** One midnight: end what is over, maybe plan another, begin what is due. Returns the events that began. */
export function day(state, at, rng) {
  if (!TYPES.length) return [];
  state.happenings = listOf(state).filter((e) => e.until_h > at);
  if (rng() < TUNING.perDay) {
    const start_h = at + span(TUNING.leadDays, rng), e = imagine(state, start_h, rng);
    if (e) state.happenings.push({ id: `${e.type}:${e.town}:${start_h}`, ...e, start_h, until_h: start_h + span(TUNING.lastDays, rng) });
  }
  const began = [];
  for (const e of state.happenings) {
    const type = typeOf(e.type), town = state.towns && state.towns[e.town];
    if (!type || !town || e.start_h > at) continue;
    if (!town.shock) town.shock = {};
    for (const g of goodsAt(type, e.town)) {
      if (!e.on && town.stock) {
        // a glut fills even a shelf that happened to be bare
        const have = Number(town.stock[g]) || 0;
        town.stock[g] = Math.round((type.stock > 1 ? Math.max(have, 4) : have) * type.stock * 100) / 100;
      }
      // every day, not only the first: a save code carries the events but not the towns' markets
      if (!town.shock[g] || town.shock[g].ev !== e.id) town.shock[g] = { mult: type.mult, until_h: e.until_h, ev: e.id };
    }
    if (!e.on) { e.on = true; began.push(e); }
  }
  return began;
}

const join = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] || '');
/** The goods of an event type that this town deals in, in words. */
export const goodsText = (type, townId) => join(goodsAt(type, townId).map((g) => GOODS.get(g) || g));
const fill = (text, type, townId) => text.replace('{town}', (TOWNS.find((t) => t.id === townId) || { name: townId }).name).replace('{goods}', goodsText(type, townId));

export function headline(e) {
  const type = typeOf(e.type), weeks = Math.round((e.until_h - e.start_h) / HOURS_PER_DAY / 7);
  return `${fill(type.headline, type, e.town)} Expected to last about ${weeks} weeks.`;
}

export function sanitize(list) {
  return (Array.isArray(list) ? list : [])
    .filter((e) => e && typeof e.type === 'string' && typeof e.town === 'string' && Number.isFinite(Number(e.start_h)) && Number.isFinite(Number(e.until_h)))
    .map((e) => ({ id: String(e.id), type: e.type, town: e.town, start_h: Number(e.start_h), until_h: Number(e.until_h), ...(e.on ? { on: true } : {}) }));
}
