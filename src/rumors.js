// rumors.js: pure. Hearsay: one free on every arrival, more for a round of drinks, some from people met on the road
// (encounters.js). Not always right. state.rumors = { items: [...], next, rounds: { town: { h, n } } }, an item being
// { id, h, at (town, or null on the road), src, k, about, good?, ev?, by_h?, t, res? }.
//   event      something is about to happen in a town (happenings.js), before the paper has it
//   price      a town pays unusually well for a good
//   specialty  what a distant town makes (data/specialties.json)
//   gossip     no use at all
// `res` is set once the player could know better: 'true', 'false' or 'old' (too long ago to tell).
import * as economy from './economy.js';
import * as happenings from './happenings.js';
import * as travel from './travel.js';
import * as world from './world.js';
import * as haul from './haul.js';
import * as clothes from './clothes.js';
import { cashOf } from './purse.js';
import { HOURS_PER_DAY } from './clock.js';

export const TUNING = {
  max: 40,
  weight: { event: 40, price: 25, specialty: 22, gossip: 13 },
  truth: { event: 0.65, price: 0.65, specialty: 0.65 }, // chance that what you hear is so (owner, 22 Dec 2026)
  reliable: 0.95,        // the same, from people who live where you met them
  nearMiles: 150,        // talk is mostly of towns nearby: a town this far off is half as likely as one next door
  eventDays: 16,         // an event rumor that has not come true by then was false
  priceDays: 10,         // a price tip checked later than this proves nothing
  priceAbove: 1.25,      // a true tip: the town pays at least this many times what it usually does
  outOfReach: 0.25,      // talk of goods none of your wagons can buy comes up this much as often
  roundBase: 10, roundStep: 5, roundMax: 3, roundDays: 7, // $10, $15, $20 in one town, then the talk runs dry for a week
};

let TALK = { sources: [''], gossip: [] }, TOWNS = [], GOODS = [], ECON = {}, KNOWN = {};

export function init(data) {
  TALK = (data && data.rumors) || { sources: [''], gossip: [] };
  TOWNS = (data && Array.isArray(data.towns) && data.towns) || [];
  GOODS = (data && Array.isArray(data.goods) && data.goods) || [];
  ECON = (data && data.economy) || {};
  KNOWN = (data && data.specialties) || {};
}

export const fresh = () => ({ items: [], next: 1, rounds: {} });
const of = (state) => (state.rumors && Array.isArray(state.rumors.items) ? state.rumors : (state.rumors = fresh()));
const nameOf = (id) => (TOWNS.find((t) => t.id === id) || { name: id }).name;
const goodName = (id) => (GOODS.find((g) => g.id === id) || { name: id }).name;

/** How much better than usual a town pays for a good now. */
const paysMore = (state, town, g) => economy.getPrice(state, town, g, 'sell') / Math.max(1, economy.usualPrice(state, town, g, 'sell'));

/** People tell you what is some use to you: goods one of your wagons can buy come up more. */
const useful = (state, g) => ((state.wagons || []).some((w) => haul.canBuy(w.type_id, g)) ? 1 : TUNING.outOfReach);

const MAKE = {
  event(state, hour, rng, truth, nearness) {
    const coming = (state.happenings || []).filter((e) => e.start_h > hour);
    const real = rng() < truth, e = real ? happenings.pick(coming, (x) => nearness(x.town), rng) : happenings.imagine(state, hour, rng, nearness);
    return e && { about: e.town, ev: `${e.type}:${e.town}:`, by_h: hour + TUNING.eventDays * HOURS_PER_DAY, t: `They say ${happenings.rumorText(e.type, e.town)}.` };
  },
  price(state, hour, rng, truth, nearness) {
    const real = rng() < truth, all = [];
    for (const t of TOWNS) {
      if (!world.isActive(state, t.id) || !nearness(t.id)) continue;
      for (const g of Object.keys(ECON[t.id] || {})) if ((paysMore(state, t.id, g) >= TUNING.priceAbove) === real) all.push({ town: t.id, g });
    }
    const x = happenings.pick(all, (y) => nearness(y.town) * useful(state, y.g), rng);
    return x && { about: x.town, good: x.g, t: `Word is they are paying over the odds for ${goodName(x.g)} in ${nameOf(x.town)}.` };
  },
  specialty(state, hour, rng, truth, nearness) {
    const real = rng() < truth;
    const town = happenings.pick(TOWNS.filter((t) => world.isActive(state, t.id) && KNOWN[t.id]), (t) => nearness(t.id) * Math.max(...KNOWN[t.id].known.map((g) => useful(state, g))), rng);
    if (!town) return null;
    const own = KNOWN[town.id], goods = real ? own.known : Object.keys(ECON[town.id] || {}).filter((g) => !economy.produces(town.id, g));
    const g = happenings.pick(goods || [], (x) => useful(state, x), rng);
    return g && { about: town.id, good: g, t: `If you want ${goodName(g)}, go to ${nameOf(town.id)}. They are known for it.` };
  },
  gossip(state, hour, rng) {
    const t = happenings.pick(TALK.gossip, () => 1, rng);
    return t && { about: null, t };
  },
};

/**
 * Hear one rumor. `where` is the town (or null on the road, with `near` a town to judge distance from). opts.src says who
 * told it, opts.reliable makes it nearly always right and never idle gossip, opts.worn is the outfit they saw you in
 * (clothes.js), which changes how often other people tell you the truth. Returns the item, or null.
 */
export function hear(state, where, hour, rng, opts = {}) {
  if (!TALK.gossip.length || !TOWNS.length) return null;
  const r = of(state), from = where || opts.near;
  const nearness = (id) => (id === where ? 0 : 1 / (1 + (from ? travel.distanceMiles(from, id) : 0) / TUNING.nearMiles));
  const kinds = Object.keys(MAKE).filter((k) => !(opts.reliable && k === 'gossip'));
  for (let i = 0; i < 8; i++) { // nothing to tell of that kind, or heard already: try another
    const k = happenings.pick(kinds, (x) => TUNING.weight[x], rng);
    const x = MAKE[k](state, hour, rng, opts.reliable ? TUNING.reliable : clothes.truth(opts.worn, TUNING.truth[k]), nearness);
    if (!x || (x.about && !nearness(x.about)) || r.items.some((y) => y.t === x.t && (!y.res || y.h > hour - 60 * HOURS_PER_DAY))) continue;
    const item = { id: r.next++, h: hour, at: where || null, src: opts.src || happenings.pick(TALK.sources, () => 1, rng), k, ...x };
    r.items.push(item);
    if (r.items.length > TUNING.max) r.items.shift();
    return item;
  }
  return null;
}

/** What the next round costs in this town: { cost, left }; left is how many rounds the town still has in it this week. */
export function round(state, townId, hour) {
  const e = of(state).rounds[townId], n = e && hour - e.h < TUNING.roundDays * HOURS_PER_DAY ? e.n : 0;
  return { cost: TUNING.roundBase + TUNING.roundStep * n, left: TUNING.roundMax - n };
}

/** Buy a round with a parked wagon's money and hear a rumor. { ok, item, cost } or { ok:false, error }. */
export function buyRound(state, uid, rngOf) {
  const w = state.wagons.find((x) => x.uid === uid), hour = state.clock.hour;
  if (!w || w.trip || !w.location) return { ok: false, error: 'NOT_IN_SALOON' };
  const q = round(state, w.location, hour), r = of(state);
  if (q.left < 1) return { ok: false, error: 'TALKED_OUT' };
  if (cashOf(w) < q.cost) return { ok: false, error: 'NO_MONEY_FOR_DRINKS' };
  const n = TUNING.roundMax - q.left, item = hear(state, w.location, hour, rngOf('round', w.location, hour, n), { worn: w.cameIn });
  if (!item) return { ok: false, error: 'TALKED_OUT' };
  w.cash = cashOf(w) - q.cost;
  r.rounds[w.location] = { h: n ? r.rounds[w.location].h : hour, n: n + 1 };
  return { ok: true, item, cost: q.cost };
}

/** Mark what the player can now check: from the paper they have read, or from towns their wagons have seen. */
export function settle(state) {
  const p = state.press || { items: [], read_h: -1 };
  for (const x of of(state).items) {
    if (x.res || x.k === 'gossip') continue;
    if (x.k === 'event') {
      if (p.items.some((y) => y.ev && y.ev.startsWith(x.ev) && y.h > x.h && y.h <= p.read_h)) x.res = 'true';
      else if (p.read_h > x.by_h) x.res = 'false';
      continue;
    }
    const seen = state.seen && state.seen[x.about];
    if (!seen || seen.at_h <= x.h) continue;
    if (x.k === 'specialty') x.res = economy.produces(x.about, x.good) ? 'true' : 'false';
    else if (seen.at_h - x.h > TUNING.priceDays * HOURS_PER_DAY) x.res = 'old';
    else {
      const sell = seen.g[x.good] && seen.g[x.good][1];
      x.res = sell >= 1.15 * economy.usualPrice(state, x.about, x.good, 'sell') ? 'true' : 'false';
    }
  }
}

/** Newest first. */
export const list = (state) => [...of(state).items].reverse();

export function sanitize(r) {
  const out = fresh();
  if (!r || typeof r !== 'object') return out;
  const S = (v) => typeof v === 'string';
  out.items = (Array.isArray(r.items) ? r.items : []).filter((x) => x && S(x.t) && S(x.k) && Number.isFinite(Number(x.h)))
    .map((x) => ({
      id: Math.floor(Number(x.id)) || 0, h: Number(x.h), at: S(x.at) ? x.at : null, src: S(x.src) ? x.src : '', k: x.k, about: S(x.about) ? x.about : null,
      ...(S(x.ev) ? { ev: x.ev } : {}), ...(Number.isFinite(Number(x.by_h)) ? { by_h: Number(x.by_h) } : {}), ...(S(x.good) ? { good: x.good } : {}),
      t: x.t.slice(0, 400), ...(['true', 'false', 'old'].includes(x.res) ? { res: x.res } : {}),
    })).slice(-TUNING.max);
  out.next = Math.max(1, Math.floor(Number(r.next)) || 1, ...out.items.map((x) => x.id + 1));
  for (const [id, e] of Object.entries(r.rounds || {})) if (e && Number(e.n) > 0 && Number.isFinite(Number(e.h))) out.rounds[id] = { h: Number(e.h), n: Math.floor(Number(e.n)) };
  return out;
}
