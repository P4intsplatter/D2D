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
//         consign (sell only), lot (recall only) }
//   limit: dollars. buy: the most you pay. sell/store: the least you take. 0 = none (store always has one).
// status: 'working' | 'queued' (no crew time or dock room left this hour) | 'limit' | 'cash' | 'stock' | 'wagon_full'
//         | 'storage' (the town warehouse is full) | 'agent_full' (your agent's share of it is full) | 'gone'
import * as economy from './economy.js';
import * as world from './world.js';
import * as awards from './awards.js';
import * as agent from './agent.js';

let goodsById = new Map();
let wagonsById = new Map();

export function init(data) {
  agent.init(data);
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

export const hasJobs = (state) => (state.wagons || []).some((w) => w && !w.trip && Array.isArray(w.jobs) && w.jobs.length > 0);
export const busy = (w) => Boolean(w && Array.isArray(w.jobs) && w.jobs.length > 0);

// One unit of one job. Returns { ok, price? } or { ok:false, reason }.
function step(state, w, townId, job) {
  switch (job.kind) {
    case 'sell': return economy.sellUnit(state, w, townId, job.good, job.limit > 0 ? job.limit : 0);
    case 'buy': return economy.buyUnit(state, w, townId, job.good, job.limit > 0 ? job.limit : Infinity);
    case 'store': return agent.deposit(state, w, townId, job.good, job.limit);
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
      let crew = loadRate(w); // pounds this wagon's crew can still move this hour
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
