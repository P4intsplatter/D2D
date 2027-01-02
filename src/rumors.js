// rumors.js: pure. Hearsay: one free on every arrival, more for a round of drinks, some from people met on the road
// (encounters.js). Not always right. state.rumors = { items: [...], next, rounds: { town: { h, n } } }, an item being
// { id, h, at (town, or null on the road), src, k, about, good?, ev?, by_h?, t, res?, how?, looked? }. The words are in data/rumors.json and
// are put together when they are shown (textOf); `t` is the line of a gossip, and for the rest only a spare.
//   event      something is about to happen in a town (happenings.js), or has begun and the player has not read of it
//   price      a town pays unusually well for a good
//   specialty  what a distant town makes (data/specialties.json)
//   gossip     no use at all
// `res` is set once the player could know better: 'true', 'false' or 'old' (they cannot tell). Only what they saw in the town
// or read in the paper counts (owner, 2 Jan 2027), and `how` says which: a key of "verdict" in data/rumors.json. `looked` is the
// hour one of their wagons was last in the town of an event that had not come.
import * as economy from './economy.js';
import * as happenings from './happenings.js';
import * as travel from './travel.js';
import * as world from './world.js';
import * as status from './status.js';
import * as haul from './haul.js';
import * as clothes from './clothes.js';
import { cashOf } from './purse.js';
import { HOURS_PER_DAY, formatDate } from './clock.js';

export const TUNING = {
  max: 40,
  weight: { event: 40, price: 25, specialty: 22, gossip: 13 },
  truth: { event: 0.65, price: 0.65, specialty: 0.65 }, // chance that what you hear is so (owner, 22 Dec 2026)
  reliable: 0.95,        // the same, from people who live where you met them
  nearMiles: 150,        // talk is mostly of towns nearby: a town this far off is half as likely as one next door
  eventDays: 5,          // what an event rumor tells of has begun by then, or it was false ...
  eventLasts: 16,        // ... but until this many days later the player may still go and see (owner, 2 Jan 2027)
  eventLeft: 7,          // one that has begun is only talked of with this many days left: time to get there
  priceDays: 10,         // a price tip checked later than this proves nothing
  priceAbove: 1.25,      // a true tip: the town pays at least this many times what it usually does
  priceLeft: 7,          // ... and will for this many days yet: time to get there (owner, 2 Jan 2027)
  outOfReach: 0.25,      // talk of goods none of your wagons can buy comes up this much as often
  roundBase: 10, roundStep: 5, roundMax: 3, roundDays: 7, // $10, $15, $20 in one town, then the talk runs dry for a week
};

const NO_TALK = { sources: ['Someone'], gossip: [], event: {}, verdict: {} };
let TALK = NO_TALK, TOWNS = [], GOODS = [], ECON = {}, KNOWN = {};

export function init(data) {
  TALK = (data && data.rumors) || NO_TALK;
  TOWNS = (data && Array.isArray(data.towns) && data.towns) || [];
  GOODS = (data && Array.isArray(data.goods) && data.goods) || [];
  ECON = (data && data.economy) || {};
  KNOWN = (data && data.specialties) || {};
}

export const fresh = () => ({ items: [], next: 1, rounds: {} });
const of = (state) => (state.rumors && Array.isArray(state.rumors.items) ? state.rumors : (state.rumors = fresh()));
const nameOf = (id) => (TOWNS.find((t) => t.id === id) || { name: id }).name;
const goodName = (id) => (GOODS.find((g) => g.id === id) || { name: id }).name;

/** A rumor as the player wrote it down, with who said it. */
function textOf(x) {
  const type = x.k === 'event' ? happenings.typeOf(String(x.ev).split(':')[0]) : null;
  const lines = [x.k === 'gossip' ? x.t : x.k === 'event' ? (type && TALK.event[type.id]) || x.t : TALK[x.k] || x.t].flat();
  const words = { who: x.src || 'Someone', town: nameOf(x.about), goods: type ? happenings.goodsText(type, x.about) : goodName(x.good) };
  return lines[x.id % lines.length].replace(/\{(who|town|goods)\}/g, (_, k) => words[k]);
}
/** What is written under it: how it turned out, or that there was no sign of it yet. '' while there is nothing to say. */
function markOf(x) {
  const key = x.how || (x.res ? { true: 'This proved true.', false: 'This proved false.', old: 'too_late' }[x.res] : x.looked ? 'looked' : ''); // no `how`: marked before it was kept
  return String((TALK.verdict || {})[key] || key).replace('{date}', formatDate(x.looked || 0).replace(/, \d+$/, ''));
}
const kindOf = (ev) => (ev ? ev.split(':').slice(0, 2).join(':') : ''); // 'type:town', with or without the hour it starts
const sameTale = (a, b) => ['k', 'about', 'good'].every((p) => a[p] === b[p]) && kindOf(a.ev) === kindOf(b.ev) && (a.k !== 'gossip' || a.t === b.t);

/** How much better than usual a town pays for a good now. */
const paysMore = (state, town, g) => economy.getPrice(state, town, g, 'sell') / Math.max(1, economy.usualPrice(state, town, g, 'sell'));

/** Is that price there to stay a while: does a boom or an event with days left in it lift it far enough, without the town's short shocks or a bare shelf? */
function holds(state, town, g) {
  const hour = state.clock.hour, mood = status.moodInfo(state, town, hour), s = state.towns[town] && state.towns[town].shock && state.towns[town].shock[g];
  const boom = mood && mood.kind === 'boom' && state.towns[town].mood.until_h - hour >= TUNING.priceLeft * HOURS_PER_DAY ? economy.TUNING.boomPrice : 1;
  return boom * (s && s.until_h - hour >= TUNING.priceLeft * HOURS_PER_DAY ? s.mult : 1) >= TUNING.priceAbove;
}

/** People tell you what is some use to you: goods one of your wagons can buy come up more. */
const useful = (state, g) => ((state.wagons || []).some((w) => haul.canBuy(w.type_id, g)) ? 1 : TUNING.outOfReach);

const MAKE = {
  event(state, hour, rng, truth, nearness) {
    const p = state.press || { items: [], read_h: -1 }, printed = new Set(p.items.filter((y) => y.ev && !y.q && y.h <= p.read_h).map((y) => y.ev));
    const coming = (state.happenings || []).filter((e) => !printed.has(e.id) && e.until_h - hour >= TUNING.eventLeft * HOURS_PER_DAY);
    const real = rng() < truth, e = real ? happenings.pick(coming, (x) => nearness(x.town), rng) : happenings.imagine(state, hour, rng, nearness);
    return e && { about: e.town, ev: e.id || `${e.type}:${e.town}:`, by_h: hour + TUNING.eventDays * HOURS_PER_DAY };
  },
  price(state, hour, rng, truth, nearness) {
    const real = rng() < truth, all = [];
    for (const t of TOWNS) {
      if (!world.isActive(state, t.id) || !nearness(t.id)) continue;
      for (const g of Object.keys(ECON[t.id] || {})) if (real ? holds(state, t.id, g) && paysMore(state, t.id, g) >= TUNING.priceAbove : paysMore(state, t.id, g) < TUNING.priceAbove) all.push({ town: t.id, g });
    }
    const x = happenings.pick(all, (y) => nearness(y.town) * useful(state, y.g), rng);
    return x && { about: x.town, good: x.g };
  },
  specialty(state, hour, rng, truth, nearness) {
    const real = rng() < truth;
    const town = happenings.pick(TOWNS.filter((t) => world.isActive(state, t.id) && KNOWN[t.id]), (t) => nearness(t.id) * Math.max(...KNOWN[t.id].known.map((g) => useful(state, g))), rng);
    if (!town) return null;
    const own = KNOWN[town.id], goods = real ? own.known : Object.keys(ECON[town.id] || {}).filter((g) => !economy.produces(town.id, g));
    const g = happenings.pick(goods || [], (x) => useful(state, x), rng);
    return g && { about: town.id, good: g };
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
    if (!x || (x.about && !nearness(x.about)) || r.items.some((y) => sameTale(x, y) && (!y.res || y.h > hour - 60 * HOURS_PER_DAY))) continue;
    const item = { id: r.next++, h: hour, at: where || null, src: opts.src || (where ? happenings.pick(TALK.sources, () => 1, rng) : TALK.road_source), k, ...x };
    if (k !== 'gossip') item.t = textOf(item);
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
  return { ok: true, item: { ...item, t: textOf(item) }, cost: q.cost };
}

/** The hour by which an event rumor is stale: what it told of is over, or never was. */
export const staleAt = (x) => x.by_h + TUNING.eventLasts * HOURS_PER_DAY;

/** An event rumor: true once a wagon stands in the town while it is on, or the paper they read has it. */
function settleEvent(state, x, p) {
  const here = (state.wagons || []).some((w) => w && !w.trip && w.location === x.about);
  const isIt = (id, h) => id === x.ev || (kindOf(id) === kindOf(x.ev) && h > x.h); // the very one, or one like it that came later
  if (here && (state.happenings || []).some((e) => e.on && isIt(e.id, e.start_h))) return Object.assign(x, { res: 'true', how: 'saw' });
  if (x.res) return x;
  const told = p.items.filter((y) => y.ev && isIt(y.ev, y.h) && y.h <= p.read_h); // with `q` the paper left it out
  if (told.some((y) => !y.q)) return Object.assign(x, { res: 'true', how: 'paper' });
  if (here && state.clock.hour > x.by_h) return Object.assign(x, told.length ? { res: 'old', how: 'over' } : { res: 'false', how: 'not_so' }); // in town, and it would have begun
  if (p.read_h > staleAt(x)) return Object.assign(x, told.length ? { res: 'old', how: 'unknown' } : { res: 'false', how: 'nothing' });
  if (here) x.looked = state.clock.hour;
  return x;
}

/** Mark what the player can now check: from the paper they have read, or from towns their wagons have seen. */
export function settle(state) {
  const p = state.press || { items: [], read_h: -1 };
  for (const x of of(state).items) {
    if (x.k === 'gossip' || (x.res && x.how !== 'unknown')) continue; // one they never heard the end of may still be seen
    if (x.k === 'event') { settleEvent(state, x, p); continue; }
    const seen = state.seen && state.seen[x.about];
    if (!seen || seen.at_h <= x.h) continue;
    if (x.k === 'specialty') x.res = economy.produces(x.about, x.good) ? 'true' : 'false';
    else if (seen.at_h - x.h > TUNING.priceDays * HOURS_PER_DAY) x.res = 'old';
    else {
      const sell = seen.g[x.good] && seen.g[x.good][1];
      x.res = sell >= 1.15 * economy.usualPrice(state, x.about, x.good, 'sell') ? 'true' : 'false';
    }
    x.how = { true: 'saw', false: 'not_so', old: 'too_late' }[x.res];
  }
}

/** Newest first, with their words in `t` and what became of them in `mark`. */
export const list = (state) => of(state).items.map((x) => ({ ...x, t: textOf(x), mark: markOf(x) })).reverse();

const HOW = ['saw', 'paper', 'nothing', 'unknown', 'over', 'not_so', 'too_late'];
export function sanitize(r) {
  const out = fresh();
  if (!r || typeof r !== 'object') return out;
  const S = (v) => typeof v === 'string';
  out.items = (Array.isArray(r.items) ? r.items : []).filter((x) => x && S(x.t) && S(x.k) && Number.isFinite(Number(x.h)))
    .map((x) => ({
      id: Math.floor(Number(x.id)) || 0, h: Number(x.h), at: S(x.at) ? x.at : null, src: S(x.src) ? x.src : '', k: x.k, about: S(x.about) ? x.about : null,
      ...(S(x.ev) ? { ev: x.ev } : {}), ...(Number.isFinite(Number(x.by_h)) ? { by_h: Number(x.by_h) } : {}), ...(S(x.good) ? { good: x.good } : {}),
      t: x.t.slice(0, 400), ...(['true', 'false', 'old'].includes(x.res) ? { res: x.res } : {}), ...(HOW.includes(x.how) ? { how: x.how } : {}), ...(Number(x.looked) > 0 ? { looked: Number(x.looked) } : {}),
    })).slice(-TUNING.max);
  out.next = Math.max(1, Math.floor(Number(r.next)) || 1, ...out.items.map((x) => x.id + 1));
  for (const [id, e] of Object.entries(r.rounds || {})) if (e && Number(e.n) > 0 && Number.isFinite(Number(e.h))) out.rounds[id] = { h: Number(e.h), n: Math.floor(Number(e.n)) };
  return out;
}
