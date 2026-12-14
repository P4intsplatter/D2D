// agent.js: pure. Goods you leave with a local agent. When a sale will not go through at your price, the goods
// can be offloaded into a town warehouse instead of riding around on the wagon. The agent sells them, at your
// price or better, whenever the town will pay it, and keeps the proceeds there for any wagon of yours to collect.
//   state.holdings = { [townId]: { lots: [{id, good, qty, limit, cost, spoil}], cash } }
// The agent takes a commission on each sale (AGENT.commission). There are no storage fees yet.
import * as economy from './economy.js';
import * as world from './world.js';
import { earn } from './purse.js';

export const AGENT = {
  commission: 0.02,   // share of each sale the agent keeps
  spaceShare: 0.20,   // your goods may fill this share of a town's warehouse room (cubic feet)
  paceShare: 0.25,    // the agent handles this share of the town's dock rate (lb per hour) when selling
};

let goodsById = new Map();
export function init(data) {
  goodsById = new Map((Array.isArray(data.goods) ? data.goods : []).map((g) => [g.id, g]));
}

const spot = (state, townId, create = false) => {
  if (!state.holdings || typeof state.holdings !== 'object') state.holdings = {};
  if (!state.holdings[townId] && create) state.holdings[townId] = { lots: [], cash: 0 };
  return state.holdings[townId] || null;
};

export const hasLots = (state) => Object.values(state.holdings || {}).some((h) => h && h.lots && h.lots.length > 0);
export const holdingsIn = (state, townId) => spot(state, townId);

/** Warehouse room your goods may use in a town: { used, capacity } in cubic feet. */
export function space(state, townId) {
  const h = spot(state, townId);
  let used = 0;
  for (const l of (h && h.lots) || []) used += l.qty * (Number(goodsById.get(l.good)?.volume) || 0);
  return { used, capacity: AGENT.spaceShare * economy.storage(state, townId).capacity };
}

/** Move one unit from a wagon into the agent's keeping at your price. { ok } or { ok:false, reason:'agent_full' }. */
export function deposit(state, wagon, townId, goodId, limit) {
  if (!(Number(wagon?.cargo?.[goodId]) >= 1) || !state.towns?.[townId]) return { ok: false, reason: 'cargo' };
  const vol = Number(goodsById.get(goodId)?.volume) || 0;
  const room = space(state, townId);
  if (room.used + vol > room.capacity) return { ok: false, reason: 'agent_full' };
  const h = spot(state, townId, true);
  let lot = h.lots.find((l) => l.good === goodId && l.limit === limit);
  const paid = Number(wagon.cost && wagon.cost[goodId]) || 0;
  if (!lot) {
    state.nextLotId = Number.isFinite(Number(state.nextLotId)) ? Math.floor(state.nextLotId) : 1;
    lot = { id: state.nextLotId++, good: goodId, qty: 0, limit, cost: paid, spoil: 0 };
    h.lots.push(lot);
  } else if (paid > 0) {
    lot.cost = Math.round(((lot.cost * lot.qty + paid) / (lot.qty + 1)) * 100) / 100;
  }
  lot.qty += 1;
  if (wagon.cargo[goodId] <= 1) { delete wagon.cargo[goodId]; if (wagon.cost) delete wagon.cost[goodId]; }
  else wagon.cargo[goodId] -= 1;
  return { ok: true };
}

/** Take one unit of a lot back onto a wagon (the wagon's own space limits apply). */
export function withdraw(state, wagon, townId, lotId) {
  const h = spot(state, townId);
  const lot = h && h.lots.find((l) => l.id === lotId);
  if (!lot || lot.qty < 1) return { ok: false, reason: 'gone' };
  const g = goodsById.get(lot.good);
  const lim = economy.wagonLimits(wagon), load = economy.cargoLoad(wagon);
  if (load.weight + (Number(g?.weight) || 1) > lim.weight + 1e-9 || load.volume + (Number(g?.volume) || 0) > lim.volume + 1e-9) return { ok: false, reason: 'wagon_full' };
  if (!wagon.cargo || typeof wagon.cargo !== 'object') wagon.cargo = {};
  const held = Number(wagon.cargo[lot.good]) || 0;
  const had = Number(wagon.cost && wagon.cost[lot.good]) || 0;
  if (lot.cost > 0) {
    if (!wagon.cost || typeof wagon.cost !== 'object') wagon.cost = {};
    wagon.cost[lot.good] = held > 0 && had > 0 ? Math.round(((held * had + lot.cost) / (held + 1)) * 100) / 100 : lot.cost;
  }
  wagon.cargo[lot.good] = held + 1;
  lot.qty -= 1;
  if (lot.qty <= 0) h.lots.splice(h.lots.indexOf(lot), 1);
  return { ok: true };
}

/** Change what a lot will not sell below. */
export function setLimit(state, townId, lotId, limit) {
  const h = spot(state, townId);
  const lot = h && h.lots.find((l) => l.id === lotId);
  const n = Math.round(Number(limit));
  if (!lot || !(n >= 1)) return { ok: false, error: 'LOT_NOT_FOUND' };
  lot.limit = n;
  return { ok: true };
}

/** Pay out what the agent has taken in at a town to a wagon parked there. Returns the amount. */
export function collect(state, townId, wagon) {
  const h = spot(state, townId);
  if (!h || !wagon || wagon.trip || wagon.location !== townId) return 0;
  const amount = Math.floor(h.cash);
  if (amount < 1) return 0;
  h.cash -= amount; // cents stay behind for next time
  earn(wagon, amount);
  if (!h.lots.length && h.cash < 0.5) delete state.holdings[townId];
  return amount;
}

/**
 * One game hour: in every town the agent sells what it can. It works at a quarter of the town's dock pace and
 * never sells below your price. Returns notices for lots that sold out: {type:'agent_done', town, good, units, money}.
 */
export function work(state) {
  const notices = [];
  for (const townId of Object.keys(state.holdings || {}).sort()) {
    const h = state.holdings[townId];
    if (!h || !h.lots.length || !world.isActive(state, townId) || !state.towns?.[townId]) continue;
    let budget = AGENT.paceShare * world.dockRate(state, townId) + (Number(h.carry) || 0);
    let partial = false; // some lot is part-way through a unit too heavy for one hour's pace
    for (const lot of [...h.lots]) {
      const wt = Math.max(1, Number(goodsById.get(lot.good)?.weight) || 1);
      let blocked = false;
      while (lot.qty > 0 && budget >= wt) {
        const r = economy.acceptUnit(state, townId, lot.good, lot.limit);
        if (!r.ok) { blocked = true; break; }
        const net = r.price * (1 - AGENT.commission);
        h.cash += net;
        lot.qty -= 1; lot.sold = (lot.sold || 0) + 1; lot.taken = (lot.taken || 0) + net;
        budget -= wt;
      }
      if (!blocked && lot.qty > 0 && budget < wt) partial = true;
      if (lot.qty <= 0) {
        notices.push({ type: 'agent_done', town: townId, good: lot.good, units: lot.sold || 0, money: Math.round(lot.taken || 0) });
        h.lots.splice(h.lots.indexOf(lot), 1);
      }
      if (budget < 1) break;
    }
    if (partial && budget > 0) h.carry = Math.min(budget, 400); // idle pace is not saved up: only part-done work carries over
    else delete h.carry;
  }
  return notices;
}

/** Goods in the warehouse spoil like goods on a wagon (once a game day). */
export function spoilDay(state, spoilMult = 1) {
  for (const [townId, h] of Object.entries(state.holdings || {})) {
    for (const lot of [...(h?.lots || [])]) {
      const rate = Math.max(0, Number(goodsById.get(lot.good)?.perish) || 0);
      if (!(rate > 0)) continue;
      const owed = lot.qty * Math.min(0.95, rate * spoilMult) + (Number(lot.spoil) || 0);
      const lost = Math.min(lot.qty, Math.floor(owed));
      lot.qty -= lost; lot.spoil = owed - lost;
      if (lot.qty <= 0) h.lots.splice(h.lots.indexOf(lot), 1);
    }
    if (h && !h.lots.length && h.cash < 0.5) delete state.holdings[townId];
  }
}

/** Sanitize holdings loaded from a save. */
export function sanitize(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [townId, h] of Object.entries(raw)) {
    if (!h || typeof h !== 'object') continue;
    const lots = (Array.isArray(h.lots) ? h.lots : [])
      .filter((l) => l && typeof l.good === 'string' && Number(l.qty) >= 1 && Number(l.limit) >= 1)
      .map((l) => ({ id: Math.floor(Number(l.id)) || 0, good: l.good, qty: Math.floor(Number(l.qty)), limit: Math.round(Number(l.limit)),
        cost: Math.max(0, Number(l.cost) || 0), spoil: Math.max(0, Number(l.spoil) || 0),
        ...(Number(l.sold) > 0 ? { sold: Math.floor(Number(l.sold)), taken: Math.max(0, Number(l.taken) || 0) } : {}) }));
    const cash = Math.max(0, Number(h.cash) || 0);
    if (lots.length || cash >= 0.5) out[townId] = { lots, cash, ...(Number(h.carry) > 0 ? { carry: Number(h.carry) } : {}) };
  }
  return out;
}
