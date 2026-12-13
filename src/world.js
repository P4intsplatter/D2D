// world.js: pure. Which towns exist yet, how many people live there, and how big its market and docks are.
// Towns appear on 1 January of their `founded` year (data/towns.json). A town's population runs from `pop0`
// (when it enters the game) to its 1876 figure `pop`, growing or shrinking by a steady percentage each year,
// and stays at the 1876 figure afterwards (later milestones will extend this).
import { CLOCK, MARKET_VOLUME } from './config.js';
import { dateOf, hourOf, HOURS_PER_DAY } from './clock.js';

export const TUNING = {
  scaleFloor: 0.15,   // the smallest share of a town's 1876 market it can have (a tiny camp still trades a little)
  scaleCeiling: 1.5,
  dockBase: 500,      // pounds per hour a town's docks and warehouse crews can handle, plus ...
  dockPerPerson: 0.12, // ... this many per resident
  storageBase: 400,   // cubic feet of warehouse room beyond the town's normal shelves ...
  storageMult: 2.5,   // ... plus this many times the volume of those normal shelves
};

const PEAK_YEAR = 1876;
let TOWNS = new Map();

export function init(data) {
  if (!data || !Array.isArray(data.towns) || !data.towns.length) return;
  TOWNS = new Map((Array.isArray(data.towns) ? data.towns : []).map((t) => [t.id, t]));
}

const townDef = (id) => TOWNS.get(id) || null;

/** Game hour at which the town appears. */
export function foundedHour(id) {
  const t = townDef(id);
  const y = t && Number.isFinite(Number(t.founded)) ? Number(t.founded) : CLOCK.startYear;
  return Math.max(0, hourOf(y, 1, 1));
}

export function isActive(state, id) {
  return TOWNS.has(id) && (Number(state?.clock?.hour) || 0) >= foundedHour(id);
}

/** Towns on the map now. */
export function activeTowns(state) {
  return [...TOWNS.values()].filter((t) => isActive(state, t.id));
}

/** Ids of towns that appear exactly at this midnight (Jan 1 of their year). */
export function foundedAt(hour) {
  return [...TOWNS.keys()].filter((id) => foundedHour(id) === hour && hour > 0);
}

/** Residents at a game hour. */
export function popAt(id, hour) {
  const t = townDef(id);
  if (!t) return 0;
  const end = Number(t.pop) || 0;
  const start = Number(t.pop0) > 0 ? Number(t.pop0) : end;
  const y0 = Math.max(Number(t.founded) || CLOCK.startYear, CLOCK.startYear);
  const d = dateOf(hour);
  const yearsIn = d.year + (d.dayIndex - dateOf(hourOf(d.year, 1, 1)).dayIndex) / 365 - y0;
  const span = PEAK_YEAR - y0;
  if (span <= 0 || yearsIn >= span) return Math.round(end);
  if (yearsIn <= 0 || start <= 0 || end <= 0) return Math.round(start);
  return Math.round(start * Math.pow(end / start, yearsIn / span));
}

/** How big this town's market is now compared with the 1876 economy data (which was written for the 1876 population). */
export function marketScale(state, id) {
  const t = townDef(id);
  if (!t || !(Number(t.pop) > 0)) return 1;
  const s = popAt(id, Number(state?.clock?.hour) || 0) / Number(t.pop);
  return Math.min(TUNING.scaleCeiling, Math.max(TUNING.scaleFloor, s));
}

/** Pounds per game hour the town's docks can load and unload in total, shared by every wagon working there. */
export function dockRate(state, id) {
  return Math.round(TUNING.dockBase + TUNING.dockPerPerson * popAt(id, Number(state?.clock?.hour) || 0));
}

export { HOURS_PER_DAY };

/** Opening shelves for a town: about two days of trade in every good it deals in, a little random. */
export function freshStock(rates, scale, volume = MARKET_VOLUME, rng = () => 0.5) {
  const stock = {};
  for (const [goodId, r] of Object.entries(rates || {})) {
    const prod = Number(r?.prod) || 0, cons = Number(r?.cons) || 0;
    stock[goodId] = Math.max(5, Math.round((prod + cons) * 2 * volume * scale + rng() * 10));
  }
  return stock;
}
