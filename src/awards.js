// awards.js: pure XP rules: what each deed is worth. 35% of it counts toward the player's level (progression.addXp).
// All tuning numbers live in RATES so playtesting only touches this block.
import { addXp, POINTS_PER_LEVEL } from './progression.js';

export const RATES = {
  milesPerXp: 8 / 3,         // 200 mile trip = 75
  payoutPerXp: 10,           // $1,000 sale = 100
  rewardPerXp: 8,            // $320 contract = 40
  fightWinXp: 15,            // plus strengthBonusXp per outlaw strength
  strengthBonusXp: 5,
  landmarkXp: 15,            // the first time you see a natural wonder (encounters.js)
  fightOtherXp: 5,           // lost or fled: you still learned something
};

/** Returns the level-ups: [] or [{ type: 'level', level, points }]. */
function grant(state, amount) {
  const xp = Math.floor(amount), up = xp > 0 ? addXp(state, xp) : 0;
  return up ? [{ type: 'level', level: state.level, points: up * POINTS_PER_LEVEL }] : [];
}

/** Wagon arrived after `miles`. Returns level-ups. */
export function forArrival(state, miles) {
  return grant(state, Math.max(0, Number(miles) || 0) / RATES.milesPerXp + 1e-9);
}

/** First sight of a landmark on the road. */
export function forLandmark(state) {
  return grant(state, RATES.landmarkXp);
}

/** Sold goods for `payout` dollars. No minimum: otherwise tapping "sell 1" over and over would farm XP. */
export function forSale(state, payout) {
  return grant(state, Math.max(0, Number(payout) || 0) / RATES.payoutPerXp);
}

/** Delivered a contract worth `reward` dollars. */
export function forDelivery(state, reward) {
  return grant(state, Math.max(0, Number(reward) || 0) / RATES.rewardPerXp);
}

/** XP for a finished shootout (status "won", "lost", "fled" or "paid"). */
export function combatXp(status, strength) {
  if (status === 'paid') return 0; // no fight, nothing learned
  const s = Math.max(1, Number(strength) || 1);
  return status === 'won' ? RATES.fightWinXp + s * RATES.strengthBonusXp : RATES.fightOtherXp;
}

/** Shootout finished with combatState.status "won", "lost" or "fled". */
export function forCombat(state, status, strength) {
  return grant(state, combatXp(status, strength));
}

/** Text for the logbook, or '' when nothing leveled. */
export const describe = (ups) => ups.map((u) => `You reached level ${u.level}! That is ${u.points} skill points to spend, under Freight.`).join(' ');
