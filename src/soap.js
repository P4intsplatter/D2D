// soap.js: the player's purse at Soapy Smith's soap stand (minigames/soap/). Pure engine module.
// The stake is real money, taken off a wagon in whole dollars. The game is played in cents, which the rest of the game
// does not know: they live here, in state.soap { cents, out, uid }, only while the player is at the stand. Whole dollars
// go back to the wagon they came from; change under a dollar stays in the purse for the next visit.
import { cashOf, earn, spend } from './purse.js';

export const STAKES = [10, 50];                    // what may be taken out at a time (TABLES in minigames/soap/index.html)
const DEAREST_BAR = 100, BEST_PRIZE = 1000;        // cents: the most one bar can cost, and hold

const wagonOf = (state, uid) => ((state && state.wagons) || []).find((w) => w && w.uid === uid) || null;
const whole = (n) => (Number.isFinite(Number(n)) ? Math.max(0, Math.floor(Number(n))) : 0);

/** Cents in the purse. */
export const purseOf = (state) => whole(state && state.soap && state.soap.cents);

/** For state.js: { soap } if there is anything to keep, else {}. */
export function sanitize(raw) {
  const cents = whole(raw && raw.cents), out = whole(raw && raw.out);
  if (!cents && !out) return {};
  return { soap: { cents, out, uid: raw && typeof raw.uid === 'string' ? raw.uid : null } };
}

/** Take a stake of `dollars` off this wagon and into the purse. */
export function take(state, uid, dollars) {
  const w = wagonOf(state, uid);
  if (!w) return { ok: false, error: 'WAGON_NOT_FOUND' };
  if (!STAKES.includes(dollars)) return { ok: false, error: 'BAD_AMOUNT' };
  if (cashOf(w) < dollars) return { ok: false, error: 'INSUFFICIENT_CASH' };
  if (state.soap && state.soap.uid && state.soap.uid !== uid) home(state, uid); // never carries money from one wagon to another
  spend(w, dollars);
  state.soap = { cents: purseOf(state) + dollars * 100, out: whole(state.soap && state.soap.out) + dollars, uid };
  return { ok: true };
}

/** A bar bought, and what was in it: `cents` is the prize less the price. */
export function change(state, cents) {
  if (!state.soap || !state.soap.uid) return { ok: false, error: 'BAD_AMOUNT' };
  if (!Number.isInteger(cents) || cents < -DEAREST_BAR || cents > BEST_PRIZE || purseOf(state) + cents < 0) return { ok: false, error: 'BAD_AMOUNT' };
  state.soap.cents = purseOf(state) + cents;
  return { ok: true };
}

/**
 * Walk away: whole dollars go back to the wagon they came from (or, if it is gone, to `otherUid` or the first wagon).
 * out: the dollars taken out on this visit. back: the dollars returned. Safe to call at any time.
 */
export function home(state, otherUid = null) {
  const s = state.soap;
  if (!s) return { ok: true, back: 0, out: 0 };
  const back = Math.floor(purseOf(state) / 100), out = whole(s.out);
  const w = wagonOf(state, s.uid) || wagonOf(state, otherUid) || ((state.wagons || [])[0] || null);
  if (back && !w) return { ok: false, back: 0, out, error: 'WAGON_NOT_FOUND' };
  if (back) earn(w, back);
  const cents = purseOf(state) - back * 100;
  if (cents) state.soap = { cents, out: 0, uid: null }; else delete state.soap;
  return { ok: true, back, out };
}
