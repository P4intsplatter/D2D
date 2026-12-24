// jobs.js: pure. Timed buying, selling and storing. A wagon in a town works through its job list one hour of
// game time at a time. Each hour the crew can move up to the wagon's load rate in pounds, but every wagon working
// in a town shares that town's dock capacity (world.dockRate), first come first served, so wagons queue at small
// towns. Every unit changes the shelf and the next unit's price.
//
// A job that cannot go on (the price passed its limit, no cash, nothing in stock, the wagon or a warehouse is full)
// waits and tries again each hour, but it does NOT hold up the jobs behind it: the crew works the next job that can
// move. A sell job started with `consign` that stalls on price hands what is left to a local agent instead
// (a 'store' job: the goods are unloaded into the town warehouse and sold later at your price, see agent.js).
//
// job = { id, kind: 'buy'|'sell'|'store'|'recall', good, qty (units left), total, limit, done, money, carry, status,
//         consign (sell only), lot (recall only), hands (true if hired hands are speeding this order up) }
//   limit: dollars. buy: the most you pay. sell/store: the least you take. 0 = none (store always has one).
// status: 'working' | 'queued' (no crew time or dock room left this hour) | 'limit' | 'cash' | 'stock' | 'wagon_full'
//         | 'storage' (the town warehouse is full) | 'agent_full' (your agent's share of it is full) | 'gone'
//         | 'wrong_wagon' (an order from an older save, for goods this wagon may no longer buy: haul.js)
import * as economy from './economy.js';
import * as world from './world.js';
import * as awards from './awards.js';
import * as agent from './agent.js';
import * as loading from './loading.js';
import * as haul from './haul.js';

// Buying is done at once, whatever its size: the goods are loaded when the wagon leaves (loading.js).
// Small sales are instant; only a big one needs dock time. A sale worth $50 or less is done at once.
// A bigger one handles its first few items at once and the rest takes time, unless the player hires hands, which
// makes the crew several times faster for that order (for a fee).
export const HANDLING = { freeValue: 50, freeUnits: 3, handsRate: 0.03, handsMin: 5, handsMult: 4 };

let goodsById = new Map();
let wagonsById = new Map();

export function init(data) {
  agent.init(data);
  loading.init(data);
  goodsById = new Map((Array.isArray(data.goods) ? data.goods : []).map((g) => [g.id, g]));
  wagonsById = new Map((Array.isArray(data.wagons) ? data.wagons : []).map((w) => [w.id, w]));
}

const wagonOf = (state, uid) => (state.wagons || []).find((w) => w && w.uid === uid) || null;
const loadRate = (w) => Math.max(1, Number(wagonsById.get(w.type_id)?.load_rate) || 800);
const queuedUnits = (w, kinds, good) => (w.jobs || []).filter((j) => kinds.includes(j.kind) && j.good === good).reduce((n, j) => n + j.qty, 0);

/**
 * Queue a job. job = { kind, good, qty, limit?, consign?, lot? }. Returns { ok, job } or { ok:false, error }.
 * 'recall' takes `lot` (an agent lot id in this town) instead of `good`.
 */
export function addJob(state, uid, { kind, good, qty, limit, consign, lot }) {
  const w = wagonOf(state, uid);
  if (!w) return { ok: false, error: 'WAGON_NOT_FOUND' };
  if (w.trip || !w.location) return { ok: false, error: 'WAGON_IN_TRANSIT' };
  if (w.loading) return { ok: false, error: 'WAGON_LOADING' };
  if (!world.isActive(state, w.location) || !state.towns?.[w.location]) return { ok: false, error: 'TOWN_NOT_FOUND' };
  if (!['buy', 'sell', 'store', 'recall'].includes(kind)) return { ok: false, error: 'INVALID_KIND' };
  const n = Math.floor(Number(qty));
  if (!(n >= 1)) return { ok: false, error: 'INVALID_QTY' };
  const lim = Number(limit);
  let goodId = good;
  if (kind === 'recall') {
    const l = agent.holdingsIn(state, w.location)?.lots.find((x) => x.id === lot);
    if (!l) return { ok: false, error: 'LOT_NOT_FOUND' };
    goodId = l.good;
    if (n > l.qty) return { ok: false, error: 'INVALID_QTY' };
  }
  if (!goodsById.has(goodId)) return { ok: false, error: 'UNKNOWN_GOOD' };
  if (kind === 'buy' && !haul.canBuy(w.type_id, goodId)) return { ok: false, error: 'WRONG_WAGON', needs: (haul.wagonFor(goodId) || {}).name };
  if (kind === 'store' && !(lim >= 1)) return { ok: false, error: 'LIMIT_REQUIRED' };
  if ((kind === 'sell' || kind === 'store') && n > (Number(w.cargo?.[goodId]) || 0) - queuedUnits(w, ['sell', 'store'], goodId)) return { ok: false, error: 'INSUFFICIENT_CARGO' };
  const job = {
    id: Number.isFinite(Number(state.nextJobId)) ? Math.floor(state.nextJobId) : 1,
    kind, good: goodId, qty: n, total: n, done: 0, money: 0, carry: 0, status: 'queued',
    limit: Number.isFinite(lim) && lim > 0 ? Math.round(lim) : 0, // 0 = no limit
    ...(kind === 'sell' && consign ? { consign: true } : {}),
    ...(kind === 'recall' ? { lot } : {}),
  };
  state.nextJobId = job.id + 1;
  if (!Array.isArray(w.jobs)) w.jobs = [];
  if (!w.jobs.length) w.jobSince = Number(state.clock?.hour) || 0;
  w.jobs.push(job);
  return { ok: true, job };
}

/** Drop one job (or every job of the wagon). Goods and money already moved stay moved. */
export function cancelJob(state, uid, jobId) {
  const w = wagonOf(state, uid);
  if (!w || !Array.isArray(w.jobs)) return { ok: false, error: 'JOB_NOT_FOUND' };
  const before = w.jobs.length;
  w.jobs = jobId == null ? [] : w.jobs.filter((j) => j.id !== jobId);
  if (!w.jobs.length) { delete w.jobs; delete w.jobSince; }
  return before !== (w.jobs ? w.jobs.length : 0) ? { ok: true } : { ok: false, error: 'JOB_NOT_FOUND' };
}

/** Move a job one place up (delta -1) or down (+1) the wagon's queue. */
export function moveJob(state, uid, jobId, delta) {
  const w = wagonOf(state, uid);
  const i = w && Array.isArray(w.jobs) ? w.jobs.findIndex((j) => j.id === jobId) : -1;
  const to = i + (delta < 0 ? -1 : 1);
  if (i < 0 || to < 0 || to >= w.jobs.length) return { ok: false, error: 'JOB_NOT_FOUND' };
  [w.jobs[i], w.jobs[to]] = [w.jobs[to], w.jobs[i]];
  return { ok: true };
}

/**
 * What an order would involve, without placing it: { ok, value, instant, timed, hours, handsCost }.
 * `instant` units go through at once; `timed` units wait for the crew (`hours` with your own crew, `handsHours` with hands).
 */
export function quoteOrder(state, uid, { kind, good, qty }) {
  const w = wagonOf(state, uid);
  const g = goodsById.get(good);
  const n = Math.floor(Number(qty));
  if (!w || !w.location || !g || !(n >= 1) || (kind !== 'buy' && kind !== 'sell')) return { ok: false };
  const q = economy.quoteLot(state, w.location, good, n, kind, w.hat);
  const units = Math.max(0, Math.min(n, q.units));
  const instant = kind === 'buy' || q.total <= HANDLING.freeValue ? units : Math.min(HANDLING.freeUnits, units);
  const timed = units - instant;
  const rate = Math.min(loadRate(w), world.dockRate(state, w.location));
  const lbs = timed * (Number(g.weight) || 1);
  return {
    ok: true, value: q.total, units, instant, timed,
    hours: timed ? Math.max(1, Math.ceil(lbs / rate)) : 0,
    handsHours: timed ? Math.max(1, Math.ceil(lbs / Math.min(rate * HANDLING.handsMult, world.dockRate(state, w.location)))) : 0,
    handsCost: Math.max(HANDLING.handsMin, Math.round(q.total * HANDLING.handsRate)),
  };
}

/**
 * Place a buy or sell order: the instant part happens now, the rest becomes a timed job.
 * { ok, job (if anything is left), instant: {units, money}, timed, ups } or { ok:false, error }.
 * `hands: true` pays for hired hands on the timed part.
 */
export function placeOrder(state, uid, order, { hands = false } = {}) {
  const w = wagonOf(state, uid);
  const quote = order && (order.kind === 'buy' || order.kind === 'sell') ? quoteOrder(state, uid, order) : { ok: false };
  const wantHands = hands && quote.ok && quote.timed > 0;
  if (wantHands && (Number(w && w.cash) || 0) < quote.handsCost) return { ok: false, error: 'HANDS_NEED_CASH' };
  const added = addJob(state, uid, order);
  if (!added.ok) return added;
  const job = added.job;
  if (wantHands) w.cash -= quote.handsCost; // the hands are paid up front
  const instantUnits = quote.ok ? quote.instant : 0;
  let money = 0, earned = 0, units = 0;
  for (let i = 0; i < instantUnits && job.qty > 0; i++) {
    const r = step(state, w, w.location, job);
    if (!r.ok) { job.status = r.reason; break; }
    job.qty -= 1; job.done += 1; units += 1;
    if (job.kind === 'sell' || job.kind === 'buy') job.money += r.price;
    money += r.price;
    if (job.kind === 'sell') earned += r.price;
  }
  const ups = earned > 0 ? awards.forSale(state, earned) : [];
  if (job.qty <= 0) {
    w.jobs.splice(w.jobs.indexOf(job), 1);
    if (!w.jobs.length) { delete w.jobs; delete w.jobSince; }
    if (wantHands) w.cash += quote.handsCost; // nothing was left for them to do
    return { ok: true, instant: { units, money }, timed: 0, ups };
  }
  if (wantHands) job.hands = true;
  return { ok: true, job, instant: { units, money }, timed: job.qty, ups };
}

export const hasJobs = (state) => (state.wagons || []).some((w) => w && !w.trip && Array.isArray(w.jobs) && w.jobs.length > 0);
/** Is the crew actually at work (or waiting its turn)? A job that is stuck on a price or on money does not count: it is only waiting. */
export const working = (w) => Boolean(w && Array.isArray(w.jobs) && w.jobs.some((j) => j.status === 'working' || j.status === 'queued'));
export const busy = (w) => Boolean(w && Array.isArray(w.jobs) && w.jobs.length > 0);

// One unit of one job. Returns { ok, price? } or { ok:false, reason }.
function step(state, w, townId, job) {
  const gone = (r) => { if (r.ok) loading.removed(w, job.good); return r; };
  switch (job.kind) {
    case 'sell': return gone(economy.sellUnit(state, w, townId, job.good, job.limit > 0 ? job.limit : 0));
    case 'buy': { const r = economy.buyUnit(state, w, townId, job.good, job.limit > 0 ? job.limit : Infinity); if (r.ok) loading.bought(w, job.good); return r; }
    case 'store': return gone(agent.deposit(state, w, townId, job.good, job.limit));
    case 'recall': return agent.withdraw(state, w, townId, job.lot);
    default: return { ok: false, reason: 'invalid' };
  }
}

/**
 * One game hour of work in every town where a wagon has jobs. Returns notices:
 *   {type:'job_done', uid, kind, good, units, money}   a job finished
 *   {type:'xp', uid, ups}                              selling earned bargaining experience
 */
export function work(state) {
  const notices = [];
  const byTown = new Map();
  for (const w of state.wagons || []) {
    if (!w || w.trip || !w.location || !Array.isArray(w.jobs) || !w.jobs.length) continue;
    if (!byTown.has(w.location)) byTown.set(w.location, []);
    byTown.get(w.location).push(w);
  }
  for (const [townId, wagons] of [...byTown.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    let dock = world.dockRate(state, townId);
    wagons.sort((a, b) => (Number(a.jobSince) || 0) - (Number(b.jobSince) || 0) || (a.uid < b.uid ? -1 : 1));
    for (const w of wagons) {
      // pounds this wagon's crew can still move this hour (hired hands make it several times faster)
      let crew = loadRate(w) * (w.jobs.some((j) => j.hands) ? HANDLING.handsMult : 1);
      let earned = 0;
      for (const job of [...w.jobs]) {
        const budget = Math.min(crew, dock);
        if (budget <= 0) { job.status = 'queued'; continue; }
        const g = goodsById.get(job.good);
        const wt = Math.max(1, Number(g?.weight) || 1);
        let avail = (Number(job.carry) || 0) + budget;
        let blocked = null, moved = 0;
        while (job.qty > 0 && avail >= wt) {
          const r = step(state, w, townId, job);
          if (!r.ok) { blocked = r.reason; break; }
          avail -= wt; moved += wt;
          job.qty -= 1; job.done += 1;
          if (job.kind === 'sell' || job.kind === 'buy') job.money += r.price;
          if (job.kind === 'sell') earned += r.price;
        }
        // crew time is only spent while there is work to do, so a stuck job leaves the crew free for the next one
        const used = blocked || job.qty <= 0 ? Math.min(budget, moved) : budget;
        crew -= used; dock -= used;
        job.carry = blocked || job.qty <= 0 ? 0 : Math.min(avail, wt);
        job.status = blocked || 'working';
        // a sale that cannot meet its price: leave what is left with an agent, if the order said so
        if ((blocked === 'limit' || blocked === 'storage') && job.kind === 'sell' && job.consign && job.limit > 0 && job.qty > 0) {
          const store = { id: state.nextJobId++, kind: 'store', good: job.good, qty: job.qty, total: job.qty, done: 0, money: 0, carry: 0, status: 'queued', limit: job.limit };
          w.jobs.splice(w.jobs.indexOf(job) + 1, 0, store);
          job.total = job.done; job.qty = 0; // the sale part is over
        }
        if (job.qty <= 0) {
          if (job.done > 0 || job.kind !== 'sell') notices.push({ type: 'job_done', uid: w.uid, kind: job.kind, good: job.good, units: job.done, money: job.money, limit: job.limit });
          w.jobs.splice(w.jobs.indexOf(job), 1);
        }
      }
      if (!w.jobs.length) { delete w.jobs; delete w.jobSince; }
      if (earned > 0) {
        const ups = awards.forSale(state, earned);
        if (ups.length) notices.push({ type: 'xp', uid: w.uid, ups });
      }
    }
  }
  return notices;
}
