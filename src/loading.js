// loading.js: pure. Loading a wagon on its way out of town, and Sundries.
//
// Buying is a deal on paper: the goods are yours at once. They are loaded when the wagon leaves, one of three ways:
//   wait   the wagon's own crew loads it (hours), then it leaves by itself
//   hands  hired hands load it at once, for a share of what the goods cost
//   pack   the player packs it (minigames/packing/). Packed well, it leaves at once with free Sundries aboard, one lot
//          per bundle. Jammed or given up, the crew loads it the slow way. One try for each departure.
// Only goods bought in this town since the wagon arrived count, and a small deal needs no loading. Livestock that runs
// alongside the wagon (herd.js) is not loaded either.
//
// Sundries weigh nothing, take no room and are not on any market: every town pays the same fixed price for them,
// except the town they were packed in. wagon.sundries = { packed in (town id): bundles }
// wagon.fresh = { good: units bought here and not loaded yet }; wagon.loading = { to, kind, since, until };
// wagon.packTried = true once the player has started packing for this departure.
import * as world from './world.js';
import * as herd from './herd.js';
import * as clothes from './clothes.js';
import { cashOf, earn, spend } from './purse.js';

export const TUNING = {
  freeValue: 50,     // goods worth this much or less go straight on
  slow: 7.5,         // the crew takes this many times what the wagon's load_hours and the docks would allow, so that packing the wagon or paying for hands is worth it (the owner, 29 Dec 2026: 400% more than the 1.5 of before)
  feeRate: 0.03,     // hired hands: share of what the goods cost (the same as for unloading, jobs.js HANDLING)
  feeMin: 5,
  sundriesPrice: 15, // dollars a bundle, in every town (docs/BALANCE.md)
};

let goodsById = new Map(), wagonsById = new Map();
export function init(data) {
  goodsById = new Map((data.goods || []).map((g) => [g.id, g]));
  wagonsById = new Map((data.wagons || []).map((w) => [w.id, w]));
}

const wagonOf = (state, uid) => (state.wagons || []).find((w) => w && w.uid === uid) || null;

/** A unit was bought here. */
export function bought(w, good) {
  if (!w.fresh) w.fresh = {};
  w.fresh[good] = (w.fresh[good] || 0) + 1;
}

/** Units left the wagon again (sold): what was on board before goes first. */
export function removed(w, good) {
  if (!w.fresh || !w.fresh[good]) return;
  w.fresh[good] = Math.min(w.fresh[good], Math.floor(Number(w.cargo?.[good]) || 0));
  if (!w.fresh[good]) delete w.fresh[good];
  if (!Object.keys(w.fresh).length) delete w.fresh;
}

/** The wagon has left: everything is loaded. */
export function done(w) { delete w.fresh; delete w.loading; delete w.packTried; }

/**
 * What loading the goods bought here would take: { needed, lbs, value, hours, fee, bundles, canPack }.
 * hours is 0 if the driver's clothes make the crew load it at once (clothes.js). Hours and bundles grow with the share of the wagon it fills, by weight or by space, whichever is more.
 */
export function quote(state, uid) {
  const w = wagonOf(state, uid), def = w && wagonsById.get(w.type_id);
  let lbs = 0, vol = 0, value = 0;
  for (const [id, n] of Object.entries((w && w.fresh) || {})) {
    const g = goodsById.get(id), units = Math.min(n, Math.floor(Number(w.cargo?.[id]) || 0) - herd.walking(w, id));
    if (!g || units < 1) continue;
    lbs += units * (Number(g.weight) || 1); vol += units * (Number(g.volume) || 0); value += units * (Number(w.cost?.[id]) || 0);
  }
  if (!def || !w.location || value <= TUNING.freeValue) return { needed: false, lbs, value, hours: 0, fee: 0, bundles: 0, canPack: false };
  const share = Math.min(1, Math.max(lbs / def.capacity, def.volume > 0 ? vol / def.volume : 0));
  return {
    needed: true, lbs, value,
    hours: clothes.loadsAtOnce(w.clothes) ? 0 : Math.max(1, Math.ceil(TUNING.slow * Math.max(def.load_hours * share, lbs / Math.max(1, world.dockRate(state, w.location))) - 1e-9)),
    fee: Math.max(TUNING.feeMin, Math.round(value * TUNING.feeRate)),
    bundles: Math.max(1, Math.ceil(def.bundles * share - 1e-9)),
    canPack: !w.packTried,
  };
}

/** Take the hired hands' fee from the wagon. { ok, fee } or { ok:false, error }. */
export function payHands(state, uid) {
  const q = quote(state, uid);
  return spend(wagonOf(state, uid), q.fee) ? { ok: true, fee: q.fee } : { ok: false, error: 'HANDS_NEED_CASH' };
}

/** Put the bundles the player packed on the wagon. */
export function addSundries(w, townId, bundles) {
  if (!(bundles > 0)) return;
  if (!w.sundries) w.sundries = {};
  w.sundries[townId] = (w.sundries[townId] || 0) + bundles;
}

/** Sundries on a wagon: { bundles, sellable, value } where value is what this town pays for those it takes. */
export function sundries(w) {
  let bundles = 0, sellable = 0;
  for (const [from, n] of Object.entries((w && w.sundries) || {})) { bundles += n; if (w.location && !w.trip && from !== w.location) sellable += n; }
  return { bundles, sellable, value: sellable * TUNING.sundriesPrice };
}

/** Sell every bundle this town takes. { ok, bundles, money } or { ok:false, error }. */
export function sellSundries(state, uid) {
  const w = wagonOf(state, uid), s = sundries(w);
  if (!s.sellable) return { ok: false, error: 'NO_SUNDRIES' };
  const kept = w.sundries[w.location];
  if (kept) w.sundries = { [w.location]: kept }; else delete w.sundries;
  earn(w, s.value);
  return { ok: true, bundles: s.sellable, money: s.value };
}

/** The saved fields of a wagon, checked (state.js migrate). */
export function sanitize(w) {
  const counts = (o) => { const out = Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).map(([k, v]) => [k, Math.floor(Number(v))]).filter(([, v]) => v >= 1)); return Object.keys(out).length ? out : null; };
  const fresh = counts(w?.fresh), sund = counts(w?.sundries), l = w?.loading;
  return {
    ...(fresh ? { fresh } : {}), ...(sund ? { sundries: sund } : {}), ...(w?.packTried ? { packTried: true } : {}),
    ...(l && typeof l.to === 'string' && Number.isFinite(Number(l.until)) ? { loading: { to: l.to, kind: String(l.kind || 'shortest'), since: Number(l.since) || 0, until: Number(l.until) } } : {}),
  };
}

export const canPay = (state, uid) => cashOf(wagonOf(state, uid)) >= quote(state, uid).fee;
