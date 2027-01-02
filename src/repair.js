// repair.js: pure engine module (no DOM, Date.now(), Math.random()).
// Wagons below MIN_TRAVEL_FRAC of their durability cannot leave town. Two ways back to full:
//   1. Free slow heal: while parked in a town, HEAL_FRAC_PER_GAME_DAY of max HP per game-day.
//   2. Pay for repairs: instant. A full rebuild costs REPAIR_COST_FRAC of the cargo's base value
//      (at least REPAIR_MIN_COST), scaled by how much HP is missing, so hauling valuable goods makes
//      the shortcut expensive and small dents are cheap.

import { boon } from "./progression.js";

export const MIN_TRAVEL_FRAC = 0.25;
export const HEAL_FRAC_PER_GAME_DAY = 0.25;
export const REPAIR_COST_FRAC = 0.10;
export const REPAIR_MIN_COST = 20;

const DEFAULT_MAX_HP = 100;
let WAGONS = [];
let GOODS = [];

export function init(data) {
  WAGONS = Array.isArray(data.wagons) ? data.wagons : Object.values(data.wagons || {});
  GOODS = Array.isArray(data.goods) ? data.goods : Object.values(data.goods || {});
}

export function maxHp(wagon) {
  const def = WAGONS.find((d) => d.id === wagon.type_id);
  const d = Number(def && def.durability);
  return d > 0 ? d : DEFAULT_MAX_HP;
}

const hpOf = (w) => (Number.isFinite(Number(w.hp)) ? Number(w.hp) : DEFAULT_MAX_HP);

export function canTravel(wagon) {
  return hpOf(wagon) >= MIN_TRAVEL_FRAC * maxHp(wagon);
}

const inTown = (w) => Boolean(w.location) && !w.trip;

/** Base-price value of everything the wagon is carrying. */
export function cargoValue(wagon) {
  let total = 0;
  for (const [id, qty] of Object.entries(wagon.cargo || {})) {
    const g = GOODS.find((x) => x.id === id);
    total += (Number(qty) || 0) * (g ? Number(g.base_price) || 0 : 0);
  }
  return total;
}

/** Dollars to repair now: full-rebuild price times the fraction of HP missing (min $1), less for a Pioneer; 0 at full HP. */
export function repairCost(wagon, state) {
  const max = maxHp(wagon);
  const missing = Math.max(0, Math.min(1, (max - hpOf(wagon)) / max));
  if (missing <= 0) return 0;
  const full = Math.max(REPAIR_MIN_COST, cargoValue(wagon) * REPAIR_COST_FRAC);
  return Math.max(1, Math.round(full * missing * (1 - boon(state, "trailcraft", "repairs"))));
}

/** Everything the UI needs about one wagon's condition. */
export function quote(state, uid) {
  const w = (state.wagons || []).find((x) => x.uid === uid);
  if (!w) return null;
  const max = maxHp(w);
  const hp = Math.min(max, hpOf(w));
  return {
    hp, max,
    full: hp >= max,
    inTown: inTown(w),
    canTravel: canTravel(w),
    cost: repairCost(w, state),
    healsPerDay: max * HEAL_FRAC_PER_GAME_DAY,
  };
}

/** Free slow heal for wagons parked in a town: call once per game day (or pass a fraction of a day). */
export function heal(state, days = 1) {
  if (!(days > 0)) return;
  for (const w of state.wagons || []) {
    if (!inTown(w)) continue;
    const max = maxHp(w);
    if (hpOf(w) >= max) continue;
    w.hp = Math.min(max, hpOf(w) + max * HEAL_FRAC_PER_GAME_DAY * days);
  }
}

/** Pay for an instant full repair. Returns {ok, cost} or {ok:false, error}. */
export function repair(state, uid) {
  const w = (state.wagons || []).find((x) => x.uid === uid);
  if (!w) return { ok: false, error: 'WAGON_NOT_FOUND' };
  if (!inTown(w)) return { ok: false, error: 'NOT_IN_TOWN' };
  if (hpOf(w) >= maxHp(w)) return { ok: false, error: 'ALREADY_FULL' };
  const cost = repairCost(w, state);
  if ((Number(w.cash) || 0) < cost) return { ok: false, error: 'INSUFFICIENT_CASH' };
  w.cash = Math.round(Number(w.cash) || 0) - cost;
  w.hp = maxHp(w);
  return { ok: true, cost };
}
