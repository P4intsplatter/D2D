// upkeep.js: pure. What a wagon costs to run: the driver's wages and feed for the animals, plus a wage for each
// guard. Paid every midnight out of the wagon's own purse, on the road or not. Whatever it cannot pay becomes a
// debt on the wagon (w.owed) that is settled first out of the next money it earns (see purse.earn).
import { cashOf } from './purse.js';

export const GUARD_WAGE = 0.75; // dollars per guard per day

let WAGONS = new Map();
export function init(data) {
  WAGONS = new Map((Array.isArray(data.wagons) ? data.wagons : []).map((w) => [w.id, w]));
}

/** { wages, feed, total } dollars per game day for a wagon. */
export function dailyCost(w) {
  const def = WAGONS.get(w && w.type_id) || {};
  const wages = (Number(def.wages) || 0) + GUARD_WAGE * Math.max(0, Number(w && w.guards) || 0);
  const feed = Number(def.feed) || 0;
  return { wages, feed, total: wages + feed };
}

/** Charge one day to every wagon. Fractions of a dollar are carried on the wagon so nothing is lost to rounding. */
export function chargeDay(state) {
  for (const w of state.wagons || []) {
    if (!w) continue;
    const due = dailyCost(w).total + (Number(w.upkeepCarry) || 0);
    const whole = Math.floor(due);
    w.upkeepCarry = Math.round((due - whole) * 100) / 100;
    if (!(w.upkeepCarry > 0)) delete w.upkeepCarry;
    if (whole <= 0) continue;
    const paid = Math.min(whole, cashOf(w));
    w.cash = cashOf(w) - paid;
    if (whole > paid) w.owed = Math.round(Number(w.owed) || 0) + (whole - paid);
  }
}
