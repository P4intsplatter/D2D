// home.js: pure. Letters from the family, and the home the player builds in one town (docs/HANG_YOUR_HAT.md).
// The steps, their prices and the letters are in data/home.json.
//   state.letters = [{id, h: game hour it was handed over, town}], oldest first. The first one opens settling.
//   state.homes   = [{town, built: [step ids, in order], made: {step id: game hour}, since_h, safe: money,
//                     crop: {good: units waiting at the homestead}, last: {h, money} or null: the saloon's last month,
//                     store: {good: {n: units, cost: average price paid}} in the warehouse}].
//                   Only one home for now; it is a list so a second can come later without breaking saves. The first step
//                   (the shop) settles you there for good.
// The safe works like a bank: any wagon parked in the home town can put money in or take it out.
// On the first of each month the homestead's harvest comes in ("grows") and the saloon pays into the safe ("earns"), both
// by the share of the month they stood. A harvest waits for a wagon, up to "keeps_months" of it.
// The last steps are gifts to the town ("patron"): what they do to it is in status.js (lift) and economy.js (moodEffects).
import { hourOf, dateOf } from './clock.js';
import { cashOf, spend, safeOf } from './purse.js';
import { grantUnit, settleHerd } from './economy.js';
import { queuedToSell } from './jobs.js';
import * as loading from './loading.js';

let STEPS = [], LETTERS = [];

export function init(data) {
  const d = (data && data.home) || {};
  STEPS = Array.isArray(d.steps) ? d.steps : [];
  LETTERS = Array.isArray(d.letters) ? d.letters : [];
}

export const steps = () => STEPS;
export const letterDef = (id) => LETTERS.find((l) => l.id === id) || null;

const wagonOf = (state, uid) => ((state && state.wagons) || []).find((w) => w && w.uid === uid) || null;
const parked = (w) => Boolean(w && w.location && !w.trip);

// ---------- letters ----------
/** Post waiting for you: handed over in the first town where one of your wagons is standing. Returns the new letters. */
export function mail(state, hour) {
  const w = state.wagons.find(parked);
  if (!w) return [];
  const got = LETTERS.filter((l) => hour >= hourOf(...l.date) && !state.letters.some((x) => x.id === l.id)).map((l) => ({ id: l.id, h: hour, town: w.location }));
  if (got.length) state.letters.push(...got);
  return got;
}

/** Your letters with their words, newest first: [{id, h, town, from, text: [paragraphs]}] */
export const letters = (state) => state.letters.map((x) => ({ ...letterDef(x.id), ...x })).filter((x) => x.text).reverse();

/** Has the letter come that sets the player thinking about a home? */
export const canSettle = (state) => state.letters.some((x) => (letterDef(x.id) || {}).opens === 'home');

// ---------- the home ----------
export const homeOf = (state) => state.homes[0] || null;
export const has = (home, id) => Boolean(home && home.built.includes(id));
export const hasSafe = (home) => STEPS.some((s) => s.safe && has(home, s.id));

/** The next step that can be built, or null when the ladder has no more. */
export const nextStep = (state) => STEPS.find((s) => !has(homeOf(state), s.id)) || null;

/**
 * Can this wagon pay for the next step where it stands? { ok, step, town, have, reason }
 * It pays from the safe first and then from its own money, so it keeps what it can to trade with.
 */
export function quote(state, uid) {
  const w = wagonOf(state, uid), home = homeOf(state), step = nextStep(state);
  const town = home ? home.town : parked(w) ? w.location : null;
  const have = cashOf(w) + safeOf(home);
  let reason = '';
  if (!canSettle(state)) reason = 'NOT_YET';
  else if (!step) reason = 'ALL_BUILT';
  else if (!w) reason = 'WAGON_NOT_FOUND';
  else if (!parked(w) || w.location !== town) reason = home ? 'NOT_AT_HOME' : 'NOT_IN_TOWN';
  else if (have < step.price) reason = 'INSUFFICIENT_CASH';
  return { ok: reason === '', reason, step, town, have };
}

/** Build the next step. The first one settles the player in the wagon's town. {ok, step, town} or {ok:false, error} */
export function build(state, uid, hour) {
  const q = quote(state, uid);
  if (!q.ok) return { ok: false, error: q.reason };
  let home = homeOf(state);
  if (!home) state.homes.push(home = { town: q.town, built: [], made: {}, since_h: Math.floor(hour), safe: 0, crop: {}, last: null, store: {} });
  const fromSafe = Math.min(safeOf(home), q.step.price);
  home.safe = safeOf(home) - fromSafe;
  spend(wagonOf(state, uid), q.step.price - fromSafe);
  home.built.push(q.step.id);
  home.made[q.step.id] = Math.floor(hour);
  const t = (state.towns || {})[home.town];
  if (q.step.patron && t && t.mood && t.mood.kind === 'bust') delete t.mood; // the hard times end at once
  return { ok: true, step: q.step, town: q.town };
}

/** Move money between a wagon parked at home and the safe: a positive amount goes in, a negative one comes out. */
export function useSafe(state, uid, amount) {
  const w = wagonOf(state, uid), home = homeOf(state), a = Math.round(Number(amount));
  if (!w) return { ok: false, error: 'WAGON_NOT_FOUND' };
  if (!hasSafe(home)) return { ok: false, error: 'NO_SAFE' };
  if (!parked(w) || w.location !== home.town) return { ok: false, error: 'NOT_AT_HOME' };
  if (!Number.isFinite(a) || a === 0) return { ok: false, error: 'BAD_AMOUNT' };
  if (a > cashOf(w)) return { ok: false, error: 'INSUFFICIENT_CASH' };
  if (-a > safeOf(home)) return { ok: false, error: 'SAFE_SHORT' };
  w.cash = cashOf(w) - a;
  home.safe = safeOf(home) + a;
  return { ok: true, moved: Math.abs(a) };
}

// ---------- what stands there ----------
const stageAt = (home, step, hour) => (step.stages || []).filter((x) => hour - (home.made[step.id] || 0) >= x.days * 24).pop() || null;

/** The buildings to be seen, in the order they go on the picture: [{id, label, art}]. The saloon took the shop's place. */
export function standing(home, hour) {
  const up = STEPS.filter((s) => has(home, s.id));
  return up.filter((s) => !up.some((x) => x.replaces === s.id)).map((s) => {
    const now = stageAt(home, s, hour) || {};
    return { id: s.id, label: now.label || s.label || s.name, art: now.art || s.id };
  });
}

/** Call at every midnight: the buildings that reached a new stage since the last one, [{town, text}]. */
export function progress(state, at) {
  return state.homes.flatMap((home) => STEPS.filter((s) => has(home, s.id)).flatMap((s) => (s.stages || [])
    .filter((x) => x.news && at - (home.made[s.id] || 0) >= x.days * 24 && at - 24 - (home.made[s.id] || 0) < x.days * 24)
    .map((x) => ({ town: home.town, text: x.news }))));
}

// ---------- the warehouse ----------
/**
 * Move goods between a wagon parked at home and the warehouse: a positive number goes in, a negative one comes out, as many
 * as there are (and as fit on the wagon). Goods queued for sale stay on the wagon. The price paid goes with the goods, and
 * what comes out has to be loaded when the wagon leaves, like anything picked up in town (loading.js). {ok, moved} or {ok:false, error}
 */
export function moveGoods(state, uid, good, qty) {
  const w = wagonOf(state, uid), home = homeOf(state), n = Math.floor(Math.abs(Number(qty)) || 0);
  if (!w) return { ok: false, error: 'WAGON_NOT_FOUND' };
  if (!stepWith(home, 'stores')) return { ok: false, error: 'NO_WAREHOUSE' };
  if (!parked(w) || w.location !== home.town) return { ok: false, error: 'NOT_AT_HOME' };
  if (w.loading) return { ok: false, error: 'WAGON_LOADING' };
  if (n < 1) return { ok: false, error: 'INVALID_QTY' };
  const kept = home.store[good] || { n: 0, cost: 0 }, held = Math.floor(Number(w.cargo[good]) || 0), paid = Number(w.cost && w.cost[good]) || 0;
  const average = (a, costA, b, costB) => Math.round(((a * costA + b * costB) / (a + b)) * 100) / 100;
  if (qty > 0) {
    const moved = Math.min(n, held - queuedToSell(w, good));
    if (moved < 1) return { ok: false, error: 'INSUFFICIENT_CARGO' };
    home.store[good] = { n: kept.n + moved, cost: average(kept.n, kept.cost, moved, paid) };
    if (held > moved) w.cargo[good] = held - moved;
    else { delete w.cargo[good]; if (w.cost) delete w.cost[good]; }
    loading.removed(w, good);
    settleHerd(w);
    return { ok: true, moved };
  }
  if (!kept.n) return { ok: false, error: 'NOT_STORED' };
  let moved = 0;
  while (moved < Math.min(n, kept.n) && grantUnit(w, good).ok) { loading.bought(w, good); moved++; }
  if (!moved) return { ok: false, error: 'WAGON_FULL' };
  const cost = average(held, paid, moved, kept.cost);
  if (cost > 0) w.cost = { ...(w.cost || {}), [good]: cost };
  if (kept.n > moved) home.store[good] = { n: kept.n - moved, cost: kept.cost }; else delete home.store[good];
  return { ok: true, moved };
}

// ---------- what the home brings in ----------
/** The step that grows goods ("grows") or makes money ("earns"), if the home has it. */
export const stepWith = (home, key) => STEPS.find((s) => s[key] && has(home, s.id)) || null;
export const cropUnits = (home) => Object.values((home && home.crop) || {}).reduce((n, q) => n + q, 0);

/**
 * Call at every midnight; on the first of a month it settles the month that ended. Returns one entry per home that has
 * something to tell: { town, crop: {good: units brought in} | null, full: some of it did not fit, takings: [{name, money}] | null, money }.
 */
export function monthEnd(state, at, rng) {
  const d = dateOf(at), out = [];
  if (d.day !== 1) return out;
  const start = d.month === 1 ? hourOf(d.year - 1, 12, 1) : hourOf(d.year, d.month - 1, 1);
  for (const home of state.homes) {
    const share = (step) => Math.max(0, Math.min(1, (at - (home.made[step.id] || 0)) / (at - start)));
    const farm = stepWith(home, 'grows'), bar = stepWith(home, 'earns'), r = { town: home.town, crop: null, full: false, takings: null, money: 0 };
    if (farm) {
      r.crop = {};
      for (const [good, month] of Object.entries(farm.grows)) {
        const grown = Math.floor(month * share(farm)), held = home.crop[good] || 0, fits = Math.min(grown, Math.max(0, month * farm.keeps_months - held));
        if (fits < grown) r.full = true;
        if (fits > 0) { home.crop[good] = held + fits; r.crop[good] = fits; }
      }
    }
    if (bar) {
      r.takings = bar.earns.map((e) => ({ name: e.name, money: Math.round(e.month * share(bar) * (1 + e.luck * (2 * rng() - 1))) }));
      r.money = r.takings.reduce((n, t) => n + t.money, 0);
      home.safe = safeOf(home) + r.money;
      home.last = { h: at, money: r.money };
    }
    if (r.full || r.money || (r.crop && Object.keys(r.crop).length)) out.push(r);
  }
  return out;
}

/** Load the waiting harvest onto a wagon parked at home, as much as fits. {ok, took: {good: units}, left} or {ok:false, error} */
export function collect(state, uid) {
  const w = wagonOf(state, uid), home = homeOf(state), took = {};
  if (!w) return { ok: false, error: 'WAGON_NOT_FOUND' };
  if (!home || !parked(w) || w.location !== home.town) return { ok: false, error: 'NOT_AT_HOME' };
  if (w.loading) return { ok: false, error: 'WAGON_LOADING' };
  if (!cropUnits(home)) return { ok: false, error: 'NO_HARVEST' };
  for (const good of Object.keys(home.crop)) {
    while (home.crop[good] > 0 && grantUnit(w, good).ok) { home.crop[good]--; took[good] = (took[good] || 0) + 1; }
    if (!home.crop[good]) delete home.crop[good];
  }
  return Object.keys(took).length ? { ok: true, took, left: cropUnits(home) } : { ok: false, error: 'NO_ROOM' };
}

// ---------- saves ----------
const hourIn = (h) => Math.max(0, Math.floor(Number(h) || 0));

const numbers = (o, least) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).map(([k, v]) => [k, Math.floor(Number(v))]).filter(([, v]) => v >= least));

export function sanitizeHomes(list) {
  return (Array.isArray(list) ? list : [])
    .filter((h) => h && typeof h.town === 'string' && Array.isArray(h.built))
    .map((h) => ({
      town: h.town, built: [...new Set(h.built.filter((x) => typeof x === 'string'))], made: numbers(h.made, 0), since_h: hourIn(h.since_h), safe: safeOf(h),
      crop: numbers(h.crop, 1), last: h.last && Number(h.last.money) > 0 ? { h: hourIn(h.last.h), money: Math.round(Number(h.last.money)) } : null,
      store: Object.fromEntries(Object.entries(h.store && typeof h.store === 'object' ? h.store : {})
        .map(([k, v]) => [k, { n: Math.floor(Number(v && v.n) || 0), cost: Math.max(0, Number(v && v.cost) || 0) }]).filter(([, v]) => v.n >= 1)),
    }))
    .filter((h) => h.built.length);
}

export function sanitizeLetters(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : [])
    .filter((x) => x && typeof x.id === 'string' && !seen.has(x.id) && seen.add(x.id))
    .map((x) => ({ id: x.id, h: hourIn(x.h), town: typeof x.town === 'string' ? x.town : null }));
}
