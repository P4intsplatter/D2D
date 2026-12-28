// The map is the frozen Western Atlas in map/ (docs/MAP.md). Towns stand at their lat/lon; trips follow data/roads.json.
export const STARTING_CASH = 2000; // was 800 until alpha.11: trips follow roads now, which are longer than the old straight lines (docs/BALANCE.md)
export const START_TOWN = 'denver'; // where a new game begins (Pueblo is the nearest town, about 90 miles south)

// ---- Simulation clock (see src/clock.js) ----------------------------------------
// The simulation counts whole game HOURS since 00:00 on 1 January of startYear.
// The player-facing speeds only decide how many real seconds one game day takes; they never change results.
export const CLOCK = {
  startYear: 1860,
  secondsPerDay: { 1: 120, 2: 5, 3: 20 }, // speed 3 = a wagon is on the road or being loaded, slow enough that packing it or playing at Idle Pursuits is worth the while (the owner, 27 Dec 2026: four times as long as before); speed 2 = a day is whiled away, or goods are handled; speed 1 = playing at Idle Pursuits in town, and the unit the balance bot counts in; speed 0 is Paused
};
export const TERRAINS = ["plains", "desert", "mountain", "forest", "river"];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const GAME_VERSION = '2.0-alpha.20';

// Market size: multiplies every town's production, consumption and shelves (see economy.js TUNING.volume).
// At 1 the median shelf held about 3 units and selling 5 dropped the sell price 30%; at 5 shelves hold about 15.
// Do not "fix" thin markets by freezing prices during a visit: that removes all price impact and the playtest bot
// reaches millions within hours (measured: $4M at 4 h with a hold, $182k without at this size).
export const MARKET_VOLUME = 5;
