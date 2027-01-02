// sim.js: pure. Wires the scheduler to the game systems. This is the only place that decides what happens
// at a given game hour; main.js and the bot just call advance(). No DOM, no real-time clock, no Math.random.
//
// Event types (state.queue):
//   day         every midnight: market step, towns founded that day, wages and feed, spoilage, healing, contracts, price snapshot, letters, and on the first of a month what the home brought in
//   work        every hour while any wagon has buying or selling to do (jobs.js)
//   trip_event  something happens on the road (weather, outlaws, a mishap, a peaceful meeting) {uid, depart, i}
//   loaded      the crew has loaded a wagon, and it leaves {uid, since} (loading.js)
//   arrive      a wagon reaches its destination {uid, depart}
//
// Notices are what the UI needs to hear about: {type:'arrival'|'event'|'mishap'|'combat'|'desertion'|'stock_lost', ...}.
import * as sched from './scheduler.js';
import { rngFor, HOURS_PER_DAY } from './clock.js';
import * as economy from './economy.js';
import * as repair from './repair.js';
import * as contracts from './contracts.js';
import * as events from './events.js';
import * as mishaps from './mishaps.js';
import * as guards from './guards.js';
import * as awards from './awards.js';
import * as travel from './travel.js';
import * as seen from './seen.js';
import * as status from './status.js';
import * as world from './world.js';
import * as jobs from './jobs.js';
import * as upkeep from './upkeep.js';
import * as loading from './loading.js';
import * as herd from './herd.js';
import * as press from './press.js';
import * as rumors from './rumors.js';
import * as happenings from './happenings.js';
import * as encounters from './encounters.js';
import * as hats from './hats.js';
import * as clothes from './clothes.js';
import * as home from './home.js';
import * as crafts from './crafts.js';
import { boon } from './progression.js';

let goodIds = [];

export function init(data) {
  goodIds = (Array.isArray(data.goods) ? data.goods : Object.values(data.goods || {})).map((g) => g.id);
}

const wagonOf = (state, uid) => state.wagons.find((w) => w.uid === uid) || null;

/** Your wagons look around: the prices where they are (for the Mercantile Ledger), how the town is doing, and which rumors held up. The paper is read only on arrival. */
export function observe(state) {
  const hour = state.clock.hour;
  seen.observeWagonTowns(state, hour, goodIds, (t, g, side) => economy.getPrice(state, t, g, side), {
    status: (town) => status.townStatus(state, town, hour),
  });
  press.look(state);
  rumors.settle(state);
}

const deliverMail = (state, hour, ctx) => { for (const l of home.mail(state, hour)) ctx.notice({ type: 'letter', id: l.id, town: l.town }); };

// ---------- handlers ----------
sched.register('day', (state, ev, ctx) => {
  const at = ev.at, before = press.moods(state), founded = world.foundedAt(at);
  economy.dayStep(state, ctx.rngFor('market', at));
  const began = happenings.day(state, at, ctx.rngFor('happening', at)), posted = {};
  for (const e of began) { const type = happenings.typeOf(e.type); posted[e.id] = contracts.postWanted(state, e, type, happenings.goodsAt(type, e.town), at, ctx.rngFor('wanted', e.id)); }
  press.day(state, at, before, founded, began, posted);
  for (const id of founded) ctx.notice({ type: 'town_founded', id });
  upkeep.chargeDay(state);
  repair.heal(state, 1);
  contracts.refresh(state, at, ctx.rngFor('contracts', at));
  observe(state);
  for (const p of home.progress(state, at)) ctx.notice({ type: 'home_stage', ...p });
  for (const m of home.monthEnd(state, at, ctx.rngFor('home', at))) ctx.notice({ type: 'home_month', ...m });
  deliverMail(state, at, ctx);
  sched.schedule(state, 'day', at + HOURS_PER_DAY);
});

sched.register('work', (state, ev, ctx) => {
  for (const n of jobs.work(state)) ctx.notice(n);
  if (jobs.hasJobs(state)) sched.schedule(state, 'work', ev.at + 1);
});

sched.register('trip_event', (state, ev, ctx) => {
  const { uid, depart, i } = ev.data;
  const w = wagonOf(state, uid);
  const trip = w && w.trip;
  if (!trip || trip.depart_h !== depart) return; // the trip it belonged to is over
  const e = trip.events && trip.events[i];
  if (!e || e.resolved) return;
  if (e.type === 'mishap') {
    const m = mishaps.applyMishap(state, uid, e, ctx.rngFor('mishap', uid, ev.at, i));
    if (m) ctx.notice({ type: 'mishap', uid, text: m.text, lost: m.lost, foiled: m.foiled });
    return;
  }
  if (e.type === 'encounter') {
    const m = encounters.meet(state, uid, e, ev.at, ctx.rngFor('meet', uid, ev.at, i));
    if (m) ctx.notice({ type: 'encounter', uid, ...m });
    return;
  }
  const r = events.applyEvent(state, uid, e);
  const delay = Number(e.effects && e.effects.delay_h) || 0;
  if (delay > 0) { // an unrest delay: the wagon waits where it is and arrives that much later
    sched.cancel(state, (x) => x.type === 'arrive' && x.data.uid === uid && x.data.depart === depart);
    travel.addWait(trip, ev.at, delay);
    sched.schedule(state, 'arrive', trip.eta_h, { uid, depart });
  }
  ctx.notice({ type: 'event', uid, id: e.id, name: e.name, messageId: e.message_id, log: r && r.log, delayH: delay || undefined });
  const pc = trip.pendingCombat;
  if (pc) {
    delete trip.pendingCombat;
    ctx.notice({ type: 'combat', uid, strength: pc.outlawStrength, ground: pc.ground, gang: pc.eventId });
    ctx.stop(); // the clock halts here until the fight is settled
  }
});

sched.register('arrive', (state, ev, ctx) => {
  const { uid, depart } = ev.data;
  const w = wagonOf(state, uid);
  const trip = w && w.trip;
  if (!trip || trip.depart_h !== depart) return;
  w.location = trip.to;
  w.trip = null;
  crafts.work(state, w, ev.at - trip.depart_h);
  const made = crafts.finish(state, w, ctx.rngFor('craft', uid, ev.at));
  clothes.arrive(w);
  const worn = travel.wearOnArrival(w, trip, state); // the road's wear (docs/ROADS.md)
  const ups = awards.forArrival(state, travel.tripMiles(trip)); // every leg counts, if it was rerouted
  const expected = press.knownStatus(state, trip.to);
  press.read(state);
  const changed = press.knownStatus(state, trip.to) !== expected; // the map was out of date about this town
  ctx.notice({ type: 'arrival', uid, from: trip.from, to: trip.to, ups, worn, changed });
  if (made.length) ctx.notice({ type: 'crafted', uid, made });
  const strayed = herd.rollLoss(w, ctx.rngFor('herd', uid, ev.at), travel.trailShare(trip), clothes.strays(w.clothes) * (1 - boon(state, 'animal_handling', 'strays'))); // animals that ran alongside
  if (strayed) ctx.notice({ type: 'stock_lost', uid, ...strayed });
  const gift = !strayed && herd.any(w) ? clothes.drove(state, w) : null;
  if (gift) ctx.notice({ type: 'gift', uid, id: gift.id, town: trip.to });
  economy.settleHerd(w);
  const gone = guards.rollDesertion(state, uid, trip.to, ctx.rngFor('guards', uid, ev.at), ev.at);
  if (gone > 0) ctx.notice({ type: 'desertion', uid, town: trip.to, count: gone });
  observe(state);
  rumors.hear(state, w.location, ev.at, ctx.rngFor('rumor', uid, ev.at), { worn: w.cameIn }); // the talk of the town: one comes free
  deliverMail(state, ev.at, ctx);
  if (ctx.stopOnArrival) ctx.stop(); // the player asked to be stopped here, to get their bearings
});

sched.register('loaded', (state, ev, ctx) => {
  const w = wagonOf(state, ev.data.uid), l = w && w.loading;
  if (!l || l.since !== ev.data.since) return; // stopped, or begun again
  const r = startTrip(state, w.uid, l.to, l.kind);
  if (r.ok) { ctx.notice({ type: 'left', uid: w.uid, to: l.to }); return; }
  loading.done(w); // the goods are aboard, but the road closed or the money for the ferry is gone
  ctx.notice({ type: 'held', uid: w.uid, to: l.to, result: r });
});

// ---------- public ----------
/** Run the world forward to `targetHour`. Returns {hour, stopped, notices}. */
export function advance(state, targetHour, opts = {}) {
  const ctx = { rngFor: (...keys) => rngFor(state.seed, ...keys), stopOnArrival: Boolean(opts.stopOnArrival) };
  return sched.advance(state, targetHour, ctx);
}

/** Convenience: advance by a number of game hours. */
export const advanceBy = (state, hours) => advance(state, state.clock.hour + hours);

/**
 * Send a wagon. Rolls trail events and mishaps, then puts the events and the arrival on the queue.
 * Returns travel.startTrip's result ({ok, etaH} or {ok:false, error}).
 */
export function startTrip(state, uid, toId, kind = 'shortest') {
  observe(state); // the departure town's final prices, before the wagon leaves
  economy.settleHerd(wagonOf(state, uid));
  const hadJobs = jobs.busy(wagonOf(state, uid));
  const hour = state.clock.hour;
  const r = travel.startTrip(state, uid, toId, hour, kind);
  if (!r.ok) return r;
  if (hadJobs) jobs.cancelJob(state, uid, null); // leaving with business unfinished: the goods stay on the wagon
  loading.done(wagonOf(state, uid));
  hats.leave(wagonOf(state, uid));
  const trip0 = wagonOf(state, uid).trip; // trouble from the road's danger (docs/ROADS.md), or as before for old roads
  events.rollEvents(state, uid, hour, rngFor(state.seed, 'trip', uid, hour), travel.tripDanger(trip0, hour, wagonOf(state, uid).clothes), travel.troubleFactor(state));
  mishaps.rollTripMishap(state, uid, hour, rngFor(state.seed, 'tripmishap', uid, hour));
  encounters.roll(state, uid, hour, rngFor(state.seed, 'encounter', uid, hour));
  const trip = wagonOf(state, uid).trip;
  (trip.events || []).forEach((e, i) => {
    sched.schedule(state, 'trip_event', Math.min(e.trigger_h, trip.eta_h), { uid, depart: trip.depart_h, i });
  });
  sched.schedule(state, 'arrive', trip.eta_h, { uid, depart: trip.depart_h }); // after the road events at the same hour
  return r;
}

/**
 * Leave town the way the game does: load what was bought here, then go (loading.js). `how` is 'wait' (the crew loads it
 * and the wagon leaves when they are done), 'hands' (paid, leaves now) or 'packed' (the player packed it: leaves now,
 * with Sundries). Nothing to load, or a crew that loads at once (clothes.js): leaves now. Returns { ok, etaH } or { ok, loading: true, hours }, plus { fee } or
 * { bundles }; or { ok:false, error }, with nothing changed.
 */
export function depart(state, uid, toId, kind = 'shortest', how = 'wait') {
  const w = wagonOf(state, uid), hour = state.clock.hour;
  if (w && w.loading) return { ok: false, error: 'WAGON_LOADING' };
  const can = travel.canStart(state, uid, toId, hour, kind);
  if (!can.ok) return can;
  economy.settleHerd(w);
  const q = loading.quote(state, uid), from = w.location;
  if (!q.needed || (how === 'wait' && !q.hours)) return startTrip(state, uid, toId, kind);
  if (how === 'wait') {
    if (jobs.busy(w)) jobs.cancelJob(state, uid, null);
    w.loading = { to: toId, kind, since: hour, until: hour + q.hours };
    sched.schedule(state, 'loaded', w.loading.until, { uid, since: hour });
    return { ok: true, loading: true, hours: q.hours };
  }
  const cash = w.cash;
  if (how === 'hands') { const p = loading.payHands(state, uid); if (!p.ok) return p; }
  const r = startTrip(state, uid, toId, kind);
  if (!r.ok) { w.cash = cash; return r; } // the fee left too little for the ferry
  if (how === 'packed') loading.addSundries(w, from, q.bundles);
  return { ...r, ...(how === 'hands' ? { fee: q.fee } : { bundles: q.bundles }) };
}

/** The player starts packing: that uses up this departure's one try. */
export function startPacking(state, uid) {
  const w = wagonOf(state, uid), q = loading.quote(state, uid);
  if (!w || w.loading || !q.needed || !q.canPack) return { ok: false, error: 'CANNOT_PACK' };
  w.packTried = true;
  return { ok: true, bundles: q.bundles };
}

/** Call the crew off: the wagon stays, and the goods have to be loaded from the start again. */
export function stopLoading(state, uid) {
  const w = wagonOf(state, uid);
  if (!w || !w.loading) return { ok: false, error: 'NOT_LOADING' };
  sched.cancel(state, (e) => e.type === 'loaded' && e.data.uid === uid);
  delete w.loading;
  return { ok: true };
}

/** What a trip would take, without starting it, by route `kind` (travel.ROUTE_KINDS); lists every option. */
export function quoteTrip(state, uid, toId, kind = 'shortest') {
  return travel.quote(state, uid, toId, state.clock.hour, kind); // works parked or on the road
}

/** Send a wagon that is on the road somewhere else, from where it is now. Returns {ok, etaH, miles} or {ok:false, error}. */
export function reroute(state, uid, toId, kind = 'shortest') {
  const w = wagonOf(state, uid);
  const oldDepart = w && w.trip ? w.trip.depart_h : null;
  const hour = state.clock.hour;
  const r = travel.reroute(state, uid, toId, hour, kind);
  if (!r.ok) return r;
  crafts.work(state, w, hour - oldDepart); // the work goes on; the new leg counts from here
  sched.cancel(state, (e) => (e.type === 'trip_event' || e.type === 'arrive') && e.data.uid === uid && e.data.depart === oldDepart);
  const fired = w.trip.events; // what has already happened on the road stays
  events.rollEvents(state, uid, hour, rngFor(state.seed, 'reroute', uid, hour), travel.tripDanger(w.trip, hour, w.clothes), travel.troubleFactor(state));
  w.trip.events = [...fired, ...(w.trip.events || [])];
  mishaps.rollTripMishap(state, uid, hour, rngFor(state.seed, 'reroutemishap', uid, hour));
  encounters.roll(state, uid, hour, rngFor(state.seed, 'rerouteencounter', uid, hour));
  w.trip.events.forEach((e, i) => {
    if (i < fired.length) return;
    sched.schedule(state, 'trip_event', Math.min(e.trigger_h, w.trip.eta_h), { uid, depart: w.trip.depart_h, i });
  });
  sched.schedule(state, 'arrive', w.trip.eta_h, { uid, depart: w.trip.depart_h });
  return r;
}

/** Call once after loading or starting a game: fills the bulletin boards the first time, and starts what has to be running. */
export function start(state) {
  // after loading a save with work in progress, the hourly work clock has to be running
  if (jobs.hasJobs(state) && !sched.pending(state, 'work').length) sched.schedule(state, 'work', state.clock.hour + 1);
  if (!contracts.posted(state)) contracts.refresh(state, state.clock.hour, rngFor(state.seed, 'contracts', state.clock.hour));
  press.firstEdition(state);
  if (state.press.read_h < 0) press.read(state); // a new game opens with the day's paper
  observe(state);
  const w = state.wagons.find((x) => !x.trip && x.location);
  if (w && state.rumors.next === 1) rumors.hear(state, w.location, state.clock.hour, rngFor(state.seed, 'rumor', w.uid, state.clock.hour)); // the first one
}

/** Buy a round of drinks in the wagon's town and hear a rumor (rumors.js). */
export const buyRound = (state, uid) => rumors.buyRound(state, uid, (...keys) => rngFor(state.seed, ...keys));

/** What an order would involve (instant part, timed part, hours, cost of hands) without placing it. */
export function quoteOrder(state, uid, job) {
  return jobs.quoteOrder(state, uid, job);
}

/**
 * Place a buy or sell the way the game does: small deals are instant, a big one handles a few items at once and
 * puts the rest on the clock (optionally with hired hands). Returns jobs.placeOrder's result.
 */
export function placeOrder(state, uid, job, opts) {
  const r = jobs.placeOrder(state, uid, job, opts);
  if (r.ok && r.job) wake(state);
  return r;
}

/** Queue buying or selling for a parked wagon (timed: see jobs.js). Starts the hourly work clock if it is idle. */
export function order(state, uid, job) {
  const r = jobs.addJob(state, uid, job);
  if (r.ok) wake(state);
  return r;
}

export function cancelOrder(state, uid, jobId) {
  return jobs.cancelJob(state, uid, jobId);
}

export function moveOrder(state, uid, jobId, delta) {
  return jobs.moveJob(state, uid, jobId, delta);
}

const wake = (state) => { if (!sched.pending(state, 'work').length) sched.schedule(state, 'work', state.clock.hour + 1); };
