// jobs.js: pure. Timed buying and selling. A wagon in a town works through its job list one hour of game time
// at a time. Each hour the crew can move up to the wagon's load rate in pounds, but every wagon working in
// a town shares that town's dock capacity (world.dockRate), first come first served, so wagons queue at small
// towns. Every unit changes the shelf and the next unit's price. A job that cannot go on (the price passed its
// limit, no cash, nothing in stock, the wagon or the warehouse is full) waits and tries again each hour.
//
// job = { id, kind: 'buy'|'sell', good, qty (units left), total (units asked for), limit (a price in dollars: the most
//         you pay / the least you take; 0 = none), done, money ($ so far), carry (lb of work banked), status }
// status: 'working' | 'queued' (waiting for dock room) | 'limit' | 'cash' | 'stock' | 'wagon_full' | 'storage'
import * as economy from './economy.js';
import * as world from './world.js';
import * as awards from './awards.js';

let goodsById = new Map();
let wagonsById = new Map();

export function init(data) {
  goodsById = new Map((Array.isArray(data.goods) ? data.goods : []).map((g) => [g.id, g]));
  wagonsById = new Map((Array.isArray(data.wagons) ? data.wagons : []).map((w) => [w.id, w]));
}

const wagonOf = (state, uid) => (state.wagons || []).find((w) => w && w.uid === uid) || null;
const loadRate = (w) => Math.max(1, Number(wagonsById.get(w.type_id)?.load_rate) || 800);
const queuedUnits = (w, kind, good) => (w.jobs || []).filter((j) => j.kind === kind && j.good === good).reduce((n, j) => n + j.qty, 0);

/** Queue a job. Returns { ok, job } or { ok:false, error }. `limit` is optional (no limit if omitted). */
export function addJob(state, uid, { kind, good, qty, limit }) {
  const w = wagonOf(state, uid);
  if (!w) return { ok: false, error: 'WAGON_NOT_FOUND' };
  if (w.trip || !w.location) return { ok: false, error: 'WAGON_IN_TRANSIT' };
  if (!world.isActive(state, w.location) || !state.towns?.[w.location]) return { ok: false, error: 'TOWN_NOT_FOUND' };
  if (kind !== 'buy' && kind !== 'sell') return { ok: false, error: 'INVALID_KIND' };
  if (!goodsById.has(good)) return { ok: false, error: 'UNKNOWN_GOOD' };
  const n = Math.floor(Number(qty));
  if (!(n >= 1)) return { ok: false, error: 'INVALID_QTY' };
  if (kind === 'sell' && n > (Number(w.cargo?.[good]) || 0) - queuedUnits(w, 'sell', good)) return { ok: false, error: 'INSUFFICIENT_CARGO' };
  const lim = Number(limit);
  const job = {
    id: Number.isFinite(Number(state.nextJobId)) ? Math.floor(state.nextJobId) : 1,
    kind, good, qty: n, total: n, done: 0, money: 0, carry: 0, status: 'queued',
    limit: Number.isFinite(lim) && lim > 0 ? Math.round(lim) : 0, // 0 = no limit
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

export const hasJobs = (state) => (state.wagons || []).some((w) => w && !w.trip && Array.isArray(w.jobs) && w.jobs.length > 0);
export const busy = (w) => Boolean(w && Array.isArray(w.jobs) && w.jobs.length > 0);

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
      const job = w.jobs[0];
      const g = goodsById.get(job.good);
      const wt = Math.max(1, Number(g?.weight) || 1);
      const budget = Math.min(loadRate(w), dock);
      if (budget <= 0) { job.status = 'queued'; continue; }
      let avail = (Number(job.carry) || 0) + budget;
      let blocked = null, moved = 0, earned = 0;
      while (job.qty > 0 && avail >= wt) {
        const r = job.kind === 'sell'
          ? economy.sellUnit(state, w, townId, job.good, job.limit > 0 ? job.limit : 0)
          : economy.buyUnit(state, w, townId, job.good, job.limit > 0 ? job.limit : Infinity);
        if (!r.ok) { blocked = r.reason; break; }
        avail -= wt; moved += wt;
        job.qty -= 1; job.done += 1; job.money += r.price;
        if (job.kind === 'sell') earned += r.price;
      }
      // crew time is only spent while there is work to do
      dock -= blocked ? Math.min(budget, moved) : budget;
      job.carry = blocked ? 0 : Math.min(avail, wt);
      job.status = blocked || 'working';
      if (earned > 0) {
        const ups = awards.forSale(state, earned);
        if (ups.length) notices.push({ type: 'xp', uid: w.uid, ups });
      }
      if (job.qty <= 0) {
        notices.push({ type: 'job_done', uid: w.uid, kind: job.kind, good: job.good, units: job.done, money: job.money });
        w.jobs.shift();
        if (!w.jobs.length) { delete w.jobs; delete w.jobSince; }
        else w.jobs[0].status = 'queued';
      }
    }
  }
  return notices;
}
