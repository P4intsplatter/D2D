// One pixel of the 1849 map (art/map.jpg, 2000 x 1730) is about this many real miles (measured by tools/place_towns.js).
export const MILES_PER_PIXEL = 1.03;
export const MAP_SIZE = { w: 2000, h: 1730 };
export const STARTING_CASH = 800; // was 500: the nearest town is 89 miles off now, so early trips are slower (docs/BALANCE.md)
export const START_TOWN = 'denver'; // where a new game begins (Pueblo is the nearest town, about 90 miles south)

// ---- Simulation clock (see src/clock.js) ----------------------------------------
// The simulation counts whole game HOURS since 00:00 on 1 January of startYear.
// The player-facing speeds only decide how many real seconds one game day takes; they never change results.
export const CLOCK = {
  startYear: 1860,
  secondsPerDay: { 1: 120, 2: 5 }, // speed 2 = Play, the only running speed in the game; speed 1 = the old Normal, the unit the balance bot counts in; speed 0 is Paused
};
export const TERRAINS = ["plains", "desert", "mountain", "forest", "river"];
export const CAL = { dx: 0, dy: 0 };

/** Where a town stands on the map: its own x and y (set by tools/place_towns.js), or a plain grid if it has none. */
export function townPixel(t) {
  if (!t) return { x: 0, y: 0 };
  return typeof t.x === 'number' && typeof t.y === 'number' ? { x: t.x, y: t.y } : toPixel(Number(t.lat) || 0, Number(t.lon) || 0);
}

export function toPixel(lat, lon) {
  return {
    x: (lon + 125) * 64 + CAL.dx,
    y: (49.5 - lat) * 64 + CAL.dy,
  };
}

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
export const GAME_VERSION = '2.0-alpha.10';

// Market size: multiplies every town's production, consumption and shelves (see economy.js TUNING.volume).
// At 1 the median shelf held about 3 units and selling 5 dropped the sell price 30%; at 5 shelves hold about 15.
// Do not "fix" thin markets by freezing prices during a visit: that removes all price impact and the playtest bot
// reaches millions within hours (measured: $4M at 4 h with a hold, $182k without at this size).
export const MARKET_VOLUME = 5;
