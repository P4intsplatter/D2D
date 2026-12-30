// contracts.js: pure engine module (no DOM, Date.now(), Math.random()).
// Freight contracts, posted on each town's bulletin board. A notice is work that starts in that town: it hangs for one to
// three weeks, and only a wagon parked there can take it. state.contracts = { active, available (every town's notices,
// by fromId, each up until until_h), board_h (the last day the boards were looked after) }.
// News makes work too: a shortage in the paper (happenings.js) puts well-paid notices up where the goods are made (postWanted).
import { daysToHours } from './clock.js';
import * as travel from './travel.js';
import * as world from './world.js';
import * as haul from './haul.js';
import { produces } from './economy.js';

export const TUNING = {
  perTown: 3,        // notices on one board at most
  perDay: 0.12,      // chance per town per day of a new one, while there is room
  startFill: 0.5,    // chance that each place on a board is taken when the boards are first filled
  minDays: 7, maxDays: 21, // how long a notice hangs (owner, 23 Dec 2026)
  wantedTowns: 3,    // a shortage in the paper puts a notice up in this many of the nearest towns that make the goods...
  wantedMiles: 700,  // ...no farther off than this by road...
  wantedDays: 14,    // ...for this long, or until the shortage ends
  wantedPay: 1.4, wantedPerMile: 0.4, // what they pay: times the goods' usual worth, and dollars for every mile
  wantedWorth: 450,  // the goods are worth about this much at most, and small goods fit on a Buckboard
  spareDays: 2,      // days to deliver, on top of the ride at milesPerDay: it is urgent
  milesPerDay: 50,   // work is only posted if this pace meets the deadline: about what a loaded freight wagon does
};
const MAX_ACTIVE = 5;
const LOG_CAP = 50;

let TOWNS = [];
let GOODS = [];
let TEMPLATES = [];
let THANKS = new Map(); // kind of work -> what whoever ordered it says when it is delivered

const list = (x, key) => {
  if (Array.isArray(x)) return x;
  if (x && Array.isArray(x[key])) return x[key];
  return x ? Object.values(x) : [];
};

export function init(data) {
  world.init(data);
  TOWNS = list(data.towns, 'towns');
  GOODS = list(data.goods, 'goods');
  TEMPLATES = list(data.contracts, 'contracts');
  THANKS = new Map([...TEMPLATES, ...list(data.happenings, 'types').map((t) => ({ id: t.id, thanks: t.wanted && t.wanted.thanks }))].map((t) => [t.id, t.thanks]));
}

const townById = (id) => TOWNS.find((t) => t.id === id) || null;
const goodById = (id) => GOODS.find((g) => g.id === id) || null;
const townName = (id) => (townById(id) ? townById(id).name : id);

function ensure(state) {
  if (!state.contracts) state.contracts = { active: [], available: [] };
  if (!state.contracts.active) state.contracts.active = [];
  if (!Array.isArray(state.contracts.available)) state.contracts.available = [];
  return state.contracts;
}

function pushLog(state, msg) {
  if (!state.log) state.log = [];
  state.log.push(msg);
  if (state.log.length > LOG_CAP) state.log.splice(0, state.log.length - LOG_CAP);
}

// Cargo may be {goodId: qty} or [{good_id|id|goodId, qty}].
function cargoQty(cargo, goodId) {
  if (!cargo) return 0;
  if (Array.isArray(cargo)) {
    return cargo
      .filter((c) => (c.good_id || c.goodId || c.id) === goodId)
      .reduce((s, c) => s + (c.qty || 0), 0);
  }
  return cargo[goodId] || 0;
}

function takeCargo(cargo, goodId, qty) {
  if (Array.isArray(cargo)) {
    let left = qty;
    for (const c of cargo) {
      if (left <= 0) break;
      if ((c.good_id || c.goodId || c.id) !== goodId) continue;
      const t = Math.min(c.qty || 0, left);
      c.qty -= t;
      left -= t;
    }
    for (let i = cargo.length - 1; i >= 0; i--) if (cargo[i].qty <= 0) cargo.splice(i, 1);
  } else {
    cargo[goodId] = (cargo[goodId] || 0) - qty;
    if (cargo[goodId] <= 0) delete cargo[goodId];
  }
}

function townsWithTag(tag, state) {
  const open = TOWNS.filter((t) => world.isActive(state, t.id)); // towns not founded yet cannot send or take freight
  if (!tag || tag === 'any') return open;
  return open.filter((t) => (t.tags || []).includes(tag));
}

function expiredAt(c, now) {
  return c.deadlineH != null && now > c.deadlineH;
}

// Put one new notice on a town's board, if some of the work the town gives out can be done in time.
function post(state, cs, town, now, days, rng) {
  const taken = new Set([...cs.available, ...cs.active].filter((c) => c.fromId === town.id).map((c) => c.tplId));
  const pool = TEMPLATES.filter((t) => !taken.has(t.id) && (!t.from_tag || t.from_tag === 'any' || (town.tags || []).includes(t.from_tag))
    && (!t.from_makes || produces(town.id, t.good_id))); // from_makes: only a town that makes the good gives out this work
  // a board with nothing for a beginner tries that first (level 1 work: small goods a Buckboard can take)
  const easy = cs.available.some((c) => c.fromId === town.id && c.minLevel <= 1 && !c.ev) ? [] : pool.filter((t) => (t.min_level || 1) <= 1);
  const later = easy.length ? pool.filter((t) => !easy.includes(t)) : pool;
  while (easy.length || later.length) {
    const from = easy.length ? easy : later, tpl = from.splice(Math.floor(rng() * from.length), 1)[0];
    const due = tpl.deadline_days != null ? tpl.deadline_days : tpl.deadline_game_days != null ? tpl.deadline_game_days : null;
    const reach = due == null ? Infinity : due * TUNING.milesPerDay;
    // finding a road is slow, so towns too far even in a straight line go first, and only the town drawn is looked at.
    // No work is posted over a pass that will be shut.
    const far = townsWithTag(tpl.to_tag, state).filter((t) => t.id !== town.id && travel.distanceMiles(town.id, t.id) <= reach);
    let toTown = null;
    while (!toTown && far.length) {
      const t = far.splice(Math.floor(rng() * far.length), 1)[0], mi = travel.directMiles(town.id, t.id, now);
      if (mi != null && mi <= reach) toTown = t;
    }
    if (!toTown) continue; // nobody near enough wants it: try other work
    const goodId = tpl.good_id || tpl.good, good = goodById(goodId), qty = tpl.qty;
    const base = good && good.base_price != null ? good.base_price : tpl.base_price || 0;
    let id = `${tpl.id}_${Math.floor(rng() * 1e6)}`;
    while ([...cs.available, ...cs.active].some((c) => c.id === id)) id += 'x';
    cs.available.push({
      id, tplId: tpl.id, title: tpl.title || tpl.name || tpl.id, goodId, qty,
      fromId: town.id, toId: toTown.id,
      reward: Math.max(1, Math.round(base * qty * (tpl.reward_mult || 1))),
      deadlineDays: due,
      minLevel: tpl.min_level != null ? tpl.min_level : tpl.unlock_level != null ? tpl.unlock_level : 1,
      until_h: now + daysToHours(days),
    });
    return true;
  }
  return false;
}

/** Have the boards been filled yet? Not in a new game, nor in a save from before the boards (2.0-alpha.20). */
export const posted = (state) => Number.isFinite(ensure(state).board_h);

/**
 * One day on the bulletin boards: notices that have hung long enough come down, and each town may put up a new one.
 * The first time, every board is filled as if it had always been there.
 */
export function refresh(state, now, rng) {
  const cs = ensure(state), first = !posted(state);

  // Drop expired active contracts.
  cs.active = cs.active.filter((c) => {
    if (expiredAt(c, now)) {
      pushLog(state, `Contract expired: ${c.title}`);
      return false;
    }
    return true;
  });

  for (const c of cs.available) if (!Number.isFinite(c.until_h)) c.until_h = now + daysToHours(TUNING.maxDays); // from an older save
  cs.available = cs.available.filter((c) => c.until_h > now);

  const life = () => TUNING.minDays + Math.floor(rng() * (TUNING.maxDays - TUNING.minDays + 1));
  for (const town of TOWNS) {
    if (!world.isActive(state, town.id)) continue;
    for (let i = cs.available.filter((c) => c.fromId === town.id && !c.ev).length; /* work from the news hangs on top */ i < TUNING.perTown; i++) {
      if (first) { if (rng() < TUNING.startFill) post(state, cs, town, now, 1 + Math.floor(rng() * life()), rng); }
      else { if (rng() < TUNING.perDay) post(state, cs, town, now, life(), rng); break; } // at most one new notice a day
    }
  }
  cs.board_h = now;
  return cs;
}

// The name of the wagon a notice asks for, if none of yours parked in its town can buy and carry the whole lot (haul.js), else null.
function needsWagon(state, c) {
  const here = (state.wagons || []).filter((w) => !w.trip && w.location === c.fromId);
  if (!here.length || here.some((w) => haul.canTake(w.type_id, c.goodId, c.qty) || cargoQty(w.cargo, c.goodId) >= c.qty)) return null;
  const t = haul.wagonFor(c.goodId, c.qty);
  return t ? t.name : null;
}

// How many of a good one notice asks for: a load for the smallest wagon that may buy it, and never more than the shelf can spare.
function wantedQty(good, shelf) {
  const [lb, cuft] = good.haul > 1 ? [1200, 110] : [650, 60];
  return Math.min(Math.max(1, Math.floor(Math.min(lb / good.weight, good.volume > 0 ? cuft / good.volume : Infinity, TUNING.wantedWorth / good.base_price))), Math.floor(shelf * 0.8));
}

/**
 * An event has begun that leaves a town short of goods: put notices up in the nearest towns that make them.
 * `ev` = { id, type, town, until_h } and `type` its entry in data/happenings.json. Returns the ids of the towns with a notice.
 */
export function postWanted(state, ev, type, goods, now, rng) {
  const cs = ensure(state), out = [];
  if (!type || !type.wanted || cs.available.some((c) => c.ev === ev.id)) return out;
  const near = TOWNS.filter((t) => t.id !== ev.town && world.isActive(state, t.id) && goods.some((g) => produces(t.id, g)))
    .map((t) => ({ t, mi: travel.distanceMiles(t.id, ev.town) })).filter((x) => x.mi <= TUNING.wantedMiles).sort((a, b) => a.mi - b.mi || (a.t.id < b.t.id ? -1 : 1));
  for (const { t } of near) {
    if (out.length >= TUNING.wantedTowns) break;
    const mi = travel.directMiles(t.id, ev.town, now);
    if (mi == null || mi > TUNING.wantedMiles) continue;
    const pool = goods.filter((g) => produces(t.id, g)).map((g) => ({ g: goodById(g), qty: wantedQty(goodById(g), Number(state.towns?.[t.id]?.stock?.[g]) || 0) })).filter((x) => x.qty >= 1);
    if (!pool.length) continue;
    const { g, qty } = pool[Math.floor(rng() * pool.length)];
    cs.available.push({
      id: `${ev.id}:${t.id}`, tplId: ev.type, title: type.wanted.title.replace('{town}', townName(ev.town)), goodId: g.id, qty, fromId: t.id, toId: ev.town,
      reward: Math.round(g.base_price * qty * TUNING.wantedPay + mi * TUNING.wantedPerMile),
      deadlineDays: Math.ceil(mi / TUNING.milesPerDay) + TUNING.spareDays, minLevel: 1,
      until_h: Math.min(now + daysToHours(TUNING.wantedDays), ev.until_h), ev: ev.id, by: type.wanted.by,
    });
    out.push(t.id);
  }
  return out;
}

export function accept(state, id, now) {
  const cs = ensure(state);
  const i = cs.available.findIndex((c) => c.id === id);
  if (i < 0) return { ok: false, error: 'Contract not available.' };
  const c = cs.available[i];
  if (c.until_h <= now) return { ok: false, error: 'That notice has been taken down.' };
  if (!(state.wagons || []).some((w) => !w.trip && w.location === c.fromId)) return { ok: false, error: `You need a wagon in ${townName(c.fromId)} to take this.` };
  const needs = needsWagon(state, c);
  if (needs) return { ok: false, error: `You need a ${needs} for this.` };
  if ((state.level || 1) < c.minLevel) return { ok: false, error: `Requires level ${c.minLevel}.` };
  if (cs.active.length >= MAX_ACTIVE) return { ok: false, error: `You already have ${MAX_ACTIVE} contracts to deliver.` };
  cs.available.splice(i, 1);
  cs.active.push({
    ...c,
    acceptedH: now,
    deadlineH: c.deadlineDays != null ? now + daysToHours(c.deadlineDays) : null,
  });
  return { ok: true };
}

/** Give up a contract you have taken. It costs nothing (yet), and it is gone: the notice does not go back on the board. { ok, title } or { ok:false, error }. */
export function giveUp(state, id) {
  const cs = ensure(state), i = cs.active.findIndex((c) => c.id === id);
  if (i < 0) return { ok: false, error: 'Contract not active.' };
  const [c] = cs.active.splice(i, 1);
  return { ok: true, title: c.title };
}

/** Hand over the goods. { ok, reward, thanks } or { ok:false, error }. */
export function deliver(state, uid, id, now) {
  const cs = ensure(state);
  const i = cs.active.findIndex((c) => c.id === id);
  if (i < 0) return { ok: false, error: 'Contract not active.' };
  const c = cs.active[i];
  if (expiredAt(c, now)) {
    cs.active.splice(i, 1);
    pushLog(state, `Contract expired: ${c.title}`);
    return { ok: false, error: 'Contract expired.' };
  }
  const w = (state.wagons || []).find((x) => x.uid === uid);
  if (!w) return { ok: false, error: 'No such wagon.' };
  if (w.trip || w.location !== c.toId) return { ok: false, error: `Wagon must be in ${townName(c.toId)}.` };
  if (cargoQty(w.cargo, c.goodId) < c.qty) return { ok: false, error: 'Not enough cargo.' };

  takeCargo(w.cargo, c.goodId, c.qty);
  w.cash = Math.max(0, Math.round(Number(w.cash) || 0)) + c.reward;
  cs.active.splice(i, 1);
  pushLog(state, `Delivered ${c.title}: +$${c.reward}`);
  return { ok: true, reward: c.reward, thanks: (THANKS.get(c.tplId) || 'The people of {town} thank you.').replace('{town}', townName(c.toId)) };
}

function toView(state, c, now, active) {
  const locked = (state.level || 1) < c.minLevel;
  let canDeliver = false;
  if (active && !expiredAt(c, now)) {
    canDeliver = (state.wagons || []).some(
      (w) => !w.trip && w.location === c.toId && cargoQty(w.cargo, c.goodId) >= c.qty
    );
  }
  return {
    id: c.id,
    title: c.title,
    goodId: c.goodId,
    qty: c.qty,
    fromName: townName(c.fromId),
    toName: townName(c.toId),
    toId: c.toId,
    have: Math.max(0, ...(state.wagons || []).map((w) => cargoQty(w.cargo, c.goodId))), // the most of the goods on any one wagon: it takes one with all of them
    reward: c.reward,
    deadlineH: active ? c.deadlineH : null,
    deadlineDays: c.deadlineDays,
    untilH: active ? null : c.until_h,
    minLevel: c.minLevel,
    by: c.by || null, // 'agent' or 'merchant': work from the news
    locked,
    needs: active ? null : needsWagon(state, c),
    canDeliver,
  };
}

/** The contracts taken, and the notices on one town's board (or on every board, without a town). */
export function view(state, now, townId = null) {
  const cs = ensure(state);
  return {
    available: cs.available.filter((c) => !townId || c.fromId === townId).map((c) => toView(state, c, now, false)),
    active: cs.active.map((c) => toView(state, c, now, true)),
  };
}
